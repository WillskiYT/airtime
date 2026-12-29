// Shop geometry shared by simulation, player and renderer. Pure functions of state, no three.js.
// The shop is a set of 6 m modules on a grid. Module (cx, cz) covers x in [cx*6-3, cx*6+3], z in [-(cz+1)*6, -cz*6].
// Row cz = 0 faces the station concourse (z > 0). The entrance is centred on x = 0, z = 0.
import {FURN, CARTON} from '../data/furniture.js';

export const CELL = 6, WALL = 0.16, WALL_H = 3.2, DOOR_W = 2.2, GATE_W = 1.8;
export const GRID = {minX: -2, maxX: 2, minZ: 0, maxZ: 3};              // 20 possible modules
// Building B is the unit to the right: columns above zero, walled off from the shop. It has its own entrance from the
// concourse, in the middle of its front, and one door through the wall between them, near the back. It is always one open room. Modules that belong to it carry `b: true`.
// It is one column, narrower than the shop's modules: x0 to x1.
export const LOT = {cx: 1, x0: CELL / 2, x1: CELL / 2 + 4, w: 4, start: [[1, 0], [1, 1]], link: {cz: 1, from: 0.75, to: 1.9}, front: {x: CELL / 2 + 2, w: 1.15}};
LOT.door = {x: CELL / 2, z: -(LOT.link.cz + 1) * CELL + (LOT.link.from + LOT.link.to) / 2, w: LOT.link.to - LOT.link.from};
// Where building B's street door sits along its front: at the shop's end.
export const frontGap = () => ({from: LOT.front.x - LOT.front.w / 2 - LOT.x0, to: LOT.front.x + LOT.front.w / 2 - LOT.x0});
export const hasLot = (state) => state.modules.some((m) => m.b);
// Shops from before building B may have grown to the right already. They keep that room, and B is not on offer.
export const lotTaken = (state) => state.modules.some((m) => m.cx > 0 && !m.b);
export const CONCOURSE = {x0: -18, x1: 18, z0: 0, z1: 9};
export const PAD = {x: 7.4, z: 2.6, w: 3.2, d: 2.4};                    // delivery pad on the concourse
export const BENCHES = [-13.5, -4.5, 4.5, 13.5], BINS = [-9, 9];          // x of what stands along the window, z = 8.2
export const SPAWN = {x: 0, z: 3.2, yaw: 0};                            // yaw 0 looks toward -z (into the shop)
// Built-in stations that replace menus. They hang on walls nothing else can use, so they exist in every shop and every save.
//   x, y, z = centre of the face you look at; heading = way it faces (0 = +z); w, h = size of that face
export const FIXTURES = [
  {id: 'console', name: 'Station console', x: 2.05, y: 1.45, z: -0.16, heading: Math.PI, w: 1.0, h: 0.62},
  {id: 'board', name: 'Notice board', x: -2.05, y: 1.5, z: -0.14, heading: Math.PI, w: 1.3, h: 0.9},
  {id: 'gradebox', name: 'Grading drop box', x: -2.05, y: 1.2, z: 0.3, heading: 0, w: 0.6, h: 0.5},
];
export const FIXTURE = Object.fromEntries(FIXTURES.map((f) => [f.id, f]));
export const TURN = Math.PI / 2;
// Where a carton on the floor stands: its centre and its turn as a quaternion. One set down by hand gets a slight random turn.
export function cartonPose(c) {
  const a = c.rot * TURN / 2 + ((c.uid * 11) % 7 - 3) * 0.011;
  return {x: c.x, y: (c.y || 0) + CARTON[1] / 2, z: c.z, q: c.q || [0, Math.sin(a), 0, Math.cos(a)]};
}

export const moduleKey = (cx, cz) => `${cx},${cz}`;
export const moduleAt = (state, cx, cz) => state.modules.find((m) => m.cx === cx && m.cz === cz) || null;
// The floor a module covers.
export const room = (m) => ({x0: m.b ? LOT.x0 : m.cx * CELL - CELL / 2, x1: m.b ? LOT.x1 : m.cx * CELL + CELL / 2, z0: -(m.cz + 1) * CELL, z1: -m.cz * CELL});
export const cellOf = (x, z) => ({cx: Math.floor((x + CELL / 2) / CELL), cz: Math.floor(-z / CELL)});

