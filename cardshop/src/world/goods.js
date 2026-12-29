// The goods on one counter as real bodies: set down upright or flat, they wobble, lean, topple and pile up.
// Only for the eye, so every player works it out alone. Lengths are in counter space with y = 0 on the counter top.
import {Body, Box, ContactMaterial, Material, Plane, Sphere, Vec3, World} from 'cannon-es';

const K = 10, STEP = 1 / 120, MOST = 8, THIN = 0.007;                         // bodies are ten times life size, which the solver handles far better than millimetres
const GRIP = 0.45, SLIP = 0;

// How a visitor lets go of something: dice() gives 0 to 1. Packs go down side by side like books, their edge to the cashier, but in
// a hurry, so some stand, some lean on a neighbour and some go over and take the next one with them. Boxes only land a little crooked.
export function letGo(dice, {pack = false, flat = false} = {}) {
  const both = (k) => (dice() * 2 - 1) * k, hurry = pack ? dice() : 0;
  if (!pack) return {turn: both(flat ? 0.4 : 0.22), lean: 0, roll: 0, dx: both(0.012), dz: both(0.012), drop: 0.025 + dice() * 0.02, push: [both(0.05), 0, both(0.05)], spin: [0, 0, 0]};
  return {turn: Math.PI / 2 + both(0.28), lean: both(0.08 + 0.42 * hurry), roll: both(0.05 + 0.16 * hurry), dx: both(0.008), dz: both(0.022), drop: 0.02 + 0.05 * hurry, push: [both(0.12 + 0.4 * hurry), 0, both(0.12)], spin: [both(2.5 * hurry), both(1), both(0.6 * hurry)]};
}
export function createGoods({x0, x1, z0, z1, onKnock = null}) {
  const world = new World({gravity: new Vec3(0, -9.8 * K, 0), allowSleep: true}), item = new Material('item'), top = new Material('top'), side = new Material('side'), bodies = new Map();
  let left = 0, since = 0;                                                       // since: seconds since a hand last touched the pile
  world.solver.iterations = 20; world.solver.tolerance = 1e-4;
  world.addContactMaterial(new ContactMaterial(item, top, {friction: GRIP, restitution: 0.12}));
  world.addContactMaterial(new ContactMaterial(item, item, {friction: GRIP * 0.8, restitution: 0.05}));
  world.addContactMaterial(new ContactMaterial(item, side, {friction: SLIP, restitution: 0.1}));                  // unseen edges: nothing can lean on them
  const plane = (material, x, y, z, ax, angle) => { const b = new Body({type: Body.STATIC, material, shape: new Plane(), position: new Vec3(x * K, y * K, z * K)}); b.quaternion.setFromAxisAngle(ax, angle); world.addBody(b); };
  const X = new Vec3(1, 0, 0), Y = new Vec3(0, 1, 0), H = Math.PI / 2;
  plane(top, 0, 0, 0, X, -H); plane(side, x0, 0, 0, Y, H); plane(side, x1, 0, 0, Y, -H); plane(side, 0, 0, z0, X, 0); plane(side, 0, 0, z1, X, Math.PI);

  // The height of whatever already lies under a spot.
  function over(x, z, w, d) {
    let y = 0;
    for (const b of bodies.values()) { b.updateAABB(); const {lowerBound: l, upperBound: u} = b.aabb; if (l.x < (x + w / 2) * K && u.x > (x - w / 2) * K && l.z < (z + d / 2) * K && u.z > (z - d / 2) * K) y = Math.max(y, u.y / K); }
    return y;
  }
  // A wedged pile can tremble forever. It is held ever more firmly, and after six seconds it lies still.
  const hold = (damp, slow) => { for (const b of bodies.values()) { b.linearDamping = damp; b.angularDamping = damp + 0.1; b.sleepSpeedLimit = slow; } };
  const stir = () => { since = 0; hold(0.05, 0.35); };
  const api = {
    // soft: a toy, square feet under a round head, so nothing balances on it.
    // Let go of an item just above the counter. size is its own width, height and depth; q its turn; foot the floor space it needs then.
    add(id, size, {x, z, q, tall, foot, drop = 0.03, spin = [0, 0, 0], push = [0, 0, 0], soft = false}) {
      const [w, h, d] = size.map((v) => Math.max(THIN, v)), y = over(x, z, foot[0], foot[1]) + tall / 2 + drop;
      const b = new Body({mass: 1, material: item, linearDamping: 0.05, angularDamping: 0.15, sleepSpeedLimit: 0.35, sleepTimeLimit: 0.3});
      if (soft) { const r = Math.min(w, d) * 0.46; b.addShape(new Box(new Vec3(w * K * 0.45, (h - r) * K / 2, d * K * 0.45)), new Vec3(0, -r * K / 2, 0)); b.addShape(new Sphere(r * K), new Vec3(0, (h / 2 - r) * K, 0)); }
      else b.addShape(new Box(new Vec3(w * K / 2, h * K / 2, d * K / 2)));
      b.position.set(x * K, y * K, z * K); b.quaternion.set(...q); b.angularVelocity.set(...spin); b.velocity.set(...push.map((v) => v * K)); b.wait = 0;
      b.addEventListener('collide', (e) => { const v = Math.abs(e.contact.getImpactVelocityAlongNormal()) / K; if (v > 0.25 && b.wait <= 0) { b.wait = 0.1; onKnock?.(v); } });
      world.addBody(b); bodies.set(id, b); stir();
    },
    // Take one away. What leaned on it falls, and its neighbours get a brush in passing.
    take(id, brush = 0.42) {
      const b = bodies.get(id); if (!b) return;
      world.removeBody(b); bodies.delete(id); stir();
      for (const o of bodies.values()) {
        o.wakeUp();
        const dx = o.position.x - b.position.x, dz = o.position.z - b.position.z, far = Math.hypot(dx, dz) / K, k = brush * K * Math.max(0, 1 - far / 0.2);
        if (k > 0) o.applyImpulse(new Vec3((dx / (far * K || 1) + 0.4) * k, 0, dz / (far * K || 1) * k), new Vec3(0, (o.aabb.upperBound.y - o.position.y) * 0.8, 0));
      }
    },
    has: (id) => bodies.has(id),
    // Moves everything on. True while anything still moves.
    step(dt) {
      let moving = false;
      for (const b of bodies.values()) { b.wait -= dt; if (b.sleepState !== Body.SLEEPING) moving = true; }
      if (!moving) { left = 0; return false; }
      since += dt; if (since > 2.5) hold(0.7, 1.5); if (since > 6) for (const b of bodies.values()) b.sleep();
      left = Math.min(left + dt, STEP * MOST);
      for (; left >= STEP; left -= STEP) world.step(STEP);
      for (const b of bodies.values()) if (!(b.position.y > -K) || !(Math.abs(b.position.x) + Math.abs(b.position.z) < 5 * K)) { b.position.set((x0 + x1) / 2 * K, 3, (z0 + z1) / 2 * K); b.velocity.setZero(); b.angularVelocity.setZero(); }
      return true;
    },
    pose(id) { const b = bodies.get(id); return b && {p: [b.position.x / K, b.position.y / K, b.position.z / K], q: [b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w]}; },
  };
  return api;
}
