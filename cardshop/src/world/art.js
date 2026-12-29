// Every texture in the world is painted here at start-up. Shapes, signs and patterns are our own.
import * as THREE from 'three';
import {PRODUCTS, PRODUCT} from '../data/products.js';
import {SET} from '../data/sets.js';

const FONT = '"Unbounded","Red Hat Text",system-ui,sans-serif', TEXT = '"Red Hat Text",system-ui,sans-serif';
export const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
export function texture(cv, {srgb = true, repeat = false, aniso = 4, mip = true} = {}) {
  const t = new THREE.CanvasTexture(cv);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  if (!mip) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; }
  return t;
}
const mix = (a, b, t) => { const x = new THREE.Color(a).convertLinearToSRGB(), y = new THREE.Color(b).convertLinearToSRGB(); return `rgb(${[x.r + (y.r - x.r) * t, x.g + (y.g - x.g) * t, x.b + (y.b - x.b) * t].map((v) => Math.round(v * 255))})`; };
export const shadeHex = (a, t) => mix(a, t < 0 ? '#0d1b2a' : '#ffffff', Math.abs(t));
const lum = (hex) => { const c = new THREE.Color(hex); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; };
const on = (hex) => (lum(hex) > 0.32 ? '#0d1b2a' : '#f6efe2');
function rng(seed) { let s = seed | 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// Drawing helpers ----------------------------------------------------------------------------------
const circle = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, Math.max(0, r), 0, 7); g.fill(); };
const ring = (g, x, y, rx, ry, rot, w, c) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, 7); g.stroke(); };
const poly = (g, pts, c) => { g.fillStyle = c; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
const round = (g, x, y, w, h, r, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
const spark = (g, x, y, r, c, k = 0.28) => { const p = []; for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? r * k : r; p.push([x + Math.sin(a) * q, y - Math.cos(a) * q]); } poly(g, p, c); };
const wave = (g, x, y, w, amp, n, h, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(x, y); for (let i = 0; i <= 48; i++) g.lineTo(x + w * i / 48, y + Math.sin(i / 48 * n * Math.PI * 2) * amp); g.lineTo(x + w, y + h); g.lineTo(x, y + h); g.closePath(); g.fill(); };
export function fitText(g, text, x, y, maxW, size, {color = '#0d1b2a', font = FONT, weight = 700, lines = 1, align = 'center', lead = 1.08} = {}) {
  g.fillStyle = color; g.textAlign = align; g.textBaseline = 'middle';
  let rows = [text], s = size;
  for (; s > 6; s *= 0.93) {
    g.font = `${weight} ${s}px ${font}`;
    rows = [''];
    for (const word of text.split(' ')) { const t = rows.at(-1) ? `${rows.at(-1)} ${word}` : word; if (g.measureText(t).width <= maxW || !rows.at(-1)) rows[rows.length - 1] = t; else rows.push(word); }
    if (rows.length <= lines && rows.every((r) => g.measureText(r).width <= maxW)) break;
  }
  rows.forEach((r, i) => g.fillText(r, x, y + (i - (rows.length - 1) / 2) * s * lead));
  return s;
}

// Printed scenes: soft light, haze and shaded bodies, so boxes read as photographs of print instead of flat shapes.
const glowAt = (g, x, y, r, c, a = 1) => { const q = g.createRadialGradient(x, y, 0, x, y, r), [R, G, B] = parse(c); q.addColorStop(0, `rgba(${R},${G},${B},${a})`); q.addColorStop(0.45, `rgba(${R},${G},${B},${a * 0.35})`); q.addColorStop(1, `rgba(${R},${G},${B},0)`); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
const parse = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const fade = (g, x0, y0, x1, y1, ...stops) => { const q = g.createLinearGradient(x0, y0, x1, y1); stops.forEach((c, i) => q.addColorStop(i / (stops.length - 1), c)); return q; };
function deep(g, w, h, [a, b, d], seed = 1, haze = 1) {                        // open space with lit gas
  const r = rng(seed), m = Math.max(w, h); g.fillStyle = fade(g, 0, 0, w * 0.4, h, mix(d, '#000000', 0.55), mix(d, '#000000', 0.2), '#050608'); g.fillRect(0, 0, w, h);
  g.save(); g.globalCompositeOperation = 'screen'; for (let i = 0; i < 26; i++) { const t = r(), x = w * (t * 1.2 - 0.1), y = h * (0.75 - t * 0.5 + (r() - 0.5) * 0.45); glowAt(g, x, y, m * (0.08 + r() * 0.26), i % 3 ? a : b, 0.16 * haze * (0.4 + r())); } g.restore();
  g.save(); g.globalCompositeOperation = 'multiply'; for (let i = 0; i < 9; i++) glowAt(g, w * r(), h * r(), m * (0.1 + r() * 0.2), '#101014', 0.5); g.restore();
  for (let i = 0; i < 90; i++) { const q = r() ** 6; g.fillStyle = `rgba(255,250,240,${0.25 + r() * 0.6})`; g.beginPath(); g.arc(w * r(), h * r(), m * (0.0008 + q * 0.004), 0, 7); g.fill(); }
}
function globe(g, x, y, r, c, {lit = -0.7, rings = null, seed = 3, dark = 0.94} = {}) {      // a shaded planet, lit from the angle `lit`
  const q = rng(seed), lx = Math.cos(lit), ly = Math.sin(lit), band = (front) => { if (!rings) return; g.save(); g.translate(x, y); g.rotate(-0.32); g.scale(1, 0.26); for (let i = 0; i < 9; i++) { g.strokeStyle = mix(rings, '#0a0a0c', i % 3 === 1 ? 0.7 : 0.15 + i * 0.05); g.globalAlpha = 0.85; g.lineWidth = r * 0.075; g.beginPath(); g.arc(0, 0, r * (1.38 + i * 0.085), front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2); g.stroke(); } g.restore(); };
  band(false); glowAt(g, x + lx * r * 0.2, y + ly * r * 0.2, r * 1.5, c, 0.35);
  g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.clip(); g.fillStyle = c; g.fillRect(x - r, y - r, r * 2, r * 2);
  g.translate(x, y); g.rotate(-0.3); for (let i = 0; i < 22; i++) { const Y = (i / 11 - 1) * r; g.globalAlpha = 0.12 + q() * 0.3; g.fillStyle = q() > 0.5 ? mix(c, '#ffffff', 0.45) : mix(c, '#000000', 0.5); g.beginPath(); g.ellipse(0, Y, r * 1.1, r * (0.02 + q() * 0.06), 0, 0, 7); g.fill(); } g.rotate(0.3); g.translate(-x, -y); g.globalAlpha = 1;
  const s = g.createRadialGradient(x + lx * r * 0.75, y + ly * r * 0.75, r * 0.15, x + lx * r * 0.4, y + ly * r * 0.4, r * 1.55); s.addColorStop(0, 'rgba(255,250,235,.35)'); s.addColorStop(0.3, 'rgba(0,0,0,0)'); s.addColorStop(0.85, `rgba(3,4,8,${dark})`); s.addColorStop(1, `rgba(3,4,8,${dark})`); g.fillStyle = s; g.fillRect(x - r, y - r, r * 2, r * 2); g.restore(); band(true);
}
// Setting for each card set, used behind packs and wherever pack art is not supplied.
const SCENE = {
  dawn(g, w, h, c) { deep(g, w, h, c, 4, 1.2); glowAt(g, w * 0.5, h * 0.8, h * 0.75, c[1], 0.95); globe(g, w * 0.5, h * 1.62, h * 0.98, '#6a2f22', {lit: -1.57, dark: 0.97}); glowAt(g, w * 0.5, h * 0.645, h * 0.22, '#fff2d0', 0.95); },
  rings(g, w, h, c) { deep(g, w, h, c, 11); globe(g, w * 0.62, h * 0.4, Math.min(w, h) * 0.24, '#7fae9f', {rings: '#cfe0c8', lit: -2.4}); },
  abyss(g, w, h, c) { deep(g, w, h, c, 21, 0.8); const r = Math.min(w, h) * 0.26; glowAt(g, w * 0.5, h * 0.45, r * 2.6, c[1], 0.8); g.fillStyle = '#020309'; g.beginPath(); g.arc(w * 0.5, h * 0.45, r, 0, 7); g.fill(); g.strokeStyle = '#dff1ff'; g.lineWidth = r * 0.03; g.stroke(); },
  fall(g, w, h, c) { deep(g, w, h, c, 31, 1.3); g.lineCap = 'round'; for (const [x, y, l] of [[0.86, 0.1, 0.62], [0.55, 0.04, 0.36], [0.98, 0.38, 0.4], [0.35, 0.12, 0.2]]) { const X = w * x, Y = h * y, L = h * l; g.strokeStyle = fade(g, X, Y, X - L * 0.7, Y + L, 'rgba(255,220,190,0)', 'rgba(255,235,215,.95)'); g.lineWidth = Math.min(w, h) * 0.014; g.beginPath(); g.moveTo(X, Y); g.lineTo(X - L * 0.7, Y + L); g.stroke(); glowAt(g, X - L * 0.7, Y + L, h * 0.09, '#ffe3c4', 0.9); } },
};
const grainy = (g, w, h, k = 0.05, seed = 8) => { const r = rng(seed); g.save(); g.globalAlpha = k; for (let i = 0; i < 900; i++) { g.fillStyle = i % 2 ? '#000' : '#fff'; g.fillRect(r() * w, r() * h, w * 0.012, w * 0.012); } g.restore(); };
const foil = (g, x0, y0, x1, y1) => fade(g, x0, y0, x1, y1, '#8d6a34', '#f3dca4', '#b48a45', '#fbeec4', '#9a743a');
function emblem(g, x, y, r, style, k = 1) {                                    // our compass mark, stamped or embossed
  g.save(); g.strokeStyle = g.fillStyle = style; g.lineWidth = r * 0.07 * k; for (const q of [1, 0.84]) { g.beginPath(); g.arc(x, y, r * q, 0, 7); g.stroke(); }
  g.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, q = r * (i % 2 ? 0.13 : i % 4 ? 0.4 : 0.74); g.lineTo(x + Math.sin(a) * q, y - Math.cos(a) * q); } g.closePath(); g.fill(); g.restore();
}
function die(g, x, y, s, c, pip, turn = 0) {                                 // one shaded six-sided die seen from a corner
  g.save(); g.translate(x, y); g.rotate(turn); const u = s * 0.5, faces = [[[-1, -0.45], [0, -0.95], [1, -0.45], [0, 0.05], 0.35], [[-1, -0.45], [0, 0.05], [0, 1.1], [-1, 0.6], 0], [[1, -0.45], [0, 0.05], [0, 1.1], [1, 0.6], -0.45]];
  for (const [p0, p1, p2, p3, l] of faces) { g.fillStyle = l > 0 ? mix(c, '#ffffff', l) : mix(c, '#000000', -l); g.beginPath(); for (const p of [p0, p1, p2, p3]) g.lineTo(p[0] * u, p[1] * u); g.closePath(); g.fill(); g.lineJoin = 'round'; g.lineWidth = s * 0.05; g.strokeStyle = g.fillStyle; g.stroke(); }
  g.fillStyle = pip; for (const [X, Y] of [[0, -0.45], [-0.5, 0.32], [-0.72, 0.02], [-0.28, 0.62], [0.3, 0.2], [0.7, 0.42]]) { g.beginPath(); g.ellipse(X * u, Y * u, s * 0.05, s * 0.045, 0, 0, 7); g.fill(); } g.restore();
}
const ship = (g, x, y, s, turn, c = '#0b0c10') => { g.save(); g.translate(x, y); g.rotate(turn); g.fillStyle = c; g.beginPath(); for (const [a, b] of [[1, 0], [0.55, -0.1], [0.1, -0.14], [-0.25, -0.46], [-0.42, -0.46], [-0.3, -0.13], [-0.62, -0.1], [-0.62, 0.1], [-0.3, 0.13], [-0.42, 0.46], [-0.25, 0.46], [0.1, 0.14], [0.55, 0.1]]) g.lineTo(a * s, b * s); g.fill(); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(-0.5 * s, -0.03 * s, 1.1 * s, 0.03 * s); g.restore(); glowAt(g, x - Math.cos(turn) * s * 0.66, y - Math.sin(turn) * s * 0.66, s * 0.5, '#8fd0ff', 0.9); };

// Pictures for everything that is not a pack. (g, w, h, [a = main, b = second, d = dark])
const MOTIF = {
  orbit: (g, w, h, c) => { deep(g, w, h, c, 6); globe(g, w * 0.5, h * 0.5, Math.min(w, h) * 0.27, c[0], {rings: c[1]}); },
  chart(g, w, h, c) { deep(g, w, h, c, 14, 0.7); const p = [[0.2, 0.3], [0.42, 0.42], [0.6, 0.26], [0.8, 0.44], [0.62, 0.64], [0.36, 0.72]]; g.strokeStyle = 'rgba(243,220,164,.55)'; g.lineWidth = w * 0.007; g.beginPath(); p.forEach(([x, y]) => g.lineTo(w * x, h * y)); g.stroke(); for (const [x, y] of p) { glowAt(g, w * x, h * y, w * 0.09, c[1], 0.9); circle(g, w * x, h * y, w * 0.012, '#fffaf0'); } },
  grid(g, w, h) { g.fillStyle = '#101114'; g.fillRect(0, 0, w, h); const s = w / 9; for (let j = -1; j < h / s + 1; j++) for (let i = -1; i < 10; i++) { const x = (i + (j % 2) / 2) * s, y = j * s * 0.86; g.fillStyle = `hsl(${(i * 26 + j * 31) % 360} 45% ${42 + ((i * 7 + j * 5) % 5) * 7}%)`; g.beginPath(); for (let k = 0; k < 6; k++) g.lineTo(x + Math.sin(k * Math.PI / 3) * s * 0.53, y + Math.cos(k * Math.PI / 3) * s * 0.53); g.fill(); } g.fillStyle = fade(g, 0, 0, w, h, 'rgba(255,255,255,.4)', 'rgba(255,255,255,0)', 'rgba(255,255,255,.28)', 'rgba(0,0,0,.4)'); g.fillRect(0, 0, w, h); },
  flare(g, w, h, c) { deep(g, w, h, c, 17, 1.6); glowAt(g, w * 0.5, h * 0.5, w * 0.75, '#ff7a30', 0.9); const r = rng(5); g.save(); g.globalCompositeOperation = 'screen'; for (let i = 0; i < 70; i++) { const a = r() * 6.28, l = w * (0.14 + r() * 0.3), x = w / 2 + Math.cos(a) * l, y = h * 0.5 + Math.sin(a) * l; g.strokeStyle = `rgba(255,${120 + r() * 110 | 0},60,.4)`; g.lineWidth = w * 0.012 * r() + 1; g.beginPath(); g.moveTo(w / 2, h / 2); g.quadraticCurveTo(w / 2 + Math.cos(a + 0.6) * l * 0.7, h * 0.5 + Math.sin(a + 0.6) * l * 0.7, x, y); g.stroke(); } g.restore(); glowAt(g, w * 0.5, h * 0.5, w * 0.26, '#fff3d8', 1); },
  frost(g, w, h, c) { deep(g, w, h, c, 19); const r = rng(12); for (let i = 0; i < 17; i++) { const x = w * (i / 16), t = h * (0.42 + Math.abs(i - 8) * 0.025 + r() * 0.14), b = w * (0.04 + r() * 0.05), lean = (i - 8) * w * 0.02; for (const [s, k] of [[-1, 0.15], [1, -0.4]]) { const q = k > 0 ? '#e4f6ff' : '#3c7f9c'; g.fillStyle = fade(g, x, t, x, h, q, mix(c[2], '#000000', 0.3)); g.beginPath(); g.moveTo(x + lean, t); g.lineTo(x + s * b, h * 0.98); g.lineTo(x, h); g.fill(); } } glowAt(g, w * 0.5, h * 0.4, w * 0.5, '#bfeaff', 0.55); },
  voidy(g, w, h, c) { SCENE.abyss(g, w, h * 1.1, c); g.save(); g.translate(w / 2, h * 0.495); g.scale(1, 0.2); g.globalCompositeOperation = 'screen'; for (let i = 0; i < 14; i++) { g.strokeStyle = `rgba(190,160,255,${0.55 - i * 0.035})`; g.lineWidth = w * 0.012; g.beginPath(); g.arc(0, 0, w * (0.29 + i * 0.016), 0, 7); g.stroke(); } g.restore(); },
  shell(g, w, h, c) { g.fillStyle = fade(g, 0, 0, w, h, mix(c[0], '#ffffff', 0.12), c[0], mix(c[0], '#000000', 0.28)); g.fillRect(0, 0, w, h); for (let i = 0; i < 9; i++) { g.strokeStyle = i % 2 ? 'rgba(255,255,255,.13)' : 'rgba(0,0,0,.22)'; g.lineWidth = w * 0.012; g.beginPath(); g.moveTo(w * 0.5, h * 0.9); g.quadraticCurveTo(w * (0.5 + (i - 4) * 0.09), h * 0.45, w * (0.5 + (i - 4) * 0.15), h * 0.06); g.stroke(); } },
  plates(g, w, h, c) { g.fillStyle = fade(g, 0, 0, w, h, '#a4a8ab', '#6d7175', '#8b8f93', '#55595d'); g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(0,0,0,.55)'; for (const [x, y, W, H] of [[0, 0.36, 1, 0.008], [0.5, 0.36, 0.008, 0.64], [0, 0.72, 0.5, 0.008]]) g.fillRect(w * x, h * y, w * W, h * H); for (const [x, y] of [[0.07, 0.08], [0.93, 0.08], [0.07, 0.29], [0.93, 0.29], [0.07, 0.44], [0.42, 0.44], [0.58, 0.44], [0.93, 0.44], [0.07, 0.93], [0.93, 0.93]]) { circle(g, w * x, h * y, w * 0.02, 'rgba(0,0,0,.6)'); circle(g, w * x - w * 0.004, h * y - w * 0.004, w * 0.014, '#c7cbce'); } g.fillStyle = c[1]; g.fillRect(w * 0.58, h * 0.52, w * 0.3, h * 0.05); },
  moon(g, w, h, c) { g.fillStyle = fade(g, 0, 0, 0, h, '#1b1d22', '#3a3e46'); g.fillRect(0, 0, w, h); const k = h * 0.5; die(g, w * 0.2, h * 0.45, k * 0.72, '#8f8b82', '#17181a', -0.2); die(g, w * 0.5, h * 0.4, k, '#aaa69b', '#17181a', 0.05); die(g, w * 0.8, h * 0.45, k * 0.72, '#77746d', '#f0ece0', 0.25); },
  plasma(g, w, h, c) { g.fillStyle = fade(g, 0, 0, 0, h, '#0f0a1c', '#2a1746'); g.fillRect(0, 0, w, h); glowAt(g, w * 0.5, h * 0.45, w * 0.4, '#7a4fd0', 0.8); const k = h * 0.5; die(g, w * 0.2, h * 0.45, k * 0.72, '#4b2f8c', '#aef4e4', -0.2); die(g, w * 0.5, h * 0.4, k, '#6b3fc0', '#aef4e4', 0.05); die(g, w * 0.8, h * 0.45, k * 0.72, '#38246c', '#aef4e4', 0.25); },
  harbor(g, w, h, c) { deep(g, w, h, c, 41); globe(g, w * 0.5, h * 0.24, w * 0.42, '#4f86a8', {rings: '#c9b58c'}); g.fillStyle = '#07090c'; for (let i = 0; i < 16; i++) { const x = w * i / 16, t = h * (0.62 + ((i * 7) % 5) * 0.03); g.fillRect(x, t, w / 15, h); } const r = rng(6); for (let i = 0; i < 120; i++) { g.fillStyle = i % 4 ? '#ffd79a' : '#a8d8ff'; g.fillRect(w * r(), h * (0.7 + r() * 0.3), w * 0.01, w * 0.008); } },
  cloud(g, w, h, c) { deep(g, w, h, [c[0], c[1], c[2]], 52, 2.6); g.save(); g.globalCompositeOperation = 'screen'; const r = rng(3); for (let i = 0; i < 40; i++) glowAt(g, w * r(), h * (0.2 + r() * 0.6), w * (0.1 + r() * 0.3), i % 2 ? '#b8506e' : '#6a4fae', 0.22); g.restore(); },
  hide(g, w, h, c) { g.fillStyle = fade(g, 0, 0, w, h, mix(c[0], '#ffffff', 0.08), c[0], mix(c[0], '#000000', 0.3)); g.fillRect(0, 0, w, h); g.setLineDash([w * 0.022, w * 0.014]); g.strokeStyle = mix(c[0], '#ffffff', 0.35); g.lineWidth = w * 0.006; g.strokeRect(w * 0.11, h * 0.035, w * 0.855, h * 0.93); g.setLineDash([]); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(w * 0.075, 0, w * 0.008, h); emblem(g, w * 0.53, h * 0.42, w * 0.2, c[3] === 'foil' ? foil(g, w * 0.3, h * 0.3, w * 0.75, h * 0.55) : mix(c[0], '#000000', 0.45)); },
  drift(g, w, h, c) { deep(g, w, h, c, 61, 1.1); globe(g, w * 0.86, h * 0.86, w * 0.52, '#35589a', {lit: -2.3}); globe(g, w * 0.2, h * 0.36, w * 0.07, '#a09a90', {lit: -0.3}); ship(g, w * 0.46, h * 0.5, w * 0.3, -0.5, '#c9ccd0'); },
  tide(g, w, h, c) { g.fillStyle = fade(g, 0, 0, 0, h, '#12202b', '#57707c', '#c9b99a'); g.fillRect(0, 0, w, h); glowAt(g, w * 0.7, h * 0.4, w * 0.6, '#ffe2b0', 0.75); for (let i = 0; i < 7; i++) { const y = h * (0.46 + i * 0.075); g.fillStyle = fade(g, 0, y - h * 0.08, 0, y + h * 0.2, mix('#7fa0a8', '#0b2029', i / 7), mix('#1f3f4a', '#040b0f', i / 7)); g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= 24; x++) g.lineTo(w * x / 24, y - Math.sin(x * 0.42 + i * 1.7) * h * 0.035 - Math.sin(x * 0.95 + i * 2.9) * h * 0.012 - (i === 2 ? h * 0.12 * Math.exp(-(((x - 7) / 4) ** 2)) : 0)); g.lineTo(w, h); g.fill(); } g.fillStyle = '#0a0d10'; g.beginPath(); for (const [x, y] of [[0.66, 0.5], [0.69, 0.24], [0.75, 0.24], [0.78, 0.5]]) g.lineTo(w * x, h * y); g.fill(); glowAt(g, w * 0.72, h * 0.23, w * 0.14, '#fff4d6', 1); },
  dock(g, w, h, c) { deep(g, w, h, c, 71); globe(g, w * 0.78, h * 0.36, w * 0.17, '#a3785a', {lit: -2.5}); const v = [w * 0.42, h * 0.52]; for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const k = 0.13 + (i / 9) ** 2, x = v[0] + s * w * 0.6 * k, H = h * 0.9 * k; g.fillStyle = mix('#3e464e', '#0a0c0f', i / 10); g.fillRect(x - w * 0.02 * (1 + k * 3), v[1] - H * 0.5, w * 0.04 * (1 + k * 3), H); circle(g, x, v[1] - H * 0.42, w * 0.007 * (1 + k * 2), '#ffcf8a'); } g.fillStyle = fade(g, 0, v[1], 0, h, '#1a1f25', '#3b444d'); g.beginPath(); g.moveTo(v[0], v[1]); g.lineTo(-w * 0.2, h); g.lineTo(w * 1.1, h); g.fill(); g.fillStyle = '#e8a33d'; for (let i = 0; i < 6; i++) { const k = (i / 6) ** 1.6; g.fillRect(v[0] - w * 0.006 * (1 + k * 4) + w * 0.03 * k, v[1] + h * 0.46 * k, w * 0.012 * (1 + k * 4), h * 0.03 * (0.4 + k)); } ship(g, w * 0.44, h * 0.5, w * 0.16, -1.1, '#d5d8dc'); },
  salvage(g, w, h, c) { deep(g, w, h, c, 81, 1.5); const r = rng(9); for (let i = 0; i < 34; i++) { const k = 0.2 + r(), x = w * r(), y = h * (0.3 + r() * 0.66), s = w * 0.07 * k; g.save(); g.translate(x, y); g.rotate(r() * 6); g.fillStyle = fade(g, -s, -s, s, s, '#a07a58', '#2a211c', '#0b0a0a'); g.beginPath(); for (let q = 0; q < 6; q++) { const a = q * 1.05, l = s * (0.5 + r() * 0.8); g.lineTo(Math.cos(a) * l, Math.sin(a) * l); } g.fill(); g.restore(); } g.strokeStyle = '#0c0b0a'; g.lineWidth = w * 0.016; g.beginPath(); g.moveTo(w * 0.62, 0); g.lineTo(w * 0.52, h * 0.38); g.stroke(); g.lineWidth = w * 0.03; g.beginPath(); g.arc(w * 0.5, h * 0.45, w * 0.07, -1.2, 2.6); g.stroke(); glowAt(g, w * 0.5, h * 0.52, w * 0.2, '#ffb46a', 0.7); },
  council(g, w, h, c) { deep(g, w, h, c, 91, 0.9); const x = w / 2, y = h * 0.56, R = w * 0.36; glowAt(g, x, y, R * 1.5, '#c99a5a', 0.55); g.save(); g.translate(x, y); g.scale(1, 0.42); g.fillStyle = fade(g, -R, -R, R, R, '#6b4a34', '#2a1a14'); g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill(); g.strokeStyle = foil(g, -R, 0, R, 0); g.lineWidth = R * 0.03; for (const q of [0.96, 0.5]) { g.beginPath(); g.arc(0, 0, R * q, 0, 7); g.stroke(); } g.restore(); for (let i = 0; i < 7; i++) { const a = Math.PI + (i + 0.5) / 7 * Math.PI, X = x + Math.cos(a) * R * 1.12, Y = y + Math.sin(a) * R * 0.5; g.fillStyle = '#0a090c'; g.beginPath(); g.ellipse(X, Y, w * 0.045, h * 0.075, 0, 0, 7); g.arc(X, Y - h * 0.09, w * 0.024, 0, 7); g.fill(); } glowAt(g, x, y - h * 0.02, w * 0.12, '#ffeccb', 0.9); },
  star: (g, w, h, c) => { g.fillStyle = c[0]; g.fillRect(0, 0, w, h); },
  tin(g, w, h, c) { g.fillStyle = fade(g, 0, 0, w, h, '#20312f', '#34504c', '#182423'); g.fillRect(0, 0, w, h); g.strokeStyle = foil(g, 0, 0, w, h); g.lineWidth = w * 0.008; g.strokeRect(w * 0.05, h * 0.07, w * 0.9, h * 0.86); emblem(g, w * 0.5, h * 0.38, h * 0.2, foil(g, w * 0.35, h * 0.2, w * 0.65, h * 0.6)); },
  crate(g, w, h) { const r = rng(4); for (let i = 0; i < 4; i++) { g.fillStyle = fade(g, 0, 0, w, 0, mix('#8a6a48', '#000000', r() * 0.15), mix('#9c7a54', '#000000', r() * 0.2), '#7c5d3e'); g.fillRect(0, h * i / 4, w, h * 0.24); for (let k = 0; k < 10; k++) { g.fillStyle = `rgba(50,30,14,${r() * 0.25})`; g.fillRect(0, h * (i / 4 + r() * 0.24), w, h * 0.004); } g.fillStyle = '#1a120b'; g.fillRect(0, h * (i / 4 + 0.24), w, h * 0.01); } g.fillStyle = 'rgba(25,16,9,.8)'; emblem(g, w * 0.5, h * 0.36, h * 0.2, 'rgba(28,17,9,.82)'); },
};
// [main, second, dark, motif]
export const LOOK = {
  sleeves_plain: ['#3f6f8a', '#cfd8dc', '#14232c', 'orbit'], sleeves_star: ['#2b3f63', '#e9cf94', '#0d1420', 'chart'], sleeves_holo: ['#3a3548', '#c9b6e0', '#15131c', 'grid'],
  deck_dawn: ['#b4471f', '#f0b45a', '#2a0d08', 'flare'], deck_rings: ['#3f7f98', '#d3ecf5', '#0d232c', 'frost'], deck_abyss: ['#4a3a86', '#b9a6f0', '#0c0918', 'voidy'],
  case_shell: ['#8c4a3f', '#d8b7a6', '#3a1c18', 'shell'], case_hull: ['#7d8286', '#d09a35', '#2d3134', 'plates'],
  dice_moon: ['#55585e', '#d8d2c2', '#1c1e22', 'moon'], dice_plasma: ['#43288a', '#a4efdc', '#140c26', 'plasma'],
  mat_harbor: ['#3a6a86', '#d8bd86', '#0f1c26', 'harbor'], mat_nebula: ['#7a3a66', '#c98a7a', '#1b0f1e', 'cloud'],
  binder_crew: ['#6b3a24', '#d9b98f', '#2c160c', 'hide'], binder_captain: ['#1c2836', '#d9bb78', '#0c1219', 'hide', 'foil'],
  comic_drift: ['#3a5b96', '#d9792f', '#0f1830', 'drift'], comic_tide: ['#4a6a74', '#e0c08a', '#0c181d', 'tide'],
  game_dock: ['#4b6b78', '#e0a040', '#10181d', 'dock'], game_salvage: ['#8a4f2b', '#e8b26a', '#1d110b', 'salvage'], game_council: ['#5a2f48', '#d9b46a', '#160b13', 'council'],
  plush_a: ['#70787d', '#e9e2d2', '#24343f', 'star'], plush_b: ['#80705f', '#e9e2d2', '#3a2623', 'star'],
  fig_a: ['#2f5a58', '#d8d2c2', '#0f1e1e', 'orbit'], fig_b: ['#7a5a26', '#efe2bd', '#1c1408', 'chart'],
  bulk_s: ['#2f4a46', '#d9bb78', '#152220', 'tin'], bulk_l: ['#8a6a48', '#2a1c10', '#4a3420', 'crate'],
};
export function look(id) {
  const p = PRODUCT[id];
  if (LOOK[id]) return LOOK[id];
  const c = (SET[p.set]?.colors || ['#b4471f', '#f0b45a', '#2a0d08']);
  return p.tier === 'prism' ? [mix(c[2], '#000000', 0.25), c[1], mix(c[2], '#000000', 0.6), 'set'] : [mix(c[0], '#101014', 0.28), c[1], mix(c[2], '#000000', 0.35), 'set'];
}
const tryArt = (cards, id, w, h) => { try { return cards?.packArt?.(id, Math.round(w), Math.round(h)) || null; } catch { return null; } };
const PAPER = '#f1ede4', small = {font: TEXT, weight: 600};
const title = (g, t, x, y, w, s, color = PAPER, o = {}) => { g.save(); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = s * 0.25; fitText(g, t, x, y, w, s, {color, ...o}); g.restore(); };
const shade = (g, y0, y1, w, h, k = 0.88) => { g.fillStyle = fade(g, 0, y0, 0, y1, 'rgba(6,7,9,0)', `rgba(6,7,9,${k})`); g.fillRect(0, Math.min(y0, y1), w, Math.abs(y1 - y0)); };

