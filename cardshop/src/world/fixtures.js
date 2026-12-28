// Built-in stations that replace menus: the order console, the notice board and the grading drop box.
// They hang where core/layout.js says and never move. Their screens show an idle picture; when you lean in, the
// interface lays live content over the same rectangle (see screenQuad in index.js).
import * as THREE from 'three';
import * as L from '../core/layout.js';
import {Geo} from './build.js';
import {SIGN} from './signs.js';
import {casts} from './light.js';

const PI = Math.PI, H = PI / 2;
// Size of the live area on each piece, and how far off the wall it stands. Local space: face centre, +z towards the viewer.
export const PANEL = {console: {w: 0.96, h: 0.592, tilt: 0}, board: {w: 1.24, h: 0.79, tilt: 0}, gradebox: {w: 0.56, h: 0.42, tilt: 0}};

const BUILD = {
  console(g) {
    g.box(1.04, 0.67, 0.032, {mid: true, z: -0.018, r: 0.006, m: 'plastic'}); g.box(1.0, 0.63, 0.002, {mid: true, z: -0.0015, r: 0, m: 'gloss'}); g.quad(0.96, 0.592, {z: 0, uv: SIGN.idle, glow: 1.35});
    g.box(0.5, 0.3, 0.04, {mid: true, z: -0.052, m: 'steel'}); g.box(0.62, 0.022, 0.13, {y: -0.4, z: 0.03, r: 0.004, m: 'oak'}); for (const s of [-1, 1]) g.box(0.012, 0.09, 0.09, {x: s * 0.27, y: -0.47, z: 0.0, m: 'steel'});
    g.box(0.36, 0.01, 0.1, {y: -0.377, z: 0.035, r: 0.003, m: 'plastic'}); for (let r = 0; r < 4; r++) for (let c = 0; c < 13; c++) g.box(0.021, 0.004, 0.017, {x: (c - 6) * 0.0255 + (r % 2) * 0.004, y: -0.367, z: 0.0 + r * 0.022, r: 0.001, m: 'plastic', c: '#3b3e43'});
    g.tube([[0.4, -0.33, -0.03], [0.42, -0.6, -0.055], [0.42, -1.3, -0.066]], 0.006, {seg: 8, tubeSeg: 6, m: 'rubber'}); for (let i = 0; i < 4; i++) g.box(0.07, 0.07, 0.0006, {mid: true, x: -0.59, y: 0.2 - i * 0.11, z: -0.06, rz: (i % 3 - 1) * 0.06, r: 0, m: 'paper', c: ['#c9b45a', '#b9c7a8', '#c9b45a', '#c99a8a'][i]});
  },
  board(g) {
    g.box(1.3, 0.86, 0.02, {mid: true, z: -0.012, r: 0, m: 'ply'}); g.quad(1.24, 0.79, {z: 0, uv: SIGN.papers, m: 'paper', c: '#ffffff'}); for (const s of [-1, 1]) { g.box(0.034, 0.9, 0.04, {mid: true, x: s * 0.637, z: 0.0, m: 'oak'}); g.box(1.24, 0.034, 0.04, {mid: true, y: s * 0.412, z: 0.0, m: 'oak'}); }
    g.box(0.5, 0.012, 0.05, {y: -0.452, z: 0.03, m: 'oak'}); for (let i = 0; i < 3; i++) g.cyl(0.006, 0.006, 0.12, {x: -0.12 + i * 0.03, y: -0.434, z: 0.032 + i * 0.006, rz: -H, seg: 6, r: 0, m: 'plastic', c: ['#1b1c1e', '#7d2a22', '#26527a'][i]});
  },
  gradebox(g) {
    // Steel drop box on the oak front: sloped hood, slot, lit instruction plate.
    g.box(0.6, 0.86, 0.17, {y: -0.61, z: -0.1, r: 0.006, m: 'steel', c: '#2f3236'}); g.box(0.62, 0.016, 0.2, {y: 0.25, z: -0.088, r: 0.003, m: 'steel'}); g.box(0.58, 0.45, 0.01, {mid: true, y: 0.0, z: -0.012, r: 0.002, m: 'plastic'}); g.quad(0.56, 0.42, {z: -0.0065, m: 'gloss', c: '#111214'});
    g.quad(0.5, 0.2, {y: 0.09, z: -0.0055, uv: SIGN.grade, glow: 0.9}); g.box(0.4, 0.034, 0.012, {mid: true, y: -0.11, z: -0.005, r: 0.002, m: 'chrome'}); g.box(0.36, 0.014, 0.0126, {mid: true, y: -0.11, z: -0.0045, r: 0, m: 'rubber', c: '#050505'}); g.box(0.42, 0.2, 0.012, {mid: true, y: -0.42, z: -0.012, r: 0.002, m: 'steel', c: '#383b40'}); g.cyl(0.013, 0.013, 0.008, {x: 0.16, y: -0.42, z: -0.008, rx: H, seg: 14, m: 'chrome'});
    g.box(0.1, 0.15, 0.03, {mid: true, x: -0.22, y: -0.2, z: 0.0, m: 'steel'}); for (let i = 0; i < 5; i++) g.box(0.086, 0.14, 0.001, {mid: true, x: -0.22, y: -0.182, z: -0.004 + i * 0.004, r: 0, m: 'paper', c: '#c8b48a'});
  },
};
export const fixtureMatrix = (f, out = new THREE.Matrix4()) => out.makeRotationY(f.heading).setPosition(f.x, f.y, f.z);

export function createFixtures(scene, material) {
  const g = new Geo(), up = new THREE.Vector3(0, 1, 0);
  for (const f of L.FIXTURES) g.within({x: f.x, y: f.y, z: f.z, ry: f.heading}, () => BUILD[f.id](g));
  const mesh = casts(new THREE.Mesh(g.build(), material)); mesh.name = 'fixtures'; scene.add(mesh);
  return {
    mesh,
    // Camera pose that fills most of the view with the panel, looking almost straight at it.
    view(id, camera) {
      const f = L.FIXTURE[id], p = PANEL[id]; if (!f) return null;
      const k = Math.tan(camera.fov * PI / 360), d = Math.max(p.h / 0.84 / (2 * k), p.w / 0.9 / (2 * k * camera.aspect)), n = new THREE.Vector3(Math.sin(f.heading), 0, Math.cos(f.heading)), target = new THREE.Vector3(f.x, f.y, f.z);
      return {position: target.clone().addScaledVector(n, d).addScaledVector(up, 0.012), target};
    },
    corners(id) { const p = PANEL[id], m = fixtureMatrix(L.FIXTURE[id]); return [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, y]) => new THREE.Vector3(x * p.w / 2, y * p.h / 2, 0).applyMatrix4(m)); },
  };
}
