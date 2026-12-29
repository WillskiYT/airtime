// The 3D world: builds the scene from state, keeps it in step through bus events, and answers "what am I looking at".
// Reads state and sim.runtime only; it never changes them.
import * as THREE from 'three';
import * as L from '../core/layout.js';
import {FURN, CARTON, CARD_SIZE} from '../data/furniture.js';
import {Geo, compose, rgb} from './build.js';
import {surface, spriteMaterial, shared, setLevel} from './material.js';
import {createPace} from './pace.js';
import {Sprites} from './pool.js';
import {canvas, texture, paintProducts, paintLabels, paintSprites, spriteCell} from './art.js';
import {paintDecals} from './decals.js';
import {loaded} from './assets.js';
import {createLight} from './light.js';
import {createSky} from './sky.js';
import {createStation} from './station.js';
import {createFixtures, fixtureMatrix} from './fixtures.js';
import {PRODUCT} from '../data/products.js';
import {createTill} from './till.js';
import {createContents} from './contents.js';
import {createCrowd} from './people.js';
import {TILL, KEYS, TRAYS, partFrame} from './furniture.js';
import {createPicker} from './pick.js';
import {createHand} from './hand.js';
import {createIcons} from './icons.js';

export {preload} from './assets.js';

const PI = Math.PI, EXPOSURE = 1.12;
// build = which shader is compiled (material.js). cap = most screen pixels per CSS pixel worth paying for.
const LEVELS = {low: {build: 0, shadow: 0, stars: 0.4, glow: false, aniso: 1, cap: 1}, medium: {build: 1, shadow: 1024, stars: 0.8, glow: true, aniso: 2, cap: 1.25}, high: {build: 2, shadow: 2048, stars: 1, glow: true, aniso: 8, cap: 2}};
// Nearest things first, so whatever they cover is never shaded: people, stock, furniture, walls, floor, and the sky last of all.
const DRAW = [[/^body:|^prop:/, -9], [/^(stock:|cards|slabs|cartons|carried|tags)/, -8], [/^furn:/, -7], [/^(walls|trim)$/, -3], [/^(floor|ceiling)$/, -2], [/^(concourse|overhead)$/, -1], [/^ringDeck$/, 1], [/^(globe|moons)$/, 8], [/^sky$/, 9], [/^stars$/, 10]];

// Behind the counter: everything on it, the drawer, the reader and the visitor's face in one frame.
const VIEW = {eye: [0.02, 1.74, -0.95], look: [-0.06, 1.06, 0.0]}, SEAT = 0;

