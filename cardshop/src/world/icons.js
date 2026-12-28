// Pictures for the interface, drawn once with the same models and materials as the shop.
import * as THREE from 'three';
import {FURN} from '../data/furniture.js';
import {PRODUCT} from '../data/products.js';
import {shared} from './material.js';
import {Pool} from './pool.js';
import {canvas, productCell} from './art.js';

export function createIcons({renderer, contents, scene: shop, crowd: makeCrowd}) {
  const cache = new Map(), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 0.05, 40), box = new THREE.Box3(), mid = new THREE.Vector3(), v = new THREE.Vector3();
  const stage = new THREE.Group(); scene.add(stage);

  let faces = null, folk = null;
  function shoot(size, turn, lift, frameUp = null) {
    const px = Math.max(16, Math.round(size)), rt = new THREE.WebGLRenderTarget(px, px, {samples: 4}), data = new Uint8Array(px * px * 4);
    box.setFromObject(stage).getCenter(mid);
    // Fit all eight corners into the frame from the chosen angle.
    const dir = new THREE.Vector3(Math.sin(turn) * Math.cos(lift), Math.sin(lift), Math.cos(turn) * Math.cos(lift)), right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), dir).normalize(), up = new THREE.Vector3().crossVectors(dir, right), k = Math.tan(cam.fov * Math.PI / 360);
    let need = 0, x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    for (let i = 0; i < 8; i++) { v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(mid); x0 = Math.min(x0, v.dot(right)); x1 = Math.max(x1, v.dot(right)); y0 = Math.min(y0, v.dot(up)); y1 = Math.max(y1, v.dot(up)); }
    mid.addScaledVector(right, (x0 + x1) / 2).addScaledVector(up, (y0 + y1) / 2);
    for (let i = 0; i < 8; i++) { v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).sub(mid); need = Math.max(need, Math.max(Math.abs(v.dot(right)), Math.abs(v.dot(up))) / k * 1.12 + v.dot(dir)); }
    cam.position.copy(mid).addScaledVector(dir, need); if (frameUp) { mid.copy(frameUp); cam.position.copy(mid).addScaledVector(dir, 0.98); } cam.lookAt(mid); cam.updateMatrixWorld(); scene.environment = shop.environment; scene.environmentIntensity = 0.9;
    const old = {rt: renderer.getRenderTarget(), alpha: renderer.getClearAlpha(), colour: renderer.getClearColor(new THREE.Color()), auto: renderer.autoClear};
    shared.uEncode.value = 1;
    try {
      renderer.setRenderTarget(rt); renderer.setClearColor(0x000000, 0); renderer.autoClear = true; renderer.render(scene, cam);
      renderer.readRenderTargetPixels(rt, 0, 0, px, px, data);
    } finally { shared.uEncode.value = 0; renderer.setRenderTarget(old.rt); renderer.setClearColor(old.colour, old.alpha); renderer.autoClear = old.auto; rt.dispose(); }
    const cv = canvas(px, px), g = cv.getContext('2d'), img = g.createImageData(px, px);
    for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) {
      const a = ((px - 1 - y) * px + x) * 4, b = (y * px + x) * 4, al = data[a + 3];
      if (!al) continue;
      for (let c = 0; c < 3; c++) img.data[b + c] = Math.min(255, data[a + c] * 255 / al);   // targets hold premultiplied edges
      img.data[b + 3] = al;
    }
    g.putImageData(img, 0, 0);
    return cv;
  }
  const clean = () => { for (const c of [...stage.children]) stage.remove(c); };
  const cached = (key, fn) => { let c = cache.get(key); if (!c) cache.set(key, c = fn()); return c; };
  return {
    clear() { cache.clear(); },
    // Head and shoulders of a crew member, for name cards.
    portrait: (id, size = 128) => cached(`c|${id}|${size}`, () => {
      clean(); if (!makeCrowd.people) return null;
      if (!folk) { folk = new THREE.Group(); faces = makeCrowd(folk); } stage.add(folk); faces.begin(null);
      const v = faces.draw({id, kind: 'crew', look: {seed: 1}, x: 0, z: 0, heading: 0, anim: 'idle', bag: [], dusty: 0, patience: 1}, 0, 0, null); faces.end(); stage.updateMatrixWorld(true);
      const out = shoot(size, 0.28, 0.03, new THREE.Vector3(0, faces.height(v) - 0.2, 0)); clean(); return out;
    }),
    product: (id, size = 96) => cached(`p|${id}|${size}`, () => {
      const p = PRODUCT[id];
      clean();
      if (!p) return canvas(size, size);
      const pool = new Pool(stage, contents.stockGeo[p.cat], contents.mats.goods, {cap: 1});
      pool.add(new THREE.Matrix4().makeScale(...p.size), {cell: productCell(id), color: contents.colourOf(p)});
      pool.flush(); stage.updateMatrixWorld(true);
      const flat = p.size[2] / p.size[0] < 0.4;
      const out = shoot(size, flat ? 0.38 : 0.55, 0.26);
      pool.mesh.geometry.dispose(); pool.mesh.dispose(); clean();
      return out;
    }),
    furniture: (type, size = 96) => cached(`f|${type}|${size}`, () => {
      const t = FURN[type];
      clean();
      if (!t) return canvas(size, size);
      const md = contents.model(type), body = new THREE.Mesh(md.body, contents.mats.body); stage.add(body);
      if (md.glass) { const g = new THREE.Mesh(md.glass, contents.mats.glass); g.renderOrder = 3; stage.add(g); }
      stage.updateMatrixWorld(true);
      const out = shoot(size, t.mount === 'wall' ? 0.3 : 0.6, t.flat ? 0.8 : 0.32);
      clean();
      return out;
    }),
  };
}
