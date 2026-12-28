// Body plans shared by many species. Animals face +x; +z is the near side.
import {vec, lerp, curve} from './form.js';
import {material} from './sculpt.js';

export const TOOTH = material('bone', {a: '#d9cba4', b: '#8a6f45', spec: 0.5, gloss: 30});
export const MAW = material('wet', {a: '#3a0d10', b: '#120405', spec: 0.6, gloss: 40});
export const CLAW = material('horn', {a: '#3a332c', b: '#0e0c0b', spec: 0.7, gloss: 34});
export const DARK = material('wet', {a: '#050405', b: '#020202', spec: 0.5, gloss: 40});

// Four legs, one spine. The spine, neck and skull base are one tube, so nothing looks bolted on.
export function beast(f, o) {
  const {len = 1.3, h = 1, hip = h * 0.96, r = [0.3, 0.3, 0.34, 0.26, 0.19], arch = 0, wide = 0.86, skin, limb = skin, fur = null, neck = [[0.24, 0.2], [0.44, 0.34]], stance = [0.12, -0.1, 0.1, -0.16], leg = 0.12, shin = 0.055, foot = 'paw', spread = 0.17, claw = CLAW, limbFur = fur && {...fur, len: (fur.len || 0.16) * 0.55, to: 0.72}} = o;
  const x0 = -len / 2, x1 = len / 2, back = [[x0 - 0.14, hip * 0.86, 0, r[0] * 0.72], [x0 + 0.06, hip * 0.88, 0, r[0]], [0, (hip + h) * 0.44 + arch, 0, r[1]], [x1 - 0.08, h * 0.86, 0, r[2]], [x1 + neck[0][0], h * 0.86 + neck[0][1], 0, r[3]], [x1 + neck[1][0], h * 0.86 + neck[1][1], 0, r[4]]];
  f.tube(back, {mat: skin, fur, k: 0.09, sides: 20, n: 34, sx: wide});
  const toes = (x, z, s) => {
    if (foot === 'hoof') { f.tube([[x - 0.01, 0.1, z, shin * 1.05], [x + 0.03, 0.045, z, shin * 1.25], [x + 0.045, 0, z, shin * 1.5]], {mat: claw, k: 0.01, sides: 10, ends: [0, 1]}); return; }
    const w = shin * (foot === 'claw' ? 1.15 : 1.35); f.blob([x + 0.05, 0.05, z], [w * 1.5, w * 0.8, w * 1.15], {mat: limb, k: 0.04, nu: 8, nv: 10});
    for (const q of [-1, 0, 1]) { const zz = z + q * w * 0.72; f.blob([x + 0.05 + w * 1.25, 0.035, zz], [w * 0.62, w * 0.5, w * 0.42], {mat: limb, k: 0.02, nu: 6, nv: 8}); const L = foot === 'claw' ? w * 2.1 : w * 0.8; f.cone([x + 0.05 + w * 1.6, 0.04, zz], [x + 0.05 + w * 1.6 + L, 0.0, zz + q * w * 0.12], w * (foot === 'claw' ? 0.3 : 0.24), {mat: claw, bend: [0, L * 0.3, 0]}); }
  };
  [1, -1].forEach((s, n) => {
    const z = s * spread, a = stance[n], b = stance[n + 2], fx = x1 - 0.03, hx = x0 + 0.06;
    f.tube([[fx - 0.03, h * 0.86, z * 0.75, leg * 1.75], [fx - 0.02 + a * 0.05, h * 0.6, z * 1.06, leg * 1.35], [fx - 0.07 + a * 0.3, h * 0.44, z * 1.08, leg * 0.82], [fx + 0.02 + a * 0.7, h * 0.22, z, shin * 1.1], [fx + a, 0.085, z, shin]], {mat: limb, fur: limbFur, k: 0.08, n: 18, sides: 12, ends: [0, 1]});
    toes(fx + a, z, s);
    f.tube([[hx, hip * 0.86, z * 0.7, leg * 1.8], [hx + 0.07 + b * 0.1, hip * 0.62, z * 1.08, leg * 1.55], [hx + 0.1 + b * 0.4, hip * 0.46, z * 1.12, leg * 0.95], [hx - 0.12 + b * 0.8, hip * 0.27, z, shin * 1.2], [hx - 0.05 + b, 0.085, z, shin]], {mat: limb, fur: limbFur, k: 0.08, n: 18, sides: 12, ends: [0, 1]});
    toes(hx - 0.05 + b, z, s);
  });
  return {back, head: [x1 + neck[1][0], h * 0.86 + neck[1][1], 0], rump: [x0 - 0.16, hip * 0.95, 0]};
}

