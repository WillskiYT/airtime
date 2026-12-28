// Birds: a folded or spread wing is built feather by feather, coverts over secondaries over primaries.
import {vec, lerp, curve, DARK, MAW} from './anatomy.js';

// One wing along bone points a (shoulder), b (wrist), c (tip of the hand). Feathers hang toward `down` and fan out to the tip.
export function wing(f, a, b, c, {quill, cover, flight = 16, len = 0.9, wide = 0.075, down = [-0.5, -1, 0], face = [0, 0, 1], fan = 0.9, fold = 0, bone = 0.05}) {
  const spine = [[...a, bone * 1.5], [...vec.mix(a, b, 0.5), bone * 1.25], [...b, bone], [...vec.mix(b, c, 0.5), bone * 0.7], [...c, bone * 0.35]], out = vec.norm(vec.sub(c, b)), dn = vec.norm(down);
  for (let row = 0; row < 3; row++) {
    const n = Math.round(flight * [1, 1.15, 1.3][row]), L = len * [1, 0.56, 0.3][row], W = wide * [1, 0.95, 0.85][row];
    for (let i = n - 1; i >= 0; i--) {
      const t = i / (n - 1), p = curve(spine, 0.06 + t * 0.94), hand = Math.max(0, (t - 0.42) / 0.58), d = vec.norm(vec.mix(dn, out, hand ** 1.3 * fan)), z = (2 - row) * -0.022 + i * 0.0015, at = vec.add([p[0], p[1], p[2]], vec.mul(face, z)), l = L * (0.72 + 0.5 * Math.sin(Math.min(1, 0.2 + t * 0.95) * 2.3)) * (1 - fold * 0.2 * t) * f.r(0.95, 1.05);
      f.blade(at, vec.add(d, [f.r(-0.03, 0.03), f.r(-0.03, 0.03), 0]), face, l, W * (row ? 1 : 1 - hand * 0.25), {mat: row === 2 ? cover : quill, tip: row ? 0.35 : 0.55, bend: 0.1, cup: 0.25, nu: row ? 5 : 8, notch: row === 0 && hand > 0.3 ? 0.35 : 0});
    }
  }
  f.tube(spine, {mat: cover, k: 0.05, sides: 10, n: 14});
}
export function foot(f, x, y, z, s, skin, claw, grip = 0.6) {
  for (const [dx, dz] of [[1, 0.5], [1.1, 0], [1, -0.5], [-0.8, 0]]) {
    const e = [x + dx * s, y - s * 0.15, z + dz * s]; f.tube([[x, y + s * 0.2, z, s * 0.2], [x + dx * s * 0.55, y + s * 0.24, z + dz * s * 0.6, s * 0.17], [...e, s * 0.13]], {mat: skin, k: 0.015, sides: 8, n: 7});
    f.spike([[...e, s * 0.12], [e[0] + dx * s * 0.35, e[1] - s * 0.02, e[2] + dz * s * 0.2, s * 0.08], [e[0] + dx * s * 0.42, e[1] - s * grip, e[2] + dz * s * 0.22, 0]], {mat: claw, n: 6});
  }
}
// Perched raptor, facing +x and upright. p: phase.
export function bird(f, {bar, p, plum, quill, pale, bill, eye, skin, down = false, hook = 1, neck = 0.16, crest = 5, head = null, bow = 0, spread = p === 3 ? 1 : 0}) {
  bar ||= skin; const k = [0, 0.78, 1, 1.05][p], body = [[-0.34, 0.42, 0, 0.12], [-0.18, 0.62, 0, 0.25 * k], [0.02, 0.92, 0, 0.3 * k], [0.12, 1.2, 0, 0.25 * k], [0.16, 1.2 + (head ? 0.06 : neck), 0, 0.17 * k], [0.2, 1.3 + (head ? 0.04 : neck), 0, head ? 0.1 : 0.17]];
  f.tube(body, {mat: plum, k: 0.08, sides: 20, n: 30, fur: down ? {mat: {...plum, kind: 1}, len: 0.11, dens: 1500, lift: 0.7, wave: 0.8} : null});
  // breast feathers break up the outline
  if (!down) for (let i = 0; i < 90; i++) { const t = f.r(0.25, 0.85), c = curve(body, t), a = f.r(-1.9, 1.9), d = [Math.cos(a), 0, Math.sin(a)]; f.blade([c[0] + d[0] * c[3] * 0.93, c[1], c[2] + d[2] * c[3] * 0.93], [d[0] * 0.25, -1, d[2] * 0.25], d, f.r(0.12, 0.2), 0.035, {mat: f.r() < 0.18 ? pale : quill, bend: 0.25, nu: 5}); }
  const hx = 0.24 + bow, hy = 1.42 + neck - bow * 0.55, hm = head || plum;
  if (head) f.tube([[0.12, 1.2, 0, 0.17], [0.2 + bow * 0.3, 1.33 + neck, 0, 0.1], [hx, hy, 0, 0.1]], {mat: head, k: 0.05, n: 16, prof: (a, s) => 1 + 0.07 * Math.sin(s * 46)});
  f.part({at: [hx, hy, 0], yaw: [0, 0.15, 0.3, 0.55][p], pitch: -0.08}, () => {
    f.blob([0, 0, 0], head ? [0.17, 0.125, 0.12] : [0.2, 0.17, 0.165], {mat: hm, k: 0.08, fur: down ? {mat: {...plum, kind: 1}, len: 0.09, dens: 1700, lift: 0.8, wave: 0.8} : null}); f.blob([0.1, -0.02, 0], [0.13, 0.11, 0.1], {mat: hm, k: 0.06});
    f.spike([[0.17, 0.01, 0, 0.075], [0.29, 0.02, 0, 0.055], [0.37, -0.03, 0, 0.032], [0.375, -0.13 * hook, 0, 0]], {mat: bill, k: 0.02, sides: 12, n: 12, sx: 0.7}); f.spike([[0.16, -0.055, 0, 0.05], [0.26, -0.065, 0, 0.034], [0.33, -0.075, 0, 0]], {mat: bill, k: 0.01, sides: 10, sx: 0.7});
    f.both((e) => {
      f.eye([0.105, 0.035, e * 0.118], 0.034, [0.45, 0.02, e], eye); f.tube([[0.0, 0.07, e * 0.12, 0.02], [0.08, 0.085, e * 0.142, 0.026], [0.2, 0.035, e * 0.085, 0.014]], {mat: hm, k: 0.012, sides: 9, n: 9});
      if (!down) { if (!head) ringOf(f, [0.09, 0.03, e * 0.115], e, quill, pale); for (let i = 0; i < crest; i++) f.blade([-0.02 - i * 0.025, 0.13 - i * 0.02, e * (0.07 + i * 0.012)], [-1, 0.75 - i * 0.22, e * 0.35], [0, 0.3, e], 0.2 + p * 0.05, 0.03, {mat: quill, bend: -0.1, nu: 6}); }
    });
  });
  f.both((e) => {
    if (spread) wing(f, [0.0, 1.22, e * 0.2], [-0.1, 1.78, e * 0.85], [-0.2, 1.72, e * 1.5], {quill, cover: plum, len: 1.12, flight: 17, wide: 0.1, down: [-0.25, -1, e * 0.05], face: [1, 0.05, 0], fan: 0.8});
    else if (!down) wing(f, [0.08, 1.22, e * 0.23 * k], [0.06, 0.92, e * 0.34 * k], [-0.3, 0.5, e * 0.22], {quill, cover: plum, len: 0.62, flight: 11, wide: 0.075, down: [-0.55, -1, e * 0.02], face: [0.25, 0.1, e], fan: 0.5, fold: 1});
    else f.tube([[0.04, 1.12, e * 0.2, 0.09], [-0.02, 0.86, e * 0.27, 0.085], [-0.16, 0.66, e * 0.2, 0.03]], {mat: plum, k: 0.05, fur: {mat: {...plum, kind: 1}, len: 0.1, dens: 1500, lift: 0.5}});
    f.tube([[-0.06, 0.6, e * 0.13, 0.13], [0.02, 0.36, e * 0.15, 0.08], [0.0, 0.17, e * 0.15, 0.036], [0.02, 0.06, e * 0.15, 0.032]], {mat: plum, k: 0.06, n: 14}); foot(f, 0.02, 0.04, e * 0.15, 0.13, skin, bill, 0.7);
  });
  if (!down) for (let i = 0; i < 9; i++) f.blade([-0.3, 0.5, (i - 4) * 0.02], [-0.55, -1, (i - 4) * 0.07], [-0.8, 0.5, 0.3], 0.62, 0.06, {mat: quill, bend: 0.05});
  f.tube(p === 3 ? [[-0.5, -2.2, -0.12, 0.2], [-0.1, -0.7, -0.03, 0.16], [0.02, -0.02, 0, 0.13]] : [[-2.6, -0.2, -2.2, 0.055], [0, 0, 0, 0.065], [2.9, 0.04, 2.1, 0.06]], {mat: bar, k: 0, n: 26, prof: (a, s) => 1 + 0.08 * Math.sin(a * 2 + s * 14)});
}
// A disc of short stiff feathers around the eye.
function ringOf(f, c, e, quill, pale) { for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, d = [Math.cos(a) * 0.5, Math.sin(a), -e * 0.35 * Math.abs(Math.cos(a))]; f.blade([c[0] + d[0] * 0.04, c[1] + d[1] * 0.04, c[2]], d, [0.35, 0, e], 0.085, 0.014, {mat: i % 3 ? quill : pale, bend: 0.2, nu: 4}); } }
