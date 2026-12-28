// The interface on its own: the real simulation behind it, no 3D shop.
//   ?scene=new | mid | late | title     &bare hides the button strip     &silent runs without any audio support
//   &world puts the real shop behind the panels and uses its product pictures
// Card faces and product pictures use the real modules when they exist and simple stand-ins when they do not.
import * as THREE from 'three';
import {createWorld} from '../src/world/index.js';
import {createBus} from '../src/core/bus.js';
import {createRng} from '../src/core/rng.js';
import {newGame, nextUid, loadSettings, saveSettings, saveGame, saveInfo} from '../src/core/state.js';
import * as data from '../src/data/cards.js';
import {PRODUCTS, PRODUCT} from '../src/data/products.js';
import {FURN} from '../src/data/furniture.js';
import * as L from '../src/core/layout.js';
import {createSim} from '../src/sim/index.js';
import {createUI} from '../src/ui/index.js';
import {createAudio} from '../src/audio/index.js';
import {createDuelScreen} from '../src/duel/screen.js';

const q = new URLSearchParams(location.search), scene = q.get('scene') || 'new', root = document.getElementById('ui');
let art = {};
try { art = require('../src/cards/index.js'); } catch { art = {}; }

// Stand-ins ----------------------------------------------------------------------------------------------------------
const made = new Map();
const cached = (key, w, h, paint) => { if (!made.has(key)) { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); made.set(key, c); } return made.get(key); };
const hue = (s) => [...s].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 7);
function drawCard(key, {w = 220, grade = null} = {}) {
  return cached(`${key}:${w}:${grade}`, w, Math.round(w * 1.4), (g, W, H) => {
    const i = data.cardInfo(key), el = data.ELEMENTS.find((e) => e.id === i.element), k = W / 100;
    g.fillStyle = '#f6efe2'; g.beginPath(); g.roundRect(0, 0, W, H, 6 * k); g.fill();
    const f = g.createLinearGradient(0, 0, W, H); ['#f6efe2', '#bfe9ff', '#d9b5ff', '#ffc845', '#ff9a6b', '#ff7fa8'].slice(0, i.finish + 1).forEach((c, n, a) => f.addColorStop(a.length > 1 ? n / (a.length - 1) : 0, c));
    g.fillStyle = f; g.fillRect(4 * k, 4 * k, W - 8 * k, H - 8 * k); g.fillStyle = el.color; g.fillRect(9 * k, 20 * k, W - 18 * k, 62 * k);
    g.fillStyle = `hsl(${hue(i.name)} 60% 78%)`; g.beginPath(); g.ellipse(W / 2, 55 * k, 22 * k, 18 * k, 0, 0, 7); g.fill();
    g.fillStyle = '#0d1b2a'; for (const x of [-8, 8]) { g.beginPath(); g.arc(W / 2 + x * k, 51 * k, 3 * k, 0, 7); g.fill(); }
    g.font = `700 ${8 * k}px Red Hat Text`; g.fillText(i.name.slice(0, 18), 9 * k, 15 * k); g.font = `${7 * k}px Red Hat Text`; g.fillText(`${i.set} ${i.num}`, 9 * k, 94 * k);
    if (grade) { g.fillStyle = '#0d1b2a'; g.fillRect(0, 0, W, 17 * k); g.fillStyle = '#ffc845'; g.font = `700 ${11 * k}px Red Hat Text`; g.fillText(`Grade ${grade}`, 8 * k, 12 * k); }
  });
}
const box = (id, s, kind) => cached(`${kind}:${id}`, s, s, (g) => { g.fillStyle = `hsl(${hue(id)} 62% 60%)`; g.beginPath(); g.roundRect(s * 0.22, s * 0.16, s * 0.56, s * 0.68, s * 0.08); g.fill(); g.fillStyle = '#0d1b2a55'; g.fillRect(s * 0.22, s * 0.6, s * 0.56, s * 0.1); });
const eye = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 60); eye.position.set(1.2, 1.62, -0.6); eye.lookAt(3.4, 1.1, -7); eye.updateMatrixWorld();
let world = {camera: eye, productIcon: (id, s) => box(id, s, 'p'), furnitureIcon: (id, s) => box(id, s, 'f')}, renderWorld = null;
// Stands in for the objects in the shop: ?quads=flat, tilt (seen from the side), small (too far away to read) or none.
const SHAPES = {console: [0.5, 0.48, 1.62, 0.84], board: [0.5, 0.5, 1.46, 0.9], gradebox: [0.5, 0.5, 1.25, 0.86], scanner: [0.77, 0.62, 0.74, 0.66], binder: [0.5, 0.52, 1.62, 0.92], receipt: [0.5, 0.52, 0.6, 0.92]};
const HELD = ['scanner', 'binder', 'receipt'], TILT = {console: [0, 0.03, -0.01, -0.02], board: [0.035, -0.01, 0.01, 0.025], gradebox: [0.02, 0, 0.02, -0.01], scanner: [0.03, -0.02, 0.05, -0.01], binder: [0.03, 0.02, -0.02, -0.02], receipt: [0.02, 0, -0.02, 0.015]};
function mockObjects(mode) {
  let up = null, since = 0; const stage = document.getElementById('stage'), g = stage.getContext('2d');
  world.prop = (name) => { if (name !== up) { up = name; since = performance.now(); } window.demo && (demo.prop = name); };
  world.station = null;
  world.screenQuad = (name) => {
    if (mode === 'none' || !SHAPES[name]) return null;
    const age = performance.now() - since;
    if (HELD.includes(name) ? up !== name || age < 80 : world.station !== name) return null;
    const [cx, cy, ratio, tall] = SHAPES[name], k = mode === 'small' ? 0.35 : 1, H = Math.min(tall * innerHeight, innerWidth * 0.95 / ratio) * k, W = H * ratio, t = mode === 'tilt' ? TILT[name] : [0, 0, 0, 0], drop = HELD.includes(name) ? Math.max(0, 1 - age / 350) * innerHeight * 0.12 : 0, x = Math.min(cx * innerWidth, innerWidth - W / 2 - 24), y = Math.min(cy * innerHeight + drop, innerHeight - H / 2 - 4 + drop);
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b], i) => ({x: x + a * W / 2 + t[(i + 1) % 4] * W, y: y + b * H / 2 + t[i] * H}));
  };
  renderWorld = () => {
    if (stage.width !== innerWidth || stage.height !== innerHeight) { stage.width = innerWidth; stage.height = innerHeight; } g.clearRect(0, 0, innerWidth, innerHeight);
    for (const n of [world.station, up]) { const q = n && world.screenQuad(n); if (!q) continue; g.beginPath(); q.forEach((p) => g.lineTo(p.x, p.y)); g.closePath(); g.lineWidth = 26; g.lineJoin = 'round'; g.strokeStyle = '#0b0b0c'; g.fillStyle = n === 'board' ? '#3b342b' : '#0b0b0c'; g.stroke(); g.fill(); }
  };
}
function realWorld(ctx) {
  const renderer = new THREE.WebGLRenderer({canvas: document.getElementById('stage'), antialias: true}); renderer.outputColorSpace = THREE.SRGBColorSpace;
  world = createWorld({renderer, ...ctx, cards: {drawCard, ...art}});
  const fit = () => { renderer.setSize(innerWidth, innerHeight, false); world.resize(innerWidth, innerHeight); }; fit(); addEventListener('resize', fit);
  world.camera.position.set(1.2, 1.62, -0.6); world.camera.lookAt(3.4, 1.1, -7);
  renderWorld = (dt) => { world.update(dt); renderer.render(world.scene, world.camera); };
}

