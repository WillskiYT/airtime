// Every sound effect, by name. (v, t, o, r): voices, start time, options, r = helpers that keep repeats from sounding alike.
// They are the noises of a shop: paper, cardboard, a till drawer, a scanner, metal shelves. Only the few big moments of a
// day get a note, and it is a low, felted one.
import {midi} from './voices.js';

const thud = (v, t, f, g, r) => { v.tone(t, {f: f * r.near(0.06), to: f * 0.5, d: 0.13, g}); v.hiss(t, {f: 900 * r.near(0.2), q: 0.7, d: 0.05, g: g * 0.5}); };
const paper = (v, t, d, f, to, g, r) => v.hiss(t, {f: f * r.near(0.12), to: to * r.near(0.12), q: 0.8, a: d * 0.25, d: d * 0.75, g});
const click = (v, t, f, g, r) => { v.hiss(t, {f: f * r.near(0.1), q: 2.2, d: 0.014, g}); v.tone(t, {f: f * 0.16, to: f * 0.09, d: 0.02, g: g * 0.35}); };
const board = (v, t, g, r) => { v.hiss(t, {f: 380 * r.near(0.15), to: 220, q: 0.9, d: 0.1, g}); v.hiss(t, {f: 1500 * r.near(0.2), q: 0.8, d: 0.03, g: g * 0.35}); v.tone(t, {f: 125 * r.near(0.08), to: 72, d: 0.11, g: g * 0.9}); };
const drawer = (v, t, g, r) => { click(v, t, 2100, g * 0.7, r); v.hiss(t + 0.02, {f: 420, to: 980, q: 0.8, a: 0.05, d: 0.16, g: g * 0.55}); thud(v, t + 0.2, 135, g, r); v.hiss(t + 0.205, {f: 3300 * r.near(0.1), q: 5, d: 0.07, g: g * 0.3}); };
const clink = (v, t, g, r) => { v.hiss(t, {f: 4300 * r.near(0.15), q: 9, d: 0.05, g}); v.hiss(t, {f: 2700 * r.near(0.12), q: 7, d: 0.035, g: g * 0.8}); };
const beep = (v, t, f, d, g) => v.tone(t, {f, type: 'square', cut: 3600, a: 0.002, hold: d, d: 0.012, g});
// A soft chord from an old electric piano, for the few moments that deserve one.
const felt = (v, t, notes, d, g, o = {}) => notes.forEach((n, i) => v.fm(t + i * (o.gap || 0), {f: midi(n), ratio: 1, depth: 0.45, ring: 0.35, a: o.a || 0.012, d, g: g / Math.sqrt(notes.length), cut: o.cut || 900, room: 0.25}));

