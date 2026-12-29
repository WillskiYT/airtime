// The printed card, 500 x 700 units at any size: a narrow survey spine down the left carries the element, phase, catalogue
// number and duel numbers; the plate fills the rest above a name, a rule and the field note.
import {ELEMENT, elementMark, rarityMark, setMark} from './marks.js';
import {plate, preparePlate, makeCanvas, lru} from './plate.js';
import {FOOT, HEAD, lightFoil, paintSeals} from './wrap.js';
import {cardInfo, duelStats, FINISHES, setName, SPECIES} from '../data/cards.js';
import {createRng, hash} from '../core/rng.js';
import {PRODUCT} from '../data/products.js';
import {SET} from '../data/sets.js';

const TAU = Math.PI * 2, W = 500, HGT = 700, FONT = '"Red Hat Text", system-ui, sans-serif', BONE = '#e6dfd0';
const cards = lru(26e6), backs = lru(4e6), packs = lru(8e6), masks = lru(3e6);

// Text drawn before the fonts arrive would be cached in the wrong face, so the caches are dropped once they do.
export const fontsReady = Promise.all(['400 20px "Red Hat Text"', '600 20px "Red Hat Text"'].map((f) => document.fonts.load(f, 'Aa1'))).then(() => { for (const c of [cards, backs, packs, masks]) c.clear(); }, () => {});

