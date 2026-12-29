// Models for every entry in data/furniture.js. Local space matches the catalogue: origin at floor centre, front +z.
// Shelves, racks and card stands read their slot positions from the catalogue, so stock always lands on a surface.
import {Geo} from './build.js';
import {FURN, CARD_SIZE} from '../data/furniture.js';
import {CHIPS} from '../core/money.js';
import {DECAL, CHIP_LOOK} from './decals.js';

const PI = Math.PI, H = PI / 2, LED = '#ffe6c4', [CW, CH] = CARD_SIZE;
const uniq = (a) => [...new Set(a.map((v) => +v.toFixed(3)))].sort((x, y) => x - y);
const flat = (g, w, d, o) => g.quad(w, d, {...o, rx: -H});                     // textured rectangle lying on a surface
const feet = (g, w, d, o = {}) => { for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.cyl(0.018, 0.022, o.h || 0.02, {x: sx * w / 2, z: sz * d / 2, seg: 10, m: 'rubber', r: 0.002}); };
const STEEL = {m: 'steel'}, OAK = {m: 'oak'};

// Retail gondola: steel uprights and back panel, timber or steel boards, ticket rail and a light under every board.
function shelf(g, t, {board = OAK, back = '#2a2b2d', crown = 0} = {}) {
  const [w, h, d] = t.size, tiers = uniq(t.slots.map((s) => s.y)), cols = uniq(t.slots.map((s) => s.x)), both = t.slots.some((s) => s.face < 0), sh = t.slots[0].h, sides = both ? [1, -1] : [1];
  const zb = both ? 0 : -d / 2 + 0.02;
  g.box(w - 0.06, tiers[0] - 0.05, d - 0.05, {y: 0.02, m: 'steel'}); feet(g, w - 0.1, d - 0.08);
  for (const s of [-1, 1]) {
    for (const z of both ? [-d / 2 + 0.02, 0, d / 2 - 0.02] : [-d / 2 + 0.02, d / 2 - 0.02]) g.box(0.03, h - 0.02, 0.03, {x: s * (w / 2 - 0.015), y: 0.02, z, ...STEEL});
    g.box(0.008, h - 0.12, d - 0.06, {x: s * (w / 2 - 0.013), y: 0.08, r: 0, m: 'steel', c: '#242528'}); g.box(0.03, 0.03, d - 0.02, {x: s * (w / 2 - 0.015), y: h - 0.03, ...STEEL});
  }
  g.box(w - 0.05, h - 0.1, 0.012, {y: 0.08, z: zb, r: 0, m: 'steel', c: back}); for (let i = 1; i < 14; i++) for (const s of sides) g.box(w - 0.07, 0.004, 0.003, {y: 0.1 + i * (h - 0.16) / 14, z: zb + s * 0.0075, r: 0, m: 'steel', c: '#111214', skip: ['back', 'left', 'right']});
  const levels = [...tiers, tiers.at(-1) + sh + 0.05].filter((y) => y < h + 0.02);
  levels.forEach((y, i) => {
    const top = i === levels.length - 1, th = 0.024, Y = top ? Math.min(y, h - th) : y - th;
    g.box(w - 0.055, th, d - 0.012, {y: Y, r: 0.002, ...board});
    for (const s of sides) {
      if (!top) { g.box(w - 0.06, 0.052, 0.005, {y: y - 0.076, z: s * (d / 2 - 0.004), r: 0.001, m: 'steel', c: '#17181a'}); g.box(w - 0.06, 0.004, 0.012, {y: y - 0.026, z: s * (d / 2 - 0.002), r: 0, m: 'iron'}); }
      if (i) { const ly = Y - (top ? 0.012 : 0.012), lz = s * (d / 2 - 0.035); g.box(w - 0.12, 0.012, 0.02, {y: ly, z: lz, r: 0, m: 'iron'}); g.box(w - 0.14, 0.004, 0.012, {y: ly - 0.004, z: lz - s * 0.002, r: 0, c: LED, glow: 3.2}); }
    }
  });
  if (cols.length > 1) tiers.forEach((y) => { for (const s of sides) g.box(0.012, 0.01, both ? d / 2 - 0.08 : d - 0.12, {y, z: both ? s * (d / 4) : 0, r: 0, m: 'oak'}); });
  if (crown) g.box(w, crown, 0.02, {y: h - crown, z: d / 2 - 0.01, ...STEEL});
}
// Boltless warehouse racking: slotted posts, box beams, wire decks.
function rack(g, t) {
  const [w, h, d] = t.size, tiers = uniq(t.rackSlots.map((s) => s.y)), xs = t.rackSlots.length > 6 ? [-1, 0, 1] : [-1, 1], post = '#2f4560', beam = '#a8561f';
  for (const sx of xs) for (const sz of [-1, 1]) {
    const x = sx * (w / 2 - 0.025), z = sz * (d / 2 - 0.025);
    g.box(0.05, h, 0.05, {x, z, m: 'plastic', c: post, rough: 0.5}); g.box(0.09, 0.006, 0.09, {x, z, m: 'chrome', r: 0.001}); for (let y = 0.12; y < h - 0.06; y += 0.075) g.box(0.01, 0.026, 0.002, {x, y, z: z + sz * 0.0255, r: 0, m: 'rubber', c: '#0c0d0e', skip: ['left', 'right', 'top', 'bottom', sz > 0 ? 'back' : 'front']});
  }
  for (const x of xs) for (let i = 0; i < 4; i++) g.tube([[x * (w / 2 - 0.025), 0.15 + i * (h - 0.3) / 4, (i % 2 ? 1 : -1) * (d / 2 - 0.05)], [x * (w / 2 - 0.025), 0.15 + (i + 1) * (h - 0.3) / 4, (i % 2 ? -1 : 1) * (d / 2 - 0.05)]], 0.007, {seg: 1, tubeSeg: 5, m: 'plastic', c: post});
  for (const y of tiers) {
    for (const s of [-1, 1]) g.box(w - 0.05, 0.055, 0.032, {y: y - 0.062, z: s * (d / 2 - 0.028), m: 'plastic', c: beam, rough: 0.5});
    for (let i = 0, n = Math.round((w - 0.1) / 0.055); i <= n; i++) g.box(0.004, 0.004, d - 0.06, {x: -w / 2 + 0.05 + i * (w - 0.1) / n, y: y - 0.006, r: 0, m: 'chrome', skip: ['bottom', 'front', 'back']}); for (let i = 0; i < 5; i++) g.box(w - 0.08, 0.004, 0.004, {y: y - 0.01, z: -d / 2 + 0.08 + i * (d - 0.16) / 4, r: 0, m: 'chrome', skip: ['bottom']});
  }
  g.box(w - 0.05, 0.05, 0.03, {y: h - 0.08, z: -d / 2 + 0.028, m: 'plastic', c: beam}); g.box(w - 0.05, 0.05, 0.03, {y: h - 0.08, z: d / 2 - 0.028, m: 'plastic', c: beam});
}
// Stacking chair: bent tube frame with a ply seat and back. `face` is the way the sitter looks.
function chair(g, s) {
  g.within({x: s.x, z: s.z, ry: s.face * H}, () => {
    for (const q of [-1, 1]) { g.tube([[q * 0.2, 0.01, 0.2], [q * 0.19, 0.3, 0.19], [q * 0.18, 0.44, 0.17], [q * 0.18, 0.445, -0.1], [q * 0.18, 0.45, -0.17], [q * 0.17, 0.62, -0.215], [q * 0.165, 0.84, -0.25]], 0.0095, {seg: 15, tubeSeg: 6, ...STEEL}); g.tube([[q * 0.18, 0.44, -0.12], [q * 0.2, 0.2, -0.2], [q * 0.205, 0.01, -0.235]], 0.0095, {seg: 4, tubeSeg: 6, ...STEEL}); for (const z of [0.2, -0.235]) g.cyl(0.013, 0.013, 0.02, {x: q * 0.202, z, seg: 8, m: 'rubber', r: 0}); }
    g.within({y: 0.455, z: 0.01}, () => g.plate(0.4, 0.4, 0.014, {rad: 0.07, seg: 5, m: 'ply', c: '#8f6b45', r: 0.003})); g.within({y: 0.66, z: -0.215, rx: -0.13}, () => g.slab(0.38, 0.2, 0.012, {rad: 0.05, seg: 5, m: 'ply', c: '#8f6b45', r: 0.003, grain: 0}));
  });
}
const frameLegs = (g, w, d, h) => { for (const sx of [-1, 1]) { for (const sz of [-1, 1]) g.box(0.04, h, 0.04, {x: sx * (w / 2 - 0.02), z: sz * (d / 2 - 0.02), ...STEEL}); g.box(0.04, 0.04, d - 0.08, {x: sx * (w / 2 - 0.02), y: h - 0.04, ...STEEL}); } for (const sz of [-1, 1]) g.box(w - 0.08, 0.04, 0.04, {z: sz * (d / 2 - 0.02), y: h - 0.04, ...STEEL}); feet(g, w - 0.04, d - 0.04, {h: 0.012}); };

