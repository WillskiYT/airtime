// Card meshes. Cards are lit like objects in the hand; film and stamped metal answer to how the card is held.
import * as THREE from 'three';
import {drawCard, cardBack, foilMask} from './face.js';
import {cardInfo} from '../data/cards.js';
import {CARD_SIZE} from '../data/furniture.js';

const [CW, CH] = CARD_SIZE;
// uBend curls the card toward the viewer at its sides, uFlex lifts one lower corner the way a thumb does.
const VERT = `
varying vec2 vUv; varying vec2 vLean; varying vec3 vN;
uniform vec2 uTilt; uniform float uBend, uFlex;
void main() {
  vUv = uv; vec3 p = position; float x = p.x / ${(CW / 2).toFixed(4)}, y = p.y / ${(CH / 2).toFixed(4)};
  p.z += uBend * x * x * ${CW.toFixed(4)}; float c = max(0.0, x - y * 0.6 - 0.2); p.z += uFlex * c * c * ${CW.toFixed(4)};
  vec3 nn = normalize(normal + vec3(-(uBend * x * 4.0 + uFlex * c * 4.0), uFlex * c * 1.7, 0.0) * sign(normal.z + 0.0001) * step(0.5, abs(normal.z)));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vec3 n = normalize(normalMatrix * nn), v = normalize(-mv.xyz);
  vN = n; vLean = uTilt + (n.xy - v.xy) * 1.4;
  gl_Position = projectionMatrix * mv;
}`;
const LIT = `
varying vec2 vUv; varying vec2 vLean; varying vec3 vN; uniform float uShade;
float lamp() { return 0.80 + 0.26 * max(0.0, dot(normalize(vN), normalize(vec3(-0.35, 0.62, 0.70)))); }`;
const FRAG = `
precision highp float;
${LIT}
uniform sampler2D map, uMask; uniform float uTime, uFinish, uGlint;
float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
// Colours a grating throws, in the order light really spreads, with dark gaps between orders.
vec3 grating(float w) { vec3 c = 0.5 + 0.5 * cos(6.28318 * (fract(w) - vec3(0.04, 0.36, 0.66))); c = c * c; return mix(c, vec3(dot(c, vec3(0.34))), 0.34) * vec3(1.0, 0.92, 1.06); }
float dust(vec2 uv, float n, float lean) { vec2 g = uv * vec2(n, n * 1.4), i = floor(g), f = fract(g) - 0.5; float h = hash(i); f += (vec2(hash(i + 7.1), hash(i + 3.3)) - 0.5) * 0.6; return pow(max(0.0, cos(h * 40.0 + lean * (4.0 + h * 7.0))), 30.0) * smoothstep(0.16, 0.0, length(f)) * step(0.35, h); }
void main() {
  vec4 base = texture2D(map, vUv);
  if (base.a < 0.5) discard;
  vec3 m = texture2D(uMask, vUv).rgb; vec2 l = vLean; float lean = l.x + l.y * 0.8;
  vec3 c = base.rgb, add = vec3(0.0); float grey = dot(c, vec3(0.3, 0.55, 0.15));
  if (m.r > 0.02) {
    if (uFinish > 4.5) {                                                     // cracked-ice film: every shard is tilted its own way
      vec2 g = vUv * vec2(9.0, 12.6), id = floor(g), best = vec2(9.0); float bid = 0.0;
      for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 o = id + vec2(x, y), q = o + vec2(hash(o), hash(o + 5.7)) - g; float d = dot(q, q); if (d < best.x) { best.y = best.x; best.x = d; bid = hash(o + 2.3); } else if (d < best.y) best.y = d; }
      float edge = smoothstep(0.0, 0.05, best.y - best.x);
      add = grating(bid * 3.0 + lean * (1.6 + bid) + dot(vUv, vec2(cos(bid * 6.3), sin(bid * 6.3))) * 2.4) * (0.03 + 0.25 * pow(0.5 + 0.5 * cos(bid * 17.0 + lean * 7.0), 4.0)) + (1.0 - edge) * 0.05;
    } else if (uFinish > 3.5) {
      float s = vUv.x * 0.8 + vUv.y - 0.95 - lean * 1.2; add = vec3(1.0, 0.34, 0.14) * exp(-s * s * 26.0) * 0.35;
    } else {                                                                 // straight film: fine vertical grain and broad moving bands
      float w = vUv.x * 1.15 + vUv.y * 0.55 - lean * 1.35 + (noise(vUv * vec2(3.0, 5.0)) - 0.5) * 0.18, b = exp(-pow((fract(w * 0.8) - 0.5) * 3.4, 2.0)), grain = 0.86 + 0.14 * hash(floor(vUv * vec2(260.0, 20.0)));
      add = grating(w * 1.5) * (0.05 + 0.46 * b) * grain + vec3(0.9, 0.95, 1.0) * pow(b, 6.0) * 0.10;
    }
    c += add * m.r * (0.30 + 0.70 * (1.0 - grey));
  }
  if (m.b > 0.02) c += dust(vUv, 46.0, lean) * m.b * vec3(0.95, 0.92, 1.0) * 1.3 + dust(vUv + 0.37, 26.0, lean * 1.3) * m.b * vec3(0.75, 0.7, 1.0) * 0.8;
  if (m.g > 0.15) {                                                          // pressed metal mirrors the room: dark, then a hard bright bar
    float s = vUv.x * 0.7 - vUv.y * 0.9 + l.x * 1.5 - l.y * 1.8, bar = pow(0.5 + 0.5 * cos(s * 7.0), 10.0) + 0.55 * pow(0.5 + 0.5 * cos(s * 7.0 + 2.2), 26.0);
    vec3 metal = uFinish > 3.5 ? vec3(0.86, 0.46, 0.30) : uFinish > 2.5 ? vec3(0.92, 0.70, 0.34) : vec3(0.80, 0.81, 0.86);
    c = mix(c, metal * (0.42 + 0.35 * noise(vUv * 60.0)) + metal * bar * 0.9 + pow(bar, 3.0) * 0.35, min(1.0, m.g * 0.85));
  }
  // clear coat: one long window reflection, and a single glint that crosses after a good reveal
  float gloss = vUv.x * 0.7 + vUv.y - 0.95 - l.x * 1.3 + l.y * 1.0; c += exp(-gloss * gloss * 40.0) * 0.055 + exp(-pow(gloss + 0.13, 2.0) * 900.0) * 0.03;
  float g2 = (vUv.x * 0.55 + vUv.y - uGlint * 2.6 + 0.55); c += (0.35 + c) * exp(-g2 * g2 * 90.0) * 0.55 * step(0.001, uGlint) * step(uGlint, 0.999);
  gl_FragColor = vec4(c * lamp() * uShade, 1.0);
  #include <colorspace_fragment>
}`;
const PLAIN = `
precision highp float;
${LIT}
uniform sampler2D map; uniform vec3 uFlat; uniform float uRim;
void main() { vec4 t = uRim > 0.5 ? vec4(uFlat, 1.0) : texture2D(map, vUv); if (t.a < 0.5) discard; gl_FragColor = vec4(t.rgb * lamp() * uShade, 1.0);
  #include <colorspace_fragment>
}`;

