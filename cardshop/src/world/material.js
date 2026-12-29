// Surfaces and light for the whole shop.
//
// Every solid thing shares one physically based shader. Its surface comes from a stack of scanned textures (one array
// texture for colour, one for normals and roughness); each vertex says which layer it uses, so a counter made of oak,
// steel and rubber is still a single draw call. Textures are projected along the object's own axes, so nothing needs
// hand-made texture coordinates.
//
// Light is worked out from the shop's layout instead of from scene lights. Track spots sit on a fixed 3 m
// lattice, so a pixel only looks at the four nearest however big the shop gets, and buying a room never recompiles a
// shader. Shadows and ambient occlusion come from two maps in light.js.
import * as THREE from 'three';

// name: [metres per tile, average roughness of the scan, bump strength]
export const LAYERS = {
  smooth: [0.5, 0.4, 0.3], concrete: [2.4, 0.54, 0.8], plaster: [1.6, 0.92, 0.55], oak: [1.1, 0.53, 0.6], walnut: [1.0, 0.57, 0.6], brushed: [0.4, 0.47, 0.35], cardboard: [0.7, 0.64, 0.6],
  fabric: [0.35, 0.73, 0.8], leather: [0.5, 0.62, 0.7], carpet: [1.2, 0.88, 1], terrazzo: [1.5, 0.22, 0.3], planks: [2.0, 0.44, 0.8], tile: [2.4, 0.09, 0.3], rubber: [0.6, 0.59, 0.8], plywood: [1.2, 0.75, 0.6],
};
export const WHITE = [0.95, 0.03];                                             // the plain white spot every printed sheet keeps free
export const LAYER_NAMES = Object.keys(LAYERS);
const N = LAYER_NAMES.length;

function stack(size, data, srgb) {
  const t = new THREE.DataArrayTexture(data, size, size, N);
  t.format = THREE.RGBAFormat; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
const plain = (srgb) => { const a = new Uint8Array(N * 4); LAYER_NAMES.forEach((k, i) => a.set(srgb ? [188, 188, 188, 255] : [128, 128, Math.round(LAYERS[k][1] * 255), 255], i * 4)); return stack(1, a, srgb); };
const blank = (v) => { const t = new THREE.DataTexture(new Uint8Array(v), 1, 1); t.needsUpdate = true; return t; };

export const shared = {
  uTime: {value: 0}, uEncode: {value: 0}, uSurface: {value: plain(true)}, uSurfaceN: {value: plain(false)},
  uLayer: {value: LAYER_NAMES.map((k) => new THREE.Vector3(1 / LAYERS[k][0], LAYERS[k][1], LAYERS[k][2]))},
  uHeight: {value: blank([0, 0, 0, 255])}, uHeightBox: {value: new THREE.Vector4(-20, -26, 1 / 40, 1 / 40)}, uCells: {value: blank([0, 0, 0, 255])},
  uShadow: {value: null}, uShadowM: {value: new THREE.Matrix4()}, uShadow2: {value: null}, uShadow2M: {value: new THREE.Matrix4()}, uShadowOn: {value: new THREE.Vector2(0, 0)}, uKey: {value: new THREE.Vector3(0.42, 1, 0.5).normalize()},
};
const emptyDepth = new THREE.DepthTexture(1, 1); emptyDepth.compareFunction = THREE.LessEqualCompare; shared.uShadow.value = shared.uShadow2.value = emptyDepth;

// Decoded images land here once preload has them; until then every layer is a flat average, which still looks tidy.
export function setSurfaces(color, normal, size, sizeN) {
  shared.uSurface.value.dispose(); shared.uSurfaceN.value.dispose();
  shared.uSurface.value = stack(size, color, true); shared.uSurfaceN.value = stack(sizeN, normal, false);
}

// Three builds of every shader, chosen when it is compiled so that a slower one leaves nothing behind in a faster one:
//   0 low     light per corner, one texture fetch per pixel, no gloss, no shadows
//   1 medium  light per pixel without gloss, one highlight for all lamps together, one shadow and one occlusion sample
//   2 high    gloss from every lamp, soft shadows, scanned bumps, real reflections
export const LEVEL = {now: 2};
const made = new Set();
export function register(m) { made.add(m); m.defines = {...m.defines, LEVEL: LEVEL.now}; m.addEventListener('dispose', () => made.delete(m)); return m; }
export function setLevel(n) { if (n === LEVEL.now) return; LEVEL.now = n; for (const m of made) { m.defines.LEVEL = n; m.needsUpdate = true; } }

// Which kind of room every spot of the lattice hangs in, four corners to a texel, so the shaders ask once instead of four times.
const lattice = new THREE.DataTexture(new Uint8Array(16 * 16 * 4), 16, 16); shared.uLattice = {value: lattice};
export function setRooms(cellAt) {
  const zone = (x, z) => (z > 0 ? 3 : cellAt(Math.floor((x + 3) / 6), Math.floor(-z / 6), x)), a = lattice.image.data;
  for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) for (let k = 0; k < 4; k++) a[(j * 16 + i) * 4 + k] = zone((i - 8 + (k & 1)) * 3 + 1.5, (j - 10 + (k >> 1)) * 3 + 1.5);
  lattice.needsUpdate = true;
}

