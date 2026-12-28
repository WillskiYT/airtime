// Visual checks for cards. ?view=creatures|scenes|finishes|packs|sheet|back|wear|atlas|mesh|open|many   (set, line, cols, size, key, product, kind, fast, n, seed)
import * as THREE from 'three';
import {SPECIES, rollPack, baseValue, latentGrade} from '../src/data/cards.js';
import {plate, paint} from '../src/cards/plate.js';
import {CREATURES} from '../src/cards/creatures.js';
import {drawCard, cardBack, packArt, cardAtlas, makeCardMesh, PackOpening, fontsReady} from '../src/cards/index.js';
import {makeHand} from '../src/cards/hands.js';
import {PRODUCTS} from '../src/data/products.js';
import {createBus} from '../src/core/bus.js';
import {createRng} from '../src/core/rng.js';
const q = new URLSearchParams(location.search), view = q.get('view') || 'creatures', num = (k, d) => (q.has(k) ? +q.get(k) : d);
const root = document.getElementById('ui'), stage = document.getElementById('stage');
const label = (node, text) => { const d = document.createElement('div'); d.style.cssText = 'text-align:center;font:600 13px Red Hat Text;color:#f6efe2'; d.append(node, Object.assign(document.createElement('div'), {textContent: text})); return d; };
function sheet(items, cols) {
  stage.remove(); root.style.cssText = 'position:static;overflow:auto;height:100%;background:#24425f;pointer-events:auto';
  root.innerHTML = `<div style="display:grid;grid-template-columns:repeat(${num('cols', cols)},max-content);gap:12px;padding:12px;justify-content:center"></div>`;
  for (const [node, text] of items) root.firstChild.append(label(node, text));
}
const copy = (c) => { const n = document.createElement('canvas'); n.width = c.width; n.height = c.height; n.getContext('2d').drawImage(c, 0, 0); return n; };
const pickSpecies = () => SPECIES.filter((s) => (!q.get('set') || s.set === q.get('set')) && (!q.get('line') || q.get('line').split(',').includes(s.line)));
function renderer() { const r = new THREE.WebGLRenderer({canvas: stage, antialias: true, preserveDrawingBuffer: true}); r.setPixelRatio(1); r.setSize(innerWidth, innerHeight, false); return r; }

