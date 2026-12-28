// Small geometry kit. Everything in the shop is assembled from these primitives into single merged meshes.
// Every vertex carries: position, normal, uv (for printed sheets), colour, and fx = surface layer + grain, metalness, roughness, self-lit amount.
import * as THREE from 'three';
import {LAYER_NAMES, WHITE} from './material.js';

// What things are made of: scan layer, colour, roughness, metalness.
export const MAT = {
  oak: ['oak', '#8d6a45', 0.5], walnut: ['walnut', '#4f3728', 0.45], ply: ['plywood', '#9c7d58', 0.65],
  steel: ['leather', '#1d1e20', 0.52], iron: ['smooth', '#3c3e41', 0.42, 0.85], chrome: ['brushed', '#b4b7ba', 0.3, 1], brass: ['brushed', '#a8874e', 0.32, 1],
  paint: ['smooth', '#d4d1ca', 0.42], matte: ['leather', '#26282b', 0.7], plastic: ['smooth', '#2a2c30', 0.36], gloss: ['smooth', '#17181a', 0.16],
  rubber: ['rubber', '#1b1c1e', 0.85], felt: ['fabric', '#23262c', 0.92], hide: ['leather', '#2b2724', 0.55], card: ['cardboard', '#a07d56', 0.82], paper: ['smooth', '#e9e6de', 0.8],
  concrete: ['concrete', '#7d7c78', 0.5], plaster: ['plaster', '#8b8880', 0.85], carpet: ['carpet', '#3b3d42', 0.95], ceramic: ['smooth', '#c9c4ba', 0.25], leaf: ['leather', '#3f5a2e', 0.5], soil: ['carpet', '#2c211a', 1],
};
// Untextured vertices sample this always-white spot, which every atlas (and every atlas cell) keeps free.
export {WHITE};

const colorCache = new Map();
export function rgb(hex) {
  let c = colorCache.get(hex);
  if (!c) { const k = new THREE.Color(hex); colorCache.set(hex, c = [k.r, k.g, k.b]); }
  return c;
}
const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3();
export function compose(o = {}, out = new THREE.Matrix4()) {
  _e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ');
  return out.compose(_p.set(o.x || 0, o.y || 0, o.z || 0), _q.setFromEuler(_e), _s.set(o.sx ?? o.s ?? 1, o.sy ?? o.s ?? 1, o.sz ?? o.s ?? 1));
}

export class Geo {
  constructor() { this.pos = []; this.nor = []; this.uv = []; this.col = []; this.fx = []; this.idx = []; this.stack = [new THREE.Matrix4()]; }
  get count() { return this.pos.length / 3; }
  push(o) { this.stack.push(new THREE.Matrix4().multiplyMatrices(this.stack.at(-1), compose(o))); return this; }
  pop() { this.stack.pop(); return this; }
  within(o, fn) { this.push(o); fn(this); return this.pop(); }

