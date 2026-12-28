// Walking for everyone: follow a path, keep a little distance from others, never enter a solid, recover when stuck.
const ARRIVE = 0.06, TURN_RATE = 9, STUCK = 4, PERSONAL = 0.52;

export function installWalk(S) {
  const {nav, run} = S;
  let budget = 0;                                                        // new paths allowed this tick, so a big move never causes a hitch
  S.pathBudget = () => { budget = 5; };

  S.makePerson = (data) => ({
    id: '', kind: 'customer', name: '', look: null, x: 0, z: 0, heading: 0, anim: 'idle', speed: 0, bag: [], dusty: 0, bubble: null, seated: null, patience: 1,
    pace: 1.4, do: 'idle', then: null, goal: null, path: null, step: 0, t: 0, sayT: 0, best: 1e9, stuck: 0, tries: 0, ...data,
  });
  S.goTo = (p, at, then, face = null) => {
    p.goal = {x: at.x, z: at.z, face}; p.then = then; p.do = 'walk'; p.path = null; p.step = 0; p.stuck = 0; p.tries = 0; p.best = 1e9;
  };
  S.repath = (p) => { p.path = null; p.step = 0; p.best = 1e9; };
  S.turn = (p, heading, dt) => {
    let d = (heading - p.heading) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2; else if (d < -Math.PI) d += Math.PI * 2;
    p.heading += d * Math.min(1, TURN_RATE * dt);
  };
  const place = (p, x, z) => { p.x = x; p.z = z; };

  // Returns 'moving', 'arrived' or 'lost' (no way there at all).
  S.walk = (p, dt, anim = 'walk') => {
    if (!p.path) {
      if (budget <= 0) { p.anim = 'idle'; p.speed = 0; return 'moving'; }
      budget--;
      p.path = nav.path(p, p.goal, {crew: p.kind === 'crew'}); p.step = 0; p.best = 1e9;
      if (!p.path) { p.anim = 'idle'; p.speed = 0; return 'lost'; }
    }
    let left = p.pace * dt, moved = 0;
    const ox = p.x, oz = p.z;
    while (left > 0 && p.step < p.path.length) {
      const w = p.path[p.step], dx = w.x - p.x, dz = w.z - p.z, d = Math.hypot(dx, dz), last = p.step === p.path.length - 1;
      if (d <= (last ? ARRIVE : 0.14)) { p.step++; p.best = 1e9; continue; }
      const go = Math.min(left, d);
      const fx = dx / d, fz = dz / d;
      let vx = fx, vz = fz;
      if (!last || d > 0.7) {                                            // drift aside for other people, but never backwards
        for (const list of [run.customers, run.crew]) for (const o of list) {
          if (o === p) continue;
          const ax = p.x - o.x, az = p.z - o.z, a2 = ax * ax + az * az;
          if (a2 > PERSONAL * PERSONAL || a2 < 1e-6) continue;
          const a = Math.sqrt(a2), k = (1 - a / PERSONAL) * 0.9, side = ax * -fz + az * fx >= 0 ? 1 : -1;
          vx -= fz * side * k; vz += fx * side * k;
        }
        const n = Math.hypot(vx, vz) || 1;
        vx /= n; vz /= n;
      }
      const q = nav.slide(p.x + vx * go, p.z + vz * go);
      if (nav.blocked(q.x, q.z, 0.2)) { const r = nav.slide(p.x + dx / d * go, p.z + dz / d * go); place(p, nav.blocked(r.x, r.z, 0.2) ? p.x : r.x, nav.blocked(r.x, r.z, 0.2) ? p.z : r.z); }
      else place(p, q.x, q.z);
      left -= go; moved += go;
      const nd = Math.hypot(w.x - p.x, w.z - p.z);
      if (nd < p.best - 0.04) { p.best = nd; p.stuck = 0; }
      if (moved > 2) break;
    }
    p.speed = Math.hypot(p.x - ox, p.z - oz) / Math.max(dt, 1e-6);
    if (p.step >= p.path.length) {
      const end = p.path[p.path.length - 1];
      if (end) place(p, end.x, end.z);
      p.speed = 0; p.anim = 'idle';
      return 'arrived';
    }
    if (p.speed > 0.05) S.turn(p, Math.atan2(p.x - ox, p.z - oz), dt);
    p.anim = anim;
    p.stuck += dt;
    // Pushed off the route and now behind something: plan again at once instead of rubbing against it.
    if (p.stuck > 0.5 && !nav.clear(p.x, p.z, p.path[p.step].x, p.path[p.step].z, 0.2)) { const s = p.stuck; S.repath(p); p.stuck = s; }
    if (p.stuck > STUCK) {
      p.stuck = 0; S.repath(p);
      if (++p.tries > 1) S.unstick(p);
    }
    return 'moving';
  };
  S.unstick = (p) => { const at = nav.nearest(p.x, p.z, 3) || nav.nearest(0, 1.5, 3); place(p, at.x, at.z); S.repath(p); S.rescued = (S.rescued || 0) + 1; };
}
