// The live half of the checkout: till screen, card reader screen, chips on the dish and in the drawer.
// The fixed parts are modelled in furniture.js. This follows whatever register.view() says, every frame.
import * as THREE from 'three';
import {CHIPS, fmt} from '../core/money.js';
import {Geo, compose} from './build.js';
import {surface} from './material.js';
import {Stream} from './pool.js';
import {canvas, texture, fitText} from './art.js';
import {DECAL, CHIP_LOOK} from './decals.js';
import {TILL, KEYS, TRAYS, partFrame} from './furniture.js';

const PI = Math.PI, H = PI / 2, TEXT = '"Red Hat Text",system-ui,sans-serif';
const cellOf = (v) => { const [a, b, c, d] = DECAL[`chip:${v}`]; return [a, b, c - a, d - b]; };
// Fewest chips that make a sum, for showing what a customer handed over.
export const breakUp = (sum, most = 14) => { const out = []; for (const v of CHIPS) while (sum >= v && out.length < most) { out.push(v); sum -= v; } return out; };

export function chipGeometry() {
  const plaque = new Geo(), disc = new Geo(), o = {m: 'plastic', c: '#c4c4c4', rough: 0.62};
  plaque.box(0.092, 0.0038, 0.076, {r: 0.0008, ...o, tex: {top: [0, 0, 1, 1], left: [0.02, 0.02, 0.05, 0.05], right: [0.02, 0.02, 0.05, 0.05], front: [0.02, 0.02, 0.05, 0.05], back: [0.02, 0.02, 0.05, 0.05]}});
  disc.lathe([[0.037, 0], [0.037, 0.0038]], 22, {...o, uv: [0.02, 0.02, 0.05, 0.05]}); disc.disc(0.037, 0.037, {y: 0.0038, rx: -H, ...o, uv: [0, 0, 1, 1], seg: 22});
  return {plaque: plaque.build(), disc: disc.build()};
}