export function paintFront(g, id, w, h, cards) {
  const p = PRODUCT[id], L = look(id), [a, b, d, motif] = L, col = p.set ? SET[p.set].colors : null, short = p.name.replace(/^.*: /, '');
  g.save(); g.beginPath(); g.rect(0, 0, w, h); g.clip();
  g.fillStyle = a; g.fillRect(0, 0, w, h);
  if (p.cat === 'pack') {
    const art = tryArt(cards, id, w, h);
    if (art) g.drawImage(art, 0, 0, w, h);
    else { SCENE[p.set](g, w, h, col); shade(g, h * 0.55, h, w, h); title(g, SET[p.set].name, w / 2, h * 0.8, w * 0.84, h * 0.09, PAPER, {lines: 2}); fitText(g, p.tier === 'prism' ? 'Prism booster' : 'Booster pack', w / 2, h * 0.9, w * 0.7, h * 0.04, {color: b, ...small}); }
    // Crimped seals and the soft sheen of foil.
    for (const y of [0, h * 0.95]) for (let i = 0; i < 26; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.3)' : 'rgba(0,0,0,.28)'; g.fillRect(w * i / 26, y, w / 26, h * 0.05); }
    g.fillStyle = fade(g, 0, 0, w, h * 0.3, 'rgba(255,255,255,.2)', 'rgba(255,255,255,0)', 'rgba(255,255,255,.13)', 'rgba(0,0,0,.14)'); g.fillRect(0, 0, w, h);
  } else if (p.cat === 'boosterbox') {
    const prism = p.tier === 'prism', pw = h * 0.5, art = tryArt(cards, id.replace('bbox', 'pack').replace('pbox', 'prism'), pw * 2, h * 1.55);
    SCENE[p.set](g, w, h, col); if (prism) { g.save(); g.globalCompositeOperation = 'overlay'; g.fillStyle = fade(g, 0, 0, w, h, '#ff5f8f', '#ffd466', '#6fe8a8', '#5bc8ff', '#a57bff'); g.globalAlpha = 0.45; g.fillRect(0, 0, w, h); g.restore(); }
    g.fillStyle = fade(g, 0, 0, w, 0, 'rgba(6,7,9,.1)', 'rgba(6,7,9,.7)'); g.fillRect(0, 0, w, h);
    if (art) { g.save(); g.translate(w * 0.24, h * 0.5); g.rotate(-0.06); g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = h * 0.09; g.shadowOffsetX = h * 0.03; g.drawImage(art, -pw / 2, -h * 0.4, pw, h * 0.8); g.restore(); }
    const tx = w * 0.7, tw = w * 0.5; title(g, SET[p.set].name, tx, h * 0.42, tw, h * 0.19, PAPER, {lines: 2}); g.fillStyle = b; g.fillRect(tx - tw * 0.2, h * 0.66, tw * 0.4, h * 0.012); fitText(g, prism ? '12 prism packs' : '12 booster packs', tx, h * 0.76, tw, h * 0.09, {color: PAPER, ...small});
  } else if (p.cat === 'figure') {
    MOTIF[motif](g, w, h, L); shade(g, h * 0.6, h, w, h); title(g, short, w / 2, h * 0.89, w * 0.86, h * 0.075); 
  } else if (p.cat === 'playmat') {
    MOTIF[motif](g, w, h, L); g.fillStyle = '#e9e4d8'; g.fillRect(0, h * 0.34, w, h * 0.3); g.fillStyle = a; g.fillRect(0, h * 0.34, w, h * 0.018); fitText(g, p.name.replace(' Playmat', ''), w / 2, h * 0.46, w * 0.3, h * 0.06, {color: '#1a1b1e', lines: 2}); fitText(g, 'Playmat', w / 2, h * 0.565, w * 0.3, h * 0.034, {color: '#5b5a55', ...small});
  } else if (p.cat === 'game') {
    MOTIF[motif](g, w, h, L); shade(g, h * 0.34, 0, w, h, 0.85); shade(g, h * 0.75, h, w, h, 0.85); title(g, p.name, w / 2, h * 0.13, w * 0.88, h * 0.12); fitText(g, '2 to 5 players', w * 0.2, h * 0.935, w * 0.3, h * 0.04, {color: PAPER, ...small}); fitText(g, 'Ages 12 and up', w * 0.8, h * 0.935, w * 0.3, h * 0.04, {color: PAPER, ...small});
  } else if (p.cat === 'comic') {
    MOTIF[motif](g, w, h, L); shade(g, h * 0.3, 0, w, h, 0.7); title(g, p.name.split(',')[0], w / 2, h * 0.11, w * 0.9, h * 0.115, b); fitText(g, 'Volume 1', w / 2, h * 0.2, w * 0.5, h * 0.042, {color: PAPER, ...small}); shade(g, h * 0.85, h, w, h, 0.7);
  } else if (p.cat === 'bulk') {
    MOTIF[motif](g, w, h, L); fitText(g, p.name.replace('Mystery ', ''), w / 2, h * 0.72, w * 0.8, h * 0.15, {color: id === 'bulk_l' ? '#24170c' : '#ecd9a8'}); fitText(g, 'Assorted cards, sold unsorted', w / 2, h * 0.85, w * 0.8, h * 0.065, {color: id === 'bulk_l' ? '#24170c' : '#d9d2c0', ...small});
  } else if (p.cat === 'deck') {
    MOTIF[motif](g, w, h, L); shade(g, h * 0.5, h, w, h, 0.95); shade(g, h * 0.2, 0, w, h, 0.6); fitText(g, 'Far Survey', w / 2, h * 0.08, w * 0.7, h * 0.045, {color: PAPER}); title(g, short, w / 2, h * 0.79, w * 0.84, h * 0.115); fitText(g, 'Starter deck, ready to play', w / 2, h * 0.9, w * 0.84, h * 0.04, {color: b, ...small});
  } else if (p.cat === 'sleeves') {
    g.fillStyle = fade(g, 0, 0, 0, h, '#24262a', '#131417'); g.fillRect(0, 0, w, h); g.save(); g.beginPath(); g.roundRect(w * 0.13, h * 0.24, w * 0.74, h * 0.5, w * 0.03); g.clip(); g.translate(w * 0.13, h * 0.24); MOTIF[motif](g, w * 0.74, h * 0.5, L); g.restore(); g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = w * 0.008; g.beginPath(); g.roundRect(w * 0.13, h * 0.24, w * 0.74, h * 0.5, w * 0.03); g.stroke();
    fitText(g, p.name.replace(' Sleeves', ''), w / 2, h * 0.14, w * 0.78, h * 0.075, {color: PAPER}); fitText(g, 'Card sleeves', w / 2, h * 0.815, w * 0.7, h * 0.045, {color: b, ...small}); fitText(g, 'Matte, standard size', w / 2, h * 0.88, w * 0.7, h * 0.034, {color: '#9a9ca0', ...small});
  } else if (p.cat === 'dice') {
    MOTIF[motif](g, w * 0.5, h, L); g.save(); g.translate(w * 0.5, 0); MOTIF[motif](g, w * 0.5, h, L); g.restore(); shade(g, h * 0.6, h, w, h, 0.8); fitText(g, p.name, w * 0.5, h * 0.84, w * 0.8, h * 0.13, {color: PAPER});
  } else {
    MOTIF[motif](g, w, h, L);
    if (p.cat === 'deckbox') { if (id === 'case_shell') emblem(g, w * 0.5, h * 0.42, w * 0.17, mix(a, '#000000', 0.45)); fitText(g, p.name.replace(' Deck Case', ''), id === 'case_hull' ? w * 0.25 : w * 0.5, h * 0.86, w * 0.4, h * 0.055, {color: id === 'case_hull' ? '#1d1f22' : mix(a, '#ffffff', 0.5), ...small}); }
    if (p.cat === 'binder') fitText(g, p.name.replace(' Binder', ''), w * 0.53, h * 0.66, w * 0.6, h * 0.05, {color: id === 'binder_captain' ? foil(g, w * 0.3, 0, w * 0.75, 0) : mix(a, '#000000', 0.5)});
  }
  if (!['pack', 'binder', 'deckbox', 'plush'].includes(p.cat)) grainy(g, w, h, 0.035);
  g.restore();
}

