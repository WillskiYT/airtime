// The player's gloved hands, sculpted with the same tools as the creatures and used as two cut-outs: palm and fingers go
// behind whatever is held, the thumb goes in front.
import * as THREE from 'three';
import {Form} from './form.js';
import {sculpt, material} from './sculpt.js';
import {makeCanvas, desk} from './plate.js';

const LONG = 2.1;                                                            // the pulling arm reaches further into view
export const HAND = {w: 460, h: 560, span: 5.0};                            // pixels, and picture height in scene units
// Left hand, seen by its owner. Origin is where the thumb pad presses on the lower left edge of what is held.
function hand(f, only) {
  const glove = material('hide', {a: '#35373a', b: '#232527', scale: 1.5, spec: 0.07, gloss: 7, bump: 0.16}), pad = material('hide', {a: '#24262a', b: '#17181a', scale: 5, spec: 0.12, gloss: 12, bump: 0.35}), cloth = material('hide', {a: '#474d50', b: '#434a4d', scale: 6, spec: 0.02, gloss: 4, bump: 0.12}), cuff = material('hide', {a: '#1f2123', b: '#131415', scale: 6, spec: 0.05, gloss: 6, bump: 0.2}), seam = material('hide', {a: '#6c6259', b: '#3a342f', scale: 6, spec: 0.1, gloss: 8});
  const wrinkles = only === 'pinch' ? 44 : 21, thumb = [[-0.68, -1.02, 0.1, 0.34], [-0.5, -0.66, 0.24, 0.275], [-0.26, -0.3, 0.32, 0.215], [-0.03, 0.0, 0.27, 0.215], [0.13, 0.2, 0.18, 0.18]];
  if (only === 'thumb') {
    f.tube(thumb, {mat: glove, k: 0.05, sides: 22, n: 30, sx: 1.06, sy: (s) => 1 - s * 0.16});
    f.tube([[-0.04, 0.0, 0.36, 0.12], [0.06, 0.13, 0.3, 0.125], [0.14, 0.23, 0.22, 0.09]], {mat: pad, k: 0.05, sides: 14, n: 10});
    f.tube([[-0.46, -0.3, 0.38, 0.012], [-0.3, -0.36, 0.53, 0.012], [-0.12, -0.42, 0.4, 0.012]], {mat: seam, k: 0.01, sides: 6}); return;
  }
  if (only === 'pinch') {                                                    // thumb over a bent forefinger, the rest closed into the palm
    f.tube(thumb, {mat: glove, k: 0.06, sides: 22, n: 30, sx: 1.06});
    f.tube([[-0.86, -0.5, -0.3, 0.3], [-0.52, 0.06, -0.3, 0.235], [-0.12, 0.34, -0.2, 0.19], [0.16, 0.34, -0.04, 0.165]], {mat: glove, k: 0.06, sides: 18, n: 26});
    [[-0.5, 0.21], [-0.86, 0.19]].forEach(([y, r], i) => f.tube([[-0.8 - i * 0.12, y - 0.05, -0.4, r * 1.2], [-0.38 - i * 0.12, y + 0.02, -0.42, r * 1.08], [-0.2 - i * 0.14, y - 0.12, -0.2, r * 0.95]], {mat: glove, k: 0.06, sides: 16, n: 18}));
    f.tube([[-1.42, -2.1, -0.16, 0.38], [-1.2, -1.6, -0.16, 0.44], [-0.98, -1.05, -0.24, 0.52], [-0.82, -0.6, -0.3, 0.44], [-0.72, -0.25, -0.32, 0.3]], {mat: glove, k: 0.14, sides: 26, n: 30, sx: 0.95, sy: 0.8});
  } else {
  f.tube(thumb, {mat: glove, k: 0.12, sides: 22, n: 30, sx: 1.06});
  f.tube([[-1.42, -2.1, -0.16, 0.38], [-1.12, -1.55, -0.14, 0.42], [-0.72, -0.98, -0.16, 0.5], [-0.3, -0.42, -0.26, 0.5], [0.05, 0.05, -0.36, 0.42]], {mat: glove, k: 0.12, sides: 26, n: 30, sx: 1.1, sy: 0.72});
  [[0.18, 0.75, 0.86, 0.15], [0.42, 0.42, 1.15, 0.155], [0.5, 0.06, 1.2, 0.15], [0.42, -0.3, 1.05, 0.13]].forEach(([dx, y, l, r]) => f.tube([[-0.06, y - 0.42, -0.34, r * 1.2], [dx * 0.4 + 0.16, y - 0.1, -0.52, r * 1.1], [dx + 0.3, y + 0.05, -0.55, r], [dx + l * 0.62, y + 0.08, -0.42, r * 0.82]], {mat: glove, k: 0.07, sides: 14, n: 18}));
  }
  f.tube([[-1.75, -2.72, -0.12, 0.5], [-1.5, -2.25, -0.13, 0.485], [-1.34, -1.98, -0.14, 0.47]], {mat: cuff, k: 0.02, sides: 26, sx: 1.08, sy: 0.86, prof: (a, s) => 1 + 0.018 * Math.sin(s * 40)});
  f.tube([...(only === 'pinch' ? [[-6.4, -10.2, -0.1, 1.5], [-4.7, -7.6, -0.1, 1.2]] : []), [-3.3, -5.4, -0.1, 0.95], [-2.6, -4.2, -0.1, 0.8], [-2.0, -3.15, -0.12, 0.64], [-1.72, -2.68, -0.12, 0.56]], {mat: cloth, k: 0.03, sides: 28, n: 40, sx: 1.05, sy: 0.9, prof: (a, s) => 1 + 0.035 * Math.sin(s * wrinkles + Math.sin(a * 2) * 1.6) + 0.02 * Math.sin(s * wrinkles * 2.2 + a * 3)});
}
const LIGHT = {key: [-0.35, 0.78, 0.5], keyC: [2.6, 2.4, 2.1], sky: [0.05, 0.054, 0.06], ground: [0.02, 0.018, 0.016], rim: [0.75, 0.3, -0.4], rimC: [0.7, 0.66, 0.6], fog: [0, 0, 0], fogK: 0, far: [0, 0, 0], near: [0, 0, 0], haze: [0.3, 0.3, 0.3], floor: null};
function* cut(only) {
  const f = new Form('hand'), long = only === 'pinch' ? LONG : 1; hand(f, only); yield;
  const run = sculpt(f, {focus: [-0.75 * long, -1.05 * long, 0], zoom: 1 / 0.42 / HAND.span / long, yaw: 0, pitch: 0, lens: 9}, LIGHT, only === 'pinch' ? HAND.w * 1.4 : HAND.w, only === 'pinch' ? HAND.h * 1.4 : HAND.h); let r; while (!(r = run.next()).done) yield;
  const c = makeCanvas(r.value.rgba.width, r.value.rgba.height), im = r.value.rgba, d = im.data; for (let i = 0; i < d.length; i += 4) { const a = d[i + 3]; if (a < 40) d[i + 3] = 0; } const g = c.getContext('2d'); g.putImageData(im, 0, 0);
  // The thumb melts into the hand behind it instead of ending in a cap.
  if (only === 'thumb') { const s = HAND.h / HAND.span, X = (x) => HAND.w / 2 + (x + 0.75) * s, Y = (y) => HAND.h / 2 - (y + 1.05) * s, f2 = g.createLinearGradient(X(-0.72), Y(-1.0), X(-0.36), Y(-0.42)); f2.addColorStop(0.1, '#000'); f2.addColorStop(1, 'rgba(0,0,0,0)'); g.globalCompositeOperation = 'destination-out'; g.fillStyle = f2; g.fillRect(0, 0, HAND.w, HAND.h); }
  return c;
}
let pics = null, job = null;
function* both() { const a = yield* cut('hand'), b = yield* cut('thumb'), c = yield* cut('pinch'); return [a, b, c]; }
// Works on the pictures for at most `ms`; true once they are ready.
export function prepareHands(ms = 6) {
  if (pics) return true; if (!job || desk.owner !== job) desk.owner = job = {run: both()};
  for (const end = performance.now() + ms; performance.now() < end;) { const r = job.run.next(); if (r.done) { pics = r.value; job = desk.owner = null; return true; } }
  return false;
}
// place(x, y, turn, size) puts the thumb pad there. Each cut-out sits at its own depth, so size is corrected for distance.
export function makeHand(side, eye) {
  while (!prepareHands(50));
  const w = HAND.span * HAND.w / HAND.h, group = new THREE.Group(), mk = (cv, z, order, long = 1) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const g = new THREE.PlaneGeometry(w * long, HAND.span * long); g.translate(-0.75 * long, -1.05 * long, 0); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({map: t, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide})); m.renderOrder = order; m.userData.z = z; group.add(m); return m; };
  const parts = [mk(pics[0], -0.35, 1), mk(pics[1], 0.62, 12), mk(pics[2], 0.7, 12, LONG)]; parts[2].visible = false;
  return {
    group, place(x, y, turn = 0, size = 1, z = 0) { for (const m of parts) { const d = m.userData.z + z, k = (eye - d) / eye; m.position.set(x * k, y * k, d); m.scale.set(side * size * k, size * k, 1); m.rotation.z = turn * side; } },
    pinch(on) { parts.forEach((m, i) => { m.visible = on === (i === 2); }); },
    shade(v) { for (const m of parts) m.material.color.setScalar(v); },
    dispose() { for (const m of parts) { m.geometry.dispose(); m.material.map.dispose(); m.material.dispose(); } },
  };
}