export const EFFECTS = {
  // Interface
  tap: (v, t, o, r) => click(v, t, 1500, 0.1, r),
  open: (v, t, o, r) => paper(v, t, 0.1, 700, 1500, 0.07, r),
  close: (v, t, o, r) => paper(v, t, 0.09, 1400, 600, 0.06, r),
  slate: (v, t, o, r) => { thud(v, t, 150, 0.1, r); click(v, t + 0.05, 1900, 0.07, r); },
  binder: (v, t, o, r) => { board(v, t, 0.17, r); paper(v, t + 0.07, 0.22, 1300, 2600, 0.09, r); },
  page: (v, t, o, r) => { const up = (o.dir ?? 1) > 0, g = o.soft ? 0.05 : 0.11; paper(v, t, 0.17 * r.near(0.15), up ? 1200 : 2300, up ? 2900 : 1100, g, r); v.hiss(t + 0.12, {f: 480 * r.near(0.1), q: 1.2, d: 0.05, g: g * 0.9}); },
  deny: (v, t, o, r) => { thud(v, t, 135, 0.14, r); thud(v, t + 0.085, 120, 0.11, r); },
  // A label gun: the squeeze, then the label going down.
  price: (v, t, o, r) => { click(v, t, 2400, 0.16, r); click(v, t + 0.07, 1500, 0.13, r); paper(v, t + 0.1, 0.07, 1800, 1100, 0.06, r); },
  detent: (v, t, o, r) => click(v, t, 1300 + 700 * Math.min(1, Math.max(0, o.v || 0)), 0.05, r),
  save: (v, t, o, r) => { click(v, t, 1700, 0.1, r); click(v, t + 0.09, 1200, 0.1, r); },
  step_done: (v, t, o, r) => { v.hiss(t, {f: 2600 * r.near(0.1), to: 3600, q: 1.4, a: 0.03, d: 0.08, g: 0.07}); v.hiss(t + 0.1, {f: 3400, to: 2200, q: 1.4, a: 0.02, d: 0.1, g: 0.08}); },      // a pen ticking a list
  goal: (v, t, o, r) => { EFFECTS.step_done(v, t, o, r); felt(v, t + 0.12, [57, 64], 0.9, 0.1); },
  claim: (v, t, o, r) => { drawer(v, t, 0.16, r); EFFECTS.coins(v, t + 0.24, o, r); },
  stamp: (v, t, o, r) => { thud(v, t, 160, 0.26, r); v.hiss(t + 0.015, {f: 1300, q: 0.8, d: 0.07, g: 0.09}); click(v, t + 0.16, 900, 0.07, r); },
  // Carrying and stocking
  lift: (v, t, o, r) => { paper(v, t, 0.13, 450, 1000, 0.13, r); v.tone(t, {f: 110 * r.near(0.06), to: 150, d: 0.1, g: 0.08}); },
  knock: (v, t, o, r) => { const g = Math.min(1, o.v || 0.5); click(v, t, 900 * r.near(0.2), 0.03 + 0.05 * g, r); board(v, t, 0.04 * g, r); },
  bump: (v, t, o, r) => { const g = Math.min(1, (o.v || 1) / 6); board(v, t, 0.05 + 0.3 * g, r); if (g > 0.35) board(v, t + 0.05 * r.near(0.3), 0.08 * g, r); },
  throw: (v, t, o, r) => { const g = 0.4 + 0.6 * (o.v || 0); paper(v, t, 0.1, 500, 1200, 0.1 * g, r); v.hiss(t + 0.02, {f: 500, to: 1500, q: 0.7, a: 0.05, d: 0.16, g: 0.1 * g}); },
  drop: (v, t, o, r) => { board(v, t, 0.3, r); board(v, t + 0.06 * r.near(0.2), 0.1, r); },
  place: (v, t, o, r) => { thud(v, t, 92, 0.32, r); v.hiss(t + 0.03, {f: 330, q: 1.5, d: 0.14, g: 0.11, room: 0.25}); click(v, t + 0.13, 1100, 0.08, r); },
  stock: (v, t, o, r) => { board(v, t, 0.13, r); click(v, t + 0.012, 1700 * r.near(0.15), 0.05, r); },
  unstock: (v, t, o, r) => { paper(v, t, 0.07, 1200, 700, 0.12, r); v.tone(t, {f: 180 * r.near(0.08), to: 120, d: 0.06, g: 0.07}); },
  card: (v, t, o, r) => { v.hiss(t, {f: 3300 * r.near(0.15), to: 1700, q: 1.1, d: 0.045, g: 0.12}); v.tone(t + 0.012, {f: 260 * r.near(0.08), to: 160, d: 0.03, g: 0.06}); },
  recycle: (v, t, o, r) => { for (let i = 0; i < 4; i++) board(v, t + i * 0.075 * r.near(0.3), 0.11, r); },
  tick: (v, t, o, r) => click(v, t, 1800, 0.05, r),
  step: (v, t, o, r) => { const odd = r.streak('step', 1) % 2; v.hiss(t, {f: (odd ? 190 : 230) * r.near(0.12), q: 0.9, d: 0.075, g: 0.5, pan: odd ? 0.12 : -0.12}); v.hiss(t + 0.02, {f: 1500 * r.near(0.2), q: 1, d: 0.03, g: 0.05}); },
  sweep: (v, t, o, r) => paper(v, t, 0.3, 900, 2300, 0.07, r),
  // Till
  scan: (v, t) => beep(v, t, 2350, 0.075, 0.045),
  key: (v, t, o, r) => { click(v, t, 1250, 0.13, r); beep(v, t + 0.004, 1250, 0.022, 0.012); },
  chip: (v, t, o, r) => { click(v, t, o.back ? 1500 : 2300, 0.12, r); v.tone(t, {f: 330 * r.near(0.08), to: 220, d: 0.03, g: 0.07}); },
  chips: (v, t, o, r) => { for (let i = 0; i < 6; i++) EFFECTS.chip(v, t + i * 0.042 * r.near(0.3), o, r); },
  coin: (v, t, o, r) => clink(v, t, 0.12, r),
  coins: (v, t, o, r) => { for (let i = 0; i < 4; i++) clink(v, t + i * 0.055 * r.near(0.5), 0.12, r); thud(v, t, 180, 0.05, r); },
  ask: (v, t, o, r) => { click(v, t, 1500, 0.1, r); paper(v, t + 0.05, 0.12, 900, 1500, 0.05, r); },
  drawer: (v, t, o, r) => drawer(v, t, 0.2, r),
  reader: (v, t, o, r) => { click(v, t, 1500, 0.1, r); thud(v, t + 0.03, 190, 0.05, r); v.tone(t + 0.2, {f: 1320, to: 1320, d: 0.07, g: 0.05}); },
  // The drawer rolls out, the change goes in, the receipt tears off.
  sale: (v, t, o, r) => { drawer(v, t, 0.24, r); clink(v, t + 0.27, 0.09, r); clink(v, t + 0.33, 0.07, r); v.hiss(t + 0.42, {f: 2400, to: 4200, q: 0.9, a: 0.03, d: 0.1, g: 0.08}); if (o.tip) EFFECTS.coins(v, t + 0.6, o, r); },
  wrong: (v, t) => { beep(v, t, 420, 0.09, 0.05); beep(v, t + 0.15, 420, 0.14, 0.05); },
  // Orders, crew, deals
  order: (v, t, o, r) => { click(v, t, 1500, 0.1, r); for (let i = 0; i < 7; i++) v.hiss(t + 0.07 + i * 0.032, {f: 1900 * r.near(0.08), q: 3, d: 0.016, g: 0.06}); paper(v, t + 0.31, 0.1, 1800, 3400, 0.07, r); },
  arrive: (v, t, o, r) => { v.hiss(t, {f: 260, to: 420, q: 0.8, a: 0.1, d: 0.25, g: 0.12, room: 0.3}); board(v, t + 0.36, 0.26, r); board(v, t + 0.58, 0.2, r); },
  hmm: (v, t, o, r) => { paper(v, t, 0.14, 700, 500, 0.06, r); thud(v, t + 0.13, 140, 0.1, r); },
  deal: (v, t, o, r) => { thud(v, t, 150, 0.16, r); for (let i = 0; i < 4; i++) paper(v, t + 0.1 + i * 0.06, 0.05, 1700, 2300, 0.07, r); },
  offer: (v, t, o, r) => { thud(v, t, 210, 0.13, r); thud(v, t + 0.14, 200, 0.12, r); },                    // knuckles on the counter
  hire: (v, t, o, r) => { EFFECTS.step_done(v, t, o, r); thud(v, t + 0.26, 150, 0.16, r); },
  door: (v, t, o, r) => { v.hiss(t, {f: 520 * r.near(0.1), to: 300, q: 0.7, a: 0.09, d: 0.26, g: 0.055, room: 0.3, pan: 0.2}); thud(v, t + 0.31, 120, 0.04, r); },
  dock: (v, t) => { for (const [f, g] of [[49, 0.13], [73, 0.08]]) v.tone(t, {f: f * 0.98, to: f, bend: 0.3, type: 'sawtooth', cut: 260, a: 0.35, hold: 0.5, d: 1.2, g, room: 0.6}); },
  mail: (v, t, o, r) => { paper(v, t, 0.13, 1500, 900, 0.09, r); thud(v, t + 0.12, 190, 0.09, r); },
  late: (v, t, o, r) => { paper(v, t, 0.13, 1500, 900, 0.09, r); felt(v, t + 0.1, [48, 51], 0.7, 0.13, {cut: 600}); },
  bundle: (v, t, o, r) => { for (let i = 0; i < 9; i++) v.hiss(t + i * 0.028, {f: 2500 + i * 90, q: 1.3, d: 0.03, g: 0.09}); board(v, t + 0.3, 0.24, r); },
  load: (v, t, o, r) => { paper(v, t, 0.16, 700, 1600, 0.12, r); thud(v, t + 0.14, 140, 0.18, r); },
  collect: (v, t, o, r) => { for (let i = 0; i < 6; i++) EFFECTS.card(v, t + i * 0.04, o, r); },
  // Packs. A better card gets a slower, deeper swell after it lands. The level never goes up, so it is a surprise and not a shock.
  crinkle: (v, t, o, r) => { for (let i = 0; i < 9; i++) v.hiss(t + i * 0.03 * r.near(0.6), {f: 3800 * r.near(0.4), q: 2.2, d: 0.022, g: 0.08}); },
  tear: (v, t, o, r) => { v.hiss(t, {f: 1700 * r.near(0.1), to: 4600, q: 0.7, a: 0.05, d: 0.28, g: 0.15}); for (let i = 0; i < 14; i++) v.hiss(t + 0.02 + i * 0.019 * r.near(0.4), {f: 2400 + i * 170, q: 3, d: 0.016, g: 0.1}); thud(v, t + 0.29, 150, 0.08, r); },
  flip: (v, t, o, r) => {
    const x = Math.max(0, Math.min(5, Math.round(o.excitement || 0)));
    EFFECTS.card(v, t, o, r); thud(v, t, 200, 0.2, r);
    if (x < 2) return;
    felt(v, t + 0.1, [45, 52, 57, 61, 64].slice(0, x), 0.5 + x * 0.35, 0.075, {a: 0.08 + x * 0.03, cut: 650 + x * 110});
    if (x >= 4) v.hiss(t + 0.12, {f: 3800, to: 6200, q: 1.5, a: 0.3, d: 0.3 + x * 0.2, g: 0.012, room: 0.4});
  },
  settle: (v, t, o, r) => { for (let i = 0; i < 4; i++) EFFECTS.card(v, t + i * 0.05, o, r); thud(v, t + 0.22, 160, 0.12, r); },
  fuse: (v, t, o, r) => { v.tone(t, {f: 62, to: 88, type: 'sawtooth', cut: 320, a: 0.25, d: 0.27, g: 0.11}); v.hiss(t, {f: 500, to: 1800, q: 1, a: 0.32, d: 0.18, g: 0.08}); EFFECTS.flip(v, t + 0.52, {excitement: Math.max(1, o.excitement || 1)}, r); },
  graded: (v, t, o, r) => { v.hiss(t, {f: 2100, to: 3900, q: 0.8, a: 0.04, d: 0.18, g: 0.1}); for (let i = 0; i < 3; i++) { clink(v, t + 0.26 + i * 0.09, 0.05, r); thud(v, t + 0.26 + i * 0.09, 240, 0.09, r); } },
  // The day and the rank
  opened: (v, t, o, r) => { click(v, t, 1300, 0.15, r); v.hiss(t + 0.08, {f: 360, to: 620, q: 0.7, a: 0.12, d: 0.3, g: 0.12, room: 0.25}); thud(v, t + 0.48, 105, 0.2, r); },      // lock, shutter, stop
  closing: (v, t, o, r) => { v.hiss(t, {f: 620, to: 340, q: 0.7, a: 0.1, d: 0.32, g: 0.11, room: 0.25}); thud(v, t + 0.4, 100, 0.22, r); click(v, t + 0.6, 1200, 0.12, r); },
  dayend: (v, t) => felt(v, t, [45, 52, 60, 64], 2, 0.12, {a: 0.05, cut: 800, gap: 0.03}),
  rank: (v, t, o, r) => { thud(v, t, 130, 0.14, r); felt(v, t + 0.05, [50, 57, 62, 66], 1.9, 0.16, {a: 0.03, cut: 1100, gap: 0.07}); },
  // Duels
  duel: (v, t, o, r) => { for (let i = 0; i < 6; i++) EFFECTS.card(v, t + i * 0.032, o, r); thud(v, t + 0.24, 120, 0.2, r); },
  hit: (v, t, o, r) => { const a = Math.min(8, o.amount || 1); thud(v, t, 150 - a * 8, 0.24, r); v.hiss(t, {f: 1400 * r.near(0.15), to: 420, q: 0.8, d: 0.08 + a * 0.012, g: 0.11}); },
  won: (v, t) => felt(v, t, [50, 57, 62, 66], 1.7, 0.16, {a: 0.02, cut: 1100, gap: 0.05}),
  lost: (v, t) => felt(v, t, [45, 48, 52], 1.7, 0.15, {a: 0.04, cut: 650, gap: 0.05}),
};