const ROOM = `
uniform sampler2D uHeight, uCells, uLattice; uniform vec4 uHeightBox; uniform vec3 uKey; uniform float uEncode, uTime;
#ifndef AO_K
#define AO_K 1.0
#endif
const vec3 WARM = vec3(1.0, 0.80, 0.585), COOL = vec3(0.62, 0.80, 1.0), TUBE = vec3(0.86, 0.95, 1.0);
// 1 = shop, 2 = stock room, 3 = concourse, 0 = outside
float zone(vec2 p) { if (p.y > 0.0) return 3.0; ivec2 c = ivec2(floor(vec2(p.x + 3.0, -p.y) / 6.0)); if (c.x < -2 || c.x > 2 || c.y > 3) return 0.0; return floor(texelFetch(uCells, ivec2(c.x + 2, c.y), 0).r * 255.0 + 0.5); }
// How much stands over this point, from the shop's height map: ever wider rings.
float over(vec2 q, float y, float r, float lod) { return clamp((textureLod(uHeight, (q - uHeightBox.xy) * uHeightBox.zw, lod).r - y - 0.02) / (r * 1.7), 0.0, 1.0); }
float openness(vec3 p, vec3 n) {
#if LEVEL == 2
  vec2 b = p.xz + n.xz * 0.05; return 1.0 - 0.26 * over(b + n.xz * 0.105, p.y, 0.14, 1.5) - 0.26 * over(b + n.xz * 0.315, p.y, 0.42, 3.2) - 0.18 * over(b + n.xz * 0.825, p.y, 1.1, 4.7);
#else
  return 1.0 - 0.6 * over(p.xz + n.xz * 0.34, p.y, 0.45, 3.0);
#endif
}
// Track spots sit at odd multiples of 1.5 m; the four around a point reach it. F(L, colour) receives each one.
#define LAMPS(P, HERE, F) { vec2 q0 = floor((P.xz - 1.5) / 3.0); vec4 zs = floor(texelFetch(uLattice, clamp(ivec2(q0) + ivec2(8, 10), 0, 15), 0) * 255.0 + 0.5); \
  for (int i = 0; i < 4; i++) { float z = zs[i]; if (z < 0.5) continue; vec2 at = (q0 + vec2(float(i & 1), float(i >> 1))) * 3.0 + 1.5, off = abs(at - P.xz) / 3.0; float w = (1.0 - off.x) * (1.0 - off.y); w = w * w * (3.0 - 2.0 * w) + w * 0.55; \
    if (z != HERE && min(z, HERE) > 0.5) w *= z == 3.0 || HERE == 3.0 ? 0.35 : 0.12; \
    vec3 L = vec3(at.x, z == 3.0 ? 3.9 : 2.86, at.y) - P; float d2 = dot(L, L) + 0.35; L = normalize(L); \
    vec3 lamp = (z == 1.0 ? WARM * (15.5 * (0.42 + 0.83 * smoothstep(0.42, 0.93, L.y))) : z == 2.0 ? TUBE * 7.1 : COOL * 4.65) * (w / d2); F } }
vec3 keyColour(float here) { return here == 3.0 ? COOL * 0.55 : here == 2.0 ? TUBE : WARM * 1.05; }
// Bounce: warm off the floor and walls, cool where the shop front opens on the concourse, a wash from the strip under each shelf.
vec3 bounce(vec3 P, vec3 N, float here) {
  float up = N.y * 0.5 + 0.5;
  vec3 a = here == 3.0 ? mix(vec3(0.20, 0.24, 0.30), vec3(0.30, 0.38, 0.50), up) : here == 2.0 ? mix(vec3(0.42, 0.45, 0.48), vec3(0.62, 0.68, 0.72), up) : mix(vec3(0.60, 0.49, 0.38), vec3(0.72, 0.64, 0.55), up) + WARM * 0.55 * (1.0 - abs(N.y)) * smoothstep(3.3, 1.6, P.y);
  if (here == 3.0) a += WARM * 0.85 * exp(-P.z * 0.75) * clamp(0.5 - N.z * 0.8, 0.0, 1.0) * smoothstep(3.6, 1.4, P.y); else a += COOL * 0.55 * smoothstep(-7.0, 0.0, P.z) * clamp(N.z, 0.0, 1.0);
  a = a * 1.25 + mix(vec3(0.30, 0.28, 0.26), vec3(1.05, 0.90, 0.72), up);
#ifdef SHELF
  a += WARM * SHELF * (0.45 + 0.55 * clamp(N.y + 0.35, 0.0, 1.0)) * smoothstep(0.02, 0.3, P.y) * step(P.z, 0.0);
#endif
  return a;
}
// What a shiny thing sees: dark floor, warm walls, a bright ceiling.
vec3 around(vec3 R) { return mix(vec3(0.10, 0.09, 0.085), vec3(0.62, 0.52, 0.42), smoothstep(-0.5, 0.9, R.y)) * 0.55; }
vec3 onRing(vec3 P) { if (P.z > 0.0 && abs(P.x) > 18.0) { float s = min(abs(P.x) - 18.0, 80.0); P.y -= 92.0 - sqrt(8464.0 - s * s); } return P; }      // past the end doors the deck climbs with the ring
// Three studio lamps for icons and portraits.
vec3 studio(vec3 N) { return vec3(1.0, 0.93, 0.84) * 3.1 * max(0.0, dot(N, normalize(vec3(-0.55, 0.8, 0.9)))) + vec3(0.75, 0.86, 1.0) * 1.1 * max(0.0, dot(N, normalize(vec3(0.95, 0.35, 0.5)))) + 1.8 * max(0.0, dot(N, normalize(vec3(0.1, 0.5, -1.0)))) + vec3(0.95, 0.95, 1.0) * (1.2 + 0.45 * N.y); }
`;
// Light on one corner of a mesh. xyz = light for plain colours, w = how much a metal picks up.
export const ROOM_CORNER = `${ROOM}
vec4 cornerLight(vec3 P, vec3 N) {
  if (uEncode > 0.5) return vec4(studio(N), 0.5);
  float here = zone(P.xz + N.xz * 0.12), open = mix(1.0, openness(P, N), AO_K), half_ = mix(1.0, open, 0.55); vec3 E = vec3(0.0), Q = onRing(P);
  LAMPS(Q, here, E += lamp * max(0.0, dot(N, L));)
  E = E * half_ * 0.86 + keyColour(here) * max(0.0, dot(N, uKey)) * 0.8 + bounce(Q, N, here) * open;
  return vec4(E, 0.35 + 0.3 * N.y);
}`;
// Light on one pixel, for medium and high.
export const ROOM_PIXEL = `${ROOM}
#if LEVEL == 2
uniform highp sampler2DShadow uShadow, uShadow2; uniform mat4 uShadowM, uShadow2M; uniform vec2 uShadowOn;
#ifdef ENVMAP_TYPE_CUBE_UV
uniform sampler2D envMap; uniform float envMapIntensity;
#include <cube_uv_reflection_fragment>
#endif
float tap(highp sampler2DShadow map, mat4 m, vec3 p, float r, float spin) {
  vec3 c = (m * vec4(p, 1.0)).xyz; if (any(lessThan(c.xy, vec2(0.002))) || any(greaterThan(c.xy, vec2(0.998))) || c.z > 1.0) return 1.0;
  float k = r * length(vec3(m[0].x, m[1].x, m[2].x)), h = r * length(vec3(m[0].y, m[1].y, m[2].y)), s = sin(spin), o = cos(spin); vec2 a = vec2(o * k, s * h), b = vec2(-s * k, o * h);
  return 0.25 * (texture(map, vec3(c.xy + a * 0.45, c.z)) + texture(map, vec3(c.xy - a * 0.85, c.z)) + texture(map, vec3(c.xy + b * 0.65, c.z)) + texture(map, vec3(c.xy - b, c.z)));
}
#else
uniform highp sampler2DShadow uShadow; uniform mat4 uShadowM; uniform vec2 uShadowOn;
#endif
vec3 gloss(vec3 L, vec3 V, vec3 N, float nl, float a2, float k) { vec3 H = normalize(L + V); float nh = max(0.0, dot(N, H)), lh = max(0.1, dot(L, H)), d = nh * nh * (a2 - 1.0) + 1.0; return vec3(nl * a2 / (d * d * lh * lh * k)); }
vec3 roomLight(vec3 P, vec3 N, vec3 base, float metal, float rough) {
  vec3 V = normalize(cameraPosition - P), f0 = mix(vec3(0.04), base, metal), flat_ = base * (1.0 - metal), E = vec3(0.0), S = vec3(0.0); float nv = abs(dot(N, V)) + 0.001, a2 = rough * rough * rough * rough + 0.0004, k = 4.0 * rough + 2.0;
  // The last fold of light that grazes an edge, after Karis' fit.
  vec4 g = rough * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04); float gx = min(g.x * g.x, exp2(-9.28 * nv)) * g.x + g.y; vec2 ab = vec2(-1.04, 1.04) * gx + g.zw; vec3 rim = f0 * ab.x + ab.y;
  vec3 R = reflect(-V, N);
  if (uEncode > 0.5) return flat_ * studio(N) * RECIPROCAL_PI + rim * (around(R) * 2.2 + 0.9 * pow(max(0.0, dot(R, normalize(vec3(-0.55, 0.8, 0.9)))), 2.0 / a2 + 1.0));
  float here = zone(P.xz + N.xz * 0.12), open = mix(1.0, openness(P, N), AO_K), shade = 1.0; vec3 Q = P + N * 0.012 + uKey * 0.006;
#if LEVEL == 2
  float spin = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831;
  if (uShadowOn.x > 0.5) shade = tap(uShadow, uShadowM, Q, 0.035, spin);
  if (uShadowOn.y > 0.5) shade = min(shade, tap(uShadow2, uShadow2M, Q, 0.05, spin));
#else
  if (uShadowOn.x > 0.5) shade = texture(uShadow, (uShadowM * vec4(Q, 1.0)).xyz);
#endif
  float dim = mix(1.0, shade, 0.62) * mix(1.0, open, 0.55); Q = onRing(P);
#if LEVEL == 2
  LAMPS(Q, here, float nl = max(0.0, dot(N, L)); E += lamp * nl; S += lamp * gloss(L, V, N, nl, a2, k);)
  E *= dim; S *= dim; { vec3 c = keyColour(here) * shade; float nl = max(0.0, dot(N, uKey)); E += c * nl; S += c * gloss(uKey, V, N, nl, a2, k); }
#else
  vec3 sum = vec3(0.0); float heavy = 0.0;
  LAMPS(Q, here, float nl = max(0.0, dot(N, L)); E += lamp * nl; float m = lamp.g * nl; sum += L * m; heavy += m;)
  if (heavy > 0.0) S = E * gloss(normalize(sum), V, N, 1.0, a2 + 0.02, k);
  E *= dim; S *= dim; E += keyColour(here) * (shade * max(0.0, dot(N, uKey)));
#endif
  vec3 seen;
#if LEVEL == 2 && defined(ENVMAP_TYPE_CUBE_UV)
  seen = textureCubeUV(envMap, normalize(mix(R, N, rough * rough)), rough).rgb * envMapIntensity;
#else
  seen = around(R);
#endif
  return flat_ * (E + bounce(Q, N, here) * open) * RECIPROCAL_PI + f0 * S * RECIPROCAL_PI + rim * seen * open * open;
}`;
export const FINISH = `
#include <opaque_fragment>
#if LEVEL == 0 && defined(TONE_MAPPING)
{ vec3 q = max(gl_FragColor.rgb, 0.0), r = sqrt(q); gl_FragColor.rgb = clamp((q * 5.155 - r * 0.1017) / (q * 5.311 - r * 0.706 + 1.0), 0.0, 1.0); }      // the filmic curve, exposure and sRGB in one step, within 1% for greys
#else
#include <tonemapping_fragment>
#include <colorspace_fragment>
#endif
if (uEncode > 0.5) { vec3 q = gl_FragColor.rgb; q = q * (q + 0.02) / (q * (q * 0.75 + 0.55) + 0.1); gl_FragColor.rgb = sRGBTransferOETF(vec4(clamp(q, 0.0, 1.0), 1.0)).rgb; }      // icons go to an offscreen target, which three.js leaves linear and untoned`;