// Ready-made shops ----------------------------------------------------------------------------------------------------
function furnish(s, late) {
  s.level = late ? 24 : 9; s.xp = late ? 900 : 310; s.money = late ? 4218350 : 486250; s.day = late ? 41 : 12; s.playSeconds = 9999;
  s.modules = [[0, 0], [0, 1], [1, 0], [1, 1], ...(late ? [[-1, 0], [-1, 1], [0, 2]] : [])].map(([cx, cz]) => ({cx, cz, kind: cz === 2 ? 'storage' : 'shop'}));
  s.licenses = PRODUCTS.filter((p) => !p.crafted && (!p.license || p.license.level <= s.level - 1)).map((p) => p.id);
  s.stylesOwned.push('seafoam', 'corkdeck', 'mint'); s.crew = [{id: 'pim', task: 'stock', skills: {checkout: 2, stock: 3, cards: 1, clean: 2}, xp: {}, hiredDay: 4, trainedDay: 0, worked: false}, {id: 'bosk', task: 'auto', skills: {checkout: 1, stock: 3, cards: 1, clean: 2}, xp: {}, hiredDay: 8, trainedDay: 0, worked: false}];
  const put = (type, x, z, rot) => s.furniture.push({uid: nextUid(s), type, x, z, rot, slots: [], cards: []});
  put('bench', 6, -9.5, 0); put('packbot', 8, -9.5, 0); put('play_small', 5.5, -3, 0); put('shelf_wall', 7, -0.4, 2);
  s.bills = {rent: 5200, power: 1440, wages: 4900, due: s.day + 2}; s.loan = 30000;
  const rng = createRng(3), all = data.allKeys();
  for (let i = 0; i < (late ? 3600 : 900); i++) { const k = all[Math.floor(rng() * all.length)]; if (data.cardInfo(k).finish > 2 && rng() > 0.08) continue; s.cards[k] = (s.cards[k] || 0) + 1; s.seen[k] ||= 1 + Math.floor(rng() * s.day); }
  for (let i = 0; i < 14; i++) { const k = all[Math.floor(rng() * all.length)]; s.graded.push({uid: nextUid(s), key: k, grade: 4 + Math.floor(rng() * 7), day: 5}); s.seen[k] ||= 2; }
  s.grading = [{id: nextUid(s), service: 'dock', keys: Object.keys(s.cards).slice(0, 4), copies: [0, 0, 0, 0], dueDay: s.day, back: true}, {id: nextUid(s), service: 'lantern', keys: Object.keys(s.cards).slice(4, 6), copies: [0, 0], dueDay: s.day + 1, back: false}];
  s.ships = [{day: s.day, shipId: 'school', dockAt: 620, docked: false}, {day: s.day + 1, shipId: 'ore', dockAt: 700, docked: false}, {day: s.day + 2, shipId: 'none', dockAt: 600, docked: false}];
  s.contracts = [{id: nextUid(s), client: 'Harbor Academy', title: 'Supplies for the after-class club', needs: [{product: 'pack_dawn', qty: 20, text: '20 x Dawn Drift Booster'}], reward: 12500, xp: 40, active: true, days: 3, expires: s.day + 2, dueDay: s.day + 1}, {id: nextUid(s), client: 'Doctor Amaranth Pell', title: 'Void cards for a study of drifting habits', needs: [{element: 'void', finish: 1, qty: 4, text: '4 Void cards, Holo or better'}], reward: 1900, xp: 40, active: false, days: 4, expires: s.day + 2, dueDay: null}];
}
function stock(s) {                                                    // fill what stands there, after the sim has set the arrays up
  const ids = s.licenses; let n = 0;
  for (const f of s.furniture) {
    const t = FURN[f.type];
    t.slots.forEach((slot, i) => { const p = PRODUCT[ids[n++ % ids.length]], cap = L.slotGrid(slot, p).cap; if (cap) { f.slots[i] = {product: p.id, qty: Math.max(0, Math.round(cap * [0.2, 0.9, 0.5, 0][n % 4]))}; s.prices[p.id] ||= Math.round(p.market * 1.12); } });
    if (!t.notForSale) t.cardSlots.forEach((_, i) => { const k = Object.keys(s.cards)[i * 5 + 2]; if (k && i < 7) f.cards[i] = {key: k, grade: null, uid: null, price: Math.max(25, Math.round(data.baseValue(k) * 1.1))}; });
  }
}
const noAudio = q.has('silent');
if (noAudio) { delete window.AudioContext; delete window.webkitAudioContext; window.AudioContext = undefined; }