// Counter parts, shared with picking and the live till. Counter space: staff stand at -z, so +x is their left.
// The card reader waits on the shelf under the top (`dock`) and comes up for a card. The drawer slides out for chips.
export const TILL = {
  reader: {x: -0.02, y: 1.17, z: -0.52, tilt: 0.98, w: 0.17, d: 0.33, key: 0.044, step: 0.05}, dock: {x: -0.06, y: 0.752, z: -0.215, tilt: 0.16, d: 0.33},
  drawer: {x: -0.53, y: 1.046, z: -0.452, tilt: 0, w: 0.56, d: 0.27, out: 0.28}, box: {x: -0.53, w: 0.62, h: 0.1, z0: -0.3, z1: 0.16},
  dish: {x: -0.05, z: -0.24, w: 0.28, d: 0.2}, screen: {x: -0.53, y: 1.37, z: -0.02, w: 0.45, h: 0.328, turn: 0.26, tilt: 0.26}, hand: {x: 0, y: 1.16, z: 0.46, r: 0.17},
  pole: {x: -0.26, y: 1.36, z: 0.12, w: 0.16, h: 0.07}, goods: {x0: -0.2, x1: 0.38, z0: -0.18, z1: 0.24}, bag: {x: 0.62, z: 0.04, turn: -0.42},
};
// Keys in reader space: x to the cashier's right, y up the sloped face.
export const KEYS = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], ['back', '0', 'ok']].flatMap((row, r) => row.map((k, c) => ({part: `key:${k}`, x: (c - 1) * TILL.reader.step, y: 0.034 - r * TILL.reader.step})));
export const TRAYS = CHIPS.map((v, i) => { const big = v >= 500, n = big ? 5 : 6, k = big ? i : i - 5, w = TILL.drawer.w - 0.03; return {part: `chip:${v}`, value: v, x: ((k + 0.5) / n - 0.5) * w, y: big ? 0.063 : -0.063, w: w / n - 0.007, h: 0.118, big}; });
// Turns a counter part's own frame (x right, y up the slope, z out of it) into counter space.
export const partFrame = (p) => ({x: p.x, y: p.y + Math.sin(p.tilt) * p.d / 2, z: p.z, ry: PI, rx: -(H - p.tilt)});