const VERTEX = `
#include <common>
attribute vec4 fx; flat varying vec4 vFx; flat varying vec2 vPlane; varying vec3 vN, vP, vTint; varying vec2 vPrint;
#ifdef CELL
attribute vec4 aCell;
#endif
uniform vec3 uLayer[${N}];
#if LEVEL == 0 && !defined(GHOST)
${ROOM_CORNER}
varying vec4 vLit; varying vec2 vScan;
#else
uniform float uTime; varying vec3 vObj;
#endif
void main() {
  vec3 pos = position, n = normal, o = position; vFx = fx; vPrint = uv;
#ifdef CELL
  vPrint = aCell.xy + uv * aCell.zw;
#endif
  vTint = vec3(1.0);
#ifdef USE_COLOR
  vTint = color.rgb;
#endif
#ifdef USE_INSTANCING_COLOR
  vTint *= instanceColor;
#endif
#ifdef BOB
  float ph = instanceMatrix[3].x * 3.1 + instanceMatrix[3].z * 5.7; pos.y += sin(uTime * 0.9 + ph + position.x * 2.0) * 0.035; pos.x += sin(uTime * 0.6 + ph) * 0.02;
#endif
  vec4 w = vec4(pos, 1.0);
#ifdef USE_INSTANCING
  mat3 im = mat3(instanceMatrix); vec3 sq = vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2])); w = instanceMatrix * w; n = im * (n / sq); o = o * sqrt(sq) + fract(instanceMatrix[3].zxy * 0.71) * 3.0;
#endif
  w = modelMatrix * w; vP = w.xyz; vN = normalize(mat3(modelMatrix) * n); gl_Position = projectionMatrix * viewMatrix * w;
  // Scans are laid along the face's main direction. y = 1 turns them so the grain follows the part.
  vec3 an = abs(normal); float ax = an.x > an.y && an.x > an.z ? 0.0 : an.y > an.z ? 1.0 : 2.0, gr = floor(fract(fx.x + 0.005) * 10.0); vPlane = vec2(ax, (ax == 1.0 ? gr == 2.0 : gr == 1.0) ? 1.0 : 0.0);
  o *= uLayer[int(fx.x + 0.01)].x;
#if LEVEL == 0 && !defined(GHOST)
  vScan = ax == 0.0 ? o.zy : ax == 1.0 ? o.xz : o.xy; if (vPlane.y > 0.5) vScan = vScan.yx;
  vPlane.x = distance(uv, vec2(${WHITE.join(', ')})) < 0.0005 ? 0.0 : 1.0;                                             // plain or printed
  vLit = cornerLight(vP, vN); vLit.rgb = mix(vLit.rgb * RECIPROCAL_PI, around(reflect(normalize(vP - cameraPosition), vN)) * 0.75 + vLit.rgb * 0.05, fx.y);
#elif !defined(GHOST) || LEVEL > 0
  vObj = o;
#endif
}`;
const FRAGMENT = `
#include <common>
uniform vec3 diffuse; uniform float opacity; flat varying vec4 vFx; flat varying vec2 vPlane; varying vec3 vN, vP, vTint; varying vec2 vPrint; uniform vec3 uLayer[${N}]; uniform mediump sampler2DArray uSurface;
#ifdef USE_MAP
uniform sampler2D map;
#endif
#if defined(GHOST)
uniform float uTime, uEncode;
#elif LEVEL == 0
uniform float uEncode; varying vec4 vLit; varying vec2 vScan;
#else
uniform mediump sampler2DArray uSurfaceN; varying vec3 vObj;
${ROOM_PIXEL}
#endif
void main() {
  vec4 diffuseColor = vec4(diffuse * vTint, opacity); vec3 outgoingLight, N = normalize(vN);
#ifdef DOUBLE_SIDED
  if (!gl_FrontFacing) N = -N;
#endif
#if defined(GHOST)
  float rimK = 1.0 - abs(dot(normalize(cameraPosition - vP), N)); outgoingLight = diffuseColor.rgb * (0.35 + 0.8 * rimK); diffuseColor.a = opacity * (0.5 + 0.7 * rimK + 0.08 * sin(uTime * 4.0));
#elif LEVEL == 0
#if defined(USE_MAP) && defined(CELL)
  diffuseColor *= texture2D(map, vPrint);
#elif defined(USE_MAP)
  if (vPlane.x > 0.5) diffuseColor *= texture2D(map, vPrint); else diffuseColor.rgb *= texture(uSurface, vec3(vScan, floor(vFx.x + 0.01))).rgb * 2.0;
#elif !defined(GLASS)
  diffuseColor.rgb *= texture(uSurface, vec3(vScan, floor(vFx.x + 0.01))).rgb * 2.0;
#endif
  outgoingLight = diffuseColor.rgb * vLit.rgb;
#ifdef GLASS
  outgoingLight = diffuseColor.rgb * 0.05 + 0.012; diffuseColor.a = opacity + 0.02;
#endif
#else
#ifdef USE_MAP
  diffuseColor *= texture2D(map, vPrint);
#endif
  float rough = vFx.z;
#ifndef GLASS
  vec2 tuv = vPlane.x < 0.5 ? vObj.zy : vPlane.x < 1.5 ? vObj.xz : vObj.xy; if (vPlane.y > 0.5) tuv = tuv.yx;
  vec3 at = vec3(tuv, floor(vFx.x + 0.01)), lay = uLayer[int(vFx.x + 0.01)]; diffuseColor.rgb *= texture(uSurface, at).rgb * 2.0;
#if LEVEL == 2
  vec3 bump = texture(uSurfaceN, at).rgb; rough += (bump.b - lay.y) * 0.9;
  { vec2 tx = dFdx(tuv), ty = dFdy(tuv); vec3 a = cross(dFdy(vP), N), b = cross(N, dFdx(vP)), T = a * tx.x + b * ty.x, B = a * tx.y + b * ty.y; float m = max(dot(T, T), dot(B, B)); if (m > 0.0) { vec2 h = (bump.rg * 2.0 - 1.0) * lay.z; N = normalize(N + (T * h.x + B * h.y) * inversesqrt(m)); } }
#endif
#endif
#ifndef GLASS
  outgoingLight = roomLight(vP, N, diffuseColor.rgb, vFx.y, clamp(rough, 0.06, 1.0));
#else
  float edge = pow(1.0 - abs(dot(normalize(cameraPosition - vP), N)), 4.0); vec3 shine = min(roomLight(vP, N, vec3(0.0), 0.0, clamp(rough, 0.06, 1.0)), vec3(1.5)) * 0.6; outgoingLight = diffuseColor.rgb * 0.05 + shine; diffuseColor.a = clamp(opacity + edge * 0.35 + max(shine.r, max(shine.g, shine.b)) * 0.5, 0.0, 0.85);
#endif
#endif
  outgoingLight = mix(outgoingLight, diffuseColor.rgb * max(1.0, vFx.w), clamp(vFx.w, 0.0, 1.0));
${FINISH}
}`;

