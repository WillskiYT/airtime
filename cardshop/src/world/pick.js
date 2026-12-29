// Exact, allocation-light picking against the layout data instead of triangles: what you can use is what you hit.
import * as THREE from 'three';
import * as L from '../core/layout.js';
import {FURN, CARTON, CARD_SIZE} from '../data/furniture.js';
import {compose} from './build.js';
import {TILL, KEYS, TRAYS, partFrame} from './furniture.js';

// Sloped counter parts, tested in their own flat space: [inverse frame, [[part, x, y, half width, half height], ...]]
const inv = (p) => compose(partFrame(p)).invert(), SLOPES = [[inv(TILL.reader), KEYS.map((k) => [k.part, k.x, k.y, TILL.reader.step / 2, TILL.reader.step / 2])], [inv(TILL.drawer), TRAYS.map((t) => [t.part, t.x, t.y, t.w / 2 + 0.003, t.h / 2 + 0.003])]];
const EPS = 1e-6, [CW, CH] = CARD_SIZE, PERSON_R = 0.24;
// Ray against a box. Returns the entry distance (0 when starting inside) or -1.
function box(o, d, x0, x1, y0, y1, z0, z1) {
  let a = 0, b = Infinity;
  for (const [p, v, lo, hi] of [[o.x, d.x, x0, x1], [o.y, d.y, y0, y1], [o.z, d.z, z0, z1]]) {
    if (Math.abs(v) < EPS) { if (p < lo || p > hi) return -1; continue; }
    const t0 = (lo - p) / v, t1 = (hi - p) / v;
    a = Math.max(a, Math.min(t0, t1)); b = Math.min(b, Math.max(t0, t1));
    if (a > b) return -1;
  }
  return a;
}