// Product atlas ------------------------------------------------------------------------------------
// Each 8 x 6 cell holds: front art, a side strip and a top strip, plus the white corner that untextured faces use.
export const COLS = 8, ROWS = 6;
export const FRONT = [0.012, 0.012, 0.69, 0.988], SIDE = [0.712, 0.3, 0.988, 0.988], TOP = [0.712, 0.08, 0.988, 0.28];
const index = Object.fromEntries(PRODUCTS.map((p, i) => [p.id, i]));
export const cellOf = (i) => [(i % COLS) / COLS, 1 - (Math.floor(i / COLS) + 1) / ROWS, 1 / COLS, 1 / ROWS];
export const productCell = (id) => cellOf(index[id] ?? COLS * ROWS - 1);
export const KIT = COLS * ROWS - 1;                             // furniture cartons

const inCell = (g, S, i, [u0, v0, u1, v1], w, h, fn) => {       // paint in real proportions, stored stretched
  const x = (i % COLS + u0) * S, y = (Math.floor(i / COLS) + 1 - v1) * S, W = (u1 - u0) * S, H = (v1 - v0) * S;
  g.save(); g.translate(x, y); g.scale(W / w, H / h); fn(g, w, h); g.restore();
};
const barcode = (c, x, y, w, h, seed) => { const r = rng(seed); c.fillStyle = '#f4f2ec'; c.fillRect(x, y, w, h); c.fillStyle = '#131315'; for (let q = x + w * 0.08; q < x + w * 0.9;) { const t = w * (0.012 + r() * 0.03); c.fillRect(q, y + h * 0.1, t, h * 0.68); q += t + w * (0.012 + r() * 0.03); } };
export function paintProducts(cv, cards) {
  const g = cv.getContext('2d'), S = cv.width / COLS;
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, cv.width, cv.height);
  PRODUCTS.forEach((p, i) => {
    const [a, b, d] = look(p.id), [w, h, z] = p.size, k = S / Math.max(w, h);
    const fw = p.cat === 'playmat' || p.cat === 'dice' ? w * Math.PI : w;
    const x = (i % COLS) * S, y = Math.floor(i / COLS) * S;
    g.fillStyle = a; g.fillRect(x, y, S * 0.7, S); g.fillStyle = d; g.fillRect(x + S * 0.7, y, S * 0.3, S * 0.93);
    inCell(g, S, i, FRONT, fw * k, h * k, (c, W, H) => paintFront(c, p.id, W, H, cards));
    const plain = p.cat === 'binder' || p.cat === 'deckbox', base = p.id === 'case_hull' ? '#74787c' : plain ? a : p.cat === 'sleeves' ? '#1b1d20' : p.id === 'bulk_l' ? a : d, ink = p.id === 'bulk_l' ? '#24170c' : PAPER;
    inCell(g, S, i, SIDE, z * k, h * k, (c, W, H) => {
      c.fillStyle = fade(c, 0, 0, W, H, mix(base, '#ffffff', 0.05), mix(base, '#000000', 0.15)); c.fillRect(0, 0, W, H);
      if (p.cat === 'comic') { c.fillStyle = '#d8d3c6'; c.fillRect(0, 0, W, H); for (let q = 0; q < 14; q++) { c.fillStyle = 'rgba(60,50,40,.25)'; c.fillRect(W * q / 14, 0, W * 0.012, H); } return; }
      if (plain) return;
      const tall = H > W * 1.15; c.save(); if (tall) { c.translate(W * 0.5, H * 0.38); c.rotate(-Math.PI / 2); fitText(c, p.set && p.cat !== 'deck' ? SET[p.set].name : p.name, 0, 0, H * 0.62, W * 0.34, {color: ink}); } else fitText(c, p.set && p.cat !== 'deck' ? SET[p.set].name : p.name, W / 2, H * 0.3, W * 0.84, H * 0.16, {color: ink, lines: 2}); c.restore();
      c.fillStyle = b; c.fillRect(0, H * 0.735, W, H * 0.008); const q = Math.min(W * 0.7, H * 0.34); barcode(c, W * 0.5 - q / 2, H * 0.79, q, H * 0.15, i + 3);
    });
    inCell(g, S, i, TOP, w * k, z * k, (c, W, H) => {
      c.fillStyle = base; c.fillRect(0, 0, W, H); if (plain) return; c.fillStyle = b; c.fillRect(0, H * 0.86, W, H * 0.03);
      fitText(c, p.set && p.cat !== 'deck' ? SET[p.set].name : p.name.replace(/: .*| Playmat/, ''), W / 2, H * 0.46, W * 0.84, H * 0.34, {color: ink, lines: 1});
    });
    g.fillStyle = '#ffffff'; g.fillRect(x + S * 0.88, y + S * 0.935, S * 0.12, S * 0.065);
  });
}

