// The live half of the checkout: the screens, the card reader that comes up from its shelf, the drawer that slides out,
// and the change counted out on the counter.
// The fixed parts are modelled in furniture.js. This follows whatever register.view() says, every frame.
import * as THREE from 'three';
import {fmt} from '../core/money.js';
import {Geo, compose} from './build.js';
import {surface} from './material.js';
import {Stream} from './pool.js';
import {canvas, texture, fitText} from './art.js';
import {DECAL, CHIP_LOOK} from './decals.js';
import {TILL, KEYS, TRAYS, partFrame, readerModel, drawerModel} from './furniture.js';

const PI = Math.PI, H = PI / 2, TEXT = '"Red Hat Text",system-ui,sans-serif';
const cellOf = (v) => { const [a, b, c, d] = DECAL[`chip:${v}`]; return [a, b, c - a, d - b]; };
export function chipGeometry() {
  const plaque = new Geo(), disc = new Geo(), o = {m: 'plastic', c: '#c4c4c4', rough: 0.62};
  plaque.box(0.092, 0.0038, 0.076, {r: 0.0008, ...o, tex: {top: [0, 0, 1, 1], left: [0.02, 0.02, 0.05, 0.05], right: [0.02, 0.02, 0.05, 0.05], front: [0.02, 0.02, 0.05, 0.05], back: [0.02, 0.02, 0.05, 0.05]}});
  disc.lathe([[0.037, 0], [0.037, 0.0038]], 22, {...o, uv: [0.02, 0.02, 0.05, 0.05]}); disc.disc(0.037, 0.037, {y: 0.0038, rx: -H, ...o, uv: [0, 0, 1, 1], seg: 22});
  return {plaque: plaque.build(), disc: disc.build()};
}

