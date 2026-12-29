// The two pictures the surface shader reads its shadows from, plus the reflections:
//   height   the shop from straight above, storing how high each spot reaches; blurred copies give ambient occlusion
//   shadow   depth from the key light, for everything that stands still; people get a small one of their own
// Both are redrawn only after something moved, so a quiet shop pays for them once.
import * as THREE from 'three';
import * as L from '../core/layout.js';
import {shared, setRooms} from './material.js';

export const CASTS = 1, CROWD = 2;                                          // layers the light cameras look at
export const casts = (o) => { o.traverse((m) => m.layers.enable(CASTS)); return o; };

const instancing = `
vec4 p4 = vec4(position, 1.0);
#ifdef USE_INSTANCING
p4 = instanceMatrix * p4;
#endif
p4 = modelMatrix * p4;`;

export function createLight({renderer, scene, state}) {
  const heightMat = new THREE.ShaderMaterial({side: THREE.DoubleSide, vertexShader: `varying float vY; void main() { ${instancing} vY = p4.y; gl_Position = projectionMatrix * viewMatrix * p4; }`, fragmentShader: 'varying float vY; void main() { gl_FragColor = vec4(vY, 0.0, 0.0, 1.0); }'});
  const depthMat = new THREE.ShaderMaterial({side: THREE.DoubleSide, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 4, vertexShader: `void main() { ${instancing} gl_Position = projectionMatrix * viewMatrix * p4; }`, fragmentShader: 'void main() {}'});
  const HEIGHT = 1024, heightRT = new THREE.WebGLRenderTarget(HEIGHT, HEIGHT, {type: THREE.HalfFloatType, format: THREE.RGBAFormat, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter});
  const makeShadow = (size) => { const rt = new THREE.WebGLRenderTarget(size, size, {minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter}); rt.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType); rt.depthTexture.compareFunction = THREE.LessEqualCompare; rt.depthTexture.minFilter = rt.depthTexture.magFilter = THREE.LinearFilter; return rt; };
  const none = makeShadow(1); renderer.initRenderTarget(none); shared.uShadow.value = shared.uShadow2.value = none.depthTexture;   // the shader needs a depth map bound even when shadows are off
  let still = null, moving = null, dirty = true, wait = 0, size = 0;
  const top = new THREE.OrthographicCamera(-20, 20, 20, -20, 0.1, 12), key = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 60), near = new THREE.OrthographicCamera(-7, 7, 7, -7, 0.1, 40);
  top.up.set(0, 0, -1); top.position.set(0, 8, -6); top.lookAt(0, 0, -6); top.layers.set(CASTS); top.layers.enable(3); key.layers.set(CASTS); near.layers.set(CROWD);
  for (const c of [top]) c.updateMatrixWorld();
  shared.uHeightBox.value.set(-20, 14, 1 / 40, -1 / 40);
  const bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1), dir = shared.uKey.value, v = new THREE.Vector3();
  const cells = new THREE.DataTexture(new Uint8Array(8 * 8 * 4), 8, 8); cells.magFilter = cells.minFilter = THREE.NearestFilter; shared.uCells.value = cells;

  // Reflections: a dark room with strips of warm light, a cool window side and a grey floor. Our own set, never seen directly.
  function reflections() {
    const s = new THREE.Scene(), box = (w, h, d, x, y, z, c, k = 1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({color: new THREE.Color(c).multiplyScalar(k)})); m.position.set(x, y, z); s.add(m); };
    s.add(new THREE.Mesh(new THREE.BoxGeometry(12, 4, 12), [['#3a322b'], ['#3a322b'], ['#1c1a19'], ['#2c2a28'], ['#4b5b6e', 1.2], ['#352e28']].map(([c, k = 1]) => new THREE.MeshBasicMaterial({color: new THREE.Color(c).multiplyScalar(k), side: THREE.BackSide}))));
    for (const x of [-3.6, -1.2, 1.2, 3.6]) for (const z of [-4, -1.5, 1, 3.5]) box(0.42, 0.06, 0.42, x, 1.85, z, '#ffd6a4', 26);
    box(5, 1.6, 0.05, 0, 0.3, 5.9, '#a9c8ee', 2.6); for (const x of [-4.4, 4.4]) for (const y of [-0.9, 0, 0.8]) box(0.05, 0.35, 6, x * 1.33, y, -0.5, '#8a6a4a', 0.8);
    const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(s, 0.03).texture; g.dispose();
    scene.environment = t; scene.environmentIntensity = 0.55;
  }
  function shot(cam, rt, mat) {
    const keep = {rt: renderer.getRenderTarget(), bg: scene.background, env: scene.environment, over: scene.overrideMaterial, auto: renderer.autoClear, before: scene.onBeforeRender, after: scene.onAfterRender, col: renderer.getClearColor(new THREE.Color()), a: renderer.getClearAlpha()};
    scene.background = null; scene.overrideMaterial = mat; scene.onBeforeRender = scene.onAfterRender = () => {}; renderer.autoClear = true; renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(keep.rt);
    scene.background = keep.bg; scene.overrideMaterial = keep.over; scene.onBeforeRender = keep.before; scene.onAfterRender = keep.after; renderer.autoClear = keep.auto; renderer.setClearColor(keep.col, keep.a);
  }
  const aim = (cam, x, y, z, w, h, texel) => {
    cam.left = -w / 2; cam.right = w / 2; cam.top = h / 2; cam.bottom = -h / 2; cam.updateProjectionMatrix();
    cam.up.set(0, 0, -1); cam.position.set(x, y, z).addScaledVector(dir, 18); cam.lookAt(x, y, z); cam.updateMatrixWorld();
    if (texel) { v.set(0, 0, 0).project(cam); v.x = Math.round(v.x * texel / 2) * 2 / texel - v.x; v.y = Math.round(v.y * texel / 2) * 2 / texel - v.y; cam.projectionMatrix.elements[12] += v.x; cam.projectionMatrix.elements[13] += v.y; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); }
  };
  const matrix = (cam, out) => out.copy(bias).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
  reflections();
  const api = {
    calls: 0, tris: 0,
    dirty() { dirty = true; },
    rooms() {
      const a = cells.image.data; a.fill(0);
      for (const m of state.modules) a[(m.cz * 8 + m.cx + 2) * 4] = m.kind === 'storage' && !m.b ? 2 : 1;
      cells.needsUpdate = true; dirty = true; const slim = L.hasLot(state);
      setRooms((x, z, at) => (x < -2 || x > 2 || z > 3 || z < 0 || (slim && at > L.LOT.x1) ? 0 : a[(z * 8 + x + 2) * 4]));
    },
    setSize(n) {                                                             // 0 turns the key light's shadows off
      if (n === size) return; size = n;
      still?.dispose(); moving?.dispose(); still = n ? makeShadow(n) : null; moving = n >= 2048 ? makeShadow(1024) : null;
      for (const rt of [still, moving]) if (rt) renderer.initRenderTarget(rt); shared.uShadow.value = (still || none).depthTexture; shared.uShadow2.value = (moving || none).depthTexture;
      shared.uShadowOn.value.set(0, 0); dirty = true;
    },
    update(dt, camera, people) {
      wait -= dt; api.calls = api.tris = 0;
      const count = () => { api.calls += renderer.info.render.calls; api.tris += renderer.info.render.triangles; };
      if (dirty && wait <= 0) {
        dirty = false; wait = 0.12;
        shot(top, heightRT, heightMat); count(); shared.uHeight.value = heightRT.texture;
        if (still) {
          let x0 = 0, x1 = 0, z0 = 0; for (const m of state.modules) { x0 = Math.min(x0, m.cx * 6 - 3); x1 = Math.max(x1, m.cx * 6 + 3); z0 = Math.min(z0, -m.cz * 6 - 6); }
          const w = x1 - x0 + 3, d = 4.5 - z0 + 1.5;
          aim(key, (x0 + x1) / 2 + 0.6, 1, (z0 + 4.5) / 2, w, d + 1); shot(key, still, depthMat); count(); matrix(key, shared.uShadowM.value); shared.uShadowOn.value.x = 1;
        }
      }
      if (moving && people) { const y = camera.rotation.y; aim(near, camera.position.x - Math.sin(y) * 4.5, 0.8, camera.position.z - Math.cos(y) * 4.5, 14, 14, 1024); shot(near, moving, null); count(); matrix(near, shared.uShadow2M.value); shared.uShadowOn.value.y = 1; }
      else shared.uShadowOn.value.y = 0;
    },
  };
  return api;
}
