// One shape per product category, modelled in a unit box (x, z centred, y from 0 to 1) and scaled to the product's size.
import {Geo} from './build.js';
import {FRONT as F, SIDE as S, TOP as T} from './art.js';

const W = '#ffffff', INK = {m: 'plastic', c: '#1d1f22'}, CARD = {m: 'paper', c: '#cfc9bb'}, box = {front: F, back: F, left: S, right: S, top: T};
const mk = (fn) => { const g = new Geo(); fn(g); return g.build(); };
const part = ([u0, v0, u1, v1], a0, b0, a1, b1) => [u0 + (u1 - u0) * a0, v0 + (v1 - v0) * b0, u0 + (u1 - u0) * a1, v0 + (v1 - v0) * b1];

// Printed board is slightly glossy; foil is brighter still.
const PRINT = {m: 'paint', c: W, rough: 0.36}, FOIL = {m: 'paint', c: W, rough: 0.24, metal: 0.45, layer: 'leather'};

export function productGeometry() {
  return {
    // Foil pack: paper-thin silver ends and a flat slab of cards between them, rounded off at the sides. Slimmer than its place on the shelf.
    pack: mk((g) => {
      const ys = [0, 0.07, 0.1, 0.82, 0.85, 1], th = [0.03, 0.03, 0.4, 0.4, 0.03, 0.03], last = ys.length - 1;
      const xs = [-0.5, -0.45, 0.45, 0.5], bx = [0.3, 1, 1, 0.3];
      for (const s of [1, -1]) {
        g._begin(FOIL);
        const id = ys.map((y, j) => xs.map((x, i) => { const dy = (th[Math.min(last, j + 1)] - th[Math.max(0, j - 1)]) / 2; return g._vert(x, y, s * 0.5 * Math.max(0.03, th[j] * bx[i]), i === 0 ? -0.9 : i === 3 ? 0.9 : 0, -dy * 0.5, s, F[0] + (F[2] - F[0]) * (s > 0 ? x + 0.5 : 0.5 - x), F[1] + (F[3] - F[1]) * y); }));
        for (let j = 0; j < last; j++) for (let i = 0; i < xs.length - 1; i++) g._quad(id[j][i], id[j][i + 1], id[j + 1][i + 1], id[j + 1][i]);
      }
    }),
    boosterbox: mk((g) => { g.box(1, 1, 1, {r: 0, ...PRINT, tex: box, skip: ['bottom']}); }),
    // Slim carton with a folded hang tab.
    sleeves: mk((g) => { g.box(1, 0.86, 1, {r: 0, ...PRINT, tex: {front: part(F, 0, 0, 1, 0.86), back: part(F, 0, 0, 1, 0.86), left: S, right: S, top: T}, skip: ['bottom']}); for (const s of [1, -1]) g.quad(1, 0.14, {y: 0.93, z: -0.46 + s * 0.01, ry: s < 0 ? Math.PI : 0, ...PRINT, uv: part(F, 0, 0.86, 1, 1)}); }),
    deck: mk((g) => { g.box(1, 1, 1, {r: 0, ...PRINT, tex: box, skip: ['bottom']}); }),
    // Hard deck case: moulded shell with a lid seam and a magnetic flap.
    deckbox: mk((g) => {
      const o = {m: 'hide', rough: 0.5, c: W};
      g.box(0.97, 0.7, 0.96, {r: 0, ...o, tex: {front: part(F, 0, 0, 1, 0.7), back: part(F, 0, 0, 1, 0.7), left: S, right: S}, skip: ['bottom']}); g.box(1, 0.295, 1, {y: 0.705, r: 0, ...o, tex: {front: part(F, 0, 0.705, 1, 1), back: part(F, 0, 0.705, 1, 1), left: part(S, 0, 0.7, 1, 1), right: part(S, 0, 0.7, 1, 1), top: T}}); g.box(0.26, 0.03, 0.02, {y: 0.69, z: 0.5, r: 0, ...INK, skip: ['back']});
    }),
    // Clear tub of dice with a printed card band.
    dice: mk((g) => { g.box(0.98, 0.72, 0.98, {r: 0, ...PRINT, rough: 0.2, tex: box, skip: ['bottom', 'top']}); g.box(1, 0.2, 1, {y: 0.72, r: 0, ...INK, rough: 0.3}); }),
    playmat: mk((g) => { g.lathe([[0.45, 0.03], [0.45, 0.97]], 14, {...PRINT, from: -Math.PI, uv: F}); for (const [a, b] of [[0, 0.04], [0.96, 1]]) g.lathe([[0.48, a], [0.48, b], ...(b === 1 ? [[0, 1]] : [])], 14, {...INK}); }),
    // Ring binder with a stitched cover and page block.
    binder: mk((g) => {
      const o = {m: 'hide', c: W, rough: 0.5};
      for (const s of [1, -1]) g.box(1, 1, 0.1, {z: s * 0.45, r: 0, ...o, tex: {front: s > 0 ? F : S, back: s > 0 ? S : F, top: S, right: S}, skip: ['bottom', 'left']}); g.box(0.93, 0.96, 0.8, {x: 0.02, y: 0.02, r: 0, m: 'paper', c: '#c9c5ba', skip: ['front', 'back', 'bottom']}); g.box(0.05, 1, 1, {x: -0.475, r: 0, ...o, tex: {left: S, top: S}, skip: ['bottom', 'right', 'front', 'back']});
    }),
    comic: mk((g) => { g.box(1, 1, 1, {r: 0, ...PRINT, tex: {front: F, back: F, left: S, right: S, top: S}, skip: ['bottom']}); }),
    // Board game: the lid stands slightly proud of the tray.
    game: mk((g) => { g.box(0.98, 0.98, 0.35, {y: 0.01, z: -0.32, r: 0, ...CARD}); g.box(1, 1, 0.66, {z: 0.17, r: 0, ...PRINT, tex: {front: F, left: S, right: S, top: T}}); }),
    // Plush seal pup resting on its belly with the head up: short pile, a pale chest panel, stitched paws, bead eyes and a care label.
    plush: mk((g) => {
      const fur = {m: 'felt', c: '#7b8287'}, pale = {m: 'felt', c: '#d2d1cb'}, dark = {m: 'felt', c: '#565c60'}, bead = {m: 'gloss', c: '#0b0b0c'};
      g.tube([[0, 0.09, -0.46], [0, 0.17, -0.3], [0, 0.26, -0.06], [0, 0.36, 0.1], [0, 0.55, 0.15], [0, 0.72, 0.14]], (t) => 0.05 + 0.27 * Math.sin(Math.min(1, t * 1.75) * 1.5708) * (1 - 0.42 * Math.max(0, t - 0.5) * 2), {...fur, seg: 10, tubeSeg: 14});
      g.ball(0.2, {y: 0.375, z: 0.275, sx: 0.78, sy: 1.0, sz: 0.86, rx: -0.1, ...pale, seg: 14, rows: 8});
      g.ball(0.232, {y: 0.755, z: 0.145, sx: 1.08, sy: 0.95, sz: 1.06, ...fur, seg: 12, rows: 8});
      for (const s of [-1, 1]) {
        g.ball(0.078, {x: s * 0.055, y: 0.695, z: 0.345, sx: 1.05, sy: 0.82, sz: 0.95, ...pale, seg: 8, rows: 5});
        g.ball(0.034, {x: s * 0.118, y: 0.785, z: 0.338, sz: 0.75, ...bead, seg: 7, rows: 4});
        for (const [dy, dz] of [[0.004, 0.066], [-0.018, 0.058], [0.012, 0.045]]) g.ball(0.0065, {x: s * (0.075 + (0.066 - dz) * 1.6), y: 0.695 + dy, z: 0.345 + dz, ...bead, seg: 3, rows: 2});
        g.ball(0.17, {x: s * 0.33, y: 0.075, z: 0.17, ry: s * 0.75, rz: s * -0.28, sx: 0.98, sy: 0.3, sz: 0.56, ...dark, seg: 9, rows: 4});
        g.ball(0.13, {x: s * 0.1, y: 0.07, z: -0.4, ry: s * -0.6, sx: 0.55, sy: 0.3, sz: 0.85, ...dark, seg: 7, rows: 4});
      }
      g.ball(0.034, {y: 0.742, z: 0.408, sx: 1.25, sy: 0.8, sz: 0.7, ...bead, seg: 7, rows: 4});
      g.box(0.085, 0.13, 0.008, {x: 0.262, y: 0.2, z: 0.06, ry: 1.2, rz: 0.1, r: 0, m: 'paper', c: W});
    }),
    // Suited explorer on a stand, in a window box. Depth is stretched because the box is shallower than it is wide.
    figure: mk((g) => {
      g.box(1, 1, 0.06, {z: -0.47, r: 0, ...PRINT, tex: {front: F, back: F}, skip: ['bottom', 'top']}); g.box(1, 0.2, 0.94, {z: 0.03, r: 0, ...PRINT, tex: {front: part(F, 0, 0, 1, 0.2), left: part(S, 0, 0, 1, 0.2), right: part(S, 0, 0, 1, 0.2)}, skip: ['back', 'bottom', 'top']}); g.quad(1, 0.94, {y: 0.2, z: 0.03, rx: -Math.PI / 2, m: 'paper', c: '#26282b'});
      g.box(1, 0.05, 1, {y: 0.95, r: 0, ...PRINT, tex: {top: T, front: T}, skip: ['back']}); for (const s of [-1, 1]) g.box(0.03, 0.75, 0.94, {x: s * 0.485, y: 0.2, z: 0.03, r: 0, ...PRINT, tex: {left: S, right: S}, skip: ['top', 'bottom', 'back']});
      g.within({y: 0.2, z: 0.05, sy: 0.92, sz: 1.25}, () => {
        const suit = {m: 'plastic', c: '#a9a69c', rough: 0.6}, dark = {m: 'plastic', c: '#2c2e31', rough: 0.55}, trim = {m: 'plastic', c: '#a4582a', rough: 0.5};
        g.cyl(0.2, 0.185, 0.03, {...dark, seg: 12, r: 0});
        for (const s of [-1, 1]) {
          g.box(0.085, 0.05, 0.13, {x: s * 0.075, y: 0.03, z: 0.015, r: 0, ...dark});
          g.lathe([[0.045, 0], [0.041, 0.09], [0.054, 0.17], [0.05, 0.235]], 7, {...suit, x: s * 0.073, y: 0.075, rz: s * 0.05, crease: 3});
          g.cyl(0.05, 0.05, 0.018, {...trim, x: s * 0.071, y: 0.115, seg: 7, r: 0, open: true}); g.box(0.05, 0.045, 0.02, {x: s * 0.075, y: 0.175, z: 0.047, r: 0, skip: ['back', 'bottom'], ...dark});
          g.tube([[s * 0.13, 0.52, 0], [s * 0.185, 0.45, 0], [s * 0.2, 0.385, 0.012], [s * 0.178, 0.32, 0.07]], (t) => 0.043 - 0.009 * t, {...suit, seg: 5, tubeSeg: 6});
          g.ball(0.036, {...dark, x: s * 0.172, y: 0.3, z: 0.085, seg: 6, rows: 4}); g.ball(0.052, {...suit, x: s * 0.135, y: 0.52, sy: 0.9, seg: 7, rows: 4}); g.cyl(0.045, 0.045, 0.016, {...trim, x: s * 0.194, y: 0.415, rz: s * 0.2, seg: 7, r: 0, open: true});
        }
        g.lathe([[0.03, 0.28], [0.115, 0.3], [0.114, 0.36], [0.138, 0.44], [0.135, 0.52], [0.075, 0.565]], 10, {...suit, sz: 0.72, crease: 3}); g.cyl(0.123, 0.123, 0.022, {...dark, y: 0.341, sz: 0.74, seg: 10, r: 0, open: true});
        g.box(0.2, 0.22, 0.075, {y: 0.355, z: -0.115, r: 0, ...dark}); g.box(0.12, 0.07, 0.03, {y: 0.435, z: 0.098, r: 0, skip: ['back'], ...dark}); g.box(0.032, 0.02, 0.008, {x: -0.03, y: 0.47, z: 0.114, r: 0, ...trim}); g.box(0.04, 0.012, 0.008, {x: 0.028, y: 0.474, z: 0.114, r: 0, ...suit});
        g.cyl(0.089, 0.089, 0.026, {...dark, y: 0.559, seg: 10, r: 0, open: true}); g.ball(0.098, {...suit, y: 0.658, sy: 1.02, seg: 11, rows: 7}); g.ball(0.084, {y: 0.66, z: 0.033, sy: 0.82, sz: 0.92, m: 'gloss', c: '#8a6424', metal: 0.8, seg: 10, rows: 6, from: -Math.PI / 2, arc: Math.PI});
        for (const s of [-1, 1]) g.cyl(0.024, 0.02, 0.018, {...dark, x: s * 0.092, y: 0.658, rz: -s * Math.PI / 2, seg: 6, r: 0});
      });
    }),
    // Tin with a rolled rim; the crate shares it.
    bulk: mk((g) => { g.box(0.97, 0.88, 0.97, {r: 0, ...PRINT, metal: 0.35, tex: box, skip: ['bottom', 'top']}); g.box(1, 0.14, 1, {y: 0.86, r: 0, ...PRINT, metal: 0.35, tex: {top: T, ...Object.fromEntries(['front', 'back', 'left', 'right'].map((k) => [k, part(S, 0.05, 0.94, 0.95, 0.99)]))}}); }),
  };
}

