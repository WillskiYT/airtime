// Small symbols: elements, rarities and sets. Each reads by shape alone, so colour is never the only clue.
import {ELEMENTS} from '../data/cards.js';

const TAU = Math.PI * 2, INK = '#15140f', BONE = '#e6dfd0';
export const ELEMENT = Object.fromEntries(ELEMENTS.map((e) => [e.id, e]));
// The same silhouettes the interface uses, on a 24-unit square.
const PATHS = {
  flare: 'M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 1.5-4.5 2.5-6 .7 1.6 1.4 2.3 2.3 2.6C10.500 7.500 11 4.500 12 2z',
  frost: 'M12 2l3.5 6.5L22 12l-6.500 3.500L12 22l-3.500-6.500L2 12l6.500-3.500z',
  void: 'M16.5 3.500A9.500 9.500 0 1 0 20.500 16 7.500 7.500 0 0 1 16.500 3.500z',
  bloom: 'M12 12c-5-1-7-4-7-9 5 0 7 3 7 9zM12 12c5-1 7-4 7-9-5 0-7 3-7 9zM11 12h2v10h-2z',
  pulse: 'M2 10.500h5L10 3l4.500 14L17 10.500h5v3h-3L14.500 22 10 9.500l-1.500 4H2z',
  ore: 'M7 3h10l5 8-10 11L2 11z',
};
export function elementMark(c, id, x, y, size, color = INK) {
  c.save(); c.translate(x - size / 2, y - size / 2); c.scale(size / 24, size / 24); c.fillStyle = color; c.fill(new Path2D(PATHS[id])); c.restore();
}

// Rarity as a survey bearing: a dot, a dot between two bars, a cut lozenge, a lozenge inside a square ring.
export function rarityMark(c, id, x, y, s, color = INK) {
  c.save(); c.translate(x, y); c.scale(s / 2, s / 2); c.fillStyle = c.strokeStyle = color; c.lineWidth = 0.2; c.lineJoin = 'miter';
  const gem = (r) => { c.beginPath(); c.moveTo(0, -r); c.lineTo(r * 0.72, 0); c.lineTo(0, r); c.lineTo(-r * 0.72, 0); c.closePath(); };
  if (id === 'common') { c.beginPath(); c.arc(0, 0, 0.36, 0, TAU); c.fill(); }
  else if (id === 'uncommon') { c.beginPath(); c.arc(0, 0, 0.34, 0, TAU); c.fill(); c.fillRect(-0.82, -0.72, 0.2, 1.44); c.fillRect(0.62, -0.72, 0.2, 1.44); }
  else if (id === 'rare') { gem(1); c.fill(); }
  else { gem(0.62); c.fill(); gem(1.12); c.lineWidth = 0.15; c.stroke(); }
  c.restore();
}

// One-line engravings: a horizon, a ringed body, a sounding line, a falling body. Drawn in a unit circle.
const SETS_ART = {
  dawn(c) { c.beginPath(); c.arc(0, 0.12, 0.42, Math.PI, 0); c.stroke(); for (const [y, w] of [[0.12, 0.78], [0.34, 0.6], [0.54, 0.36]]) { c.beginPath(); c.moveTo(-w, y); c.lineTo(w, y); c.stroke(); } },
  rings(c) { c.beginPath(); c.arc(0, 0, 0.3, 0, TAU); c.stroke(); for (const r of [0.6, 0.8]) { c.beginPath(); c.ellipse(0, 0, r, r * 0.3, -0.45, -0.3, Math.PI + 0.3); c.stroke(); } },
  abyss(c) { for (const [y, w] of [[-0.44, 0.62], [-0.2, 0.72]]) { c.beginPath(); c.moveTo(-w, y); c.lineTo(w, y); c.stroke(); } c.beginPath(); c.moveTo(0, -0.76); c.lineTo(0, 0.36); c.stroke(); c.beginPath(); c.moveTo(-0.17, 0.36); c.lineTo(0.17, 0.36); c.lineTo(0, 0.8); c.closePath(); c.fill(); },
  fall(c) { c.beginPath(); c.arc(-0.2, 0.26, 0.24, 0, TAU); c.fill(); for (const [x, y, l] of [[0.02, 0.0, 0.66], [-0.28, -0.12, 0.5], [0.12, 0.3, 0.46]]) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + l * 0.72, y - l * 0.72); c.stroke(); } },
};
// A set seal: thin ring and engraving. Without a colour it carries its own dark disc, so it reads on anything.
export function setMark(c, setId, x, y, size, color = null) {
  c.save(); c.translate(x, y); c.scale(size / 2, size / 2); c.lineCap = 'butt'; c.lineJoin = 'miter';
  if (!color) { c.fillStyle = '#131415'; c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.fill(); }
  c.strokeStyle = c.fillStyle = color || BONE; c.lineWidth = 0.09; c.beginPath(); c.arc(0, 0, 0.94, 0, TAU); c.stroke();
  c.lineWidth = 0.11; c.scale(0.86, 0.86); SETS_ART[setId](c); c.restore();
}
