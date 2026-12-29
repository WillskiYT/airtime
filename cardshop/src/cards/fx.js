// Everything around the cards while a pack is open in the hand: the softened shop, one light behind a good card, loose foil
// and the wrapper itself. Light levels only ever ease at a capped speed, so nothing in here can flash or strobe.
import * as THREE from 'three';
import {FOOT, HEAD, HOLE, relief, RIBS} from './wrap.js';

const NOISE = `
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }`;
const shader = (vertexShader, fragmentShader, uniforms, extra = {}) => new THREE.ShaderMaterial({vertexShader, fragmentShader: `precision highp float;\n${NOISE}\n${fragmentShader}`, uniforms, toneMapped: false, ...extra});

// The shop behind: a copy of the frame just drawn, blurred with a dozen taps and shaded down toward the edges.
export function lens() {
  const u = {map: {value: null}, uDim: {value: 0}, uBlur: {value: 0}, uSharp: {value: 0}, uAspect: {value: 1.7}, uHold: {value: new THREE.Vector2(0.5, 0.5)}};
  const mat = shader('varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }', `
varying vec2 vUv; uniform sampler2D map; uniform float uDim, uBlur, uSharp, uAspect; uniform vec2 uHold;
void main() {
  vec2 p = (vUv - uHold) * vec2(uAspect, 1.0); float shade = uDim * mix(0.6, 1.0, smoothstep(0.12, 0.95, length(p)));
  if (uSharp > 0.5) { gl_FragColor = vec4(0.01, 0.011, 0.013, shade); return; }
  vec3 c = vec3(0.0); float a = hash(vUv * 731.0) * 6.283, k = 0.0;
  for (int i = 0; i < 12; i++) { float r = sqrt((float(i) + 0.5) / 12.0); a += 2.39996; vec2 o = vec2(cos(a) / uAspect, sin(a)) * r * 0.0065 * uBlur; c += texture2D(map, vUv + o).rgb; k += 1.0; }
  gl_FragColor = vec4(mix(c / k, vec3(0.012, 0.013, 0.016), shade), 1.0);
}`, u, {blending: THREE.CustomBlending, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, depthTest: false, depthWrite: false});   // not marked transparent, so it is drawn before the cards
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); mesh.frustumCulled = false; mesh.renderOrder = -10;
  return {mesh, u, mat};
}

// One quiet light standing behind a card, brightest along its edges.
export function glow() {
  const u = {uLevel: {value: 0}, uColor: {value: new THREE.Color('#e8c27a')}};
  const mat = shader('varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', `
varying vec2 vUv; uniform float uLevel; uniform vec3 uColor;
void main() {
  vec2 p = (vUv - 0.5) * 3.0, q = abs(p) - vec2(0.485, 0.488); float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
  float e = max(0.0, d); vec3 c = mix(vec3(1.0, 0.95, 0.88), uColor, smoothstep(0.0, 0.10, e)) * (exp(-e * 26.0) * 0.55 + exp(-e * 7.0) * 0.32 + exp(-e * 2.8) * 0.12) * smoothstep(1.0, 0.55, e);
  gl_FragColor = vec4(c * uLevel, 1.0);
}`, u, {transparent: true, blending: THREE.AdditiveBlending, depthWrite: false});
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat); mesh.renderOrder = -5;
  return {mesh, u};
}