  _begin(o) {
    _m.multiplyMatrices(this.stack.at(-1), compose(o));
    _n.getNormalMatrix(_m);
    const m = MAT[o.m || 'paint']; this._mat = m;
    this._c = rgb(o.c || m[1]); this._g = o.glow || 0;
    this._f = [LAYER_NAMES.indexOf(o.layer || m[0]) + (o.grain || 0) * 0.1, o.metal ?? m[3] ?? 0, o.rough ?? m[2]];
  }
  _vert(x, y, z, nx, ny, nz, u = WHITE[0], v = WHITE[1], c = this._c, g = this._g) {
    _v.set(x, y, z).applyMatrix4(_m); this.pos.push(_v.x, _v.y, _v.z);
    _v.set(nx, ny, nz).applyMatrix3(_n).normalize(); this.nor.push(_v.x, _v.y, _v.z);
    this.uv.push(u, v); this.col.push(c[0], c[1], c[2]); this.fx.push(this._f[0], this._f[1], this._f[2], g);
    return this.count - 1;
  }
  // Winding follows the vertex normals, so primitives never need to think about it.
  _tri(a, b, c) {
    const P = this.pos, N = this.nor, i = a * 3, j = b * 3, k = c * 3;
    const ux = P[j] - P[i], uy = P[j + 1] - P[i + 1], uz = P[j + 2] - P[i + 2], vx = P[k] - P[i], vy = P[k + 1] - P[i + 1], vz = P[k + 2] - P[i + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    if (x * x + y * y + z * z < 1e-18) return;
    const d = x * (N[i] + N[j] + N[k]) + y * (N[i + 1] + N[j + 1] + N[k + 1]) + z * (N[i + 2] + N[j + 2] + N[k + 2]);
    d >= 0 ? this.idx.push(a, b, c) : this.idx.push(a, c, b);
  }
  _quad(a, b, c, d) { this._tri(a, b, c); this._tri(a, c, d); }

  // Bevelled box. x, z centre; y = bottom (or centre with mid). Edge vertices keep the face normal, which makes
  // the bevel shade like a soft rounded edge for 44 triangles. tex = {front, back, left, right, top, bottom: [u0,v0,u1,v1]}.
  box(w, h, d, o = {}) {
    const r = Math.min(o.r ?? 0.003, w / 2, h / 2, d / 2), X = w / 2, Y = h / 2, Z = d / 2;
    if (o.grain === undefined) o = {...o, grain: h >= w && h >= d ? 1 : d > w ? 2 : 0};
    this._begin(o.mid ? o : {...o, y: (o.y || 0) + Y});
    const tex = o.tex, id = {};
    const faces = [['right', 0, 1], ['left', 0, -1], ['top', 1, 1], ['bottom', 1, -1], ['front', 2, 1], ['back', 2, -1]];
    const corner = (axis, s, a, b) => {                       // a, b = signs on the other two axes
      const e = [X, Y, Z], q = [0, 0, 0], n = [0, 0, 0], ax = (axis + 1) % 3, bx = (axis + 2) % 3;
      q[axis] = s * e[axis]; q[ax] = a * (e[ax] - r); q[bx] = b * (e[bx] - r); n[axis] = s;
      return [q, n];
    };
    const uvOf = (name, q) => {
      const t = tex?.[name];
      if (!t) return WHITE;
      const fx = q[0] / (X - r) * 0.5 + 0.5, fy = q[1] / (Y - r) * 0.5 + 0.5, fz = q[2] / (Z - r) * 0.5 + 0.5;
      const [a, b] = name === 'front' ? [fx, fy] : name === 'back' ? [1 - fx, fy] : name === 'right' ? [1 - fz, fy] : name === 'left' ? [fz, fy] : name === 'top' ? [fx, 1 - fz] : [fx, fz];
      return [t[0] + (t[2] - t[0]) * a, t[1] + (t[3] - t[1]) * b];
    };
    for (const [name, axis, s] of faces) {
      if (o.skip?.includes(name) && r <= 0) continue;
      const v = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
        const [q, n] = corner(axis, s, a, b), u = uvOf(name, q), i = this._vert(...q, ...n, u[0], u[1], tex?.[name] ? rgb(o.texColor || '#ffffff') : undefined);
        // Bevels next to a textured face need their own untextured copies.
        const k = tex?.[name] && r > 0 ? this._vert(...q, ...n) : i;
        const sign = [0, 0, 0]; sign[axis] = s; sign[(axis + 1) % 3] = a; sign[(axis + 2) % 3] = b;
        id[`${axis}|${sign}`] = k;
        return i;
      });
      if (!o.skip?.includes(name)) this._quad(...v);
    }
    if (r > 0) {
      const g = (axis, x, y, z) => id[`${axis}|${[x, y, z]}`];
      for (const a of [-1, 1]) for (const b of [-1, 1]) {
        this._quad(g(0, a, b, -1), g(0, a, b, 1), g(1, a, b, 1), g(1, a, b, -1));
        this._quad(g(0, a, -1, b), g(0, a, 1, b), g(2, a, 1, b), g(2, a, -1, b));
        this._quad(g(1, -1, a, b), g(1, 1, a, b), g(2, 1, a, b), g(2, -1, a, b));
        for (const c of [-1, 1]) this._tri(g(0, a, b, c), g(1, a, b, c), g(2, a, b, c));
      }
    }
    return this;
  }

  // Surface of revolution around y. profile = [[radius, y], ...] bottom to top. Corners sharper than `crease` stay crisp.
  lathe(profile, seg = 16, o = {}) {
    this._begin({grain: 1, ...o});
    const crease = Math.cos(o.crease ?? 0.9), arc = o.arc ?? Math.PI * 2, from = o.from || 0, k = profile.length, dirs = [];
    for (let i = 0; i < k - 1; i++) {
      const dx = profile[i + 1][0] - profile[i][0], dy = profile[i + 1][1] - profile[i][1], l = Math.hypot(dx, dy) || 1;
      dirs.push([dy / l, -dx / l]);
    }
    const ring = (r, y, nr, ny, c, v) => {
      const out = [];
      for (let s = 0; s <= seg; s++) {
        const a = from + s / seg * arc, sn = Math.sin(a), cs = Math.cos(a), t = o.uv;
        out.push(t ? this._vert(sn * r, y, cs * r, sn * nr, ny, cs * nr, t[0] + (t[2] - t[0]) * s / seg, t[1] + (t[3] - t[1]) * v, c) : this._vert(sn * r, y, cs * r, sn * nr, ny, cs * nr, undefined, undefined, c));
      }
      return out;
    };
    const y0 = profile[0][1], yl = profile[k - 1][1] - y0 || 1;
    let prev = null;
    for (let i = 0; i < k; i++) {
      const [r, y, col] = profile[i], a = dirs[i - 1], b = dirs[i], c = col ? rgb(col) : undefined, v = (y - y0) / yl;
      const smooth = a && b && a[0] * b[0] + a[1] * b[1] > crease && !profile[i][3];
      const mix = smooth ? [a[0] + b[0], a[1] + b[1]] : null;
      const lower = a && ring(r, y, ...(mix || a), profile[i - 1][2] && !smooth ? rgb(profile[i - 1][2]) : c, v);
      if (lower && prev) for (let s = 0; s < seg; s++) this._quad(prev[s], prev[s + 1], lower[s + 1], lower[s]);
      prev = b ? (smooth ? lower : ring(r, y, ...b, c, v)) : null;
    }
    return this;
  }
  cyl(r0, r1, h, o = {}) {
    const b = Math.min(o.r ?? 0.003, h / 2, Math.max(r0, r1) * 0.6), y = o.mid ? -h / 2 : 0;
    const p = [];
    if (!o.open) p.push([0, y]);
    if (r0 > 0) { if (b > 0) p.push([Math.max(r0 - b, 0), y], [r0, y + b]); else p.push([r0, y]); }
    if (r1 > 0) { if (b > 0) p.push([r1, y + h - b], [Math.max(r1 - b, 0), y + h]); else p.push([r1, y + h]); }
    if (!o.open) p.push([0, y + h]);
    return this.lathe(p, o.seg || 14, {crease: b > 0 ? 0.95 : 0.6, ...o});
  }
  ball(r, o = {}) {
    const rows = o.rows || 8, p = [], a0 = o.a0 ?? 0, a1 = o.a1 ?? 1;                // a0..a1 = slice from bottom to top
    for (let i = 0; i <= rows; i++) { const a = -Math.PI / 2 + Math.PI * (a0 + (a1 - a0) * i / rows); p.push([Math.max(0, Math.cos(a) * r), Math.sin(a) * r]); }
    return this.lathe(p, o.seg || 14, {crease: 3, ...o});
  }
  capsule(r, h, o = {}) {                                                             // h = full height, bottom at y
    const p = [], n = o.rows || 4, r1 = o.r1 ?? r;
    for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + Math.PI / 2 * i / n; p.push([Math.max(0, Math.cos(a) * r), r + Math.sin(a) * r]); }
    for (let i = 0; i <= n; i++) { const a = Math.PI / 2 * i / n; p.push([Math.max(0, Math.cos(a) * r1), h - r1 + Math.sin(a) * r1]); }
    return this.lathe(p, o.seg || 10, {crease: 3, ...o});
  }
  torus(R, r, o = {}) {
    this._begin(o);
    const sR = o.seg || 24, sr = o.tubeSeg || 8, arc = o.arc ?? Math.PI * 2, from = o.from || 0, g = [];
    for (let i = 0; i <= sR; i++) {
      const a = from + i / sR * arc, ca = Math.cos(a), sa = Math.sin(a);
      for (let j = 0; j <= sr; j++) { const b = j / sr * Math.PI * 2, cb = Math.cos(b), sb = Math.sin(b); g.push(this._vert((R + r * cb) * ca, (R + r * cb) * sa, r * sb, cb * ca, cb * sa, sb)); }
    }
    for (let i = 0; i < sR; i++) for (let j = 0; j < sr; j++) this._quad(g[i * (sr + 1) + j], g[(i + 1) * (sr + 1) + j], g[(i + 1) * (sr + 1) + j + 1], g[i * (sr + 1) + j + 1]);
    return this;
  }
  // Rounded tube through points, optionally tapering: radius may be a function of t.
  tube(points, radius, o = {}) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), !!o.closed, 'centripetal');
    const seg = o.seg || points.length * 4, rs = o.tubeSeg || 7, fr = curve.computeFrenetFrames(seg, !!o.closed), g = [], R = typeof radius === 'function' ? radius : () => radius;
    this._begin(o);
    for (let i = 0; i <= seg; i++) {
      const p = curve.getPointAt(i / seg), N = fr.normals[i], B = fr.binormals[i], r = R(i / seg);
      for (let j = 0; j <= rs; j++) {
        const a = j / rs * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), nx = N.x * c + B.x * s, ny = N.y * c + B.y * s, nz = N.z * c + B.z * s;
        g.push(this._vert(p.x + nx * r, p.y + ny * r, p.z + nz * r, nx, ny, nz));
      }
    }
    for (let i = 0; i < seg; i++) for (let j = 0; j < rs; j++) this._quad(g[i * (rs + 1) + j], g[(i + 1) * (rs + 1) + j], g[(i + 1) * (rs + 1) + j + 1], g[i * (rs + 1) + j + 1]);
    if (!o.closed) for (const [i, d] of [[0, -1], [seg, 1]]) {
      const p = curve.getPointAt(i / seg), t = curve.getTangentAt(i / seg).multiplyScalar(d), r = R(i / seg);
      if (r < 0.002) continue;
      const c = this._vert(p.x + t.x * r * 0.6, p.y + t.y * r * 0.6, p.z + t.z * r * 0.6, t.x, t.y, t.z);
      for (let j = 0; j < rs; j++) this._tri(c, g[i * (rs + 1) + j], g[i * (rs + 1) + j + 1]);
    }
    return this;
  }
  // Bevelled extrusion of a convex outline [[x, y], ...] along z, centred on z. The workhorse for rounded panels.
  prism(outline, d, o = {}) {
    this._begin(o);
    const r = o.r ?? 0.003, n = outline.length, Z = d / 2;
    let cx = 0, cy = 0;
    for (const p of outline) { cx += p[0] / n; cy += p[1] / n; }
    const nrm = outline.map((p, i) => {
      const a = outline[(i + n - 1) % n], b = outline[(i + 1) % n], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1;
      let x = ty / l, y = -tx / l;
      if (x * (p[0] - cx) + y * (p[1] - cy) < 0) { x = -x; y = -y; }
      return [x, y];
    });
    const cf = o.face ? rgb(o.face) : undefined, side = [[], []];
    for (const [k, s] of [[0, -1], [1, 1]]) {
      const c = this._vert(cx, cy, s * Z, 0, 0, s, undefined, undefined, cf), rim = [], own = [];
      for (let i = 0; i < n; i++) {
        const [x, y] = outline[i], [nx, ny] = nrm[i];
        rim.push(this._vert(x - nx * r, y - ny * r, s * Z, 0, 0, s, undefined, undefined, cf));
        if (cf) own.push(this._vert(x - nx * r, y - ny * r, s * Z, 0, 0, s));
        side[k].push(this._vert(x, y, s * (Z - r), nx, ny, 0));
      }
      const e = cf ? own : rim;
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; this._tri(c, rim[i], rim[j]); if (r > 0) this._quad(e[i], e[j], side[k][j], side[k][i]); }
    }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; this._quad(side[0][i], side[0][j], side[1][j], side[1][i]); }
    return this;
  }
  // Rounded rectangle standing in the xy plane; y = bottom. rad may be [tl, tr, br, bl].
  slab(w, h, d, o = {}) { return this.prism(roundRect(w, h, o.rad ?? 0.01, o.seg ?? 3), d, {...o, y: (o.y || 0) + (o.mid ? 0 : h / 2)}); }
  // Rounded rectangle lying flat (table tops, bases); y = bottom.
  plate(w, d, h, o = {}) { return this.within({x: o.x, y: (o.y || 0) + h / 2, z: o.z, ry: o.ry}, () => this.prism(roundRect(w, d, o.rad ?? 0.01, o.seg ?? 3), h, {...o, x: 0, y: 0, z: 0, ry: 0, rx: -Math.PI / 2})); }

  // Two-sided leaf: a tapering strip along points with a soft centre fold. width may be a function of t.
  ribbon(points, width, o = {}) {
    this._begin(o);
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), n = o.seg || 6, up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3(), nor = new THREE.Vector3();
    const W = typeof width === 'function' ? width : (t) => width * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88));
    for (const s of [1, -1]) {
      let prev = null;
      for (let i = 0; i <= n; i++) {
        const t = i / n, p = curve.getPointAt(t), tan = curve.getTangentAt(t);
        side.crossVectors(tan, up); if (side.lengthSq() < 1e-4) side.set(1, 0, 0); side.normalize(); nor.crossVectors(side, tan).normalize().multiplyScalar(s);
        const w = W(t) / 2, f = w * 0.35, row = [-1, 0, 1].map((k) => this._vert(p.x + side.x * w * k, p.y + side.y * w * k + Math.abs(k) * f, p.z + side.z * w * k, nor.x - side.x * k * 0.4 * s, nor.y, nor.z - side.z * k * 0.4 * s));
        if (prev) for (let k = 0; k < 2; k++) this._quad(prev[k], prev[k + 1], row[k + 1], row[k]);
        prev = row;
      }
    }
    return this;
  }

  // Flat textured rectangle facing +z, centred on x, y.
  quad(w, h, o = {}) {
    this._begin(o);
    const u = o.uv || [WHITE[0], WHITE[1], WHITE[0], WHITE[1]], c = rgb(o.c || '#ffffff'), X = w / 2, Y = h / 2;
    this._quad(this._vert(-X, -Y, 0, 0, 0, 1, u[0], u[1], c), this._vert(X, -Y, 0, 0, 0, 1, u[2], u[1], c), this._vert(X, Y, 0, 0, 0, 1, u[2], u[3], c), this._vert(-X, Y, 0, 0, 0, 1, u[0], u[3], c));
    return this;
  }
  // Textured or plain ellipse facing +z.
  disc(rx, ry, o = {}) {
    this._begin(o);
    const n = o.seg || 24, u = o.uv, c = rgb(o.c || '#ffffff'), at = (x, y) => (u ? [u[0] + (u[2] - u[0]) * (x * 0.5 + 0.5), u[1] + (u[3] - u[1]) * (y * 0.5 + 0.5)] : WHITE);
    const m = this._vert(0, 0, 0, 0, 0, 1, ...at(0, 0), c), rim = [];
    for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; rim.push(this._vert(Math.cos(a) * rx, Math.sin(a) * ry, 0, 0, 0, 1, ...at(Math.cos(a), Math.sin(a)), c)); }
    for (let i = 0; i < n; i++) this._tri(m, rim[i], rim[i + 1]);
    return this;
  }

  // Concave corner piece: fills the square corner at (0,0) up to a quarter circle of radius r. sx, sy = direction of the arc.
  fillet(r, d, sx, sy, o = {}) {
    this._begin(o);
    const n = o.seg || 6, Z = d / 2, arc = (i) => { const a = i / n * Math.PI / 2; return [sx * r * (1 - Math.sin(a)), sy * r * (1 - Math.cos(a)), sx * Math.sin(a), sy * Math.cos(a)]; };
    for (const s of [1, -1]) { const c = this._vert(0, 0, s * Z, 0, 0, s); let prev = null; for (let i = 0; i <= n; i++) { const p = arc(i), v = this._vert(p[0], p[1], s * Z, 0, 0, s); if (prev !== null) this._tri(c, prev, v); prev = v; } }
    let prev = null;
    for (let i = 0; i <= n; i++) { const p = arc(i), row = [this._vert(p[0], p[1], -Z, p[2], p[3], 0), this._vert(p[0], p[1], Z, p[2], p[3], 0)]; if (prev) this._quad(prev[0], prev[1], row[1], row[0]); prev = row; }
    return this;
  }
  // Subdivided rectangle a + u*(b-a) + v*(c-a) with one normal; uv and brightness come from callbacks.
  grid(a, b, c, normal, nu, nv, {uv = null, k = null, ...o} = {}) {
    this._begin(o);
    const id = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, p = [0, 1, 2].map((q) => a[q] + (b[q] - a[q]) * u + (c[q] - a[q]) * v), t = uv ? uv(u, v, p) : WHITE, m = k ? k(u, v, p) : 1;
      id.push(this._vert(...p, ...normal, t[0], t[1], [this._c[0] * m, this._c[1] * m, this._c[2] * m]));
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const q = j * (nu + 1) + i; this._quad(id[q], id[q + 1], id[q + nu + 2], id[q + nu + 1]); }
    return this;
  }

  // Multiply colours by fn(x, y, z, nx, ny, nz): used for the baked contact shading.
  shade(fn, from = 0) {
    for (let i = from; i < this.count; i++) {
      if (this.fx[i * 4 + 3] > 0.5) continue;
      const k = fn(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2], this.nor[i * 3], this.nor[i * 3 + 1], this.nor[i * 3 + 2]);
      this.col[i * 3] *= k; this.col[i * 3 + 1] *= k; this.col[i * 3 + 2] *= k;
    }
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n);
    g.setAttribute('position', f(this.pos, 3)); g.setAttribute('normal', f(this.nor, 3)); g.setAttribute('uv', f(this.uv, 2));
    g.setAttribute('color', f(this.col, 3)); g.setAttribute('fx', f(this.fx, 4));
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