let geometry = null, backMap = null;
export const BACK_W = 512;
// One card: front, back and rim as three groups, 0.13 x 0.182 metres, facing +z. Corners are cut by the printed picture's alpha.
export function cardGeometry() {
  if (geometry) return geometry;
  const nx = 12, ny = 12, t = 0.0007, P = [], N = [], U = [], I = [], add = (x, y, z, n, u) => { P.push(x, y, z); N.push(...n); U.push(...u); };
  for (const s of [1, -1]) for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) add((i / nx - 0.5) * CW, (j / ny - 0.5) * CH, s * t / 2, [0, 0, s], [s > 0 ? i / nx : 1 - i / nx, j / ny]);
  const n = (nx + 1) * (ny + 1); for (const s of [0, 1]) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = s * n + j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; I.push(...(s ? [a, c, b, b, c, d] : [a, b, c, b, d, c])); }
  const face = nx * ny * 6, e = P.length / 3, r = CW * 0.028, rim = [];
  for (const [cx, cy, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let q = 0; q <= 3; q++) { const a = (a0 + q / 3) * Math.PI / 2; rim.push([cx * (CW / 2 - r) + Math.cos(a) * r, cy * (CH / 2 - r) + Math.sin(a) * r]); }
  const loop = rim.flatMap((p, i) => { const q = rim[(i + 1) % rim.length], long = Math.hypot(q[0] - p[0], q[1] - p[1]) > r * 2; return long ? Array.from({length: 8}, (_, k) => [p[0] + (q[0] - p[0]) * k / 8, p[1] + (q[1] - p[1]) * k / 8]) : [p]; });
  for (const p of loop) for (const s of [1, -1]) add(p[0], p[1], s * t / 2, [p[0] / CW, p[1] / CH, 0], [0, 0]);
  for (let i = 0; i < loop.length; i++) { const a = e + i * 2, b = e + ((i + 1) % loop.length) * 2; I.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  g.addGroup(0, face, 0); g.addGroup(face, face, 1); g.addGroup(face * 2, loop.length * 6, 2);
  return geometry = g;
}
export function canvasTexture(canvas, sharp = true) {
  const t = new THREE.CanvasTexture(canvas); t.colorSpace = sharp ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = sharp ? 8 : 1;
  return t;
}
const clock = {value: 0};
export const tickFoil = (dt) => { clock.value += dt; };

export function makeCardMesh(key, {grade = null, w = 768} = {}) {
  backMap ||= canvasTexture(cardBack(BACK_W));
  const finish = grade ? 0 : cardInfo(key).finish, map = canvasTexture(drawCard(key, {w, grade})), mask = canvasTexture(foilMask(key, 256, grade ? w * 0.76 : w), false), dark = finish > 1;
  const own = {uTilt: {value: new THREE.Vector2()}, uBend: {value: 0}, uFlex: {value: 0}, uShade: {value: 1}}, make = (fragmentShader, more, extra = {}) => new THREE.ShaderMaterial({vertexShader: VERT, fragmentShader, toneMapped: false, uniforms: {...own, ...more}, ...extra});
  const front = make(FRAG, {map: {value: map}, uMask: {value: mask}, uTime: clock, uFinish: {value: finish}, uGlint: {value: 0}});
  const back = make(PLAIN, {map: {value: backMap}, uFlat: {value: new THREE.Color()}, uRim: {value: 0}}), rim = make(PLAIN, {map: {value: backMap}, uFlat: {value: new THREE.Color(grade ? '#dfe6e8' : dark ? '#2b2724' : '#cfc6b4')}, uRim: {value: 1}}, {side: THREE.DoubleSide});
  const mesh = new THREE.Mesh(cardGeometry(), [front, back, rim]);
  mesh.userData.key = key; mesh.userData.front = front;
  mesh.userData.setTilt = (x, y) => { own.uTilt.value.set(x, y); };
  mesh.userData.setBend = (bend, flex = 0) => { own.uBend.value = bend; own.uFlex.value = flex; };
  mesh.userData.setGlint = (t) => { front.uniforms.uGlint.value = t; };
  mesh.userData.setShade = (v) => { own.uShade.value = v; };
  mesh.userData.dispose = () => { map.dispose(); mask.dispose(); front.dispose(); back.dispose(); rim.dispose(); };   // geometry and back picture are shared
  return mesh;
}