export function createTill({scene, decalTex}) {
  const group = new THREE.Group(); group.name = 'till'; group.visible = false; group.matrixAutoUpdate = false; scene.add(group);
  const cv = canvas(1024, 512), g = cv.getContext('2d'), tex = texture(cv, {aniso: 8}), live = surface({map: tex}), chipMat = surface({map: decalTex, cell: true, inShelf: true});
  const uv = (x, y, w, h) => [x / 1024, 1 - (y + h) / 512, (x + w) / 1024, 1 - y / 512], SCREEN = [0, 0, 600, 390], READER = [612, 0, 400, 196], POLE = [0, 400, 600, 100];
  const s = TILL.screen, r = TILL.reader, face = new Geo();
  face.within({x: s.x, y: s.y, z: s.z, ry: PI - s.turn}, () => face.within({rx: -s.tilt}, () => face.quad(s.w, s.h, {z: 0.0006, uv: uv(...SCREEN), glow: 1.5}))); face.within(partFrame(r), () => face.quad(r.w - 0.044, 0.084, {y: 0.14, z: 0.0032, uv: uv(...READER), glow: 1.25}));
  face.within({x: TILL.pole.x, y: TILL.pole.y, z: TILL.pole.z, rx: -0.12}, () => face.quad(TILL.pole.w, TILL.pole.h, {z: 0.0296, uv: uv(...POLE), glow: 1.6}));
  const screens = new THREE.Mesh(face.build(), live); screens.name = 'till:screens'; screens.frustumCulled = false; group.add(screens);
  // A thin amber outline marks the part to press next.
  const frame = new Geo(); for (const q of [-1, 1]) { const o = {uv: uv(700, 300, 40, 40), c: '#ffa21f', glow: 2.6}; frame.quad(1.06, 0.06, {y: q * 0.5, ...o}); frame.quad(0.06, 1, {x: q * 0.5, ...o}); } const ring = new THREE.Mesh(frame.build(), live); ring.name = 'till:hint'; ring.matrixAutoUpdate = false; ring.frustumCulled = false; group.add(ring);
  const geo = chipGeometry(), chips = {big: new Stream(group, geo.plaque, chipMat, {cap: 24, name: 'chips:plaque'}), small: new Stream(group, geo.disc, chipMat, {cap: 48, name: 'chips:disc'})};
  const m = new THREE.Matrix4(), part = {reader: compose(partFrame(TILL.reader)), drawer: compose(partFrame(TILL.drawer))};
  let key = '', seen = 0, view = null, last = null, flash = 0, pressed = null;
  const dish = [];                                                          // where each chip on the dish lies, for taking one back
  const text = (t, x, y, w, size, color, align = 'left', weight = 600) => fitText(g, t, x, y, w, size, {color, font: TEXT, weight, align});

  g.fillStyle = '#ffffff'; g.fillRect(660, 260, 120, 120);
  function paint(v) {
    const [x, y, w, h] = SCREEN, line = (a, b, py, size, c = '#f4f4f2') => { text(a, 34, py, 300, size * 0.72, '#9da2a7', 'left', 400); text(b, w - 34, py, 330, size, c, 'right'); };
    g.fillStyle = '#0d0f11'; g.fillRect(x, y, w, h); g.fillStyle = '#e8a33d'; g.fillRect(0, 0, w, 6);
    const left = v.items?.filter((i) => !i.scanned).length || 0, all = v.items?.length || 0, tap = v.method === 'tap', due = v.changeDue - v.givenTotal;
    const title = v.phase === 'scan' ? `Scan items, ${all - left} of ${all}` : v.phase === 'pay' ? (tap ? 'Card payment' : 'Chips received') : 'Waiting for a customer';
    text(title, 34, 48, w - 68, 34, '#f4f4f2'); g.fillStyle = '#24282c'; g.fillRect(34, 84, w - 68, 2);
    if (v.phase === 'scan') { line('Total so far', fmt(v.items.reduce((a, i) => a + (i.scanned ? i.price || 0 : 0), 0)), 200, 76); text(left ? 'Click each item on the mat' : 'All scanned', 34, 330, w - 68, 28, '#9da2a7', 'left', 400); }
    else if (v.phase === 'pay' && tap) { line('Total', fmt(v.total), 180, 84); line('Keyed in', fmt(v.entry), 300, 58, v.entry === v.total ? '#5fb878' : '#f4f4f2'); }
    else if (v.phase === 'pay') { line('Total', fmt(v.total), 124, 42); line('Handed over', fmt(v.tendered), 186, 42); line('Change due', fmt(v.changeDue), 254, 58, '#e8a33d'); line('On the dish', fmt(v.givenTotal), 334, 52, due === 0 ? '#5fb878' : due < 0 ? '#d9534f' : '#f4f4f2'); }
    const [rx, ry, rw, rh] = READER; g.fillStyle = '#b9c2ac'; g.fillRect(rx, ry, rw, rh);
    if (v.phase === 'pay' && tap) { text('Enter amount', rx + 22, ry + 40, rw - 44, 42, '#2b3227', 'left', 600); text(fmt(v.entry), rx + rw - 22, ry + 122, rw - 44, 92, '#12160f', 'right'); }
    else text(v.phase === 'pay' ? 'Paying with chips' : 'Ready', rx + rw / 2, ry + rh / 2, rw - 40, 56, '#1d221a', 'center');
    // What the customer reads on the pole: the running total, then their change.
    const [px, py, pw, ph] = POLE, cash = v.phase === 'pay' && !tap; g.fillStyle = '#04110d'; g.fillRect(px, py, pw, ph); text(cash ? 'Change' : 'Total', px + 24, py + ph / 2, 230, 50, '#58e0b0'); text(fmt(cash ? v.changeDue : v.phase === 'pay' ? v.total : (v.items || []).reduce((a, i) => a + (i.scanned ? i.price || 0 : 0), 0)), px + pw - 24, py + ph / 2, 330, 72, '#7dffd0', 'right');
    tex.needsUpdate = true;
  }
  const lay = (v, x, y, z, turn = 0) => { const big = v >= 500; chips[big ? 'big' : 'small'].push(compose({x, y, z, ry: PI + turn}, m), [1, 1, 1], null, cellOf(v)); };
  function spread(list, x0, z0, w, seed, note = null) {                                     // overlapping rows, bigger ones at the back
    const big = list.filter((v) => v >= 500), small = list.filter((v) => v < 500);
    [[big, 0.05, 0.02], [small, 0.034, -0.045]].forEach(([l, step, dz]) => { const s2 = Math.min(step * 1.3, (w - 0.08) / Math.max(1, l.length - 1)); l.forEach((v, i) => { const x = x0 - (i - (l.length - 1) / 2) * s2, y = 1.009 + i * 0.0039 * (s2 < 0.08 ? 1 : 0), z = z0 + dz; lay(v, x, y, z, ((v * 13 + i * 7 + seed) % 9 - 4) * 0.05); note?.push({v, x, y, z, r: v >= 500 ? 0.044 : 0.037}); }); });
  }
  return {
    group, tex, dish, get view() { return view; },
    set(v, matrix) {
      if (!v || !matrix) { view = null; return; }
      if (!group.matrix.equals(matrix)) { group.matrix.copy(matrix); group.matrixWorldNeedsUpdate = true; } view = v; seen = 0.25;
    },
    update(dt, t) {
      seen -= dt; if (!view || seen < 0) { if (group.visible) { group.visible = false; view = null; key = ''; } return; }
      group.visible = true;
      const v = view, k = JSON.stringify([v.phase, v.method, v.total, v.tendered, v.changeDue, v.entry, v.given, v.items?.map((i) => +!!i.scanned)]);
      if (k !== key) {
        key = k; paint(v); for (const c of Object.values(chips)) c.begin(); dish.length = 0;
        if (v.phase === 'pay' && v.method === 'chips') { spread(breakUp(v.tendered), 0.42, 0.14, 0.5, 3); spread(v.given, TILL.dish.x, TILL.dish.z, TILL.dish.w, 1, dish); } for (const c of Object.values(chips)) c.end();
      }
      const tray = v.hint && TRAYS.find((q) => q.value === v.hint), tapKey = v.phase === 'pay' && v.method === 'tap' && v.entry === v.total ? KEYS.find((q) => q.part === 'key:ok') : null, p = 0.75 + 0.25 * Math.sin(t * 5);
      ring.visible = !!(tray || tapKey);
      if (tray) ring.matrix.copy(part.drawer).multiply(compose({x: tray.x, y: tray.y, z: 0.016, sx: tray.w * (0.98 + 0.04 * p), sy: tray.h * (0.98 + 0.04 * p)}, m)); else if (tapKey) ring.matrix.copy(part.reader).multiply(compose({x: tapKey.x, y: tapKey.y, z: 0.011, s: TILL.reader.key * (1.08 + 0.06 * p)}, m));
    },
  };
}
