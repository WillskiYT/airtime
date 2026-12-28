// Visual test bench for src/world. Pages: #starter #full #furniture #products #folk #icons #checks
// Add a camera to any page: #full?x=0&y=1.62&z=3&yaw=0&pitch=0&fov=72. Without one, drag to look and use WASD to walk.
import * as THREE from 'three';
import {createWorld, preload} from '../src/world/index.js';
import {shared} from '../src/world/material.js';
import {createBus} from '../src/core/bus.js';
import {createRng} from '../src/core/rng.js';
import {newGame, nextUid} from '../src/core/state.js';
import * as L from '../src/core/layout.js';
import {FURN, FURNITURE} from '../src/data/furniture.js';
import {PRODUCTS, PRODUCT} from '../src/data/products.js';
import {CHIPS} from '../src/core/money.js';
import {drawCard, cardBack, packArt} from '../src/cards/face.js';
import {cardAtlas} from '../src/cards/atlas.js';
import * as cardData from '../src/data/cards.js';
import {STYLES} from '../src/data/styles.js';
import {createSim} from '../src/sim/index.js';

const art = {drawCard, cardBack, packArt, cardAtlas};
const el = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({canvas: el, antialias: true});
window.demo = {ready: false};

const [page, query] = location.hash.slice(1).split('?'), Q = new URLSearchParams(query || ''), num = (k, d) => (Q.has(k) ? +Q.get(k) : d);

function boot(state, {fill = true} = {}) {
  const bus = createBus(), rng = createRng(7), sim = createSim({state, bus, rng, cards: cardData});
  if (fill) stockUp(state);
  const world = createWorld({renderer, state, sim, bus, cards: art, settings: {fov: 72}});
  renderer.setPixelRatio(1);
  const fit = () => { renderer.setSize(innerWidth, innerHeight, false); world.resize(innerWidth, innerHeight); };
  fit(); addEventListener('resize', fit);
  return {state, bus, sim, world, rng};
}
const KEYS = cardData.allKeys();
function stockUp(state, empty = 0.08) {
  let n = 0, k = 0;
  for (const p of PRODUCTS) state.prices[p.id] ??= Math.round((p.market || 500) * 1.1);
  for (const f of state.furniture) {
    const T = FURN[f.type];
    if (T.slots.length) f.slots = T.slots.map((s, i) => { let p, tries = 0; do p = PRODUCTS[(n * 5 + 3 + tries++) % PRODUCTS.length]; while (!L.slotGrid(s, p).cap && tries < 60); n++; const cap = L.slotGrid(s, p).cap; return {product: p.id, qty: (n * 37) % 100 < empty * 100 ? 0 : Math.max(1, Math.round(cap * (0.55 + ((n * 13) % 46) / 100)))}; });
    if (T.cardSlots.length) f.cards = T.cardSlots.map((s, i) => (i % 9 === 4 ? null : {key: KEYS[(k++ * 61) % KEYS.length], grade: T.gradedOnly || k % 5 === 0 ? 1 + (k * 7) % 10 : null, uid: null, price: 250 + (k * 977) % 9000}));
  }
}
function crowdOf(ctx, n, area) {
  const kinds = ['people', 'finfolk', 'mosskin', 'tinhead', 'glimmer', 'pebbler'], out = [], anims = ['walk', 'browse', 'idle', 'browse', 'walk', 'queue', 'reach'], boxes = L.solids(ctx.state), icons = ['heart', 'price', 'empty', 'smile', 'clock', 'dust', 'cards', 'table'];
  for (let i = 0; i < n; i++) {
    let x, z, tries = 0;
    do { x = area[0] + ctx.rng() * (area[1] - area[0]); z = area[2] + ctx.rng() * (area[3] - area[2]); } while (tries++ < 80 && (boxes.some((b) => x > b.x0 - 0.35 && x < b.x1 + 0.35 && z > b.z0 - 0.35 && z < b.z1 + 0.35) || out.some((o) => Math.hypot(o.x - x, o.z - z) < 0.6)));
    const anim = anims[i % anims.length];
    out.push({id: `c${i}`, kind: 'drifter', look: {seed: i * 977 + 5, species: kinds[i % 6], colors: null, scale: 0.92 + (i % 5) * 0.04}, x, z, heading: ctx.rng() * 6.28, anim, speed: anim === 'walk' ? 1.2 : 0, bag: i % 3 ? [] : [{type: 'product', id: 'pack_dawn', price: 300}], dusty: i % 8 === 3 ? 0.8 : 0, bubble: i % 4 === 1 ? {icon: icons[(i >> 2) % icons.length], text: ''} : null, seated: null, patience: i % 5 === 0 ? 0.3 : 1});
  }
  return out;
}
const furn = (state, type, x, z, rot = 0) => { const f = {uid: nextUid(state), type, x, z, rot, slots: FURN[type].slots.map(() => null), cards: FURN[type].cardSlots.map(() => null)}; state.furniture.push(f); return f; };

