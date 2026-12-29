// Walking grid for customers and crew. Rebuilt from layout solids whenever furniture or modules change.
// Cells are blocked when their centre is closer than a body radius to a solid, so any grid path is safe to walk.
import {solids, zoneAt, pushOut, hasLot, room, CONCOURSE, DOOR_W, LOT} from '../core/layout.js';

export const BODY = 0.25;
const C = 0.2, X0 = -18, Z0 = -24, W = 180, H = 165, N = W * H, EPS = 1e-6;
const BW = 36, BH = 33;                                                  // 1 m buckets of nearby boxes
const px = (i) => X0 + ((i % W) + 0.5) * C, pz = (i) => Z0 + (Math.floor(i / W) + 0.5) * C;
const cellIndex = (x, z) => {
  const ix = Math.floor((x - X0) / C), iz = Math.floor((z - Z0) / C);
  return ix < 0 || iz < 0 || ix >= W || iz >= H ? -1 : iz * W + ix;
};
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export function createNav(state) {
  const cost = new Uint8Array(N), open = new Uint8Array(N), stack = new Int32Array(N);
  const g = new Float32Array(N), from = new Int32Array(N), stamp = new Int32Array(N), closed = new Int32Array(N);
  const heapI = new Int32Array(N * 2), heapF = new Float32Array(N * 2);
  let boxes = [], near = [], gen = 0;
  const nav = {version: 0};

  const fill = (x0, x1, z0, z1, v) => {                                  // centres strictly inside the range
    const a = Math.max(0, Math.ceil((x0 - X0) / C - 0.5 + EPS)), b = Math.min(W - 1, Math.floor((x1 - X0) / C - 0.5 - EPS));
    const c = Math.max(0, Math.ceil((z0 - Z0) / C - 0.5 + EPS)), d = Math.min(H - 1, Math.floor((z1 - Z0) / C - 0.5 - EPS));
    if (b >= a) for (let iz = c; iz <= d; iz++) cost.fill(v, iz * W + a, iz * W + b + 1);
  };

  nav.rebuild = () => {
    boxes = solids(state);
    cost.fill(0);
    fill(CONCOURSE.x0 + 0.4, CONCOURSE.x1 - 0.4, BODY, CONCOURSE.z1 - BODY, 1);
    fill(-DOOR_W / 2, DOOR_W / 2, -0.01, 0.31, 1);
    // The sign by building B's street door asks people to use the main entrance, so it costs a detour's worth.
    if (hasLot(state)) fill(LOT.front.x - LOT.front.w / 2, LOT.front.x + LOT.front.w / 2, -0.01, 0.31, 40);
    // Stock rooms cost more, so shoppers only cross one when there is no other way.
    for (const m of state.modules) { const r = room(m); fill(r.x0 - 0.01, r.x1 + 0.01, r.z0 - 0.01, r.z1, m.kind === 'storage' ? 5 : 1); }
    near = Array.from({length: BW * BH}, () => []);
    for (const b of boxes) {
      fill(b.x0 - BODY, b.x1 + BODY, b.z0 - BODY, b.z1 + BODY, 0);
      const r = 0.55, a0 = Math.max(0, Math.floor(b.x0 - r - X0)), a1 = Math.min(BW - 1, Math.floor(b.x1 + r - X0));
      const c0 = Math.max(0, Math.floor(b.z0 - r - Z0)), c1 = Math.min(BH - 1, Math.floor(b.z1 + r - Z0));
      for (let j = c0; j <= c1; j++) for (let i = a0; i <= a1; i++) near[j * BW + i].push(b);
    }
    // Everything connected to the concourse.
    open.fill(0);
    let top = 0;
    const seed = cellIndex(0.1, 3.1);
    open[seed] = 1; stack[top++] = seed;
    while (top) {
      const i = stack[--top], ix = i % W;
      if (ix > 0 && cost[i - 1] && !open[i - 1]) { open[i - 1] = 1; stack[top++] = i - 1; }
      if (ix < W - 1 && cost[i + 1] && !open[i + 1]) { open[i + 1] = 1; stack[top++] = i + 1; }
      if (i >= W && cost[i - W] && !open[i - W]) { open[i - W] = 1; stack[top++] = i - W; }
      if (i < N - W && cost[i + W] && !open[i + W]) { open[i + W] = 1; stack[top++] = i + W; }
    }
    nav.version++;
    return nav;
  };

  const NONE = [];
  const bucket = (x, z) => {
    const i = Math.floor(x - X0), j = Math.floor(z - Z0);
    return i < 0 || j < 0 || i >= BW || j >= BH ? NONE : near[j * BW + i];
  };
  const hits = (list, x, z, r) => {
    for (const b of list) {
      const dx = x - Math.max(b.x0, Math.min(x, b.x1)), dz = z - Math.max(b.z0, Math.min(z, b.z1));
      if (dx * dx + dz * dz < r * r - EPS) return true;
    }
    return false;
  };
  nav.blocked = (x, z, r = BODY) => !zoneAt(state, x, z) || hits(r <= 0.55 ? bucket(x, z) : boxes, x, z, r);
  nav.free = (x, z) => { const i = cellIndex(x, z); return i >= 0 && open[i] === 1; };
  // Standing room that is cut off from the concourse.
  nav.pocket = (x, z) => { const i = cellIndex(x, z); return i >= 0 && cost[i] > 0 && open[i] !== 1; };
  nav.slide = (x, z) => pushOut(bucket(x, z), x, z, BODY);

  // Exact test: does a body walking the straight line from a to b touch anything?
  nav.clear = (ax, az, bx, bz, pad = BODY) => {
    const dx = bx - ax, dz = bz - az;
    for (const b of boxes) {
      const x0 = b.x0 - pad + EPS, x1 = b.x1 + pad - EPS, z0 = b.z0 - pad + EPS, z1 = b.z1 + pad - EPS;
      let t0 = 0, t1 = 1;
      if (Math.abs(dx) < 1e-9) { if (ax <= x0 || ax >= x1) continue; }
      else { let a = (x0 - ax) / dx, c = (x1 - ax) / dx; if (a > c) { const t = a; a = c; c = t; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 >= t1) continue; }
      if (Math.abs(dz) < 1e-9) { if (az <= z0 || az >= z1) continue; }
      else { let a = (z0 - az) / dz, c = (z1 - az) / dz; if (a > c) { const t = a; a = c; c = t; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 >= t1) continue; }
      return false;
    }
    return true;
  };

  // Closest walkable, connected point within `max` metres. Returns {x, z, d} or null.
  nav.nearest = (x, z, max = 1.2) => {
    const at = cellIndex(x, z);
    if (at >= 0 && open[at] && !hits(bucket(x, z), x, z, BODY)) return {x, z, d: 0};
    const ix = Math.floor((x - X0) / C), iz = Math.floor((z - Z0) / C), rings = Math.ceil(max / C) + 1;
    let best = -1, bestD = max * max;
    for (let r = 0; r <= rings; r++) {
      if (best >= 0 && (r - 1) * C > Math.sqrt(bestD)) break;
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i += Math.abs(j) === r || !r ? 1 : 2 * r) {
        const a = ix + i, b = iz + j;
        if (a < 0 || b < 0 || a >= W || b >= H) continue;
        const c = b * W + a;
        if (!open[c]) continue;
        const d = (px(c) - x) ** 2 + (pz(c) - z) ** 2;
        if (d < bestD) { bestD = d; best = c; }
      }
    }
    return best < 0 ? null : {x: px(best), z: pz(best), d: Math.sqrt(bestD)};
  };

  const push = (n, i, f) => {
    let k = n;
    while (k > 0) { const p = (k - 1) >> 1; if (heapF[p] <= f) break; heapF[k] = heapF[p]; heapI[k] = heapI[p]; k = p; }
    heapF[k] = f; heapI[k] = i;
  };
  const pop = (n) => {                                                   // n = size after removal
    const f = heapF[n], i = heapI[n];
    let k = 0;
    for (;;) {
      let c = 2 * k + 1;
      if (c >= n) break;
      if (c + 1 < n && heapF[c + 1] < heapF[c]) c++;
      if (heapF[c] >= f) break;
      heapF[k] = heapF[c]; heapI[k] = heapI[c]; k = c;
    }
    heapF[k] = f; heapI[k] = i;
  };

  // Returns waypoints [{x, z}, ...] ending at `to` (or the closest walkable point to it), or null.
  nav.path = (a, b, {crew = false} = {}) => {
    const s = nav.nearest(a.x, a.z, 1.6), e = nav.nearest(b.x, b.z, 1);
    if (!s || !e) return null;
    if (nav.clear(a.x, a.z, e.x, e.z)) return [{x: e.x, z: e.z}];
    const start = cellIndex(s.x, s.z), goal = cellIndex(e.x, e.z), gx = goal % W, gz = Math.floor(goal / W);
    gen++;
    let n = 0, found = false;
    const h = (i) => { const dx = Math.abs(i % W - gx), dz = Math.abs(Math.floor(i / W) - gz); return dx > dz ? dx + 0.4142 * dz : dz + 0.4142 * dx; };
    g[start] = 0; from[start] = -1; stamp[start] = gen;
    push(n++, start, h(start));
    while (n) {
      const i = heapI[0];
      if (--n) pop(n);
      if (closed[i] === gen) continue;
      closed[i] = gen;
      if (i === goal) { found = true; break; }
      const ix = i % W, iz = Math.floor(i / W);
      for (let k = 0; k < 8; k++) {
        const x = ix + DIRS[k][0], z = iz + DIRS[k][1];
        if (x < 0 || z < 0 || x >= W || z >= H) continue;
        const j = z * W + x;
        if (!open[j] || closed[j] === gen) continue;
        if (k > 3 && (!cost[iz * W + x] || !cost[z * W + ix])) continue;  // no cutting corners
        const v = g[i] + (k > 3 ? 1.4142 : 1) * (crew ? 1 : cost[j]);
        if (stamp[j] === gen && g[j] <= v) continue;
        g[j] = v; from[j] = i; stamp[j] = gen;
        if (n < N * 2 - 1) push(n++, j, v + h(j));
      }
    }
    if (!found) return null;
    // Corners of the grid route, then pull the string tight so people cut across open floor.
    const raw = [{x: e.x, z: e.z}];
    let dir = 99, last = goal;
    for (let i = from[goal]; i >= 0; i = from[i]) {
      const d = last - i;
      if (d === dir && raw.length > 1) raw[raw.length - 1] = {x: px(i), z: pz(i)}; else raw.push({x: px(i), z: pz(i)});
      dir = d; last = i;
    }
    if (raw.length === 1) raw.push({x: px(start), z: pz(start)});
    raw.reverse();
    const out = [];
    let at = {x: a.x, z: a.z};
    if (!nav.clear(at.x, at.z, raw[0].x, raw[0].z)) { out.push(raw[0]); at = raw[0]; }
    for (let i = 0; i < raw.length; i++) {
      const next = raw[i + 1];
      if (next && nav.clear(at.x, at.z, next.x, next.z)) continue;
      if (raw[i] !== at) { out.push(raw[i]); at = raw[i]; }
    }
    return out;
  };
  return nav.rebuild();
}