function patch(shader) { Object.assign(shader.uniforms, shared, this.userData.uniforms); shader.vertexShader = VERTEX; shader.fragmentShader = FRAGMENT; }

export function surface({map = null, cell = false, glass = false, ghost = false, bob = false, inShelf = false, furniture = false, uniforms = {}, ...o} = {}) {
  const m = new THREE.MeshStandardMaterial({vertexColors: true, map, ...o});
  m.defines = {...m.defines, ...(cell && {CELL: ''}), ...(glass && {GLASS: ''}), ...(ghost && {GHOST: ''}), ...(bob && {BOB: ''}), ...(inShelf && {AO_K: '0.35', SHELF: '1.9'}), ...(furniture && {AO_K: '0.7', SHELF: '0.35'})};
  if (glass) { m.transparent = true; m.depthWrite = false; m.opacity = o.opacity ?? 0.05; }
  if (ghost) { m.transparent = true; m.depthWrite = false; }
  m.userData.uniforms = uniforms;
  m.onBeforeCompile = patch;
  return register(m);
}

// Camera-facing or flat textured quads: glows, contact shadows, speech bubbles, dust in the air.
//   aPos xyz + size, aCell atlas rect, aCol rgb + alpha, aMode 0 = faces camera, 1 = lies on the floor (aspect in aMode.y, turn in aMode.z)
export function spriteMaterial(map, additive) {
  return new THREE.ShaderMaterial({
    uniforms: {map: {value: map}, uEncode: shared.uEncode}, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
    vertexShader: `attribute vec4 aPos; attribute vec4 aCell; attribute vec4 aCol; attribute vec3 aMode; varying vec2 vUv; varying vec4 vCol;
void main() {
  vUv = aCell.xy + uv * aCell.zw; vCol = aCol;
  vec2 q = position.xy * aPos.w * vec2(aMode.y, 1.0);
  vec4 mv;
  if (aMode.x > 0.5) { float c = cos(aMode.z), s = sin(aMode.z); mv = viewMatrix * vec4(aPos.xyz + vec3(q.x * c + q.y * s, 0.0, -q.x * s + q.y * c), 1.0); }
  else { mv = viewMatrix * vec4(aPos.xyz, 1.0); mv.xy += q; }
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: `uniform sampler2D map; uniform float uEncode; varying vec2 vUv; varying vec4 vCol;
void main() {
  vec4 t = texture2D(map, vUv) * vCol; if (t.a < 0.004) discard;
  gl_FragColor = t;
  #include <colorspace_fragment>
  if (uEncode > 0.5) gl_FragColor = sRGBTransferOETF(gl_FragColor);
}`,
  });
}