// A skull in its own space: hinge at 0, muzzle along +x. Everything scales with `s`.
// line: [[x, y, r], ...] from the back of the skull to the nose. eye: [x, angle down from the top, radius].
export function skull(f, at, o, extra) {
  const {s = 1, yaw = 0.5, pitch = -0.15, roll = 0, line, sx = 0.8, sy = 1, skin, fur = null, jaw = null, open = 0.12, jawMat = skin, eye = null, eyeMat, brow = 0.05, browMat = skin, teeth = 0, tooth = 0.05, nose = null, look = [0.55, 0.05, 0.9], fangs = null, inner = MAW} = o;
  f.part({at, yaw, pitch, roll, s}, () => {
    f.tube(line.map(([x, y, r]) => [x, y, 0, r]), {mat: skin, fur, k: 0.07, sides: 20, n: 22, sx, sy});
    if (jaw) f.part({at: [jaw[0][0], jaw[0][1], 0], pitch: -open}, () => {
      const j = jaw.map(([x, y, r]) => [x - jaw[0][0], y - jaw[0][1], 0, r]); f.tube(j, {mat: jawMat, fur: fur && {...fur, len: (fur.len || 0.1) * 0.7}, k: 0.03, sides: 14, n: 14, sx: sx * 1.02, sy: 0.72});
      const end = j[j.length - 1][0]; if (open > 0.2) f.blob([end * 0.45, j[1][2] + j[1][1] + 0.0, 0], [end * 0.5, 0.03, j[1][3] * sx * 0.75], {mat: inner, k: 0.01});
      for (let i = 0; i < teeth; i++) { const q = 0.35 + (i / Math.max(1, teeth - 1)) * 0.62, c = curve(j, q); f.both((e) => f.cone([c[0], c[1] + c[3] * 0.45, e * c[3] * sx * 0.8], [c[0] + tooth * 0.12, c[1] + c[3] * 0.45 + tooth * (i % 2 ? 0.75 : 1.1), e * c[3] * sx * 0.72], tooth * 0.24, {mat: TOOTH, sides: 6, n: 4})); }
    });
    if (open > 0.2) f.blob([jaw[0][0] + 0.05, jaw[0][1] + 0.01, 0], [0.12, 0.08, line[1][2] * sx * 0.7], {mat: inner, k: 0.01});
    for (let i = 0; i < teeth; i++) { const q = 0.52 + (i / Math.max(1, teeth - 1)) * 0.46, c = curve(line, q), big = fangs && i === teeth - 1 ? fangs : 1; f.both((e) => f.cone([c[0], c[1] - c[2] * sy * 0.6, e * c[2] * sx * 0.78], [c[0] - tooth * 0.1, c[1] - c[2] * sy * 0.6 - tooth * big * (i % 2 ? 1.1 : 0.8), e * c[2] * sx * 0.72], tooth * 0.26 * Math.sqrt(big), {mat: TOOTH, sides: 6, n: 4})); }
    if (eye) {                                                               // set on the surface of the skull, so it is never buried
      const [ex, phi, rr] = eye; let q = 0; for (let i = 0; i <= 40; i++) { const c = curve(line, i / 40); if (c[0] <= ex) q = i / 40; }
      const c = curve(line, q), y = c[1] + Math.cos(phi) * c[2] * sy, z = Math.sin(phi) * c[2] * sx, up = Math.cos(phi) / sy, si = Math.sin(phi) / sx, on = (dx, du, out) => [ex + dx * rr, y + (si * du + up * out) * rr * 0.9, z + (-up * du + si * out) * rr * 0.9];
      f.both((e) => {
        const m = ([a1, b1, c1]) => [a1, b1, e * c1]; f.eye(m(on(0, 0, -0.25)), rr, [look[0], look[1], e * look[2]], eyeMat);
        if (brow) { f.tube([[...m(on(-2.1, 0.3, -0.5)), rr * 0.4], [...m(on(-0.9, 1.05, 0.25)), rr * 0.62 * brow * 20], [...m(on(0.7, 0.95, 0.45)), rr * 0.6 * brow * 20], [...m(on(2.3, -0.1, -0.3)), rr * 0.35]], {mat: browMat, k: rr * 0.5, sides: 10, n: 12}); f.tube([[...m(on(-1.7, -0.3, -0.4)), rr * 0.3], [...m(on(-0.6, -1.05, 0)), rr * 0.42], [...m(on(0.7, -1.05, 0)), rr * 0.42], [...m(on(1.9, -0.5, -0.3)), rr * 0.3]], {mat: browMat, k: rr * 0.5, sides: 9, n: 10}); }
      });
    }
    if (nose) f.both((e) => f.blob([nose[0], nose[1], e * nose[2]], [nose[3], nose[3] * 0.6, nose[3] * 0.7], {mat: DARK, k: 0.012, nu: 6, nv: 8}));
    extra?.(f);
  });
}
export const ear = (f, at, dir, len, wide, mat, face = [0.5, 0, 1]) => f.blade(at, dir, face, len, wide, {mat, tip: 0.3, bend: 0.1, cup: 0.5, nu: 8});