export function zoneAt(state, x, z) {
  if (z >= 0) return x >= CONCOURSE.x0 && x <= CONCOURSE.x1 && z <= CONCOURSE.z1 ? 'concourse' : null;
  const {cx, cz} = cellOf(x, z), m = moduleAt(state, cx, cz);
  return m && !(m.b && x > LOT.x1) ? m.kind : null;                         // 'shop' | 'storage' | null
}

// Unowned cells that touch an owned one of the same building.
export function dockable(state) {
  const out = [], old = lotTaken(state);
  for (let cz = GRID.minZ; cz <= GRID.maxZ; cz++) for (let cx = GRID.minX; cx <= GRID.maxX; cx++) {
    if (moduleAt(state, cx, cz) || (!old && cx > LOT.cx)) continue;
    const b = cx > 0 && !old, next = ([i, j]) => { const m = moduleAt(state, cx + i, cz + j); return m && !!m.b === b; };
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(next)) out.push(b ? {cx, cz, b} : {cx, cz});
  }
  return out;
}

// Wall runs: {x1, z1, x2, z2, kind, gap, nx, nz, a, b}
//   kind 'front' (concourse side), 'outer' (hull), 'divider' (shop to storage, or between the two buildings: `party`).
//   len  length of the run. Building B's front and back are shorter than the rest.
//   gap  null or {from, to} distance range along the run that is open (entrance, stock-room gate or connecting door).
//   nx,nz points from the wall into module `a`.
export function walls(state) {
  const out = [];
  for (const m of state.modules) {
    const {x0, x1, z0: zb, z1: zf} = room(m);
    const sides = [
      {n: [0, 1], run: [x0, zf, x1, zf], in: [0, -1]},
      {n: [0, -1], run: [x0, zb, x1, zb], in: [0, 1]},
      {n: [-1, 0], run: [x0, zb, x0, zf], in: [1, 0]},
      {n: [1, 0], run: [x1, zb, x1, zf], in: [-1, 0]},
    ];
    for (const s of sides) {
      const other = moduleAt(state, m.cx + s.n[0], m.cz - s.n[1]);
      const base = {x1: s.run[0], z1: s.run[1], x2: s.run[2], z2: s.run[3], len: s.n[1] ? x1 - x0 : CELL, nx: s.in[0], nz: s.in[1], a: moduleKey(m.cx, m.cz), b: other ? moduleKey(other.cx, other.cz) : null};
      if (m.cz === 0 && s.n[1] === 1) {
        out.push({...base, kind: 'front', gap: m.cx === 0 ? {from: (CELL - DOOR_W) / 2, to: (CELL + DOOR_W) / 2} : m.b ? frontGap() : null});
      } else if (!other) out.push({...base, kind: 'outer', gap: null});
      else if (!!other.b !== !!m.b) { if (m.b) out.push({...base, kind: 'divider', party: true, gap: m.cz === LOT.link.cz ? {from: LOT.link.from, to: LOT.link.to} : null}); }
      else if (other.kind !== m.kind && !m.b && base.a < base.b) out.push({...base, kind: 'divider', gap: {from: (CELL - GATE_W) / 2, to: (CELL + GATE_W) / 2}});
    }
  }
  return out;
}

const segBox = (w, from, to) => {
  const len = Math.hypot(w.x2 - w.x1, w.z2 - w.z1), dx = (w.x2 - w.x1) / len, dz = (w.z2 - w.z1) / len, t = WALL / 2;
  const ax = w.x1 + dx * from, az = w.z1 + dz * from, bx = w.x1 + dx * to, bz = w.z1 + dz * to;
  return {x0: Math.min(ax, bx) - (dx ? 0 : t), x1: Math.max(ax, bx) + (dx ? 0 : t), z0: Math.min(az, bz) - (dz ? 0 : t), z1: Math.max(az, bz) + (dz ? 0 : t)};
};
export function wallBoxes(state) {
  const out = [];
  for (const w of walls(state)) {
    if (!w.gap) { out.push({...segBox(w, 0, w.len), wall: true}); continue; }
    out.push({...segBox(w, 0, w.gap.from), wall: true}, {...segBox(w, w.gap.to, w.len), wall: true});
  }
  return out;
}