const rr = (x, y, w, h, r) => { const p = new Path2D(); p.roundRect(x, y, w, h, r); return p; };
const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('')}`; };
const alpha = (h, a) => `rgba(${rgb(h).join(',')},${a})`;
const ramp = (c, x0, y0, x1, y1, stops) => { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach((s, i) => (Array.isArray(s) ? g.addColorStop(s[0], s[1]) : g.addColorStop(i / (stops.length - 1), s))); return g; };
function text(c, str, x, y, {weight = 400, size = 20, max = 0, color = BONE, align = 'left', space = 0, min = 9, stroke = 0} = {}) {
  const set = () => { c.font = `${weight} ${size}px ${FONT}`; if ('letterSpacing' in c) c.letterSpacing = `${(space * size).toFixed(2)}px`; };
  set(); const w = c.measureText(str).width; if (max && w > max) { size = Math.max(min, size * max / w); set(); }
  c.fillStyle = color; c.textAlign = align; c.textBaseline = 'alphabetic'; if (stroke) { c.strokeStyle = color; c.lineWidth = stroke; c.strokeText(str, x, y); } else c.fillText(str, x, y); const wide = c.measureText(str).width; if ('letterSpacing' in c) c.letterSpacing = '0px';
  return wide;
}
function wrap(c, str, max, size, weight = 400) {
  c.font = `${weight} ${size}px ${FONT}`;
  const lines = ['']; for (const word of str.split(' ')) { const t = lines.at(-1) ? `${lines.at(-1)} ${word}` : word; if (c.measureText(t).width > max && lines.at(-1)) lines.push(word); else lines[lines.length - 1] = t; }
  if (lines.length > 1 && !lines.at(-1).includes(' ')) { const a = lines.at(-2).split(' '); if (a.length > 2) { lines[lines.length - 1] = `${a.pop()} ${lines.at(-1)}`; lines[lines.length - 2] = a.join(' '); } }   // no single word on the last line
  return lines;
}
// Paper fibre and ink speckle, multiplied over every stock.
let grainTile = null;
function grain(c, a) {
  if (!grainTile) { grainTile = makeCanvas(128, 128); const g = grainTile.getContext('2d'), im = g.createImageData(128, 128), rng = createRng(9); for (let i = 0; i < im.data.length; i += 4) { const v = rng() < 0.03 ? 40 : 110 + rng() * 60; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255; } g.putImageData(im, 0, 0); }
  c.save(); c.globalAlpha = a; c.globalCompositeOperation = 'soft-light'; c.fillStyle = c.createPattern(grainTile, 'repeat'); c.fillRect(0, 0, W, HGT); c.restore();
}

// ---- Stock, inks and metal of each finish ----------------------------------------------------------------------------------
const GOLD = ['#8a6428', '#e9cf8f', '#b98c3e', '#f6e7ba', '#a67a30', '#dcbd76', '#7d5a22'], SILVER = ['#7e8086', '#dcdde2', '#9a9ca6', '#f2f2f6', '#8c8e98', '#cfd0d8'], COPPER = ['#5a2a18', '#d08a62', '#8a4526', '#e6b08c', '#6e3520'];
const STYLE = [
  {stock: '#ddd4c2', ink: '#1b1916', soft: '#5a5348', rule: '#8d8371', spine: 0.6, metal: null},
  {stock: '#d3d5d6', ink: '#17191b', soft: '#4d5257', rule: '#878d93', spine: 0.66, metal: null},
  {stock: '#17131f', ink: '#ece8f2', soft: '#a9a1b8', rule: '#6d6580', spine: 0.78, metal: SILVER},
  {stock: '#14110d', ink: '#efe4cb', soft: '#a99b7e', rule: '#7a6233', spine: 0.86, metal: GOLD},
  {stock: '#09080a', ink: '#d9bfae', soft: '#8d7568', rule: '#4a2c20', spine: 0.93, metal: COPPER},
  {stock: '#0d0e10', ink: '#f6f3ec', soft: '#cfcac0', rule: '#a9a59c', spine: 0.5, metal: null},
];
const ART = [76, 18, 406, 420], FULL = [18, 18, 464, 664], SPINE = [18, 18, 52, 664], X = 84, R = 482;
const modeOf = (f) => (f === 4 ? 'eclipse' : f === 5 ? 'nova' : 'std');
const plateSize = (f, k) => { const a = f === 5 ? FULL : ART; return [a[2] * k, a[3] * k]; };

// Lines that are pressed in metal on the stamped finishes. The same strokes make the foil mask.
function stamp(c, f, paint) {
  c.strokeStyle = c.fillStyle = paint; c.lineWidth = 1.6;
  if (f === 2) { c.strokeRect(12.5, 12.5, 475, 675); }
  if (f === 3) {
    c.lineWidth = 2.4; c.strokeRect(11, 11, 478, 678); c.lineWidth = 0.9; c.strokeRect(14.6, 14.6, 470.8, 670.8);
    // engine-turned band under the picture
    c.lineWidth = 0.8; for (const q of [0, 1, 2]) { c.beginPath(); for (let x = X; x <= R; x += 2) { const y = 447 + Math.sin((x - X) / 398 * TAU * 18 + q * 2.1) * 4.4; x === X ? c.moveTo(x, y) : c.lineTo(x, y); } c.stroke(); }
    c.lineWidth = 1.2; c.strokeRect(ART[0] - 1.5, ART[1] - 1.5, ART[2] + 3, ART[3] + 3);
  }
  if (f === 4) { c.lineWidth = 1.4; c.strokeRect(12, 12, 476, 676); }
}
function stars(c, seed, n, paint, box) { const rng = createRng(seed); c.fillStyle = paint; for (let i = 0; i < n; i++) { const s = rng() ** 4, r = 0.5 + s * 2.1; c.globalAlpha = 0.35 + s * 0.65; c.beginPath(); c.arc(box[0] + rng() * box[2], box[1] + rng() * box[3], r, 0, 7); c.fill(); } c.globalAlpha = 1; }

function drawFace(c, key, k) {
  const info = cardInfo(key), s = info.species, f = info.finish, el = ELEMENT[s.element].color, st = STYLE[f], d = duelStats(key), full = f === 5, metal = st.metal && ramp(c, 0, 0, W, HGT * 0.8, [...st.metal, ...st.metal]), ink = metal && f >= 3 ? metal : st.ink;
  c.save(); c.clip(rr(0, 0, W, HGT, 14)); c.fillStyle = st.stock; c.fillRect(0, 0, W, HGT);
  if (f === 1) { c.globalAlpha = 0.55; c.fillStyle = ramp(c, 0, 0, W, HGT, ['#eceef0', '#c3c8cd', '#e6e4ea', '#c6ced2', '#eef0f1', '#bfc4ca']); c.fillRect(0, 0, W, HGT); c.globalAlpha = 1; }
  if (f === 2) stars(c, 31, 150, '#d9d3ee', [0, 0, W, HGT]);
  grain(c, f > 1 ? 0.28 : 0.4);

  // Plate
  const a = full ? FULL : ART, p = plate(s, ...plateSize(f, k), modeOf(f)); c.drawImage(p.canvas, a[0], a[1], a[2], a[3]);
  if (f === 1) { c.save(); c.beginPath(); c.rect(...a); c.clip(); c.globalCompositeOperation = 'soft-light'; c.globalAlpha = 0.5; const film = ['#5a7f96', '#8a7aa8', '#a8848f', '#a39a70', '#6d9c88']; c.fillStyle = ramp(c, a[0], a[1], a[0] + a[2], a[1] + a[3], [...film, ...film, ...film]); c.fillRect(...a); c.restore(); }
  if (f === 2) { c.save(); c.beginPath(); c.rect(...a); c.clip(); c.globalCompositeOperation = 'color'; c.globalAlpha = 0.34; c.fillStyle = '#6a55a0'; c.fillRect(...a); c.globalCompositeOperation = 'screen'; stars(c, hash(s.id), 130, '#cfc6ea', a); c.restore(); }
  if (f === 3) { c.save(); c.globalCompositeOperation = 'color'; c.globalAlpha = 0.42; c.fillStyle = '#a07a38'; c.fillRect(...a); c.restore(); }
  if (full) { c.fillStyle = ramp(c, 0, 400, 0, 682, [[0, 'rgba(8,8,10,0)'], [0.34, 'rgba(8,8,10,.72)'], [1, 'rgba(8,8,10,.93)']]); c.fillRect(18, 400, 464, 282); }
  c.strokeStyle = alpha('#000000', 0.55); c.lineWidth = 1.2; c.strokeRect(a[0], a[1], a[2], a[3]);
  stamp(c, f, metal || st.ink);

  // Spine
  const deep = mix(el, '#0b0a0a', st.spine), pale = f >= 3 && metal ? metal : mix(el, '#f3ede0', 0.62);
  c.globalAlpha = full ? 0.82 : 1; c.fillStyle = deep; c.fillRect(...SPINE); c.globalAlpha = 1;
  c.strokeStyle = alpha('#ffffff', 0.05); c.lineWidth = 0.8; c.beginPath(); for (let y = 24; y < 682; y += 4) { c.moveTo(18, y); c.lineTo(70, y); } c.stroke();
  elementMark(c, s.element, 44, 48, 31, pale);
  for (let i = 0; i < 3; i++) { c.fillStyle = c.strokeStyle = pale; if (i < s.phase) c.fillRect(31, 76 + i * 8, 26, 3.6); else { c.globalAlpha = 0.4; c.fillRect(31, 77.4 + i * 8, 26, 1); c.globalAlpha = 1; } }
  c.save(); c.translate(49.5, 340); c.rotate(-Math.PI / 2); text(c, `${setName(s.set).toUpperCase()}   ${String(s.num).padStart(2, '0')} / 36`, 0, 0, {size: 15.5, weight: 600, align: 'center', space: 0.16, color: pale}); c.restore();
  c.strokeStyle = pale; c.globalAlpha = 0.45; c.lineWidth = 1; c.beginPath(); c.moveTo(28, 544); c.lineTo(60, 544); c.moveTo(28, 613); c.lineTo(60, 613); c.stroke(); c.globalAlpha = 1;
  for (const [v, t, y] of [[d.power, 'POWER', 583], [d.guard, 'GUARD', 652]]) { text(c, String(v), 44, y, {size: 38, weight: 600, align: 'center', color: f >= 3 && metal ? metal : '#f3ede0', max: 46}); text(c, t, 44.6, y + 17, {size: 9.6, weight: 600, align: 'center', space: 0.1, color: pale}); }

  // Words
  text(c, s.name, X, 488, {size: 35, weight: 600, max: 352, color: ink, space: -0.005}); rarityMark(c, s.rarity, 469, 476, 19, ink);
  c.strokeStyle = metal || st.rule; c.lineWidth = 1.2; c.beginPath(); c.moveTo(X, 503); c.lineTo(R, 503); c.stroke();
  let y = 531; const wide = R - X;
  if (d.ability.id !== 'none') {                                             // the ability's name leads its own sentence
    const lead = text(c, d.ability.name, X, y, {size: 20.5, weight: 600, color: ink}) + 9, words = d.ability.text.split(' '); let first = '';
    c.font = `400 20.5px ${FONT}`; while (words.length && c.measureText(`${first} ${words[0]}`).width < wide - lead) first += `${first ? ' ' : ''}${words.shift()}`;
    if (words.length === 1) { const q = first.split(' '); words.unshift(q.pop()); first = q.join(' '); }
    text(c, first, X + lead, y, {size: 20.5, color: st.ink}); y += 25; if (words.length) { text(c, words.join(' '), X, y, {size: 20.5, color: st.ink, max: wide}); y += 25; }
    y += 8;
  }
  for (const line of wrap(c, s.text, wide, 19.5)) { text(c, line, X, y, {size: 19.5, color: st.soft, max: wide}); y += 25; }
  text(c, `${ELEMENT[s.element].name}, phase ${s.phase}${f ? `, ${FINISHES[f].name}` : ''}`, X, 676, {size: 15, weight: 600, color: st.soft}); setMark(c, s.set, 470, 670, 24, f >= 2 && metal ? metal : st.soft);
  c.restore();
  c.strokeStyle = alpha('#000000', f > 1 ? 0.8 : 0.28); c.lineWidth = 1.6; c.stroke(rr(0.8, 0.8, W - 1.6, HGT - 1.6, 13));
}

// Wear a loupe can find. `clues` is latentGrade().clues, each part 0 to 3.
function drawWear(c, clues, seed) {
  const w = Object.fromEntries(clues.map((x) => [x.part, x.wear])), rng = createRng(hash(`${seed}:wear`));
  c.save(); c.clip(rr(0, 0, W, HGT, 14));
  for (const [x, y] of [[0, 0], [W, 0], [0, HGT], [W, HGT]]) for (let i = 0; i < w.corners * 9; i++) { c.fillStyle = i % 2 ? '#f4efe4' : '#cdc3b0'; c.beginPath(); c.arc(x + (rng() - 0.5) * 34, y + (rng() - 0.5) * 34, 1.5 + rng() * (2 + w.corners * 2.4), 0, TAU); c.fill(); }
  for (let i = 0; i < w.edges * 20; i++) { const side = rng.int(0, 3), t = rng(), l = 4 + rng() * 14; c.fillStyle = '#f1ebdf'; if (side < 2) c.fillRect(side ? W - 3 : 0, t * HGT, 1.4 + rng() * 3, l); else c.fillRect(t * W, side === 3 ? HGT - 3 : 0, l, 1.4 + rng() * 3); }
  c.lineCap = 'round'; for (let i = 0; i < w.surface * 6; i++) { const x = rng() * W, y = rng() * HGT, a = 0.3 + rng() * 0.8, l = 40 + rng() * 130; c.strokeStyle = alpha('#ffffff', 0.25 + rng() * 0.3); c.lineWidth = 0.7 + rng() * 1.1; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); }
  c.restore();
}

// Clear case with a printed label along the top.
function drawSlab(c, key, grade, inner) {
  const s = cardInfo(key).species, gem = grade >= 10;
  c.fillStyle = ramp(c, 0, 0, W, HGT, ['#e8ebec', '#c4cbcf', '#dfe4e6', '#b9c1c6']); c.fill(rr(0, 0, W, HGT, 16)); c.fillStyle = 'rgba(20,24,28,.16)'; c.fill(rr(40, 126, 420, 556, 8)); c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 2; c.stroke(rr(40, 126, 420, 556, 8)); c.stroke(rr(5, 5, 490, 690, 12));
  c.fillStyle = '#141516'; c.fillRect(24, 22, 452, 88); c.fillStyle = gem ? ramp(c, 372, 0, 476, 110, GOLD) : '#f1ede4'; c.fillRect(372, 26, 100, 80);
  text(c, s.name, 42, 62, {size: 25, weight: 600, max: 310, color: '#f1ede4'}); text(c, `${setName(s.set)} ${s.num}/36, ${FINISHES[cardInfo(key).finish].name}`, 42, 91, {size: 17.5, max: 310, color: '#a9adaf'});
  text(c, String(grade), 422, 85, {size: 54, weight: 600, align: 'center', color: '#141516'});
  c.drawImage(inner, 60, 137, 380, 532);
  c.fillStyle = ramp(c, 0, 0, W, HGT * 0.7, [[0, 'rgba(255,255,255,0)'], [0.4, 'rgba(255,255,255,0)'], [0.41, 'rgba(255,255,255,.13)'], [0.55, 'rgba(255,255,255,.07)'], [0.56, 'rgba(255,255,255,0)'], [1, 'rgba(255,255,255,0)']]); c.fill(rr(40, 126, 420, 556, 8));
  c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 1.6; c.stroke(rr(0.8, 0.8, W - 1.6, HGT - 1.6, 15));
}

export function drawCard(key, {w = 512, grade = null, clues = null} = {}) {
  w = Math.max(16, Math.round(w));
  const id = `${key}|${w}|${grade || 0}|${clues ? clues.map((x) => x.wear).join('') : ''}`, hit = cards.get(id);
  if (hit) return hit;
  const k = w / W, out = makeCanvas(w, w * 1.4), c = out.getContext('2d');
  c.imageSmoothingQuality = 'high'; c.scale(k, k);
  if (grade) drawSlab(c, key, grade, drawCard(key, {w: Math.round(w * 0.76)}));
  else { drawFace(c, key, k); if (clues) drawWear(c, clues, key); }
  return cards.set(id, out);
}
// Paints the plate a card needs for at most `ms`. True once drawCard(key, {w}) is quick.
export function prepareCard(key, w, ms = 6) {
  w = Math.max(16, Math.round(w)); if (cards.get(`${key}|${w}|0|`)) return true;
  const i = cardInfo(key); return preparePlate(i.species, ...plateSize(i.finish, w / W), modeOf(i.finish), ms);
}

// Red is film laid over the print, green is stamped metal, blue is star dust. The animal itself stays mostly clear of film.
export function foilMask(key, w = 200, from = 512) {
  const id = `${key}|${w}`, hit = masks.get(id); if (hit) return hit;
  const {finish: f, species: s} = cardInfo(key), out = makeCanvas(w, w * 1.4), c = out.getContext('2d'), k = w / W, a = f === 5 ? FULL : ART; c.scale(k, k); c.fillStyle = '#000'; c.fillRect(0, 0, W, HGT); c.globalCompositeOperation = 'lighter';
  if (f === 1) { c.fillStyle = 'rgb(56,0,0)'; c.fillRect(0, 0, W, HGT); c.fillStyle = 'rgb(180,0,0)'; c.fillRect(...a); }
  if (f === 2) { c.fillStyle = 'rgb(70,0,190)'; c.fillRect(0, 0, W, HGT); c.fillStyle = 'rgb(90,0,60)'; c.fillRect(...a); }
  if (f === 5) { c.fillStyle = 'rgb(225,0,60)'; c.fillRect(0, 0, W, HGT); }
  if (f) {                                                                   // same size as the printed plate, so it is already cached
    const p = plate(s, ...plateSize(f, from / W), modeOf(f)), cut = makeCanvas(a[2] * k, a[3] * k), g = cut.getContext('2d'); g.drawImage(p.figure, 0, 0, cut.width, cut.height); g.globalCompositeOperation = 'source-in'; g.fillStyle = f === 4 ? '#000' : f === 5 ? 'rgb(48,0,0)' : 'rgb(38,0,0)'; g.fillRect(0, 0, cut.width, cut.height);
    c.globalCompositeOperation = 'source-over'; if (f !== 4 && f !== 3) c.drawImage(cut, ...a);
  }
  const block = (x, y, ww, h, col) => { c.globalCompositeOperation = 'source-over'; c.fillStyle = col; c.fillRect(x, y, ww, h); };
  if (f === 5) { c.fillStyle = ramp(c, 0, 420, 0, 560, ['rgba(16,0,0,0)', 'rgba(16,0,0,1)']); c.fillRect(18, 420, 464, 262); block(...SPINE, 'rgb(20,0,0)'); }
  if (f === 1 || f === 2) block(...SPINE, f === 1 ? 'rgb(12,0,0)' : 'rgb(8,0,40)');
  if (f === 1) block(X, 450, R - X, 232, 'rgb(22,0,0)');
  c.globalCompositeOperation = 'source-over';
  if (f >= 2 && f < 5) { stamp(c, f, '#00ff00'); c.strokeStyle = '#00ff00'; c.lineWidth = 1.6; c.beginPath(); c.moveTo(X, 503); c.lineTo(R, 503); c.stroke(); setMark(c, s.set, 470, 670, 24, '#00ff00'); }
  if (f === 3 || f === 4) { text(c, s.name, X, 488, {size: 35, weight: 600, max: 352, color: '#00ff00', space: -0.005}); rarityMark(c, s.rarity, 469, 476, 19, '#00ff00'); elementMark(c, s.element, 44, 48, 31, '#00ff00'); const d = duelStats(key); text(c, String(d.power), 44, 583, {size: 38, weight: 600, align: 'center', color: '#00ff00', max: 46}); text(c, String(d.guard), 44, 652, {size: 38, weight: 600, align: 'center', color: '#00ff00', max: 46}); }
  if (f === 4) { c.fillStyle = 'rgb(255,0,0)'; c.globalAlpha = 0.5; c.fillRect(...a); c.globalAlpha = 1; }
  return masks.set(id, out);
}

// ---- Card back: a bearing chart in fine engraved line, the same either way up ----------------------------------------------
export function cardBack(w = 512) {
  w = Math.max(16, Math.round(w)); const hit = backs.get(w); if (hit) return hit;
  const k = w / W, out = makeCanvas(w, w * 1.4), c = out.getContext('2d'); c.scale(k, k);
  c.save(); c.clip(rr(0, 0, W, HGT, 14)); c.fillStyle = '#12161a'; c.fillRect(0, 0, W, HGT); const g = c.createRadialGradient(250, 350, 20, 250, 350, 420); g.addColorStop(0, '#22303a'); g.addColorStop(1, '#0d1013'); c.fillStyle = g; c.fillRect(0, 0, W, HGT); grain(c, 0.35);
  c.translate(250, 350); const line = (a, lw = 0.8) => { c.strokeStyle = alpha('#c9c1ae', a); c.lineWidth = Math.max(lw, 0.55 / k); };
  c.save(); c.beginPath(); c.rect(-224, -324, 448, 648); c.clip();
  for (let i = 0; i < 26; i++) { line(0.05 + (i % 5 === 0 ? 0.1 : 0.05)); c.beginPath(); const r = 92 + i * 14.5; for (let j = 0; j <= 180; j++) { const a = (j / 180) * TAU, q = r * (1 + 0.035 * Math.sin(a * 14 + i * 0.42) + 0.05 * Math.sin(a * 2 + 1)); j ? c.lineTo(Math.cos(a) * q, Math.sin(a) * q) : c.moveTo(q, 0); } c.stroke(); }
  c.restore();
  line(0.75, 1.6); c.strokeRect(-228, -328, 456, 656); line(0.3, 0.8); c.strokeRect(-221, -321, 442, 642);
  c.fillStyle = '#12171b'; c.beginPath(); c.arc(0, 0, 86, 0, TAU); c.fill(); line(0.85, 1.8); c.beginPath(); c.arc(0, 0, 86, 0, TAU); c.stroke(); line(0.5); c.beginPath(); c.arc(0, 0, 79, 0, TAU); c.stroke();
  for (let i = 0; i < 72; i++) { const a = (i / 72) * TAU, l = i % 18 === 0 ? 18 : i % 6 === 0 ? 11 : 5; line(i % 6 ? 0.4 : 0.85, i % 18 ? 0.9 : 2); c.beginPath(); c.moveTo(Math.cos(a) * 79, Math.sin(a) * 79); c.lineTo(Math.cos(a) * (79 - l), Math.sin(a) * (79 - l)); c.stroke(); }
  // two bodies on one orbit, each the other's reflection
  line(0.8, 1.4); c.save(); c.rotate(-0.5); c.beginPath(); c.ellipse(0, 0, 50, 20, 0, 0, TAU); c.stroke(); for (const s of [1, -1]) { c.fillStyle = '#12171b'; c.beginPath(); c.arc(s * 50, 0, 9, 0, TAU); c.fill(); c.fillStyle = alpha('#c9c1ae', 0.9); c.beginPath(); c.arc(s * 50, 0, 5.4, 0, TAU); c.fill(); } c.restore();
  c.beginPath(); c.arc(0, 0, 9, 0, TAU); c.stroke();
  for (const s of [0, Math.PI]) { c.save(); c.rotate(s); c.fillStyle = '#10151a'; c.fillRect(-92, 262, 184, 30); text(c, 'FAR SURVEY', 1.5, 283, {size: 17, weight: 600, align: 'center', space: 0.3, color: '#c9c1ae'}); c.restore(); }
  c.restore(); c.strokeStyle = 'rgba(0,0,0,.7)'; c.lineWidth = 1.6; c.stroke(rr(0.8, 0.8, W - 1.6, HGT - 1.6, 13));
  return backs.set(w, out);
}

// ---- Packs ------------------------------------------------------------------------------------------------------------------
const FRONT = {                                                              // cover animal of each booster
  pack_dawn: 'slagboar', prism_dawn: 'umbershrike', pack_rings: 'comahound', prism_rings: 'shepherdray',
  pack_abyss: 'wickangler', prism_abyss: 'sumpgulper', pack_fall: 'shroudvulture', prism_fall: 'furnacenautilus',
};
// Printed colours of a pack: base, body, and the bright one for lettering.
const BODY = {dawn: ['#2b0d08', '#7a1f12', '#ffb347'], rings: ['#06211f', '#0d5a52', '#8ff0cf'], abyss: ['#071430', '#12409a', '#8fd0ff'], fall: ['#260d2c', '#6d1f63', '#ffc06a']};
// `flat` leaves out the light, for the wrapper in the hand, which is lit for real.
export function packArt(productId, w = 330, h = Math.round(w * 1.545), {flat = false} = {}) {
  w = Math.max(16, Math.round(w)); h = Math.max(16, Math.round(h));
  const p = PRODUCT[productId]; if (!p?.set) return null;                    // only boosters and their boxes carry set art
  const prism = p.tier === 'prism', id = `${prism}|${p.set}|${w}|${h}|${flat}`, hit = packs.get(id); if (hit) return hit;
  const sp = SPECIES.find((s) => s.line === FRONT[`${prism ? 'prism' : 'pack'}_${p.set}`] && s.phase === 3), out = makeCanvas(w, h), c = out.getContext('2d', {willReadFrequently: true}), k = w / 330, H = h / k;
  // Bare silver at both ends, and between them one print from edge to edge: the name, the creature, what is inside.
  const y0 = H * HEAD, y1 = H * (1 - FOOT), ph = y1 - y0, ay = y0 + ph * 0.17, ah = y1 - ay, [lo, hi, glow] = BODY[p.set], art = plate(sp, 330 * k, ah * k, prism ? 'nova' : 'std');
  c.scale(k, k); c.fillStyle = lo; c.fillRect(0, 0, 330, H); c.drawImage(art.canvas, 0, ay, 330, ah);
  c.save(); c.globalCompositeOperation = 'soft-light'; c.fillStyle = ramp(c, 0, y0, 0, y1, [hi, glow, hi]); c.globalAlpha = 0.85; c.fillRect(0, y0, 330, ph); c.restore();
  if (prism) { c.save(); c.globalCompositeOperation = 'overlay'; c.globalAlpha = 0.5; const film = ['#7fd4f9', '#b892ff', '#ff97b8', '#ffe07c', '#7ff0b0']; c.fillStyle = ramp(c, 0, y0, 330, y1, [...film, ...film]); c.fillRect(0, y0, 330, ph); c.restore(); }
  c.fillStyle = hi; c.fillRect(0, y0, 330, ay - y0 + 0.5);
  for (const [a, b, q] of [[ay, ay + ph * 0.17, 1], [y1, y1 - ph * 0.22, 0.92]]) { c.fillStyle = ramp(c, 0, a, 0, b, [[0, alpha(hi, q)], [0.5, alpha(hi, q * 0.5)], [1, alpha(hi, 0)]]); c.fillRect(0, Math.min(a, b), 330, Math.abs(a - b)); }
  const name = SET[p.set].name.toUpperCase(), ty = y0 + ph * 0.135, face = {size: 54, weight: 800, align: 'center', space: 0.01, max: 290};
  c.save(); c.lineJoin = 'round'; c.shadowColor = 'rgba(0,0,0,.55)'; c.shadowBlur = 7 * k; c.shadowOffsetY = 3 * k;
  text(c, name, 165, ty, {...face, color: '#0d0d10', stroke: 9}); c.restore(); text(c, name, 165, ty, {...face, color: glow, stroke: 3.4}); text(c, name, 165, ty, {...face, color: ramp(c, 0, ty - 34, 0, ty + 4, ['#ffffff', '#fbf3de', glow])});
  const by = y0 + ph * 0.17, bw = prism ? 176 : 164; c.fillStyle = prism ? '#e8eaed' : '#0d0d10'; c.fillRect(165 - bw / 2, by, bw, 19); text(c, prism ? 'PRISM CARD GAME' : 'FAR SURVEY CARD GAME', 165, by + 13.8, {size: 12, weight: 700, align: 'center', space: 0.1, max: bw - 14, color: prism ? '#17191b' : '#f6f0e2'});
  setMark(c, p.set, 104, y1 - 25, 26, glow); text(c, '7 GAME CARDS', 124, y1 - 18.6, {size: 17.5, weight: 700, space: 0.03, max: 130, color: glow});
  c.setTransform(1, 0, 0, 1, 0, 0); paintSeals(c, out.width, out.height, flat);
  if (!flat) lightFoil(c, out.width, out.height, prism ? 1 : 0.75);
  return packs.set(id, out);
}