// Tints for shapes that have no printed face: one mould, two cloths.
export const TINT = {plush_a: '#cdd6db', plush_b: '#e3c7a8'};

// Delivery carton in metres: plain corrugated board, tape along the seam, a shipping label. `open` leaves the flaps up.
export function cartonGeometry([w, h, d], open = false) {
  return mk((g) => {
    const K = {m: 'card', c: '#a37f57'}, L = [0.01, 0.07, 0.89, 0.99], tape = {m: 'paint', c: '#8f6f46', rough: 0.25}, e = 0.0015, HP = Math.PI / 2;
    if (open) {
      const t = 0.006;
      for (const s of [-1, 1]) { g.box(w, h, t, {z: s * (d / 2 - t / 2), r: 0.001, ...K}); g.box(t, h, d, {x: s * (w / 2 - t / 2), r: 0.001, ...K}); g.box(w * 0.99, d * 0.46, 0.005, {mid: true, y: h + 0.055, z: s * (d / 2 + 0.075), rx: s * 0.98, r: 0.001, ...K, c: '#ab875e'}); g.box(0.005, w * 0.32, d * 0.98, {mid: true, x: s * (w / 2 + 0.066), y: h + 0.045, rz: -s * 1.0, r: 0.001, ...K, c: '#ab875e'}); }
      g.box(w - 0.01, 0.008, d - 0.01, {...K, c: '#7d5f3e', r: 0});
    } else {
      g.box(w, h, d, {r: 0.004, ...K});
      g.quad(w - 0.008, 0.055, {y: h + e, rx: -HP, ...tape}); for (const s of [-1, 1]) { g.quad(0.055, 0.085, {x: s * (w / 2 + e), y: h - 0.044, ry: s * HP, ...tape}); g.box(w - 0.01, 0.0012, 0.0025, {y: h + 0.0002, z: s * 0.0025, r: 0, m: 'matte', c: '#4c3822'}); g.quad(0.1, 0.028, {x: s * (w / 2 + e), y: h * 0.6, ry: s * HP, m: 'matte', c: '#3a2a1a'}); }
    }
    for (const s of [1, -1]) g.quad(0.19, 0.19, {x: open ? 0 : -s * 0.13, y: h * 0.46, z: s * (d / 2 + e), ry: s < 0 ? Math.PI : 0, uv: L, m: 'paper', c: W, rough: 0.5}); if (!open) g.quad(0.17, 0.17, {x: 0.15, y: h + e, z: 0.115, rx: -HP, uv: L, m: 'paper', c: W, rough: 0.5});
  });
}
