// Turns a Form into a lit picture without a GPU: draw depth and normals first, then light each visible pixel once.
// Works as a generator that pauses between slices, so a large plate can be spread over several frames.
import {tables, tap} from './noise.js';

const KIND = {hide: 0, fur: 1, scale: 2, plate: 3, bone: 4, rock: 5, ice: 6, skin: 7, wet: 8, plumage: 9, bark: 10, horn: 11, eye: 12, glow: 13, feather: 14, metal: 15};
export const lin = (hex) => { const n = parseInt(hex.slice(1), 16), f = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return [f(n >> 16), f((n >> 8) & 255), f(n & 255)]; };
const BLACK = [0, 0, 0];
// a, b: base colours mixed by noise; belly: underside colour; mark: 1 bands, 2 blotches, 3 pale flecks; glow: colour given off.
export function material(kind, o = {}) {
  const c = (v, d) => (v ? lin(v) : d), a = c(o.a, lin('#5a5148')), b = c(o.b, [a[0] * 0.45, a[1] * 0.45, a[2] * 0.45]);
  return {kind: KIND[kind], a, b, c: c(o.c, b), belly: c(o.belly, a), under: o.belly ? 1 : 0, glow: c(o.glow, BLACK), lit: o.glow ? o.lit ?? 1 : 0,
    scale: o.scale ?? 1, bump: o.bump ?? 1, spec: o.spec ?? 0.25, gloss: o.gloss ?? 18, rim: o.rim ?? 1, trans: o.trans ?? 0, mark: o.mark ?? 0, markF: o.markF ?? 6, markA: o.markA ?? 0.7, slit: o.slit ?? 0, iris: o.iris ?? 0.62, pupil: o.pupil ?? 0.24, tone: o.tone ?? 1};
}

// Picture buffers are shared and only ever grow.
let cap = 0, B = null;
function buffers(n) {
  if (n > cap) { cap = Math.ceil(n * 1.2); const f = () => new Float32Array(cap); B = {Z: f(), X: f(), Y: f(), Q: f(), U: f(), V: f(), K: f(), T: f(), H: f(), R: f(), G: f(), L: f(), S: f(), id: new Uint8Array(cap), hair: new Uint8Array(cap)}; }
  B.Z.fill(-1e9, 0, n); B.id.fill(0, 0, n); B.hair.fill(0, 0, n); B.T.fill(1, 0, n); B.H.fill(0, 0, n);
  return B;
}
let SX = new Float32Array(0), SY, SZ, VX, VY, VZ;

const curveLut = new Uint8ClampedArray(4096);                                // filmic shoulder, then display gamma
for (let i = 0; i < 4096; i++) { const x = (i / 4095) * 4, y = (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14); curveLut[i] = 255 * Math.min(1, Math.max(0, y)) ** (1 / 2.2); }
export const film = (v) => curveLut[v <= 0 ? 0 : v >= 4 ? 4095 : (v * 1023.75) | 0];
const unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };

// The surface underfoot, half size: textured, lit by the same lamp, with the animal's real shadow and contact marks on it.
const GRID = 72, MARK = new Float32Array(GRID * GRID), CAST = new Float32Array(GRID * GRID);
const FLOOR = {rock: [1, 1, 0.12], ice: [0.55, 1.5, 0.9], deck: [0.5, 1, 0.5], sand: [0.8, 0.9, 0.05], water: [0.35, 0.5, 1.5], silt: [0.6, 0.8, 0.05]};
function ground(form, light, c) {
  const {f, floor, cy, sy, cp, sp, D, px, ox, oy, key, fog} = c, {P} = form, t = tables(), W = Math.ceil(c.w / 2), Hh = Math.ceil(c.h / 2), im = new ImageData(W, Hh), d = im.data, [bump, freq, shine] = FLOOR[light.floor] || FLOOR.rock, R = 2.6, cell = GRID / (R * 2);
  // Undo the camera turn so the lamp can be followed down to the floor.
  const ky = key[1] * cp + key[2] * sp, kr = -key[1] * sp + key[2] * cp, kx = key[0] * cy + kr * sy, kz = -key[0] * sy + kr * cy;
  MARK.fill(0); CAST.fill(0);
  for (let i = 0; i < form.v; i++) {
    const x = P[i * 3], y = P[i * 3 + 1] - floor, z = P[i * 3 + 2]; let a = Math.floor((x - f[0] + R) * cell), b = Math.floor((z - f[2] + R) * cell);
    if (y < 0.3 && a > 0 && b > 0 && a < GRID && b < GRID) MARK[b * GRID + a] += 1 - y / 0.3;
    const l = y / Math.max(0.35, ky); a = Math.floor((x - kx * l - f[0] + R) * cell); b = Math.floor((z - kz * l - f[2] + R) * cell); if (a > 0 && b > 0 && a < GRID && b < GRID) CAST[b * GRID + a] += 1;
  }
  const soften = (A, r) => { const T = new Float32Array(A.length); for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) { let s = 0; for (let i = -r; i <= r; i++) { const q = x + i; if (q >= 0 && q < GRID) s += Math.min(6, A[y * GRID + q]); } T[y * GRID + x] = s; } for (let y = 0; y < GRID; y++) for (let x = 0; x < GRID; x++) { let s = 0; for (let i = -r; i <= r; i++) { const q = y + i; if (q >= 0 && q < GRID) s += T[q * GRID + x]; } A[y * GRID + x] = s / (r * 2 + 1) ** 2; } };
  soften(MARK, 1); soften(CAST, 2); soften(CAST, 1);
  const look = (A, x, z) => { const u = (x - f[0] + R) * cell - 0.5, v = (z - f[2] + R) * cell - 0.5; if (u < 0 || v < 0 || u >= GRID - 1 || v >= GRID - 1) return 0; const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * GRID + i; return (A[k] * (1 - a) + A[k + 1] * a) * (1 - b) + (A[k + GRID] * (1 - a) + A[k + GRID + 1] * a) * b; };
  const gy = Math.min(floor - f[1], D * sp - 0.3), base = light.floorC, kc = light.keyC, [plx, ply, plk] = c.spot;
  const high = (x, z) => tap(t.fbm, x * 34 * freq, z * 34 * freq) * 0.16 + tap(t.ridge, x * 90 * freq, z * 90 * freq) * 0.05 + (light.floor === 'rock' ? Math.min(0.3, tap(t.cell, x * 26, z * 26)) * 0.3 : 0);
  for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) {
    const X = (x * 2 + 1 - ox) / px, Y = (oy - y * 2 - 1) / px, den = Y * cp - D * sp, q = (gy - D * sp) / den; if (!(q > 0) || den > -1e-3 || q > 9) continue;
    const vx = q * X, vy = q * Y, vz = D - q * D, zr = -vy * sp + vz * cp, wx = vx * cy + zr * sy + f[0], wz = -vx * sy + zr * cy + f[2], h0 = high(wx, wz), e = 0.03 * q, nx = (h0 - high(wx + e, wz)) / e * bump, nz = (h0 - high(wx, wz + e)) / e * bump, nl = Math.max(0, (nx * kx + ky + nz * kz) / Math.sqrt(1 + nx * nx + nz * nz));
    const sh = Math.max(0.1, 1 - look(CAST, wx, wz) * 0.75), oc = Math.max(0.06, 1 - look(MARK, wx, wz) * 1.1), dx = (x * 2) / c.w - plx, dy = ((y * 2) / c.h - 0.8) * c.h / c.w, spot = 0.2 + 0.8 / (1 + (dx * dx * 2.4 + dy * dy * 2.2) * 2.2) ** 2, tex = 0.55 + h0 * 3.2 + (t.grain[((wz * 150) & 255) << 8 | ((wx * 150) & 255)] - 0.5) * 0.2;
    let seam = 1; if (light.floor === 'deck') { const a = Math.abs(((wx * 1.1 + 50) % 1) - 0.5), b = Math.abs(((wz * 1.1 + 50) % 1) - 0.5); seam = Math.max(a, b) > 0.485 ? 0.25 : 1; }
    const gloss = shine * Math.max(0, 1 - Math.abs(nx + 0.1) * 2.2) * 0.05 * (0.3 + sh), far = Math.max(0, q - 0.95), fade = Math.exp(-far * far * 1.6), o = (y * W + x) * 4;
    for (let i = 0; i < 3; i++) d[o + i] = film((base[i] * tex * seam * (nl * sh * spot * kc[i] * 0.9 + light.sky[i] * 1.2) + gloss * light.haze[i]) * oc + fog[i] * 0.3);
    d[o + 3] = 255 * fade;
  }
  return im;
}
const lerpN = (a, b, t) => a + (b - a) * t;
// view: {yaw, pitch, zoom, at: [x, y] shift in picture heights, focus: [x, y, z] | null, lens}
// light: {key, keyC, sky, ground, rim, rimC, fill, fog: [r, g, b], fogAt}
export function* sculpt(form, view, light, w, h) {
  const {P, N, UV, I} = form, nv = form.v, t = tables(), n = w * h, b = buffers(n), {Z, X, Y, Q, U, V, K, T, H, R, G, L, S, id, hair} = b;
  const {fbm, ridge, cell, id: cellId, grain} = t, mats = [null], matNo = new Map(), numOf = (m) => { let i = matNo.get(m); if (!i) { i = mats.length; mats.push(m); matNo.set(m, i); } return i; };
  if (SX.length < nv) { SX = new Float32Array(nv * 1.3 | 0); SY = SX.slice(); SZ = SX.slice(); VX = SX.slice(); VY = SX.slice(); VZ = SX.slice(); }

  // ---- Camera ----
  const cy = Math.cos(view.yaw || 0), sy = Math.sin(view.yaw || 0), cp = Math.cos(view.pitch || 0), sp = Math.sin(view.pitch || 0), D = view.lens || 6;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  // The eye sits level with the middle of the animal unless told otherwise; the ground is the lowest point it stands on.
  let gl0 = 1e9, tl0 = -1e9, w0 = 1e9, w1 = -1e9; for (let i = 0; i < nv; i++) { const y = P[i * 3 + 1], x = P[i * 3]; if (y < gl0) gl0 = y; if (y > tl0) tl0 = y; if (x < w0) w0 = x; if (x > w1) w1 = x; }
  const f = view.focus || [(w0 + w1) / 2, lerpN(gl0, tl0, view.eye ?? 0.55), 0], floor = view.floor ?? form.floor ?? gl0, cam = (x, y, z) => { x -= f[0]; y -= f[1]; z -= f[2]; let u = x * cy - z * sy; z = x * sy + z * cy; x = u; u = y * cp - z * sp; z = y * sp + z * cp; const q = D / Math.max(0.5, D - z); return [x * q, u * q, z]; };
  for (let i = 0; i < nv; i++) {
    let x = P[i * 3] - f[0], y = P[i * 3 + 1] - f[1], z = P[i * 3 + 2] - f[2], u = x * cy - z * sy; z = x * sy + z * cy; x = u; u = y * cp - z * sp; z = y * sp + z * cp; y = u;
    const q = D / Math.max(0.5, D - z); SX[i] = x * q; SY[i] = y * q; SZ[i] = z;
    if (x * q < x0) x0 = x * q; if (x * q > x1) x1 = x * q; if (y * q < y0) y0 = y * q; if (y * q > y1) y1 = y * q;
    x = N[i * 3]; y = N[i * 3 + 1]; z = N[i * 3 + 2]; u = x * cy - z * sy; z = x * sy + z * cy; VX[i] = u; VY[i] = y * cp - z * sp; VZ[i] = y * sp + z * cp;
  }
  const at = view.at || [0, 0]; let px, ox, oy;
  if (view.focus) { px = h * 0.42 * (view.zoom || 1); ox = w / 2 + at[0] * w; oy = h / 2 + at[1] * h; }
  else { px = Math.min(w * 0.9 / (x1 - x0), h * 0.86 / (y1 - y0)) * (view.zoom || 1); ox = w / 2 - (x0 + x1) / 2 * px + at[0] * w; oy = h / 2 + (y0 + y1) / 2 * px + at[1] * h; }
  for (let i = 0; i < nv; i++) { SX[i] = SX[i] * px + ox; SY[i] = oy - SY[i] * px; }
  yield 0;

  // ---- Surfaces. Where two soft ones meet within k, depth and normal are blended, so limbs grow out of bodies. ----
  let work = 0;
  for (const m of form.meshes) {
    const no = numOf(m.mat), mk = m.k, two = m.two;
    for (let e = m.i0; e < m.i1; e += 3) {
      const i = I[e], j = I[e + 1], k = I[e + 2], ax = SX[i], ay = SY[i], bx = SX[j], by = SY[j], dx = SX[k], dy = SY[k];
      const area = (bx - ax) * (dy - ay) - (dx - ax) * (by - ay); if (area > -1e-6 && area < 1e-6) continue;
      const face = VZ[i] + VZ[j] + VZ[k]; let sg = 1; if (face < 0) { if (!two) { if (face < -0.25) continue; } else sg = -1; }
      let lx = ax < bx ? ax : bx, hx = ax > bx ? ax : bx, ly = ay < by ? ay : by, hy = ay > by ? ay : by; if (dx < lx) lx = dx; if (dx > hx) hx = dx; if (dy < ly) ly = dy; if (dy > hy) hy = dy;
      lx = lx < 0 ? 0 : Math.ceil(lx - 0.5); hx = hx > w ? w - 1 : Math.floor(hx + 0.5); ly = ly < 0 ? 0 : Math.ceil(ly - 0.5); hy = hy > h ? h - 1 : Math.floor(hy + 0.5); if (hx > w - 1) hx = w - 1; if (hy > h - 1) hy = h - 1;
      if (lx > hx || ly > hy) continue;
      const inv = 1 / area, e1 = (by - dy) * inv, e2 = (dx - bx) * inv, g1 = (dy - ay) * inv, g2 = (ax - dx) * inv; work += (hx - lx + 1) * (hy - ly + 1);
      for (let yy = ly; yy <= hy; yy++) {
        let p = yy * w + lx, wa = (lx - dx) * e1 + (yy - dy) * e2, wb = (lx - dx) * g1 + (yy - dy) * g2;
        for (let xx = lx; xx <= hx; xx++, p++, wa += e1, wb += g1) {
          const wc = 1 - wa - wb; if (wa < -0.001 || wb < -0.001 || wc < -0.001) continue;
          const z = SZ[i] * wa + SZ[j] * wb + SZ[k] * wc, old = Z[p], kk = id[p] ? (mk < K[p] ? mk : K[p]) : 0; if (z < old - kk) continue;
          const nx = (VX[i] * wa + VX[j] * wb + VX[k] * wc) * sg, ny = (VY[i] * wa + VY[j] * wb + VY[k] * wc) * sg, nz = (VZ[i] * wa + VZ[j] * wb + VZ[k] * wc) * sg;
          let front = true;
          if (kk > 0 && z < old + kk) { const q = 0.5 + 0.5 * (z - old) / kk; Z[p] = old + (z - old) * q + kk * q * (1 - q); X[p] += (nx - X[p]) * q; Y[p] += (ny - Y[p]) * q; Q[p] += (nz - Q[p]) * q; front = q > 0.5; }
          else { Z[p] = z; X[p] = nx; Y[p] = ny; Q[p] = nz; }
          if (front) { id[p] = no; K[p] = mk; U[p] = UV[i * 2] * wa + UV[j * 2] * wb + UV[k * 2] * wc; V[p] = UV[i * 2 + 1] * wa + UV[j * 2 + 1] * wb + UV[k * 2 + 1] * wc; }
        }
      }
    }
    if (work > 3e5) { work = 0; yield 1; }
  }

  // ---- Hair: short strokes drawn over the surface they grow from ----
  let seed = 7; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) | 0; return (seed >>> 8) / 16777216; };
  const stroke = (ax, ay, az, bx, by, bz, dx, dy, dz, wide, no, tone, nx, ny, nz) => {
    const len = Math.abs(dx - ax) + Math.abs(dy - ay) + Math.abs(bx - ax) + Math.abs(by - ay), steps = Math.min(90, Math.max(2, len * 0.62 | 0)); let ux = ax, uy = ay;
    for (let s = 0; s <= steps; s++) {
      const q = s / steps, r = 1 - q, cx = ax * r * r + 2 * bx * q * r + dx * q * q, cyy = ay * r * r + 2 * by * q * r + dy * q * q, z = az * r * r + 2 * bz * q * r + dz * q * q, wd = wide * (1 - q * 0.75), steep = Math.abs(cyy - uy) >= Math.abs(cx - ux); ux = cx; uy = cyy;
      const from = -((wd - 1) / 2), cnt = Math.max(1, Math.round(wd));
      for (let i = 0; i < cnt; i++) {
        const xx = Math.round(steep ? cx + from + i : cx), yy = Math.round(steep ? cyy : cyy + from + i); if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const p = yy * w + xx; if (id[p] && z < Z[p] - 0.012) continue;
        const off = cnt > 1 ? (i / (cnt - 1) - 0.5) * 1.1 : 0; if (z > Z[p]) Z[p] = z; id[p] = no; hair[p] = 1; T[p] = tone * (0.55 + 0.62 * q); X[p] = nx + (steep ? off : 0); Y[p] = ny - (steep ? 0 : off); Q[p] = nz; U[p] = q; V[p] = tone;
      }
    }
  };
  const fine = Math.min(1, px / 170);
  for (const m of form.meshes) {
    if (!m.fur) continue;
    const {len = 0.16, dens = 900, lift = 0.35, wide = 0.011, flow = 1, drop = 0.35, wave = 0.3, from = 0, to = 1, mat = m.mat} = m.fur, no = numOf(mat), row = m.nv + 1;
    for (let i = Math.floor(m.nu * from); i < m.nu * to; i++) for (let j = 0; j < m.nv; j++) {
      const a = m.v0 + i * row + j, c = a + row, d = a + 1; if (VZ[a] < -0.3) continue;
      const e = c + 1, area = Math.abs((SX[c] - SX[a]) * (SY[d] - SY[a]) - (SX[d] - SX[a]) * (SY[c] - SY[a])) / px / px / Math.max(0.25, VZ[a]);
      let count = area * dens * fine; count = (count | 0) + (rnd() < count % 1 ? 1 : 0);
      let tx = P[c * 3] - P[a * 3], ty = P[c * 3 + 1] - P[a * 3 + 1], tz = P[c * 3 + 2] - P[a * 3 + 2]; const tl = (Math.hypot(tx, ty, tz) || 1) / flow; tx /= tl; ty /= tl; tz /= tl;
      for (let q = 0; q < count; q++) {
        const s = rnd(), r = rnd(), wa = (1 - s) * (1 - r), wb = s * (1 - r), wc = (1 - s) * r, wd = s * r, l = len * (0.55 + rnd() * 0.8), mix = (A, k, o) => A[a * k + o] * wa + A[c * k + o] * wb + A[d * k + o] * wc + A[e * k + o] * wd;
        const x = mix(P, 3, 0), y = mix(P, 3, 1), z = mix(P, 3, 2), nx = mix(N, 3, 0), ny = mix(N, 3, 1), nz = mix(N, 3, 2), jx = (rnd() - 0.5) * wave, jy = (rnd() - 0.5) * wave, jz = (rnd() - 0.5) * wave;
        const gx = tx + nx * lift + jx, gy = ty + ny * lift + jy, gz = tz + nz * lift + jz, A = cam(x, y, z), M = cam(x + gx * l * 0.5, y + gy * l * 0.5, z + gz * l * 0.5), E = cam(x + gx * l, y + gy * l - drop * l, z + gz * l);
        stroke(A[0] * px + ox, oy - A[1] * px, A[2] + 0.006, M[0] * px + ox, oy - M[1] * px, M[2] + 0.01, E[0] * px + ox, oy - E[1] * px, E[2] + 0.012, Math.max(1, wide * px), no, 0.62 + rnd() * 0.6, mix(VX, 1, 0) + jx * 0.6, mix(VY, 1, 0) + jy * 0.6, mix(VZ, 1, 0));
      }
    }
    yield 2;
  }
  for (const [a, c, d, wd, m, tone] of form.hairs) { const A = cam(...a), M = cam(...c), E = cam(...d); stroke(A[0] * px + ox, oy - A[1] * px, A[2], M[0] * px + ox, oy - M[1] * px, M[2], E[0] * px + ox, oy - E[1] * px, E[2], Math.max(1, wd * px), numOf(m), tone, 0, 0.3, 0.95); }
  yield 3;

  // ---- Colour and relief of each material ----
  let gx0 = w, gx1 = 0, gy0 = h, gy1 = 0;
  for (let y = 0; y < h; y++) {
    if (y % 48 === 47) yield 4;
    for (let x = 0, p = y * w; x < w; x++, p++) {
      const no = id[p]; if (!no) continue;
      if (x < gx0) gx0 = x; if (x > gx1) gx1 = x; if (y < gy0) gy0 = y; if (y > gy1) gy1 = y;
      const m = mats[no], a = m.a, c = m.b, u = U[p], v = V[p], s = m.scale; let q = 0, hh = 0, gl = 0, sp1 = m.spec, tn = T[p] * m.tone;
      if (hair[p]) { q = v < 0.85 ? (0.85 - v) * 2 : 0; }
      else switch (m.kind) {
        case 0: { const w1 = tap(ridge, u * 95 * s, v * 95 * s), w2 = tap(ridge, u * 260 * s + 40, v * 260 * s); hh = -w1 * 0.034 - w2 * 0.014; q = tap(fbm, u * 60 * s + 9, v * 60 * s); tn *= 1.2 - w1 * 0.75; break; }
        case 1: { const k = tap(fbm, u * 26 * s, v * 330 * s); hh = k * 0.012; q = k; tn *= 0.45 + k * 0.5; break; }
        case 2: {
          const k = 11 * s; let su = u * k, sv = v * k, rw = Math.floor(su); if (rw & 1) sv += 0.5; let co = Math.floor(sv), fy = sv - co - 0.5, tt = su - rw + 1.5 * fy * fy; if (tt > 1) { tt -= 1; rw++; co += fy > 0 ? 1 : 0; fy = 0.5 - Math.abs(fy); }
          const r1 = grain[((rw * 57) & 255) << 8 | ((co * 31) & 255)]; hh = tt * tt * 0.05 / s - fy * fy * 0.05 / s + tap(ridge, u * 300, v * 300) * 0.003; q = r1 * 0.75 + tap(fbm, u * 40, v * 40) * 0.35; tn *= 0.5 + 0.62 * Math.min(1, tt * 1.7); break; }
        case 3: { const k = tap(fbm, u * 70 * s, v * 70 * s), d = tap(grain, u * 210 * s, v * 210 * s), e = tap(ridge, u * 36 * s, v * 150 * s); hh = k * 0.014 + (d > 0.8 ? (0.8 - d) * 0.03 : 0) - e * 0.006; q = k * 0.8 + (d > 0.8 ? 0.3 : 0); sp1 *= 0.6 + k * 0.8; break; }
        case 4: { const e = tap(ridge, u * 40 * s, v * 170 * s), k = tap(fbm, u * 45 * s, v * 45 * s); hh = -e * 0.014 - (k > 0.62 ? (k - 0.62) * 0.03 : 0); q = k * 0.7 + (e > 0.5 ? e * 0.5 : 0); tn *= 1.1 - e * 0.35; break; }
        case 5: { const e = tap(cell, u * 48 * s, v * 48 * s), g = tap(cell, u * 120 * s + 30, v * 120 * s), k = tap(fbm, u * 90 * s, v * 90 * s), r1 = cellId[((v * 48 * s) & 255) << 8 | ((u * 48 * s) & 255)]; const cr = e < 0.22 ? 1 - e / 0.22 : 0; const hot = tap(fbm, u * 26 + 77, v * 26), w3 = tap(ridge, u * 170 * s, v * 170 * s); hh = Math.min(e, 0.35) * 0.1 / s + g * 0.02 + k * 0.045 - w3 * 0.03; q = k * 0.8 + r1 * 0.5; tn *= (0.35 + 0.7 * Math.min(1, e * 3)) * (1.15 - w3 * 0.6); gl = cr * cr * Math.max(0, hot - 0.36) * 2.2 * (0.35 + g); break; }
        case 6: { const e = tap(cell, u * 40 * s, v * 40 * s), k = tap(fbm, u * 55 * s, v * 55 * s), r1 = cellId[((v * 40 * s) & 255) << 8 | ((u * 40 * s) & 255)]; hh = (r1 - 0.5) * 0.03 + e * 0.02 + k * 0.02; q = k; gl = e < 0.1 ? 0.5 : 0; tn *= 0.75 + r1 * 0.5; break; }
        case 7: { const vn = tap(ridge, u * 46 * s, v * 30 * s), k = tap(fbm, u * 80 * s, v * 80 * s), rib = Math.abs(Math.sin(v * 21 * s)); hh = vn * 0.012 + (rib < 0.2 ? 0.01 : 0); q = vn * 0.9; tn *= 0.8 + k * 0.4; break; }
        case 8: { const k = tap(fbm, u * 42 * s, v * 42 * s), g = tap(ridge, u * 130 * s, v * 130 * s); hh = k * 0.02 - g * 0.006; q = k > 0.5 ? Math.min(1, (k - 0.5) * 4) : 0; sp1 *= 0.55 + tap(grain, u * 90 * s, v * 90 * s) * 0.9; break; }
        case 9: {
          const k = 13 * s; let su = u * k, sv = v * k, rw = Math.floor(su); if (rw & 1) sv += 0.5; let co = Math.floor(sv), fy = sv - co - 0.5, tt = su - rw + 1.9 * fy * fy; if (tt > 1) { tt -= 1; rw++; co += fy > 0 ? 1 : 0; fy = 0.5 - Math.abs(fy); }
          const barb = tap(fbm, u * 60 + Math.abs(fy) * 40, v * 420 * s); hh = tt * tt * 0.009 / s + barb * 0.012; q = grain[((rw * 57) & 255) << 8 | ((co * 31) & 255)] * 0.5 + barb * 0.5; tn *= (0.74 + 0.3 * Math.min(1, tt * 1.4)) * (0.7 + barb * 0.6); break; }
        case 10: { const e = tap(ridge, u * 24 * s, v * 120 * s), k = tap(fbm, u * 50 * s, v * 90 * s); hh = -e * 0.035 + k * 0.012; q = k * 0.6 + e * 0.6; tn *= 1.15 - e * 0.7; break; }
        case 11: { const k = tap(fbm, u * 60, v * 60), g = Math.sin(u * 95 * s + k * 9), e = tap(ridge, u * 40 * s, v * 200 * s); hh = g * 0.0028 + k * 0.012 - e * 0.008; q = 0.35 + g * 0.18 + (k - 0.5) + e * 0.3; tn *= 0.95 + g * 0.08; break; }
        case 12: {                                                           // eye: u, v are angles away from the pupil
          const d = Math.hypot(u, v), slit = m.slit ? Math.hypot(u * (m.slit > 0 ? 3.4 : 1), v * (m.slit > 0 ? 1 : 3.4)) : d;
          if (slit < m.pupil * (m.slit ? 1.9 : 1)) { R[p] = G[p] = L[p] = 0.002; } else if (d < m.iris) { const e = (d - m.pupil) / (m.iris - m.pupil), k = tap(fbm, Math.atan2(v, u) * 90, d * 30), i = (0.45 + k * 0.9) * (1 - 0.75 * e * e); R[p] = a[0] * i; G[p] = a[1] * i; L[p] = a[2] * i; } else { const i = 0.35; R[p] = c[0] * i; G[p] = c[1] * i; L[p] = c[2] * i; }
          S[p] = sp1; H[p] = 0; T[p] = m.lit && d < m.iris && slit > m.pupil ? m.lit : 0; continue; }
        case 13: gl = 1; break;
        case 14: { const e = Math.abs(v - 0.5), g = tap(grain, u * 30 + e * 60, (v < 0.5 ? 0 : 90) + (u * 90 - e * 40) * s), sh = e < 0.045; hh = sh ? 0.006 : g * 0.0025 - e * 0.006; q = sh ? -0.6 : g * 0.5 + (u > 0.72 ? (u - 0.72) * 2.4 : 0); tn *= sh ? 1.5 : 0.72 + g * 0.5; break; }
        default: { const k = tap(fbm, u * 60 * s, v * 60 * s), g = tap(grain, u * 160 * s, v * 160 * s), pn = tap(cell, u * 22 * s + 8, v * 22 * s); q = k > 0.48 ? Math.min(1, (k - 0.48) * 5) : 0; hh = q * 0.01 + g * 0.004 + (pn < 0.06 ? -0.02 : 0); sp1 *= 1 - q * 0.8; tn *= 0.75 + g * 0.35; }
      }
      q = q < 0 ? 0 : q > 1 ? 1 : q;
      let r0 = a[0] + (c[0] - a[0]) * q, g0 = a[1] + (c[1] - a[1]) * q, b0 = a[2] + (c[2] - a[2]) * q;
      if (m.under) { const e = Y[p] < 0.1 ? Math.min(1, (0.1 - Y[p]) * 1.3) : 0; r0 += (m.belly[0] - r0) * e; g0 += (m.belly[1] - g0) * e; b0 += (m.belly[2] - b0) * e; }
      if (m.mark) {
        const uu = u, vv = v, k = tap(fbm, uu * 50 + 17, vv * 50); let e = 0;
        if (m.mark === 1) { const g = Math.sin(uu * m.markF * 6.28 + k * 4.5); e = g > 0.25 ? Math.min(1, (g - 0.25) * 4) : 0; } else if (m.mark === 2) { const g = tap(fbm, uu * m.markF * 9 + 60, vv * m.markF * 9); e = g > 0.56 ? Math.min(1, (g - 0.56) * 9) : 0; } else if (m.mark === 4) { const g = tap(cell, uu * m.markF * 70 + 9, vv * m.markF * 50), d = Math.max(vv, uu); e = Math.max(d > 0.72 ? Math.min(1, (d - 0.72) * 5 + (k - 0.5)) : 0, Math.sin(uu * 17 + k * 6) > 0.75 && vv > 0.15 ? 0.75 : 0); if (g > 0.86) e = 0; } else { const g = tap(cell, uu * m.markF * 16, vv * m.markF * 16); e = g > 0.72 ? Math.min(1, (g - 0.72) * 6) : 0; if (m.lit) gl = Math.max(gl, e); }
        e *= m.markA; r0 += (m.c[0] - r0) * e; g0 += (m.c[1] - g0) * e; b0 += (m.c[2] - b0) * e;
      }
      R[p] = r0 * tn; G[p] = g0 * tn; L[p] = b0 * tn; S[p] = hair[p] ? sp1 * 0.5 : sp1; H[p] = hh * m.bump; T[p] = gl * m.lit;
    }
  }
  if (gx1 < gx0) return {rgba: new ImageData(w, h), glow: null, box: [0, 0, 0, 0], px};
  yield 5;

  // ---- Hollows and cast shadows, worked out on a small copy of the depth picture ----
  const step = Math.max(2, Math.round(w / 150)), lw = Math.ceil(w / step), lh = Math.ceil(h / step), low = new Float32Array(lw * lh), blur = new Float32Array(lw * lh), wt = new Float32Array(lw * lh), shade = new Float32Array(lw * lh), key = unit(light.key), cellW = step / px;
  for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) { const p = Math.min(h - 1, y * step + (step >> 1)) * w + Math.min(w - 1, x * step + (step >> 1)); low[y * lw + x] = id[p] ? Z[p] : -1e9; }
  const rad = Math.max(2, Math.round(0.11 / cellW));
  { const tmp = new Float32Array(lw * lh), tw = new Float32Array(lw * lh);
    for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) { let s = 0, c = 0; for (let i = -rad; i <= rad; i++) { const q = x + i; if (q < 0 || q >= lw) continue; const z = low[y * lw + q]; if (z > -1e8) { s += z; c++; } } tmp[y * lw + x] = s; tw[y * lw + x] = c; }
    for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) { let s = 0, c = 0; for (let i = -rad; i <= rad; i++) { const q = y + i; if (q < 0 || q >= lh) continue; s += tmp[q * lw + x]; c += tw[q * lw + x]; } blur[y * lw + x] = c ? s / c : 0; wt[y * lw + x] = c / ((rad * 2 + 1) ** 2); } }
  yield 6;
  const reach = 26, sxk = key[0] / Math.max(0.2, Math.hypot(key[0], key[1])), syk = -key[1] / Math.max(0.2, Math.hypot(key[0], key[1])), rise = key[2] / Math.max(0.2, Math.hypot(key[0], key[1])) * cellW;
  for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
    const z = low[y * lw + x]; if (z < -1e8) { shade[y * lw + x] = 1; continue; }
    let open = 1; for (let i = 1.5, k = 1; i < reach; i += 0.6 + i * 0.13, k++) { const xx = Math.round(x + sxk * i), yy = Math.round(y + syk * i); if (xx < 0 || yy < 0 || xx >= lw || yy >= lh) break; const d = low[yy * lw + xx] - (z + rise * i + 0.012); if (d > 0 && d < 0.9) { const o = 1 - Math.min(1, d / (0.03 + i * cellW * 0.22)); if (o < open) open = o; if (open <= 0) break; } }
    shade[y * lw + x] = open;
  }
  yield 7;

  // ---- Light ----
  const out = new ImageData(w, h), px4 = out.data, half = unit([key[0], key[1], key[2] + 1]), rim = unit(light.rim), kc = light.keyC, sk = light.sky, gr = light.ground, rc = light.rimC, fog = light.fog, fogAt = light.fogAt ?? 0.4, fogK = light.fogK ?? 0.7;
  const qw = Math.ceil(w / 6), qh = Math.ceil(h / 6), glow = new Float32Array(qw * qh * 3); let glowing = false; const relief = px * 0.5;
  const [plx, ply, plk] = light.pool || [0.5, 0.4, 0];
  for (let y = gy0; y <= gy1; y++) {
    if (y % 40 === 39) yield 8;
    const py2 = ((y / h - ply) * h / w) ** 2 * plk;
    for (let x = gx0, p = y * w + gx0; x <= gx1; x++, p++) {
      const no = id[p]; if (!no) continue;
      const m = mats[no]; let nx = X[p], ny = Y[p], nz = Q[p];
      if (!hair[p]) {
        const l = x > 0 && id[p - 1] === no && !hair[p - 1] ? H[p - 1] : H[p], r = x < w - 1 && id[p + 1] === no && !hair[p + 1] ? H[p + 1] : H[p], u = y > 0 && id[p - w] === no && !hair[p - w] ? H[p - w] : H[p], d = y < h - 1 && id[p + w] === no && !hair[p + w] ? H[p + w] : H[p];
        let gx = (r - l) * relief, gy = (d - u) * relief; gx = gx > 0.85 ? 0.85 : gx < -0.85 ? -0.85 : gx; gy = gy > 0.85 ? 0.85 : gy < -0.85 ? -0.85 : gy; nx -= gx; ny += gy;
      }
      let q = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1); nx *= q; ny *= q; nz *= q; if (nz < 0) nz = 0;
      // Smooth lookups of the small maps
      const lx = Math.min(lw - 1.001, Math.max(0, (x - (step >> 1)) / step)), ly = Math.min(lh - 1.001, Math.max(0, (y - (step >> 1)) / step)), xi = lx | 0, yi = ly | 0, fx = lx - xi, fy = ly - yi, k = yi * lw + xi, a00 = (1 - fx) * (1 - fy), a10 = fx * (1 - fy), a01 = (1 - fx) * fy, a11 = fx * fy;
      const sh = shade[k] * a00 + shade[k + 1] * a10 + shade[k + lw] * a01 + shade[k + lw + 1] * a11, bz = blur[k] * a00 + blur[k + 1] * a10 + blur[k + lw] * a01 + blur[k + lw + 1] * a11;
      const hol = bz - Z[p]; let ao = hol > 0 ? 1 - hol * 5 / (1 + hol * hol * 34) : 1 - hol * 3; ao = ao < 0.12 ? 0.12 : ao > 1.12 ? 1.12 : ao;
      const spot = plk ? 0.16 + 0.84 / (1 + ((x / w - plx) ** 2 * plk + py2) * 2.2) ** 2 : 1, nl = nx * key[0] + ny * key[1] + nz * key[2], wrap = m.trans ? 0.35 : 0.06, dif = nl > -wrap ? ((nl + wrap) / (1 + wrap)) * sh * spot * (0.45 + 0.55 * ao) : 0, back = m.trans && nl < 0.35 ? (0.35 - nl) * m.trans * 0.6 : 0;
      const edge = 1 - nz, e3 = edge * edge * edge, rl = nx * rim[0] + ny * rim[1] + nz * rim[2], rm = (rl > 0 ? rl : 0) * (0.25 + 1.5 * e3) * m.rim * ao, up = ny * 0.5 + 0.5;
      let nh = nx * half[0] + ny * half[1] + nz * half[2]; nh = nh > 0 ? nh : 0; const eye = m.kind === 12, spc = S[p] * (Math.pow(nh, eye ? 90 : m.gloss) * (eye ? 9 : 1 + m.gloss * 0.05) * (0.1 + 0.9 * sh) * spot * (nl > 0 || eye ? 1 : 0) + e3 * 0.35 * up);
      let r = R[p] * ((dif + back) * kc[0] + (gr[0] + (sk[0] - gr[0]) * up) * ao + rm * rc[0]) + spc * kc[0] * 0.5 + rm * rc[0] * 0.05, g = G[p] * ((dif + back) * kc[1] + (gr[1] + (sk[1] - gr[1]) * up) * ao + rm * rc[1]) + spc * kc[1] * 0.5 + rm * rc[1] * 0.05, bl = L[p] * ((dif + back) * kc[2] + (gr[2] + (sk[2] - gr[2]) * up) * ao + rm * rc[2]) + spc * kc[2] * 0.5 + rm * rc[2] * 0.05;
      const far = fogAt - Z[p]; if (far > 0) { const f0 = (1 - Math.exp(-far * 0.75)) * fogK; r += (fog[0] - r) * f0; g += (fog[1] - g) * f0; bl += (fog[2] - bl) * f0; }
      const gl = T[p]; if (gl > 0) { const c = m.kind === 12 ? m.a : m.glow, hotter = gl > 1 ? (gl - 1) * 0.22 : 0, r1 = c[0] * gl, g1 = c[1] * gl + hotter * c[0], b1 = c[2] * gl + hotter * 0.4 * c[0]; r += r1; g += g1; bl += b1; const at3 = (((y / 6) | 0) * qw + ((x / 6) | 0)) * 3; glow[at3] += r1; glow[at3 + 1] += g1; glow[at3 + 2] += b1; glowing = true; }
      const o = p * 4; px4[o] = film(r); px4[o + 1] = film(g); px4[o + 2] = film(bl); px4[o + 3] = 255;
    }
  }
  yield 9;
  // Soften stair-steps: the outline fades over a pixel, and inner steps in depth are averaged with their neighbours.
  for (let y = Math.max(1, gy0 - 1); y <= Math.min(h - 2, gy1 + 1); y++) for (let x = Math.max(1, gx0 - 1), p = y * w + x; x <= Math.min(w - 2, gx1 + 1); x++, p++) {
    const c = (id[p] ? 1 : 0), l = id[p - 1] ? 1 : 0, r = id[p + 1] ? 1 : 0, u = id[p - w] ? 1 : 0, d = id[p + w] ? 1 : 0, s = l + r + u + d;
    if (c) { if (s < 4) px4[p * 4 + 3] = 90 + 41 * s; else if (Math.abs(Z[p] * 2 - Z[p - 1] - Z[p + 1]) + Math.abs(Z[p] * 2 - Z[p - w] - Z[p + w]) > 0.09) for (let i = 0; i < 3; i++) { const o = p * 4 + i; px4[o] = (px4[o] * 4 + px4[o - 4] + px4[o + 4] + px4[o - w * 4] + px4[o + w * 4]) >> 3; } }
    else if (s > 1) { const o = p * 4; let rr = 0, gg = 0, bb = 0; for (const q of [l ? p - 1 : -1, r ? p + 1 : -1, u ? p - w : -1, d ? p + w : -1]) if (q >= 0) { rr += px4[q * 4]; gg += px4[q * 4 + 1]; bb += px4[q * 4 + 2]; } px4[o] = rr / s; px4[o + 1] = gg / s; px4[o + 2] = bb / s; px4[o + 3] = 38 * s; }
  }
  yield 10;
  const land = light.floor ? ground(form, light, {f, floor, cy, sy, cp, sp, D, px, ox, oy, w, h, key, fog, spot: [plx, ply, plk]}) : null;
  return {rgba: out, land, glow: glowing ? {data: glow, w: qw, h: qh} : null, box: [gx0, gy0, gx1, gy1], px, ground: oy - (cam(0, 0, 0)[1]) * px};
}