export function createPicker({state, sim, contents, crowd, station, hand, till: live = () => ({dish: [], lift: 0, open: 0})}) {
  const o = new THREE.Vector3(), d = new THREE.Vector3(), lo = new THREE.Vector3(), ld = new THREE.Vector3(), so = new THREE.Vector3(), sd = new THREE.Vector3(), back_ = new THREE.Matrix4();
  let walls = null, best = null, back = null;
  const take = (t, kind, uid, slot) => { if (t >= 0 && (!best || t < best.distance)) best = {kind, uid, slot, point: null, distance: t}; };

  function furniture(rec, max) {
    const {f, t} = rec, a = f.rot * L.TURN, c = Math.round(Math.cos(a)), s = Math.round(Math.sin(a)), dx = o.x - f.x, dz = o.z - f.z, base = t.y || 0;
    lo.set(dx * c - dz * s, o.y - base, dx * s + dz * c); ld.set(d.x * c - d.z * s, d.y, d.x * s + d.z * c);
    const [w, h, dep] = t.size, flat = t.flat, m = 0.015;
    if (flat && hand()?.type === 'vac') return;                           // rugs can be vacuumed like any floor
    const till = f.type === 'counter' ? contents.tills.get(f.uid) : null;
    const enter = box(lo, ld, -w / 2 - m, w / 2 + m, 0, h + (f.type === 'counter' ? 0.5 : m), -dep / 2 - (f.type === 'counter' ? 0.32 : m), dep / 2 + (f.type === 'counter' ? 0.25 : m));
    if (enter < 0 || enter > max) return;
    let hit = -1, kind = null, slot = null;
    const offer = (q, k, i) => { if (q >= 0 && (hit < 0 || q < hit)) { hit = q; kind = k; slot = i; } };
    t.slots.forEach((q, i) => {
      const face = q.face || 1;
      if (ld.z * face > -EPS) return;
      const at = (q.z + face * q.d / 2 - lo.z) / ld.z, x = lo.x + ld.x * at, y = lo.y + ld.y * at;
      if (at >= 0 && Math.abs(x - q.x) < q.w / 2 + 0.024 && y > q.y - 0.06 && y < q.y + q.h + 0.01) offer(at, 'slot', i);
    });
    t.cardSlots.forEach((q, i) => {                                        // plane through the card, generous margins
      const st = Math.sin(q.tilt), ct = Math.cos(q.tilt), ny = st, nz = ct, dn = ld.y * ny + ld.z * nz;
      if (dn > -EPS) return;
      const at = ((q.y - lo.y) * ny + (q.z - lo.z) * nz) / dn, x = lo.x + ld.x * at - q.x, y = lo.y + ld.y * at - q.y, z = lo.z + ld.z * at - q.z, v = y * ct - z * st;
      if (at >= 0 && Math.abs(x) < CW / 2 + 0.045 && v > -0.03 && v < CH + 0.025) offer(at, 'cardSlot', i);
    });
    t.rackSlots.forEach((q, i) => offer(box(lo, ld, q.x - 0.3, q.x + 0.3, q.y - 0.05, q.y + CARTON[1] + 0.04, -0.29, 0.31), 'rackSlot', i));
    if (f.type === 'counter' && sim?.runtime?.counters?.[f.uid]?.operator === (sim.me?.() || 'player')) {
      let near = Infinity, part = null; const got = (q, name) => { if (q >= 0 && q < near) { near = q; part = name; } }, D = TILL.dish, B = TILL.hand, now = live(), pay = sim.runtime.counters[f.uid].phase === 'pay';
      for (const [i, [m, list]] of SLOPES.entries()) { if ((i ? now.open : now.lift) < 0.9) continue; so.copy(lo).applyMatrix4(m); sd.copy(ld).transformDirection(m); if (sd.z > -EPS) continue; const q = (0.006 - so.z) / sd.z, x = so.x + sd.x * q, y = so.y + sd.y * q; for (const [name, a, b, w2, h2] of list) if (Math.abs(x - a) <= w2 && Math.abs(y - b) <= h2) got(q, name); }
      if (pay && now.open > 0.9) { const onDish = box(lo, ld, D.x - D.w / 2, D.x + D.w / 2, 0.99, 1.03, D.z - D.d / 2, D.z + D.d / 2); let chip = null; for (const c of now.dish) { const q = (c.y + 0.004 - lo.y) / ld.y; if (q > 0 && Math.abs(lo.x + ld.x * q - c.x) < c.r && Math.abs(lo.z + ld.z * q - c.z) < c.r && (!chip || c.y > chip.y)) chip = c; } got(onDish, chip ? `tray:${chip.v}` : 'tray'); }
      if (pay) got(box(lo, ld, B.x - B.r, B.x + B.r, B.y - 0.14, B.y + 0.12, B.z - 0.1, B.z + 0.12), 'hand');
      if (part) { take(near, 'counterPart', f.uid, null); if (best?.kind === 'counterPart' && best.uid === f.uid && best.distance === near) best.part = part; }
    }
    if (till) till.rows.forEach((r, i) => { if (r.it.scanned || !r.hs) return; back_.copy(r.m).invert(); so.copy(lo).applyMatrix4(back_); sd.copy(ld).transformDirection(back_); const [x, y, z] = r.size.map((v) => v / 2 + 0.012); offer(box(so, sd, -x, x, -y, y, -z, z), 'checkoutItem', i); });
    if (hit >= 0) return take(hit, kind, f.uid, slot);
    take(f.type === 'counter' ? box(lo, ld, -w / 2, w / 2, 0, h, -dep / 2, dep / 2) : enter, 'furniture', f.uid, null);
  }

  // Someone who only wanders past should not get between you and a shelf.
  const busy = (p) => { try { return p.dusty > 0.3 || !!sim?.runtime?.offers?.[p.id] || !!sim?.canDuel?.(p.id)?.ok; } catch { return false; } };
  function person(p, kind, max) {
    const v = crowd.view(p.id), x = v ? v.x : p.x, z = v ? v.z : p.z, y = v ? v.y : 0, h = v ? crowd.height(v) : 1.3;
    const ex = o.x - x, ez = o.z - z, A = d.x * d.x + d.z * d.z, B = ex * d.x + ez * d.z, C = ex * ex + ez * ez - PERSON_R * PERSON_R, disc = B * B - A * C;
    if (A < EPS || disc < 0 || C < 0) return;
    let t = (-B - Math.sqrt(disc)) / A;
    if (t < 0) return;
    let py = o.y + d.y * t;
    if (py > y + h && d.y < 0) { t = (y + h - o.y) / d.y; if (Math.hypot(o.x + d.x * t - x, o.z + d.z * t - z) > PERSON_R) return; py = y + h; }
    if (py < y || py > y + h || t > max) return;
    if (kind === 'crew' || busy(p)) take(t, kind, p.id, null);
    else if (!back || t < back.distance) back = {kind, uid: p.id, slot: null, point: null, distance: t};
  }

  return {
    dirty() { walls = null; },
    pick(ray, max = 3.4) {
      o.copy(ray.ray.origin); d.copy(ray.ray.direction); best = back = null;
      for (const rec of contents.recs.values()) {
        if (contents.hidden === rec.f.uid) continue;
        const r = Math.hypot(rec.t.size[0], rec.t.size[2]) / 2 + 0.1;
        if (Math.hypot(rec.f.x - o.x, rec.f.z - o.z) < max + r) furniture(rec, max);
      }
      for (const c of state.cartons) {
        if (c.where !== 'floor' || Math.hypot(c.x - o.x, c.z - o.z) > max + 0.4) continue;
        const m = contents.boxAt(c.uid);
        if (!m) continue;
        back_.copy(m).invert(); lo.copy(o).applyMatrix4(back_); ld.copy(d).transformDirection(back_);
        take(box(lo, ld, -CARTON[0] / 2 - 0.01, CARTON[0] / 2 + 0.01, 0, CARTON[1], -CARTON[2] / 2 - 0.01, CARTON[2] / 2 + 0.01), 'carton', c.uid, null);
      }
      const s = station.signAt;
      take(box(o, d, s.x - s.w / 2 - 0.04, s.x + s.w / 2 + 0.04, s.y - s.h / 2 - 0.05, s.y + s.h / 2 + 0.05, -s.z - 0.05, s.z + 0.05), 'openSign', null, null);
      if (!L.hasLot(state) && !L.lotTaken(state)) take(box(o, d, L.LOT.x0 + 0.7, L.LOT.x1 - 0.7, 0, 2.45, -0.1, 0.1), 'lease', null, null);
      for (const q of L.FIXTURES) { const s = Math.cos(q.heading) > 0 ? 1 : -1; if (d.z * s < 0) { best = best || null; const t = box(o, d, q.x - q.w / 2, q.x + q.w / 2, q.y - q.h / 2, q.y + q.h / 2, Math.min(q.z, q.z - s * 0.12), Math.max(q.z, q.z - s * 0.12)); if (t >= 0 && (!best || t < best.distance)) best = {kind: 'fixture', id: q.id, uid: null, slot: null, point: null, distance: t}; } }
      for (const b of (walls ||= L.wallBoxes(state))) take(box(o, d, b.x0, b.x1, 0, L.WALL_H, b.z0, b.z1), 'wall', null, null);
      if (d.y < -EPS) {
        const t = -o.y / d.y, x = o.x + d.x * t, z = o.z + d.z * t;
        if ((!best || t < best.distance) && t <= max && (z >= 0 || L.zoneAt(state, x, z))) {
          const heap = (state.dust || []).find((q) => Math.hypot(q.x - x, q.z - z) < 0.34);
          take(t, heap ? 'dust' : 'floor', heap ? heap.id : null, null);
        }
      }
      for (const p of sim?.runtime?.customers || []) person(p, 'customer', max);
      for (const p of sim?.runtime?.crew || []) person(p, 'crew', max);
      if (best && best.distance > max) best = null;
      if (back && (!best || back.distance < best.distance && ['wall', 'floor'].includes(best.kind))) best = back;
      if (best) best.point = new THREE.Vector3().copy(d).multiplyScalar(best.distance).add(o);
      return best;
    },
  };
}