async function boot() {
  const settings = loadSettings();
  if (scene === 'title') {
    if (q.has('saves')) { const a = newGame({shopName: 'Berth Nine Cards'}); a.day = 7; a.level = 6; a.money = 281250; saveGame(a, 2); const b = newGame({shopName: '<b>Quiet</b> & Co'}); b.day = 3; saveGame(b, 1); a.day = 8; saveGame(a, 'auto'); }
    window.demo = {picked: null, ready: true};
    window.demo.picked = await createUI.title({root, slots: [1, 2, 3, 'auto'].map((x) => saveInfo(x) || {slot: x, empty: true}), settings});
    return;
  }
  const state = newGame({shopName: q.get('name') || 'Holo Harbor', seed: 77});
  if (scene !== 'new') furnish(state, scene === 'late');
  const bus = createBus(), rng = createRng(5), audio = createAudio({bus, settings}), sim = createSim({state, bus, rng, cards: data}), log = [];
  if (scene !== 'new') { stock(state); state.flags.guide = {step: -1, seen: ['welcome']}; }
  if (q.has('world')) realWorld({state, sim, bus, settings});
  if (q.has('quads') && !q.has('world')) mockObjects(q.get('quads'));
  const note = (name) => (...a) => { log.push([name, ...a]); };
  let till = null;
  const leave = () => { if (till == null) return; sim.manCounter(till, null); till = null; ui.close(); };
  let at = null;
  const station = (id) => { at = id; world.station = id; ui.openStation(id); }, leaveStation = () => { if (!at) return; at = null; world.station = null; log.push(['leaveStation']); ui.close(); };
  const actions = {leaveStation, resume: () => {}, save: (n) => { log.push(['save', n]); return saveGame(state, n); }, rip: note('rip'), startDuel: note('startDuel'), practiceDuel: note('practiceDuel'), editDeck: note('editDeck'), placeFurniture: note('placeFurniture'), cardName: (r) => data.cardInfo(r.key).name, crewName: (id) => id, applySettings: () => { log.push(['applySettings']); saveSettings(settings); audio.setVolumes(); }, quit: note('quit')};
  const ui = createUI({root, state, sim, bus, cards: {...data, drawCard, ...art}, world, audio, settings, actions});
  // The few player keys the panels rely on.
  addEventListener('keydown', (e) => {
    if (till != null) { if (e.code === 'Escape' || e.code === 'KeyE') leave(); else if (e.code === 'Space') { const c = sim.runtime.counters[till], i = c.items.findIndex((x) => !x.scanned); if (i >= 0) sim.scan(till, i); else if (c.phase === 'pay') c.method === 'tap' ? sim.charge(till, c.total) : sim.giveChange(till, c.changeDue); } return; }
    if (ui.blocking()) return;
    if (e.code === 'Tab') { e.preventDefault(); ui.openTablet(); } else if (e.code === 'KeyB') ui.openBinder({}); else if (e.code === 'Escape') ui.openMenu();
  });
  const counter = () => { till = state.furniture.find((f) => f.type === 'counter').uid; sim.manCounter(till, 'player'); ui.openCounter(till); };
  // Someone at the counter needs the real till for a full round; here the keys call the sim directly.
  const run = (seconds) => { for (let i = 0; i < seconds * 20; i++) sim.tick(0.05); };
  const uidOf = (type) => state.furniture.find((f) => f.type === type)?.uid;
  // Leaves a visitor waiting with a deal of the wanted kind.
  const offer = (kind) => { const S = sim._test, p = S.spawn() || sim.runtime.customers.find((c) => !sim.runtime.offers[c.id]); p.entered = true; for (let i = 0; i < 80; i++) if (S.makeOffer(p) && sim.runtime.offers[p.id].kind === kind) break; ui.openOffer(p.id); return p.id; };
  const duel = createDuelScreen({root, cards: {...data, drawCard, ...art}, audio, bus, settings, rng});
  let speed = 1;
  window.demo = {state, sim, ui, bus, audio, settings, log, run, counter, leave, station, offer, get at() { return at; }, uidOf, duel, set speed(v) { speed = v; }, get till() { return till; }, ready: true};

  if (!q.has('bare')) {
    const strip = document.createElement('div'); strip.id = 'strip';
    strip.style.cssText = 'position:absolute;left:0;right:0;bottom:0;display:flex;flex-wrap:wrap;gap:4px;padding:4px;z-index:0;font:12px sans-serif';
    const add = (t, fn) => { const b = document.createElement('button'); b.textContent = t; b.onclick = fn; strip.append(b); };
    for (const t of ['orders', 'crew', 'events', 'grading']) add(t, () => ui.openTablet(t));
    for (const t of ['console', 'board', 'gradebox']) add(`at the ${t}`, () => station(t)); add('handheld', () => ui.openTablet());
    add('binder', () => ui.openBinder({})); add('pick a card', () => ui.openBinder({pick: true}).then((r) => log.push(['picked', r]))); add('price', () => ui.openPrice({product: 'pack_dawn'})); add('counter', counter);
    for (const k of ['sell', 'buy', 'trade']) add(`offer: ${k}`, () => offer(k)); add('bench', () => ui.openBench(uidOf('bench'))); add('machine', () => ui.openBot(uidOf('packbot'))); add('menu', () => ui.openMenu());
    add('duel', () => duel.practice({state, sim})); add('deck', () => duel.editDeck({state, sim})); add('open shop', () => sim.setOpen(true)); add('an hour', () => run(60)); add('close', () => sim.setOpen(false)); add('finish day', () => { run(200); ui.toast(sim.finishDay().reason); });
    root.prepend(strip);
  }
  document.getElementById('stage').style.background = 'linear-gradient(#17191b,#33302b 46%,#24211d 47%,#121110)';
  let last = performance.now();
  const loop = (now) => { const dt = Math.min(0.05, (now - last) / 1000); last = now; if (!ui.paused()) for (let i = 0; i < speed; i++) sim.tick(dt); ui.update(dt); audio.update(dt); renderWorld?.(dt); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}
boot();