export function createWorld({renderer, state, sim, bus, cards, settings = {}}) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(settings.fov || 72, 16 / 9, 0.05, 700);
  camera.rotation.order = 'YXZ'; camera.position.set(L.SPAWN.x, 1.62, L.SPAWN.z); scene.add(camera);
  scene.background = new THREE.Color('#050912');
  // The renderer is shared with the pack opening, so filmic toning is switched on for this scene only.
  let tone = null;
  scene.onBeforeRender = (r, sc, cam, target) => { if (!target) { tone = [r.toneMapping, r.toneMappingExposure]; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = EXPOSURE; } };
  scene.onAfterRender = (r) => { if (tone) [r.toneMapping, r.toneMappingExposure] = tone; tone = null; };

  // Painted sheets. Lettering is repainted once the fonts are ready.
  const sheets = {products: [canvas(3072, 2304), paintProducts], labels: [canvas(2048, 1536), paintLabels], sprites: [canvas(1024, 512), paintSprites], decals: [canvas(2048, 1024), paintDecals]}, tex = {};
  const paintAll = () => { for (const k in sheets) { const [cv, fn] = sheets[k]; fn(cv, cards); if (tex[k]) tex[k].needsUpdate = true; } };
  paintAll();
  for (const k in sheets) tex[k] = texture(sheets[k][0], {aniso: 8});

  const light = createLight({renderer, scene, state}), space = createSky(scene), station = createStation(scene, state, cards), fixtures = createFixtures(scene, station.paint), glows = {dirty: true, list: []}, till = createTill({scene, decalTex: tex.decals, nameOf: (it) => (it.type === 'product' ? PRODUCT[it.id].name : cards.cardInfo((it.ref || it).key).name), counters: () => contents});
  const contents = createContents({scene, state, sim, cards, decalTex: tex.decals, productTex: tex.products, labelTex: tex.labels, glows, moved: () => light.dirty(), knock: (uid, v) => bus?.emit?.('goods:bump', {uid, v})});
  const makeCrowd = Object.assign((parent) => createCrowd(parent, loaded.people), {people: loaded.people}), crowd = createCrowd(scene, loaded.people, {maxAniso: 8});
  const hand = createHand({camera, state, contents, productTex: tex.products, labelTex: tex.labels, decalTex: tex.decals});
  const picker = createPicker({state, sim, contents, crowd, station, hand: () => hand.held, till: () => till});
  const icons = createIcons({renderer, contents, scene, crowd: makeCrowd});
  const shadows = new Sprites(scene, spriteMaterial(tex.sprites, false), {cap: 128, order: 1, name: 'shadows'});
  const lights = new Sprites(scene, spriteMaterial(tex.sprites, true), {cap: 64, order: 5, name: 'glows'});
  const bubbles = new Sprites(scene, spriteMaterial(tex.sprites, false), {cap: 64, order: 6, name: 'bubbles'});
  const CELL = Object.fromEntries(['shadow', 'glow', 'puff', 'spark', 'ringglow', 'softbox'].map((k) => [k, spriteCell(k)]));
  let t = 0, quality = LEVELS.high, fixedShadows = [], fixedGlows = [], camX = 0, camZ = 0, sorted = 0;

  // Placement preview ---------------------------------------------------------------------------------
  const ghostMat = {ok: surface({ghost: true, opacity: 0.5}), no: surface({ghost: true, opacity: 0.55})};
  ghostMat.ok.color.set('#6fcf8a'); ghostMat.no.color.set('#e0564f');
  const ghost = new THREE.Group(), ghostBody = new THREE.Mesh(new THREE.BufferGeometry(), ghostMat.ok), pads = new Map(); ghost.visible = false; ghost.name = 'ghost'; ghost.add(ghostBody); scene.add(ghost);
  ghostBody.renderOrder = 7;
  let pad = null, ghostType = null;
  function footprint(type) {                                               // outline on the floor with an arrow for the front
    const [w, , d] = FURN[type].size, g = new Geo(), e = 0.035;
    for (const s of [-1, 1]) { g.quad(w + 0.08, e, {y: 0.012, z: s * (d / 2 + 0.04), rx: -PI / 2, glow: 1}); g.quad(e, d + 0.08, {x: s * (w / 2 + 0.04), y: 0.012, rx: -PI / 2, glow: 1}); }
    g.prism([[-0.12, 0], [0.12, 0], [0, 0.14]], 0.002, {y: 0.013, z: d / 2 + 0.12, rx: PI / 2, r: 0, glow: 1, c: '#ffffff'});
    return g.build();
  }

  // Corner brackets around whatever the crosshair is on --------------------------------------------------
  const STUBS = 24, brackets = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({color: '#f0b050', toneMapped: false}), STUBS); brackets.frustumCulled = false; brackets.name = 'highlight'; brackets.visible = false; brackets.renderOrder = 4; scene.add(brackets);
  let lit = '', ring = null;                   // lit: what the brackets mark; '?' = work it out again
  const frame = new THREE.Matrix4(), stub = new THREE.Matrix4(), none = new THREE.Matrix4().makeScale(0, 0, 0);
  function bracket(base, x0, x1, y0, y1, z0, z1, flat = false) {
    let n = 0;
    const w = [x1 - x0, y1 - y0, z1 - z0], a = Math.min(0.12, Math.max(0.024, Math.min(...w.filter((v) => v > 0.03)) * 0.28)), th = Math.max(0.004, a * 0.07);
    for (const sx of [0, 1]) for (const sy of [0, 1]) for (const sz of flat ? [1] : [0, 1]) for (let k = 0; k < 3; k++) {
      if (flat && k === 2) continue;
      const c = [sx ? x1 : x0, sy ? y1 : y0, sz ? z1 : z0], size = [th, th, th]; size[k] = a; c[k] += (([sx, sy, sz][k] ? -1 : 1) * (a - th)) / 2;
      brackets.setMatrixAt(n++, stub.makeScale(...size).setPosition(...c).premultiply(base));
    }
    while (n < STUBS) brackets.setMatrixAt(n++, none);
    brackets.instanceMatrix.needsUpdate = true; brackets.visible = true;
  }
  function marker(rec, part) {                                               // a key, a tray, the dish or an outstretched hand
    const k = KEYS.find((q) => q.part === part), y = TRAYS.find((q) => q.part === part), D = TILL.dish, B = TILL.hand;
    if (k) { frame.copy(rec.m).multiply(compose(partFrame(TILL.reader), stub)); const h = TILL.reader.key / 2 + 0.003; bracket(frame, k.x - h, k.x + h, k.y - h, k.y + h, 0, 0.011, true); }
    else if (y) { frame.copy(rec.m).multiply(compose(partFrame(TILL.drawer), stub)); bracket(frame, y.x - y.w / 2, y.x + y.w / 2, y.y - y.h / 2, y.y + y.h / 2, 0, 0.018, true); }
    else if (part?.startsWith('tray')) bracket(rec.m, D.x - D.w / 2 - 0.01, D.x + D.w / 2 + 0.01, 1.0, 1.03, D.z - D.d / 2 - 0.01, D.z + D.d / 2 + 0.01);
    else if (part === 'hand') bracket(rec.m, B.x - 0.13, B.x + 0.13, B.y - 0.11, B.y + 0.1, B.z - 0.08, B.z + 0.1);
  }
  function highlight(hit) {
    ring = null;
    const key = hit ? `${hit.kind}|${hit.id ?? hit.uid}|${hit.part ?? hit.slot}` : '';
    if (hit && (hit.kind === 'customer' || hit.kind === 'crew')) ring = hit.uid;
    if (key === lit && hit?.kind !== 'checkoutItem') return;
    lit = key; brackets.visible = false;
    if (!hit) return;
    const rec = contents.recs.get(hit.uid), e = 0.02;
    if (hit.kind === 'fixture') { const f = L.FIXTURE[hit.id]; bracket(fixtureMatrix(f, frame), -f.w / 2 - e, f.w / 2 + e, -f.h / 2 - e, f.h / 2 + e, 0, 0.03, true); }
    else if (hit.kind === 'counterPart' && rec) marker(rec, hit.part);
    else if (rec && ['slot', 'cardSlot', 'rackSlot', 'furniture', 'checkoutItem'].includes(hit.kind)) {
      const T = rec.t;
      if (hit.kind === 'slot') { const s = T.slots[hit.slot]; frame.copy(rec.m).multiply(compose({x: s.x, y: s.y, z: s.z, ry: s.face < 0 ? PI : 0}, stub)); bracket(frame, -s.w / 2 - 0.008, s.w / 2 + 0.008, 0.012, s.h - 0.03, 0, s.d / 2 + 0.035, true); }
      else if (hit.kind === 'cardSlot') { const s = T.cardSlots[hit.slot]; frame.copy(rec.m).multiply(compose({x: s.x, y: s.y, z: s.z, rx: -s.tilt}, stub)); bracket(frame, -CARD_SIZE[0] / 2 - 0.014, CARD_SIZE[0] / 2 + 0.014, -0.014, CARD_SIZE[1] + 0.014, 0, 0.012, true); }
      else if (hit.kind === 'rackSlot') { const s = T.rackSlots[hit.slot]; bracket(rec.m, s.x - CARTON[0] / 2 - 0.01, s.x + CARTON[0] / 2 + 0.01, s.y, s.y + CARTON[1] + 0.02, s.z - 0.2, s.z + 0.29); }
      else if (hit.kind === 'checkoutItem') { const r = contents.tills.get(hit.uid)?.rows[hit.slot]; if (r) { const [x, y, z] = r.size.map((v) => v / 2 + 0.01); bracket(frame.copy(rec.m).multiply(r.m), -x, x, -y, y, -z, z); } }
      else bracket(rec.m, -T.size[0] / 2 - e, T.size[0] / 2 + e, T.flat ? 0.015 : 0.01, T.size[1] + e, -T.size[2] / 2 - (T.mount === 'wall' ? 0 : e), T.size[2] / 2 + e);
    } else if (hit.kind === 'carton') {
      const c = state.cartons.find((x) => x.uid === hit.uid);
      const at = c && contents.boxAt(c.uid);
      if (at) { bracket(frame.copy(at), -CARTON[0] / 2 - e, CARTON[0] / 2 + e, 0.004, CARTON[1] + e, -CARTON[2] / 2 - e, CARTON[2] / 2 + e); }
    } else if (hit.kind === 'openSign') { const s = station.signAt, face = camera.position.z > 0 ? 1 : -1; bracket(frame.identity(), s.x - s.w / 2 - e, s.x + s.w / 2 + e, s.y - s.h / 2 - e, s.y + s.h / 2 + e, 0, face * (s.z + 0.04), true); }
    else if (hit.kind === 'lease') bracket(frame.identity(), L.LOT.front.x - 1.24, L.LOT.front.x + 1.24, 0.02, 2.2, 0, 0.14, true);
    else if (hit.kind === 'dust') { const d = state.dust.find((x) => x.id === hit.uid); if (d) bracket(frame.identity(), d.x - 0.26, d.x + 0.26, 0.012, 0.12, d.z - 0.24, d.z + 0.24); }
  }

  // Static contact shadows and lamp light, rebuilt only when furniture or cartons change --------------------
  function layFixed() {
    glows.dirty = false; fixedShadows = []; fixedGlows = [];
    for (const rec of contents.recs.values()) {
      const {f, t: T} = rec;
      if (contents.hidden === f.uid) continue;
      if (T.mount === 'floor' && !T.flat) fixedShadows.push([f.x, 0.012, f.z, T.size[2] * 1.2 + 0.1, CELL.softbox, (T.size[0] * 1.12 + 0.1) / (T.size[2] * 1.2 + 0.1), f.rot * PI / 2, 0.42]);
      for (const s of T.seats) { const w = L.localToWorld(f, s.x, s.z); fixedShadows.push([w.x, 0.012, w.z, 0.55, CELL.shadow, 1, 0, 0.4]); }
      for (const q of contents.model(f.type).glows) { const w = L.localToWorld(f, q.x, q.z), c = rgb(q.color); fixedGlows.push([w.x, q.y + (T.y || 0) + (q.flat ? 0.02 : 0), w.z, q.size, q.a, c, q.flat ? 1 : 0, q.aspect || 1]); }
    }
    for (const c of state.cartons) {
      const m = c.where === 'floor' && contents.boxAt(c.uid)?.elements, y = m ? m[13] + m[5] * CARTON[1] / 2 - CARTON[1] / 2 : 9;        // fades as the box leaves the floor
      if (y < 0.36) fixedShadows.push([m[12] + m[4] * CARTON[1] / 2, 0.013, m[14] + m[6] * CARTON[1] / 2, 0.62, CELL.softbox, 1.22, Math.atan2(-m[2], m[0]), 0.5 * (1 - Math.max(0, y) / 0.36)]);
    }
    for (const [x, y, z, size, color, a] of station.glows()) fixedGlows.push([x, y, z, size, a, rgb(color), 0, 1]);
  }

  // People -------------------------------------------------------------------------------------------------
  const seatOf = (p) => {
    const f = p.seated && contents.recs.get(p.seated.uid), s = f?.t.seats[p.seated.seat];
    if (!s) return null;
    const w = L.localToWorld(f.f, s.x, s.z);
    return {x: w.x, y: SEAT, z: w.z, heading: (f.f.rot + s.face) * PI / 2};
  };
  // What a visitor holds out: their cards, a payment, or an open hand for something they want to buy.
  const gift = (p, offer) => {
    if (offer) return offer.gives?.length ? 'cards' : 'open';
    if (p.anim !== 'pay') return null;
    for (const c of Object.values(sim?.runtime?.counters || {})) if (c.customerId === p.id) return c.operator === (sim.me?.() || 'player') && till.view?.taken ? null : c.method === 'tap' ? 'card' : 'chips';
    return null;
  };
  // The shop's sliding doors, building B's street door, and the door between the two.
  const near = [(p) => Math.abs(p.x) < 1.5 && Math.abs(p.z) < 1.7, (p) => Math.abs(p.x - L.LOT.front.x) < 0.95 && Math.abs(p.z) < 1.5, (p) => Math.abs(p.x - L.LOT.door.x) < 1.5 && Math.abs(p.z - L.LOT.door.z) < 0.95];
  const pops = new Map(), mat = new THREE.Matrix4();
  function drawPeople(dt) {
    const door = near.map((f) => f(camera.position));
    const run = sim?.runtime || {}, offers = run.offers || {}, queue = [];
    crowd.begin(camera); bubbles.begin(); contents.carry.begin();
    for (const list of [run.customers || [], run.crew || [], run.mates || []]) for (const p of list) {
      const v = crowd.draw(p, dt, t, seatOf(p), gift(p, offers[p.id])), top = crowd.height(v);
      for (let i = 0; i < 3; i++) if (!door[i] && near[i](p)) door[i] = true;
      if (!v.y) shadows.push(v.x, 0.014, v.z, 0.66 * v.scale, CELL.shadow, 0.02, 0.018, 0.016, 0.6, 1);
      if (ring === p.id) lights.push(v.x, 0.02, v.z, 1.05 + Math.sin(t * 5) * 0.05, CELL.ringglow, 0.94, 0.62, 0.22, 0.7, 1);
      // Speech bubble, else an open offer, else a clock once patience runs low.
      const late = p.anim === 'queue' && p.patience < 0.5, icon = p.bubble?.icon || (offers[p.id] ? 'deal' : late ? 'clock' : null), b = pops.get(p.id) || {k: 0, icon: 'talk'};
      if (icon) b.icon = icon;
      b.k += ((icon ? 1 : 0) - b.k) * (1 - Math.exp(-14 * dt)); b.seen = t; pops.set(p.id, b);
      if (b.k > 0.03) { b.d = (v.x - camera.position.x) ** 2 + (v.z - camera.position.z) ** 2; const hot = icon === 'clock' && late ? 0.35 + 1.3 * p.patience : 1; b.put = [v.x, top + 0.2, v.z, 0.23 * b.k, spriteCell(b.icon), 1, hot, hot, 0.94 * b.k]; queue.push(b); }
      if (p.dusty > 0.05) for (let i = 0; i < 4; i++) { const a = v.seedf * 9 + i * 1.6 + t * 0.7, r = 0.16 + 0.12 * ((t * 0.4 + i * 0.27) % 1), y = 0.1 + 0.75 * ((t * 0.3 + i * 0.25 + v.seedf) % 1); bubbles.push(v.x + Math.sin(a) * r, y, v.z + Math.cos(a) * r, 0.2 + 0.1 * p.dusty, CELL.puff, 0.42, 0.40, 0.37, 0.4 * Math.min(1, p.dusty * 1.6) * (1 - Math.abs(y - 0.45))); }
      if (v.box) {                                                            // the carton sits between their hands
        const load = state.carry?.[p.id]?.find((q) => q.qty > 0), own = p.hauls?.length ? state.cartons.find((c) => c.uid === p.hauls[0]) : null, c = Math.cos(v.h), n = Math.sin(v.h), q = v.box, k = v.scale;
        contents.carry.push(compose({x: v.x + (c * q.x + n * q.z) * k, y: v.y + q.y * k, z: v.z + (c * q.z - n * q.x) * k, ry: v.h}, mat), [1, 1, 1], null, contents.labelCell(own || (load ? {kind: 'stock', product: load.product} : {kind: 'stock', product: 'pack_dawn'})));
      }
    }
    for (const b of queue.sort((p, q) => q.d - p.d)) bubbles.push(...b.put);          // far ones first, so near ones cover them
    for (const [id, b] of pops) if (b.seen !== t) pops.delete(id);
    crowd.end(); contents.carry.end(); bubbles.end();
    return door;
  }

  // Vacuum: motes stream from the dirt to the nozzle while the amount is falling.
  const amounts = new Map();
  function suction(dt) {
    if (hand.held?.type !== 'vac') { amounts.clear(); return; }
    const yaw = camera.rotation.y, nx = camera.position.x - Math.sin(yaw) * 0.75 + Math.cos(yaw) * 0.25, nz = camera.position.z - Math.cos(yaw) * 0.75 - Math.sin(yaw) * 0.25, ny = camera.position.y - 0.62;
    const feed = (id, x, y, z, amount) => {
      const was = amounts.get(id); amounts.set(id, amount);
      if (dt > 0 && was !== undefined && amount < was) for (let i = 0; i < 6; i++) { const k = (t * 2.4 + i / 6) % 1, a = i * 2.1 + t; lights.push(x + (nx - x) * k + Math.sin(a) * 0.16 * (1 - k), y + (ny - y) * k * k + 0.05, z + (nz - z) * k + Math.cos(a) * 0.16 * (1 - k), 0.13 * (1 - k * 0.6), CELL.spark, 0.5, 0.48, 0.44, 0.6); }
    };
    for (const d of state.dust || []) feed(`d${d.id}`, d.x, 0.05, d.z, d.amount);
    for (const p of sim?.runtime?.customers || []) if (p.dusty > 0) feed(p.id, p.x, 0.5, p.z, p.dusty);
  }

  // Bus ----------------------------------------------------------------------------------------------------
  const off = [], on = (e, fn) => { const r = bus?.on?.(e, fn); if (typeof r === 'function') off.push(r); };
  const reshape = () => { station.build(); sorted = 0; picker.dirty(); contents.setSphere(station.sphere()); light.rooms(); glows.dirty = true; };
  const recount = () => { contents.touch('cartons'); hand.refresh(); lit = '?'; };
  on('furniture:add', ({uid}) => { contents.add(uid); lit = '?'; }); on('furniture:move', ({uid}) => { contents.move(uid); lit = '?'; }); on('furniture:remove', ({uid}) => { contents.remove(uid); lit = '?'; });
  for (const e of ['carton:add', 'carton:change', 'carton:remove', 'order:arrived']) on(e, recount);
  on('slot', ({uid, slot, delta}) => contents.slot(uid, slot, delta)); on('cardslot', ({uid, slot}) => contents.card(uid, slot));
  on('price', () => contents.touch('tags')); on('day:start', () => { contents.touch('tags'); contents.touch('cartons'); });
  on('module', reshape); on('style', reshape);

  contents.syncAll(); reshape();
  document.fonts?.ready?.then(() => Promise.all([document.fonts.load('700 20px Unbounded'), document.fonts.load('600 20px "Red Hat Text"')])).then(() => { paintAll(); contents.tags.reset(); contents.touch('tags'); station.repaintSigns(); icons.clear(); }).catch(() => {});

  // Quality ------------------------------------------------------------------------------------------------
  let ratio = renderer.getPixelRatio(), scale = 1;
  const rescale = () => { const want = Math.min(ratio, quality.cap) * scale; if (Math.abs(renderer.getPixelRatio() - want) > 0.001) renderer.setPixelRatio(want); };
  const sharpness = (n) => {                                                 // set on the card directly; going through three.js would upload every picture again
    const gl = renderer.getContext(), ext = renderer.extensions.get('EXT_texture_filter_anisotropic'); if (!ext) return;
    const max = Math.min(n, renderer.capabilities.getMaxAnisotropy());
    for (const x of [...Object.values(tex), shared.uSurface.value, shared.uSurfaceN.value]) { x.anisotropy = max; const id = renderer.properties.get(x).__webglTexture, kind = x.isDataArrayTexture ? gl.TEXTURE_2D_ARRAY : gl.TEXTURE_2D; if (id) { renderer.state.bindTexture(kind, id); gl.texParameterf(kind, ext.TEXTURE_MAX_ANISOTROPY_EXT, max); x.minFilter = n > 1 ? THREE.LinearMipmapLinearFilter : THREE.LinearMipmapNearestFilter; gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, n > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR_MIPMAP_NEAREST); } }
  };
  function apply(name, k) { quality = LEVELS[name]; scale = k; setLevel(quality.build); station.relevel(); space.setStars(quality.stars); light.setSize(quality.shadow); sharpness(quality.aniso); rescale(); }
  const pace = createPace(apply);
  const order = () => { if (sorted === scene.children.length) return; sorted = scene.children.length; scene.traverse((o) => { if ((o.isMesh || o.isPoints) && !o.material.transparent) for (const [re, n] of DRAW) if (re.test(o.name)) o.renderOrder = n; }); };

  const at = new THREE.Vector3(), world = {
    scene, camera,
    update(dt = 0) {
      if (pace.auto) pace.tick(performance.now()); order();
      t += dt; shared.uTime.value = t;
      contents.update(dt, t);
      if (glows.dirty) layFixed();
      shadows.begin(); lights.begin();
      for (const [x, y, z, s, cell, aspect, turn, a] of fixedShadows) shadows.push(x, y, z, s, cell, 0.05, 0.05, 0.1, a, 1, aspect, turn);
      if (quality.glow) for (const [x, y, z, s, a, c, flat, aspect] of fixedGlows) lights.push(x, y, z, s, CELL.glow, c[0], c[1], c[2], a, flat, aspect);
      const door = drawPeople(dt);
      suction(dt);
      shadows.end(); lights.end();
      station.update(dt, door); space.calm = !!settings.calmSky; space.update(dt, camera); till.update(dt, t);
      const moved = dt > 0 && Math.hypot(camera.position.x - camX, camera.position.z - camZ) / dt > 0.4; camX = camera.position.x; camZ = camera.position.z;
      hand.update(dt, t, moved); camera.updateMatrixWorld();
      light.update(dt, camera, quality.shadow > 1024);
    },
    // The caller sets the pixel ratio first; world trims it to what the current level can afford.
    resize(w, h) { camera.aspect = Math.max(0.1, w / Math.max(1, h)); camera.updateProjectionMatrix(); ratio = renderer.getPixelRatio(); rescale(); },
    // 'low', 'medium', 'high'; anything else watches the frame time and picks for itself.
    setQuality(q) {
      pace.auto = !LEVELS[q]; if (LEVELS[q]) apply(q, 1); else pace.start();
    },
    pick: (ray, max) => picker.pick(ray, max),
    highlight,
    ghost(g) {
      if (!g || !FURN[g.type]) { if (ghost.visible) { ghost.visible = false; contents.hide(null); } return; }
      if (ghostType !== g.type) {
        ghostType = g.type; ghostBody.geometry = contents.model(g.type).body;
        if (pad) ghost.remove(pad);
        if (!pads.has(g.type)) { const m = new THREE.Mesh(footprint(g.type), ghostMat.ok); m.renderOrder = 7; pads.set(g.type, m); }
        ghost.add(pad = pads.get(g.type));
      }
      const T = FURN[g.type];
      contents.hide(g.uid ?? null); lit = '?'; brackets.visible = false;
      ghost.visible = true; ghost.position.set(g.x, T.y || 0, g.z); ghost.rotation.y = g.rot * PI / 2;
      ghostBody.material = pad.material = g.ok ? ghostMat.ok : ghostMat.no; pad.visible = T.mount === 'floor';
    },
    windUp(k) { hand.wind = k; },                                     // how far a throw is drawn back, 0 to 1
    hold(h) { hand.set(h); contents.setHeld(hand.carton()); },
    counterView(uid) {
      const rec = contents.recs.get(uid);
      if (!rec) return null;
      const p = L.localToWorld(rec.f, VIEW.eye[0], VIEW.eye[2]), q = L.localToWorld(rec.f, VIEW.look[0], VIEW.look[2]);
      return {position: new THREE.Vector3(p.x, VIEW.eye[1], p.z), target: new THREE.Vector3(q.x, VIEW.look[1], q.z)};
    },
    fixtureView: (id) => fixtures.view(id, camera),
    setRegister(v) { if (lit.startsWith('furniture')) highlight(null); till.set(v, v && contents.recs.get(v.uid)?.m); },
    prop(name) { hand.prop(name); },
    // Where a screen or a page sits in the window, clockwise from the top left. Null when it is out of reach or hidden.
    screenQuad(name) {
      const c = L.FIXTURE[name] ? fixtures.corners(name) : hand.corners(name); if (!c) return null;
      const el = renderer.domElement, w = el.clientWidth || el.width, h = el.clientHeight || el.height;
      if (L.FIXTURE[name] && at.set(L.FIXTURE[name].x, L.FIXTURE[name].y, L.FIXTURE[name].z).distanceTo(camera.position) > 2) return null;
      camera.updateMatrixWorld(); const out = []; for (const v of c) { v.applyMatrix4(camera.matrixWorldInverse); if (v.z > -0.02) return null; v.applyMatrix4(camera.projectionMatrix); out.push({x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h}); }
      return out;
    },
    portrait: (id, px) => icons.portrait(id, px),
    stats: () => ({calls: light.calls, tris: light.tris, level: Object.keys(LEVELS).find((k) => LEVELS[k] === quality), scale, auto: pace.auto}),
    productIcon: (id, size) => icons.product(id, size),
    furnitureIcon: (id, size) => icons.furniture(id, size),
    dispose() { for (const f of off) f(); },
  };
  world.setQuality(settings.quality);
  return world;
}