function fullState() {
  const s = newGame({seed: 5}); s.furniture = []; s.cartons = []; s.modules = []; s.level = 30; s.open = true;
  for (let cz = 0; cz < 4; cz++) for (let cx = -2; cx <= 2; cx++) s.modules.push({cx, cz, kind: cz === 3 && Math.abs(cx) < 2 ? 'storage' : 'shop'});
  Object.assign(s.style, {wall: Q.get('wall') || 'cream', floor: Q.get('floor') || 'dockplate', trim: Q.get('trim') || 'tangerine'});
  const put = (type, x, z, rot) => { const T = FURN[type]; if (T.mount === 'wall') { const w = L.snapToWall(s, type, x, z); if (w && L.canPlace(s, type, w.x, w.z, w.rot).ok) return furn(s, type, w.x, w.z, w.rot); return null; } return L.canPlace(s, type, x, z, rot).ok ? furn(s, type, x, z, rot) : null; };
  for (const x of [3.2, 6.2, 9.2]) put('counter', x, -2.2, 2);
  for (let i = 0; i < 6; i++) put('shelf_wall', -14.6, -1.4 - i * 1.85, 1);
  for (let i = 0; i < 6; i++) put('shelf_tall', 14.6, -1.4 - i * 1.85, 3);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) put('shelf_double', -11.5 + c * 2.4, -4.2 - r * 2.5, 0);
  for (let i = 0; i < 4; i++) put('pod_stand', 1.7 + i * 1.1, -5.4, 0);
  for (let i = 0; i < 3; i++) { put('case_table', 2 + i * 2, -7.6, 0); put('case_glass', 9 + i * 2, -7.6, 0); put('case_vault', -14.4 + i * 1.4, -17.5, 0); }
  for (let i = 0; i < 4; i++) { put('play_small', 1.5 + i * 2.4, -10.8, 0); put('play_big', 1.6 + i * 3, -14.2, 0); }
  put('showcase', -1.4, -3, 0); put('showcase', 1.4, -3, 0); put('bench', 11.6, -17.4, 0); put('packbot', 13.6, -17.4, 0); put('purifier', 0.2, -8.6, 0); put('purifier', -14.6, -13.5, 1); put('recycler', 14.5, -14, 3);
  put('plant_fern', -2.6, -0.6); put('plant_fern', 2.6, -0.6); put('plant_coil', 14.5, -12.8); put('lamp_orb', -13, -13.6); put('lamp_orb', 13.4, -11.8); put('rug_orbit', 0, -3.4); put('tank_jelly', -9.8, -17.4, 0); put('statue_drift', 0.1, -6.2, 0); put('arcade_pod', -12.2, -14.6, 0); put('arcade_pod', -11.2, -14.6, 0);
  for (const [t, x, z] of [['case_wall', -14.7, -15.6], ['case_wall', 14.7, -15.6], ['poster_dawn', -4.4, -17.8], ['poster_rings', 4.4, -17.8], ['poster_abyss', -2.0, -17.8], ['poster_fall', 2.0, -17.8], ['sign_neon', -14.8, -12.6], ['sign_neon', 14.8, -12.6]]) put(t, x, z);
  for (let r = 0; r < 2; r++) for (let c = 0; c < 5; c++) put('rack_large', -6.9 + c * 2.9, -19.8 - r * 3, 0);
  put('rack_small', 8, -19.4, 3);
  const racks = s.furniture.filter((f) => FURN[f.type].rackSlots.length);
  let n = 0;
  for (const f of racks) FURN[f.type].rackSlots.forEach((_, slot) => { if (n++ % 7 < 5) { const p = PRODUCTS[n % PRODUCTS.length]; s.cartons.push({uid: nextUid(s), kind: 'stock', product: p.id, qty: p.carton, furn: null, x: 0, z: 0, rot: 0, where: 'rack', rack: {uid: f.uid, slot}}); } });
  for (let i = 0; i < 26; i++) { const c = i % 20, p = PRODUCTS[(i * 3) % PRODUCTS.length]; s.cartons.push({uid: nextUid(s), kind: i % 6 === 5 ? 'furniture' : 'stock', product: p.id, qty: p.carton, furn: 'counter', x: L.PAD.x + (c % 5 - 2) * 0.62, z: L.PAD.z + (Math.floor(c / 5) - 1.5) * 0.56, rot: 0, where: 'floor', rack: null}); }
  for (let i = 0; i < 9; i++) s.dust.push({id: 9000 + i, x: -8 + i * 1.7, z: -9.4 - (i % 3) * 1.5, amount: 0.3 + (i % 4) * 0.3});
  return s;
}
function checkoutDemo(ctx) {                                               // a customer paying at every counter, players at the tables
  const run = ctx.sim.runtime, spots = [];
  for (const f of ctx.state.furniture.filter((x) => x.type === 'counter')) {
    const w = L.localToWorld(f, 0, 0.85), items = ['pack_dawn', 'plush_a', 'sleeves_star', 'game_dock', 'dice_moon', 'binder_crew'].map((id, i) => ({type: 'product', id, price: 400, scanned: i < 2}));
    items.push({type: 'card', ref: {key: KEYS[77], grade: null}, price: 900, scanned: false});
    run.counters[f.uid] = {customerId: 'x', operator: 'player', phase: 'scan', items, total: 0, queue: []};
    spots.push({...w, heading: f.rot * Math.PI / 2 + Math.PI, anim: 'pay'});
    const s = L.localToWorld(f, 0, -0.75); run.crew.push({id: `w${f.uid}`, kind: 'crew', look: {seed: f.uid, species: 'people'}, x: s.x, z: s.z, heading: f.rot * Math.PI / 2, anim: 'scan', speed: 0, bag: [], dusty: 0, bubble: null, seated: null, patience: 1});
  }
  for (const f of ctx.state.furniture.filter((x) => FURN[x.type].seats.length)) FURN[f.type].seats.forEach((s, seat) => { if ((f.uid + seat) % 4 !== 3) spots.push({...L.localToWorld(f, s.x, s.z), heading: 0, anim: 'play', seated: {uid: f.uid, seat}}); });
  return spots;
}
function finish(ctx, view, extra = {}) {
  const {world} = ctx, cam = world.camera, v = {x: num('x', view.x ?? 0), y: num('y', view.y ?? 1.62), z: num('z', view.z ?? 3.2), yaw: num('yaw', view.yaw ?? 0), pitch: num('pitch', view.pitch ?? 0), fov: num('fov', view.fov ?? 72)};
  cam.fov = v.fov; cam.position.set(v.x, v.y, v.z); cam.rotation.set(v.pitch, v.yaw, 0, 'YXZ'); world.resize(innerWidth, innerHeight); cam.updateMatrixWorld();
  for (let i = 0; i < 90; i++) world.update(1 / 60);
  renderer.info.reset(); renderer.render(world.scene, cam);
  const i = renderer.info.render, out = {calls: i.calls, triangles: i.triangles, ...extra};
  const keys = new Set(); addEventListener('keydown', (e) => keys.add(e.code)); addEventListener('keyup', (e) => keys.delete(e.code));
  document.getElementById('stage').addEventListener('mousemove', (e) => { if (e.buttons) { v.yaw -= e.movementX * 0.004; v.pitch -= e.movementY * 0.004; } });
  let last = performance.now();
  if (!Q.has('still')) renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.05, (now - last) / 1000), s = (keys.has('ShiftLeft') ? 7 : 3) * dt; last = now;
    const f = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0), r = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
    v.x += (-Math.sin(v.yaw) * f + Math.cos(v.yaw) * r) * s; v.z += (-Math.cos(v.yaw) * f - Math.sin(v.yaw) * r) * s;
    cam.position.set(v.x, v.y, v.z); cam.rotation.set(v.pitch, v.yaw, 0, 'YXZ'); world.update(dt); renderer.render(world.scene, cam);
  });
  window.demo.ctx = ctx; window.demo.shared = shared; window.demo.styles = STYLES;
  window.demo.look = (x, y, z, yaw = 0, pitch = 0, fov = 72, n = 30) => { Object.assign(v, {x, y, z, yaw, pitch, fov}); cam.fov = fov; cam.position.set(x, y, z); cam.rotation.set(pitch, yaw, 0, 'YXZ'); world.resize(innerWidth, innerHeight); cam.updateMatrixWorld(); for (let i = 0; i < n; i++) world.update(1 / 30); return window.demo.shot(); };
  window.demo.shot = () => { renderer.info.reset(); renderer.render(world.scene, cam); return {calls: renderer.info.render.calls, triangles: renderer.info.render.triangles}; };
  return out;
}
const pages = {
  starter() { const s = newGame({seed: 3}); s.open = Q.has('open'); const ctx = boot(s); if (Q.has('people')) ctx.sim.runtime.customers.push(...crowdOf(ctx, num('people', 6), [-2.6, 2.6, -10, 3])); return finish(ctx, {}); },
  full() {
    const s = fullState(), ctx = boot(s), n = 25, folk = [];
    const spots = checkoutDemo(ctx); ctx.sim.runtime.customers.length = 0;
    crowdOf(ctx, n - ctx.sim.runtime.crew.length, [-13, 13, -17, 4]).forEach((p, i) => { if (spots[i] && i < 12) Object.assign(p, spots[i], {bubble: null, dusty: 0}); folk.push(p); });
    ctx.sim.runtime.customers.push(...folk);
    return finish(ctx, {z: -0.8, yaw: 0.5}, {people: folk.length + ctx.sim.runtime.crew.length, furniture: s.furniture.length, types: new Set(s.furniture.map((f) => f.type)).size, units: s.furniture.reduce((k, f) => k + (f.slots || []).reduce((a, q) => a + (q?.qty || 0), 0), 0), cartons: s.cartons.length});
  },
  furniture() {
    const s = newGame({seed: 5}); s.furniture = []; s.cartons = []; s.modules = []; for (let cz = 0; cz < 4; cz++) for (let cx = -2; cx <= 2; cx++) s.modules.push({cx, cz, kind: 'shop'});
    let i = 0;
    for (const t of FURNITURE) { const x = (i % 7 - 3) * 2.6, z = -4 - Math.floor(i / 7) * 2.9; furn(s, t.id, x, z, 0); i++; }
    return finish(boot(s, {fill: !Q.has('bare')}), {x: 0, y: 2.0, z: -1.2, pitch: -0.2});
  },
  products() {
    const s = newGame({seed: 5}); s.furniture = []; s.cartons = []; let i = 0;
    const list = [...PRODUCTS];
    for (let k = 0; k < 6; k++) { const f = furn(s, 'shelf_tall', -1.75 + (k % 3) * 1.75, k > 2 ? -7 : -4, 0); f.slots = FURN.shelf_tall.slots.map((q) => { const j = list.findIndex((p) => L.slotGrid(q, p).cap); if (j < 0) return null; const [p] = list.splice(j, 1); i++; return {product: p.id, qty: L.slotGrid(q, p).cap}; }); }
    const ctx = boot(s, {fill: false}); for (const p of PRODUCTS) s.prices[p.id] = p.market || 1400;
    return finish(ctx, {x: -0.35, y: 1.25, z: -1.5}, {placed: i});
  },
  folk() {
    const s = newGame({seed: 5}); s.furniture = []; s.cartons = []; s.modules.push({cx: 1, cz: 0, kind: 'shop'}, {cx: -1, cz: 0, kind: 'shop'});
    const t1 = furn(s, 'play_small', 3.5, -3.6, 1), ctx = boot(s), anims = ['idle', 'walk', 'browse', 'reach', 'queue', 'pay', 'cheer', 'sad', 'scan', 'carry', 'clean'], kinds = ['people', 'finfolk', 'mosskin', 'tinhead', 'glimmer', 'pebbler'], icons = ['heart', 'price', 'empty', 'clock', 'deal', 'dust', 'cards', 'table', 'search', 'crowd', 'star'];
    anims.forEach((anim, i) => { const crew = ['scan', 'carry', 'clean'].includes(anim); (crew ? ctx.sim.runtime.crew : ctx.sim.runtime.customers).push({id: `p${i}`, kind: crew ? 'crew' : 'x', look: {seed: i * 991 + 17 + num('seed', 0), species: kinds[i % 6]}, x: (i % 6 - 2.6) * 0.85 - 0.6, z: -3 - Math.floor(i / 6) * 1.3, heading: 0.15, anim, speed: 0, bag: i % 3 === 1 ? [1] : [], dusty: i === 0 ? 1 : 0, bubble: {icon: icons[i], text: ''}, patience: i === 4 ? 0.3 : 1}); });
    for (const seat of [0, 1]) ctx.sim.runtime.customers.push({id: `s${seat}`, kind: 'x', look: {seed: 5 + seat * 3, species: kinds[seat + 1]}, x: 3.5, z: -3.6, heading: 0, anim: seat ? 'play' : 'sit', speed: 0, bag: [], dusty: 0, bubble: null, seated: {uid: t1.uid, seat}, patience: 1});
    return finish(ctx, {x: 0, y: 1.3, z: -0.4, pitch: -0.12, fov: 60});
  },
  // Behind the till with someone paying: ?phase=scan|tap|chips. Reports how large every key and tray is on screen.
  counter() {
    const s = newGame({seed: 3}); s.open = true; const ctx = boot(s), {world, sim} = ctx, f = s.furniture.find((q) => q.type === 'counter'), w = L.localToWorld(f, 0, 0.9), phase = Q.get('phase') || 'scan';
    const items = ['pack_dawn', 'pack_dawn', 'bbox_dawn', 'sleeves_star', 'deck_dawn', 'dice_moon'].map((id, i) => ({type: 'product', id, price: PRODUCT[id].market, scanned: phase !== 'scan' || i < 2})); items.push({type: 'card', ref: {key: KEYS[7], grade: null}, price: 900, scanned: phase !== 'scan'});
    const total = 7425, view = {uid: f.uid, phase: phase === 'scan' ? 'scan' : 'pay', method: phase === 'tap' ? 'tap' : 'chips', items, total, tendered: 10000, changeDue: 2575, entry: phase === 'tap' ? 742 : 0, given: [2000, 500], givenTotal: 2500, hint: phase === 'chips' ? 50 : null};
    sim.runtime.counters[f.uid] = {customerId: 'x', operator: 'player', phase: view.phase, method: view.method, items, total, queue: []};
    sim.runtime.customers.push({id: 'x', kind: 'x', look: {seed: num('seed', 44)}, ...w, heading: f.rot * Math.PI / 2 + Math.PI, anim: 'pay', speed: 0, bag: [1], dusty: 0, bubble: null, seated: null, patience: 1});
    const cam = world.camera, pose = world.counterView(f.uid), up = world.update; cam.fov = 72; world.update = (dt) => { world.setRegister(view); up(dt); };
    const out = finish(ctx, {}); cam.position.copy(pose.position); cam.lookAt(pose.target); cam.updateMatrixWorld(); for (let i = 0; i < 60; i++) world.update(1 / 30);
    const ray = new THREE.Raycaster(), seen = {}; for (let y = 1; y < innerHeight; y += 2) for (let x = 1; x < innerWidth; x += 2) { ray.setFromCamera(new THREE.Vector2(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2), cam); const h = world.pick(ray, 6); if (!h) continue; const k = h.kind === 'counterPart' ? h.part : h.kind === 'checkoutItem' ? `item:${h.slot}` : null; if (!k) continue; const b = (seen[k] ||= [x, x, y, y]); b[0] = Math.min(b[0], x); b[1] = Math.max(b[1], x); b[2] = Math.min(b[2], y); b[3] = Math.max(b[3], y); }
    window.demo.boxes = seen; world.highlight(null); window.demo.shot(); return {...out, sizes: Object.fromEntries(Object.entries(seen).map(([k, b]) => [k, `${b[1] - b[0]}x${b[3] - b[2]}`]))};
  },
  // The real simulation running the starter shop for a while (seconds=120).
  live() {
    const s = newGame({seed: 11}), log = {}, big = Q.has('big'); s.level = num('level', 12); s.money = 5e6;
    if (big) {
      s.modules.push({cx: 1, cz: 0, kind: 'shop'}, {cx: 1, cz: 1, kind: 'shop'}, {cx: -1, cz: 1, kind: 'storage'});
      for (const [t, x, z, r] of [['play_small', 6, -3, 0], ['play_small', 6, -8, 0], ['shelf_double', 4.4, -10.5, 0], ['case_glass', 7.6, -10.8, 0], ['rack_small', -8.2, -9, 1]]) furn(s, t, x, z, r);
      s.dust.push({id: 9001, x: 0.4, z: -7, amount: 0.8});
    }
    const ctx = boot(s), {sim, world, state} = ctx;
    if (big) for (const id of ['pim', 'bosk', 'fennimo']) { const h = sim.hire(id); log[id] = h.ok || h.reason; }
    const r = sim.setOpen(true); log.open = r.ok || r.reason; let peak = 0, seated = 0, icons = new Set(), anims = new Set();
    for (let i = 0; i < num('seconds', 120) * 20; i++) { sim.tick(0.05); world.update(0.05); const P = [...sim.runtime.customers, ...sim.runtime.crew]; peak = Math.max(peak, P.length); for (const p of P) { anims.add(p.anim); if (p.bubble) icons.add(p.bubble.icon); if (p.seated) seated++; } }
    let units = 0; world.scene.traverse((o) => { if (o.name?.startsWith('stock:')) units += o.count; });
    const shelf = state.furniture.reduce((n, f) => n + (f.slots || []).reduce((k, q) => k + (q?.qty || 0), 0), 0), tills = Object.values(sim.runtime.counters).reduce((n, c) => n + c.items.filter((q) => q.type === 'product').length, 0);
    return finish(ctx, {z: -0.6}, {...log, peak, seated, anims: [...anims].join(), icons: [...icons].join(), unitsDrawn: units, unitsExpected: shelf + tills});
  },
  // Aim at every usable spot from where a player would stand, then drive each bus event and look at the result.
  checks() {
    const s = newGame({seed: 5}); s.furniture = []; s.cartons = []; s.modules = []; for (let cz = 0; cz < 4; cz++) for (let cx = -2; cx <= 2; cx++) s.modules.push({cx, cz, kind: cz === 3 && cx === 0 ? 'storage' : 'shop'});
    FURNITURE.forEach((t, i) => { const f = furn(s, t.id, (i % 7 - 3) * 3.4, -4 - Math.floor(i / 7) * 3.1, i % 4); if (t.mount === 'wall') { const w = L.snapToWall(s, t.id, -14.8, -1 - (i % 6) * 2, 9); if (w) Object.assign(f, w); } });
    const ctx = boot(s), {world, state, bus, sim} = ctx, ray = new THREE.Raycaster(), fails = []; let tried = 0;
    const want = (name, ok, got) => { tried++; if (!ok) fails.push(`${name}: ${JSON.stringify(got)}`); };
    const aim = (from, to, max = 3.4) => { ray.set(new THREE.Vector3(...from), new THREE.Vector3(...to).sub(new THREE.Vector3(...from)).normalize()); return world.pick(ray, max); };
    const at = (f, lx, ly, lz) => { const w = L.localToWorld(f, lx, lz); return [w.x, ly + (FURN[f.type].y || 0), w.z]; };
    world.update(1 / 60);
    for (const f of state.furniture) {
      const T = FURN[f.type], base = T.y || 0;
      T.slots.forEach((q, i) => { for (const dx of [0, q.w * 0.3]) { const h = aim(at(f, q.x * 0.6, 1.62, q.face * (T.size[2] / 2 + 0.95)), at(f, q.x + dx, q.y + q.h * 0.4, q.z + q.face * q.d / 2)); want(`${f.type} slot ${i}`, h?.kind === 'slot' && h.slot === i && h.uid === f.uid, h); } });
      T.cardSlots.forEach((q, i) => { const e = at(f, q.x * 0.5, 1.62 - base, T.size[2] / 2 + 0.8), h = aim(e, at(f, q.x, q.y + 0.09 * Math.cos(q.tilt), q.z - 0.09 * Math.sin(q.tilt))); want(`${f.type} card ${i}`, h?.kind === 'cardSlot' && h.slot === i, h); });
      T.rackSlots.forEach((q, i) => { const h = aim(at(f, q.x, 1.62, 1.35), at(f, q.x, q.y + 0.15, 0.2)); want(`${f.type} rack ${i}`, h?.kind === 'rackSlot' && h.slot === i, h); });
      if (!T.slots.length && !T.cardSlots.length && !T.rackSlots.length) { const h = aim(at(f, 0.1, 1.62 - base, T.size[2] / 2 + 1), at(f, 0, T.size[1] * 0.5, 0)); want(`${f.type} body`, h?.kind === 'furniture' && h.uid === f.uid, h); }
    }
    want('sign', aim([2, 1.62, 1.8], [2.05, 2.46, 0.12])?.kind === 'openSign', aim([2, 1.62, 1.8], [2.05, 2.46, 0.12]));
    want('sign from inside', aim([2, 1.62, -1.6], [2.05, 2.46, -0.12])?.kind === 'openSign', aim([2, 1.62, -1.6], [2.05, 2.46, -0.12]));
    // Wall fixtures: found where the layout says, and square on when leaned in.
    const cam = world.camera, good = (q) => !!q && q.every((a, i) => { const b = q[(i + 1) % 4], c = q[(i + 2) % 4]; return (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x) > 0; }); cam.fov = 72; cam.updateProjectionMatrix();
    for (const q of L.FIXTURES) { const n = Math.cos(q.heading), h = aim([q.x + 0.2, 1.62, q.z + n * 1.4], [q.x, q.y, q.z]); want(`fixture ${q.id}`, h?.kind === 'fixture' && h.id === q.id, h); const v = world.fixtureView(q.id); cam.position.copy(v.position); cam.lookAt(v.target); cam.updateMatrixWorld(); const c = world.screenQuad(q.id); want(`screen ${q.id}`, good(c), c); }
    for (const n of ['binder', 'scanner', 'receipt']) { world.prop(n); for (let i = 0; i < 30; i++) world.update(1 / 30); want(`prop ${n}`, good(world.screenQuad(n)), world.screenQuad(n)); } world.prop(null); for (let i = 0; i < 30; i++) world.update(1 / 30); want('prop put away', !world.screenQuad('binder'), null);
    // Till: every key, tray, laid-out chip and the customer's hand answer from the staff side, and only while you serve.
    { const f = state.furniture.find((q) => q.type === 'counter'), v = {uid: f.uid, phase: 'pay', method: 'chips', items: [], total: 7425, tendered: 10000, changeDue: 2575, entry: 0, given: [2000, 500], givenTotal: 2500, hint: 50}, parts = new Set(), sweep = () => { parts.clear(); const p = world.counterView(f.uid); cam.position.copy(p.position); cam.lookAt(p.target); cam.updateMatrixWorld(); for (let y = -1; y < 1; y += 0.025) for (let x = -1; x < 1; x += 0.015) { ray.setFromCamera(new THREE.Vector2(x, y), cam); const h = world.pick(ray, 6); if (h?.kind === 'counterPart' && h.uid === f.uid) parts.add(h.part); } };
      cam.aspect = 16 / 9; cam.updateProjectionMatrix(); sweep(); want('till closed to visitors', parts.size === 0, [...parts]);
      sim.runtime.counters[f.uid] = {customerId: null, operator: 'player', phase: 'pay', method: 'chips', items: [], total: 7425, queue: []}; world.setRegister(v); world.update(1 / 30); sweep();
      for (const p of [...'0123456789'].map((k) => `key:${k}`).concat('key:back', 'key:ok', CHIPS.map((c) => `chip:${c}`), 'tray', 'tray:2000', 'tray:500', 'hand')) want(p, parts.has(p), [...parts]);
      delete sim.runtime.counters[f.uid]; world.setRegister(null); world.update(1 / 30); }
    { const c = world.portrait('w1', 96); want('portrait', !c || c.width === 96, c && c.width); }
    want('floor', aim([0, 1.62, 3], [0, 0, 2])?.kind === 'floor', null); want('wall', aim([-4, 1.62, 1], [-4, 0.4, 0])?.kind === 'wall', aim([-4, 1.62, 1], [-4, 0.4, 0]));
    // Pile of three cartons: the top one is the one you can reach.
    const mk = (product, x, z) => { const c = {uid: nextUid(state), kind: 'stock', product, qty: 8, furn: null, x, z, rot: 1, where: 'floor', rack: null}; state.cartons.push(c); bus.emit('carton:add', {uid: c.uid}); return c; };
    const pile = [mk('pack_dawn', 4, 2), mk('dice_moon', 4, 2), mk('mat_harbor', 4, 2)]; world.update(1 / 60);
    pile.forEach((c, i) => { const h = aim([4, 1.62, 3.4], [4, 0.2 + i * 0.4, 2.2]); want(`carton level ${i}`, h?.kind === 'carton' && h.uid === c.uid, h); });
    pile[0].where = 'held'; bus.emit('carton:change', {uid: pile[0].uid}); world.update(1 / 60); { const h = aim([4, 1.62, 3.4], [4, 0.2, 2.2]); want('pile settles', h?.uid === pile[1].uid, h); }
    // Slots.
    const units = () => { let n = 0; world.scene.traverse((o) => { if (o.name?.startsWith('stock:')) n += o.count; }); return n; }, total = () => state.furniture.reduce((n, f) => n + (f.slots || []).reduce((k, q) => k + (q?.qty || 0), 0), 0);
    want('units drawn match stock', units() === total(), [units(), total()]);
    const sh = state.furniture.find((f) => f.type === 'shelf_double'); sh.slots[2].qty -= 1; bus.emit('slot', {uid: sh.uid, slot: 2, delta: -1}); sh.slots[7].qty = 0; bus.emit('slot', {uid: sh.uid, slot: 7, delta: -3}); sh.slots[8] = {product: 'bbox_dawn', qty: 4}; bus.emit('slot', {uid: sh.uid, slot: 8, delta: 0}); world.update(0.3);
    want('units after slot events', units() === total(), [units(), total()]);
    const ct = state.furniture.find((f) => f.type === 'case_table'); ct.cards[0] = null; bus.emit('cardslot', {uid: ct.uid, slot: 0}); world.update(0.1);
    // Moving, previewing, removing.
    const before = units(); world.ghost({type: sh.type, uid: sh.uid, x: 0, z: -2.5, rot: 0, ok: true}); world.update(0.1); want('ghost hides the piece', units() < before, units()); world.ghost(null); world.update(0.1); want('and brings it back', units() === before, units());
    sh.x += 0.4; bus.emit('furniture:move', {uid: sh.uid}); world.update(0.1); { const q = FURN.shelf_double.slots[0], h = aim(at(sh, q.x, 1.5, 1.4), at(sh, q.x, q.y + 0.1, q.z + q.d / 2)); want('pick after move', h?.uid === sh.uid && h.kind === 'slot', h); }
    const gone = state.furniture.splice(state.furniture.indexOf(sh), 1)[0]; bus.emit('furniture:remove', {uid: gone.uid}); world.update(0.1); want('units after removal', units() === total(), [units(), total()]);
    state.furniture.push(gone); bus.emit('furniture:add', {uid: gone.uid}); world.update(0.1); want('units after adding back', units() === total(), [units(), total()]);
    // People: a bystander is see-through for picking, a dusty one is not, crew always answer.
    const p = {id: 'q1', kind: 'drifter', look: {seed: 4}, x: -8, z: 4, heading: 0, anim: 'idle', speed: 0, bag: [], dusty: 0, bubble: null, seated: null, patience: 1}; sim.runtime.customers.push(p); world.update(1 / 60);
    p.dusty = 0.9; { const h = aim([-8, 1.62, 6], [-8, 0.8, 4]); want('dusty visitor', h?.kind === 'customer' && h.uid === 'q1', h); }
    state.dust.push({id: 77, x: -10, z: 4, amount: 0.6}); { const h = aim([-10, 1.62, 6], [-10, 0, 4]); want('dust', h?.kind === 'dust' && h.uid === 77, h); }
    state.style.wall = 'cream'; state.modules[17].kind = 'shop'; const tm = performance.now(); bus.emit('module', {cx: 0, cz: 3, kind: 'shop'}); const rebuildMs = Math.round(performance.now() - tm);
    state.prices.pack_dawn = 555; bus.emit('price', {product: 'pack_dawn'}); bus.emit('style'); bus.emit('day:start');
    want('view', !!world.counterView(state.furniture.find((f) => f.type === 'counter').uid) && world.counterView(99999) === null, null);
    for (const q of ['low', 'medium', 'high', 'auto', undefined]) world.setQuality(q);
    for (const h of [{type: 'carton', uid: pile[0].uid}, {type: 'vac'}, {type: 'pack', product: 'prism_fall'}, {type: 'carton', uid: 12345}, null]) { world.hold(h); world.update(0.02); renderer.render(world.scene, world.camera); }
    for (const f of state.furniture) { world.highlight({kind: 'furniture', uid: f.uid, slot: null}); FURN[f.type].cardSlots.forEach((_, slot) => world.highlight({kind: 'cardSlot', uid: f.uid, slot})); } world.highlight({kind: 'openSign'}); world.highlight({kind: 'customer', uid: 'q1'}); world.highlight(null);
    // Cost of the calls made every frame.
    const cost = (fn, n = 2000) => { const t0 = performance.now(); for (let i = 0; i < n; i++) fn(i); return +((performance.now() - t0) / n).toFixed(3); };
    const pickMs = cost((i) => { ray.set(new THREE.Vector3(-3.4 + Math.sin(i), 1.62, -5.6), new THREE.Vector3(Math.sin(i * 0.1), -0.4, Math.cos(i * 0.1)).normalize()); world.highlight(world.pick(ray, 3.4)); }), updateMs = cost(() => world.update(1 / 60), 600);
    return finish(ctx, {}, {tried, failed: fails.length, fails: fails.slice(0, 14), rebuildMs, pickMs, updateMs});
  },
  icons() {
    const ctx = boot(newGame({seed: 5})), box = document.createElement('div'); box.style.cssText = 'position:fixed;inset:0;overflow:auto;background:#f6efe2;color:#0d1b2a;display:flex;flex-wrap:wrap;gap:4px;padding:8px;font-size:10px';
    const t0 = performance.now();
    for (const [list, fn] of [[PRODUCTS, ctx.world.productIcon], [FURNITURE, ctx.world.furnitureIcon]]) for (const p of list) { const d = document.createElement('div'), c = fn(p.id, 112); d.style.cssText = 'width:118px;text-align:center'; c.style.cssText = 'width:112px;height:112px;background:#e6d3b1;border-radius:12px'; d.append(c, document.createElement('br'), p.name); box.append(d); }
    document.getElementById('ui').append(box);
    const ms = Math.round(performance.now() - t0); return {...finish(ctx, {}), iconMs: ms, cached: ctx.world.productIcon('pack_dawn', 112) === ctx.world.productIcon('pack_dawn', 112)};
  },
};
(async () => { await document.fonts.load('700 20px Unbounded'); await document.fonts.load('600 20px "Red Hat Text"'); await document.fonts.ready; window.demo.load = await preload(); window.demo.result = await (pages[page] || pages.starter)(); await new Promise((r) => setTimeout(r, 50)); window.demo.ready = true; })();
