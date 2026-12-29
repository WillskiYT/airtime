// A real foil wrapper: a flat printed bag between two bare silver seals, its relief as normals, and the light it throws back.
import {tables, tap} from './noise.js';
import {createRng} from '../core/rng.js';

export const HEAD = 0.15, FOOT = 0.07;                                      // height of the sealed ends, as a share of the pack
export const HOLE = {y: 0.082, w: 0.105, h: 0.013};                         // the hang hole: middle from the top, half width, half height
const W = 224, H = 346, ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
let made = null;
// Normals as [x, y] pairs, y up, z implied. Built once.
export function relief() {
  if (made) return made;
  const t = tables(), rng = createRng(4177), z = new Float32Array(W * H), n = new Float32Array(W * H * 2), folds = [];
  // Folds start at the seals, where flat foil is forced round the cards, and die out quickly.
  for (let i = 0; i < 34; i++) { const top = i % 2, u = 0.04 + rng() * 0.92, a = (0.5 - u) * 0.9 + (rng() - 0.5) * 0.7, l = 0.03 + rng() ** 2 * 0.14; folds.push([u, top ? HEAD : 1 - FOOT, Math.sin(a), (top ? 1 : -1) * Math.cos(a), l, 0.008 + rng() * 0.010, (rng() < 0.62 ? 1 : -0.8) * (0.003 + rng() * 0.006)]); }
  for (let i = 0; i < 12; i++) { const s = i % 2, v = 0.2 + rng() * 0.68; folds.push([s ? 0.005 : 0.995, v, s ? 1 : -1, (rng() - 0.5) * 0.9, 0.05 + rng() * 0.13, 0.014, (rng() - 0.35) * 0.007]); }
  for (let i = 0; i < 5; i++) folds.push([0.2 + rng() * 0.6, 0.2 + rng() * 0.6, rng() - 0.5, rng() - 0.5, 0.1 + rng() * 0.16, 0.012, (rng() - 0.5) * 0.006]);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / (W - 1), v = y / (H - 1), end = Math.min(v - HEAD, 1 - FOOT - v), full = ease(end / 0.05), side = Math.min(1, (1 - Math.abs(u * 2 - 1)) / 0.16);
    let h = ease(side) * full * 0.016 + (tap(t.fbm, u * 26, v * 40) - 0.5) * 0.03 * full + (tap(t.ridge, u * 60 + 9, v * 90) - 0.3) * 0.004 * full;
    // The bare foil round the hang hole is crumpled from the punch; the ribs of the seals are finer than this grid and are drawn.
    if (v < HEAD) { const q = Math.hypot((u - 0.5) / 0.2, (v - HOLE.y) / 0.055); h += (tap(t.ridge, u * 74, v * 110) - 0.3) * 0.030 * ease(1.35 - q); }
    for (const [a, b, dx, dy, l, w, d] of folds) { const px = u - a, py = (v - b) * 1.545, L = l * 1.545, m = Math.hypot(dx, dy) || 1, s = (px * dx + py * dy) / m; if (s < 0 || s > L) continue; const q = Math.abs(px * dy - py * dx) / m, ww = w * (1 + s / L); if (q < ww * 2.6) h += d * Math.max(0, 1 - q / (ww * 2.6)) ** 1.6 * (1 - s / L) * ease(s / 0.012); }
    z[y * W + x] = h;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const l = Math.max(0, x - 1), r = Math.min(W - 1, x + 1), u = Math.max(0, y - 1), d = Math.min(H - 1, y + 1), nx = -(z[y * W + r] - z[y * W + l]) / ((r - l) / W), ny = (z[d * W + x] - z[u * W + x]) / ((d - u) / H * 1.545), m = Math.sqrt(nx * nx + ny * ny + 1);
    n[(y * W + x) * 2] = nx / m; n[(y * W + x) * 2 + 1] = ny / m;
  }
  return made = {w: W, h: H, n};
}
// The hang hole: a slot with a rounded bump on top, the shape every peg hook fits.
export function holePath(c, w, h) {
  const x = w / 2, y = HOLE.y * h, a = HOLE.w * w, b = HOLE.h * h, r = a * 0.42;
  c.beginPath(); c.moveTo(x - a + b, y + b); c.arc(x - a + b, y, b, Math.PI / 2, Math.PI * 1.5); c.lineTo(x - r, y - b); c.quadraticCurveTo(x - r * 0.8, y - b * 2.5, x, y - b * 2.5); c.quadraticCurveTo(x + r * 0.8, y - b * 2.5, x + r, y - b); c.lineTo(x + a - b, y - b); c.arc(x + a - b, y, b, -Math.PI / 2, Math.PI / 2); c.closePath();
}
// Bare metal ends with their pressed ribs, over any print. `flat` keeps them even, for foil that is lit for real.
export const RIBS = 17;                                                      // on the head; the foot has as many as fit at the same pitch
export function paintSeals(c, w, h, flat = false) {
  const pitch = HEAD * h / RIBS, rng = createRng(911);
  for (const [y0, y1] of [[0, HEAD * h], [h - FOOT * h, h]]) {
    c.fillStyle = flat ? '#82858b' : '#b9bcc1'; c.fillRect(0, y0, w, y1 - y0);
    if (!flat) { const g = c.createLinearGradient(0, 0, w, 0); [[0, '#7d8187'], [0.07, '#eceef0'], [0.2, '#c3c6ca'], [0.36, '#777b81'], [0.52, '#5d6167'], [0.68, '#a5a9ae'], [0.83, '#f4f5f6'], [0.94, '#c0c3c7'], [1, '#6e7278']].forEach(([a, b]) => g.addColorStop(a, b)); c.fillStyle = g; c.fillRect(0, y0, w, y1 - y0); }
    for (let y = y0, i = 0; y < y1 - 0.01; y += pitch, i++) {
      const g = c.createLinearGradient(0, y, 0, y + pitch), k = flat ? 0.5 : 0.8 + rng() * 0.35; g.addColorStop(0, `rgba(255,255,255,${0.5 * k})`); g.addColorStop(0.45, 'rgba(255,255,255,0)'); g.addColorStop(0.55, 'rgba(18,20,24,0)'); g.addColorStop(1, `rgba(18,20,24,${0.62 * k})`);
      c.fillStyle = g; c.fillRect(0, y, w, Math.min(pitch, y1 - y));
    }
  }
  // Crumpled foil round the punch, then the hole itself.
  c.save(); c.beginPath(); c.rect(0, 0, w, HEAD * h); c.clip(); c.translate(w / 2, HOLE.y * h);
  for (let i = 0; i < 80; i++) { const a = rng() * 6.283, d = 0.5 + rng() * 0.6, x = Math.cos(a) * d * w * 0.17, y = Math.sin(a) * d * h * 0.048, s = w * (0.010 + rng() * 0.022), l = rng(); c.fillStyle = l < 0.45 ? `rgba(30,32,36,${flat ? 0.2 : 0.4})` : `rgba(${l > 0.85 ? '255,255,255' : '150,154,160'},${flat ? 0.3 : 0.5})`; c.beginPath(); for (let q = 0; q < 4; q++) { const b = a + q * 1.57 + rng() * 0.9, e = s * (0.4 + rng() * 0.9); c.lineTo(x + Math.cos(b) * e, y + Math.sin(b) * e * 0.7); } c.closePath(); c.fill(); }
  c.restore(); holePath(c, w, h); c.fillStyle = '#0b0c0e'; c.fill(); c.strokeStyle = 'rgba(240,242,244,.75)'; c.lineWidth = Math.max(0.6, w * 0.004); c.stroke();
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