// A body hung from a list of points: pts(t) -> [x, y, z, r].
export const path = (n, fn) => Array.from({length: n + 1}, (_, i) => fn(i / n));
export const ring = (n, fn) => { for (let i = 0; i < n; i++) fn((i / n) * Math.PI * 2, i); };
// A solid turned on the y axis. profile: [[radius, height], ...]. wob(angle, s) bends the outline.
export function lathe(f, at, profile, {mat, k = 0.03, n = 26, sides = 30, wob = null, fur = null, two = false, lean = [0, 0]} = {}) {
  let u0 = 0, last = null; const L = Array.from({length: n + 1}, (_, i) => { const c = curve(profile, i / n); if (last) u0 += Math.hypot(c[0] - last[0], c[1] - last[1]); last = c; return [...c, u0]; });
  return f.grid(n, sides, (i, j, o) => { const c = L[Math.round(i * n)], a = (j - 0.5) * Math.PI * 2, r = c[0] * (wob ? wob(a, i) : 1), h = c[1] - profile[0][1]; o[0] = at[0] + Math.cos(a + 1.57) * r + lean[0] * h * h; o[1] = at[1] + c[1]; o[2] = at[2] + Math.sin(a + 1.57) * r + lean[1] * h * h; o[3] = c[2]; o[4] = a * Math.max(0.1, r); }, {mat, k, wrap: true, fur, two});
}
// Jointed leg of an arthropod: hard segments, swollen at each joint. pts: [x, y, z, r].
export function jointed(f, pts, mat, {claw = true, spines = 0, k = 0.012, sides = 10, sx = 0.8} = {}) {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1], m = vec.mix(a, b, 0.32), last = i === pts.length - 2, r = a[3];
    f.tube([[a[0], a[1], a[2], r * 0.72], [...m, r], [...vec.mix(a, b, 0.72), r * 0.78], [b[0], b[1], b[2], last && claw ? 0.004 : r * 0.62]], {mat, k, sides, n: 10, sx, ends: [1, last && claw ? 0 : 1]});
    if (spines && i > 0) for (let q = 1; q <= spines; q++) { const c = vec.mix(a, b, q / (spines + 1)), d = vec.norm(vec.sub(b, a)); f.cone(c, vec.add(c, [-d[1] * r * 2 + d[0] * r, d[0] * r * 2 + d[1] * r, r * 0.6]), r * 0.24, {mat, sides: 5, n: 3}); }
  }
}
// Overlapping plates over a long back. at(t) -> [x, y, half-width, height]; each plate rides over the next.
export function armour(f, n, at, {mat, lap = 1.5, lip = 0.03, k = 0, keel = 0, skirt = 0.15, spine = 0, z = 0} = {}) {
  for (let i = n - 1; i >= 0; i--) {
    const a = at(i / n), b = at(Math.min(1, (i + lap) / n));
    f.grid(7, 24, (s, t, o) => {
      const g = (t - 0.5) * 2, w = lerp(a[2], b[2], s) * (1 + s * 0.05), h = lerp(a[3], b[3], s), ang = g * Math.PI * (0.5 + skirt), c = Math.cos(ang), e = Math.sin(s * Math.PI * 0.5) * lip, bump = keel ? Math.exp(-g * g * 60) * keel * s : 0;
      o[0] = lerp(a[0], b[0], s) - Math.abs(g) ** 2.4 * 0.08; o[1] = lerp(a[1], b[1], s) + c * h + (c > 0 ? e : 0) + bump; o[2] = z + Math.sin(ang) * (w + e); o[3] = s * 0.4 + i * 0.37; o[4] = g * w * 1.4;
    }, {mat, k, two: true});
    if (spine) f.both((e) => { const g = e * 0.96, w = b[2]; f.cone([b[0], b[1] + b[3] * 0.08, z + g * w], [b[0] - spine * 0.8, b[1] - spine * 0.35, z + g * (w + spine * 0.7)], spine * 0.16, {mat, sides: 6}); });
  }
}
// Coiled shell in the x-y plane, mouth end at s = 1. Returns the mouth position.
export function coil(f, at, {turns = 2.6, r = 0.6, grow = 0.36, tube = 0.62, mat, rise = 0, start = 0, ribs = 0, rib = 0.06, sides = 20, flat = 1, k = 0.02, spikes = 0, spikeMat = mat}) {
  const T = turns * Math.PI * 2, pos = (s) => { const a = start - (1 - s) * T, R = r * Math.exp(-grow * (1 - s) * turns * 2.1); return [R * Math.cos(a), R * Math.sin(a), rise * (1 - R / r), R * tube, a]; }, n = Math.ceil(turns * 34);
  f.grid(n, sides, (i, j, o) => { const c = pos(i), b = (j - 0.5) * Math.PI * 2, w = c[3] * (1 + (ribs ? rib * (0.5 + 0.5 * Math.cos(c[4] * ribs)) : 0)), q = Math.cos(b) * w, z = Math.sin(b) * w * flat; o[0] = at[0] + Math.cos(c[4]) * (Math.hypot(c[0], c[1]) + q); o[1] = at[1] + Math.sin(c[4]) * (Math.hypot(c[0], c[1]) + q); o[2] = at[2] + c[2] + z; o[3] = i * T * r * 0.5; o[4] = b * c[3]; }, {mat, k, wrap: true});
  for (let i = 0; i < spikes; i++) { const s = 0.35 + 0.63 * (i / spikes), c = pos(s), R = Math.hypot(c[0], c[1]) + c[3] * 0.92, d = [Math.cos(c[4]), Math.sin(c[4]), 0], b = [at[0] + d[0] * R, at[1] + d[1] * R, at[2] + c[2]]; f.cone(b, vec.add(b, vec.mul(d, c[3] * 1.0)), c[3] * 0.26, {mat: spikeMat, k: 0.02}); }
  const m = pos(1); return {pos, p: [at[0] + m[0], at[1] + m[1], at[2] + m[2]], r: m[3], a: m[4]};
}
// Fan-shaped fin with bony rays, spread from a to b along the body.
export function fin(f, a, b, tipA, tipB, {mat, ray = null, rays = 8, ruffle = 0.02, bow = 0}) {
  f.sheet([a, vec.mix(a, b, 0.5), b], [tipA, vec.add(vec.mix(tipA, tipB, 0.5), vec.mul(vec.norm(vec.sub(vec.mix(tipA, tipB, 0.5), vec.mix(a, b, 0.5))), bow)), tipB], {mat, ruffle, waves: rays, nu: 22, nv: 8});
  if (ray) for (let i = 0; i <= rays; i++) { const t = i / rays, s = vec.mix(a, b, t), m = curve([tipA, vec.add(vec.mix(tipA, tipB, 0.5), vec.mul(vec.norm(vec.sub(vec.mix(tipA, tipB, 0.5), vec.mix(a, b, 0.5))), bow)), tipB], t); f.spike([[...s, 0.016], [...vec.mix(s, m, 0.6), 0.009], [...vec.add(s, vec.mul(vec.sub(m, s), 1.06)), 0]], {mat: ray, sides: 6, n: 7}); }
}
export {vec, lerp, curve, material};
