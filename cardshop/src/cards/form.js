// Builds a creature as real surfaces: tubes, blobs, shells, blades and hairs in a right-handed space, +y up, +z toward the viewer.
// Every surface is a grid, so one routine works out positions, texture coordinates and normals for all of them.
import {createRng, hash} from '../core/rng.js';

const TAU = Math.PI * 2;
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const vec = {norm, cross, sub, add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k], mix: (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]};

// Catmull-Rom through control points of any width.
export function curve(pts, t) {
  const n = pts.length - 1, f = clamp(t) * n, i = Math.min(n - 1, f | 0), u = f - i, a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(n, i + 2)], out = [];
  for (let k = 0; k < b.length; k++) { const p = a[k], q = b[k], r = c[k], s = d[k]; out.push(q + 0.5 * u * (r - p + u * (2 * p - 5 * q + 4 * r - s + u * (3 * (q - r) + s - p)))); }
  return out;
}

const VMAX = 90000, IMAX = 500000;
const P = new Float32Array(VMAX * 3), N = new Float32Array(VMAX * 3), UV = new Float32Array(VMAX * 2), I = new Uint32Array(IMAX);

export class Form {
  constructor(seed) { this.rng = createRng(hash(String(seed))); for (let i = 0; i < 3; i++) this.rng(); this.v = 0; this.i = 0; this.meshes = []; this.hairs = []; this.P = P; this.N = N; this.UV = UV; this.I = I; this.lamps = []; }
  r(a = 1, b = null) { return b === null ? this.rng() * a : a + this.rng() * (b - a); }