// The seal pup from the side, for the label on its carton.
function seal(g, w, h, [fur, pale]) {
  const at = (x, y) => [x * w, y * h], blob = (c, x, y, rx, ry, a = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(...at(x, y), rx * w, ry * h, a, 0, 7); g.fill(); };
  g.fillStyle = fur; g.beginPath(); g.moveTo(...at(0.02, 0.9)); g.bezierCurveTo(...at(0.22, 0.68), ...at(0.44, 0.62), ...at(0.52, 0.3)); g.lineTo(...at(0.88, 0.36)); g.bezierCurveTo(...at(0.96, 0.62), ...at(0.94, 0.8), ...at(0.8, 0.93)); g.lineTo(...at(0.12, 0.95)); g.closePath(); g.fill();
  blob(pale, 0.82, 0.64, 0.1, 0.23, -0.1); blob(fur, 0.7, 0.25, 0.2, 0.19); blob(pale, 0.87, 0.31, 0.09, 0.07); blob('#111', 0.945, 0.265, 0.03, 0.024); blob('#111', 0.775, 0.21, 0.024, 0.026); g.globalAlpha = 0.35; blob('#111', 0.62, 0.9, 0.16, 0.05, 0.25); g.globalAlpha = 1;
}
// Shipping labels: one square per product, last cell = furniture kit. Photo of the goods, name in large print, barcode.
export function paintLabels(cv, cards) {
  const g = cv.getContext('2d'), S = cv.width / COLS;
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, cv.width, cv.height);
  const slip = (i, name, note, photo) => {
    const x = (i % COLS) * S, y = Math.floor(i / COLS) * S; g.save(); g.translate(x, y); g.beginPath(); g.rect(0, 0, S, S); g.clip();
    g.fillStyle = '#efece3'; g.fillRect(0, 0, S, S); g.fillStyle = '#17181a'; g.fillRect(S * 0.04, S * 0.04, S * 0.92, S * 0.09); fitText(g, 'Harbor freight', S * 0.27, S * 0.087, S * 0.4, S * 0.052, {color: '#efece3', ...small}); fitText(g, `Lot ${String(4100 + i * 37)}`, S * 0.8, S * 0.087, S * 0.26, S * 0.05, {color: '#efece3', ...small});
    photo(S); fitText(g, name, S * 0.5, S * 0.7, S * 0.9, S * 0.125, {lines: 2, color: '#141517', ...small, weight: 700}); g.fillStyle = '#17181a'; g.fillRect(S * 0.04, S * 0.825, S * 0.92, S * 0.006); fitText(g, note, S * 0.22, S * 0.905, S * 0.34, S * 0.055, {color: '#3a3b3e', ...small}); barcode(g, S * 0.46, S * 0.845, S * 0.42, S * 0.13, i + 9); g.restore();
    g.fillStyle = '#ffffff'; g.fillRect(x + S * 0.9, y + S * 0.94, S * 0.1, S * 0.06);
  };
  PRODUCTS.forEach((p, i) => slip(i, p.name, `Qty ${p.carton}`, () => {
    const [w, h] = p.size, k = Math.min(S * 0.8 / w, S * 0.42 / h); g.save(); g.translate(S / 2 - w * k / 2, S * 0.37 - h * k / 2);
    if (p.cat === 'plush') { seal(g, w * k, h * k, look(p.id)); } else paintFront(g, p.id, w * k, h * k, cards);
    g.restore();
  }));
  slip(KIT, 'Shop fitting kit', 'Assembly', () => { g.strokeStyle = '#17181a'; g.lineWidth = S * 0.014; for (const y of [0.24, 0.36, 0.48]) { g.beginPath(); g.moveTo(S * 0.3, S * y); g.lineTo(S * 0.7, S * y); g.stroke(); } for (const x of [0.3, 0.7]) { g.beginPath(); g.moveTo(S * x, S * 0.19); g.lineTo(S * x, S * 0.56); g.stroke(); } });
}

