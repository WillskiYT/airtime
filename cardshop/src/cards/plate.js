// The picture on a card: a lit figure in a misty place, finished like an oil study.
import {tables, tap} from './noise.js';
import {sculpt, film, lin, material} from './sculpt.js';
import {Form, smooth} from './form.js';
import {hash, createRng} from '../core/rng.js';
import {CREATURES} from './creatures.js';

export function makeCanvas(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }

// Least recently used canvases go first once the total pixel count passes the limit.
export function lru(maxPixels, size = (c) => c.width * c.height) {
  const map = new Map(); let total = 0;
  return {
    get(id) { const c = map.get(id); if (c) { map.delete(id); map.set(id, c); } return c; },
    set(id, c) { if (map.has(id)) total -= size(map.get(id)); map.delete(id); map.set(id, c); total += size(c); for (const [k, v] of map) { if (total <= maxPixels || map.size < 2) break; map.delete(k); total -= size(v); } return c; },
    clear() { map.clear(); total = 0; },
  };
}

// Air and light for each element: far air, near dark, light through the haze, rim light.
const AIR = {
  flare: ['#4a2a1c', '#0a0706', '#e08a4a', '#ff9a4a'], frost: ['#33454f', '#070a0d', '#b9cdd6', '#a8cfe6'], void: ['#2c2934', '#060508', '#a097b0', '#b7acd6'],
  bloom: ['#343c2c', '#070806', '#b5b58c', '#bfcb94'], pulse: ['#423a26', '#090806', '#d8c07a', '#ecd483'], ore: ['#404145', '#08080a', '#bdb6a8', '#c9cdd2'],
};
const UNDER = {columns: 'rock', ridge: 'rock', blades: 'ice', beams: 'deck', dunes: 'sand', deep: 'silt'};
const scale = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
function lights(el, mode, o = {}) {
  const [far, near, haze, rim] = (o.air || AIR[el]).map(lin);
  const fl = {floor: (o.env || {}).float ? null : (o.env || {}).ground || UNDER[(o.env || {}).land] || 'rock', floorC: [far[0] * 0.5 + 0.03, far[1] * 0.5 + 0.03, far[2] * 0.5 + 0.03]};
  if (mode === 'eclipse') return {...fl, floorC: [0.02, 0.012, 0.01], key: [0.35, 0.8, -0.35], keyC: [0.9, 0.42, 0.24], sky: [0.018, 0.012, 0.014], ground: [0.004, 0.002, 0.003], rim: [-0.62, 0.42, -0.45], rimC: [5.2, 1.5, 0.55], fog: [0.006, 0.002, 0.003], fogK: 0.5, far: lin('#2a0a08'), near: lin('#020102'), haze: lin('#e0481c')};
  if (mode === 'nova') return {...fl, floorC: scale(far, 1.1), key: o.key || [0.45, 0.7, 0.55], keyC: [4.6, 4.2, 3.7], sky: scale(haze, 0.42), ground: scale(far, 0.5), rim: [-0.7, 0.35, -0.4], rimC: scale(rim, 4), fog: scale(far, 1.5), fogK: 0.5, far: scale(far, 2.3), near: scale(near, 3), haze: scale(haze, 1.7)};
  return {...fl, key: o.key || [0.5, 0.74, 0.42], keyC: o.keyC || [3.5, 3.0, 2.4], sky: [far[0] * 0.3 + 0.022, far[1] * 0.3 + 0.026, far[2] * 0.3 + 0.034], ground: scale(far, 0.1), rim: [-0.78, 0.34, -0.38], rimC: scale(rim, el === 'void' ? 3.8 : 2.8), pool: o.pool || [0.6, 0.36, 2.6], fog: scale(far, 0.5), fogK: 0.72, far, near, haze};
}