// Furniture transforms. rot is 0..3 quarter turns; heading = rot * PI/2 about +Y, so local +z maps to (sin, cos).
export function localToWorld(f, lx, lz) {
  const a = f.rot * TURN, c = Math.round(Math.cos(a)), s = Math.round(Math.sin(a));
  return {x: f.x + lx * c + lz * s, z: f.z - lx * s + lz * c};
}
export function footprint(type, x, z, rot, pad = 0) {
  const [w, , d] = FURN[type].size, odd = rot % 2 === 1;
  const hw = (odd ? d : w) / 2 + pad, hd = (odd ? w : d) / 2 + pad;
  return {x0: x - hw, x1: x + hw, z0: z - hd, z1: z + hd};
}
export const overlaps = (a, b, e = 0.001) => a.x0 < b.x1 - e && a.x1 > b.x0 + e && a.z0 < b.z1 - e && a.z1 > b.z0 + e;

// Boxes that block walking: walls plus floor furniture (rugs and wall pieces excluded).
export function solids(state) {
  const out = wallBoxes(state);
  for (const f of state.furniture) {
    const t = FURN[f.type];
    if (t.mount === 'wall' || t.flat) continue;
    out.push({...footprint(f.type, f.x, f.z, f.rot), uid: f.uid});
  }
  return out;
}

// Can this piece go here? Returns {ok, reason}. ignoreUid skips the piece being moved.
export function canPlace(state, type, x, z, rot, ignoreUid = null) {
  const t = FURN[type], fp = footprint(type, x, z, rot);
  const no = (reason) => ({ok: false, reason});
  if (t.mount === 'wall') {
    const w = wallBehind(state, x, z, rot, t);
    if (!w) return no('Hang this on a wall');
    for (const f of state.furniture) {
      if (f.uid === ignoreUid || FURN[f.type].mount !== 'wall' || f.rot !== rot) continue;
      const o = FURN[f.type];
      if (overlaps(fp, footprint(f.type, f.x, f.z, f.rot)) && t.y < o.y + o.size[1] && t.y + t.size[1] > o.y) return no('Something already hangs here');
    }
    return {ok: true};
  }
  const e = 0.02, corners = [[fp.x0 + e, fp.z0 + e], [fp.x1 - e, fp.z0 + e], [fp.x0 + e, fp.z1 - e], [fp.x1 - e, fp.z1 - e]];
  for (const [cx, cz] of corners) if (cz >= 0 || !zoneAt(state, cx, cz)) return no('Outside your shop');
  for (const w of wallBoxes(state)) if (overlaps(fp, w)) return no('Blocked by a wall');
  if (!t.flat) {
    for (const g of clearZones(state)) if (overlaps(fp, g)) return no('Keep the doorway clear');
    for (const f of state.furniture) {
      if (f.uid === ignoreUid) continue;
      const o = FURN[f.type];
      if (o.mount === 'wall' || o.flat) continue;
      if (overlaps(fp, footprint(f.type, f.x, f.z, f.rot))) return no('Something is in the way');
    }
  } else {
    for (const f of state.furniture) if (f.uid !== ignoreUid && FURN[f.type].flat && overlaps(fp, footprint(f.type, f.x, f.z, f.rot))) return no('Something is in the way');
  }
  return {ok: true};
}

// Areas that must stay free: in front of the entrance first, then the other entrance and both sides of every inner door.
export function clearZones(state) {
  const out = [{x0: -DOOR_W / 2, x1: DOOR_W / 2, z0: -1.3, z1: 0}];
  if (hasLot(state)) out.push({x0: LOT.front.x - LOT.front.w / 2, x1: LOT.front.x + LOT.front.w / 2, z0: -1.3, z1: 0});
  for (const w of walls(state)) {
    if (w.kind !== 'divider' || !w.gap) continue;
    const k = (w.gap.from + w.gap.to) / 2 / w.len, mx = w.x1 + (w.x2 - w.x1) * k, mz = w.z1 + (w.z2 - w.z1) * k, r = (w.gap.to - w.gap.from) / 2;
    out.push(w.nx ? {x0: mx - 0.9, x1: mx + 0.9, z0: mz - r, z1: mz + r} : {x0: mx - r, x1: mx + r, z0: mz - 0.9, z1: mz + 0.9});
  }
  return out;
}