  // fn(s, t, out): s runs 0..1 along, t runs 0..1 across; out = [x, y, z, u, v]. mat is a material; k is how softly it melts into what it touches.
  grid(nu, nv, fn, {mat, k = 0.05, wrap = false, two = false, out: outward = null, fur = null} = {}) {
    const v0 = this.v, w = nv + 1, count = (nu + 1) * w, o = [0, 0, 0, 0, 0];
    if (v0 + count > VMAX || this.i + nu * nv * 6 > IMAX) return null;
    for (let i = 0, p = v0; i <= nu; i++) for (let j = 0; j <= nv; j++, p++) { fn(i / nu, j / nv, o); P[p * 3] = o[0]; P[p * 3 + 1] = o[1]; P[p * 3 + 2] = o[2]; UV[p * 2] = o[3]; UV[p * 2 + 1] = o[4]; }
    let sign = 0;
    for (let i = 0; i <= nu; i++) {
      const up = Math.max(0, i - 1) * w, dn = Math.min(nu, i + 1) * w; let cx = 0, cy = 0, cz = 0;
      if (!two) { for (let j = 0; j < nv; j++) { const q = (v0 + i * w + j) * 3; cx += P[q]; cy += P[q + 1]; cz += P[q + 2]; } cx /= nv; cy /= nv; cz /= nv; }
      for (let j = 0; j <= nv; j++) {
        const at = (v0 + i * w + j) * 3, a = (v0 + dn + j) * 3, b = (v0 + up + j) * 3, l = (v0 + i * w + (wrap ? (j + nv - 1) % nv : Math.max(0, j - 1))) * 3, r = (v0 + i * w + (wrap ? (j + 1) % nv : Math.min(nv, j + 1))) * 3;
        const ax = P[a] - P[b], ay = P[a + 1] - P[b + 1], az = P[a + 2] - P[b + 2], bx = P[r] - P[l], by = P[r + 1] - P[l + 1], bz = P[r + 2] - P[l + 2];
        let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const m = Math.hypot(nx, ny, nz);
        if (m < 1e-9) { const e = i < nu / 2 ? -1 : 1, q = Math.hypot(ax, ay, az) || 1; nx = ax / q * e; ny = ay / q * e; nz = az / q * e; N[at] = nx; N[at + 1] = ny; N[at + 2] = nz; continue; }
        N[at] = nx / m; N[at + 1] = ny / m; N[at + 2] = nz / m;
        if (!two) sign += (P[at] - cx) * nx / m + (P[at + 1] - cy) * ny / m + (P[at + 2] - cz) * nz / m;
      }
    }
    // Normals of closed surfaces must point away from the middle; poles already do.
    if (!two && sign < 0) for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const at = (v0 + i * w + j) * 3; if (i === 0 || i === nu) { const q = (v0 + i * w) * 3, s = (v0 + i * w + (nv >> 1)) * 3; if (Math.abs(P[q] - P[s]) + Math.abs(P[q + 1] - P[s + 1]) + Math.abs(P[q + 2] - P[s + 2]) < 1e-7) continue; } N[at] *= -1; N[at + 1] *= -1; N[at + 2] *= -1; }
    if (outward) for (let q = v0; q < v0 + count; q++) if (N[q * 3] * outward[0] + N[q * 3 + 1] * outward[1] + N[q * 3 + 2] * outward[2] < 0) { N[q * 3] *= -1; N[q * 3 + 1] *= -1; N[q * 3 + 2] *= -1; }
    const i0 = this.i; let c = i0;
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = v0 + i * w + j, b = a + w; I[c++] = a; I[c++] = b; I[c++] = a + 1; I[c++] = a + 1; I[c++] = b; I[c++] = b + 1; }
    this.i = c; this.v = v0 + count;
    const mesh = {mat, k, two, i0, i1: c, v0, v1: this.v, fur, nu, nv}; this.meshes.push(mesh);
    return mesh;
  }

  // Tapered tube. pts: [x, y, z, radius]. sx/sy squash the section sideways/upwards (number or fn(s)); prof(angle, s) shapes it; angle 0 is up.
  tube(pts, {mat, k, fur, n = 0, sides = 14, sx = 1, sy = 1, prof = null, up = [0, 1, 0], ends = [1, 1], twist = 0} = {}) {
    let len = 0; for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
    n ||= Math.min(60, Math.max(8, Math.ceil(len * 22)));
    const rings = [], side0 = norm(cross(up, sub(curve(pts, 0.02), pts[0]))); let side = Number.isFinite(side0[0]) && Math.hypot(...side0) > 0.5 ? side0 : [0, 0, 1], u = 0, last = null;
    for (let i = 0; i <= n; i++) {
      const s = i / n, c = curve(pts, s), a = curve(pts, Math.max(0, s - 0.01)), b = curve(pts, Math.min(1, s + 0.01)), t = norm(sub(b, a));
      const d = side[0] * t[0] + side[1] * t[1] + side[2] * t[2]; side = norm([side[0] - t[0] * d, side[1] - t[1] * d, side[2] - t[2] * d]);
      const top = cross(t, side); if (last) u += Math.hypot(c[0] - last[0], c[1] - last[1], c[2] - last[2]); last = c;
      rings.push({c, side, top, t, u, r: Math.max(1e-4, c[3]), s});
    }
    // Rounded ends: a few extra rings that close the tube like a cap.
    const cap = (r, dir) => [0.5, 0.86, 1].map((q) => ({...r, c: [r.c[0] + r.t[0] * r.r * q * dir, r.c[1] + r.t[1] * r.r * q * dir, r.c[2] + r.t[2] * r.r * q * dir], u: r.u + r.r * q * dir, r: r.r * Math.sqrt(Math.max(0, 1 - q * q))}));
    const all = [...(ends[0] ? cap(rings[0], -1).reverse() : []), ...rings, ...(ends[1] ? cap(rings[n], 1) : [])], m = all.length - 1, X = typeof sx === 'function' ? sx : () => sx, Y = typeof sy === 'function' ? sy : () => sy;
    this.last = rings;
    return this.grid(m, sides, (i, j, o) => {
      const g = all[Math.round(i * m)], a = (j - 0.5) * TAU, q = g.r * (prof ? prof(a, g.s) : 1), h = a + twist * g.s, x = Math.sin(h) * q * X(g.s), y = Math.cos(h) * q * Y(g.s);
      o[0] = g.c[0] + g.side[0] * x + g.top[0] * y; o[1] = g.c[1] + g.side[1] * x + g.top[1] * y; o[2] = g.c[2] + g.side[2] * x + g.top[2] * y; o[3] = g.u; o[4] = a * g.r;
    }, {mat, k, wrap: true, fur});
  }
  // Ellipsoid, poles on its x axis, turned by yaw (+x swings toward the viewer), pitch (+x swings up) and roll (about x).
  blob(c, [rx, ry, rz], {mat, k, fur, yaw = 0, pitch = 0, roll = 0, nu = 14, nv = 18, prof = null} = {}) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
    return this.grid(nu, nv, (i, j, o) => {
      const a = i * Math.PI, b = (j - 0.5) * TAU, q = prof ? prof(i, b) : 1; let x = -Math.cos(a) * rx, y = Math.sin(a) * Math.cos(b) * ry * q, z = Math.sin(a) * Math.sin(b) * rz * q, t;
      t = y * cr - z * sr; z = y * sr + z * cr; y = t; t = x * cp - y * sp; y = x * sp + y * cp; x = t; t = x * cy - z * sy; z = x * sy + z * cy; x = t;
      o[0] = c[0] + x; o[1] = c[1] + y; o[2] = c[2] + z; o[3] = a * rx; o[4] = b * (ry + rz) / 2;
    }, {mat, k, wrap: true, fur});
  }
  // An eye looking along dir. Its texture runs outwards from the pupil, so the material can place iris and slit.
  eye(c, r, dir, mat) {
    const d = norm(dir), s = norm(cross([0, 1, 0], d)), t = cross(d, s);
    return this.grid(10, 14, (i, j, o) => { const a = i * Math.PI * 0.62, b = (j - 0.5) * TAU, q = Math.sin(a) * r, x = Math.sin(b) * q, y = Math.cos(b) * q, z = Math.cos(a) * r; for (let n = 0; n < 3; n++) o[n] = c[n] + d[n] * z + s[n] * x + t[n] * y; o[3] = Math.sin(b) * a; o[4] = Math.cos(b) * a; }, {mat, k: 0, wrap: true, out: d});
  }
  // A horn, tusk, claw or spine: a tube that ends in a point.
  spike(pts, o = {}) { const l = pts.length - 1; return this.tube(pts.map((p, i) => [p[0], p[1], p[2], i === l ? 0.002 : p[3]]), {k: 0.01, sides: 8, ends: [1, 0], ...o}); }
  cone(a, b, r, o = {}) { const m = vec.mix(a, b, 0.55), bend = o.bend || [0, 0, 0]; return this.spike([[...a, r], [m[0] + bend[0], m[1] + bend[1], m[2] + bend[2], r * 0.6], [...b, 0]], {n: 6, sides: 7, ...o}); }
  // A sheet between two edge curves: fins, wing skin, petals, ears. bulge lifts the middle along `lift`.
  sheet(a, b, {mat, k = 0.01, nu = 14, nv = 8, bulge = 0, lift = [0, 0, 1], ruffle = 0, waves = 5} = {}) {
    return this.grid(nu, nv, (i, j, o) => {
      const p = curve(a, i), q = curve(b, i), e = Math.sin(j * Math.PI) * bulge + Math.sin(i * waves * TAU) * ruffle * j * j;
      for (let n = 0; n < 3; n++) o[n] = lerp(p[n], q[n], j) + lift[n] * e;
      o[3] = i; o[4] = j;
    }, {mat, k, two: true});
  }
  // A feather, leaf or blade: quill from `at` along `dir`, face turned toward `face`.
  blade(at, dir, face, len, wide, {mat, bend = 0.2, tip = 0.5, k = 0, nu = 7, cup = 0.12, notch = 0} = {}) {
    const d = norm(dir), s = norm(cross(d, face)), f = cross(s, d);
    return this.grid(nu, 4, (i, j, o) => {
      const w = wide * Math.pow(Math.sin(Math.PI * Math.min(0.999, Math.pow(i * 0.94 + 0.04, 1 - tip * 0.6))), 0.75) * (j - 0.5) * 2 * (notch && j > 0.5 && i > 0.55 ? 1 - notch : 1), b = -bend * len * i * i, c = -cup * Math.abs(j - 0.5) * 2 * wide;
      for (let n = 0; n < 3; n++) o[n] = at[n] + d[n] * len * i + s[n] * w + f[n] * (b + c);
      o[3] = i; o[4] = j;
    }, {mat, k, two: true});
  }
  // Hairs, whiskers, threads: quadratic curves at least one pixel wide.
  hair(a, b, c, w, mat, tone = 1) { this.hairs.push([a, b, c, w, mat, tone]); }
  // Everything built inside fn is turned and moved as one piece.
  part({at = [0, 0, 0], yaw = 0, pitch = 0, roll = 0, s = 1, flip = 1}, fn) {
    const v0 = this.v, h0 = this.hairs.length, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
    fn(this);
    const turn = (x, y, z) => { let t = y * cr - z * sr; z = y * sr + z * cr; y = t; t = x * cp - y * sp; y = x * sp + y * cp; x = t; return [x * cy - z * sy, y, x * sy + z * cy]; };
    for (let q = v0; q < this.v; q++) {
      const a = turn(P[q * 3] * s, P[q * 3 + 1] * s, P[q * 3 + 2] * s * flip), n = turn(N[q * 3], N[q * 3 + 1], N[q * 3 + 2] * flip);
      P[q * 3] = a[0] + at[0]; P[q * 3 + 1] = a[1] + at[1]; P[q * 3 + 2] = a[2] + at[2]; N[q * 3] = n[0]; N[q * 3 + 1] = n[1]; N[q * 3 + 2] = n[2];
    }
    for (let i = h0; i < this.hairs.length; i++) for (let j = 0; j < 3; j++) { const p = this.hairs[i][j], a = turn(p[0] * s, p[1] * s, p[2] * s * flip); this.hairs[i][j] = [a[0] + at[0], a[1] + at[1], a[2] + at[2]]; }
    this.hairs.slice(h0).forEach((h) => { h[3] *= s; });
  }
  both(fn) { fn(1); fn(-1); }
}
