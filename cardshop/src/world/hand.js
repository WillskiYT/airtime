// What the player is carrying or reading, drawn in front of the camera and over the shop so it never pokes into a shelf.
import * as THREE from 'three';
import {CARTON} from '../data/furniture.js';
import {PRODUCT} from '../data/products.js';
import {slotGrid} from '../core/layout.js';
import {Geo, compose, rgb} from './build.js';
import {surface} from './material.js';
import {Pool} from './pool.js';
import {cellOf, KIT, productCell} from './art.js';
import {cartonGeometry, TINT} from './products.js';

const PI = Math.PI, H = PI / 2, ORDER = 1000;
const INSIDE = {w: CARTON[0] - 0.05, h: 1, d: CARTON[2] - 0.05};
// Things you read: size of the page area, share of the view height it fills, and how far right of centre it sits.
export const PAGE = {binder: {w: 0.62, h: 0.36, fill: 0.8, wide: 0.92, x: 0}, phone: {w: 0.0715, h: 0.1475, fill: 0.86, wide: 0.86, x: 0}, receipt: {w: 0.22, h: 0.26, fill: 0.68, wide: 0.5, x: 0}};

// What lies in an open carton: the pile sinks as it empties, and only what shows above the flaps is drawn.
const at_ = new THREE.Matrix4(), size_ = new THREE.Matrix4();
export function cartonPile(c, each) {
  const p = PRODUCT[c.product], g = slotGrid(INSIDE, {...p, stack: false}), n = Math.max(1, Math.min(g.cap || 1, 40)), layers = Math.max(1, Math.ceil(p.carton / n)), show = Math.min(n, Math.ceil(c.qty / layers));
  const y = Math.max(0.014, Math.min(CARTON[1] - p.size[1] * 0.72, 0.03 + (CARTON[1] - p.size[1] * 0.75) * (c.qty / p.carton))), color = p.cat === 'plush' ? rgb(TINT[p.id]) : [1, 1, 1];
  for (let i = 0; i < show; i++) { const u = g.cap ? g.pos(i) : {x: 0, z: 0}; each(compose({x: u.x, y: y + ((i * 37) % 5) * 0.002, z: u.z, ry: ((i * 53) % 7 - 3) * 0.006}, at_).multiply(size_.makeScale(...p.size)), {cell: productCell(p.id), color}, p); }
}