// The solid wall a wall-mounted piece at (x, z, rot) is hanging on, or null.
export function wallBehind(state, x, z, rot, t) {
  const fx = Math.round(Math.sin(rot * TURN)), fz = Math.round(Math.cos(rot * TURN));
  for (const w of walls(state)) {
    for (const s of w.b ? [1, -1] : [1]) {                              // dividers can be used from both sides
      if (w.kind === 'front' || w.nx * s !== fx || w.nz * s !== fz) continue;
      const off = fx ? (x - w.x1) * fx : (z - w.z1) * fz;
      if (Math.abs(off - WALL / 2 - t.size[2] / 2) > 0.06) continue;
      const along = fx ? z - w.z1 : x - w.x1, half = t.size[0] / 2;
      if (along - half < 0.05 || along + half > w.len - 0.05) continue;
      if (w.gap && along + half > w.gap.from && along - half < w.gap.to) continue;
      return w;
    }
  }
  return null;
}
// Snap a wall piece to the nearest wall point near (x, z). Returns {x, z, rot} or null.
export function snapToWall(state, type, x, z, maxDist = 1.6) {
  const t = FURN[type];
  let best = null, bestD = maxDist;
  for (const w of walls(state)) {
    if (w.kind === 'front') continue;
    for (const s of w.b ? [1, -1] : [1]) {
      const nx = w.nx * s, nz = w.nz * s, side = nx ? (x - w.x1) * nx : (z - w.z1) * nz;
      if (side < -0.05 || side > bestD) continue;
      const along = nx ? z - w.z1 : x - w.x1;
      if (along < 0 || along > w.len) continue;
      const half = t.size[0] / 2 + 0.06, a = Math.min(w.len - half, Math.max(half, Math.round(along * 10) / 10)), off = WALL / 2 + t.size[2] / 2;
      best = {x: nx ? w.x1 + nx * off : w.x1 + a, z: nx ? w.z1 + a : w.z1 + nz * off, rot: nx === 1 ? 1 : nx === -1 ? 3 : nz === 1 ? 0 : 2};
      bestD = side;
    }
  }
  return best;
}

// Push a circle out of solids. Returns the corrected {x, z}.
export function pushOut(boxes, x, z, r) {
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const b of boxes) {
      const px = Math.max(b.x0, Math.min(x, b.x1)), pz = Math.max(b.z0, Math.min(z, b.z1));
      let dx = x - px, dz = z - pz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= r * r) continue;
      if (d2 > 1e-9) { const d = Math.sqrt(d2); x = px + dx / d * r; z = pz + dz / d * r; }
      else {
        const l = x - b.x0, rr = b.x1 - x, n = z - b.z0, f = b.z1 - z, m = Math.min(l, rr, n, f);
        if (m === l) x = b.x0 - r; else if (m === rr) x = b.x1 + r; else if (m === n) z = b.z0 - r; else z = b.z1 + r;
      }
      moved = true;
    }
    if (!moved) break;
  }
  return {x, z};
}

// How units of a product pack into a shelf slot. Unit i sits at pos(i) (slot-local, y = unit bottom); front row fills first.
export function slotGrid(slot, product) {
  const [pw, ph, pd] = product.size;
  const cols = Math.floor((slot.w + 0.012) / (pw + 0.012)), rows = Math.floor((slot.d + 0.008) / (pd + 0.008));
  const layers = product.stack ? Math.max(1, Math.floor(slot.h / ph)) : 1;
  const fits = ph <= slot.h && cols > 0 && rows > 0, perLayer = cols * rows;
  const cap = fits ? Math.min(perLayer * layers, 64) : 0;
  const gx = cols > 1 ? (slot.w - pw) / cols : 0;
  return {
    cols, rows, layers, cap,
    pos(i) {
      const layer = Math.floor(i / perLayer), j = i % perLayer, c = j % cols, r = Math.floor(j / cols);
      return {x: (c - (cols - 1) / 2) * (cols > 1 ? Math.max(pw + 0.012, gx) : 0), y: layer * ph, z: slot.d / 2 - pd / 2 - 0.01 - r * (pd + 0.008)};
    },
  };
}
