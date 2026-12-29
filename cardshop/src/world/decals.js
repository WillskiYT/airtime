// Printed surfaces on furniture: posters, mats, labels and idle screens on one 2048 x 1024 sheet.
import {SET} from '../data/sets.js';
import {CHIPS, fmtShort, fmt} from '../core/money.js';
import {fitText} from './art.js';

const W = 2048, H = 1024, TEXT = '"Red Hat Text",system-ui,sans-serif';
const D = (x, y, w, h) => [x / W, 1 - (y + h) / H, (x + w) / W, 1 - y / H];
export const DECAL = {
  poster_dawn: D(0, 0, 430, 600), poster_rings: D(434, 0, 430, 600), poster_abyss: D(868, 0, 430, 600), poster_fall: D(1302, 0, 430, 600),
  rug: D(0, 604, 590, 416), arcade: D(596, 604, 300, 240), mat: D(900, 604, 300, 300), till: D(596, 848, 236, 172), reader: D(900, 908, 200, 96), recycle: D(1204, 604, 160, 100), bot: D(1204, 708, 320, 90), marquee: D(1204, 802, 320, 90), mat2: D(1740, 0, 300, 300),
  ...Object.fromEntries('1234567890'.split('').map((k, i) => [`key:${k}`, D(1204 + (i % 5) * 64, 896 + Math.floor(i / 5) * 62, 60, 58)])), 'key:back': D(1530, 896, 60, 58), 'key:ok': D(1530, 958, 60, 58),
  ...Object.fromEntries(CHIPS.map((v, i) => [`chip:${v}`, D(1740 + (i % 3) * 100, 304 + Math.floor(i / 3) * 100, 96, 96)])), dial: D(1370, 604, 100, 100), plate: D(1530, 604, 200, 90), swatch: D(1530, 700, 200, 190),
};
// Chip colours by value: plaques for the big ones, discs for change.
export const CHIP_LOOK = {10000: ['#1d1e20', '#d9b56a'], 5000: ['#5a1f1c', '#f1e4c8'], 2000: ['#1f3a56', '#e7ecf0'], 1000: ['#2c4a37', '#e9efe6'], 500: ['#6b4a2b', '#f1e4c8'], 100: ['#8b2d26', '#f4eee2'], 50: ['#26527a', '#f4eee2'], 25: ['#2f6a48', '#f4eee2'], 10: ['#8d8f92', '#1b1c1e'], 5: ['#a07b3f', '#1b1c1e'], 1: ['#8a5636', '#1b1c1e']};

