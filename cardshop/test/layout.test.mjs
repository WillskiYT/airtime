import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame, migrate, exportSave, importSave} from '../src/core/state.js';
import * as L from '../src/core/layout.js';
import {PRODUCTS} from '../src/data/products.js';
import {FURNITURE, FURN} from '../src/data/furniture.js';

test('starting furniture is legally placed', () => {
  const s = newGame({seed: 1});
  for (const f of s.furniture) assert.deepEqual(L.canPlace(s, f.type, f.x, f.z, f.rot, f.uid), {ok: true}, f.type);
});
test('every orderable product fits a standard shelf slot', () => {
  const slot = FURN.shelf_wall.slots[0];
  for (const p of PRODUCTS) assert.ok(L.slotGrid(slot, p).cap >= 1, `${p.id} cap ${L.slotGrid(slot, p).cap}`);
});
test('slot positions stay inside the slot', () => {
  for (const f of FURNITURE) for (const slot of f.slots) for (const p of PRODUCTS) {
    const g = L.slotGrid(slot, p);
    for (let i = 0; i < g.cap; i++) {
      const o = g.pos(i);
      assert.ok(Math.abs(o.x) + p.size[0] / 2 <= slot.w / 2 + 0.011, `${f.id} ${p.id} x`);
      assert.ok(Math.abs(o.z) + p.size[2] / 2 <= slot.d / 2 + 0.011, `${f.id} ${p.id} z`);
      assert.ok(o.y + p.size[1] <= slot.h + 0.001, `${f.id} ${p.id} y`);
    }
  }
});
test('walls: entrance gap, divider gate, open between shop modules', () => {
  const s = newGame({seed: 1});
  assert.equal(L.walls(s).filter((w) => w.kind === 'divider').length, 0);
  assert.equal(L.walls(s).filter((w) => w.kind === 'front' && w.gap).length, 1);
  s.modules.push({cx: 1, cz: 1, kind: 'storage'});
  assert.equal(L.walls(s).filter((w) => w.kind === 'divider').length, 1);
  const free = L.pushOut(L.solids(s), 0, 0, 0.3);
  assert.ok(Math.hypot(free.x, free.z) < 1e-6, 'entrance is walkable');
  assert.equal(L.zoneAt(s, 4, -8), 'storage');
  assert.equal(L.zoneAt(s, 4, -2), null);
});
test('wall pieces snap and validate, including on both sides of a divider', () => {
  const s = newGame({seed: 1});
  const p = L.snapToWall(s, 'poster_dawn', 2.5, -9);
  assert.ok(p); assert.equal(p.rot, 3);
  assert.ok(L.canPlace(s, 'poster_dawn', p.x, p.z, p.rot).ok);
  s.modules.push({cx: 1, cz: 1, kind: 'storage'});
  for (const x of [2.6, 3.4]) {
    const q = L.snapToWall(s, 'poster_dawn', x, -11);
    assert.ok(q && L.canPlace(s, 'poster_dawn', q.x, q.z, q.rot).ok, `side ${x}`);
  }
  assert.ok(!L.canPlace(s, 'counter', 0, -0.6, 0).ok, 'doorway stays clear');
});
test('save round trip', () => {
  const s = newGame({seed: 5, shopName: 'Nébula & Co'});
  assert.deepEqual(importSave(exportSave(s)), s);
  assert.throws(() => migrate({}));
});
