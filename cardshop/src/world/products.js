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
    // Foil pouch: flat crimped ends, soft pillow in between, a little puckered near the seals.
    pack: mk((g) => {
      const ys = [0, 0.06, 0.5, 0.94, 1], th = [0.05, 0.12, 1, 0.12, 0.05], last = ys.length - 1;
      for (const [s, xs, bx] of [[1, [-0.5, -0.36, 0.36, 0.5], [0.06, 0.8, 0.8, 0.06]], [-1, [-0.5, 0.5], [0.06, 0.06]]]) {
        g._begin(FOIL);
        const id = ys.map((y, j) => xs.map((x, i) => { const dy = (th[Math.min(last, j + 1)] - th[Math.max(0, j - 1)]) / 2; return g._vert(x, y, s * 0.5 * Math.max(0.05, th[j] * bx[i]), x * 1.1 * th[j], -dy * 0.7, s, F[0] + (F[2] - F[0]) * (s > 0 ? x + 0.5 : 0.5 - x), F[1] + (F[3] - F[1]) * y); }));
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
      for (const s of [1, -1]) g.box(1, 1, 0.1, {z: s * 0.45, r: 0, ...o, tex: {[s > 0 ? 'front' : 'back']: F, top: S, left: S}, skip: ['bottom']}); g.box(0.93, 0.96, 0.8, {x: 0.02, y: 0.02, r: 0, m: 'paper', c: '#c9c5ba', skip: ['front', 'back', 'bottom']}); g.box(0.05, 1, 1, {x: -0.475, r: 0, ...o, tex: {left: S}, skip: ['bottom', 'right']});
    }),
    comic: mk((g) => { g.box(1, 1, 1, {r: 0, ...PRINT, tex: {front: F, back: F, left: S, right: S, top: S}, skip: ['bottom']}); }),
    // Board game: the lid stands slightly proud of the tray.
    game: mk((g) => { g.box(0.98, 0.98, 0.35, {y: 0.01, z: -0.32, r: 0, ...CARD}); g.box(1, 1, 0.66, {z: 0.17, r: 0, ...PRINT, tex: {front: F, left: S, right: S, top: T}}); }),
    // Plush of the station's drifting animal: broad fins, small dark eyes, a stitched pale belly.
    plush: mk((g) => {
      const o = {m: 'felt', layer: 'carpet', c: W};
      g.ball(0.5, {y: 0.4, sx: 0.72, sy: 0.8, sz: 0.9, ...o, seg: 12, rows: 7}); g.ball(0.4, {y: 0.33, z: 0.1, sx: 0.74, sy: 0.74, sz: 0.92, ...o, c: '#efe9dc', seg: 10, rows: 5}); g.ball(0.33, {y: 0.7, z: 0.1, sx: 0.95, sy: 0.82, ...o, seg: 12, rows: 7});
      for (const s of [-1, 1]) { g.ball(0.24, {x: s * 0.36, y: 0.36, z: 0.06, sx: 0.62, sy: 1.1, sz: 0.32, rz: s * 0.75, ...o, seg: 9, rows: 6}); g.ball(0.032, {x: s * 0.13, y: 0.75, z: 0.385, m: 'gloss', c: '#0c0c0d', seg: 8, rows: 6}); g.ball(0.17, {x: s * 0.2, y: 0.09, z: 0.24, sy: 0.55, sz: 1.2, ...o, c: '#d9d4c8', seg: 8, rows: 5}); g.ball(0.1, {x: s * 0.22, y: 0.93, z: 0.04, sx: 0.55, sy: 0.9, sz: 0.4, rz: -s * 0.4, ...o, seg: 8, rows: 5}); }
      g.box(0.1, 0.12, 0.01, {x: 0.3, y: 0.02, z: 0.42, rz: 0.2, r: 0, m: 'paper'});
    }),
    // Figure in a window box.
    figure: mk((g) => {
      g.box(1, 1, 0.06, {z: -0.47, r: 0, ...PRINT, tex: {front: F, back: F}, skip: ['bottom', 'top']}); g.box(1, 0.2, 0.94, {z: 0.03, r: 0, ...PRINT, tex: {front: part(F, 0, 0, 1, 0.2), left: part(S, 0, 0, 1, 0.2), right: part(S, 0, 0, 1, 0.2)}, skip: ['back', 'bottom']}); g.box(1, 0.05, 1, {y: 0.95, r: 0, ...PRINT, tex: {top: T, front: T}, skip: ['back']}); for (const s of [-1, 1]) g.box(0.03, 0.75, 0.94, {x: s * 0.485, y: 0.2, z: 0.03, r: 0, ...PRINT, tex: {left: S, right: S}, skip: ['top', 'bottom', 'back']});
      const B = {z: 0.06, sz: 1.25, m: 'plastic', c: '#8f8b82', crease: 3}; g.box(0.4, 0.03, 0.44, {y: 0.2, z: 0.06, r: 0, ...INK}); for (const s of [-1, 1]) { g.lathe([[0.07, 0], [0.052, 0.12], [0.06, 0.24]], 7, {...B, x: s * 0.075, y: 0.23}); g.lathe([[0.034, 0], [0.045, 0.2]], 6, {...B, x: s * 0.19, y: 0.46, rz: s * 0.15}); } g.lathe([[0.11, 0], [0.14, 0.12], [0.13, 0.24], [0.05, 0.3]], 8, {...B, y: 0.44}); g.ball(0.095, {...B, y: 0.8, seg: 8, rows: 5}); g.ball(0.072, {...B, y: 0.8, z: 0.13, sz: 0.7, m: 'gloss', c: '#8a6420', seg: 8, rows: 4});
    }),
    // Tin with a rolled rim; the crate shares it.
    bulk: mk((g) => { g.box(0.97, 0.88, 0.97, {r: 0, ...PRINT, metal: 0.35, tex: box, skip: ['bottom', 'top']}); g.box(1, 0.14, 1, {y: 0.86, r: 0, ...PRINT, metal: 0.35, tex: {top: T, front: part(S, 0, 0.8, 1, 1), back: part(S, 0, 0.8, 1, 1), left: part(S, 0, 0.8, 1, 1), right: part(S, 0, 0.8, 1, 1)}}); }),
  };
}

// Plain colours for shapes that take a tint instead of a printed face.
export const TINT = {plush_a: '#6f8fa3', plush_b: '#8f6a63'};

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