const mk = (fn) => { const g = new Geo(); fn(g); return g.build(); };
const vacGeometry = () => mk((g) => {
  // Cordless hand vacuum: motor body, clear bin, wand and floor head.
  g.within({y: 0.03, z: 0.1, rx: -H + 0.18}, () => { g.cyl(0.056, 0.062, 0.2, {seg: 26, m: 'plastic', c: '#3a3d42'}); g.cyl(0.063, 0.063, 0.05, {y: -0.05, seg: 26, m: 'matte'}); g.cyl(0.05, 0.05, 0.12, {y: 0.2, seg: 26, m: 'gloss', c: '#5b5f63'}); g.cyl(0.054, 0.054, 0.012, {y: 0.315, seg: 26, m: 'chrome'}); });
  g.tube([[0, 0.085, -0.2], [0, 0.08, -0.36], [0, 0.02, -0.56], [0, -0.06, -0.7]], 0.019, {seg: 20, tubeSeg: 14, m: 'chrome'}); g.box(0.26, 0.05, 0.09, {y: -0.115, z: -0.72, rx: 0.5, r: 0.008, m: 'plastic', c: '#2b2d31'}); g.box(0.25, 0.012, 0.02, {y: -0.12, z: -0.768, r: 0.002, m: 'rubber'});
  g.tube([[0, -0.02, 0.17], [0, -0.09, 0.19], [0, -0.115, 0.09], [0, -0.045, 0.0]], 0.017, {seg: 18, tubeSeg: 10, m: 'rubber'}); g.box(0.02, 0.03, 0.012, {y: -0.075, z: 0.05, r: 0.003, m: 'plastic', c: '#8f231a'});
});
// Page origin = centre of the readable area, +z towards the reader.
const PROPS = {
  binder: () => mk((g) => {
    const {w, h} = PAGE.binder; g.box(w + 0.036, h + 0.034, 0.01, {mid: true, z: -0.022, r: 0.004, m: 'hide', c: '#2a211c'}); g.box(0.03, h + 0.036, 0.016, {mid: true, z: -0.024, r: 0.004, m: 'hide', c: '#221a16'});
    for (const s of [-1, 1]) { for (let i = 0; i < 4; i++) g.box(w / 2 - 0.006, h - i * 0.002, 0.003, {mid: true, x: s * (w / 4 + 0.002 + i * 0.0015), z: -0.015 + i * 0.0032, r: 0, m: 'plastic', c: i === 3 ? '#1b1d20' : '#33363b', rough: 0.3}); g.quad(w / 2 - 0.006, h - 0.006, {x: s * (w / 4 + 0.004), z: -0.0002, m: 'gloss', c: '#17191c'}); }
    for (const y of [-0.12, 0, 0.12]) { g.torus(0.013, 0.0022, {y, z: 0.0, rx: H, rz: 0, m: 'chrome', seg: 22, tubeSeg: 8, arc: PI, from: -PI}); g.box(0.012, 0.03, 0.004, {mid: true, y, z: -0.006, m: 'chrome'}); }
  }),
  phone: () => mk((g) => {
    // Glass front and back in a brushed frame, keys on the sides, and a camera bump that shows while it is raised.
    const {w, h} = PAGE.phone, b = 0.0022, W = w + b * 2, T = h + b * 2, D = 0.0084;
    g.slab(W, T, 0.0012, {mid: true, z: -0.0008, rad: 0.0112, seg: 10, r: 0.0005, m: 'gloss', c: '#050607'});
    g.slab(W + 0.0034, T + 0.0034, D, {mid: true, z: -0.0011 - D / 2, rad: 0.0132, seg: 10, r: 0.0012, m: 'plastic', c: '#4a4f57', rough: 0.4});
    g.slab(w, h, 0.0004, {mid: true, z: -0.0004, rad: 0.0085, seg: 10, r: 0, m: 'gloss', c: '#0b0d12'});
    for (const [s, y, l] of [[1, 0.028, 0.0125], [-1, 0.032, 0.0095], [-1, 0.0195, 0.0095], [-1, 0.0455, 0.005]]) g.box(0.0012, l, 0.0026, {mid: true, x: s * (W / 2 + 0.0021), y, z: -0.0014 - D / 2, r: 0.0005, m: 'plastic', c: '#3c4148', rough: 0.4});
    g.slab(0.03, 0.03, 0.0022, {mid: true, x: 0.017, y: h / 2 - 0.018, z: -0.0014 - D - 0.0011, rad: 0.007, seg: 8, r: 0.0005, m: 'gloss', c: '#1c1f24'});
  }),
  receipt: () => mk((g) => {
    const {w, h} = PAGE.receipt, n = 14; g._begin({m: 'paper', c: '#efece3', rough: 0.75}); let prev = null; for (let i = 0; i <= n; i++) { const v = i / n, y = h / 2 + 0.012 - v * (h + 0.1), z = -0.0012 - Math.max(0, v - 0.76) ** 2 * 0.9, row = [g._vert(-w / 2 - 0.008, y, z, 0, 0, 1), g._vert(w / 2 + 0.008, y, z, 0, 0, 1)]; if (prev) g._quad(prev[0], prev[1], row[1], row[0]); prev = row; }
    for (let i = 0; i < 32; i++) g.prism([[0, 0], [w / 32, 0], [w / 64, 0.006]], 0.0004, {x: -w / 2 + i * w / 32, y: h / 2 + 0.0118, z: -0.0014, r: 0, m: 'paper', c: '#efece3'});
  }),
};

