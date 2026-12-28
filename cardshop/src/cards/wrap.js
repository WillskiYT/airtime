// A real foil wrapper: the relief of a filled, crimped bag as normals, and the light it throws back.
import {tables, tap} from './noise.js';
import {createRng} from '../core/rng.js';

export const CRIMP = 0.058;                                                  // height of each sealed end, as a share of the pack
const W = 224, H = 346, ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
let made = null;
// Normals as [x, y] pairs, y up, z implied. Built once.
export function relief() {
  if (made) return made;
  const t = tables(), rng = createRng(4177), z = new Float32Array(W * H), n = new Float32Array(W * H * 2), folds = [];
  // Folds start at the seals, where flat foil is forced round a full bag, and die out toward the middle.
  for (let i = 0; i < 34; i++) { const top = i % 2, u = 0.04 + rng() * 0.92, a = (0.5 - u) * 0.9 + (rng() - 0.5) * 0.7, l = 0.05 + rng() ** 2 * 0.24; folds.push([u, top ? CRIMP : 1 - CRIMP, Math.sin(a), (top ? 1 : -1) * Math.cos(a), l, 0.010 + rng() * 0.013, (rng() < 0.62 ? 1 : -0.8) * (0.006 + rng() * 0.010)]); }
  for (let i = 0; i < 12; i++) { const s = i % 2, v = 0.14 + rng() * 0.72; folds.push([s ? 0.005 : 0.995, v, s ? 1 : -1, (rng() - 0.5) * 0.9, 0.05 + rng() * 0.13, 0.014, (rng() - 0.35) * 0.010]); }
  for (let i = 0; i < 5; i++) folds.push([0.2 + rng() * 0.6, 0.2 + rng() * 0.6, rng() - 0.5, rng() - 0.5, 0.1 + rng() * 0.16, 0.012, (rng() - 0.5) * 0.006]);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / (W - 1), v = y / (H - 1), end = Math.min(v, 1 - v), full = ease((end - CRIMP) / 0.2), side = 1 - (u * 2 - 1) ** 2;
    let h = Math.pow(side, 0.62) * full * 0.10 + (tap(t.fbm, u * 26, v * 40) - 0.5) * 0.03 * full + (tap(t.ridge, u * 60 + 9, v * 90) - 0.3) * 0.004 * full;
    if (end < CRIMP) h += Math.sin(u * Math.PI * 2 * 41) * 0.0022 * ease(end / 0.006) * ease((CRIMP - end) / 0.006);
    for (const [a, b, dx, dy, l, w, d] of folds) { const px = u - a, py = (v - b) * 1.545, L = l * 1.545, m = Math.hypot(dx, dy) || 1, s = (px * dx + py * dy) / m; if (s < 0 || s > L) continue; const q = Math.abs(px * dy - py * dx) / m, ww = w * (1 + s / L); if (q < ww * 2.6) h += d * Math.max(0, 1 - q / (ww * 2.6)) ** 1.6 * (1 - s / L) * ease(s / 0.012); }
    z[y * W + x] = h;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const l = Math.max(0, x - 1), r = Math.min(W - 1, x + 1), u = Math.max(0, y - 1), d = Math.min(H - 1, y + 1), nx = -(z[y * W + r] - z[y * W + l]) / ((r - l) / W), ny = (z[d * W + x] - z[u * W + x]) / ((d - u) / H * 1.545), m = Math.sqrt(nx * nx + ny * ny + 1);
    n[(y * W + x) * 2] = nx / m; n[(y * W + x) * 2 + 1] = ny / m;
  }
  return made = {w: W, h: H, n};
}
// Lays shop light over a flat print, for wrappers that are only ever seen as pictures.
export function lightFoil(c, w, h, strength = 1) {
  const {n} = relief(), im = c.getImageData(0, 0, w, h), d = im.data;
  for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 4) {
    const i = (Math.min(H - 1, (y / h * H) | 0) * W + Math.min(W - 1, (x / w * W) | 0)) * 2, nx = n[i], ny = n[i + 1], nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    const lit = 0.34 + 0.82 * Math.max(0, nx * -0.42 + ny * 0.6 + nz * 0.68), a = (nx + 0.44 - ny * 0.25) / 0.10, b = (ny - 0.36 + nx * 0.2) / 0.085, e = (nx - 0.62) / 0.12, sp = (Math.exp(-a * a) * 0.55 + Math.exp(-b * b) * 0.42 + Math.exp(-e * e) * 0.22) * strength;
    for (let q = 0; q < 3; q++) { const v = d[o + q] * lit; d[o + q] = v + sp * (74 + v * 0.75); }
  }
  c.putImageData(im, 0, 0);
}