// Packing tape over the seam of a storage carton, folded a little way down the front.
const tape = (g, x, y, d, drop) => { const o = {m: 'gloss', c: '#8f6d45', rough: 0.3}; g.quad(0.05, d, {x, y: y + 0.0008, rx: -H, ...o}); g.quad(0.05, drop, {x, y: y - drop / 2, z: d / 2 + 0.0008, ...o}); };
// The two till parts that move, each in its own frame (see partFrame). till.js draws them.
const SHELL = {m: 'plastic', c: '#2b2e32', rough: 0.55};
export function readerModel(g) {
  const r = TILL.reader;
  g.within({z: -0.016}, () => g.slab(r.w, r.d, 0.032, {y: -r.d / 2, rad: 0.022, seg: 5, r: 0.005, ...SHELL, c: '#1c1e21'})); g.box(r.w - 0.018, 0.088, 0.002, {mid: true, y: 0.106, r: 0.0006, m: 'gloss'}); g.quad(r.w - 0.03, 0.068, {y: 0.106, z: 0.0024, uv: DECAL.reader, glow: 0.9});
  for (const k of KEYS) g.box(r.key, r.key, 0.008, {mid: true, x: k.x, y: k.y, z: 0.0032, r: 0.0025, m: 'plastic', c: '#8b8a86', tex: {front: DECAL[k.part]}}); g.box(0.07, 0.006, 0.006, {mid: true, y: -r.d / 2 + 0.004, z: -0.012, r: 0, m: 'rubber'});
}
export function drawerModel(g) {
  const d = TILL.drawer, rim = 0.01, wall = {mid: true, r: 0.002, m: 'steel'};
  g.box(d.w, d.d, 0.012, {...wall, z: -0.03}); for (const q of [-1, 1]) g.box(rim, d.d, 0.044, {...wall, x: q * (d.w - rim) / 2, z: -0.01}); g.box(d.w, rim, 0.044, {...wall, y: (d.d - rim) / 2, z: -0.01}); g.box(d.w - 0.02, 0.007, 0.032, {...wall, z: -0.01});
  g.box(TILL.box.w - 0.02, 0.018, 0.088, {mid: true, y: -d.d / 2 - 0.006, z: 0, r: 0.004, ...SHELL}); g.cyl(0.011, 0.011, 0.004, {y: -d.d / 2 - 0.015, z: 0, seg: 16, r: 0.001, m: 'chrome'});
  for (const t of TRAYS) {
    g.quad(t.w, t.h, {x: t.x, y: t.y, z: -0.0235, m: 'felt', c: '#3a3e44'}); if (t.x + t.w / 2 < d.w / 2 - 0.03) g.box(0.005, t.h, 0.03, {...wall, r: 0, x: t.x + t.w / 2 + 0.0035, y: t.y, z: -0.01});
    const c = CHIP_LOOK[t.value][0]; for (let i = 0; i < 6; i++) { const jx = ((t.value * 7 + i * 5) % 5 - 2) * 0.0012, z = -0.0215 + i * 0.0042, y = t.y - 0.006 + ((i * 3) % 4 - 1.5) * 0.001; if (t.big) g.box(0.092, 0.076, 0.0038, {mid: true, x: t.x + jx, y, z, r: 0.0008, m: 'plastic', c, rough: 0.62, ...(i === 5 && {tex: {front: DECAL[t.part]}})}); else { g.cyl(0.037, 0.037, 0.0038, {x: t.x + jx, y, z: z - 0.0019, rx: H, seg: 20, r: 0.0008, m: t.value < 25 ? 'brass' : 'plastic', c, rough: 0.35}); if (i === 5) g.disc(0.036, 0.036, {x: t.x + jx, y, z: z + 0.0021, uv: DECAL[t.part], seg: 20, rough: 0.62, c: '#c4c4c4'}); } }
  }
}
// Paper carrier lying open on its side: the mouth looks toward -x and sags a little.
function carrier(g) {
  const kraft = {m: 'card', c: '#9c7d57', r: 0}, L = 0.36, W = 0.27, T = 0.003, tall = 0.17, shut = 0.13, a = Math.atan2(tall - shut, L);
  g.box(L, T, W, {...kraft}); g.box(T, shut, W, {x: L / 2, ...kraft}); g.within({y: (tall + shut) / 2, rz: -a}, () => g.box(L / Math.cos(a), T, W, {mid: true, ...kraft}));
  for (const s of [-1, 1]) { g.within({z: s * W / 2, rx: s * 0.05}, () => { g.box(L, shut, T, {...kraft, c: '#8f714d'}); g.within({x: -L / 4}, () => g.box(L / 2, shut + (tall - shut) * 0.62, T, {...kraft, c: '#8f714d'})); }); }
  g.tube([[-0.13, 0.17, -0.055], [-0.05, 0.176, -0.075], [0.05, 0.17, -0.05], [0.075, 0.168, 0.0], [0.05, 0.17, 0.05], [-0.05, 0.176, 0.075], [-0.13, 0.17, 0.055]], 0.0028, {seg: 28, tubeSeg: 5, m: 'card', c: '#6d5333'});
}
const MODELS = {
  counter(g) {
    // Dark shop counter with a bright edge round every panel. The staff side is an open shelf with lit ends.
    const edge = {m: 'plastic', c: '#c9ccce', rough: 0.42}, panel = {m: 'steel', c: '#2a2c30', rough: 0.6}, Y = 0.71;
    g.box(1.66, 0.09, 0.62, {m: 'steel'}); g.box(1.76, Y - 0.09, 0.74, {y: 0.09, r: 0.002, ...panel}); g.box(1.76, 0.014, 0.75, {y: Y, r: 0.001, m: 'plastic', c: '#8a9198', rough: 0.6});
    g.box(1.74, 0.24, 0.012, {y: Y + 0.01, z: 0.36, r: 0, m: 'plastic', c: '#6f767d'}); for (const x of [-0.5867, 0, 0.5867]) { g.box(0.574, 0.6, 0.014, {x, y: 0.105, z: 0.374, r: 0.002, skip: ['back'], ...panel}); g.box(0.574, 0.2, 0.014, {x, y: 0.745, z: 0.374, r: 0.002, skip: ['back'], ...panel, c: '#1b1d1f'}); }
    for (const s of [-1, 1]) {
      g.box(0.014, 0.6, 0.7, {x: s * 0.884, y: 0.105, r: 0.002, ...panel}); g.box(0.014, 0.23, 0.72, {x: s * 0.884, y: 0.724, r: 0.002, ...panel, c: '#1b1d1f'}); g.quad(0.68, 0.19, {x: s * 0.874, y: 0.838, ry: -s * H, c: '#eef4f2', glow: 1.35});
      for (const z of [-1, 1]) g.box(0.022, 0.862, 0.022, {x: s * 0.885, y: 0.09, z: z * 0.376, ...edge}); g.box(0.016, 0.018, 0.74, {x: s * 0.888, y: 0.716, ...edge});
    }
    for (const s of [-1, 1]) g.box(1.78, 0.018, 0.016, {y: 0.716, z: s * 0.38, ...edge});
    g.box(1.8, 0.045, 0.8, {y: 0.955, r: 0.004, m: 'plastic', c: '#2c2e33', rough: 0.46}); for (const s of [-1, 1]) { g.box(1.808, 0.03, 0.012, {y: 0.967, z: s * 0.4, r: 0.002, ...edge}); g.box(0.012, 0.03, 0.8, {x: s * 0.9, y: 0.967, r: 0.002, ...edge}); } g.box(1.72, 0.006, 0.012, {y: 0.944, z: 0.386, r: 0, c: LED, glow: 3});
    // On the shelf: the reader's charging cradle, spare bags and till rolls.
    const k = TILL.dock; g.box(0.2, 0.012, 0.3, {x: k.x, y: Y + 0.014, z: k.z + 0.01, r: 0.004, m: 'rubber'}); g.tube([[k.x, Y + 0.02, k.z + 0.16], [k.x - 0.1, Y + 0.018, 0.12], [k.x - 0.3, Y + 0.018, 0.2], [k.x - 0.4, Y + 0.12, 0.34]], 0.0032, {seg: 16, tubeSeg: 5, m: 'rubber'});
    for (let i = 0; i < 9; i++) g.box(0.27, 0.004, 0.2, {x: 0.56 + (i % 3) * 0.004, y: Y + 0.014 + i * 0.0042, z: -0.2 + (i % 2) * 0.005, r: 0, m: 'card', c: '#a88a60'}); for (const [x, z] of [[-0.62, -0.2], [-0.54, -0.2], [-0.58, -0.13]]) { g.cyl(0.034, 0.034, 0.07, {x, y: Y + 0.014, z, seg: 18, r: 0.001, m: 'paper'}); g.cyl(0.011, 0.011, 0.001, {x, y: Y + 0.0842, z, seg: 10, r: 0, m: 'rubber'}); }
    const b = TILL.bag; g.within({x: b.x, y: 1.001, z: b.z, ry: b.turn}, () => carrier(g));
    // The register: a drawer housing with the terminal on it. The live picture is laid over the idle one.
    const s = TILL.screen, q = TILL.box, zm = (q.z0 + q.z1) / 2, dz = q.z1 - q.z0; g.box(q.w, q.h, dz, {x: q.x, y: 1.004, z: zm, r: 0.006, ...SHELL}); g.box(q.w - 0.02, 0.088, 0.012, {x: q.x, y: 1.01, z: q.z0 - 0.002, r: 0.003, ...SHELL}); g.cyl(0.011, 0.011, 0.004, {x: q.x, y: 1.05, z: q.z0 - 0.008, rx: -H, seg: 16, r: 0.001, m: 'chrome'});
    g.within({x: s.x, y: 1.104, z: 0.0, ry: -s.turn}, () => { g.box(0.36, 0.034, 0.32, {r: 0.008, ...SHELL}); g.box(0.32, 0.03, 0.28, {y: 0.034, r: 0.01, ...SHELL, c: '#383b40'}); g.within({y: 0.06, z: 0.12, rx: -0.1}, () => g.box(0.2, 0.17, 0.07, {r: 0.014, ...SHELL})); });
    g.within({x: s.x, y: s.y, z: s.z, ry: PI - s.turn}, () => g.within({rx: -s.tilt}, () => { g.box(s.w + 0.066, s.h + 0.066, 0.046, {mid: true, z: -0.0245, r: 0.01, ...SHELL}); g.box(s.w * 0.74, s.h * 0.74, 0.06, {mid: true, z: -0.07, r: 0.016, ...SHELL}); for (let i = 0; i < 7; i++) g.box(s.w * 0.5, 0.004, 0.002, {mid: true, y: -0.06 + i * 0.02, z: -0.1005, r: 0, m: 'rubber'}); g.box(s.w + 0.008, s.h + 0.008, 0.002, {mid: true, z: -0.0012, r: 0, m: 'gloss'}); g.quad(s.w, s.h, {z: 0, uv: DECAL.till, glow: 1.1}); g.box(0.03, 0.2, 0.07, {mid: true, x: s.w / 2 + 0.045, y: -0.02, z: -0.03, r: 0.006, ...SHELL}); }));
    g.box(0.13, 0.085, 0.13, {x: q.x - 0.235, y: 1.104, z: 0.085, r: 0.01, ...SHELL}); g.box(0.085, 0.004, 0.012, {x: q.x - 0.235, y: 1.188, z: 0.07, r: 0, m: 'rubber'}); g.within({x: q.x - 0.235, y: 1.186, z: 0.07, rx: -0.25}, () => g.box(0.076, 0.07, 0.0006, {r: 0, m: 'paper'}));
    // Customer display, facing the queue.
    const e = TILL.pole; g.cyl(0.04, 0.04, 0.01, {x: e.x, y: 1.104, z: e.z - 0.02, seg: 16, ...SHELL}); g.box(0.034, e.y - 1.13, 0.02, {x: e.x, y: 1.11, z: e.z - 0.02, r: 0.003, ...SHELL}); g.within({x: e.x, y: e.y, z: e.z, rx: -0.2}, () => { g.box(e.w + 0.04, e.h + 0.04, 0.05, {mid: true, r: 0.01, ...SHELL}); g.quad(e.w + 0.012, e.h + 0.012, {z: 0.0256, m: 'gloss', c: '#07120f'}); });
  },
  shelf_wall: (g, t) => shelf(g, t), shelf_double: (g, t) => shelf(g, t), shelf_tall: (g, t) => shelf(g, t, {crown: 0.12}), pod_stand: (g, t) => shelf(g, t, {board: {m: 'walnut'}}),
  rack_small: rack, rack_large: rack,

  case_table(g, t) {
    const a = 0.2054;
    frameLegs(g, 1.34, 0.62, 0.84); g.box(1.24, 0.02, 0.54, {y: 0.2, m: 'oak'}); for (let i = 0; i < 3; i++) { g.box(0.36, 0.13, 0.4, {x: (i - 1) * 0.4, y: 0.222, m: 'card'}); tape(g, (i - 1) * 0.4, 0.352, 0.4, 0.05); }
    g.within({y: 0.958, rx: a}, () => { g.box(1.4, 0.05, 0.715, {y: -0.052, r: 0.003, m: 'oak'}); g.box(1.34, 0.004, 0.655, {y: -0.003, r: 0, m: 'felt'}); for (const s of [-1, 1]) { g.box(1.4, 0.022, 0.014, {y: -0.004, z: s * 0.35, m: 'steel'}); g.box(0.014, 0.022, 0.714, {x: s * 0.693, y: -0.004, m: 'steel'}); } });
    for (const s of [-1, 1]) g.box(0.03, 0.12, 0.03, {x: s * 0.6, y: 0.82, z: -0.24, ...STEEL});
    for (const s of t.cardSlots) g.within({x: s.x, y: s.y, z: s.z, rx: -s.tilt}, () => { g.box(CW + 0.03, CH + 0.03, 0.003, {y: -0.015, z: -0.002, r: 0.0008, m: 'plastic', c: '#121315'}); g.box(CW + 0.03, 0.008, 0.01, {y: -0.02, z: 0.003, r: 0.001, m: 'chrome'}); });
  },
  case_glass(g, t, glass) {
    g.box(1.6, 0.06, 0.55, {m: 'steel'}); g.box(1.7, 0.4, 0.65, {y: 0.06, m: 'oak'}); for (const x of [-0.425, 0.425]) { g.box(0.83, 0.36, 0.014, {x, y: 0.08, z: 0.326, m: 'oak', c: '#83613e'}); g.box(0.1, 0.012, 0.014, {x, y: 0.4, z: 0.337, m: 'steel'}); }
    g.box(1.7, 0.025, 0.65, {y: 0.46, m: 'steel'}); const rows = uniq(t.cardSlots.map((s) => s.y));
    for (const y of rows) {
      const s = t.cardSlots.find((c) => Math.abs(c.y - y) < 0.01);
      if (y > rows[0]) { g.box(1.58, y - 0.5, 0.008, {y: 0.485, z: s.z - 0.075, r: 0, m: 'felt'}); g.box(1.58, 0.01, 0.1, {y: y - 0.024, z: s.z - 0.03, r: 0, m: 'felt'}); g.box(1.5, 0.004, 0.01, {y: y - 0.03, z: s.z + 0.01, r: 0, c: LED, glow: 2.6}); } else g.box(1.58, y - 0.5, 0.11, {y: 0.485, z: s.z - 0.03, r: 0, m: 'felt'});
      g.within({y: s.y, z: s.z, rx: -s.tilt}, () => { g.box(1.58, CH + 0.05, 0.008, {y: -0.01, z: -0.01, r: 0.001, m: 'felt'}); g.box(1.58, 0.012, 0.018, {y: -0.018, z: 0.002, r: 0.001, m: 'steel'}); });
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(0.018, 0.66, 0.018, {x: sx * 0.84, z: sz * 0.315, y: 0.485, ...STEEL});
    for (const s of [-1, 1]) { g.box(1.7, 0.02, 0.02, {y: 1.13, z: s * 0.315, ...STEEL}); g.box(0.02, 0.02, 0.61, {x: s * 0.84, y: 1.13, ...STEEL}); } g.box(1.6, 0.014, 0.02, {y: 1.116, z: 0.29, r: 0, m: 'iron'}); g.box(1.58, 0.004, 0.012, {y: 1.113, z: 0.288, r: 0, c: LED, glow: 3.4});
    glass.box(1.66, 0.64, 0.612, {y: 0.487, r: 0, c: '#dfe9ee', skip: ['bottom']}); g.cyl(0.012, 0.012, 0.012, {x: 0.7, y: 0.52, z: -0.325, rx: H, seg: 12, m: 'chrome'});
  },
  case_wall(g, t) {
    g.box(1.6, 1.0, 0.012, {z: -0.043, r: 0, m: 'felt'}); for (const s of [-1, 1]) { g.box(0.035, 1.0, 0.1, {x: s * 0.7825, m: 'oak'}); g.box(1.53, 0.035, 0.1, {y: s < 0 ? 0 : 0.965, m: 'oak'}); }
    g.box(1.53, 0.93, 0.03, {y: 0.035, z: -0.02, r: 0, m: 'felt'}); for (const y of uniq(t.cardSlots.map((s) => s.y))) { g.box(1.53, 0.012, 0.03, {y: y - 0.0125, z: 0.012, m: 'steel'}); g.box(1.53, 0.03, 0.003, {y: y - 0.028, z: 0.021, r: 0, m: 'steel'}); } g.box(1.46, 0.004, 0.01, {y: 0.959, z: 0.035, r: 0, c: LED, glow: 3});
    g.box(1.53, 0.93, 0.02, {y: 0.035, z: -0.03, r: 0, m: 'felt'});
  },
  case_vault(g, t, glass) {
    const c = '#33363b';
    g.box(1.04, 0.06, 0.54, {m: 'steel'}); g.box(1.1, 1.84, 0.34, {y: 0.06, z: -0.13, r: 0.008, m: 'steel', c}); for (const s of [-1, 1]) g.box(0.09, 1.84, 0.27, {x: s * 0.505, y: 0.06, z: 0.165, r: 0.008, m: 'steel', c}); g.box(0.92, 0.38, 0.27, {y: 0.06, z: 0.165, r: 0.004, m: 'steel', c}); g.box(0.92, 0.12, 0.27, {y: 1.78, z: 0.165, r: 0.004, m: 'steel', c});
    g.box(0.92, 1.34, 0.006, {y: 0.44, z: 0.043, r: 0, m: 'felt', c: '#1d2126'});
    for (const y of uniq(t.cardSlots.map((s) => s.y))) { g.box(0.92, 0.01, 0.2, {y: y - 0.012, z: 0.145, r: 0.001, m: 'chrome', rough: 0.4}); g.box(0.92, 0.034, 0.004, {y: y - 0.036, z: 0.247, r: 0, m: 'steel'}); g.box(0.88, 0.004, 0.012, {y: y + 0.302, z: 0.215, r: 0, c: LED, glow: 3}); }
    g.cyl(0.075, 0.07, 0.03, {x: -0.2, y: 0.25, z: 0.3, rx: H, seg: 30, m: 'chrome'}); g.disc(0.062, 0.062, {x: -0.2, y: 0.25, z: 0.3306, uv: DECAL.dial, seg: 30, rough: 0.4}); g.cyl(0.026, 0.024, 0.03, {x: -0.2, y: 0.25, z: 0.33, rx: H, seg: 20, m: 'chrome'});
    g.cyl(0.03, 0.03, 0.03, {x: 0.18, y: 0.25, z: 0.3, rx: H, seg: 16, m: 'chrome'}); for (let i = 0; i < 3; i++) g.within({x: 0.18, y: 0.25, z: 0.34, rz: i * PI / 1.5}, () => { g.cyl(0.008, 0.008, 0.1, {seg: 8, m: 'chrome', r: 0}); g.ball(0.015, {y: 0.1, seg: 10, rows: 7, m: 'gloss'}); });
    for (const y of [0.3, 1.05, 1.7]) g.cyl(0.02, 0.02, 0.12, {x: 0.535, y, z: 0.29, seg: 12, m: 'chrome'}); glass.box(0.92, 1.33, 0.012, {y: 0.445, z: 0.284, r: 0, c: '#dfe9ee'}); for (const s of [-1, 1]) g.box(0.014, 1.33, 0.02, {x: s * 0.452, y: 0.445, z: 0.284, m: 'chrome'});
  },
  showcase(g, t, glass) {
    g.box(0.5, 0.04, 0.5, {m: 'steel'}); g.box(0.56, 0.96, 0.56, {y: 0.04, r: 0.003, m: 'walnut'}); g.box(0.58, 0.02, 0.58, {y: 1.0, m: 'steel'}); g.box(0.5, 0.012, 0.5, {y: 1.02, r: 0, m: 'felt'});
    g.box(0.2, 0.05, 0.03, {y: 1.03, z: 0.02, m: 'brass'}); g.box(0.012, 0.16, 0.012, {y: 1.06, z: -0.035, m: 'brass'}); g.box(0.36, 0.004, 0.012, {y: 1.034, z: 0.2, r: 0, c: LED, glow: 2.6});
    g.box(0.16, 0.05, 0.003, {y: 0.86, z: 0.2815, r: 0, m: 'brass'}); glass.box(0.52, 0.325, 0.52, {y: 1.022, r: 0, c: '#dfe9ee', skip: ['bottom']});
  },
  play_small(g, t) {
    g.cyl(0.27, 0.27, 0.014, {seg: 32, m: 'steel'}); g.cyl(0.035, 0.035, 0.69, {y: 0.014, seg: 16, r: 0, m: 'steel'}); for (const r of [0, H]) g.box(0.62, 0.03, 0.05, {y: 0.69, ry: r, m: 'steel'});
    g.plate(1, 1, 0.028, {y: 0.72, rad: 0.05, seg: 5, r: 0.003, m: 'oak'}); g.box(0.66, 0.003, 0.66, {y: 0.7478, r: 0, m: 'rubber'}); flat(g, 0.65, 0.65, {y: 0.7512, uv: DECAL.mat, m: 'felt', c: '#ffffff'});
    for (const s of t.seats) chair(g, s); for (const [x, z] of [[0.4, 0.2], [-0.4, -0.22]]) { g.box(0.075, 0.045, 0.1, {x, y: 0.748, z, ry: 0.1, m: 'paper', c: '#25364a'}); }
  },
  play_big(g, t) {
    frameLegs(g, 1.9, 0.86, 0.72); g.plate(2, 1, 0.03, {y: 0.72, rad: 0.03, r: 0.003, m: 'walnut'});
    for (const x of [-0.5, 0.5]) { g.box(0.74, 0.003, 0.74, {x, y: 0.7498, r: 0, m: 'rubber'}); flat(g, 0.73, 0.73, {x, y: 0.7532, uv: x < 0 ? DECAL.mat : DECAL.mat2, m: 'felt', c: '#ffffff'}); }
    g.box(0.14, 0.09, 0.006, {y: 0.75, m: 'steel'}); g.box(0.12, 0.045, 0.004, {y: 0.77, z: 0.004, r: 0, m: 'paper'}); for (const s of t.seats) chair(g, s);
  },
  bench(g) {
    frameLegs(g, 1.42, 0.62, 0.74); g.box(1.5, 0.045, 0.7, {y: 0.74, r: 0.003, m: 'ply'}); g.box(1.3, 0.02, 0.5, {y: 0.16, m: 'ply'}); for (const [x, c] of [[-0.42, 0.24], [0.02, 0.2], [0.44, 0.26]]) { g.box(0.34, c, 0.36, {x, y: 0.18, m: 'card'}); tape(g, x, 0.18 + c, 0.36, 0.07); }
    g.box(0.64, 0.003, 0.4, {x: -0.32, y: 0.785, z: 0.1, r: 0, m: 'rubber', c: '#24303a'}); g.box(1.5, 0.2, 0.018, {y: 0.785, z: -0.33, m: 'ply'});
    // Long card boxes with dividers.
    for (let i = 0; i < 5; i++) { const x = -0.58 + i * 0.29; g.box(0.2, 0.09, 0.012, {x, y: 0.785, z: -0.11, m: 'paper', c: '#d8d4c8'}); g.box(0.2, 0.09, 0.012, {x, y: 0.785, z: -0.3, m: 'paper', c: '#d8d4c8'}); for (const s of [-1, 1]) g.box(0.006, 0.09, 0.2, {x: x + s * 0.098, y: 0.785, z: -0.205, m: 'paper', c: '#d8d4c8'}); for (let k = 0; k < 13; k++) g.box(0.17, 0.094 + (k % 5 === 0 ? 0.016 : 0), 0.004, {x, y: 0.787, z: -0.292 + k * 0.0135, rx: -0.08, r: 0, m: 'paper', c: k % 5 === 0 ? ['#7d2a22', '#26527a', '#2f6a48'][i % 3] : '#c9c6bc'}); }
    for (let i = 0; i < 4; i++) for (let k = 0; k < 5 + i * 3; k++) g.box(0.063, 0.0012, 0.088, {x: -0.55 + i * 0.13, y: 0.7885 + k * 0.0013, z: 0.1, ry: ((k * 7) % 5 - 2) * 0.03, r: 0, m: 'paper', c: k % 2 ? '#e4e0d4' : '#2b3a52'});
    g.box(0.14, 0.02, 0.14, {x: 0.6, y: 0.785, z: 0.12, m: 'steel'}); g.tube([[0.6, 0.8, 0.12], [0.6, 1.02, 0.12]], 0.008, {seg: 2, tubeSeg: 8, m: 'chrome'}); g.tube([[0.6, 1.02, 0.12], [0.28, 1.2, 0.1]], 0.008, {seg: 2, tubeSeg: 8, m: 'chrome'}); g.cyl(0.018, 0.018, 0.03, {x: 0.6, y: 1.005, z: 0.12, seg: 12, m: 'steel'}); g.within({x: 0.22, y: 1.16, z: 0.1}, () => { g.box(0.26, 0.018, 0.06, {mid: true, m: 'steel'}); g.quad(0.24, 0.045, {y: -0.0095, rx: H, c: '#fff2dc', glow: 4}); });
  },
  packbot(g, t, glass) {
    g.box(0.8, 0.06, 0.6, {m: 'steel'}); g.box(0.9, 0.92, 0.7, {y: 0.06, r: 0.006, m: 'chrome', c: '#8d9094', rough: 0.42}); g.box(0.86, 0.5, 0.012, {y: 0.42, z: 0.351, r: 0.002, m: 'steel'}); g.box(0.62, 0.34, 0.012, {y: 0.5, z: 0.352, r: 0, m: 'gloss', c: '#0b0c0d'});
    // Rollers behind the window, tray below, hopper on top.
    for (const y of [0.58, 0.74]) { g.cyl(0.035, 0.035, 0.56, {x: -0.28, y, z: 0.365, rz: -H, seg: 18, m: 'rubber', r: 0}); for (const x of [-0.29, 0.29]) g.cyl(0.05, 0.05, 0.012, {x: x - 0.006, y, z: 0.365, rz: -H, seg: 18, m: 'chrome'}); }
    glass.box(0.62, 0.34, 0.06, {y: 0.5, z: 0.385, r: 0, c: '#dfe9ee', skip: ['back']}); for (const s of [-1, 1]) { g.box(0.012, 0.36, 0.064, {x: s * 0.316, y: 0.49, z: 0.385, m: 'steel'}); g.box(0.644, 0.012, 0.064, {y: s < 0 ? 0.488 : 0.842, z: 0.385, m: 'steel'}); }
    g.box(0.6, 0.012, 0.16, {y: 0.2, z: 0.42, m: 'chrome'}); for (const s of [-1, 1]) g.box(0.012, 0.06, 0.16, {x: s * 0.3, y: 0.2, z: 0.42, m: 'chrome'}); g.box(0.6, 0.05, 0.012, {y: 0.2, z: 0.494, m: 'chrome'}); g.box(0.56, 0.13, 0.006, {y: 0.22, z: 0.352, r: 0, m: 'gloss'});
    g.box(0.36, 0.1, 0.01, {x: -0.2, y: 0.866, z: 0.351, m: 'steel'}); g.quad(0.34, 0.09, {x: -0.2, y: 0.916, z: 0.3565, uv: DECAL.bot, glow: 0.6}); g.cyl(0.024, 0.024, 0.014, {x: 0.16, y: 0.915, z: 0.35, rx: H, seg: 18, m: 'plastic', c: '#2f7a48'}); g.cyl(0.03, 0.03, 0.02, {x: 0.28, y: 0.915, z: 0.35, rx: H, seg: 18, m: 'plastic', c: '#a3271d'});
    const hop = [[0.13, 0.13, 0.98], [0.34, 0.27, 1.34], [0.34, 0.27, 1.5]]; for (let i = 0; i < 2; i++) { const [a, b, y0] = hop[i], [c, d, y1] = hop[i + 1]; for (const s of [1, -1]) { g._begin({m: 'chrome', rough: 0.4}); for (const k of [1, -1]) { const n = k * s; g._quad(g._vert(-a, y0, s * b, 0, -0.3 * k, n), g._vert(a, y0, s * b, 0, -0.3 * k, n), g._vert(c, y1, s * d, 0, -0.3 * k, n), g._vert(-c, y1, s * d, 0, -0.3 * k, n)); g._quad(g._vert(s * a, y0, -b, n, -0.3 * k, 0), g._vert(s * a, y0, b, n, -0.3 * k, 0), g._vert(s * c, y1, d, n, -0.3 * k, 0), g._vert(s * c, y1, -d, n, -0.3 * k, 0)); } } }
    for (const s of [-1, 1]) { g.box(0.69, 0.012, 0.012, {y: 1.494, z: s * 0.27, m: 'chrome'}); g.box(0.012, 0.012, 0.55, {x: s * 0.34, y: 1.494, m: 'chrome'}); } feet(g, 0.76, 0.56);
  },
  purifier(g) {
    g.box(0.36, 0.04, 0.36, {m: 'steel'}); g.plate(0.42, 0.42, 1.2, {y: 0.04, rad: 0.05, seg: 5, r: 0.006, m: 'paint', c: '#b9b7b1', grain: 1}); for (let i = 0; i < 26; i++) for (const s of [1, -1]) g.box(0.3, 0.007, 0.006, {y: 0.14 + i * 0.022, z: s * 0.2115, r: 0, m: 'steel', c: '#2a2b2d'});
    g.box(0.12, 0.05, 0.004, {y: 0.98, z: 0.2115, r: 0.001, m: 'gloss'}); g.box(0.03, 0.006, 0.001, {y: 1.004, z: 0.2145, r: 0, c: '#8fe0b0', glow: 2}); g.plate(0.36, 0.36, 0.05, {y: 1.245, rad: 0.04, r: 0.003, m: 'steel'}); for (let i = 0; i < 9; i++) g.box(0.3, 0.004, 0.01, {y: 1.296, z: -0.14 + i * 0.035, r: 0, m: 'iron'});
  },
  recycler(g) {
    for (const s of [-1, 1]) { g.box(0.5, 0.86, 0.02, {y: 0.03, z: s * 0.24, m: 'steel'}); g.box(0.02, 0.86, 0.46, {x: s * 0.24, y: 0.03, m: 'steel'}); g.box(0.5, 0.02, 0.03, {y: 0.88, z: s * 0.235, m: 'chrome'}); g.box(0.03, 0.02, 0.44, {x: s * 0.235, y: 0.88, m: 'chrome'}); } g.box(0.46, 0.02, 0.46, {y: 0.03, m: 'steel'});
    g.quad(0.24, 0.15, {y: 0.6, z: 0.2508, uv: DECAL.recycle, rough: 0.6}); for (let i = 0; i < 7; i++) g.box(0.4, 0.34 + (i * 37 % 9) * 0.012, 0.006, {x: (i % 3 - 1) * 0.015, y: 0.5, z: -0.16 + i * 0.052, rx: (i % 3 - 1) * 0.05, rz: (i % 2 - 0.5) * 0.05, r: 0, m: 'card'}); for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.cyl(0.022, 0.022, 0.018, {x: sx * 0.2 - 0.009, y: 0.022, z: sz * 0.2, rz: -H, seg: 12, m: 'rubber', r: 0});
  },

  plant_fern(g) {
    g.lathe([[0.13, 0], [0.15, 0.02], [0.185, 0.3], [0.19, 0.32], [0.175, 0.32], [0.17, 0.28], [0, 0.28]], 28, {m: 'concrete', c: '#6f6d68'}); g.disc(0.17, 0.17, {y: 0.285, rx: -H, m: 'soil', c: '#2c211a', seg: 20});
    for (let i = 0; i < 34; i++) { const a = i * 2.399, k = i / 34, r = 0.27 - k * 0.2, h = 0.3 + k * 0.58, tip = 0.62 + 0.3 * k, w = 0.03 + (i % 3) * 0.006, P = (q, y) => [Math.sin(a + q * 0.25) * r * q, 0.28 + h * y, Math.cos(a + q * 0.25) * r * q]; g.ribbon([[Math.sin(a) * 0.02, 0.27, Math.cos(a) * 0.02], P(0.3, 0.6), P(0.72, 0.98), P(1.05, tip)], (t) => w * Math.sin(PI * Math.min(1, 0.08 + t * 0.92)) * 1.6, {seg: 9, m: 'leaf', c: ['#3c5a2b', '#32502a', '#4b6a33', '#2c4526'][i % 4]}); }
  },
  plant_coil(g) {
    g.lathe([[0.1, 0], [0.115, 0.015], [0.145, 0.19], [0.13, 0.19], [0.125, 0.17], [0, 0.17]], 24, {m: 'ceramic', c: '#7a4a35', rough: 0.6}); g.disc(0.125, 0.125, {y: 0.172, rx: -H, m: 'soil', c: '#2c211a', seg: 18});
    const stem = (x, z, h, r) => { const n = 10; for (let i = 0; i < n; i++) { const a = i / n * PI * 2; g.tube([[x + Math.sin(a) * r * 0.75, 0.16, z + Math.cos(a) * r * 0.75], [x + Math.sin(a) * r, 0.17 + h * 0.4, z + Math.cos(a) * r], [x + Math.sin(a) * r * 0.86, 0.17 + h * 0.86, z + Math.cos(a) * r * 0.86], [x, 0.17 + h, z]], r * 0.36, {seg: 9, tubeSeg: 6, m: 'leaf', c: i % 2 ? '#4a6440' : '#3d5636'}); } }; stem(-0.03, 0, 0.6, 0.052); stem(0.06, 0.04, 0.34, 0.04); stem(-0.02, -0.075, 0.24, 0.034);
  },
  lamp_orb(g, t, glass, glows) {
    g.cyl(0.15, 0.155, 0.02, {seg: 30, m: 'steel'}); g.cyl(0.009, 0.009, 1.36, {y: 0.02, seg: 12, r: 0, m: 'brass'}); g.cyl(0.03, 0.03, 0.05, {y: 1.37, seg: 16, m: 'brass'}); g.ball(0.15, {y: 1.55, seg: 26, rows: 18, c: '#ffe2bb', glow: 2.3});
    glows.push({x: 0, y: 1.55, z: 0, size: 1.1, color: '#ffc98a', a: 0.3}, {x: 0, y: 0.02, z: 0, size: 3.2, color: '#ffb870', a: 0.13, flat: true});
  },
  rug_orbit(g) { g.box(2, 0.012, 1.4, {r: 0.004, m: 'carpet', c: '#23262b'}); flat(g, 1.97, 1.37, {y: 0.0135, uv: DECAL.rug, m: 'carpet', c: '#ffffff'}); },
  sign_neon(g, t, glass, glows) {
    g.box(1.4, 0.5, 0.012, {z: -0.03, r: 0.002, m: 'gloss'}); for (const s of [-1, 1]) for (const y of [0.04, 0.46]) g.cyl(0.008, 0.008, 0.02, {x: s * 0.65, y, z: -0.03, rx: H, seg: 10, m: 'chrome'});
    const T = {z: 0.012}, wire = (p, c, r = 0.0075, o = {}) => g.tube(p, r, {...T, seg: p.length * 3, tubeSeg: 6, c, glow: 3.2, ...o}), ring = []; for (let i = 0; i < 26; i++) { const a = i / 26 * PI * 2; ring.push([-0.42 + Math.cos(a) * 0.12, 0.25 + Math.sin(a) * 0.12, 0]); } wire(ring, '#ff9a4d', 0.0075, {closed: true, seg: 40}); wire([[-0.64, 0.17, 0], [-0.42, 0.215, 0.014], [-0.2, 0.33, 0]], '#ffe1b0');
    for (let k = 0; k < 3; k++) { const w = []; for (let i = 0; i <= 18; i++) w.push([-0.1 + i * 0.04, 0.17 + k * 0.08 + Math.sin(i * 0.9 + k) * 0.022, 0]); wire(w, ['#5fd6e8', '#8fe4ee', '#5fd6e8'][k]); }
    glows.push({x: -0.42, y: 0.25, z: 0.05, size: 0.8, color: '#ff9a4d', a: 0.2}, {x: 0.28, y: 0.25, z: 0.05, size: 0.9, aspect: 1.6, color: '#5fd6e8', a: 0.2});
  },
  tank_jelly(g, t, glass, glows) {
    g.box(1.1, 0.05, 0.42, {m: 'steel'}); g.box(1.2, 0.46, 0.5, {y: 0.05, m: 'walnut'}); for (const x of [-0.3, 0.3]) { g.box(0.58, 0.42, 0.012, {x, y: 0.07, z: 0.252, m: 'walnut', c: '#573d2c'}); g.box(0.012, 0.1, 0.014, {x: x * 0.12, y: 0.3, z: 0.263, m: 'steel'}); } g.box(1.2, 0.03, 0.5, {y: 0.51, m: 'steel'});
    g.quad(1.15, 0.74, {y: 0.92, z: -0.225, uv: DECAL.swatch, glow: 0.85}); g.box(1.15, 0.05, 0.45, {y: 0.54, r: 0.004, m: 'soil', c: '#8d7f68'}); for (const [x, z, r] of [[-0.4, 0, 0.09], [-0.28, 0.06, 0.05], [0.42, -0.04, 0.11], [0.3, 0.05, 0.045]]) g.ball(r, {x, y: 0.57, z, sy: 0.7, seg: 9, rows: 6, m: 'concrete', c: '#5f5c56'});
    for (let i = 0; i < 9; i++) { const x = -0.48 + i * 0.12 + (i % 2) * 0.03, h = 0.2 + (i * 7 % 5) * 0.05; g.ribbon([[x, 0.58, -0.1], [x + 0.02, 0.58 + h * 0.5, -0.08], [x - 0.015, 0.58 + h, -0.1]], 0.028, {seg: 6, m: 'leaf', c: i % 2 ? '#4e6a3a' : '#6b5a34'}); }
    g.box(1.2, 0.08, 0.5, {y: 1.32, m: 'steel'}); g.box(1.06, 0.006, 0.1, {y: 1.314, r: 0, c: '#dff4ff', glow: 3}); for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.box(0.014, 0.78, 0.014, {x: sx * 0.588, y: 0.54, z: sz * 0.238, ...STEEL});
    glass.box(1.176, 0.77, 0.476, {y: 0.545, r: 0, c: '#8fc6dc', skip: ['bottom', 'top']}); glows.push({x: 0, y: 0.95, z: 0.1, size: 1.3, aspect: 1.4, color: '#5fb0d0', a: 0.12});
  },
  statue_drift(g) {
    // A cast bronze of the station's drifting animal: one broad swimmer banking over a curved stem.
    g.box(0.9, 0.1, 0.9, {r: 0.006, m: 'concrete', c: '#4a4a49'}); g.box(0.74, 0.36, 0.74, {y: 0.1, r: 0.004, m: 'walnut'}); g.box(0.76, 0.02, 0.76, {y: 0.46, m: 'steel'}); g.box(0.22, 0.09, 0.006, {y: 0.24, z: 0.372, r: 0.001, m: 'brass'}); g.quad(0.2, 0.08, {y: 0.285, z: 0.3756, uv: DECAL.plate, metal: 1, rough: 0.35, layer: 'brushed'});
    const B = {m: 'brass', c: '#8d6a44', rough: 0.46, metal: 0.6, layer: 'leather'};
    g.cyl(0.16, 0.11, 0.05, {y: 0.48, seg: 22, ...B}); g.tube([[0, 0.5, 0], [0.03, 0.75, 0.05], [0.0, 1.0, 0.05], [-0.02, 1.22, -0.02]], (q) => 0.042 - q * 0.02, {...B, seg: 16, tubeSeg: 10});
    g.within({y: 1.28, rx: -0.38, rz: 0.3, ry: 0.35}, () => {
      const N = 28, K = 14, half = (u) => 0.05 + 0.36 * (1 - Math.abs(u) ** 1.25) ** 0.85, mid = (u) => -0.16 * Math.abs(u) ** 1.7, thick = (u, v) => (0.018 + 0.1 * Math.exp(-((u / 0.2) ** 2)) + 0.035 * (1 - Math.abs(u))) * Math.sqrt(Math.max(0, 1 - v * v)) * (1 - 0.35 * v * v);
      const P = (u, v, s) => [u * 0.62, 0.3 * Math.abs(u) ** 1.9 + s * thick(u, v) * 0.75, mid(u) + v * half(u) * (Math.abs(u) > 0.98 ? 0.4 : 1)];
      for (const s of [1, -1]) {
        g._begin(B); const id = [];
        for (let j = 0; j <= K; j++) { id.push([]); for (let i = 0; i <= N; i++) { const u = -1 + 2 * i / N, v = -Math.cos(Math.PI * j / K), e = 0.02, a = P(Math.max(-1, u - e), v, s), b = P(Math.min(1, u + e), v, s), c = P(u, Math.max(-1, v - e), s), d = P(u, Math.min(1, v + e), s), x = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], z = [d[0] - c[0], d[1] - c[1], d[2] - c[2]], n = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]], l = Math.hypot(...n) || 1, p = P(u, v, s); id[j].push(g._vert(...p, s * n[0] / l, s * n[1] / l, s * n[2] / l)); } }
        for (let j = 0; j < K; j++) for (let i = 0; i < N; i++) s > 0 ? g._quad(id[j + 1][i], id[j + 1][i + 1], id[j][i + 1], id[j][i]) : g._quad(id[j][i], id[j][i + 1], id[j + 1][i + 1], id[j + 1][i]);
      }
      g.tube([[0, 0.01, -0.36], [0.02, 0.03, -0.55], [0.0, 0.1, -0.74], [-0.06, 0.2, -0.86]], (q) => 0.03 - q * 0.026, {...B, seg: 14, tubeSeg: 8}); for (const s of [-1, 1]) g.tube([[s * 0.09, 0.0, 0.36], [s * 0.11, -0.01, 0.46], [s * 0.07, -0.03, 0.53]], (q) => 0.026 - q * 0.018, {...B, seg: 8, tubeSeg: 8});
    });
  },
  arcade_pod(g, t, glass, glows) {
    const side = [[-0.38, 0], [0.3, 0], [0.3, 0.72], [0.39, 0.82], [0.37, 0.92], [0.1, 1.0], [0.0, 1.38], [0.18, 1.46], [0.18, 1.68], [-0.38, 1.68]];
    for (const s of [-1, 1]) { const tri = [[0, 1, 2, 9], [9, 2, 5, 6], [2, 3, 4, 5], [6, 7, 8, 9]]; for (const q of tri) g.within({x: s * 0.365, ry: -H}, () => g.prism(q.map((i) => side[i]), 0.02, {r: 0.001, m: 'gloss', c: '#1b1c1f', rough: 0.3})); for (let i = 1; i < 9; i++) { const [a, b] = side[i], [c, d] = side[(i + 1) % 10]; if (i < 8) g.tube([[s * 0.365, b, a], [s * 0.365, d, c]], 0.0115, {seg: 1, tubeSeg: 6, m: 'plastic', c: '#6b2a20'}); } }
    g.box(0.71, 0.72, 0.6, {z: -0.03, r: 0, m: 'gloss', c: '#17181a'}); g.box(0.71, 0.96, 0.36, {y: 0.72, z: -0.2, r: 0, m: 'gloss', c: '#17181a'}); g.box(0.26, 0.34, 0.01, {y: 0.14, z: 0.272, m: 'steel'}); for (const x of [-0.05, 0.05]) { g.box(0.05, 0.08, 0.008, {x, y: 0.34, z: 0.28, m: 'chrome'}); g.box(0.004, 0.034, 0.002, {x, y: 0.365, z: 0.285, r: 0, c: '#e8a33d', glow: 1.5}); }
    g.within({y: 0.8, z: 0.24, rx: 0.18}, () => { g.box(0.71, 0.03, 0.32, {m: 'steel'}); g.cyl(0.03, 0.03, 0.006, {x: -0.2, y: 0.03, seg: 16, m: 'rubber'}); g.cyl(0.006, 0.006, 0.07, {x: -0.2, y: 0.03, seg: 8, r: 0, m: 'chrome'}); g.ball(0.02, {x: -0.2, y: 0.11, seg: 16, rows: 10, m: 'gloss', c: '#8f231a'}); for (const [x, z, c] of [[0.06, 0.02, '#a3271d'], [0.15, -0.02, '#c9912f'], [0.24, -0.02, '#26527a']]) { g.cyl(0.021, 0.021, 0.008, {x, z, y: 0.03, seg: 16, m: 'plastic'}); g.cyl(0.015, 0.015, 0.007, {x, z, y: 0.036, seg: 16, m: 'plastic', c}); } });
    g.within({y: 1.15, z: 0.0, rx: -0.28}, () => { g.box(0.71, 0.44, 0.02, {mid: true, z: -0.03, m: 'gloss'}); g.quad(0.48, 0.38, {z: -0.0185, uv: DECAL.arcade, glow: 1.5}); }); g.quad(0.68, 0.19, {y: 1.57, z: 0.165, uv: DECAL.marquee, glow: 1.9}); g.box(0.71, 0.02, 0.2, {y: 1.44, z: 0.07, r: 0, m: 'steel'}); g.box(0.71, 0.02, 0.54, {y: 1.665, z: -0.1, r: 0, m: 'gloss'}); glows.push({x: 0, y: 1.57, z: 0.2, size: 0.5, aspect: 2.2, color: '#ff9a5a', a: 0.14});
  },
};
for (const s of ['dawn', 'rings', 'abyss', 'fall']) MODELS[`poster_${s}`] = (g) => { for (const q of [-1, 1]) { g.box(0.018, 1.1, 0.026, {x: q * 0.391, z: -0.007, m: 'steel'}); g.box(0.764, 0.018, 0.026, {y: q < 0 ? 0 : 1.082, z: -0.007, m: 'steel'}); } g.quad(0.766, 1.066, {y: 0.55, z: -0.006, uv: DECAL[`poster_${s}`], rough: 0.22}); };

