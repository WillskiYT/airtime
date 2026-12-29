// Everything that sits on furniture or on the floor: stock, single cards, price tags, cartons, checkout goods, moondust.
// Items are instances in one pool per shape. A bus event touches only the slot, carton or piece it names.
import * as THREE from 'three';
import * as L from '../core/layout.js';
import {FURN, CARTON, CARD_SIZE} from '../data/furniture.js';
import {PRODUCT} from '../data/products.js';
import {fmt} from '../core/money.js';
import {createRng, hash} from '../core/rng.js';
import {Geo, compose, rgb} from './build.js';
import {surface} from './material.js';
import {Pool, Stream} from './pool.js';
import {canvas, texture, productCell, cellOf, KIT, fitText} from './art.js';
import {productGeometry, cartonGeometry, TINT} from './products.js';
import {buildModel, jellyGeometry, priceTagAt, TILL} from './furniture.js';
import {casts} from './light.js';
import {cartonPile} from './hand.js';
import {createGoods, letGo} from './goods.js';

const PI = Math.PI, M = () => new THREE.Matrix4(), ONE = [1, 1, 1], [CW, CH] = CARD_SIZE;
const LIES = new Set(['comic', 'binder', 'sleeves', 'game', 'playmat']);     // laid flat on the counter
// Where a card's price tag sits, relative to the card's bottom edge.
const CARD_TAG = {case_table: {down: 0.034, out: 0.008}, case_glass: {down: 0.026, out: 0.016, s: 0.9}, case_wall: {y: -0.03, z: 0.026, s: 0.95}, case_vault: {y: -0.03, z: 0.108, s: 0.95}};

// Price tags share one canvas; each distinct tag gets a cell the first time it is shown.
function tagSheet() {
  const W = 200, H = 86, COLS = 10, ROWS = 23, cv = canvas(2048, 2048), g = cv.getContext('2d'), tex = texture(cv, {aniso: 8}), used = new Map(), FONT = '"Red Hat Text",system-ui,sans-serif';
  return {
    tex, reset() { used.clear(); }, full: () => used.size >= COLS * ROWS - 60,
    cell(text, tone, name = '') {
      const key = `${text}|${tone}|${name}`;
      let i = used.get(key);
      if (i === undefined) {
        i = used.size % (COLS * ROWS); used.set(key, i);
        const x = (i % COLS) * W, y = Math.floor(i / COLS) * H, [bg, fg] = {price: ['#f3f0e8', '#141517'], out: ['#c4c2bb', '#55575b'], none: ['#a3372d', '#fff6ec']}[tone];
        g.fillStyle = bg; g.fillRect(x, y, W, H); g.fillStyle = tone === 'price' ? '#e8a33d' : fg; g.fillRect(x, y, 5, H);
        if (name) fitText(g, name, x + W / 2 + 2, y + 15, W - 20, 17, {color: tone === 'none' ? fg : '#4b4d51', font: FONT, weight: 600});
        fitText(g, text, x + W / 2 + 2, y + (name ? 55 : 45), W - 22, name ? 56 : 66, {color: fg, font: FONT, weight: 600});
        tex.needsUpdate = true;
      }
      return [((i % COLS) * W + 1) / 2048, 1 - ((Math.floor(i / COLS) + 1) * H - 1) / 2048, (W - 2) / 2048, (H - 2) / 2048];
    },
  };
}