// ---- Places. Drawn small and enlarged, so they sit behind the figure like something out of focus. ----
const ROW = (t, x, s, k = 1) => tap(t, x * 34 * k + s * 71, s * 13.7);
const lerpTop = (a, b, e) => (e > 0.999 ? b : a + (b - a) * e * 0.9);
const LAND = {                                                               // height of layer i at x, 0 = bottom, 1 = top
  ridge: (t, x, i, s) => 0.52 - i * 0.13 + (ROW(t.fbm, x, s + i * 3) - 0.5) * 0.62 + (ROW(t.ridge, x, s + i, 3) - 0.3) * 0.12,
  dunes: (t, x, i, s) => 0.4 - i * 0.1 + (ROW(t.fbm, x, s + i * 3, 0.35) - 0.5) * 0.4,
  columns: (t, x, i, s) => { const k = 5 + i * 2.2, c = Math.floor(x * k + i * 0.4), f = x * k + i * 0.4 - c, g = t.grain[((c * 7 + i * 53 + s * 11) & 255) + 512]; const e = Math.min(1, Math.min(f, Math.max(0, 0.4 + g * 0.45 - f)) * (7 - i)); return lerpTop(0.17 - i * 0.03, 0.24 + g * (0.98 - i * 0.16), e) + (ROW(t.fbm, x, i, 4) - 0.5) * 0.05; },
  blades: (t, x, i, s) => { let m = 0.2 - i * 0.03; const k = 4 + i; for (let j = -1; j < 2; j++) { const c = Math.floor(x * k) + j, g = t.grain[((c * 13 + i * 31 + s * 7) & 255) + 1024], h = 0.3 + g * 0.75 - i * 0.12, d = Math.abs(x * k - c - 0.5 - (g - 0.5) * 0.5); m = Math.max(m, h - d * (1.1 + g)); } return m; },
  beams: () => 0.16,
  open: () => -1, deep: (t, x, i, s) => 0.16 - i * 0.05 + (ROW(t.fbm, x, s + i, 0.6) - 0.5) * 0.24,
};
// Gantry work: posts, ties and braces, seen through haze.
function truss(x, y, i, s) {
  const k = 1.5 + i * 0.7, a = x * k + i * 0.37 + (s % 7) * 0.13, c = Math.floor(a), f = a - c, r = y * k * 0.9 + i * 0.21, g = r - Math.floor(r), post = Math.min(Math.abs(f - 0.12), Math.abs(f - 0.3)), tie = Math.abs(g - 0.5), brace = f > 0.12 && f < 0.3 ? Math.abs((f - 0.12) / 0.18 - (Math.floor(r * 3) & 1 ? 1 - (r * 3) % 1 : (r * 3) % 1)) * 0.18 : 1;
  return Math.max(0, Math.min(1, Math.max((0.022 - post) * 60, (0.02 - tie) * 50 * (c % 2 ? 1 : 0), (0.012 - brace) * 70)));
}
function place(w, h, env, L, seed) {
  const t = tables(), lw = 150, lh = Math.max(8, Math.round(lw * h / w)), cv = makeCanvas(lw, lh), c = cv.getContext('2d', {willReadFrequently: true}), im = c.createImageData(lw, lh), d = im.data, land = LAND[env.land] || LAND.dunes, asp = h / w, [gx, gy] = env.sun || [0.62, 0.3], s = seed % 97;
  const {far, near, haze} = L, tops = new Float32Array(lw * 3); for (let i = 0; i < 3; i++) for (let x = 0; x < lw; x++) tops[i * lw + x] = land(t, x / lw, i, s);
  const orb = env.orb, amount = env.haze ?? 1;
  for (let y = 0, o = 0; y < lh; y++) for (let x = 0; x < lw; x++, o += 4) {
    const u = x / lw, v = y / lh * asp, dx = u - gx, dy = v - gy * asp, r = Math.sqrt(dx * dx + dy * dy), fog = tap(t.fbm, u * 62 + s, v * 80 + s * 3), wisp = tap(t.fbm, u * 130 - v * 26, v * 260 + s);
    let g = Math.exp(-r * r * 6.5) * (0.55 + fog * 0.75) * amount, k = 0.34 + fog * 0.75 - v * 0.12, cr = near[0] + far[0] * k + haze[0] * g * 0.34, cg = near[1] + far[1] * k + haze[1] * g * 0.34, cb = near[2] + far[2] * k + haze[2] * g * 0.34;
    if (orb) { const ox = u - orb[0], oy = v - orb[1] * asp, R = orb[2], q = Math.sqrt(ox * ox + oy * oy) / R; if (q < 1.02) { const nz = Math.sqrt(Math.max(0, 1 - q * q)), lit = Math.max(0, (-ox * 0.75 - oy * 0.62) / R + nz * 0.12), tex = 0.55 + tap(t.fbm, ox / R * 40 / (0.4 + nz), oy / R * 40 / (0.4 + nz) + s * 5) * 0.8, a = Math.min(1, (1.02 - q) * lw * R * 0.5), m = (0.02 + lit * 1.05) * tex; cr += (haze[0] * m * 0.75 + far[0] * 0.25 - cr) * a; cg += (haze[1] * m * 0.75 + far[1] * 0.25 - cg) * a; cb += (haze[2] * m * 0.75 + far[2] * 0.25 - cb) * a; } }
    if (env.ring) { const q = Math.abs(v - asp * 0.42 - (u - 0.5) * -0.36), e = Math.exp(-q * q * 90) * (0.35 + tap(t.fbm, u * 20 + 9, (v + u * 0.36) * 700) * 0.9); cr += haze[0] * e * 0.22; cg += haze[1] * e * 0.22; cb += haze[2] * e * 0.22; }
    for (let i = 0; i < 3; i++) {
      const top = tops[i * lw + x]; let a = Math.min(1, Math.max(0, (top - (1 - y / lh)) * lh * 0.4 + 0.5)); if (env.land === 'beams') a = Math.max(a, truss(u, v, i, s) * 0.85); if (a <= 0) continue; a *= 0.62 + 0.16 * i;
      const deep = (i + 1) / 3 * (0.6 + 0.4 * Math.min(1, (y / lh) * 1.6)), lift = Math.max(0, 1 - ((top - (1 - y / lh)) * 2.4)), m = (1 - deep) * 0.8 + 0.1, tex = 0.65 + wisp * 0.7, e = Math.exp(-((top - 1 + y / lh) ** 2) * 900) * 0.25 * (1 - deep * 0.6);
      const r1 = (far[0] * m + near[0] + haze[0] * (g * 0.12 * lift + e * 0.3)) * tex, g1 = (far[1] * m + near[1] + haze[1] * (g * 0.12 * lift + e * 0.3)) * tex, b1 = (far[2] * m + near[2] + haze[2] * (g * 0.12 * lift + e * 0.3)) * tex;
      cr += (r1 - cr) * a; cg += (g1 - cg) * a; cb += (b1 - cb) * a;
    }
    const vig = 1 - Math.min(0.75, ((u - 0.5) ** 2 * 1.5 + (y / lh - 0.45) ** 2 * 1.35) * 1.5); d[o] = film(cr * vig); d[o + 1] = film(cg * vig); d[o + 2] = film(cb * vig); d[o + 3] = 255;
  }
  c.putImageData(im, 0, 0);
  return cv;
}
// Low mist in front of the figure, thicker at the foot of the picture.
function mist(L, seed, amount) {
  const t = tables(), w = 96, h = 96, cv = makeCanvas(w, h), c = cv.getContext('2d', {willReadFrequently: true}), im = c.createImageData(w, h), d = im.data, s = seed % 89;
  const r = film(L.far[0] * 0.75 + L.haze[0] * 0.05), g = film(L.far[1] * 0.75 + L.haze[1] * 0.05), b = film(L.far[2] * 0.75 + L.haze[2] * 0.05);
  for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 4) { const v = y / h, f = tap(t.fbm, x * 0.9 + s * 3, y * 1.8 + s), a = smooth(0.62, 1.02, v + (f - 0.5) * 0.35) * amount, k = 1 - smooth(0.8, 1.05, v) * 0.6; d[o] = r * k; d[o + 1] = g * k; d[o + 2] = b * k; d[o + 3] = 255 * a; }
  c.putImageData(im, 0, 0); return cv;
}
// Bristle and canvas marks shared by every plate.
let strokes = null;
function brushwork() {
  if (strokes) return strokes;
  const t = tables(), n = 256, cv = makeCanvas(n, n), c = cv.getContext('2d', {willReadFrequently: true}), im = c.createImageData(n, n), d = im.data;
  for (let y = 0, o = 0; y < n; y++) for (let x = 0; x < n; x++, o += 4) { const q = tap(t.fbm, x * 0.25 + 40, y * 0.25), a = q > 0.5 ? tap(t.fbm, x * 0.5, y * 3) : tap(t.fbm, x * 2 + y, y), b = tap(t.fbm, x, y), wv = ((x & 3) === 0 ? -5 : 0) + ((y & 3) === 0 ? -5 : 0), v = 126 + (a - 0.5) * 40 + (b - 0.5) * 34 + wv + (t.grain[y * 256 + x] - 0.5) * 34; d[o] = d[o + 1] = d[o + 2] = v; d[o + 3] = 255; }
  c.putImageData(im, 0, 0); return strokes = cv;
}

