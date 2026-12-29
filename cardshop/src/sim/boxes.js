// Delivery boxes as real bodies: they are thrown, tumble, bounce, stack, topple and get shoved along the floor.
// Runs wherever the shop runs (the host, in co-op) and writes the result into each carton, so saves and friends see the same.
// A carton on the floor has x, z, y (height of its underside while it stands upright) and, once it has moved, q, its turn
// as a quaternion. Nothing is computed while every box lies still.
import {Body, Box, ContactMaterial, Material, Quaternion, Vec3, World} from 'cannon-es';
import {FURN, CARTON} from '../data/furniture.js';
import * as L from '../core/layout.js';

const [W, H, D] = CARTON, STEP = 1 / 90, GRAVITY = -11, FAST = 11, TOO_LONG = 12, FACADE = 5.2, BODY = 0.3;
const cut = (v, n) => Math.round(v * n) / n || 0, round = (v) => cut(v, 1000), turnOf = (q) => [q.x, q.y, q.z, q.w].map((v) => cut(v, 1e4));      // `|| 0` turns -0 into 0, as saving does

export function installBoxes(S) {
  const {state, bus, run, no, yes, sim} = S;
  const card = new Material('box'), hard = new Material('hard');
  let world = null, bodies = new Map(), solid = [], doors = [], stale = true, left = 0, awake = 0, was = new Map();

  function start() {
    world = new World({gravity: new Vec3(0, GRAVITY, 0), allowSleep: true});
    world.solver.iterations = 14; world.defaultContactMaterial.friction = 0.5;
    world.addContactMaterial(new ContactMaterial(card, hard, {friction: 0.7, restitution: 0.22}));
    world.addContactMaterial(new ContactMaterial(card, card, {friction: 0.55, restitution: 0.1}));
  }
  const block = (x0, x1, y0, y1, z0, z1) => {
    const b = new Body({type: Body.STATIC, material: hard, shape: new Box(new Vec3((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2)), position: new Vec3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)});
    world.addBody(b); solid.push(b); return b;
  };
  // The shop as blocks. Rebuilt after furniture or rooms change, and then whatever stood on something may fall.
  function build() {
    const first = !solid.length; stale = false;
    for (const b of solid) world.removeBody(b);
    solid = []; doors = [];
    const C = L.CONCOURSE, T = L.WALL / 2;
    block(C.x0 - 1, C.x1 + 1, -1, 0, -30, C.z1 + 1);
    block(C.x0 - 1, C.x0, 0, 8, -1, C.z1 + 1); block(C.x1, C.x1 + 1, 0, 8, -1, C.z1 + 1); block(C.x0 - 1, C.x1 + 1, 0, 8, C.z1 - 0.2, C.z1 + 1);
    block(C.x0 - 1, C.x1 + 1, L.WALL_H, 8, -1, T); block(C.x0 - 1, C.x1 + 1, 4.6, 6, 0, C.z1);
    for (const b of L.wallBoxes(state)) block(b.x0, b.x1, 0, L.WALL_H + 0.2, b.z0, b.z1);
    const front = state.modules.filter((m) => m.cz === 0).map(L.room).sort((a, b) => a.x0 - b.x0);
    let x = C.x0;
    for (const r of [...front, {x0: C.x1, x1: C.x1}]) { if (r.x0 > x) block(x, r.x0, 0, FACADE, -0.6, T); x = Math.max(x, r.x1); }
    for (const m of state.modules) { const r = L.room(m); block(r.x0, r.x1, L.WALL_H, L.WALL_H + 0.6, r.z0, r.z1); }
    for (const w of L.walls(state)) if (w.kind === 'front' && w.gap) { const at = w.x1 + (w.gap.from + w.gap.to) / 2, half = (w.gap.to - w.gap.from) / 2; doors.push({x: at, half, body: block(at - half, at + half, 0, 2.5, -0.05, 0.05)}); }
    for (const at of L.BENCHES) block(at - 1.5, at + 1.5, 0, 0.45, 8.05, 8.48);
    for (const at of L.BINS) block(at - 0.17, at + 0.17, 0, 0.78, 8.03, 8.37);
    for (const f of state.furniture) {
      const t = FURN[f.type];
      if (t.mount === 'wall' || t.flat) continue;
      const p = L.footprint(f.type, f.x, f.z, f.rot); block(p.x0, p.x1, 0, t.size[1], p.z0, p.z1);
    }
    for (const [uid, b] of bodies) { const c = S.carton(uid); if (c && (c.q || !first && (c.y > 0.02 || touching(b)))) b.wakeUp(); }      // a save may have caught one in the air
  }
  const touching = (b) => solid.some((s, i) => { if (!i) return false; const h = s.shapes[0].halfExtents, p = s.position; return Math.abs(p.x - b.position.x) < h.x + 0.24 && Math.abs(p.z - b.position.z) < h.z + 0.24 && Math.abs(p.y - b.position.y) < h.y + 0.18; });

  // Where a box set down at a spot comes to stand: on the floor, or on the highest box already there.
  S.perch = (c) => {
    let y = 0, tilted = false;
    for (const o of state.cartons) if (o !== c && o.where === 'floor' && o.y !== undefined && Math.abs(o.x - c.x) < 0.4 && Math.abs(o.z - c.z) < 0.36 && o.y + H > y) { y = o.y + H; tilted = !!o.q; }
    delete c.q; c.y = round(y);
    return tilted;
  };
  const place = (b, c) => { const p = L.cartonPose(c); b.position.set(p.x, p.y, p.z); b.quaternion.set(...p.q); b.velocity.setZero(); b.angularVelocity.setZero(); b.aabbNeedsUpdate = true; };
  function add(c) {
    const b = new Body({mass: 6, material: card, shape: new Box(new Vec3(W / 2, H / 2, D / 2)), linearDamping: 0.04, angularDamping: 0.12, sleepSpeedLimit: 0.16, sleepTimeLimit: 0.35});
    b.uid = c.uid; b.time = 0; b.quiet = 0;
    b.addEventListener('collide', (e) => {
      const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
      if (v > 1.1 && b.quiet <= 0) { b.quiet = 0.12; bus.emit('box:bump', {uid: b.uid, x: round(b.position.x), z: round(b.position.z), v: Math.round(v * 10) / 10}); }
    });
    place(b, c); world.addBody(b); bodies.set(c.uid, b);
    return b;
  }
  const wakeNear = (p, r = 0.85) => { for (const b of bodies.values()) if (Math.hypot(b.position.x - p.x, b.position.z - p.z) < r && b.position.y > p.y - 0.05) b.wakeUp(); };

  // Bring the bodies in line with the cartons: new ones, ones someone picked up, ones that were moved by hand.
  function follow() {
    const live = new Set();
    for (const c of state.cartons) {
      if (c.where !== 'floor') continue;
      const loose = c.y === undefined && S.perch(c);
      let b = bodies.get(c.uid);
      if (!b) { b = add(c); if (!loose) b.sleep(); }
      else if (b.at !== c.x || b.up !== c.y || b.to !== c.z) { place(b, c); if (!loose) b.sleep(); }
      b.at = c.x; b.up = c.y; b.to = c.z; live.add(c.uid);
      if (c.fly) { b.velocity.set(...c.fly); b.angularVelocity.set(...c.spin); b.by = c.from; b.free = 0.45; delete c.fly; delete c.spin; delete c.from; b.wakeUp(); }
    }
    for (const [uid, b] of bodies) if (!live.has(uid)) { world.removeBody(b); bodies.delete(uid); wakeNear(b.position); }
  }
  // Players push boxes out of their way with their legs.
  function shove(dt) {
    const people = [...(run.player ? [{id: 'host', ...run.player}] : []), ...run.mates.map((m) => ({id: m.id, x: m.x, z: m.z}))], now = new Map();
    for (const p of people) {
      const o = was.get(p.id), vx = o ? (p.x - o.x) / dt : 0, vz = o ? (p.z - o.z) / dt : 0; now.set(p.id, p);
      if (!o || Math.hypot(p.x - o.x, p.z - o.z) > 0.6 || Math.hypot(vx, vz) < 0.2) continue;
      for (const b of bodies.values()) {
        const dx = b.position.x - p.x, dz = b.position.z - p.z, d = Math.hypot(dx, dz) || 1e-3;
        if (d > BODY + 0.24 || b.position.y > 0.95 || (b.free > 0 && b.by === p.id)) continue;
        const nx = dx / d, nz = dz / d, v = Math.min(3.4, vx * nx + vz * nz), have = b.velocity.x * nx + b.velocity.z * nz;
        if (v < 0.15 || have >= v) continue;
        b.wakeUp(); b.velocity.x += nx * (v - have); b.velocity.z += nz * (v - have);
      }
    }
    was = now;
  }
  // A flying box bounces off people. They have opinions about it.
  function hit(b) {
    if ((b.hurt -= STEP) > 0) return;
    const speed = Math.hypot(b.velocity.x, b.velocity.z);
    if (speed < 2) return;
    for (const p of [...run.customers, ...run.crew, ...run.mates]) {
      const dx = b.position.x - p.x, dz = b.position.z - p.z, d = Math.hypot(dx, dz) || 1e-3;
      if (d > 0.46 || b.position.y > 1.85 || b.by === p.id || b.velocity.x * dx + b.velocity.z * dz > 0) continue;
      b.hurt = 0.5; const n = {x: dx / d, z: dz / d}, v = b.velocity.x * n.x + b.velocity.z * n.z;
      b.velocity.x -= 1.35 * v * n.x; b.velocity.z -= 1.35 * v * n.z;
      if (S.customer(p.id) === p) { p.sayT = 0; S.say(p, {icon: 'angry', text: ['Hey! Watch it!', 'Ow. Did you just throw a box at me?', 'I came for cards, not concussions.', 'Rude.']}, 2.6); }
      bus.emit('box:hit', {uid: b.uid, id: p.id, v: Math.round(speed * 10) / 10});
      return;
    }
  }
  function settle(c, b) {
    if (c.kind === 'stock' && c.qty < 1) return S.removeCarton(c);                     // an empty box is flattened where it lands
    if (Math.abs(b.position.x) > L.CONCOURSE.x1 || b.position.y < -0.5 || !S.nav.nearest(c.x, c.z, 1.7)) {
      const at = S.padSpot(); c.x = at.x; c.z = at.z; S.perch(c);
      bus.emit('toast', {text: 'That box ended up out of reach, so it is back on the delivery pad', tone: 'info'});
    }
    bus.emit('carton:change', {uid: c.uid});
  }

  S.tickBoxes = (dt) => {
    if (!world) start();
    follow();
    if (stale) build();
    shove(dt);
    awake = 0; for (const b of bodies.values()) if (b.sleepState !== Body.SLEEPING) awake++;
    if (!awake) { left = 0; return; }
    const near = [...(run.player ? [run.player] : []), ...run.mates, ...run.customers, ...run.crew];
    for (const d of doors) d.body.collisionResponse = !near.some((p) => Math.abs(p.z) < 2.4 && Math.abs(p.x - d.x) < d.half + 1.2) && ![...bodies.values()].some((b) => Math.abs(b.position.z) < 0.4 && Math.abs(b.position.x - d.x) < d.half);
    for (left = Math.min(left + dt, 0.25); left >= STEP; left -= STEP) {
      world.step(STEP);
      for (const b of bodies.values()) if (b.sleepState !== Body.SLEEPING) { b.quiet -= STEP; b.free -= STEP; b.time += STEP; hit(b); }
    }
    for (const [uid, b] of [...bodies]) {
      const c = S.carton(uid), asleep = b.sleepState === Body.SLEEPING;
      if (!c || asleep && !b.time) continue;
      if (b.time > TOO_LONG) b.sleep();
      const p = b.position, q = b.quaternion;
      c.x = b.at = round(p.x); c.y = b.up = round(p.y - H / 2); c.z = b.to = round(p.z); c.q = turnOf(q);
      if (b.sleepState === Body.SLEEPING) { b.time = 0; settle(c, b); }
    }
  };
  for (const e of ['furniture:add', 'furniture:move', 'furniture:remove', 'module']) bus.on(e, () => { stale = true; });
  S.boxesMoving = () => awake;

  Object.assign(sim, {
    // Let go of the held box at `from` with speed `v` (metres a second). The rest is up to gravity.
    throwBox(uid, from, v) {
      const c = S.carton(uid), ok3 = (a) => Array.isArray(a) && a.length === 3 && a.every(Number.isFinite);
      if (!c || c.where !== 'held' || c.by || S.elsewhere(c)) return no('You are not holding that');
      if (c.loose) return no('Put these back on the shelf instead');
      if (!ok3(from) || !ok3(v)) return no('That did not work');
      const C = L.CONCOURSE, p = L.pushOut(L.solids(state), Math.max(C.x0 + 0.5, Math.min(C.x1 - 0.5, from[0])), Math.min(C.z1 - 0.5, from[2]), 0.3);
      if (p.z < 0.3 && !L.zoneAt(state, p.x, Math.min(p.z, -0.01))) p.z = 0.35;
      const k = Math.min(1, FAST / (Math.hypot(...v) || 1)), yaw = Math.atan2(-v[0], -v[2]), q = new Quaternion().setFromEuler(0, yaw, 0), side = {x: Math.cos(yaw), z: -Math.sin(yaw)}, hard_ = Math.hypot(...v) * k;
      delete c.who;
      Object.assign(c, {where: 'floor', rack: null, x: round(p.x), z: round(p.z), y: round(Math.max(0.05, Math.min(2.2, from[1])) - H / 2), q: turnOf(q)});
      if (!S.copy) { const s = (c.uid * 37 % 11 - 5) / 5; Object.assign(c, {fly: v.map((n) => n * k), spin: [side.x * -0.42 * hard_, s * 0.9, side.z * -0.42 * hard_], from: S.actor ? `mate:${S.actor}` : 'host'}); }
      state.cartons.push(...state.cartons.splice(state.cartons.indexOf(c), 1));
      bus.emit('carton:change', {uid});
      return yes({uid});
    },
  });
}