export function createHand({camera, state, contents, productTex, labelTex, decalTex}) {
  const root = new THREE.Group(), desk = new THREE.Group(); root.name = 'hand'; root.visible = desk.visible = false; desk.name = 'prop'; camera.add(root, desk);
  const top = {transparent: true, depthWrite: true}, goods = surface({map: productTex, cell: true, inShelf: true, ...top}), label = surface({map: labelTex, cell: true, inShelf: true, ...top}), plain = surface({map: decalTex, inShelf: true, ...top});
  let cleared = false, held = null, key = '', sway = 0, rise = 1, lastYaw = 0, lastPitch = 0, vac = null, want = null, shown = null, up = 0;
  const wipe = (renderer) => { if (!cleared) { cleared = true; renderer.clearDepth(); } };
  const pools = {}, props = {}, matrix = new THREE.Matrix4(), size = new THREE.Matrix4();
  const pool = (name, geo, mat) => { const p = (pools[name] ||= new Pool(root, typeof geo === 'function' ? geo() : geo, mat, {cap: 32, order: ORDER, name: `hand:${name}`})); p.mesh.onBeforeRender = wipe; return p; };
  const clear = () => { for (const k in pools) { const p = pools[k]; while (p.n) p.free(p.items[p.n - 1]); } if (vac) vac.visible = false; };
  const carton = () => (held?.type === 'carton' ? state.cartons.find((c) => c.uid === held.uid) : null);

  function build() {
    clear();
    const c = carton();
    if (c?.loose) {                                                      // a fan of packs, the nearest one square to the eye
      const p = PRODUCT[c.product], units = pool(`goods:${p.cat}`, contents.stockGeo[p.cat], goods);
      for (let i = c.qty - 1; i >= 0; i--) { const a = i - (c.qty - 1) / 2; units.add(compose({x: a * 0.022, y: -Math.abs(a) * 0.004, z: -i * (p.size[2] + 0.002), rz: -a * 0.075}, matrix).multiply(size.makeScale(...p.size)), {cell: productCell(p.id)}); }
    } else if (c) {
      const p = c.kind === 'stock' ? PRODUCT[c.product] : null;
      pool(c.open ? 'open' : 'shut', () => cartonGeometry(CARTON, !!c.open), label).add(matrix.identity(), {cell: p ? productCell(p.id) : cellOf(KIT)});
      if (p && c.open && c.qty > 0) cartonPile(c, (m, o) => pool(`goods:${p.cat}`, contents.stockGeo[p.cat], goods).add(m, o));
    } else if (held?.type === 'pack' && PRODUCT[held.product]) {
      const p = PRODUCT[held.product];
      pool(`goods:${p.cat}`, contents.stockGeo[p.cat], goods).add(compose({}, matrix).multiply(size.makeScale(...p.size)), {cell: productCell(p.id)});
    } else if (held?.type === 'vac') {
      if (!vac) { vac = new THREE.Mesh(vacGeometry(), plain); vac.renderOrder = ORDER; vac.name = 'hand:vac'; vac.frustumCulled = false; vac.onBeforeRender = wipe; root.add(vac); }
      vac.visible = true;
    }
    for (const k in pools) { pools[k].flush(); pools[k].mesh.onBeforeRender = wipe; }
  }
  const POSE = {carton: [0, -0.68, -0.8, 0.26, 0, 0], vac: [0.25, -0.25, -0.4, 0.06, 0.14, 0], pack: [0.19, -0.27, -0.46, -0.16, -0.32, 0.06], fan: [0.13, -0.235, -0.44, -0.2, -0.16, 0.03]};
  function reading(dt) {
    up += Math.sign((want === shown && want ? 1 : 0) - up) * Math.min(Math.abs((want === shown && want ? 1 : 0) - up), dt * 5);
    if (up <= 0 && shown !== want) { if (shown) props[shown].visible = false; shown = want; if (shown) { const m = (props[shown] ||= Object.assign(new THREE.Mesh(PROPS[shown](), plain), {name: `prop:${shown}`, renderOrder: ORDER, frustumCulled: false})); m.onBeforeRender = wipe; m.visible = true; desk.add(m); } }
    desk.visible = !!shown && (up > 0 || want === shown); if (!desk.visible) return;
    const p = PAGE[shown], k = Math.tan(camera.fov * PI / 360) * 2, z = 0.42, e = 1 - (1 - up) ** 3, s = Math.min(p.fill * k * z / p.h, p.wide * k * z * camera.aspect / p.w);
    desk.position.set(p.x * k * z, (1 - e) * -0.42, -z); desk.rotation.set(-(1 - e) * 0.7, 0, 0); desk.scale.setScalar(s); desk.updateMatrixWorld();
  }
  return {
    root, wind: 0, get held() { return held; }, carton,
    set(h) { held = h || null; key = ''; rise = 0; },
    refresh() { key = ''; },
    prop(name) { want = PAGE[name] ? name : null; },
    corners(name) { if (shown !== name || want !== name || up < 0.999) return null; const p = PAGE[name]; desk.updateWorldMatrix(true, false); return [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, y]) => new THREE.Vector3(x * p.w / 2, y * p.h / 2, 0).applyMatrix4(desk.matrixWorld)); },
    update(dt, t, moving) {
      cleared = false; reading(dt);
      const c = carton(), k = !held ? '' : `${held.type}|${held.uid ?? held.product ?? ''}|${c ? `${c.product}|${c.qty}|${!!c.open}` : ''}`;
      if (!held || held.type === 'carton' && !c) { root.visible = false; if (key) { clear(); key = ''; } return; }
      if (k !== key) { key = k; build(); }
      root.visible = !shown;
      // Lags behind the camera a little and bobs with each step.
      const yaw = camera.rotation.y, pitch = camera.rotation.x, dy = Math.atan2(Math.sin(yaw - lastYaw), Math.cos(yaw - lastYaw)), dp = pitch - lastPitch;
      lastYaw = yaw; lastPitch = pitch; rise = Math.min(1, rise + dt * 5);
      sway += (Math.max(-0.14, Math.min(0.14, dy * 1.6)) - sway) * (1 - Math.exp(-9 * dt));
      const box = !!c && !c.loose, [x, y, z, rx, ry, rz] = POSE[c?.loose ? 'fan' : held.type], e = 1 - (1 - rise) ** 3, b = moving ? Math.sin(t * 9) : 0;
      root.position.set(x + sway * 0.35 + b * 0.006, y - (1 - e) * 0.4 + Math.abs(b) * 0.009 - Math.max(-0.05, Math.min(0.05, dp)) * 0.4 + this.wind * 0.1, z + this.wind * 0.17);
      root.scale.setScalar(box ? 0.82 : 1);
      root.rotation.set(rx + Math.sin(t * 1.4) * 0.004 + this.wind * 0.2, ry + sway * 0.5, rz);
    },
  };
}