// Only the place, until the animal has been drawn.
const UNCHARTED = (f) => { f.blob([0, -0.5, 0], [0.01, 0.01, 0.01], {mat: material('rock', {})}); return {view: {focus: [0, 0.3, 0]}, env: {land: 'ridge'}}; };
// Build order matters: the form uses shared arrays, so it is always sculpted straight after it is built.
export function* paint(species, w, h, mode = 'std') {
  const seed = hash(`${species.id}:plate`), rng = createRng(seed); for (let i = 0; i < 3; i++) rng();
  const f = new Form(species.id), build = CREATURES[species.line] || UNCHARTED, spec = build(f, species.phase) || {}, L = lights(species.element, mode, spec), env = spec.env || {}, tall = h / w > 1.15;
  yield;
  const view = {...(spec.view || {})};
  if (L.floor && !view.focus && !view.at?.[1]) view.at = [view.at?.[0] || 0, -0.02];
  if (tall) view.at = [(view.at?.[0] || 0), (view.at?.[1] || 0) - 0.12], view.zoom = (view.zoom || 1) * (view.focus ? 0.78 * w / h * 1.45 : 1.08);
  const run = sculpt(f, view, L, w, h); let fig, r; while (!(r = run.next()).done) yield; fig = r.value;
  const out = makeCanvas(w, h), c = out.getContext('2d', {willReadFrequently: true}), top = makeCanvas(w, h), tc = top.getContext('2d', {willReadFrequently: true}); c.imageSmoothingQuality = 'high';
  c.drawImage(place(w, h, env, L, seed), 0, 0, w, h); yield;
  if (env.stars !== 0) for (let i = 0, n = Math.round((env.stars ?? 40) * (tall ? 1.6 : 1)); i < n; i++) { const s = rng() ** 4, x = rng() * w, y = rng() ** 1.3 * h * 0.8, q = (0.5 + s * 1.3) * w / 420; c.globalAlpha = 0.25 + s * 0.6; c.fillStyle = '#efe9dc'; c.beginPath(); c.arc(x, y, Math.max(0.4, q), 0, 7); c.fill(); }
  c.globalAlpha = 1; tc.putImageData(fig.rgba, 0, 0);
  if (fig.land) { const gc = makeCanvas(fig.land.width, fig.land.height); gc.getContext('2d', {willReadFrequently: true}).putImageData(fig.land, 0, 0); c.drawImage(gc, 0, 0, fig.land.width * 2, fig.land.height * 2); }
  c.drawImage(top, 0, 0);
  if (fig.glow) {                                                            // light spilling from anything that shines
    const {data, w: gw, h: gh} = fig.glow, cv = makeCanvas(gw, gh), g = cv.getContext('2d', {willReadFrequently: true}), im = g.createImageData(gw, gh); let a = data;
    for (const rad of [2, 3, 5]) for (const [sx, sy] of [[1, 0], [0, 1]]) { const b = new Float32Array(a.length); for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) for (let q = 0; q < 3; q++) { let s = 0; for (let i = -rad; i <= rad; i++) { const xx = x + i * sx, yy = y + i * sy; if (xx >= 0 && yy >= 0 && xx < gw && yy < gh) s += a[(yy * gw + xx) * 3 + q]; } b[(y * gw + x) * 3 + q] = s / (rad * 2 + 1); } a = b; }
    const k = (spec.bloom ?? 1) * 0.11 * (150 / fig.px + 0.35); for (let i = 0; i < gw * gh; i++) { const e = (a[i * 3] + a[i * 3 + 1] + a[i * 3 + 2]) * k, o = k * e / (e + 0.03); for (let q = 0; q < 3; q++) im.data[i * 4 + q] = film(a[i * 3 + q] * o); im.data[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0); c.globalCompositeOperation = 'screen'; c.drawImage(cv, 0, 0, gw * 6, gh * 6); c.globalCompositeOperation = 'source-over';
  }
  yield;
  if (mode !== 'eclipse') c.drawImage(mist(L, seed, (env.mist ?? (L.floor ? 0.45 : 0.85))), 0, h * (tall ? 0.02 : 0), w, h);
  for (let i = 0; i < (env.motes ?? 26); i++) { const s = rng() ** 3; c.globalAlpha = 0.1 + rng() * 0.3; c.fillStyle = `rgb(${film(L.haze[0])},${film(L.haze[1])},${film(L.haze[2])})`; c.beginPath(); c.arc(rng() * w, rng() * h, (0.5 + s * 1.8) * w / 420, 0, 7); c.fill(); }
  c.globalAlpha = 0.55; c.globalCompositeOperation = 'soft-light'; const k = Math.max(0.5, w / 420), br = brushwork(); c.save(); c.scale(k, k); c.fillStyle = c.createPattern(br, 'repeat'); c.fillRect(0, 0, w / k, h / k); c.restore(); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  return {canvas: out, figure: top, width: w, height: h};
}