const VIEWS = {
  // Plates as painted, without a card around them. Time per plate goes to window.drawMs.
  creatures: () => { const ms = [], n = num('size', 210), list = pickSpecies().filter((s) => CREATURES[s.line] && (!q.get('phase') || s.phase === num('phase'))).map((s) => { const t = performance.now(), c = copy(plate(s, n, Math.round(n * num('tall', 1.06)), q.get('mode') || 'std').canvas); ms.push(performance.now() - t); return [c, `${s.name} (${s.line} ${s.phase})`]; }); window.drawMs = ms; sheet(list, 6); },
  // Where the time of one plate goes, slice by slice.
  slices: () => { const s = pickSpecies()[num('phase', 3) - 1], n = num('size', 420), rows = []; for (let r = 0; r < 6; r++) { const it = paint(s, n, Math.round(n * 1.06)); let t = performance.now(), x; rows.push([]); do { x = it.next(); const e = performance.now(); rows[r].push(e - t); t = e; } while (!x.done); } window.drawMs = rows[5]; sheet([], 1); },
  finishes: () => sheet((q.get('key') || 'dawn-03,abyss-15').split(',').flatMap((k) => [0, 1, 2, 3, 4, 5].map((f) => [copy(drawCard(`${k}-${f}`, {w: num('size', 214)})), `finish ${f}`])), 6),
  sheet: () => { const t = performance.now(), list = pickSpecies().map((s) => [copy(drawCard(`${s.id}-${num('finish', 0)}`, {w: num('size', 214)})), s.name]); window.drawMs = (performance.now() - t) / list.length; sheet(list, 6); },
  packs: () => sheet(PRODUCTS.filter((p) => p.cat === 'pack').map((p) => [copy(packArt(p.id, 300, 464)), p.id]), 4),
  back: () => sheet([[copy(cardBack(420)), 'back'], [copy(cardBack(90)), 'small'], ...[10, 8, 4].map((g) => [copy(drawCard('rings-09-2', {w: 330, grade: g})), `grade ${g}`])], 5),
  wear: () => sheet([10, 8, 5, 2].map((g) => { for (let n = 0; ; n++) { const l = latentGrade('dawn-10-0', 5, n); if (l.grade === g) return [copy(drawCard('dawn-10-0', {w: 320, clues: l.clues})), `grade ${g}: ${l.clues.map((c) => c.wear)}`]; } }), 4),
  atlas: () => { for (const s of SPECIES.slice(0, 60)) cardAtlas.uv(`${s.id}-${s.phase}`, s.phase === 3 ? 9 : null); sheet([[copy(cardAtlas.uv('dawn-01-1').texture.image), 'atlas page']], 1); },
  mesh() {
    const r = renderer(), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.01, 10); scene.background = new THREE.Color('#1b2f45'); cam.position.z = 0.9;
    [0, 1, 2, 3, 4, 5].forEach((f, i) => { for (const row of [0, 1]) { const m = makeCardMesh(`${q.get('key') || 'rings-09'}-${f}`); m.position.set((i - 2.5) * 0.14, row ? -0.11 : 0.11, 0); m.rotation.y = row ? 0.5 : -0.15; m.rotation.x = row ? -0.2 : 0; scene.add(m); } });
    r.render(scene, cam);
  },
  hands() { const r = renderer(), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 80); scene.background = new THREE.Color('#5b6268'); cam.position.z = 18.66; const h = makeHand(1, 18.66), g = makeHand(-1, 18.66); h.place(-1.7, 0, 0, 1.45); g.place(1.7, 0, 0, 1.45); const b = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 5.3), new THREE.MeshBasicMaterial({color: '#998'})); b.position.y = 1.4; scene.add(h.group, g.group, b); r.render(scene, cam); },
  open() { play(false); }, many() { play(true); },
};
function play(many) {
  const r = renderer(), bus = createBus(), rng = createRng(num('seed', 3)), product = q.get('product') || 'pack_dawn', log = window.log = [], settings = {fastRip: q.get('fast') === '1', autoNext: q.get('auto') === '1'};
  bus.on('*', (type, e) => log.push([type, e, performance.now()]));
  const roll = () => { const p = rollPack(product, rng); return {...p, isNew: p.keys.map(() => rng.chance(0.4)), values: p.keys.map(baseValue)}; };
  const o = window.opening = new PackOpening({renderer: r, bus, settings}); o.resize(innerWidth, innerHeight);
  for (const t of ['pointerdown', 'pointermove', 'pointerup', 'keydown', 'keyup', 'wheel']) addEventListener(t, (e) => { if (o.active) o.handle(e); }, {passive: true});
  addEventListener('resize', () => { r.setSize(innerWidth, innerHeight, false); o.resize(innerWidth, innerHeight); });
  // A stand-in for the shop, so the pack is judged against bright and dark parts of a busy room.
  const room = new THREE.Scene(), eye = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.1, 50), rr = createRng(8); room.background = new THREE.Color('#6f757a'); room.add(new THREE.HemisphereLight('#ffffff', '#554433', 2.4)); eye.position.set(0, 1.6, 4);
  for (let i = 0; i < 90; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.2 + rr() * 0.9, 0.2 + rr() * 1.1, 0.3), new THREE.MeshLambertMaterial({color: new THREE.Color().setHSL(rr(), 0.35, 0.25 + rr() * 0.5)})); b.position.set((rr() - 0.5) * 9, rr() * 3.4, -1.5 - rr() * 2); room.add(b); }
  const draw = () => { r.autoClear = true; r.render(room, eye); r.autoClear = false; r.clearDepth(); o.render(); r.autoClear = true; };
  let last = performance.now(); window.manual = q.get('manual') === '1';
  window.step = (dt) => { o.update(dt); if (o.active) draw(); }; window.draw = draw;
  r.setAnimationLoop((now) => { const dt = Math.min(0.05, (now - last) / 1000); last = now; if (!window.manual && o.active) { o.update(dt); draw(); } });
  if (many) { o.openMany({productId: product, packs: Array.from({length: num('n', 12)}, roll)}).then((x) => log.push(['result', x])); return; }
  const first = q.get('keys') ? {keys: q.get('keys').split(','), kind: q.get('kind') || 'normal'} : roll(); first.isNew ||= first.keys.map((_, i) => i % 2 === 0); first.values ||= first.keys.map(baseValue);
  let left = num('left', 5);
  const loop = async (p) => { const x = await o.open({productId: product, ...p, packsLeft: left}); log.push(['result', x]); if (x === 'next' && left--) loop(roll()); };
  loop(first);
}
fontsReady.then(() => { for (let i = 0; i < num('warm', 0); i++) for (const x of SPECIES) if (CREATURES[x.line]) plate(x, 60 + i, 60); VIEWS[view](); document.title = 'ready'; });