// Slivers of torn foil. Each tumbles and catches the light now and then.
export function shreds(cap = 60) {
  const mat = new THREE.MeshBasicMaterial({side: THREE.DoubleSide, toneMapped: false}), g = new THREE.PlaneGeometry(1, 1, 3, 1), pos = g.attributes.position; for (let i = 0; i < pos.count; i++) { pos.setY(i, pos.getY(i) * (0.35 + ((i * 7) % 5) * 0.16)); pos.setZ(i, ((i * 5) % 3) * 0.06); }
  const mesh = new THREE.InstancedMesh(g, mat, cap), o = new THREE.Object3D(), c = new THREE.Color(), n = new THREE.Vector3(), list = []; mesh.frustumCulled = false; mesh.count = 0; mesh.setColorAt(0, c);
  return {
    mesh, clear() { list.length = 0; mesh.count = 0; },
    add(x, y, vx, vy, size, color) { if (list.length < cap) list.push({x, y, z: 1.3 + Math.random() * 0.5, vx, vy, size, a: Math.random() * 6, b: Math.random() * 6, wa: (Math.random() - 0.5) * 16, wb: (Math.random() - 0.5) * 12, color: new THREE.Color(color), long: 0.8 + Math.random() * 2.2}); },
    update(dt) {
      let i = 0;
      for (const p of list) { const d = Math.exp(-2.6 * dt); p.vx *= d; p.vy = p.vy * d - 7 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.wa * dt; p.b += p.wb * dt; if (p.y < -7) continue; list[i++] = p; }
      list.length = i; mesh.count = i;
      list.forEach((p, k) => { o.position.set(p.x, p.y, p.z); o.rotation.set(p.a, p.b, p.a * 0.4); o.scale.set(p.size * p.long, p.size, p.size); o.updateMatrix(); mesh.setMatrixAt(k, o.matrix); n.set(0, 0, 1).applyEuler(o.rotation); const l = Math.abs(n.x * -0.3 + n.y * 0.6 + n.z * 0.72); c.copy(p.color).multiplyScalar(0.25 + l * 0.5).addScalar(l ** 14 * 0.8); mesh.setColorAt(k, c); });
      mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
  };
}

// The wrapper. Body and tear strip share one grid; the shader cuts both along the same ragged line just under the seal.
export const TEAR = 1 - HEAD - 0.012;
let normals = null;
function normalMap() {
  if (normals) return normals;
  const {w, h, n} = relief(), d = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = (y * w + x) * 2, b = ((h - 1 - y) * w + x) * 4; d[b] = n[a] * 127 + 128; d[b + 1] = n[a + 1] * 127 + 128; d[b + 2] = 255; d[b + 3] = 255; }
  normals = new THREE.DataTexture(d, w, h); normals.minFilter = normals.magFilter = THREE.LinearFilter; normals.needsUpdate = true; return normals;
}
export function packMesh(map, w, h, metal = 0) {
  const g = new THREE.PlaneGeometry(w, h, 36, 40), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) / (w / 2), y = 0.5 - p.getY(i) / h, full = Math.min(1, Math.max(0, Math.min(y - HEAD, 1 - FOOT - y) / 0.05)), side = Math.min(1, (1 - Math.abs(x)) / 0.12); p.setZ(i, 0.09 * Math.sqrt(side * (2 - side)) * full * (2 - full)); }
  const u = {map: {value: map}, uRelief: {value: normalMap()}, uTear: {value: 0}, uDir: {value: 1}, uLean: {value: new THREE.Vector2()}, uLeak: {value: 0}, uLeakColor: {value: new THREE.Color('#e8c27a')}, uW: {value: w}, uMetal: {value: metal}, uGrip: {value: 0}};
  const VERT = `
varying vec2 vUv; varying vec3 vN; uniform float uTear, uDir, uPart, uW;
void main() {
  vUv = uv; vec3 p = position; vec3 n = vec3(0.0, 0.0, 1.0);
  if (uPart > 0.5) { float s = uDir > 0.0 ? uv.x : 1.0 - uv.x, d = max(0.0, uTear * 1.02 - s) * uW, bend = min(d * 0.62, 2.5); p.y += sin(bend) * d * 0.30; p.z += (1.0 - cos(bend)) * 0.75 + d * 0.10; p.x += uDir * (1.0 - cos(bend)) * d * 0.34; n = normalize(vec3(-uDir * sin(bend) * 0.8, 0.25 * sin(bend), cos(bend))); }
  vN = normalize(normalMatrix * n); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`, FRAG = `
varying vec2 vUv; varying vec3 vN; uniform sampler2D map, uRelief; uniform float uTear, uDir, uPart, uLeak, uMetal; uniform vec2 uLean; uniform vec3 uLeakColor;
float bar(float x, float at, float w) { float q = (x - at) / w; return exp(-q * q); }
void main() {
  float cut = ${TEAR.toFixed(4)} + (noise(vec2(vUv.x * 22.0, 2.0)) - 0.5) * 0.010 + (noise(vec2(vUv.x * 110.0, 7.0)) - 0.5) * 0.004;
  float d = cut - vUv.y; if (uPart > 0.5 ? d > 0.0 : d < 0.0) discard;
  vec2 hole = (vUv - vec2(0.5, ${(1 - HOLE.y).toFixed(4)})) / vec2(${HOLE.w.toFixed(4)}, ${HOLE.h.toFixed(4)}); float slot = max(abs(hole.x), abs(hole.y));
  if (slot < 0.93 || (abs(hole.x) < 0.36 && hole.y > 0.0 && hole.y < 2.35 - hole.x * hole.x * 4.0)) discard;
  vec3 r = texture2D(uRelief, vUv).rgb; vec2 nr = (r.xy * 255.0 - 128.0) / 127.0; float side = gl_FrontFacing ? 1.0 : -1.0;
  float metal = max(step(${(1 - HEAD).toFixed(4)}, vUv.y), step(vUv.y, ${FOOT.toFixed(4)})), rib = cos(fract((1.0 - vUv.y) * ${(RIBS / HEAD).toFixed(3)}) * 3.14159);
  vec3 n = normalize(vN * side + vec3(nr.x * side, nr.y + rib * 0.42 * metal, 0.0)); vec2 e = n.xy * 1.0 + vec2(uLean.x * 0.34, uLean.y * 0.26);
  float fine = noise(vUv * vec2(150.0, 230.0)) * 0.10;
  float lit = 0.36 + 0.78 * max(0.0, dot(n, normalize(vec3(-0.40, 0.58, 0.70))));
  // The room in the foil: a tall window to the left, a ceiling strip above, a faint one to the right.
  float env = bar(e.x + fine * 0.2, -0.44 - e.y * 0.25, 0.10) * 0.60 + bar(e.y, 0.40 - e.x * 0.2, 0.075) * 0.48 + bar(e.x, 0.60, 0.13) * 0.24 + bar(e.y, -0.46, 0.16) * 0.10;
  vec3 art = texture2D(map, vUv).rgb, c = art * lit + (vec3(0.34, 0.345, 0.35) + art * 0.9) * env * (0.75 + uMetal * 0.5 + metal * 0.7);
  float s = uDir > 0.0 ? vUv.x : 1.0 - vUv.x, open = smoothstep(0.0, 0.015, uTear - s);
  c = mix(c, vec3(0.70, 0.71, 0.73) * (0.6 + env), open * smoothstep(0.006, 0.0025, abs(d)));
  if (uPart < 0.5) c += uLeakColor * uLeak * open * (exp(-d * 34.0) * 0.8 + exp(-d * 9.0) * 0.18);
  if (!gl_FrontFacing) c = vec3(0.40, 0.41, 0.43) * (0.35 + lit * 0.5) + env * 0.7;
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}`;
  const part = (k) => new THREE.Mesh(g, shader(VERT, FRAG, {...u, uPart: {value: k}}, {side: THREE.DoubleSide}));
  const group = new THREE.Group(), body = part(0), strip = part(1), back = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.985, h * TEAR), new THREE.MeshBasicMaterial({color: '#2c2d2f', side: THREE.DoubleSide, toneMapped: false}));
  back.position.set(0, -h * (1 - TEAR) / 2, -0.06); strip.position.z = 0.002; group.add(back, body, strip);
  return {group, body, strip, back, u, dispose() { g.dispose(); back.geometry.dispose(); for (const m of [body, strip, back]) m.material.dispose(); }};
}