// Star jellies that drift around in the tank (own bobbing material).
export function jellyGeometry() {
  const g = new Geo();
  for (const [x, y, z, r, c] of [[-0.28, 0.98, 0.02, 0.075, '#d9c4c0'], [0.06, 0.86, 0.06, 0.06, '#e0d6bf'], [0.3, 1.06, 0.0, 0.066, '#bcd4d6'], [-0.05, 1.14, -0.06, 0.045, '#d8c8b4']]) {
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + 0.6; g.torus(r * 0.17, r * 0.05, {x: x + Math.sin(a) * r * 0.3, y: y + r * 0.55, z: z + Math.cos(a) * r * 0.3, rx: H, seg: 10, tubeSeg: 5, c: '#b9836f', glow: 0.5}); }
    g.lathe([[r * 0.7, -r * 0.05], [r, r * 0.2], [r * 0.85, r * 0.75], [r * 0.45, r * 1.02], [0, r * 1.1]], 22, {x, y, z, c, glow: 0.62, crease: 1.3, m: 'gloss'}); g.disc(r * 0.72, r * 0.72, {x, y: y + 0.002, z, rx: H, c, glow: 0.4, seg: 16});
    for (let i = 0; i < 9; i++) { const a = i / 9 * PI * 2, l = r * (1.6 + (i % 3) * 0.8); g.tube([[x + Math.sin(a) * r * 0.6, y, z + Math.cos(a) * r * 0.6], [x + Math.sin(a) * r * 0.75, y - l * 0.5, z + Math.cos(a) * r * 0.75], [x + Math.sin(a + 0.4) * r * 0.45, y - l, z + Math.cos(a + 0.4) * r * 0.45]], (t) => 0.0035 - t * 0.0025, {seg: 5, tubeSeg: 4, c, glow: 0.55}); }
  }
  return g.build();
}
export function buildModel(id) {
  const t = FURN[id], g = new Geo(), glass = new Geo(), glows = [];
  MODELS[id](g, t, glass, glows);
  return {body: g.build(), glass: glass.count ? glass.build() : null, glows};
}
// Ticket on the shelf rail: 16 x 7 cm, centred under its stock.
export const priceTagAt = (t, i) => { const s = t.slots[i]; return {x: s.x, y: s.y - 0.046, z: s.face * (t.size[2] / 2 + 0.003), ry: s.face < 0 ? PI : 0, rx: 0}; };