// Sprites: glow, shadow, puffs and speech bubbles, 8 x 4 cells -------------------------------------
export const ICONS = ['heart', 'smile', 'sad', 'angry', 'price', 'question', 'alert', 'cards', 'trade', 'dust', 'wait', 'star', 'money', 'search', 'duel', 'empty', 'talk', 'crew', 'cheer', 'bag', 'clock', 'crowd', 'table', 'deal'];
const SPR = {glow: 0, shadow: 1, puff: 2, spark: 3, ringglow: 4, softbox: 5};
export const spriteCell = (name) => { const i = SPR[name] ?? 8 + Math.max(0, ICONS.indexOf(name) < 0 ? ICONS.indexOf('talk') : ICONS.indexOf(name)); return [(i % 8) / 8 + 0.002, 1 - (Math.floor(i / 8) + 1) / 4 + 0.004, 0.121, 0.242]; };
export function paintSprites(cv) {
  const g = cv.getContext('2d'), S = cv.width / 8;
  g.clearRect(0, 0, cv.width, cv.height);
  const cell = (i, fn) => { g.save(); g.translate((i % 8) * S, Math.floor(i / 8) * S); g.beginPath(); g.rect(1, 1, S - 2, S - 2); g.clip(); fn(); g.restore(); };
  const radial = (stops) => { const r = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S * 0.49); stops.forEach(([o, c]) => r.addColorStop(o, c)); g.fillStyle = r; g.fillRect(0, 0, S, S); };
  cell(0, () => radial([[0, 'rgba(255,255,255,1)'], [0.18, 'rgba(255,255,255,.55)'], [0.5, 'rgba(255,255,255,.14)'], [1, 'rgba(255,255,255,0)']]));
  cell(1, () => { g.filter = `blur(${S * 0.07}px)`; round(g, S * 0.17, S * 0.17, S * 0.66, S * 0.66, S * 0.16, 'rgba(255,255,255,1)'); g.filter = 'none'; });
  cell(2, () => { for (const [x, y, r] of [[0.4, 0.55, 0.24], [0.6, 0.6, 0.2], [0.55, 0.42, 0.22]]) { const q = g.createRadialGradient(S * x, S * y, 0, S * x, S * y, S * r); q.addColorStop(0, 'rgba(255,255,255,.8)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(0, 0, S, S); } });
  cell(3, () => { spark(g, S / 2, S / 2, S * 0.42, '#ffffff', 0.2); });
  cell(4, () => radial([[0, 'rgba(255,255,255,0)'], [0.6, 'rgba(255,255,255,0)'], [0.78, 'rgba(255,255,255,.7)'], [1, 'rgba(255,255,255,0)']]));
  cell(5, () => { g.filter = `blur(${S * 0.1}px)`; round(g, S * 0.24, S * 0.24, S * 0.52, S * 0.52, S * 0.1, '#ffffff'); g.filter = 'none'; });
  // Thought signs: a small dark plate with one plain line drawing. Colour only says good, waiting or bad.
  const W = '#f4f1ea', A = '#e8a33d', G = '#5fb878', R = '#e2685f';
  const line = (col, ...paths) => { g.strokeStyle = col; g.lineWidth = 0.13; g.lineCap = g.lineJoin = 'round'; for (const p of paths) { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); } };
  const loop = (col, x, y, r) => { g.strokeStyle = col; g.lineWidth = 0.13; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); };
  const rect = (col, x, y, w, h, r = 0.08) => { g.strokeStyle = col; g.lineWidth = 0.13; g.beginPath(); g.roundRect(x, y, w, h, r); g.stroke(); };
  const letter = (t, col) => { g.save(); g.scale(0.01, 0.01); fitText(g, t, 0, 8, 200, 160, {color: col, font: TEXT}); g.restore(); };
  const chat = () => line(W, [[-0.6, -0.4], [0.6, -0.4]], [[-0.6, 0], [0.6, 0]], [[-0.6, 0.4], [0.1, 0.4]]), clock = (c = A) => { loop(c, 0, 0, 0.65); line(c, [[0, -0.36], [0, 0], [0.26, 0.16]]); }, cards = () => { rect(W, -0.62, -0.5, 0.66, 0.96); rect(W, -0.02, -0.34, 0.66, 0.96); }, swap = () => line(A, [[-0.6, -0.28], [0.6, -0.28], [0.32, -0.56]], [[0.6, 0.28], [-0.6, 0.28], [-0.32, 0.56]]);
  const draw = {
    heart: () => line(G, [[-0.55, 0.05], [-0.15, 0.45], [0.6, -0.42]]), smile: chat, talk: chat, cheer: () => line(G, [[-0.5, 0.2], [0, -0.4], [0.5, 0.2]], [[-0.5, 0.6], [0, 0], [0.5, 0.6]]),
    sad: () => line(R, [[-0.42, -0.42], [0.42, 0.42]], [[0.42, -0.42], [-0.42, 0.42]]), angry: () => letter('!', R), alert: () => letter('!', R), question: () => letter('?', W),
    price() { line(R, [[-0.6, -0.5], [0.05, -0.5], [0.62, 0.08], [0.08, 0.62], [-0.6, -0.02], [-0.6, -0.5]]); loop(R, -0.3, -0.22, 0.05); }, money: () => letter('$', G),
    cards, trade: swap, deal: swap, duel: cards, wait: () => clock(W), clock: () => clock(),
    dust() { for (const [x, y] of [[-0.45, 0.3], [0, 0.4], [0.45, 0.3], [-0.22, 0], [0.24, -0.02], [0, -0.38]]) circle(g, x, y, 0.1, A); }, star: () => letter('+', G),
    search() { loop(W, -0.12, -0.12, 0.42); line(W, [[0.2, 0.2], [0.6, 0.6]]); }, empty() { line(R, [[-0.62, -0.6], [-0.62, 0.6], [0.62, 0.6], [0.62, -0.6]], [[-0.62, 0], [0.62, 0]]); },
    crew() { loop(W, 0, -0.32, 0.26); line(W, [[-0.52, 0.6], [-0.4, 0.2], [0.4, 0.2], [0.52, 0.6]]); }, bag() { rect(W, -0.5, -0.2, 1, 0.8); line(W, [[-0.24, -0.2], [-0.2, -0.58], [0.2, -0.58], [0.24, -0.2]]); },
    crowd() { for (const x of [-0.42, 0.42]) { loop(A, x, -0.28, 0.2); line(A, [[x - 0.32, 0.5], [x - 0.22, 0.2], [x + 0.22, 0.2], [x + 0.32, 0.5]]); } }, table() { line(R, [[-0.65, -0.2], [0.65, -0.2]], [[-0.45, -0.2], [-0.45, 0.55]], [[0.45, -0.2], [0.45, 0.55]]); },
  };
  ICONS.forEach((n, i) => cell(8 + i, () => {
    g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = S * 0.05; g.shadowOffsetY = S * 0.015;
    g.fillStyle = 'rgba(17,18,20,.94)'; g.beginPath(); g.roundRect(S * 0.12, S * 0.1, S * 0.76, S * 0.66, S * 0.1); g.moveTo(S * 0.43, S * 0.75); g.lineTo(S * 0.5, S * 0.86); g.lineTo(S * 0.57, S * 0.75); g.fill();
    g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0; g.translate(S * 0.5, S * 0.43); g.scale(S * 0.27, S * 0.27); draw[n]();
  }));
}