const done = lru(5e6, (p) => p.width * p.height * 2), plateId = (s, w, h, mode) => `${s.id}|${w}|${h}|${mode}`;
// One job at a time: every sculpted picture shares the same buffers, so whoever starts last owns them and the others begin again.
export const desk = {owner: null};
let busy = null;
export function plate(species, w, h, mode = 'std') {
  w = Math.max(8, Math.round(w)); h = Math.max(8, Math.round(h));
  const id = plateId(species, w, h, mode), hit = done.get(id); if (hit) return hit;
  let run = busy?.id === id && desk.owner === busy ? busy.run : paint(species, w, h, mode), r; busy = desk.owner = null;
  while (!(r = run.next()).done);
  return done.set(id, r.value);
}
// Works on a plate for at most `ms`. Returns true once it is ready to use without a wait.
export function preparePlate(species, w, h, mode = 'std', ms = 6) {
  w = Math.max(8, Math.round(w)); h = Math.max(8, Math.round(h));
  const id = plateId(species, w, h, mode); if (done.get(id)) return true;
  if (busy?.id !== id || desk.owner !== busy) desk.owner = busy = {id, run: paint(species, w, h, mode)};
  for (const end = performance.now() + ms; performance.now() < end;) { const r = busy.run.next(); if (r.done) { busy = desk.owner = null; done.set(id, r.value); return true; } }
  return false;
}
