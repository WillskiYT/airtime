// Printed and painted things on the station: signs, notices and posters. One sheet, drawn at start-up.
import {fitText} from './art.js';

export const SHEET = [2048, 1280];
const [W, H] = SHEET, TEXT = '"Red Hat Text",system-ui,sans-serif';
const G = (x, y, w, h) => [x / W, 1 - (y + h) / H, (x + w) / W, 1 - y / H];
export const SIGN = {
  name: G(0, 0, 1536, 240), pad: G(0, 250, 760, 130), crew: G(770, 250, 380, 90), deck: G(1160, 250, 560, 90), exit: G(770, 350, 380, 80), let: G(0, 390, 380, 280),
  ad0: G(1540, 0, 250, 380), ad1: G(1796, 0, 250, 380), hours: G(400, 440, 200, 280), idle: G(620, 440, 500, 310), papers: G(1140, 390, 650, 450), grade: G(0, 680, 380, 150), enter: G(0, 1030, 260, 246),
  b: G(1800, 390, 240, 240), letB: G(1800, 640, 240, 200), entry: G(940, 836, 190, 184),
  open: G(0, 840, 460, 170), closed: G(470, 840, 460, 170), ...Object.fromEntries([0, 1, 2, 3, 4].map((i) => [`bay${i}`, G(1140 + i * 130, 850, 120, 120)])),
};
export function paintSigns(cv, state, cards) {
  const g = cv.getContext('2d');
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
  const at = (key, fn) => { const [u0, v0, u1, v1] = SIGN[key], w = (u1 - u0) * W, h = (v1 - v0) * H; g.save(); g.translate(u0 * W, (1 - v1) * H); g.beginPath(); g.rect(0, 0, w, h); g.clip(); fn(w, h); g.restore(); };
  const fill = (c, w, h) => { g.fillStyle = c; g.fillRect(0, 0, w, h); };
  const text = (t, x, y, w, s, color, o = {}) => fitText(g, t, x, y, w, s, {color, font: TEXT, weight: 600, ...o});
  at('name', (w, h) => { fill('#0b0c0d', w, h); for (const b of [34, 14, 0]) { g.shadowColor = '#ffb765'; g.shadowBlur = b; fitText(g, state.shopName || 'Holo Harbor', w / 2, h * 0.52, w * 0.92, h * 0.6, {color: '#fff3df'}); } });
  at('pad', (w, h) => { fill('#2a2b2d', w, h); text('Deliveries', w / 2, h * 0.55, w * 0.9, h * 0.8, '#d6a92c'); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.5; for (let i = 0; i < 400; i++) { g.fillStyle = '#2a2b2d'; g.fillRect((i * 97.3) % w, (i * 53.7) % h, 1 + i % 9, 1 + i % 4); } });
  at('crew', (w, h) => { fill('#17181a', w, h); text('Staff only', w / 2, h * 0.54, w * 0.86, h * 0.56, '#e9e6de'); });
  at('deck', (w, h) => { fill('#101113', w, h); text('Harbor deck, units 1 to 5', w / 2, h * 0.54, w * 0.88, h * 0.5, '#f2f1ec'); });
  at('exit', (w, h) => { fill('#101113', w, h); text('Shuttle bay', w / 2, h * 0.54, w * 0.86, h * 0.56, '#e8a33d'); });
  at('let', (w, h) => { fill('#e9e6de', w, h); g.fillStyle = '#1b1c1e'; g.fillRect(0, 0, w, h * 0.34); text('Unit to let', w / 2, h * 0.18, w * 0.86, h * 0.2, '#f4f2ec'); text('36 square metres, power and air included', w / 2, h * 0.5, w * 0.84, h * 0.1, '#1b1c1e', {lines: 2}); text('Ask at the harbor office or order this module from your station console.', w / 2, h * 0.77, w * 0.84, h * 0.075, '#55575b', {lines: 3, weight: 400}); });
  at('b', (w, h) => { fill('#0b0c0d', w, h); for (const b of [26, 10, 0]) { g.shadowColor = '#ffb765'; g.shadowBlur = b; fitText(g, 'B', w / 2, h * 0.54, w * 0.8, h * 0.78, {color: '#fff3df'}); } });
  at('letB', (w, h) => { fill('#e9e6de', w, h); g.fillStyle = '#1b1c1e'; g.fillRect(0, 0, w, h * 0.36); text('Building B', w / 2, h * 0.19, w * 0.84, h * 0.2, '#f4f2ec'); text('To let', w / 2, h * 0.54, w * 0.8, h * 0.2, '#7d2a22'); text('Own entrance, door through to unit 3', w / 2, h * 0.8, w * 0.86, h * 0.1, '#1b1c1e', {lines: 2}); });
  at('entry', (w, h) => { fill('#e9e6de', w, h); g.fillStyle = '#7d2a22'; g.fillRect(8, 8, w - 16, h - 16); text('Building B', w / 2, h * 0.27, w * 0.74, h * 0.15, '#f4e9dc'); g.fillStyle = '#e9c9a8'; g.fillRect(w * 0.2, h * 0.4, w * 0.6, 3); text('Please use the main entrance', w / 2, h * 0.65, w * 0.76, h * 0.15, '#ffffff', {lines: 3}); });
  at('hours', (w, h) => { fill('#16171a', w, h); text('Opening hours', w / 2, h * 0.14, w * 0.84, 24, '#f4f2ec'); ['Every day', '09:00 to 21:00', 'Singles, sealed', 'and table play'].forEach((t, i) => text(t, w / 2, h * (0.36 + i * 0.13), w * 0.84, 19, i === 1 ? '#e8a33d' : '#c9c6bd', {weight: 400})); });
  at('idle', (w, h) => { fill('#0c0e10', w, h); g.fillStyle = '#e8a33d'; g.fillRect(28, 28, 5, 40); text('Station console', 48, 49, w * 0.6, 30, '#f4f4f2', {align: 'left'}); ['Order stock', 'Rooms and finishes', 'Bills and books', 'Crew'].forEach((t, i) => { g.fillStyle = '#171a1d'; g.fillRect(28 + (i % 2) * 228, 96 + (i >> 1) * 92, 216, 80); text(t, 46 + (i % 2) * 228, 136 + (i >> 1) * 92, 180, 20, '#d9d8d3', {align: 'left', weight: 400}); }); text('Lean in to use', 28, h - 22, w * 0.6, 15, '#7d8186', {align: 'left', weight: 400}); });
  at('papers', (w, h) => {
    fill('#8a6a45', w, h);
    for (let i = 0; i < 5200; i++) { g.fillStyle = ['#7a5b39', '#9b7a52', '#6b4e30', '#a78660'][i % 4]; g.globalAlpha = 0.55; g.fillRect((i * 137.31) % w, (i * 71.77) % h, 1.5 + i % 3, 1.5 + i % 2); } g.globalAlpha = 1;
    const sheet = (x, y, sw, sh, rot, bg, fn) => { g.save(); g.translate(x, y); g.rotate(rot); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 9; g.shadowOffsetY = 4; g.fillStyle = bg; g.fillRect(0, 0, sw, sh); g.shadowColor = 'transparent'; fn(sw, sh); g.fillStyle = '#b3322a'; g.beginPath(); g.arc(sw / 2, 9, 5, 0, 7); g.fill(); g.restore(); };
    const lines = (sw, y, n) => { g.fillStyle = '#9a9890'; for (let i = 0; i < n; i++) g.fillRect(16, y + i * 13, (sw - 32) * (0.95 - (i * 0.37 % 0.4)), 3); };
    sheet(30, 34, 190, 250, -0.02, '#f1eee6', (a, b) => { text('Table night', a / 2, 42, a * 0.8, 24, '#1b1c1e'); lines(a, 72, 6); g.fillStyle = '#1f2e3d'; g.fillRect(16, 168, a - 32, 60); text('Fridays, 18:00', a / 2, 199, a * 0.7, 20, '#f1eee6'); });
    sheet(248, 26, 170, 220, 0.015, '#e9e2cf', (a) => { text('Licences', a / 2, 40, a * 0.8, 22, '#1b1c1e'); lines(a, 66, 10); });
    sheet(446, 40, 172, 180, -0.012, '#f4f2ec', (a) => { text('Help wanted', a / 2, 40, a * 0.8, 22, '#7d2a22'); lines(a, 66, 7); });
    sheet(262, 268, 190, 150, -0.03, '#efe6c4', (a) => { text('Goals this week', a / 2, 36, a * 0.8, 20, '#1b1c1e'); lines(a, 60, 5); });
    sheet(474, 244, 140, 176, 0.03, '#dfe5e8', (a) => { text('Rent due', a / 2, 38, a * 0.8, 20, '#1b1c1e'); lines(a, 62, 7); });
    sheet(48, 306, 176, 112, 0.02, '#f1eee6', (a) => { text('Lost: one lucky die', a / 2, 34, a * 0.84, 18, '#1b1c1e'); lines(a, 56, 3); });
  });
  at('grade', (w, h) => { fill('#141517', w, h); g.fillStyle = '#e8a33d'; g.fillRect(0, h - 8, w, 8); text('Card grading', w / 2, h * 0.36, w * 0.86, 44, '#f4f2ec'); text('Drop sealed envelopes here', w / 2, h * 0.7, w * 0.86, 22, '#b9b6ae', {weight: 400}); });
  at('enter', (w, h) => { fill('#e9e6de', w, h); g.fillStyle = '#1f5a3c'; g.fillRect(10, 10, w - 20, h - 20); text('Welcome', w / 2, h * 0.36, w * 0.76, h * 0.22, '#ffffff'); g.fillStyle = '#bfe0c9'; g.fillRect(w * 0.2, h * 0.53, w * 0.6, 3); text('Come on through', w / 2, h * 0.7, w * 0.74, h * 0.13, '#e2f2e6'); });
  const neon = (key, t, c, on) => at(key, (w, h) => { fill('#0a0b0c', w, h); g.strokeStyle = c; g.lineWidth = 6; for (const b of on ? [28, 10] : [0]) { g.shadowColor = c; g.shadowBlur = b; g.beginPath(); g.roundRect(20, 20, w - 40, h - 40, 26); g.stroke(); fitText(g, t, w / 2, h * 0.53, w * 0.74, h * 0.5, {color: on ? '#fff4ea' : c, font: TEXT}); } });
  neon('open', 'Open', '#ff6a3d', true); neon('closed', 'Closed', '#7d8790', false);
  for (const [k, id] of [['ad0', 'pack_dawn'], ['ad1', 'pack_rings']]) at(k, (w, h) => {
    fill('#101215', w, h); let art = null; try { art = cards?.packArt?.(id, 300, 460); } catch { /* poster stays plain */ }
    if (art) { g.save(); g.filter = 'blur(14px)'; g.globalAlpha = 0.55; g.drawImage(art, -60, -50, w + 120, h + 100); g.restore(); g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = 24; g.drawImage(art, w * 0.2, h * 0.08, w * 0.6, w * 0.6 * 1.54); g.shadowColor = 'transparent'; }
    g.fillStyle = 'rgba(8,9,10,.82)'; g.fillRect(0, h * 0.78, w, h * 0.22); text(k === 'ad0' ? 'Boosters in stock, unit 3' : 'Table play every night', w / 2, h * 0.89, w * 0.84, 26, '#f4f2ec', {lines: 2});
  });
  for (let i = 0; i < 5; i++) at(`bay${i}`, (w, h) => { fill('#17181a', w, h); text(String(i + 1), w / 2, h * 0.54, w * 0.8, 84, '#e9e6de'); });
  g.fillStyle = '#ffffff'; g.fillRect(1900, H - 80, 148, 80);                    // the plain spot untextured faces sample
}
