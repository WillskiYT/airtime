// The goods a visitor sets on the counter: they stand, topple, stay on the counter and settle.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createGoods, letGo} from '../src/world/goods.js';
import {createRng} from '../src/core/rng.js';

const PACK = [0.11, 0.17, 0.035], AREA = {x0: -0.22, x1: 0.41, z0: -0.2, z1: 0.27}, UP = [0, 1, 0, 0];
const make = (o) => createGoods({...AREA, ...o}), put = (g, id, x, z, q = UP) => g.add(id, PACK, {x, z, q, tall: PACK[1], foot: [PACK[0], PACK[2]], drop: 0.022});
const rest = (g, most = 900) => { let n = 0; while (g.step(1 / 60)) assert.ok(++n < most, 'it settles'); return n; };
const upright = ({q: [x, , z]}) => Math.abs(1 - 2 * (x * x + z * z)) > 0.98;

test('packs set down on their feet stay on their feet', () => {
  const knocks = [], g = make({onKnock: (v) => knocks.push(v)}); for (let i = 0; i < 12; i++) put(g, i, 0.3 - (i % 4) * 0.13, -0.1 + Math.floor(i / 4) * 0.085); rest(g);
  for (let i = 0; i < 12; i++) { const p = g.pose(i); assert.ok(upright(p) && Math.abs(p.p[1] - PACK[1] / 2) < 0.004, `${i}: ${JSON.stringify(p)}`); } assert.ok(knocks.length >= 12); assert.equal(g.step(1 / 60), false, 'and then cost nothing');
});
test('one held at a slant falls over and lies flat', () => {
  const g = make(); const a = 0.45; put(g, 0, 0.1, 0, [Math.sin(a / 2), 0, 0, Math.cos(a / 2)]); rest(g); const p = g.pose(0); assert.ok(!upright(p) && Math.abs(p.p[1] - PACK[2] / 2) < 0.004, JSON.stringify(p));
});
test('taking one away brushes its neighbours, and what lay on it falls', () => {
  const g = make(); for (let i = 0; i < 4; i++) put(g, i, 0.1, -0.06 + i * 0.05); rest(g); const before = [1, 2, 3].map((i) => g.pose(i).p.join()); g.take(0); assert.equal(g.pose(0), undefined); assert.equal(g.has(0), false); rest(g);
  assert.ok([1, 2, 3].some((i, n) => g.pose(i).p.join() !== before[n]));
  const h = make(), box = [0.24, 0.17, 0.15], one = (id) => h.add(id, box, {x: 0.1, z: 0, q: UP, tall: 0.17, foot: [0.24, 0.15]}); one('low'); rest(h); one('high'); rest(h); assert.ok(Math.abs(h.pose('high').p[1] - 0.255) < 0.006, `stacked: ${h.pose('high').p}`); h.take('low'); rest(h); assert.ok(h.pose('high').p[1] < 0.125, `fell: ${h.pose('high').p}`);
});
test('a crowded counter keeps everything on it, at any frame rate', () => {
  for (const dt of [1 / 144, 1 / 60, 1 / 8]) {
    const g = make(), sizes = [PACK, [0.27, 0.27, 0.08], [0.09, 0.32, 0.09], [0.24, 0.17, 0.15], [0.063, 0.088, 0.004], [0.3, 0.32, 0.26]], n = 14;
    for (let i = 0; i < n; i++) { const s = sizes[i % sizes.length]; g.add(i, s, {x: 0.25 - (i % 3) * 0.16, z: -0.05 + (i % 4) * 0.06, q: UP, tall: s[1], foot: [s[0], s[2]], drop: 0.03}); for (let k = 0; k < 5; k++) g.step(dt); }
    for (let i = 0; i < n; i += 3) { g.take(i); for (let k = 0; k < 20; k++) g.step(dt); } rest(g, 6000);
    for (let i = 0; i < n; i++) if (i % 3) { const [x, y, z] = g.pose(i).p; assert.ok(x > AREA.x0 - 0.01 && x < AREA.x1 + 0.01 && z > AREA.z0 - 0.01 && z < AREA.z1 + 0.01 && y > -0.005 && y < 1, `${dt} ${i}: ${x} ${y} ${z}`); }
  }
});
test('packs dropped in a hurry end up a mess, a different one each time, and boxes do not', () => {
  const rng = createRng(5), shapes = new Set(); let stand = 0, down = 0;
  for (let k = 0; k < 30; k++) {
    const g = make(); let shape = '';
    for (let i = 0; i < 6; i++) { const slim = [PACK[0], PACK[1], 0.014], h = letGo(rng, {pack: true}), a = (Math.PI + h.turn) / 2, l = h.lean / 2; g.add(i, slim, {x: 0.25 - i * 0.045 + h.dx, z: h.dz, q: [Math.cos(a) * Math.sin(l), Math.sin(a) * Math.cos(l), -Math.sin(a) * Math.sin(l), Math.cos(a) * Math.cos(l)], tall: PACK[1], foot: [slim[2], slim[0]], drop: h.drop, push: h.push, spin: h.spin}); for (let s = 0; s < 6; s++) g.step(1 / 60); }
    rest(g); for (let i = 0; i < 6; i++) { const up = upright(g.pose(i)); shape += up ? 1 : 0; if (up) stand++; else down++; } shapes.add(shape);
  }
  assert.ok(stand > 5 && down > stand * 4, `${stand} stand, ${down} do not`); assert.ok(shapes.size > 6, `${shapes.size} different ways`);
  for (let k = 0; k < 20; k++) { const h = letGo(rng), g = make(); g.add(0, [0.24, 0.17, 0.15], {x: 0.1, z: 0, q: UP, tall: 0.17, foot: [0.24, 0.15], drop: h.drop, push: h.push, spin: h.spin}); rest(g); assert.ok(upright(g.pose(0))); }
});