export function createContents({scene, state, sim, cards, decalTex, productTex, labelTex, glows, moved = () => {}, knock = () => {}}) {
  const mats = {
    body: surface({map: decalTex, furniture: true}), glass: surface({glass: true, opacity: 0.045, roughness: 0.05}), jelly: surface({bob: true, transparent: true, opacity: 0.58, depthWrite: false}),
    goods: surface({map: productTex, cell: true, inShelf: true}), label: surface({map: labelTex, cell: true, inShelf: true}),
    outline: surface({map: productTex, cell: true, transparent: true, opacity: 0.32, depthWrite: false}),
    aura: new THREE.MeshBasicMaterial({color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false}),
  };
  const tags = tagSheet(), tagMat = surface({map: tags.tex, cell: true, inShelf: true});
  const recs = new Map(), models = {}, bodies = {}, glasses = {}, stockGeo = productGeometry(), stock = {}, cardPools = new Map(), cartons = new Map(), tweens = new Set();
  let sphere = null, hidden = null, held = null, dirty = {tags: true, outline: true, cartons: true}, now = 0;
  const one = new THREE.Matrix4(), two = new THREE.Matrix4(), tre = new THREE.Matrix4(), seated = new THREE.Matrix4();

  const model = (type) => (models[type] ||= buildModel(type));
  const stockPool = (cat) => (stock[cat] ||= new Pool(scene, stockGeo[cat], mats.goods, {cap: 96, name: `stock:${cat}`, sphere}));
  const cartonPool = new Pool(scene, cartonGeometry(CARTON), mats.label, {cap: 48, name: 'cartons', cast: true});
  const openPool = new Pool(scene, cartonGeometry(CARTON, true), mats.label, {cap: 8, name: 'cartons:open', cast: true}), whole = new THREE.Vector3(1, 1, 1), two3 = new THREE.Vector3(), turn4 = new THREE.Quaternion();
  const carried = new Stream(scene, cartonPool.source, mats.label, {cap: 8, name: 'carried'});
  const quad = (() => { const g = new Geo(); g.quad(1, 1, {uv: [0, 0, 1, 1], glow: 0.75}); return g.build(); })();
  const tagPool = new Stream(scene, (() => { const g = new Geo(); g.box(1, 1, 0.0015, {mid: true, z: -0.0008, r: 0, m: 'paper', c: '#ffffff', skip: ['back'], tex: {front: [0, 0, 1, 1]}}); return g.build(); })(), tagMat, {cap: 256, name: 'tags', sphere});
  // Sold-out slots keep a pale picture of what belongs there.
  const outlines = new Stream(scene, (() => { const g = new Geo(); g.quad(1, 1, {uv: [0.012, 0.012, 0.69, 0.988], glow: 0.7}); return g.build(); })(), mats.outline, {cap: 64, name: 'outlines', sphere, order: 2});
  const auras = new Stream(scene, (() => { const g = new Geo(), t = 0.05; for (const s of [-1, 1]) { g.quad(1, t, {y: s * (0.5 - t / 2)}); g.quad(t * 0.5, 1 - 2 * t, {x: s * (0.5 - t / 4)}); } return g.build(); })(), mats.aura, {cap: 32, name: 'auras', sphere, order: 4});
  const cardGeo = (() => {
    const g = new Geo(), t = 0.0024;
    g.quad(1, 1, {y: 0.5, z: t, uv: [0, 0, 1, 1], m: 'paint', rough: 0.3}); g.quad(1, 1, {y: 0.5, z: 0, ry: PI, uv: [0, 0, 1, 1], c: '#27304a', m: 'paint'});
    return g.build();
  })();
  // Graded cards sit in a clear holder: a bright rim, a label block, the card behind.
  const slabGeo = (() => { const g = new Geo(), w = CW + 0.024, h = CH + 0.05, o = {m: 'gloss', c: '#c8ced2', rough: 0.12}; for (const s of [-1, 1]) { g.box(0.009, h, 0.012, {x: s * (w - 0.009) / 2, y: -0.012, z: 0, r: 0.002, ...o}); g.box(w, 0.009, 0.012, {y: s < 0 ? -0.012 : h - 0.021, z: 0, r: 0.002, ...o}); } g.box(w, 0.004, 0.012, {y: CH + 0.004, z: 0, r: 0.001, ...o}); g.box(w - 0.018, 0.022, 0.003, {y: CH + 0.009, z: 0.001, r: 0, m: 'paper', c: '#e9e6de'}); g.box(w - 0.03, 0.005, 0.0034, {y: CH + 0.0125, z: 0.001, r: 0, m: 'plastic', c: '#7d2a22'}); g.box(w - 0.006, h - 0.006, 0.002, {y: -0.009, z: -0.004, r: 0, m: 'plastic', c: '#2b2e33'}); return g.build(); })();
  let slabPool = null;
  const jellyPool = {p: null};
  // Moondust: a low drift of grey powder with a few crumbs in it.
  const heap = (() => {
    const g = new Geo(), n = 34, R = 7, h = (u, a) => (1 - u) ** 1.6 * (0.16 + 0.06 * Math.sin(a * 3 + 1) + 0.04 * Math.sin(a * 5)) + 0.03 * Math.sin(a * 7 + u * 9) * u * (1 - u), rad = (u, a) => u * (0.86 + 0.14 * Math.sin(a * 2 + 0.6) + 0.09 * Math.sin(a * 5 + 2) + 0.05 * Math.sin(a * 11)); g._begin({m: 'concrete', c: '#77736d', rough: 1});
    const at = (i, j) => { const u = j / R, a = i / n * PI * 2; return [Math.sin(a) * rad(u, a), h(u, a), Math.cos(a) * rad(u, a)]; }, id = []; for (let j = 0; j <= R; j++) for (let i = 0; i <= n; i++) { const a = i / n * PI * 2, u = j / R, e = 0.04, dh = (h(Math.min(1, u + e), a) - h(Math.max(0, u - e), a)) / (2 * e); id.push(g._vert(...at(i, j), -dh * Math.sin(a), 1, -dh * Math.cos(a))); } for (let j = 0; j < R; j++) for (let i = 0; i < n; i++) { const q = j * (n + 1) + i; g._quad(id[q], id[q + 1], id[q + n + 2], id[q + n + 1]); }
    for (let i = 0; i < 26; i++) { const a = i * 2.4, q = 0.25 + (i * 0.37 % 1) * 0.95; g.ball(0.012 + (i % 4) * 0.008, {x: Math.sin(a) * q, z: Math.cos(a) * q, y: 0.02 + Math.max(0, 0.12 - q * 0.12), sy: 0.7, seg: 5, rows: 3, m: 'concrete', c: '#6d6963', rough: 1}); }
    return g.build();
  })();
  const dust = new Stream(scene, heap, surface(), {cap: 24, name: 'dust', sphere});

  const baseOf = (f, out) => out.makeRotationY(f.rot * PI / 2).setPosition(f.x, FURN[f.type].y || 0, f.z);
  const scaleOf = (p) => two.makeScale(...p.size);
  const colourOf = (p) => (p.cat === 'plush' ? rgb(TINT[p.id] || '#8fd0ea') : ONE);

  // Stock --------------------------------------------------------------------------------------------
  function unitMatrix(rec, i, grid, p, n, out) {
    const s = rec.t.slots[i], u = grid.pos(n), face = s.face || 1, wob = ((n * 7919 + i * 31 + rec.f.uid * 17) % 13 - 6) * (LIES.has(p.cat) || p.stack ? 0.0025 : 0.004);
    return out.copy(rec.m).multiply(compose({x: s.x + u.x * face, y: s.y + u.y, z: s.z + u.z * face, ry: (face < 0 ? PI : 0) + wob}, one)).multiply(scaleOf(p));
  }
  function freeSlot(rec, i) { for (const h of rec.slots[i]?.units || []) { tweens.delete(h.tw); h.pool.free(h); } rec.slots[i] = null; }
  function syncSlot(rec, i, delta = 0) {
    const s = rec.f.slots?.[i], p = s?.product ? PRODUCT[s.product] : null;
    dirty.tags = dirty.outline = true;
    if (!p || hidden === rec.f.uid) return freeSlot(rec, i);
    if (rec.slots[i]?.product !== p.id) { freeSlot(rec, i); rec.slots[i] = {product: p.id, units: [], grid: L.slotGrid(rec.t.slots[i], p)}; }
    const r = rec.slots[i], want = Math.max(0, Math.min(s.qty, r.grid.cap || 0)), pool = stockPool(p.cat);
    while (r.units.length > want) { const h = r.units.pop(); tweens.delete(h.tw); pool.free(h); }
    while (r.units.length < want) {
      const n = r.units.length, m = unitMatrix(rec, i, r.grid, p, n, M()), h = pool.add(m, {cell: productCell(p.id), color: colourOf(p)});
      r.units.push(h);
      if (delta > 0 && delta < 9) {                                       // hand-stocked units slide in from the front
        const from = m.clone(), face = rec.t.slots[i].face || 1, a = rec.f.rot * PI / 2;
        from.elements[12] += Math.sin(a) * face * 0.3; from.elements[14] += Math.cos(a) * face * 0.3; from.elements[13] += 0.05;
        h.tw = {h, from, to: m, t: 0, d: 0.17}; tweens.add(h.tw); pool.set(h, from);
      }
    }
  }

  // Single cards ---------------------------------------------------------------------------------------
  const cardMatrix = (rec, i, out) => { const s = rec.t.cardSlots[i]; return out.copy(rec.m).multiply(compose({x: s.x, y: s.y, z: s.z, rx: -s.tilt, ry: 0}, one)); };
  function cardPool(tex) {
    let p = cardPools.get(tex);
    if (!p) cardPools.set(tex, p = new Pool(scene, cardGeo, surface({map: tex, cell: true}), {cap: 48, name: 'cards'}));
    return p;
  }
  function addCard(ref, m) {
    let uv = null;
    try { uv = cards?.cardAtlas?.uv(ref.key, ref.grade ?? null); } catch (err) { console.warn('[world] card art', ref.key, err); }
    if (!uv?.texture) return [];
    const out = [cardPool(uv.texture).add(M().copy(m).multiply(two.makeScale(CW, CH, 1)), {cell: [uv.offset[0], uv.offset[1], uv.scale[0], uv.scale[1]]})];
    if (ref.grade) out.push((slabPool ||= new Pool(scene, slabGeo, surface(), {cap: 24, name: 'slabs'})).add(m));
    return out;
  }
  const freeAll = (list) => { for (const h of list || []) h.pool.free(h); };
  function syncCard(rec, i) {
    freeAll(rec.cards[i]); rec.cards[i] = null; dirty.tags = true;
    const c = rec.f.cards?.[i];
    if (c?.key && hidden !== rec.f.uid) rec.cards[i] = addCard(c, cardMatrix(rec, i, M()));
  }

  // Furniture ------------------------------------------------------------------------------------------
  function addFurniture(f) {
    if (!FURN[f.type] || recs.has(f.uid)) return;
    const t = FURN[f.type], rec = {f, t, m: baseOf(f, M()), slots: [], cards: [], body: null, glass: null, jelly: null};
    recs.set(f.uid, rec);
    draw(rec);
  }
  function draw(rec) {
    const {f, t} = rec, md = model(f.type);
    baseOf(f, rec.m);
    if (hidden !== f.uid) {
      rec.body = (bodies[f.type] ||= new Pool(scene, md.body, mats.body, {cap: 4, name: `furn:${f.type}`, sphere, cast: true})).add(rec.m);
      if (md.glass) rec.glass = (glasses[f.type] ||= new Pool(scene, md.glass, mats.glass, {cap: 2, name: `glass:${f.type}`, sphere, order: 3})).add(rec.m);
      if (f.type === 'tank_jelly') rec.jelly = (jellyPool.p ||= new Pool(scene, jellyGeometry(), mats.jelly, {cap: 2, name: 'jellies', sphere})).add(rec.m);
    }
    t.slots.forEach((_, i) => syncSlot(rec, i));
    t.cardSlots.forEach((_, i) => syncCard(rec, i));
    if (t.rackSlots.length) dirty.cartons = true;
    glows.dirty = true; moved();
  }
  function erase(rec) {
    freeAll([rec.body, rec.glass, rec.jelly].filter(Boolean)); rec.body = rec.glass = rec.jelly = null;
    rec.slots.forEach((_, i) => freeSlot(rec, i));
    rec.cards.forEach((c, i) => { freeAll(c); rec.cards[i] = null; });
    dirty.tags = dirty.outline = dirty.cartons = true; glows.dirty = true; moved();
  }
  const redraw = (uid) => { const rec = recs.get(uid); if (rec) { erase(rec); draw(rec); } };

  // Cartons ---------------------------------------------------------------------------------------------
  const labelCell = (c) => (c.kind === 'stock' && PRODUCT[c.product] ? productCell(c.product) : cellOf(KIT));
  function placeCartons() {
    const live = new Set();
    for (const c of state.cartons) {
      let m = null;
      if (c.where === 'rack') {
        const rec = recs.get(c.rack?.uid), s = rec?.t.rackSlots[c.rack.slot];
        if (s && hidden !== rec.f.uid) m = M().copy(rec.m).multiply(compose({x: s.x, y: s.y, z: s.z + 0.05, ry: ((c.uid * 7) % 5 - 2) * 0.012}, one));
      } else if (c.where === 'floor') {
        const r = cartons.get(c.uid), p = L.cartonPose(c);
        m = r?.to ? r.m : M().compose(two3.set(p.x, p.y, p.z), turn4.set(...p.q), whole).multiply(two.makeTranslation(0, -CARTON[1] / 2, 0));
      }
      if (m) { live.add(c.uid); put(c, m); }
    }
    for (const [uid, r] of cartons) if (!live.has(uid)) { empty(r); cartons.delete(uid); }
    glows.dirty = true; moved();
  }
  function put(c, m) {
    const cell = labelCell(c), open = !!c.open && c.kind === 'stock', key = `${cell.join()}${open ? `|${c.qty}` : ''}`;
    let r = cartons.get(c.uid);
    if (r?.key !== key) {
      if (r) empty(r);
      const o = r; r = {h: (open ? openPool : cartonPool).add(m, {cell}), key, goods: [], ...(o?.to ? {to: o.to, want: o.want, pos: o.pos, turn: o.turn, x: o.x, y: o.y, z: o.z, q: o.q, idle: o.idle} : {})};
      if (open && c.qty > 0) cartonPile(c, (u, o, p) => r.goods.push({h: stockPool(p.cat).add(u, o), u: u.clone()}));
      cartons.set(c.uid, r);
    }
    r.m = m;
    if (c.where !== 'floor') r.to = null;
    else if (!r.to) { r.to = new THREE.Vector3(); r.want = new THREE.Quaternion(); aimAt(r, c); r.pos = r.to.clone(); r.turn = r.want.clone(); r.idle = true; }
    seat(r, m);
  }
  const empty = (r) => { r.h.pool.free(r.h); for (const g of r.goods) g.h.pool.free(g.h); };
  const seat = (r, m) => { r.h.pool.set(r.h, m); for (const g of r.goods) g.h.pool.set(g.h, seated.multiplyMatrices(m, g.u)); };
  // Boxes that move are drawn a moment behind the simulation, which smooths its steps and, for friends, the gaps between messages.
  function drift(dt) {
    let any = false;
    for (const c of state.cartons) {
      if (c.where !== 'floor') continue;
      const r = cartons.get(c.uid);
      if (!r) continue;
      if (r.x !== c.x || r.y !== c.y || r.z !== c.z || r.q !== c.q) { aimAt(r, c); r.idle = false; }
      if (r.idle) continue;
      const gap = r.pos.distanceTo(r.to), k = gap > 3 ? 1 : 1 - Math.exp(-dt * 30);
      r.pos.lerp(r.to, k); r.turn.slerp(r.want, k); any = true;
      if (gap < 0.0008 && r.turn.angleTo(r.want) < 0.002) { r.pos.copy(r.to); r.turn.copy(r.want); r.idle = true; }
      stand(r); seat(r, r.m);
    }
    if (any) { glows.dirty = true; moved(); }
  }
  const aimAt = (r, c) => { const p = L.cartonPose(c); r.to.set(p.x, p.y, p.z); r.want.set(...p.q); r.x = c.x; r.y = c.y; r.z = c.z; r.q = c.q; };
  const stand = (r) => { r.m.compose(r.pos, r.turn, whole).multiply(two.makeTranslation(0, -CARTON[1] / 2, 0)); };

  // Tags, sold-out pictures and restocking hints ----------------------------------------------------------
  const TAG = [0.17, 0.0731];
  function writeTags() {
    if (tags.full()) tags.reset();
    tagPool.begin();
    const push = (rec, o, text, tone, s = 1, name = '') => tagPool.push(one.copy(rec.m).multiply(compose(o, two)).multiply(tre.makeScale(TAG[0] * s, TAG[1] * s, 1)), ONE, null, tags.cell(text, tone, name));
    for (const rec of recs.values()) {
      if (hidden === rec.f.uid) continue;
      rec.t.slots.forEach((_, i) => {
        const s = rec.f.slots?.[i];
        if (!s?.product) return;
        const price = state.prices?.[s.product], at = priceTagAt(rec.t, i);
        push(rec, {...at, z: at.z + 0.003 * Math.sign(at.z)}, price ? fmt(price) : 'No price', !price ? 'none' : s.qty > 0 ? 'price' : 'out', Math.min(1, (rec.t.slots[i].w - 0.01) / TAG[0]), PRODUCT[s.product].name);
      });
      const ct = CARD_TAG[rec.f.type];
      if (ct) rec.t.cardSlots.forEach((s, i) => {
        const c = rec.f.cards?.[i];
        if (!c?.key || rec.t.notForSale) return;
        const o = ct.down ? {x: s.x, y: s.y - Math.cos(s.tilt) * ct.down + Math.sin(s.tilt) * ct.out, z: s.z + Math.sin(s.tilt) * ct.down + Math.cos(s.tilt) * ct.out, rx: -s.tilt} : {x: s.x, y: s.y + ct.y, z: s.z + ct.z};
        push(rec, o, c.price ? fmt(c.price) : 'No price', c.price ? 'price' : 'none', (ct.s || 1) * 0.84);
      });
    }
    tagPool.end();
  }
  function writeOutlines() {
    outlines.begin(); auras.begin();
    const want = held && held.kind === 'stock' ? held.product : null;
    for (const rec of recs.values()) {
      if (hidden === rec.f.uid) continue;
      rec.t.slots.forEach((s, i) => {
        const st = rec.f.slots?.[i];
        if (!st?.product) return;
        const p = PRODUCT[st.product], face = s.face || 1, match = want === p.id;
        if (!(st.qty > 0)) {
          const g = L.slotGrid(s, p), k = match ? 1.25 : 0.62;
          for (let c = 0; c < Math.min(g.cols, g.cap); c++) { const u = g.pos(c); outlines.push(one.copy(rec.m).multiply(compose({x: s.x + u.x * face, y: s.y + p.size[1] / 2 + 0.004, z: s.z + (u.z + p.size[2] / 2) * face, ry: face < 0 ? PI : 0}, two)).multiply(tre.makeScale(p.size[0], p.size[1], 1)), [k * 0.85, k, k], null, productCell(p.id)); }
        }
        if (match) auras.push(one.copy(rec.m).multiply(compose({x: s.x, y: s.y + s.h / 2 - 0.008, z: (rec.t.size[2] / 2 + 0.008) * face, ry: face < 0 ? PI : 0}, two)).multiply(tre.makeScale(s.w + 0.03, s.h + 0.03, 1)), rgb('#e8a33d'));
      });
    }
    outlines.end(); auras.end();
  }

  // Checkout: the visitor sets their goods down one by one, packs on their feet, and each scanned one hops into the bag ----
  const tills = new Map(), spot_ = new THREE.Vector3(), turn_ = new THREE.Quaternion(), into = new THREE.Vector3(TILL.bag.x, 1.09, TILL.bag.z), upright = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), PI);
  const TOP = 1.002, G = TILL.goods;
  // A pack's shelf size leaves room for a full, puffy bag. Seen from the side on the counter it is as slim as a real one.
  const slim = (p) => (p.cat === 'pack' ? [p.size[0], p.size[1], 0.014] : p.size);
  const sizeOf = (it) => (it.type === 'product' ? slim(PRODUCT[it.id]) : [CW, CH, (it.ref || it).grade ? 0.012 : 0.004]);
  // Big things go to the back, packs stand in front, and nothing is put on something else while there is room on the counter.
  function arrange(items) {
    const out = items.map((it) => {
      const p = it.type === 'product' ? PRODUCT[it.id] : null, flat = !p || LIES.has(p.cat), [w, h, d] = sizeOf(it), deep = flat ? h : d;
      if (p?.cat === 'pack') return {w: d, tall: h, deep: w, flat: false, beside: 0.03, bad: true, front: true};      // on edge, like books
      return {w, tall: flat ? d : h, deep, flat, beside: 0.012, bad: p && !flat && p.cat === 'plush', front: w * deep < 0.012};
    }), done = [];
    for (const a of [...out].sort((p, q) => p.front - q.front || q.w * q.deep - p.w * p.deep)) {
      let best = Infinity;
      for (let x = G.x1 - a.w / 2; ; x -= 0.02) {
        if (x < G.x0 + a.w / 2 - 1e-6) { if (best < Infinity) break; x = (G.x0 + G.x1) / 2; }
        const z0 = G.z0 + a.deep / 2, z1 = Math.max(z0, G.z1 - a.deep / 2);
        for (let z = z0; z < z1 + 1e-6; z += 0.02) {
          let top = 0;
          for (const o of done) { if (Math.abs(o.x - x) < (o.w + a.w) / 2 + Math.max(a.beside, o.beside) && Math.abs(o.z - z) < (o.deep + a.deep) / 2 + 0.012) top = Math.max(top, o.top + (o.bad ? 1 : 0)); }
          const cost = top * 100 + (a.front ? z - z0 : z1 - z) + (G.x1 - x) * 0.05;
          if (cost < best) { best = cost; a.x = x; a.z = z; a.top = top % 1 + a.tall; }
        }
      }
      done.push(a);
    }
    const lo = Math.min(...out.map((q) => q.x - q.w / 2)), hi = Math.max(...out.map((q) => q.x + q.w / 2)), back = Math.max(...out.map((q) => q.z + q.deep / 2));
    for (const q of out) { q.x += (G.x0 + G.x1 - lo - hi) / 2; q.z += Math.max(0, G.z1 - back) / 2; }
    return out;
  }
  function setDown(till, r, i) {
    const a = r.a, cat = r.it.type === 'product' ? PRODUCT[r.it.id].cat : '', how = letGo(till.dice, {pack: cat === 'pack', flat: a.flat});
    turn_.setFromRotationMatrix(compose({rx: a.flat ? -PI / 2 : how.lean, ry: PI + how.turn, rz: how.roll}, two));
    till.goods.add(i, r.size, {x: a.x + how.dx, z: a.z + how.dz, q: turn_.toArray(), tall: a.tall, foot: [a.w, a.deep], drop: how.drop, push: how.push, spin: how.spin, soft: cat === 'plush'});
  }
  function drawItem(rec, r, s) {
    const p = r.it.type === 'product' ? PRODUCT[r.it.id] : null;
    r.m.compose(r.at, r.q, spot_.setScalar(s));
    const m = M().copy(rec.m).multiply(r.m).multiply(one.makeTranslation(0, -r.size[1] / 2, 0));
    if (p) m.multiply(two.makeScale(...r.size));
    if (!r.hs) r.hs = p ? [stockPool(p.cat).add(m, {cell: productCell(p.id), color: colourOf(p)})] : addCard(r.it.ref || r.it, m);
    else if (p) stockPool(p.cat).set(r.hs[0], m);
    else r.hs.forEach((h, i) => h.pool.set(h, i ? m : M().copy(m).multiply(two.makeScale(CW, CH, 1))));
  }
  const clearTill = (uid) => { const t = tills.get(uid); if (t) { t.rows.forEach((r) => freeAll(r.hs)); tills.delete(uid); } };
  function writeTills(dt) {
    const run = sim?.runtime?.counters || {};
    for (const [uid, t] of tills) { const c = run[uid]; if (!recs.has(uid) || hidden === uid || !c?.items?.length || c.customerId !== t.who || c.items.length !== t.rows.length) clearTill(uid); }
    for (const rec of recs.values()) {
      const uid = rec.f.uid, c = rec.f.type === 'counter' && hidden !== uid ? run[uid] : null, items = c?.items;
      if (!items?.length || c.phase === 'empty') { clearTill(uid); continue; }
      let till = tills.get(uid);
      if (!till) {
        const a = arrange(items), goods = createGoods({x0: G.x0 - 0.02, x1: G.x1 + 0.03, z0: G.z0 - 0.02, z1: G.z1 + 0.03, onKnock: (v) => knock(uid, v)});
        // k: 0 on the counter, 1 in the bag. wait: how long until the visitor sets it down.
        till = {who: c.customerId, dice: createRng(hash(`${c.customerId}:${items.length}`)), goods, moving: true, rows: items.map((it, i) => ({it, a: a[i], size: sizeOf(it), k: it.scanned ? 1 : 0, wait: i * 0.09, hs: null, at: new THREE.Vector3(), q: new THREE.Quaternion(), m: M(), from: null}))};
        tills.set(uid, till);
      }
      till.rows.forEach((r, i) => {
        r.it = items[i];                                                    // a friend's copy arrives as new objects each time
        if (!r.it.scanned && r.k > 0) { r.k = 0; r.from = null; r.wait = 0; freeAll(r.hs); r.hs = null; }
        if (!till.goods.has(i) && !r.from && r.k === 0 && (r.wait -= dt) <= 0) { setDown(till, r, i); till.moving = true; }
      });
      const was = till.moving; till.moving = till.goods.step(dt);
      if (was && !till.moving) moved();
      till.rows.forEach((r, i) => {
        const pose = till.goods.pose(i);
        if (pose && (was || !r.hs)) { r.at.fromArray(pose.p); r.at.y += TOP; r.q.fromArray(pose.q); drawItem(rec, r, 1); }
        if (!r.it.scanned || r.k >= 1) return;
        if (!r.from) {
          if (!pose) { r.k = 1; return; }                                   // rung up before it was ever set down
          r.from = {at: r.at.clone(), q: r.q.clone()}; till.goods.take(i); till.moving = true;
        }
        r.k = Math.min(1, r.k + dt * 3.4);
        const e = r.k * r.k * (3 - 2 * r.k);
        r.at.lerpVectors(r.from.at, into, e); r.at.y += Math.sin(e * PI) * 0.12; r.q.slerpQuaternions(r.from.q, upright, e);
        drawItem(rec, r, r.k === 1 ? 0.001 : 1 - Math.max(0, e - 0.45) * 1.2);
      });
    }
  }

  const api = {
    recs, tills, mats, stockGeo, cardGeo, cartons, model, tags, tagMat, quad, stockPool, addCard, colourOf, labelCell, placeCartons,
    syncAll() {
      const live = new Set(state.furniture.map((f) => f.uid));
      for (const uid of [...recs.keys()]) if (!live.has(uid)) api.remove(uid);
      for (const f of state.furniture) recs.has(f.uid) ? redraw(f.uid) : addFurniture(f);
      dirty.cartons = true;
    },
    add(uid) { const f = state.furniture.find((x) => x.uid === uid); if (f) addFurniture(f); },
    move(uid) { redraw(uid); },
    remove(uid) { const r = recs.get(uid); if (r) { erase(r); recs.delete(uid); } },
    slot(uid, i, delta) { const r = recs.get(uid); if (r && i < r.t.slots.length) syncSlot(r, i, delta); },
    card(uid, i) { const r = recs.get(uid); if (r && i < r.t.cardSlots.length) syncCard(r, i); },
    hide(uid) { if (uid === hidden) return; const was = hidden; hidden = uid; if (was != null) redraw(was); if (uid != null) redraw(uid); },
    get hidden() { return hidden; },
    setHeld(c) { held = c; dirty.outline = true; },
    touch(k) { dirty[k] = true; },
    boxAt: (uid) => cartons.get(uid)?.m || null,          // matrix of a carton, origin at the middle of its underside
    carry: carried,
    setSphere(s) { sphere = s; for (const set of [bodies, glasses]) for (const k in set) set[k].setSphere(s); for (const p of [tagPool, outlines, auras, dust, jellyPool.p]) p?.setSphere(s); },
    update(dt, t) {
      now = t;
      if (dirty.cartons) { placeCartons(); dirty.cartons = false; }
      drift(dt);
      for (const tw of tweens) {
        tw.t += dt / tw.d;
        const e = Math.min(1, tw.t), k = 1 - (1 - e) ** 3;
        for (let i = 0; i < 16; i++) one.elements[i] = tw.from.elements[i] + (tw.to.elements[i] - tw.from.elements[i]) * k;
        tw.h.pool.set(tw.h, one);
        if (e >= 1) tweens.delete(tw);
      }
      writeTills(dt);
      dust.begin();
      for (const d of state.dust || []) { const r = 0.12 + Math.min(1.4, Math.max(0.05, d.amount || 0.4)) * 0.16; dust.push(compose({x: d.x, y: 0.002, z: d.z, ry: d.id * 1.7, sx: r, sy: r * 0.75, sz: r}, one), ONE); }
      dust.end();
      if (dirty.tags) { writeTags(); dirty.tags = false; }
      if (dirty.outline) { writeOutlines(); dirty.outline = false; }
      mats.aura.opacity = 0.72 + 0.28 * Math.sin(now * 5);
      mats.outline.opacity = held ? 0.5 + 0.12 * Math.sin(now * 5) : 0.3;
      for (const set of [bodies, glasses, stock]) for (const k in set) set[k].flush();
      for (const p of cardPools.values()) p.flush();
      cartonPool.flush(); openPool.flush(); slabPool?.flush(); jellyPool.p?.flush();
    },
  };
  return api;
}