export function paintDecals(cv, cards) {
  const g = cv.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
  const at = (key, fn) => { const [u0, v0, u1, v1] = DECAL[key], w = (u1 - u0) * W, h = (v1 - v0) * H; g.save(); g.translate(u0 * W, (1 - v1) * H); g.beginPath(); g.rect(0, 0, w, h); g.clip(); fn(w, h); g.restore(); };
  const text = (t, x, y, w, s, color, o = {}) => fitText(g, t, x, y, w, s, {color, font: TEXT, weight: 600, ...o});
  const sky = (w, h, a, b) => { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, a); l.addColorStop(1, b); g.fillStyle = l; g.fillRect(0, 0, w, h); };
  const pack = (id, w, h) => { try { return cards?.packArt?.(id, w, h) || null; } catch { return null; } };
  // Posters: the set's own art, printed large with a quiet caption.
  for (const id of ['dawn', 'rings', 'abyss', 'fall']) at(`poster_${id}`, (w, h) => {
    const c = SET[id].colors; sky(w, h, c[2], '#0b0c0e'); const art = pack(`pack_${id}`, 440, 680);
    if (art) { const k = w * 1.3; g.save(); g.beginPath(); g.rect(0, 0, w, h * 0.83); g.clip(); g.drawImage(art, -w * 0.15, -h * 0.28, k, k * 1.545); g.restore(); const f = g.createLinearGradient(0, h * 0.6, 0, h * 0.84); f.addColorStop(0, 'rgba(10,11,13,0)'); f.addColorStop(1, 'rgba(10,11,13,1)'); g.fillStyle = f; g.fillRect(0, h * 0.6, w, h * 0.25); }
    g.fillStyle = '#0a0b0d'; g.fillRect(0, h * 0.83, w, h * 0.17); text(SET[id].name, w / 2, h * 0.888, w * 0.8, 38, '#f2efe8'); text('Far Survey trading cards', w / 2, h * 0.945, w * 0.8, 17, '#9c9a94', {weight: 400});
  });
  const weave = (w, h, k = 0.05) => { g.globalAlpha = k; for (let i = 0; i < w; i += 3) { g.fillStyle = i % 2 ? '#000' : '#fff'; g.fillRect(i, 0, 1.5, h); } for (let i = 0; i < h; i += 3) { g.fillStyle = i % 2 ? '#fff' : '#000'; g.fillRect(0, i, w, 1.5); } g.globalAlpha = 1; };
  at('rug', (w, h) => { g.fillStyle = '#23262b'; g.fillRect(0, 0, w, h); const e = (k, c, lw) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.ellipse(w / 2, h / 2, w * k, h * k, 0, 0, 7); g.stroke(); }; e(0.46, '#8a7a5a', 7); e(0.4, '#5a4d3a', 2); e(0.3, '#8a7a5a', 3); e(0.17, '#7a3a2c', 14); for (const [a, r, q] of [[0.7, 0.3, 11], [2.9, 0.4, 7], [4.6, 0.46, 9]]) { g.fillStyle = '#b39a68'; g.beginPath(); g.arc(w / 2 + Math.cos(a) * w * r, h / 2 + Math.sin(a) * h * r, q, 0, 7); g.fill(); } weave(w, h, 0.1); });
  for (const [k, id] of [['mat', 'pack_rings'], ['mat2', 'pack_abyss']]) at(k, (w, h) => { g.fillStyle = '#17202a'; g.fillRect(0, 0, w, h); const art = pack(id, 300, 460); if (art) { g.globalAlpha = 0.6; g.drawImage(art, 0, 120, 300, 150, 0, 0, w, h); g.globalAlpha = 1; } g.fillStyle = 'rgba(8,10,13,.35)'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(240,238,230,.4)'; g.lineWidth = 2; for (const y of [18, h - 92]) for (let i = 0; i < 4; i++) g.strokeRect(24 + i * 66, y, 53, 74); g.beginPath(); g.moveTo(14, h / 2); g.lineTo(w - 14, h / 2); g.stroke(); weave(w, h, 0.05); });
  at('arcade', (w, h) => { sky(w, h, '#05060d', '#121a33'); for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,255,255,${0.2 + (i % 5) * 0.15})`; g.fillRect((i * 73.7) % w, (i * 41.3) % (h * 0.8), 2, 2); } g.fillStyle = '#c9ced6'; g.beginPath(); g.moveTo(w / 2, h * 0.62); g.lineTo(w / 2 + 16, h * 0.8); g.lineTo(w / 2, h * 0.75); g.lineTo(w / 2 - 16, h * 0.8); g.fill(); for (const [x, y, r] of [[60, 70, 20], [220, 50, 14], [250, 120, 24], [110, 130, 12]]) { g.fillStyle = '#6e665c'; g.beginPath(); for (let i = 0; i < 9; i++) { const a = i * 0.7, q = r * (0.75 + 0.25 * ((i * 7) % 3) / 2); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); } text('Insert chip', w / 2, h * 0.91, w * 0.8, 24, '#e8a33d'); text('0041200', w - 60, 18, 100, 18, '#fff'); });
  at('till', (w, h) => { g.fillStyle = '#eceae4'; g.fillRect(0, 0, w, h); g.fillStyle = '#1d2226'; g.fillRect(0, 0, w, h * 0.13); g.fillStyle = '#31474a'; g.fillRect(w * 0.77, h * 0.13, w * 0.23, h); text('Next, please', w * 0.385, h * 0.55, w * 0.6, 24, '#5d6468'); });
  at('reader', (w, h) => { g.fillStyle = '#b9c2ac'; g.fillRect(0, 0, w, h); text('Ready', w / 2, h / 2, w * 0.8, 40, '#1d221a'); });
  at('recycle', (w, h) => { g.fillStyle = '#e9e6de'; g.fillRect(0, 0, w, h); text('Cartons', w / 2, h * 0.36, w * 0.8, 30, '#1b1c1e'); text('Flatten first', w / 2, h * 0.7, w * 0.8, 18, '#5a5b5e', {weight: 400}); });
  at('bot', (w, h) => { g.fillStyle = '#141517'; g.fillRect(0, 0, w, h); text('Rip-O-Matic', w / 2, h * 0.54, w * 0.86, 46, '#e8a33d'); });
  at('marquee', (w, h) => { sky(w, h, '#3a1512', '#12080a'); text('Belt Runner', w / 2, h * 0.54, w * 0.86, 50, '#ffcf8a'); });
  for (const k of '1234567890') at(`key:${k}`, (w, h) => { g.fillStyle = '#d8d6d0'; g.fillRect(0, 0, w, h); text(k, w / 2, h * 0.55, w, 46, '#0c0c0d'); g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(0, 0, w, h); });
  at('key:back', (w, h) => { g.fillStyle = '#c9912f'; g.fillRect(0, 0, w, h); g.strokeStyle = '#17181a'; g.lineWidth = 6; g.beginPath(); g.moveTo(44, h / 2); g.lineTo(17, h / 2); g.moveTo(29, h / 2 - 12); g.lineTo(16, h / 2); g.lineTo(29, h / 2 + 12); g.stroke(); });
  at('key:ok', (w, h) => { g.fillStyle = '#3f8f58'; g.fillRect(0, 0, w, h); text('OK', w / 2, h * 0.55, w * 0.8, 30, '#ffffff'); });
  for (const v of CHIPS) at(`chip:${v}`, (w, h) => { const [bg, fg] = CHIP_LOOK[v]; g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = 3; if (v >= 500) g.strokeRect(7, 7, w - 14, h - 14); else { g.beginPath(); g.arc(w / 2, h / 2, w * 0.4, 0, 7); g.stroke(); } text(v >= 100 ? String(v / 100) : `${v}c`, w / 2, h * 0.54, w * 0.7, v >= 500 ? 44 : 40, fg); g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(0, 0, w, h); });
  at('dial', (w, h) => { g.fillStyle = '#26282b'; g.fillRect(0, 0, w, h); g.translate(w / 2, h / 2); for (let i = 0; i < 40; i++) { g.rotate(Math.PI / 20); g.fillStyle = '#d9d7d1'; g.fillRect(-1, -46, 2, i % 5 ? 6 : 12); } });
  at('plate', (w, h) => { g.fillStyle = '#a8874e'; g.fillRect(0, 0, w, h); text('Far Survey', w / 2, h * 0.38, w * 0.8, 30, '#1b1509'); text('Cast bronze', w / 2, h * 0.7, w * 0.8, 17, '#3a2d12', {weight: 400}); });
  // Back of the fish tank: light falling through deep water.
  at('swatch', (w, h) => { sky(w, h, '#3d8ba0', '#04121b'); g.globalAlpha = 0.09; g.fillStyle = '#d8f4ff'; for (const [x, s, t] of [[0.12, 0.05, 0.16], [0.34, 0.03, 0.1], [0.52, 0.07, 0.2], [0.8, 0.04, 0.13]]) { g.beginPath(); g.moveTo(w * x, 0); g.lineTo(w * (x + s), 0); g.lineTo(w * (x + s + t), h * 0.8); g.lineTo(w * (x + t * 0.5), h * 0.8); g.closePath(); g.fill(); } g.globalAlpha = 1; });
  g.fillStyle = '#ffffff'; g.fillRect(1900, 960, 148, 64);
}
