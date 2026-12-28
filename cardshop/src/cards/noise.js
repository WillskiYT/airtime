// Tiling noise tables. Every texture on a creature reads from these, so one card costs lookups instead of maths.
import {createRng} from '../core/rng.js';

export const SIZE = 256;
const M = SIZE - 1;
// Bilinear read of a 256 x 256 tile at any position, in texels.
export function tap(t, x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, a = (yi & M) << 8, b = ((yi + 1) & M) << 8, i = xi & M, j = (xi + 1) & M;
  const p = t[a | i], q = t[a | j], r = t[b | i], s = t[b | j];
  return p + (q - p) * fx + (r - p) * fy + (p - q - r + s) * fx * fy;
}
let T = null;
// fbm: cloudy, 0 to 1. ridge: creased, 0 to 1. grain: white noise. cell: distance to a cell's edge, 0 to 1. id: one random value per cell.
export function tables() {
  if (T) return T;
  const rng = createRng(90210), n = SIZE * SIZE, grain = new Float32Array(n), fbm = new Float32Array(n), ridge = new Float32Array(n), cell = new Float32Array(n), id = new Float32Array(n);
  for (let i = 0; i < n; i++) grain[i] = rng();
  let amp = 0.5, sum = 0;
  for (let o = 0, f = 8; o < 5; o++, f *= 2, amp *= 0.5) {
    const k = f / SIZE, w = f - 1, ox = o * 37, oy = o * 91; sum += amp;
    for (let y = 0; y < SIZE; y++) {
      const v = y * k, yi = v | 0; let fy = v - yi; fy = fy * fy * (3 - 2 * fy);
      const a = (((yi & w) + oy) & M) << 8, b = ((((yi + 1) & w) + oy) & M) << 8;
      for (let x = 0; x < SIZE; x++) {
        const u = x * k, xi = u | 0; let fx = u - xi; fx = fx * fx * (3 - 2 * fx);
        const i = ((xi & w) + ox) & M, j = (((xi + 1) & w) + ox) & M, p = grain[a | i], q = grain[a | j], r = grain[b | i], s = grain[b | j];
        const e = p + (q - p) * fx + (r - p) * fy + (p - q - r + s) * fx * fy, at = y * SIZE + x;
        fbm[at] += e * amp; ridge[at] += (1 - Math.abs(e * 2 - 1)) * amp;
      }
    }
  }
  for (let i = 0; i < n; i++) { fbm[i] = Math.max(0, Math.min(1, (fbm[i] / sum - 0.5) * 1.7 + 0.5)); ridge[i] = ridge[i] / sum; ridge[i] *= ridge[i]; }
  const G = 16, S = SIZE / G, px = new Float32Array(G * G), py = new Float32Array(G * G);
  for (let i = 0; i < G * G; i++) { px[i] = rng(); py[i] = rng(); }
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const cx = (x / S) | 0, cy = (y / S) | 0; let d1 = 9, d2 = 9, best = 0;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
      const k = ((cy + j) & (G - 1)) * G + ((cx + i) & (G - 1)), dx = cx + i + px[k] - x / S, dy = cy + j + py[k] - y / S, d = dx * dx + dy * dy;
      if (d < d1) { d2 = d1; d1 = d; best = k; } else if (d < d2) d2 = d;
    }
    cell[y * SIZE + x] = Math.min(1, (Math.sqrt(d2) - Math.sqrt(d1)) * 1.5); id[y * SIZE + x] = px[best];
  }
  return T = {grain, fbm, ridge, cell, id};
}
