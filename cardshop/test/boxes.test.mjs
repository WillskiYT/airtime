// Thrown, stacked and shoved delivery boxes.
import {test, assert, boot, reload, run, rich, good, bad, kit, box, FURN, real} from './sim-kit.mjs';
import * as L from '../src/core/layout.js';

const H = 0.4, held = (g, i = 0) => { const c = g.state.cartons[i]; good(g.sim.pickUp(c.uid)); return c; };
const still = (g, secs = 6) => { let t = 0; do { g.sim.tick(1 / 60); t += 1 / 60; } while (g.S.boxesMoving() && t < secs); assert.ok(t < secs, 'it comes to rest'); return t; };
const up = (c) => { const [x, , z] = c.q; return Math.abs(1 - 2 * (x * x + z * z)); };      // 1 on its top or bottom, 0 on a side

test('a thrown box flies, tumbles and comes to rest on the floor', () => {
  const g = boot(), {sim, state} = g, c = held(g); let top = 0;
  bad(sim.throwBox(999, [0, 1, 3], [1, 0, 0])); bad(sim.throwBox(c.uid, [0, NaN, 3], [1, 0, 0])); bad(sim.throwBox(c.uid, [0, 1, 3], [1, 0])); bad(sim.throwBox(c.uid, 'here', {}));
  good(sim.throwBox(c.uid, [-6, 1.2, 4], [-6, 3, 0])); bad(sim.throwBox(c.uid, [0, 1, 3], [1, 0, 0]), /not holding/);
  for (let i = 0; i < 40; i++) { sim.tick(1 / 60); top = Math.max(top, c.y); }
  assert.ok(top > 1.3, `it rose to ${top}`); still(g); assert.ok(c.x < -9 && c.x > -15, `landed at ${c.x}`);
  assert.ok(c.y > -0.12 && c.y < 0.12, `lies on the floor: ${c.y}`); assert.ok(c.q.length === 4 && [0, 1].some((v) => Math.abs(up(c) - v) < 0.02), `on a face: ${up(c)}`);
  assert.ok(g.events['box:bump'] >= 1); assert.equal(c.fly, undefined); good(sim.pickUp(c.uid)); assert.equal(state.cartons.length, 2);
});

test('walls, glass, ceiling and furniture stop a box, however hard it is thrown', () => {
  const g = boot({cards: real}), {sim, state} = g; rich(g);
  for (let i = 0; i < 48; i++) {
    const c = held(g, i % state.cartons.length), a = i * 2.399, inside = i % 2; g.state.cartons.forEach((o) => assert.ok(Number.isFinite(o.x + o.z)));
    good(sim.throwBox(c.uid, inside ? [0.4, 1.5, -5] : [i % 5 * 4 - 8, 1.5, 4.5], [Math.sin(a) * 40, (i % 7) * 3 - 4, Math.cos(a) * 40])); still(g, 16);
    assert.ok(c.y > -0.15 && Math.abs(c.x) < 18 && c.z < 9 && (c.z > 0 || L.zoneAt(state, c.x, c.z)), `throw ${i}: ${c.x} ${c.y} ${c.z}`);
    assert.ok(g.S.nav.nearest(c.x, c.z, 1.75), 'someone can still get to it');
  }
});

test('boxes stack, and fall when what is under them goes', () => {
  const g = boot(), {sim, state} = g; rich(g); state.cartons = [];
  const put = (x = -8, z = 5) => { const uid = box(g, 'pack_dawn'), c = state.cartons.find((q) => q.uid === uid); good(sim.pickUp(uid)); good(sim.putDown(uid, x, z, 0)); return c; };
  const [a, b, c] = [put(), put(), put()]; run(g, 1); assert.deepEqual([a.y, b.y, c.y], [0, H, 2 * H]); assert.equal(c.q, undefined, 'a neat pile stands still');
  good(sim.pickUp(b.uid)); still(g); assert.ok(Math.abs(c.y - H) < 0.03, `the top one drops onto the lowest: ${c.y}`); good(sim.putDown(b.uid, 8, 5));
  good(sim.pickUp(a.uid)); still(g); assert.ok(Math.abs(c.y) < 0.03, `and then to the floor: ${c.y}`); good(sim.putDown(a.uid, 8, 6));
  // One thrown onto a table stays up there until the table goes.
  const t = good(sim.place(kit(g, 'shelf_low' in FURN ? 'shelf_low' : 'case_table'), 0, -4, 0)).uid, f = state.furniture.find((x) => x.uid === t), h = FURN[f.type].size[1];
  good(sim.pickUp(c.uid)); good(sim.throwBox(c.uid, [f.x, 1.6, f.z + FURN[f.type].size[2] / 2 + 0.35], [0, 1.5, -1.6])); still(g); const high = c.y; assert.ok(Math.abs(high - h) < 0.06, `on the table: ${high}, table ${h}`);
  good(sim.pack(t)); still(g); assert.ok(c.y < 0.45, `it falls when the table goes: ${c.y}`);
});

test('a player walking into a box pushes it along', () => {
  const g = boot(), {sim, state} = g, c = state.cartons[0]; Object.assign(c, {x: -8, z: 5}); g.S.perch(c); const me = {x: -9.4, z: 5}; sim.runtime.player = me; sim.tick(1 / 60);
  for (let i = 0; i < 90; i++) { me.x += 2.6 / 60; sim.tick(1 / 60); } still(g); assert.ok(c.x > -7.2, `box ${c.x}, player ${me.x}`);
  const at = c.x; me.x = 6; for (let i = 0; i < 30; i++) sim.tick(1 / 60); assert.equal(c.x, at, 'being moved elsewhere is not a kick');
});

test('a box bounces off a visitor, who says so', () => {
  const g = boot(), {sim} = g; good(sim.setOpen(true)); for (let i = 0; i < 4000 && !sim.runtime.customers.length; i++) sim.tick(0.05);
  const p = sim.runtime.customers[0], c = held(g); g.S.tickCustomers = () => {}; Object.assign(p, {x: -8, z: 4.5}); good(sim.throwBox(c.uid, [-5.5, 1.2, 4.5], [-8, 1.4, 0])); const far = []; for (let i = 0; i < 60; i++) { sim.tick(1 / 60); Object.assign(p, {x: -8, z: 4.5}); far.push(c.x); }
  assert.equal(g.events['box:hit'], 1); assert.ok(Math.min(...far) > -8, 'it does not go through them'); assert.equal(p.bubble.icon, 'angry');
});

test('empty boxes vanish where they land, loose packs are not thrown, saves keep the pose', () => {
  const g = boot(), {sim, state} = g; let c = held(g); c.qty = 0; good(sim.throwBox(c.uid, [-6, 1.2, 4], [-4, 2, 0])); still(g); sim.tick(0.02); assert.ok(!state.cartons.includes(c));
  c = held(g); good(sim.throwBox(c.uid, [-6, 1.2, 4], [-4, 2, 1])); still(g); const back = reload(g).state.cartons.find((x) => x.uid === c.uid); assert.deepEqual([back.x, back.y, back.z, back.q], [c.x, c.y, c.z, c.q]);
  good(sim.pickUp(c.uid)); good(sim.putDown(c.uid, -6, 4, 1)); assert.equal(c.q, undefined, 'set down by hand it stands upright again'); assert.equal(c.y, 0);
});