const made = (fn) => { const g = new Geo(); fn(g); return g.build(); }, ease = (k) => k * k * (3 - 2 * k), MAX = 12;
export function createTill({scene, decalTex, nameOf, counters}) {
  const group = new THREE.Group(); group.name = 'till'; group.visible = false; group.matrixAutoUpdate = false; scene.add(group);
  const S = 1024, cv = canvas(S, S), g = cv.getContext('2d'), tex = texture(cv, {aniso: 8}), live = surface({map: tex}), solid = surface({map: decalTex}), chipMat = surface({map: decalTex, cell: true, inShelf: true});
  const uv = (x, y, w, h) => [x / S, 1 - (y + h) / S, (x + w) / S, 1 - y / S], SCREEN = [0, 0, 700, 510], READER = [712, 0, 300, 146], POLE = [0, 520, 400, 175];
  const s = TILL.screen, r = TILL.reader, D = TILL.drawer, own = (geo, mat, name) => { const m = new THREE.Mesh(geo, mat); m.name = name; m.matrixAutoUpdate = false; m.frustumCulled = false; group.add(m); return m; };
  own(made((q) => {
    q.within({x: s.x, y: s.y, z: s.z, ry: PI - s.turn}, () => q.within({rx: -s.tilt}, () => q.quad(s.w, s.h, {z: 0.0006, uv: uv(...SCREEN), glow: 1.05})));
    q.within({x: TILL.pole.x, y: TILL.pole.y, z: TILL.pole.z, rx: -0.2}, () => q.quad(TILL.pole.w, TILL.pole.h, {z: 0.0262, uv: uv(...POLE), glow: 1.6}));
  }), live, 'till:screens');
  // Every counter has a reader on its shelf. The one in use is lifted up to the cashier.
  const readers = new THREE.InstancedMesh(made(readerModel), solid, MAX); readers.name = 'till:readers'; readers.frustumCulled = false; readers.count = 0; scene.add(readers);
  const readout = own(made((q) => q.quad(r.w - 0.03, 0.068, {y: 0.106, z: 0.0031, uv: uv(...READER), glow: 1.25})), live, 'till:readout');
  const card = own(made((q) => { q.slab(0.056, 0.088, 0.0012, {y: -r.d / 2 - 0.058, z: -0.012, rad: 0.005, seg: 3, r: 0, m: 'plastic', c: '#23405c', rough: 0.4}); q.quad(0.056, 0.012, {y: -r.d / 2 - 0.026, z: -0.0112, c: '#c89b3c', m: 'brass'}); q.quad(0.03, 0.004, {y: -r.d / 2 - 0.042, z: -0.0112, c: '#c9d4dc'}); }), solid, 'till:card');
  const drawer = own(made(drawerModel), solid, 'till:drawer'), hole = own(made((q) => q.quad(D.w, 0.082, {x: D.x, y: 1.054, z: TILL.box.z0 - 0.0125, ry: PI, m: 'matte', c: '#08090a'})), solid, 'till:hole');
  // A thin amber outline marks the part to press next.
  const ring = own(made((q) => { for (const k of [-1, 1]) { const o = {uv: uv(712, 712, 40, 40), c: '#ffa21f', glow: 2.6}; q.quad(1.06, 0.06, {y: k * 0.5, ...o}); q.quad(0.06, 1, {x: k * 0.5, ...o}); } }), live, 'till:hint');
  const geo = chipGeometry(), chips = {big: new Stream(group, geo.plaque, chipMat, {cap: 24, name: 'chips:plaque'}), small: new Stream(group, geo.disc, chipMat, {cap: 48, name: 'chips:disc'})};
  const m = new THREE.Matrix4(), part = {reader: compose(partFrame(TILL.reader)), drawer: compose(partFrame(TILL.drawer))};
  let key = '', seen = 0, view = null, lift = 0, open = 0;
  const dish = [];                                                          // where each chip on the counter lies, for taking one back
  const text = (t, x, y, w, size, color, align = 'left', weight = 600) => fitText(g, t, x, y, w, size, {color, font: TEXT, weight, align});

  g.fillStyle = '#ffffff'; g.fillRect(700, 700, 120, 120);
  // Scanned goods as till lines: the same thing at the same price is one line.
  function lines(v) {
    const out = [], by = {};
    for (const it of v.items || []) if (it.scanned) { const n = nameOf(it), k = `${n}|${it.price}`; if (by[k]) by[k].n++; else out.push(by[k] = {n: 1, name: n, price: it.price || 0}); }
    return out;
  }
  function paint(v) {
    const [, , w, h] = SCREEN, INK = '#1d2226', rect = (c, ...b) => { g.fillStyle = c; g.fillRect(...b); }, pay = v.phase === 'pay', tap = v.method === 'tap', all = v.items?.length || 0, done = v.items?.filter((i) => i.scanned).length || 0;
    const sum = pay ? v.total : (v.items || []).reduce((a, i) => a + (i.scanned ? i.price || 0 : 0), 0);
    if (pay && !tap && v.taken) {                                           // counting out change
      const due = v.changeDue - v.givenTotal, line = (a, b, y, size, c = '#f4f4f2') => { text(a, 50, y, 260, size * 0.8, '#aab4b5'); text(b, w - 50, y, 360, size, c, 'right'); };
      rect('#263638', 0, 0, w, h); rect(INK, 0, 0, w, 62); text('Change', 26, 32, 300, 34, '#f4f4f2'); line('Received', fmt(v.tendered), 122, 54); line('Total', fmt(v.total), 200, 54); rect('#e8a33d', 50, 244, w - 100, 4); line('Change', fmt(v.changeDue), 304, 66, '#ffc265');
      rect('#142022', 0, 370, w, h - 370); text('Giving', 50, 440, 260, 52, '#f4f4f2'); text(fmt(v.givenTotal), w - 50, 440, 380, 78, due === 0 ? '#6fe08d' : due < 0 ? '#ff7a70' : '#f4f4f2', 'right');
    } else {
      const list = lines(v), COL = 536, top = 112, row = 46, room = 7, cut = Math.max(0, list.length - room);
      rect('#eceae4', 0, 0, w, h); rect(INK, 0, 0, w, 62); text(pay ? (tap ? 'Card payment' : 'Paying with chips') : 'Basket', 26, 32, 380, 34, '#f4f4f2'); if (all) text(`${done} of ${all} scanned`, w - 26, 32, 260, 26, '#ffc265', 'right');
      rect('#d8d4c9', 0, 62, w, 40); for (const [t, x, al] of [['Item', 26, 'left'], ['Price', 398, 'right'], ['Qty', 500, 'right'], ['Total', w - 22, 'right']]) text(t, x, 83, 150, 25, '#23292d', al, 700);
      rect('#31474a', COL, 102, w - COL, h - 102); rect('#1c2f32', COL, h - 112, w - COL, 112);
      list.slice(cut).forEach((q, i) => { const y = top + i * row; rect(i % 2 ? '#e2dfd6' : '#f5f3ee', 0, y - 6, COL, row); text(q.name, 26, y + 17, 268, 29, '#0b0e10', 'left', 700); text(fmt(q.price), 398, y + 17, 100, 28, '#0b0e10', 'right', 700); text(String(q.n), 500, y + 17, 60, 28, '#0b0e10', 'right', 700); text(fmt(q.price * q.n), w - 22, y + 17, 126, 28, '#ffffff', 'right', 700); });
      if (cut) text(`and ${cut} more above`, 26, h - 26, 300, 22, '#6b7276'); else if (!list.length) text(all ? 'Scan the first item' : 'Next, please', COL / 2, 290, 420, 36, '#4d5458', 'center');
      text('Total', (COL + w) / 2, h - 80, 140, 30, '#c4d0cf', 'center'); text(fmt(sum), (COL + w) / 2, h - 38, 148, 42, '#ffffff', 'center');
    }
    const [rx, ry, rw, rh] = READER; rect('#d5ddd0', rx, ry, rw, rh);
    if (pay && tap) { text('Total', rx + 16, ry + 24, 90, 28, '#3a4437'); text(fmt(v.total), rx + rw - 16, ry + 24, 170, 32, '#3a4437', 'right'); rect('#23423f', rx, ry + 48, rw, rh - 48); text(fmt(v.entry), rx + rw - 16, ry + 99, rw - 32, 74, v.entry === v.total ? '#8df0a8' : '#ffffff', 'right'); }
    // What the customer reads: the running total, then their change.
    const [px, py, pw, ph] = POLE, cash = pay && !tap && v.taken; rect('#04110d', px, py, pw, ph); text(cash ? 'Change' : 'Total', px + 24, py + 42, 300, 44, '#58e0b0'); text(fmt(cash ? v.changeDue : sum), px + pw - 22, py + 118, pw - 44, 84, '#7dffd0', 'right');
    tex.needsUpdate = true;
  }
  const lay = (v, x, y, z, turn = 0) => { const big = v >= 500; chips[big ? 'big' : 'small'].push(compose({x, y, z, ry: PI + turn}, m), [1, 1, 1], null, cellOf(v)); };
  function spread(list, x0, z0, w) {                                        // overlapping rows, bigger ones at the back
    const big = list.filter((v) => v >= 500), small = list.filter((v) => v < 500);
    [[big, 0.05, 0.05], [small, 0.034, -0.045]].forEach(([l, step, dz]) => { const s2 = Math.min(step * 1.3, (w - 0.08) / Math.max(1, l.length - 1)); l.forEach((v, i) => { const x = x0 - (i - (l.length - 1) / 2) * s2, y = 1.001 + i * 0.0039 * (s2 < 0.08 ? 1 : 0), z = z0 + dz; lay(v, x, y, z, ((v * 13 + i * 7 + 1) % 9 - 4) * 0.05); dish.push({v, x, y, z, r: v >= 500 ? 0.044 : 0.037}); }); });
  }
  const at = {}, pose = new THREE.Matrix4(), HOME = TILL.dock;
  function shelve() {
    let n = 0;
    for (const rec of counters().recs.values()) {
      if (rec.f.type !== 'counter' || counters().hidden === rec.f.uid || n >= MAX) continue;
      const k = view?.uid === rec.f.uid ? ease(lift) : 0;
      for (const q of ['x', 'y', 'z', 'tilt']) at[q] = HOME[q] + (r[q] - HOME[q]) * k; at.z -= Math.sin(k * PI) * 0.12; at.d = r.d;   // out from under the top first, then up
      compose(partFrame(at), pose); if (k) { readout.matrix.copy(pose); card.matrix.copy(pose); readout.matrixWorldNeedsUpdate = card.matrixWorldNeedsUpdate = true; }
      readers.setMatrixAt(n++, m.multiplyMatrices(rec.m, pose));
    }
    readers.count = n; readers.instanceMatrix.needsUpdate = true;
  }
  return {
    group, tex, dish, get view() { return view; }, get lift() { return lift; }, get open() { return open; },
    set(v, matrix) {
      if (!v || !matrix) { view = null; return; }
      if (view?.uid !== v.uid) lift = open = 0;
      if (!group.matrix.equals(matrix)) { group.matrix.copy(matrix); group.matrixWorldNeedsUpdate = true; } view = v; seen = 0.25;
    },
    update(dt, t) {
      seen -= dt; if (!view || seen < 0) { if (group.visible) { group.visible = false; view = null; key = ''; lift = open = 0; } shelve(); return; }
      group.visible = true;
      const v = view, mine = v.phase === 'pay' && v.taken, k = JSON.stringify([v.phase, v.method, v.taken, v.total, v.tendered, v.changeDue, v.entry, v.given, v.items?.map((i) => +!!i.scanned)]);
      const step = (now, on) => (on ? Math.min(1, now + dt * 3.6) : Math.max(0, now - dt * 3.2)); lift = step(lift, mine && v.method === 'tap'); open = step(open, mine && v.method === 'chips');
      if (k !== key) {
        key = k; paint(v); for (const c of Object.values(chips)) c.begin(); dish.length = 0;
        if (mine && v.method === 'chips') spread(v.given, TILL.dish.x, TILL.dish.z, TILL.dish.w); for (const c of Object.values(chips)) c.end();
      }
      shelve(); readout.visible = card.visible = lift > 0.02; drawer.visible = hole.visible = open > 0.01;
      if (drawer.visible) { compose({z: D.out * (1 - ease(open))}, m); drawer.matrix.multiplyMatrices(m, part.drawer); drawer.matrixWorldNeedsUpdate = true; }
      const tray = open === 1 && v.hint && TRAYS.find((q) => q.value === v.hint), tapKey = lift === 1 && v.entry === v.total ? KEYS.find((q) => q.part === 'key:ok') : null, p = 0.75 + 0.25 * Math.sin(t * 5);
      ring.visible = !!(tray || tapKey); ring.matrixWorldNeedsUpdate = true;
      if (tray) ring.matrix.copy(part.drawer).multiply(compose({x: tray.x, y: tray.y, z: 0.008, sx: tray.w * (0.98 + 0.04 * p), sy: tray.h * (0.98 + 0.04 * p)}, m)); else if (tapKey) ring.matrix.copy(part.reader).multiply(compose({x: tapKey.x, y: tapKey.y, z: 0.011, s: TILL.reader.key * (1.08 + 0.06 * p)}, m));
    },
  };
}