// Cuts big, broad triangles until no edge is longer than `max` metres, so light worked out per corner still falls in pools.
export function split(geometry, max) {
  const A = Object.entries(geometry.attributes).map(([k, a]) => ({k, n: a.itemSize, v: Array.from(a.array)})), P = A.find((a) => a.k === 'position').v, mids = new Map(), out = [], idx = geometry.index.array, lim = max * max;
  const len = (a, b) => (P[a * 3] - P[b * 3]) ** 2 + (P[a * 3 + 1] - P[b * 3 + 1]) ** 2 + (P[a * 3 + 2] - P[b * 3 + 2]) ** 2;
  const mid = (a, b) => { const key = a < b ? `${a},${b}` : `${b},${a}`; let m = mids.get(key); if (m === undefined) { m = P.length / 3; for (const {n, v} of A) for (let i = 0; i < n; i++) v.push((v[a * n + i] + v[b * n + i]) / 2); mids.set(key, m); } return m; };
  const cut = (a, b, c) => { const x = len(a, b), y = len(b, c), z = len(c, a), m = Math.max(x, y, z); if (m <= lim) return out.push(a, b, c); if (m === x) { const q = mid(a, b); cut(a, q, c); cut(q, b, c); } else if (m === y) { const q = mid(b, c); cut(a, b, q); cut(a, q, c); } else { const q = mid(c, a); cut(a, b, q); cut(q, b, c); } };
  const broad = (a, b, c) => { const u = [0, 1, 2].map((k) => P[b * 3 + k] - P[a * 3 + k]), v = [0, 1, 2].map((k) => P[c * 3 + k] - P[a * 3 + k]); return Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / Math.sqrt(Math.max(len(a, b), len(b, c), len(c, a), 1e-9)) > 0.3; };
  for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]]; if (broad(a, b, c)) cut(a, b, c); else out.push(a, b, c); }
  const g = new THREE.BufferGeometry(); for (const {k, n, v} of A) g.setAttribute(k, new THREE.Float32BufferAttribute(v, n)); g.setIndex(P.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(out, 1) : new THREE.Uint16BufferAttribute(out, 1));
  g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
export function roundRect(w, h, rad, seg = 4) {
  const R = (Array.isArray(rad) ? rad : [rad, rad, rad, rad]).map((r) => Math.max(0.0005, Math.min(r, w / 2 - 0.0005, h / 2 - 0.0005)));
  const out = [], c = [[w / 2 - R[1], h / 2 - R[1], 0, R[1]], [-w / 2 + R[0], h / 2 - R[0], 1, R[0]], [-w / 2 + R[3], -h / 2 + R[3], 2, R[3]], [w / 2 - R[2], -h / 2 + R[2], 3, R[2]]];
  for (const [x, y, q, r] of c) for (let i = 0; i <= seg; i++) { const a = (q + i / seg) * Math.PI / 2; out.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); }
  return out;
}
export const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const tris = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
