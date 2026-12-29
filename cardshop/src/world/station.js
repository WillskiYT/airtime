// The place itself: the concourse and the rented units that open onto it. What is outside the windows lives in sky.js.
// Unit geometry is rebuilt only when a room or a finish changes. Light is worked out in material.js.
import * as THREE from 'three';
import * as L from '../core/layout.js';
import {STYLE} from '../data/styles.js';
import {Geo, rgb, split} from './build.js';
import {surface, LEVEL} from './material.js';
import {casts} from './light.js';
import {canvas, texture} from './art.js';
import {SIGN, paintSigns, SHEET} from './signs.js';

const PI = Math.PI, H = PI / 2, {CELL, WALL, WALL_H, DOOR_W, GATE_W, CONCOURSE: C, PAD, LOT} = L;
const LEAF_H = 2.06, LINTEL = 2.12, GATE_H = 2.3, DOOR_H = 2.45, CEIL = 4.7, WALLS = 3, RING = 92, CORE = WALL - 0.012, STEEL = '#1d1e20', JOINT = '#0f0f10';
const TRIM = {steel: 'steel', raw: 'chrome', metal: 'brass', enamel: 'plastic', oak: 'oak'};

export function createStation(scene, state, cards) {
  const signCv = canvas(...SHEET), signTex = texture(signCv, {aniso: 8}); paintSigns(signCv, state, cards);
  const paint = surface({map: signTex}), glassMat = surface({glass: true, opacity: 0.04, roughness: 0.05});
  const conc = new THREE.Group(), shop = new THREE.Group(), T = {glows: []}; conc.name = 'concourse'; shop.name = 'shop'; scene.add(conc, shop);
  const add = (parent, geo, name, {mat = paint, order = 0, cast = false, wall = false} = {}) => { const m = new THREE.Mesh(geo, mat); m.name = name; if (mat === paint) m.userData.raw = geo; fine(m); m.renderOrder = order; m.matrixAutoUpdate = false; if (cast) casts(m); if (wall) m.layers.enable(WALLS); parent.add(m); return m; };
  // On the low setting light is worked out per corner, so big surfaces need more corners. The ceiling has the tightest pools of light.
  function fine(m) { const raw = m.userData.raw; if (raw) m.geometry = LEVEL.now === 0 ? (raw.userData.cut ||= split(raw, m.name === 'ceiling' ? 0.45 : 1.6)) : raw; }
  const wipe = (g) => { for (const c of [...g.children]) { g.remove(c); c.geometry.dispose(); c.userData.raw?.dispose(); c.userData.raw?.userData.cut?.dispose(); } };
  const flat = (g, x, y, z, w, d, o) => g.quad(w, d, {x, y, z, rx: -H, ...o});

  // Concourse ---------------------------------------------------------------------------------------------------
  {
    const g = new Geo(), top = new Geo(), far = new Geo(), gl = new Geo(), X = C.x1, Z = C.z1;
    g.grid([-X, 0, Z], [X, 0, Z], [-X, 0, 0], [0, 1, 0], 1, 1, {m: 'concrete', layer: 'terrazzo', c: '#6a6966', rough: 0.3});
    for (let x = -18; x <= 18; x += 3) flat(g, x, 0.003, Z / 2, 0.012, Z, {m: 'iron', c: '#3a3a3a', metal: 0.4}); for (const z of [2.2, 5.2, 8.2]) flat(g, 0, 0.003, z, 36, 0.012, {m: 'iron', c: '#3a3a3a', metal: 0.4});
    flat(g, 0, 0.004, 8.45, 36, 0.09, {m: 'rubber', c: '#8d7a3f', rough: 0.7});
    // Delivery bay: rubber mat with taped edges and stencilled lettering.
    g.plate(PAD.w + 0.1, PAD.d + 0.1, 0.006, {x: PAD.x, z: PAD.z, rad: 0.03, r: 0.002, m: 'rubber', c: '#2a2b2d'});
    for (const s of [-1, 1]) { flat(g, PAD.x, 0.0068, PAD.z + s * (PAD.d / 2 + 0.01), PAD.w + 0.07, 0.05, {m: 'rubber', c: '#b58d22', rough: 0.6}); flat(g, PAD.x + s * (PAD.w / 2 + 0.01), 0.0068, PAD.z, 0.05, PAD.d, {m: 'rubber', c: '#b58d22', rough: 0.6}); }
    flat(g, PAD.x, 0.0072, PAD.z + PAD.d / 2 - 0.2, 1.5, 0.26, {uv: SIGN.pad, m: 'rubber', c: '#ffffff'});

    // Window side: sill, glazing, benches.
    g.box(36, 0.5, 0.34, {z: Z + 0.02, m: 'steel', c: '#2a2b2e'}); g.box(36, 0.05, 0.46, {y: 0.5, z: Z - 0.03, m: 'oak', c: '#6f5337'}); g.box(36, 0.9, 0.34, {y: 3.85, z: Z + 0.02, m: 'steel', c: '#2a2b2e'});
    // One wide pane faces the shop door; heavy pillars and thin mullions alternate outwards from it.
    gl.quad(5.2, 3.35, {y: 2.2, z: Z + 0.05, ry: PI, c: '#cfe3f2'});
    for (const q of [-1, 1]) {
      for (let i = 0; i <= 6; i++) { const x = q * (2.6 + i * 2.5667), big = i % 2 === 0; g.box(big ? 0.26 : 0.09, 3.5, big ? 0.36 : 0.16, {x, y: 0.5, z: Z + 0.02, m: 'steel', c: big ? '#2a2b2e' : STEEL}); if (i < 6) gl.quad(2.5, 3.35, {x: x + q * 1.283, y: 2.2, z: Z + 0.05, ry: PI, c: '#cfe3f2'}); }
      g.box(15.4, 0.06, 0.12, {x: q * 10.3, y: 2.86, z: Z + 0.02, m: 'steel'});
    }
    for (const x of L.BENCHES) {
      for (let i = 0; i < 4; i++) g.box(3.0, 0.035, 0.09, {x, y: 0.42, z: 8.1 + i * 0.108, m: 'oak', c: '#8d6a45', r: 0.005});
      for (const s of [-1, 0, 1]) { g.box(0.04, 0.42, 0.05, {x: x + s * 1.35, z: 8.12, m: 'steel'}); g.box(0.04, 0.42, 0.05, {x: x + s * 1.35, z: 8.42, m: 'steel'}); g.box(0.04, 0.03, 0.36, {x: x + s * 1.35, y: 0.39, z: 8.27, m: 'steel'}); }
    }
    for (const x of L.BINS) { g.cyl(0.2, 0.2, 0.78, {x, z: 8.2, seg: 22, m: 'steel', c: '#33353a'}); g.torus(0.195, 0.012, {x, y: 0.78, z: 8.2, rx: H, m: 'chrome', seg: 24, tubeSeg: 6}); g.cyl(0.18, 0.18, 0.01, {x, y: 0.74, z: 8.2, m: 'rubber', seg: 20, c: '#0c0c0d'}); }

    // Ceiling: dark deck, cross beams, ducts, pipes and long cool lights.
    // The middle of the roof is glass, so our own ring can be seen arching overhead.
    const R0 = 2.3, R1 = 5.7; for (const [a, b] of [[0, R0], [R1, Z]]) top.grid([-X, CEIL, a], [X, CEIL, a], [-X, CEIL, b], [0, -1, 0], 1, 1, {m: 'plaster', c: '#232427'});
    for (let x = -15.75; x < 18; x += 4.5) gl.quad(4.4, R1 - R0, {x, y: CEIL + 0.1, z: (R0 + R1) / 2, rx: H, c: '#cfe3f2'});
    for (const z of [R0, R1]) top.box(36, 0.3, 0.1, {y: CEIL - 0.08, z, m: 'steel', c: '#2a2b2e'});
    for (let x = -15.75; x < 18; x += 4.5) top.box(0.18, 0.34, 9, {x, y: CEIL - 0.34, z: 4.5, m: 'steel', c: '#242528'});
    for (let i = 0; i < 8; i++) { const x = -15.75 + i * 4.5; for (const z of [1.9, 6.0]) { top.box(3.4, 0.07, 0.11, {x, y: CEIL - 0.62, z, m: 'steel'}); top.box(3.36, 0.008, 0.075, {x, y: CEIL - 0.626, z, r: 0, c: '#eaf3ff', glow: 2.6}); for (const s of [-1, 1]) top.cyl(0.004, 0.004, 0.56, {x: x + s * 1.4, y: CEIL - 0.56, z, seg: 5, r: 0, m: 'steel'}); } }
    top.cyl(0.24, 0.24, 36, {x: -18, y: CEIL - 0.42, z: 7.6, rz: -H, seg: 20, r: 0, open: true, m: 'chrome', c: '#84878b', rough: 0.45}); for (let x = -17.4; x < 18; x += 1.2) top.torus(0.243, 0.008, {x, y: CEIL - 0.42, z: 7.6, ry: H, m: 'chrome', c: '#8e9195', seg: 20, tubeSeg: 4});
    for (const [z, r] of [[1.0, 0.045], [1.14, 0.03], [1.24, 0.03]]) top.cyl(r, r, 36, {x: -18, y: CEIL - 0.44, z, rz: -H, seg: 9, r: 0, open: true, m: 'iron', c: r > 0.04 ? '#6b2f28' : '#55585c', metal: 0.3});
    for (const x of [-7.5, 7.5]) { for (const s of [-1, 1]) top.cyl(0.006, 0.006, 0.8, {x: x + s * 0.9, y: 3.62, z: 4.4, seg: 6, r: 0, m: 'steel'}); top.box(2.3, 0.4, 0.06, {x, y: 3.24, z: 4.4, m: 'steel'}); for (const s of [-1, 1]) top.quad(2.16, 0.34, {x, y: 3.44, z: 4.4 + s * 0.0315, ry: s < 0 ? PI : 0, uv: SIGN.deck, glow: 1.1}); }

    // Ends of the concourse: glazed bulkhead doors, always shut. Behind them the deck climbs with the ring.
    for (const s of [-1, 1]) g.within({x: s * X, z: 4.5, ry: -s * H}, () => {
      const W = 1.9, top = 3.0;
      for (const q of [-1, 1]) g.box(4.5 - W, CEIL, 0.1, {x: q * (W + (4.5 - W) / 2), z: -0.03, m: 'plaster', c: '#5f605f'}); g.box(2 * W, CEIL - top, 0.1, {y: top, z: -0.03, m: 'plaster', c: '#5f605f'}); g.box(4.5 - W, 0.14, 0.03, {x: W + (4.5 - W) / 2, z: 0.035, m: 'steel'}); g.box(4.5 - W, 0.14, 0.03, {x: -W - (4.5 - W) / 2, z: 0.035, m: 'steel'});
      for (const q of [-1, 1]) {
        g.box(0.14, top, 0.34, {x: q * W, m: 'steel'}); const m = q * W / 2, D = {m: 'chrome', c: '#777a7e', rough: 0.42};
        g.box(W - 0.08, 0.62, 0.06, {x: m, y: 0.02, z: -0.06, ...D}); g.box(W - 0.08, 0.2, 0.06, {x: m, y: top - 0.24, z: -0.06, ...D}); for (const e of [-1, 1]) g.box(0.14, top - 0.8, 0.06, {x: m + e * (W / 2 - 0.11), y: 0.62, z: -0.06, ...D}); g.box(W - 0.3, 0.03, 0.07, {x: m, y: 1.04, z: -0.06, m: 'steel'});
        gl.push({x: s * X, z: 4.5, ry: -s * H}); gl.quad(W - 0.36, top - 0.86, {x: m, y: 0.62 + (top - 0.86) / 2, z: -0.06, c: '#dfe9ee'}); gl.pop(); g.box(0.03, 0.5, 0.05, {x: q * 0.12, y: 0.95, z: 0, m: 'steel'});
      }
      g.box(2 * W + 0.12, 0.12, 0.34, {y: top, m: 'steel'}); g.box(1.6, 0.36, 0.07, {y: top + 0.24, z: 0.05, m: 'steel'}); g.quad(1.5, 0.3, {y: top + 0.42, z: 0.0865, uv: SIGN.exit, glow: 1.3});
    });
    for (const s of [-1, 1]) for (let i = 0; i < 17; i++) {                    // three metres of ring at a time
      const a = (i * 3 + 1.5) / RING, L3 = 3.06, bay = i % 4;
      far.within({x: s * (X + Math.sin(a) * RING), y: RING - Math.cos(a) * RING, rz: s * a}, () => {
        far.quad(L3, Z, {z: Z / 2, rx: -H, layer: 'terrazzo', m: 'concrete', c: '#6a6966', rough: 0.3}); far.quad(L3, 0.09, {y: 0.004, z: 8.45, rx: -H, m: 'rubber', c: '#8d7a3f'}); far.quad(L3, Z, {y: CEIL, z: Z / 2, rx: H, m: 'plaster', c: '#232427'});
        far.box(0.24, CEIL, 0.3, {x: -1.4, z: 0.1, m: 'steel', c: '#2a2b2e'}); far.box(0.24, CEIL, 0.36, {x: -1.4, z: Z - 0.1, m: 'steel', c: '#2a2b2e'}); far.box(0.2, 0.34, Z, {x: -1.4, y: CEIL - 0.34, z: Z / 2, m: 'steel', c: '#242528'});
        far.quad(L3, CEIL, {y: CEIL / 2, m: 'plaster', c: '#4a4c4f'}); if (bay === 1 || bay === 2) { far.quad(2.6, 2.7, {x: 0.1, y: 1.4, z: 0.02, m: 'chrome', c: bay === 1 ? '#6c6f72' : '#3a3c3f', rough: 0.5}); far.box(2.6, 0.5, 0.08, {x: 0.1, y: 2.95, z: 0.05, m: 'steel'}); far.quad(1.6, 0.07, {x: 0.1, y: 3.2, z: 0.095, c: ['#ffb35c', '#9fd0ff', '#e8e2d4'][i % 3], glow: 1.8}); }
        far.box(L3, 0.55, 0.34, {z: Z, m: 'steel', c: '#2a2b2e'}); far.box(L3, 0.9, 0.34, {y: 3.85, z: Z, m: 'steel', c: '#2a2b2e'}); far.quad(L3, 3.4, {y: 2.2, z: Z + 0.02, ry: PI, m: 'gloss', c: '#0a0d12'});
        for (const z of [1.9, 6.0]) { far.box(2.3, 0.05, 0.11, {x: 0.1, y: CEIL - 0.55, z, m: 'steel'}); far.quad(2.26, 0.08, {x: 0.1, y: CEIL - 0.552, z, rx: H, c: '#eaf3ff', glow: 2.6}); }
      });
    }
    // Metal cladding above the units, with a steel header under it.
    for (let i = 0; i < 24; i++) top.box(1.49, CEIL - WALL_H - 0.1, 0.05, {x: -17.25 + i * 1.5, y: WALL_H + 0.1, z: 0.0, m: 'chrome', c: i % 5 === 2 ? '#3a3c3f' : '#3f4144', rough: 0.55, metal: 0.7});
    top.box(36, 0.16, 0.2, {y: WALL_H - 0.04, z: 0.02, m: 'steel'});
    add(conc, g.build(), 'concourse', {cast: true}); add(conc, top.build(), 'overhead'); add(conc, far.build(), 'ringDeck'); add(conc, gl.build(), 'panes', {mat: glassMat, order: 3});
  }
  const nameGeo = new Geo(); nameGeo.box(3.3, 0.46, 0.07, {y: 2.97, z: 0.6, m: 'steel'}); nameGeo.quad(3.1, 3.1 * 240 / 1536 * 0.9, {y: 3.2, z: 0.636, uv: SIGN.name, glow: 1.9});
  add(conc, nameGeo.build(), 'nameSign');

  // Glass doors that slide into the walls, and the lit sign in the window ------------------------------------------------
  const lw = DOOR_W / 2 - 0.01, leaf = new Geo(), pane = new Geo();
  for (const s of [-1, 1]) leaf.box(0.05, DOOR_H - 0.03, 0.045, {x: s * (lw / 2 - 0.025), y: 0.015, m: 'steel'}); leaf.box(lw, 0.09, 0.045, {y: 0.015, m: 'steel'}); leaf.box(lw, 0.06, 0.045, {y: DOOR_H - 0.075, m: 'steel'});
  for (const s of [-1, 1]) { leaf.cyl(0.011, 0.011, 0.7, {x: -lw / 2 + 0.09, y: 0.78, z: s * 0.05, seg: 10, m: 'chrome', r: 0}); for (const y of [0.84, 1.42]) leaf.cyl(0.007, 0.007, 0.05, {x: -lw / 2 + 0.09, y, z: s * 0.05 - (s > 0 ? 0.05 : 0), rx: H, seg: 6, r: 0, m: 'chrome'}); }
  pane.quad(lw - 0.1, DOOR_H - 0.16, {y: DOOR_H / 2, c: '#dfe9ee'}); pane.quad(0.17, 0.24, {x: 0.22, y: 1.5, z: 0.004, c: '#dfe9ee'});
  // Building B has two hinged doors, one to the concourse and one into the shop. The leaf hangs from its own edge.
  const swing = new Geo(), lw2 = LOT.door.w - 0.1;
  swing.box(lw2, LEAF_H, 0.044, {x: lw2 / 2, y: 0.012, r: 0.003, m: 'walnut', c: '#3b302a'}); for (const z of [-1, 1]) { swing.box(lw2 - 0.1, 0.2, 0.004, {x: lw2 / 2, y: 0.04, z: z * 0.023, r: 0.001, m: 'chrome', rough: 0.45}); swing.box(0.045, 0.2, 0.008, {x: lw2 - 0.075, y: 0.95, z: z * 0.026, r: 0.002, m: 'plastic', c: '#cfd2d4', rough: 0.3}); swing.box(0.014, 0.014, 0.04, {x: lw2 - 0.075, y: 1.075, z: z * 0.045, r: 0.003, m: 'plastic', c: '#cfd2d4', rough: 0.3}); swing.box(0.13, 0.018, 0.014, {x: lw2 - 0.13, y: 1.073, z: z * 0.062, r: 0.004, m: 'plastic', c: '#cfd2d4', rough: 0.3}); }
  for (const y of [0.22, 1.0, 1.82]) swing.cyl(0.011, 0.011, 0.11, {x: 0, y, z: 0.022, seg: 10, r: 0.001, m: 'plastic', c: '#cfd2d4', rough: 0.3});
  const inst = (geo, mat, name, n, order = 0) => { const m = new THREE.InstancedMesh(geo, mat, n); m.name = name; m.frustumCulled = false; m.renderOrder = order; conc.add(m); return m; };
  const glazed = [inst(leaf.build(), paint, 'doors', 2), inst(pane.build(), glassMat, 'doorGlass', 2, 3)], hinged = inst(swing.build(), paint, 'hingedDoors', 2);
  // Street door: hinged at the shop's end, opens outward. Inner door: hinged at the back, opens into the shop.
  const HINGES = [{x: LOT.front.x - lw2 / 2, z: 0.05, shut: 0, turn: -1.75}, {x: LOT.door.x - 0.05, z: LOT.door.z - lw2 / 2, shut: -H, turn: -1.75}];
  const dm = new THREE.Matrix4(), turn = new THREE.Matrix4().makeRotationY(PI), doorT = [0, 0, 0], working = [true, false, false];
  const placeDoors = (k) => {
    if (k) { const d = HINGES[k - 1], e = doorT[k] * doorT[k] * (3 - 2 * doorT[k]); hinged.setMatrixAt(k - 1, dm.makeRotationY(d.shut + d.turn * e).setPosition(d.x, 0, d.z)); hinged.instanceMatrix.needsUpdate = true; return; }
    for (const s of [-1, 1]) { dm.makeTranslation(s * (DOOR_W / 4 + doorT[0] * (DOOR_W / 2 - 0.06)), 0, 0); if (s < 0) dm.multiply(turn); for (const m of glazed) m.setMatrixAt(s < 0 ? 0 : 1, dm); }
    for (const m of glazed) m.instanceMatrix.needsUpdate = true;
  };
  const SIGN_AT = {x: 2.05, y: 2.46, w: 1.0, h: 0.37, z: 0.12};
  const signs = ['open', 'closed'].map((k) => { const g = new Geo(); for (const s of [1, -1]) g.within({x: SIGN_AT.x, y: SIGN_AT.y, z: s * SIGN_AT.z, ry: s < 0 ? PI : 0}, () => { g.box(SIGN_AT.w, SIGN_AT.h, 0.03, {mid: true, m: 'gloss'}); g.quad(SIGN_AT.w - 0.02, SIGN_AT.h - 0.02, {z: 0.0155, uv: SIGN[k], glow: k === 'open' ? 2.4 : 0.8}); }); for (const s of [-1, 1]) g.cyl(0.004, 0.004, 0.24, {x: SIGN_AT.x + s * 0.4, y: SIGN_AT.y + 0.18, z: 0.12, seg: 5, r: 0, m: 'steel'}); return add(conc, g.build(), k); });

  // The units ----------------------------------------------------------------------------------------------------------
  const rnd = (i) => { const v = Math.sin(i * 127.1) * 43758.5453; return v - Math.floor(v); };
  const tone = (hex, k) => { const c = rgb(hex); return `#${c.map((v) => Math.round(255 * Math.min(1, Math.max(0, v * k) ** (1 / 2.2))).toString(16).padStart(2, '0')).join('')}`; };
  const FLOORS = {
    slab(g, x0, z0, st) { flat(g, x0 + 3, 0, z0 + 3, 6, 6, {m: 'concrete', c: st.colors[0], rough: 0.36}); for (const o of [0, 3]) { flat(g, x0 + o, 0.0015, z0 + 3, 0.007, 6, {m: 'concrete', c: st.colors[2], rough: 0.9}); flat(g, x0 + 3, 0.0015, z0 + o, 6, 0.007, {m: 'concrete', c: st.colors[2], rough: 0.9}); } },
    carpet(g, x0, z0, st) { for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) flat(g, x0 + 0.25 + i * 0.5, 0, z0 + 0.25 + j * 0.5, 0.498, 0.498, {m: 'carpet', c: tone(st.colors[(i + j) % 2], 0.92 + 0.16 * rnd(i * 13 + j * 7 + x0)), grain: (i + j) % 2 ? 0 : 2}); flat(g, x0 + 3, -0.002, z0 + 3, 6, 6, {m: 'carpet', c: st.colors[2]}); },
    checker(g, x0, z0, st) { flat(g, x0 + 3, -0.001, z0 + 3, 6, 6, {m: 'concrete', c: st.colors[2], rough: 0.8}); for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) flat(g, x0 + 0.25 + i * 0.5, 0, z0 + 0.25 + j * 0.5, 0.496, 0.496, {layer: 'terrazzo', c: st.colors[(i + j) % 2], rough: 0.2}); },
    planks(g, x0, z0, st, wide = 6) { flat(g, x0 + wide / 2, 0, z0 + 3, wide, 6, {layer: 'planks', c: st.colors[0], rough: 0.4, grain: 2}); },
    terrazzo(g, x0, z0, st) { flat(g, x0 + 3, 0, z0 + 3, 6, 6, {layer: 'terrazzo', c: st.colors[0], rough: 0.22}); for (let o = 0; o < 6; o += 1.5) { flat(g, x0 + o, 0.0015, z0 + 3, 0.006, 6, {m: 'brass'}); flat(g, x0 + 3, 0.0015, z0 + o, 6, 0.006, {m: 'brass'}); } },
    rubber(g, x0, z0, st) { flat(g, x0 + 3, 0, z0 + 3, 6, 6, {m: 'rubber', c: st.colors[0], rough: 0.6}); },
    parquet(g, x0, z0, st) { for (let i = 0; i < 12; i++) for (let j = 0; j < 12; j++) { const across = (i + j) % 2; for (let k = 0; k < 4; k++) { const o = (k - 1.5) * 0.125; flat(g, x0 + 0.25 + i * 0.5 + (across ? o : 0), 0, z0 + 0.25 + j * 0.5 + (across ? 0 : o), across ? 0.1235 : 0.4985, across ? 0.4985 : 0.1235, {m: 'walnut', grain: across ? 2 : 0, c: tone(st.colors[0], 0.8 + 0.4 * rnd(i * 31 + j * 17 + k * 5)), rough: 0.34}); } } flat(g, x0 + 3, -0.001, z0 + 3, 6, 6, {m: 'walnut', c: st.colors[2]}); },
    inlay(g, x0, z0, st) { flat(g, x0 + 3, 0, z0 + 3, 6, 6, {m: 'concrete', c: st.colors[0], rough: 0.3}); for (let o = 0; o < 6; o += 1) { flat(g, x0 + o, 0.0015, z0 + 3, 0.012, 6, {m: 'brass'}); flat(g, x0 + 3, 0.0015, z0 + o, 6, 0.012, {m: 'brass'}); } },
    marble(g, x0, z0, st) { flat(g, x0 + 3, 0, z0 + 3, 6, 6, {layer: 'terrazzo', c: st.colors[0], rough: 0.13}); for (let o = 0; o < 6; o += 1) { flat(g, x0 + o, 0.001, z0 + 3, 0.003, 6, {m: 'concrete', c: st.colors[2]}); flat(g, x0 + 3, 0.001, z0 + o, 6, 0.003, {m: 'concrete', c: st.colors[2]}); } },
  };
  // One stretch of finished wall. Local space: x along it (0..w), y up from y0, surface at z = 0 facing +z.
  function finish(g, st, w, y0, y1, seed) {
    const h = y1 - y0, [a, b, c] = st.colors, sheet = (y, hh, o) => g.quad(w, hh, {x: w / 2, y: y + hh / 2, ...o}), panels = (pw, ph, o) => { const nx = Math.max(1, Math.round(w / pw)), ny = Math.max(1, Math.round(h / ph)); sheet(y0, h, {m: 'matte', c: JOINT}); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) g.box(w / nx - 0.008, h / ny - 0.008, 0.012, {x: (i + 0.5) * w / nx, y: y0 + j * h / ny + 0.004, z: 0.006, r: 0.002, skip: ['back'], grain: 1, ...o, c: tone(o.c || a, 0.9 + 0.2 * rnd(seed + i * 7 + j * 3))}); };
    ({
      paint: () => sheet(y0, h, {m: 'plaster', c: a}),
      twotone() { const cut = 1.15; if (y0 < cut && y1 > cut) { sheet(y0, cut - y0, {m: 'plaster', c: b, rough: 0.6}); sheet(cut, y1 - cut, {m: 'plaster', c: a}); g.box(w, 0.045, 0.014, {x: w / 2, y: cut - 0.02, z: 0.007, m: 'oak', c: '#6b4e33'}); } else sheet(y0, h, {m: 'plaster', c: a}); },
      concrete() { sheet(y0, h, {m: 'concrete', c: a, rough: 0.75}); const n = Math.max(1, Math.round(w / 1.5)); for (let i = 1; i < n; i++) g.quad(0.006, h, {x: i * w / n, y: y0 + h / 2, z: 0.001, m: 'concrete', c}); for (let i = 0; i < n; i++) for (const y of [0.8, 2.3]) if (y > y0 && y < y1) for (const s of [0.18, 0.82]) g.disc(0.014, 0.014, {x: (i + s) * w / n, y, z: 0.001, m: 'concrete', c, seg: 10}); },
      tile() { sheet(y0, h, {m: 'concrete', c}); const tw = 0.3, th = 0.1; for (let j = Math.ceil(y0 / th - 0.01); (j + 1) * th <= Math.min(y1, WALL_H) + 0.01; j++) { const off = j % 2 ? tw / 2 : 0; for (let x = -off; x < w - 0.02; x += tw) { const l = Math.max(0, x), r = Math.min(w, x + tw); if (r - l > 0.03) g.quad(r - l - 0.005, th - 0.005, {x: (l + r) / 2, y: (j + 0.5) * th, z: 0.002, m: 'ceramic', rough: 0.12, c: tone(rnd(seed + j * 41 + x * 13) > 0.5 ? a : b, 0.85 + 0.3 * rnd(seed + j * 17 + x * 29))}); } } },
      slat() { sheet(y0, h, {m: 'felt', c}); for (let i = 0, n = Math.round(w / 0.075); i < n; i++) g.box(0.046, h, 0.014, {x: (i + 0.5) * w / n, y: y0, z: 0.007, r: 0, skip: ['back', 'top', 'bottom'], m: 'oak', c: tone(i % 3 ? a : b, 0.85 + 0.3 * rnd(i + seed))}); },
      felt: () => panels(0.8, 0.8, {m: 'felt'}), panel: () => panels(1.0, 3.2, {m: 'walnut'}),
      inlay() { panels(1.0, 3.2, {m: 'plastic', rough: 0.4}); const n = Math.max(1, Math.round(w)); for (let i = 0; i <= n; i++) g.box(0.008, h, 0.014, {x: Math.min(w - 0.004, Math.max(0.004, i * w / n)), y: y0, z: 0.007, r: 0, m: 'brass'}); },
    }[st.pattern] || (() => sheet(y0, h, {m: 'plaster', c: a})))();
  }
  const bar = STEEL;
  function build() {
    wipe(shop); T.glows = [];
    const st = {wall: STYLE[state.style.wall] || STYLE.cream, floor: STYLE[state.style.floor] || STYLE.dockplate, trim: STYLE[state.style.trim] || STYLE.tangerine};
    const tm = {m: TRIM[st.trim.pattern] || 'steel', c: st.trim.colors[0]}, f = new Geo(), w = new Geo(), g = new Geo(), top = new Geo(), gl = new Geo(), t = WALL / 2;
    // Building B is fitted out one way whatever it is used for: slatted boards and planks.
    const look = (m) => (m?.b ? 'lot' : m?.kind), kindOf = (key) => { const [a, b] = key.split(',').map(Number); return look(L.moduleAt(state, a, b)); };
    for (const m of state.modules) {
      const {x0, x1, z0, z1} = L.room(m), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, stock = look(m) === 'storage', deck = m.b ? STYLE.planks : st.floor;
      if (stock) flat(f, cx, 0, cz, 6, 6, {m: 'concrete', c: '#6b6a67', rough: 0.55}); else (FLOORS[deck.pattern] || FLOORS.slab)(f, x0, z0, deck, x1 - x0);
      top.grid([x0, WALL_H, z0], [x1, WALL_H, z0], [x0, WALL_H, z1], [0, -1, 0], 1, 1, {m: 'plaster', c: stock ? '#7b7d7c' : '#3d3c3a'});
      if (stock) {
        for (const s of [-1, 1]) { flat(f, cx + s * 1.95, 0.002, cz, 0.06, 5.2, {m: 'rubber', c: '#8d7a3f', rough: 0.7}); top.box(0.16, 0.05, 4.6, {x: cx + s * 1.5, y: WALL_H - 0.11, z: cz, m: 'paint', c: '#b7b9b8'}); for (const q of [-0.035, 0.035]) top.cyl(0.013, 0.013, 4.4, {x: cx + s * 1.5 + q, y: WALL_H - 0.125, z: cz - 2.2, rx: H, seg: 8, r: 0, c: '#f1f7ff', glow: 2.8}); }
        top.cyl(0.05, 0.05, CELL, {x: cx + 0.3, y: WALL_H - 0.1, z: z0, rx: H, seg: 10, r: 0, open: true, m: 'iron', c: '#6b2f28', metal: 0.3});
        continue;
      }
      if (m.b) {
        // Building B: boards of mixed tones, and a light tiled ceiling with one track.
        const BW = 0.2, rows = Math.round((x1 - x0) / BW); for (let i = 0; i < rows; i++) for (let k = -1; k < 4; k++) { const off = rnd(i * 13 + 5) * 1.6, a = Math.max(z0, z0 + k * 1.6 + off), b = Math.min(z1, z0 + (k + 1) * 1.6 + off); if (b - a > 0.02) flat(f, x0 + (i + 0.5) * BW, 0.002, (a + b) / 2, BW - 0.004, b - a - 0.004, {m: 'oak', grain: 2, c: tone(['#8a6a4b', '#6f5540', '#a07f5c', '#5d4838', '#7d6046'][Math.floor(rnd(i * 31 + k * 7 + m.cz * 3) * 5)], 0.92 + 0.16 * rnd(i + k * 3)), rough: 0.42}); }
        const nx = Math.round((x1 - x0) / 0.6), nz = 10, tw = (x1 - x0) / nx, td = CELL / nz, cy = WALL_H - 0.03;
        for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) top.box(tw - 0.022, 0.014, td - 0.022, {x: x0 + (i + 0.5) * tw, y: cy, z: z0 + (k + 0.5) * td, r: 0, skip: ['top'], m: 'plaster', c: tone('#b9b5ab', 0.95 + 0.1 * rnd(i * 5 + k * 11))});
      }
      // Exposed services: spiral duct, conduit, sprinkler line. Track with two spots at every lattice point.
      // Building B is narrow: one track down the middle.
      if (!m.b) {
      const duct = cx;
      top.cyl(0.15, 0.15, CELL, {x: duct, y: WALL_H - 0.19, z: z0, rx: H, seg: 18, r: 0, open: true, m: 'chrome', c: '#6f7275', rough: 0.45}); for (let i = 0; i < 6; i++) top.cyl(0.157, 0.157, 0.02, {x: duct, y: WALL_H - 0.19, z: z0 + 0.5 + i, rx: H, m: 'chrome', c: '#7b7e81', seg: 18, r: 0, open: true});
      top.box(0.3, 0.04, 0.5, {x: duct, y: WALL_H - 0.36, z: cz, m: 'steel'}); for (let i = 0; i < 7; i++) top.box(0.26, 0.012, 0.012, {x: duct, y: WALL_H - 0.366, z: cz - 0.2 + i * 0.066, r: 0, m: 'iron', skip: ['top', 'left', 'right']});
      top.cyl(0.018, 0.018, CELL, {x: x1 - 0.45, y: WALL_H - 0.07, z: z0, rx: H, seg: 8, r: 0, open: true, m: 'iron', c: '#6b2f28', metal: 0.3}); top.cyl(0.011, 0.011, CELL, {x: x0 + 0.4, y: WALL_H - 0.05, z: z0, rx: H, seg: 6, r: 0, open: true, m: 'chrome'});
      }
      for (const s of m.b ? [-1] : [-1, 1]) {
        const x = m.b ? cx : m.cx * CELL + s * 1.5; top.box(0.034, 0.03, CELL - 0.3, {x, y: WALL_H - 0.19, z: cz, m: 'steel', c: '#141415'});
        for (const q of [-1, 1]) top.cyl(0.004, 0.004, 0.16, {x, y: WALL_H - 0.16, z: cz + q * 2.2, seg: 5, r: 0, m: 'steel'});
        for (const q of [-1, 1]) for (const e of [-1, 1]) {
          const z = cz + q * 1.5 + e * 0.32, lean = 0.42, a = (m.b ? e : s) * H + (e * 0.5);
          top.within({x, y: WALL_H - 0.215, z, ry: a}, () => { top.box(0.03, 0.05, 0.03, {y: -0.045, r: 0, m: 'steel', skip: ['top']}); top.within({y: -0.075, rx: -lean}, () => { top.cyl(0.036, 0.042, 0.13, {y: -0.11, seg: 12, r: 0, m: 'steel', c: '#161617'}); top.disc(0.033, 0.033, {y: -0.1105, rx: H, seg: 14, c: '#ffe0b4', glow: 7}); }); });
          T.glows.push([x - Math.sin(a) * -0.04, WALL_H - 0.4, z, 0.34, '#ffc98a', 0.2]);
        }
      }
      // Steel beam where two rooms meet.
      for (const [nx, nz] of [[1, 0], [0, 1]]) {
        const o = L.moduleAt(state, m.cx + nx, m.cz + nz); if (!o || look(o) !== look(m)) continue;
        top.within({x: nx ? x1 : cx, y: WALL_H - 0.2, z: nz ? z0 : cz, ry: nx ? H : 0}, () => { const long = nx ? CELL : x1 - x0; top.box(long, 0.02, 0.16, {m: 'steel', c: '#262729'}); top.box(long, 0.17, 0.02, {y: 0.02, m: 'steel', c: '#262729'}); });
      }
    }
    let seed = 1;
    // Building B shows its shut entrance from day one, with a notice that it is to let.
    const mine = L.hasLot(state), empty = !mine && !L.lotTaken(state), runs = L.walls(state);
    working[1] = working[2] = mine; hinged.count = mine ? 2 : 1; hinged.visible = mine || empty; for (const k of [0, 1, 2]) { if (!working[k]) doorT[k] = 0; placeDoors(k); }
    if (empty) runs.push({x1: LOT.x0, z1: 0, x2: LOT.x1, z2: 0, len: LOT.w, lot: true, nx: 0, nz: -1, kind: 'front', empty: true, gap: L.frontGap()});
    // Dressed stone in courses. Both building B's front and the strip beside it are made of it, so the joints line up.
    const blocks = (X, a, b, y0, y1, z) => {
      const ROW = 0.4, STEP = 1.05;
      for (let j = 0; j * ROW < WALL_H; j++) { const off = (j % 2) * 0.52; for (let i = Math.floor((X + a - LOT.x0 - off) / STEP); LOT.x0 + i * STEP + off < X + b; i++) {
        const l = Math.max(X + a, LOT.x0 + i * STEP + off), h = Math.min(X + b, LOT.x0 + (i + 1) * STEP + off), lo = Math.max(y0, j * ROW), hi = Math.min(y1, (j + 1) * ROW); if (h - l < 0.03 || hi - lo < 0.03) continue;
        g.box(h - l - 0.008, hi - lo - 0.008, 0.026, {x: (l + h) / 2, y: lo + 0.004, z: z + 0.013, r: 0.004, skip: ['back'], m: 'concrete', c: tone('#94866f', 0.86 + 0.26 * rnd(i * 5 + j * 17 + 40))});
      } }
    };
    for (const run of runs) {
      const LEN = run.len, ux = (run.x2 - run.x1) / LEN, uz = (run.z2 - run.z1) / LEN;
      // side = 1 draws the face towards module a, -1 the other one. spans = [[from, to, y0, y1], ...]
      const face = (side, kind, spans) => {
        const nx = run.nx * side, nz = run.nz * side, ry = Math.atan2(nx, nz), rx = Math.cos(ry), rz = -Math.sin(ry), fwd = rx * ux + rz * uz > 0;
        for (const [a, b, y0, y1] of spans) {
          const s = fwd ? a : b, dst = w; seed += 11;
          dst.within({x: run.x1 + ux * s + nx * t, z: run.z1 + uz * s + nz * t, ry}, () => {
            const W = b - a;
            if (kind === 'storage') { dst.quad(W, y1 - y0, {x: W / 2, y: (y0 + y1) / 2, m: 'plaster', c: '#83868a'}); if (y0 === 0) { dst.quad(W, 1.1, {x: W / 2, y: 0.55, z: 0.001, m: 'plaster', c: '#4d5257', rough: 0.55}); dst.box(W, 0.1, 0.012, {x: W / 2, z: 0.006, m: 'rubber'}); } }
            else if (kind === 'front') { const n = Math.max(1, Math.round(W / 0.4)); dst.quad(W, y1 - y0, {x: W / 2, y: (y0 + y1) / 2, m: 'matte', c: '#0f0b09'}); for (let i = 0; i < n; i++) dst.box(W / n - 0.004, y1 - y0, 0.014, {x: (i + 0.5) * W / n, y: y0, z: 0.007, r: 0, skip: ['back', 'left', 'right'], m: 'walnut', c: tone('#4f3a2d', 0.92 + 0.14 * rnd(i * 7 + seed))}); if (y0 === 0) dst.box(W, 0.1, 0.022, {x: W / 2, z: 0.011, m: 'walnut', c: '#33241b'}); }
            else if (kind === 'lot') {
              dst.quad(W, y1 - y0, {x: W / 2, y: (y0 + y1) / 2, m: 'matte', c: '#1b1511'}); const TOP = 2.48, B = 0.155;
              for (let j = 0; j * B < TOP; j++) { const lo = Math.max(y0, j * B), hi = Math.min(y1, Math.min(TOP, (j + 1) * B)) - 0.012; if (hi - lo > 0.02) dst.box(W, hi - lo, 0.014, {x: W / 2, y: lo, z: 0.007, r: 0, skip: ['back', 'left', 'right'], m: 'oak', c: tone('#a08b6c', 0.9 + 0.16 * rnd(j * 7 + 3))}); }
              if (y1 > TOP) { const lo = Math.max(y0, TOP); dst.box(W, y1 - lo, 0.02, {x: W / 2, y: lo, z: 0.01, r: 0, skip: ['back', 'left', 'right'], m: 'walnut', c: '#574234'}); }
              if (y0 === 0) dst.box(W, 0.09, 0.022, {x: W / 2, z: 0.011, m: 'walnut', c: '#4a3324'});
            }
            else { finish(dst, st.wall, W, y0, y1, seed); if (y0 === 0) dst.box(W, 0.11, 0.022, {x: W / 2, z: 0.011, ...tm}); if (y1 === WALL_H) dst.box(W, 0.03, 0.02, {x: W / 2, y: WALL_H - 0.03, z: 0.01, m: 'steel'}); }
          });
        }
      };
      // The core stops short of the finish on either side, or the two would flicker through each other.
      const cap = (a, b, y0, y1) => { const mid = (a + b) / 2; w.box(ux ? b - a : CORE, y1 - y0, uz ? b - a : CORE, {x: run.x1 + ux * mid, y: y0, z: run.z1 + uz * mid, r: 0, m: 'plaster', c: '#1c1c1d'}); };
      if (run.kind === 'outer') { cap(0, LEN, 0, WALL_H); face(1, kindOf(run.a), [[0, LEN, 0, WALL_H]]); }
      else if (run.kind === 'divider') {
        const {from, to} = run.gap || {from: 0, to: 0}, GH = run.party ? LINTEL : GATE_H, spans = run.gap ? [[0, from, 0, WALL_H], [to, LEN, 0, WALL_H], [from, to, GH, WALL_H]] : [[0, LEN, 0, WALL_H]], mid = (from + to) / 2, wide = to - from;
        for (const q of spans) cap(...q); face(1, kindOf(run.a), spans); face(-1, kindOf(run.b), spans);
        if (!run.gap) continue;
        const shopSide = !run.party && kindOf(run.a) === 'shop' ? 1 : -1, spot = {x: run.x1 + ux * mid, z: run.z1 + uz * mid};
        g.within({...spot, ry: Math.atan2(run.nx * shopSide, run.nz * shopSide)}, () => {
          for (const s of [-1, 1]) g.box(0.07, GH, WALL + 0.06, {x: s * (wide / 2 - 0.02), ...tm}); g.box(wide + 0.03, 0.07, WALL + 0.06, {y: GH - 0.05, ...tm}); g.box(wide - 0.1, 0.006, WALL + 0.1, {m: 'chrome', rough: 0.5});
          if (run.party) for (const s of [-1, 1]) g.within({ry: s < 0 ? PI : 0}, () => { g.box(0.32, 0.32, 0.02, {y: GH + 0.1, z: t + 0.022, m: 'steel'}); g.quad(0.3, 0.3, {y: GH + 0.26, z: t + 0.033, uv: s > 0 ? SIGN.b : SIGN.bay2, glow: 0.9}); });
          else { g.box(0.72, 0.18, 0.02, {y: GH + 0.16, z: t + 0.022, m: 'steel'}); g.quad(0.7, 0.166, {y: GH + 0.25, z: t + 0.033, uv: SIGN.crew, c: '#dddddd', rough: 0.5}); }
          // Clear strip curtain, tied half open. Building B has a proper door instead.
          if (!run.party) for (let i = 0; i < 7; i++) { const x = (i < 4 ? -0.8 + i * 0.1 : 0.4 + (i - 3) * 0.1); gl.push({...spot, ry: Math.atan2(run.nx, run.nz)}); gl.quad(0.13, GATE_H - 0.12, {x, y: GATE_H / 2, z: (i % 2) * 0.012, ry: 0.12, c: '#cfd8d6'}); gl.pop(); }
        });
      } else if (run.gap && run.x1 === LOT.x0) {
        // Building B: block front with a door in the middle and a light on either side of it.
        const X = run.x1, {from, to} = run.gap, L0 = from - 0.62, R0 = to + 0.62, mid = X + (from + to) / 2, walled = [[0, L0, 0, WALL_H], [L0, from, 0, 0.3], [to, R0, 0, 0.3], [L0, R0, LINTEL, WALL_H], [R0, LEN, 0, WALL_H]];
        for (const q of walled) cap(...q); if (!run.empty) face(1, 'front', walled);
        for (const [a, b, y0, y1] of walled) if (y0 || y1 > 1) blocks(X, a, b, y0, y1, t);
        g.box(LEN, 0.1, 0.05, {x: X + LEN / 2, z: t + 0.02, m: 'steel'});
        const post = (x, w, y0, y1, d = 0.13) => g.box(w, y1 - y0, WALL + d, {x: X + x, y: y0, m: 'steel', c: '#202225'}), rail = (a, b, y, h, d = 0.13) => g.box(b - a, h, WALL + d, {x: X + (a + b) / 2, y, m: 'steel', c: '#202225'});
        for (const [x, w] of [[L0, 0.08], [from, 0.08], [to, 0.08], [R0, 0.08]]) post(x, w, 0, LINTEL); rail(L0 - 0.04, R0 + 0.04, LINTEL - 0.05, 0.13);
        for (const a of [L0, to]) { rail(a, a + 0.62, 0.0, 0.34, 0.02); rail(a, a + 0.62, 0.3, 0.06, 0.05); gl.quad(0.55, LINTEL - 0.36, {x: X + a + 0.31, y: (LINTEL + 0.31) / 2, c: '#dfe9ee'}); }
        g.box(to - from - 0.06, 0.008, WALL + 0.12, {x: mid, m: 'chrome', rough: 0.5});
        for (const z of [0.72, ...(run.empty ? [] : [-0.62])]) { g.box(1.1, 0.012, 0.8, {x: mid, z, r: 0.004, m: 'carpet', c: '#1f2022'}); for (const s of [-1, 1]) g.box(1.14, 0.013, 0.02, {x: mid, z: z + s * 0.405, r: 0.003, m: 'rubber'}); }
        // A board on a cord in the right-hand light: red to the street, green to the room. While B is to let, a notice instead.
        const sx = X + to + 0.31, notice = run.empty;
        if (notice) g.box(LEN - 0.2, WALL_H - 0.1, 0.02, {x: X + LEN / 2, z: -0.13, r: 0, m: 'matte', c: '#0b0c0d'});
        for (const s of [-1, 1]) g.tube([[sx + s * 0.16, 1.5, 0.03], [sx, 1.7, 0.03]], 0.002, {seg: 1, tubeSeg: 4, m: 'rubber'}); g.cyl(0.007, 0.007, 0.012, {x: sx, y: 1.7, z: 0.018, rx: H, seg: 10, r: 0, m: 'chrome'});
        const bw = notice ? 0.48 : 0.4, bh = notice ? 0.4 : 0.38, by = 1.5 - bh / 2; g.box(bw + 0.02, bh + 0.02, 0.01, {x: sx, y: by - bh / 2 - 0.01, z: 0.03, r: 0.003, m: 'plastic', c: '#d9d6cd'}); g.quad(bw, bh, {x: sx, y: by, z: 0.0355, uv: notice ? SIGN.letB : SIGN.entry, rough: 0.5}); if (!notice) g.quad(bw, bh, {x: sx, y: by, z: 0.0245, ry: PI, uv: SIGN.enter, rough: 0.5});
        // Lit letter and a lamp over the door.
        g.box(0.44, 0.44, 0.07, {x: mid, y: 2.52, z: t + 0.06, m: 'steel'}); g.quad(0.4, 0.4, {x: mid, y: 2.74, z: t + 0.0965, uv: SIGN.b, glow: run.empty ? 0.35 : 1.9});
        g.box(1.5, 0.05, 0.42, {x: mid, y: 2.36, z: t + 0.2, m: 'steel'}); for (const q of [-0.4, 0.4]) { g.disc(0.04, 0.04, {x: mid + q, y: 2.359, z: t + 0.24, rx: H, c: '#ffe0b4', glow: run.empty ? 0.2 : 6, seg: 14}); if (!run.empty) T.glows.push([mid + q, 2.32, t + 0.24, 0.26, '#ffc98a', 0.2]); }
        g.box(0.16, WALL_H, WALL + 0.08, {x: X + 0.06, z: 0.03, m: 'steel', c: '#232427'});
      } else {
        // Shop front. The entrance unit keeps solid walls beside the doors for the stations; the others are glass from the kerb up.
        const x = run.x1 + 3, HEAD = 2.86, SILL = run.gap ? 2.1 : 0.32, spans = run.gap ? [[0, run.gap.from], [run.gap.to, CELL]] : [[0, CELL]];
        for (const [a, b] of spans) {
          const wd = b - a, mid = run.x1 + (a + b) / 2, n = run.gap ? 1 : 4;
          if (run.gap) { cap(a, b, 0, SILL); face(1, kindOf(run.a), [[a, b, 0, SILL]]); for (let i = 0, k = Math.round(wd / 0.07); i < k; i++) g.box(0.044, SILL - 0.16, 0.024, {x: mid - wd / 2 + (i + 0.5) * wd / k, y: 0.13, z: t + 0.012, r: 0.002, skip: ['back'], m: 'oak', c: tone('#7d5c3c', 0.8 + 0.4 * rnd(i * 3 + a * 9))}); g.quad(wd, SILL, {x: mid, y: SILL / 2, z: t + 0.001, m: 'felt', c: '#111112'}); g.box(wd, 0.13, 0.05, {x: mid, z: t + 0.015, m: 'steel'}); }
          else { g.box(wd, SILL, WALL, {x: mid, m: 'steel'}); g.box(wd, 0.03, 0.34, {x: mid, y: SILL, z: -0.06, m: 'oak'}); }
          g.box(wd, 0.05, WALL + 0.02, {x: mid, y: SILL - 0.02, m: 'steel'}); g.box(wd, WALL_H - HEAD, WALL, {x: mid, y: HEAD, m: 'steel'});
          for (let i = 0; i <= n; i++) g.box(0.06, HEAD - SILL, 0.1, {x: mid - wd / 2 + 0.03 + i * (wd - 0.06) / n, y: SILL, m: 'steel', c: bar});
          gl.quad(wd - 0.06, HEAD - SILL, {x: mid, y: (HEAD + SILL) / 2, c: '#dfe9ee'});
        }
        for (const s of [-1, 1]) g.box(0.16, WALL_H, WALL + 0.08, {x: x + s * 2.94, z: 0.03, m: 'steel', c: '#232427'});
        if (run.gap) {
          g.push({x}); for (const s of [-1, 1]) g.box(0.07, HEAD, WALL + 0.05, {x: s * (DOOR_W / 2 + 0.03), z: 0.0, ...tm}); g.box(DOOR_W + 0.13, 0.08, WALL + 0.05, {y: DOOR_H, ...tm}); g.box(DOOR_W, WALL_H - HEAD, WALL, {y: HEAD, m: 'steel'});
          gl.quad(DOOR_W, HEAD - DOOR_H - 0.08, {x, y: (HEAD + DOOR_H + 0.08) / 2, c: '#dfe9ee'}); g.box(DOOR_W - 0.02, 0.006, WALL, {m: 'chrome', rough: 0.5});
          for (const z of [0.72, -0.62]) { g.box(1.9, 0.012, 0.95, {z, r: 0.004, m: 'carpet', c: '#1f2022'}); for (const s of [-1, 1]) g.box(1.94, 0.013, 0.02, {z: z + s * 0.48, r: 0.003, m: 'rubber'}); }
          g.box(0.21, 0.29, 0.008, {x: 1.24, y: 1.42, z: t + 0.03, m: 'steel'}); g.quad(0.2, 0.28, {x: 1.24, y: 1.565, z: t + 0.0345, uv: SIGN.hours, rough: 0.4});
          // Down-lights in the soffit over the entrance.
          g.box(3.4, 0.06, 0.62, {y: 2.91, z: 0.36, m: 'steel'}); for (const q of [-1.2, -0.4, 0.4, 1.2]) { g.disc(0.045, 0.045, {x: q, y: 2.909, z: 0.34, rx: H, c: '#ffe0b4', glow: 6, seg: 14}); T.glows.push([x + q, 2.87, 0.34, 0.3, '#ffc98a', 0.22]); } g.pop();
        }
      }
    }
    // Units nobody rents yet: rolled-down shutters.
    for (let cx = L.GRID.minX; cx <= L.GRID.maxX; cx++) {
      if (L.moduleAt(state, cx, 0) || (empty && cx === LOT.cx)) continue;
      const x = cx * CELL;
      for (let i = 0; i < 29; i++) g.box(5.62, 0.098, 0.03, {x, y: 0.09 + i * 0.1, z: 0.0, r: 0.012, skip: ['back', 'left', 'right'], m: 'chrome', c: '#6c6f72', rough: 0.52, metal: 0.75}); g.box(5.62, 0.09, 0.05, {x, z: 0.005, m: 'steel'}); g.box(6, 0.24, 0.24, {x, y: 2.96, z: 0.03, m: 'steel'});
      for (const s of [-1, 1]) g.box(0.2, WALL_H, 0.2, {x: x + s * 2.9, z: 0.02, m: 'steel', c: '#232427'}); g.box(0.14, 0.05, 0.05, {x, y: 0.1, z: 0.035, m: 'chrome'});
      g.box(1.0, 0.72, 0.012, {x: x - 0.6, y: 1.22, z: 0.026, r: 0.002, m: 'paper'}); g.quad(0.98, 0.7, {x: x - 0.6, y: 1.58, z: 0.0325, uv: SIGN.let, rough: 0.7});
      g.box(0.34, 0.34, 0.02, {x: x + 2.9, y: 2.0, z: 0.125, m: 'steel'}); g.quad(0.32, 0.32, {x: x + 2.9, y: 2.17, z: 0.1355, uv: SIGN[`bay${cx + 2}`], c: '#cccccc'});
    }
    // The strip between building B and the next unit.
    if (mine || empty) {
      // Same stone, with two round-headed windows. What stands behind them belongs to the neighbours, so the blinds are down.
      const x = (LOT.x1 + 9) / 2, wide = 9 - LOT.x1, R = 0.33, lo = 1.0, hi = 1.95; g.box(wide, WALL_H, 0.12, {x, z: -0.02, r: 0, m: 'plaster', c: '#5f605f'}); blocks(LOT.x1, 0, wide, 0, WALL_H, 0.04); g.box(wide, 0.1, 0.05, {x, z: t + 0.02, m: 'steel'});
      for (const s of [-1, 1]) g.within({x: x + s * 0.47, z: 0.07}, () => {
        const frame = {m: 'walnut', c: '#5a3d2a'}; g.quad(R * 2, hi - lo, {y: (lo + hi) / 2, m: 'gloss', c: '#1a1613'}); g.disc(R, R, {y: hi, m: 'gloss', c: '#1a1613', seg: 28});
        for (let i = 0; i < 9; i++) g.box(R * 2 - 0.06, 0.05, 0.004, {y: lo + 0.03 + i * 0.056, z: 0.004, r: 0.001, m: 'plastic', c: '#8d8370', skip: ['back']});
        for (const q of [-1, 1]) g.box(0.06, hi - lo, 0.07, {x: q * (R + 0.01), y: lo, z: 0.01, ...frame}); g.torus(R + 0.01, 0.034, {y: hi, z: 0.01, arc: PI, seg: 22, tubeSeg: 8, ...frame});
        g.box(0.035, hi - lo + R, 0.04, {y: lo, z: 0.012, ...frame}); g.box(R * 2, 0.035, 0.04, {y: hi - 0.02, z: 0.012, ...frame}); g.box(R * 2 + 0.22, 0.06, 0.18, {y: lo - 0.06, z: 0.05, m: 'concrete', c: '#a39a88'});
      });
      g.box(0.16, WALL_H, WALL + 0.08, {x: 8.94, z: 0.03, m: 'steel', c: '#232427'});
    }
    for (const s of [-1, 1]) { const x = s * 16.5; g.box(3, WALL_H, 0.12, {x, z: -0.02, r: 0, m: 'plaster', c: '#5f605f'}); g.box(3, 0.14, 0.03, {x, z: 0.05, m: 'steel'}); g.box(1.24, 1.84, 0.09, {x, y: 0.78, z: 0.07, m: 'steel'}); g.quad(1.16, 1.76, {x, y: 1.7, z: 0.1155, uv: SIGN[s < 0 ? 'ad0' : 'ad1'], glow: 1.5}); }
    add(shop, f.build(), 'floor'); add(shop, w.build(), 'walls', {wall: true}); add(shop, g.build(), 'trim', {wall: true}); add(shop, top.build(), 'ceiling'); if (gl.count) add(shop, gl.build(), 'windows', {mat: glassMat, order: 3});
    T.trim = tm;
  }
  build();
  const box = new THREE.Box3(), sphere = new THREE.Sphere();
  return {
    relevel() { for (const g of [conc, shop]) for (const m of g.children) fine(m); }, build, conc, shop, paint, signAt: SIGN_AT, trim: () => T.trim, glows: () => T.glows,
    sphere() { box.makeEmpty(); for (const m of state.modules) { box.expandByPoint(new THREE.Vector3(m.cx * CELL - 3, 0, -m.cz * CELL)); box.expandByPoint(new THREE.Vector3(m.cx * CELL + 3, WALL_H, -(m.cz + 1) * CELL)); } return box.getBoundingSphere(sphere).clone(); },
    repaintSigns() { paintSigns(signCv, state, cards); signTex.needsUpdate = true; },
    update(dt, nearDoor) {
      for (let k = 0; k < 3; k++) {
        const gap = (nearDoor[k] && working[k] ? 1 : 0) - doorT[k];
        if (Math.abs(gap) > 0.001) { doorT[k] += Math.sign(gap) * Math.min(Math.abs(gap), dt * 2.2); placeDoors(k); }
      }
      signs[0].visible = !!state.open; signs[1].visible = !state.open;
    },
  };
}
