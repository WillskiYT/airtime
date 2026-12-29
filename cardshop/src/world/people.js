// The people in the shop: realistic adults, animated from motion capture.
// All motion is worked out here in plain arrays (clip sampling, blending, arm placement, head turns) and written to one
// bone texture. The graphics card does the skinning, so everyone wearing the same body shares a draw call.
// Source models and motion: Microsoft Rocketbox (MIT), packed by tools/people.mjs. See assets/LICENSES.md.
import * as THREE from 'three';
import {CROWD} from './light.js';
import {Geo, compose} from './build.js';
import {Stream} from './pool.js';
import {surface, shared, register, ROOM_CORNER, ROOM_PIXEL, FINISH} from './material.js';

const ROWS = 48, FAR = 7.5;
// Which body each hired person has. Everyone else is drawn from the whole cast, least-used first.
const STAFF = {pim: 'm17', bosk: 'm11', ilsabet: 'f13', fennimo: 'm09', dot7: 'f08', oriel: 'f09', sunniva: 'f14', marrow: 'm03'};
const hashOf = (v) => { let h = 2166136261; for (const c of String(v)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Small quaternion kit on flat arrays: [x, y, z, w] at an offset.
const qmul = (o, i, a, j, b, k) => {
  const ax = a[j], ay = a[j + 1], az = a[j + 2], aw = a[j + 3], bx = b[k], by = b[k + 1], bz = b[k + 2], bw = b[k + 3];
  o[i] = aw * bx + ax * bw + ay * bz - az * by; o[i + 1] = aw * by - ax * bz + ay * bw + az * bx; o[i + 2] = aw * bz + ax * by - ay * bx + az * bw; o[i + 3] = aw * bw - ax * bx - ay * by - az * bz;
};
const qrot = (o, i, q, j, x, y, z) => {
  const a = q[j], b = q[j + 1], c = q[j + 2], w = q[j + 3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x);
  o[i] = x + w * tx + b * tz - c * ty; o[i + 1] = y + w * ty + c * tx - a * tz; o[i + 2] = z + w * tz + a * ty - b * tx;
};
const arc = (a, b) => {                                                       // shortest turn from direction a to direction b
  const d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2], x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0], w = 1 + d;
  if (w < 1e-4) return [0, 1, 0, 0];
  const l = Math.hypot(x, y, z, w); return [x / l, y / l, z / l, w / l];
};
const unit = (v) => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

// ---- Loading ------------------------------------------------------------------------------------------------
export function openPeople(json, buffer) {
  const at = (T, [o, n]) => new T(buffer, o, n), B = json.bones.length, P = {...json, B, index: Object.fromEntries(json.bones.map((n, i) => [n, i])), images: {}, textures: {}};
  for (const c of Object.values(P.clips)) { c.q = at(Int16Array, c.rot); c.p = at(Float32Array, c.move); }
  for (const a of Object.values(P.avatars)) {
    a.T = new Float32Array(B * 3); a.R = new Float32Array(B * 4); a.W = new Float32Array(B * 4); a.O = new Float32Array(B * 3);     // rest: local offset and turn, world turn and place
    for (let i = 0; i < B; i++) { a.T.set(a.rest.slice(i * 7, i * 7 + 3), i * 3); a.R.set(a.rest.slice(i * 7 + 3, i * 7 + 7), i * 4); }
    const v = [0, 0, 0];
    for (let i = 0; i < B; i++) { const p = P.parent[i]; if (p < 0) { a.W.set(a.R.subarray(0, 4), 0); a.O.set(a.T.subarray(0, 3), 0); } else { qmul(a.W, i * 4, a.W, p * 4, a.R, i * 4); qrot(v, 0, a.W, p * 4, a.T[i * 3], a.T[i * 3 + 1], a.T[i * 3 + 2]); for (let k = 0; k < 3; k++) a.O[i * 3 + k] = a.O[p * 3 + k] + v[k]; } }
    a.attrs = {position: new THREE.BufferAttribute(at(Int16Array, a.pos), 4, true), normal: new THREE.BufferAttribute(at(Int8Array, a.nor), 4, true), uv: new THREE.BufferAttribute(at(Uint16Array, a.uv), 2, true), skinJ: new THREE.BufferAttribute(at(Uint8Array, a.joint), 4), skinW: new THREE.BufferAttribute(at(Uint8Array, a.weight), 4, true)};
    a.near = new THREE.BufferAttribute(at(Uint16Array, a.near), 1); a.far = new THREE.BufferAttribute(at(Uint16Array, a.far), 1); a.apron = new THREE.BufferAttribute(at(Uint16Array, a.apron), 1);
  }
  return P;
}

const SKIN = `
attribute vec4 skinJ, skinW; attribute vec2 aRow; uniform highp sampler2D uBones;
mat3x4 bone3(float j) { int x = int(j + 0.5) * 3, y = int(aRow.x + 0.5); return mat3x4(texelFetch(uBones, ivec2(x, y), 0), texelFetch(uBones, ivec2(x + 1, y), 0), texelFetch(uBones, ivec2(x + 2, y), 0)); }
mat3x4 bones4() { return bone3(skinJ.x) * skinW.x + bone3(skinJ.y) * skinW.y + bone3(skinJ.z) * skinW.z + bone3(skinJ.w) * skinW.w; }`;
const PLACE = 'mat3x4 bm = bones4(); vec4 rest = vec4(position.xyz * 1.1 + vec3(0.0, 1.0, 0.0), 1.0); vec3 skinned = rest * bm;';

function skinMaterial(uBones, map, detail) {
  const m = new THREE.MeshStandardMaterial({map, roughness: 0.8, metalness: 0, alphaTest: 0.4});
  m.alphaToCoverage = true; m.defines = {...m.defines, AO_K: '0.55'};
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, {uBones, uDetailMap: {value: detail}});
    s.vertexShader = `
#include <common>
${SKIN}
varying vec3 vP, vN; varying vec2 vPrint, vDust;
#if LEVEL == 0
${ROOM_CORNER}
varying vec3 vLit;
#endif
void main() { ${PLACE} vP = (modelMatrix * vec4(skinned, 1.0)).xyz; vN = normalize(mat3(modelMatrix) * (vec4(normal.xyz, 0.0) * bm)); vPrint = uv; vDust = vec2(aRow.y, rest.y); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
#if LEVEL == 0
  vLit = cornerLight(vP, vN).rgb * RECIPROCAL_PI;
#endif
}`;
    s.fragmentShader = `
#include <common>
uniform sampler2D map, uDetailMap; uniform vec3 diffuse; uniform float opacity; varying vec3 vP, vN; varying vec2 vPrint, vDust;
#if LEVEL == 0
uniform float uEncode; varying vec3 vLit;
#else
${ROOM_PIXEL}
#endif
void main() {
  vec4 diffuseColor = texture2D(map, vPrint);
#if LEVEL == 2 && defined(ALPHA_TO_COVERAGE)
  diffuseColor.a = smoothstep(0.4, 0.4 + fwidth(diffuseColor.a), diffuseColor.a); if (diffuseColor.a == 0.0) discard;
#else
  if (diffuseColor.a < 0.4) discard; diffuseColor.a = 1.0;
#endif
  vec3 outgoingLight; float grime = vDust.x * (0.35 + 0.65 * smoothstep(1.3, 0.1, vDust.y));
#if LEVEL == 0
  outgoingLight = mix(diffuseColor.rgb, vec3(0.34, 0.32, 0.30), min(grime * 0.6, 0.8)) * vLit;
#else
  vec3 N = normalize(vN), det = texture2D(uDetailMap, vPrint).rgb; grime *= 0.6 + 0.4 * det.r; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.32, 0.30), clamp(grime * 0.75, 0.0, 0.8));
  { vec2 dx = dFdx(vPrint), dy = dFdy(vPrint); vec3 a = cross(dFdy(vP), N), b = cross(N, dFdx(vP)), T = a * dx.x + b * dy.x, B = a * dx.y + b * dy.y; float k = max(dot(T, T), dot(B, B)); if (k > 0.0) { vec2 h = det.rg * 2.0 - 1.0; N = normalize(N + (T * h.x - B * h.y) * inversesqrt(k) * 0.9); } }
  outgoingLight = roomLight(vP, N, diffuseColor.rgb, 0.0, mix(det.b, 1.0, clamp(grime, 0.0, 1.0)));
  if (vPrint.x > 0.5714 && vPrint.y < 0.75) outgoingLight += diffuseColor.rgb * vec3(0.085, 0.036, 0.022);      // light creeps round skin
#endif
${FINISH}
}`;
  };
  return register(m);
}
const shadowMaterial = (uBones) => new THREE.ShaderMaterial({side: THREE.DoubleSide, uniforms: {uBones}, vertexShader: `${SKIN}\nvoid main() { ${PLACE} gl_Position = projectionMatrix * viewMatrix * vec4(skinned, 1.0); }`, fragmentShader: 'void main() { gl_FragColor = vec4(1.0); }'});

// ---- What people do ------------------------------------------------------------------------------------------
const STAND = ['idle', 'breathe', 'idle', 'look'], still = {walk: 'idle', fast: 'idle', stroll: 'idle'};
function clipFor(p, v, t) {
  const turn = (list, every) => list[(Math.floor(t / every + v.seedf * 7) + (v.h32 >>> 4)) % list.length];
  switch (p.anim) {
    case 'browse': return turn(['look', 'think', 'look'], 7);
    case 'reach': return 'hand';
    case 'pay': return turn(['breathe', 'idle'], 8);
    case 'queue': return p.patience < 0.45 ? 'wait' : turn(['wait', 'phone', 'idle'], 11);
    case 'sit': return 'sit'; case 'play': return 'play';
    case 'cheer': return v.h32 & 1 ? 'cheer' : 'clap'; case 'sad': return 'sad'; case 'scan': return 'work';
    default: return turn(STAND, 9);
  }
}

export function createCrowd(parent, data, {maxAniso = 4} = {}) {
  const cast = data ? Object.keys(data.avatars) : [], views = new Map(), props = {};
  const B = data?.B || 1, tex = new THREE.DataTexture(new Float32Array(B * 3 * ROWS * 4), B * 3, ROWS, THREE.RGBAFormat, THREE.FloatType), uBones = {value: tex}; tex.needsUpdate = true;
  const bodies = {}, castMat = shadowMaterial(uBones), prop = (k, geo, mat, cap = 16) => (props[k] = new Stream(parent, geo, mat, {cap, name: `prop:${k}`}));
  const solid = surface({inShelf: true}), mk = (fn) => { const g = new Geo(); fn(g); return g.build(); };
  // Things in hands. Each is modelled in the hand's own space: +x runs along the fingers.
  prop('phone', mk((g) => { g.box(0.145, 0.072, 0.009, {mid: true, r: 0.003, m: 'gloss'}); g.quad(0.13, 0.064, {z: 0.0052, c: '#9fb7d8', glow: 0.55}); }), solid);
  prop('card', mk((g) => { g.box(0.086, 0.054, 0.0009, {mid: true, r: 0.0003, m: 'plastic', c: '#22344a'}); g.box(0.012, 0.009, 0.0012, {mid: true, x: -0.026, y: 0.004, r: 0, m: 'brass'}); }), solid);
  prop('chips', mk((g) => { for (let i = 0; i < 3; i++) g.within({x: 0.02, y: 0.01, z: i * 0.004, rz: (i - 1) * 0.38}, () => { g.box(0.092, 0.07, 0.0036, {mid: true, x: 0.03, r: 0.0008, m: 'plastic', c: ['#26527a', '#2f6a48', '#8b2d26'][i]}); g.box(0.07, 0.048, 0.0038, {mid: true, x: 0.03, r: 0.0006, m: 'plastic', c: '#d9d5c8'}); }); for (let i = 0; i < 2; i++) g.cyl(0.03, 0.03, 0.0038, {x: (i % 2) * 0.018 - 0.02, y: -0.03, z: 0.012 + i * 0.004, rx: Math.PI / 2, seg: 18, r: 0.0008, m: 'plastic', c: ['#8b2d26', '#26527a', '#2f6a48', '#8d8f92'][i]}); }), solid);
  prop('bag', mk((g) => { g.box(0.24, 0.27, 0.1, {y: -0.36, r: 0.002, m: 'card', c: '#b39468'}); g.box(0.13, 0.05, 0.001, {y: -0.26, z: 0.0508, r: 0, c: '#25272b', m: 'paper'}); for (const z of [-0.035, 0.035]) g.tube([[-0.05, -0.09, z], [-0.045, -0.02, z * 0.4], [0.045, -0.02, z * 0.4], [0.05, -0.09, z]], 0.0028, {seg: 10, tubeSeg: 4, m: 'card', c: '#8a6b45'}); }), solid);
  prop('hand', mk((g) => { for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.17; g.box(0.05, 0.072, 0.0008, {mid: true, x: Math.sin(a) * 0.075, y: Math.cos(a) * 0.075 - 0.05, z: i * 0.0014, rz: -a, r: 0, m: 'paper', c: '#26334d'}); } }), solid);
  prop('broom', mk((g) => { g.cyl(0.0115, 0.0115, 1.28, {y: 0.16, seg: 8, r: 0, m: 'oak'}); g.box(0.34, 0.05, 0.055, {y: 0.115, r: 0.008, m: 'steel'}); g.box(0.33, 0.115, 0.05, {y: 0, r: 0.004, m: 'rubber', c: '#3a3630'}); }), solid);
  prop('gun', mk((g) => { g.box(0.09, 0.036, 0.05, {mid: true, x: 0.09, y: 0.035, r: 0.008, m: 'matte'}); g.box(0.03, 0.1, 0.032, {mid: true, x: 0.075, y: -0.02, r: 0.007, m: 'plastic'}); g.box(0.002, 0.024, 0.036, {mid: true, x: 0.136, y: 0.035, r: 0, c: '#c23a2e', m: 'gloss', glow: 0.5}); }), solid);
  // Shape used when the people file is missing: a plain fitting-room dummy, so the shop still works.
  const dummy = data ? null : new Stream(parent, mk((g) => {
    g.lathe([[0.1, 0.05], [0.11, 0.45], [0.16, 0.9], [0.15, 1.05], [0.2, 1.35], [0.12, 1.48], [0.055, 1.52], [0.055, 1.58]], 16, {m: 'felt', c: '#5a5d63', sz: 0.7, crease: 3}); g.ball(0.105, {y: 1.68, sy: 1.25, m: 'paint', c: '#a9a298', seg: 14, rows: 10}); g.cyl(0.17, 0.17, 0.03, {m: 'steel'});
  }), solid, {cap: 32, name: 'dummies'});

  function bodyOf(id) {
    let b = bodies[id]; if (b) return b;
    const a = data.avatars[id], im = data.images[id] || {}, mt = (img, srgb) => { const t = img ? new THREE.Texture(img) : new THREE.DataTexture(new Uint8Array(srgb ? [120, 110, 104, 255] : [128, 128, 210, 255]), 1, 1); t.flipY = false; t.anisotropy = maxAniso; t.generateMipmaps = !!img; if (img) { t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; } if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
    const maps = (data.textures[id] ||= [mt(im.color, true), mt(im.normal, false)]), mat = skinMaterial(uBones, ...maps);
    const mesh = (index, m, layer) => {
      const g = new THREE.InstancedBufferGeometry(); for (const k in a.attrs) g.setAttribute(k, a.attrs[k]); g.setIndex(index); g.instanceCount = 0;
      const row = new THREE.InstancedBufferAttribute(new Float32Array(ROWS * 2), 2); row.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aRow', row);
      const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.visible = false; o.name = `body:${id}`; if (layer) o.layers.set(layer); parent.add(o);
      return {o, g, row, n: 0};
    };
    return bodies[id] = {near: mesh(a.near, mat), far: mesh(a.far, mat), apron: mesh(a.apron, mat), cast: mesh(a.far, castMat, CROWD)};
  }
  const put = (m, row, dust) => { m.row.setXY(m.n++, row, dust); };

  function derive(p) {
    const h = hashOf(p.look?.seed ?? p.id), crew = p.kind === 'crew' || p.kind === 'staff', used = {};
    for (const v of views.values()) used[v.body] = (used[v.body] || 0) + 1;
    let body = crew && STAFF[p.id];
    if (!body && p.kind === 'mate') body = cast[h % cast.length];              // friends look the same on every screen
    if (!body) { const low = Math.min(...cast.map((c) => used[c] || 0)), free = cast.filter((c) => (used[c] || 0) === low); body = free[h % free.length]; }
    return {h32: h, crew, body, g: body?.[0] || 'm', seedf: (h % 1000) / 1000, scale: 1 + Math.max(-0.035, Math.min(0.035, ((p.look?.scale || 1) - 1) * 0.35)), layers: [], qw: new Float32Array(B * 4), pw: new Float32Array(B * 3)};
  }
  const Q = new Float32Array(B * 4), tmp = new Float32Array(4), vec = [0, 0, 0], root = [0, 0, 0];
  const sphere = new THREE.Sphere(new THREE.Vector3(), 1.15), frustum = new THREE.Frustum(), pv = new THREE.Matrix4(), M4 = new THREE.Matrix4(), M5 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), V4 = new THREE.Vector3(), S4 = new THREE.Vector3();
  let frame = 0, row = 0, eye = null;

  // Blend every active clip into Q (local turns) and root (hip position).
  function sample(v, a) {
    let total = 0; Q.fill(0); root[0] = root[1] = root[2] = 0;
    for (const l of v.layers) {
      const c = data.clips[l.id], f = (((l.t / c.seconds) % 1) + 1) % 1 * c.frames, i = Math.floor(f) % c.frames, j = (i + 1) % c.frames, k = f - Math.floor(f), w = l.w, A = i * B * 4, C = j * B * 4, q = c.q;
      for (let b = 0; b < B * 4; b += 4) {
        let s = q[A + b] * q[C + b] + q[A + b + 1] * q[C + b + 1] + q[A + b + 2] * q[C + b + 2] + q[A + b + 3] * q[C + b + 3] < 0 ? -k : k;
        const x = q[A + b] * (1 - k) + q[C + b] * s, y = q[A + b + 1] * (1 - k) + q[C + b + 1] * s, z = q[A + b + 2] * (1 - k) + q[C + b + 2] * s, u = q[A + b + 3] * (1 - k) + q[C + b + 3] * s;
        s = Q[b] * x + Q[b + 1] * y + Q[b + 2] * z + Q[b + 3] * u < 0 ? -w : w; Q[b] += x * s; Q[b + 1] += y * s; Q[b + 2] += z * s; Q[b + 3] += u * s;
      }
      const r = a.leg / c.leg; for (let e = 0; e < 3; e++) root[e] += (c.p[i * 3 + e] * (1 - k) + c.p[j * 3 + e] * k) * (e === 1 ? r : c.stride ? r : 1) * w;
      total += w;
    }
    for (let b = 0; b < B * 4; b += 4) { const l = 1 / (Math.hypot(Q[b], Q[b + 1], Q[b + 2], Q[b + 3]) || 1); for (let e = 0; e < 4; e++) Q[b + e] *= l; }
    for (let e = 0; e < 3; e++) root[e] /= total || 1;
  }
  const spin = (y, x = 0) => { const a = Math.sin(y / 2), b = Math.cos(y / 2), c = Math.sin(x / 2), d = Math.cos(x / 2); tmp[0] = b * c; tmp[1] = a * d; tmp[2] = -a * c; tmp[3] = b * d; return tmp; };
  function chain(v, a, from, extra) {                                          // local turns to world turns and places, for bones from..end
    const {qw, pw} = v, P = data.parent;
    for (let i = from; i < B; i++) {
      const p = P[i]; if (extra && !extra.has(i)) continue;
      if (p < 0) { qw.set(Q.subarray(0, 4), 0); pw.set(root, 0); continue; }
      qmul(qw, i * 4, qw, p * 4, Q, i * 4); qrot(vec, 0, qw, p * 4, a.T[i * 3], a.T[i * 3 + 1], a.T[i * 3 + 2]);
      for (let e = 0; e < 3; e++) pw[i * 3 + e] = pw[p * 3 + e] + vec[e];
    }
  }
  const idx = data?.index || {}, below = {};
  if (data) for (const s of ['L', 'R']) { const set = new Set([idx[`${s} Hand`]]); data.parent.forEach((p, i) => { if (set.has(p)) set.add(i); }); set.delete(idx[`${s} Hand`]); below[s] = set; }
  const at = (v, i) => [v.pw[i * 3], v.pw[i * 3 + 1], v.pw[i * 3 + 2]];
  // Put a hand where it has to be: two-bone arm with the elbow pushed towards `pole`, palm turned by `aim`.
  function reachTo(v, a, side, goal, pole, k, aim) {
    const u = idx[`${side} UpperArm`], f = idx[`${side} Forearm`], h = idx[`${side} Hand`], S = at(v, u), E = at(v, f), H = at(v, h), T = goal.map((g, i) => H[i] + (g - H[i]) * k);
    const l1 = Math.hypot(E[0] - S[0], E[1] - S[1], E[2] - S[2]), l2 = Math.hypot(H[0] - E[0], H[1] - E[1], H[2] - E[2]), D = [T[0] - S[0], T[1] - S[1], T[2] - S[2]], d = Math.max(0.06, Math.min(l1 + l2 - 0.004, Math.hypot(...D))), n = unit(D);
    const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d), out = Math.sqrt(Math.max(0, l1 * l1 - along * along)), pd = pole[0] * n[0] + pole[1] * n[1] + pole[2] * n[2], side3 = unit(pole.map((x, i) => x - n[i] * pd));
    const E2 = [0, 1, 2].map((i) => S[i] + n[i] * along + side3[i] * out), H2 = [0, 1, 2].map((i) => S[i] + n[i] * d);
    const du = arc(unit(E.map((x, i) => x - S[i])), unit(E2.map((x, i) => x - S[i]))), df = arc(unit(H.map((x, i) => x - E[i])), unit(H2.map((x, i) => x - E2[i])));
    qmul(tmp, 0, du, 0, v.qw, u * 4); v.qw.set(tmp, u * 4); qmul(tmp, 0, df, 0, v.qw, f * 4); v.qw.set(tmp, f * 4);
    v.pw.set(E2, f * 3); v.pw.set(H2, h * 3);
    if (aim) { const q = v.qw.subarray(h * 4, h * 4 + 4), s = q[0] * aim[0] + q[1] * aim[1] + q[2] * aim[2] + q[3] * aim[3] < 0 ? -k : k; let l = 0; for (let e = 0; e < 4; e++) { q[e] = q[e] * (1 - k) + aim[e] * s; l += q[e] * q[e]; } l = Math.sqrt(l); for (let e = 0; e < 4; e++) q[e] /= l; } else { qmul(tmp, 0, df, 0, v.qw, h * 4); v.qw.set(tmp, h * 4); }
    chain(v, a, h + 1, below[side]);
  }
  // Matrix of a hand in the world, for whatever it is holding.
  function handMatrix(v, side, out) {
    const h = idx[`${side} Hand`] * 4; Q4.set(v.qw[h], v.qw[h + 1], v.qw[h + 2], v.qw[h + 3]); V4.fromArray(v.pw, h / 4 * 3); return out.compose(V4, Q4, S4.set(1, 1, 1)).premultiply(M5.compose(V4.set(v.x, v.y, v.z), Q4.setFromAxisAngle(S4.set(0, 1, 0), v.h), S4.set(v.scale, v.scale, v.scale)));
  }
  // Palms: +x fingers forward, thumbs up, palms facing in.
  const palm = (x, y, z) => { const c = [y[1] * x[2] - y[2] * x[1], y[2] * x[0] - y[0] * x[2], y[0] * x[1] - y[1] * x[0]].map((e) => -e); return Q4.setFromRotationMatrix(M4.makeBasis(V4.set(...x), S4.set(...y), new THREE.Vector3(...(z || c)))).toArray(); };
  const HOLD = data ? {L: palm([0, 0, 1], [1, 0, 0]), R: palm([0, 0, 1], [-1, 0, 0])} : {};

  const PALM_UP = data ? palm([0.12, 0.05, 1], [-0.75, 0.55, 0]) : null;

  // seat: {x, y, z, heading} overrides the simulation position while seated.
  function draw(p, dt, t, seat, give = null) {
    let v = views.get(p.id);
    if (!v) views.set(p.id, v = {x: p.x, y: 0, z: p.z, h: p.heading || 0, speed: 0, phase: 0, look: 0, arms: 0, ...derive(p)});
    v.seen = frame; v.bag = (p.bag?.length || 0) > 0;
    const tx = seat ? seat.x : p.x, tz = seat ? seat.z : p.z, dx = tx - v.x, dz = tz - v.z, dist = Math.hypot(dx, dz), ease = 1 - Math.exp(-18 * dt);
    if (dist > 2.5) { v.x = tx; v.z = tz; } else { v.x += dx * ease; v.z += dz * ease; }
    const walked = Math.min(dist, 2.5) * ease; if (dt > 0) v.speed += (walked / dt - v.speed) * (1 - Math.exp(-12 * dt));
    let dh = (seat ? seat.heading : p.heading || 0) - v.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); v.h += dh * (1 - Math.exp(-(v.speed > 0.2 ? 8 : 5) * dt));
    v.y += ((seat ? seat.y : 0) - v.y) * (1 - Math.exp(-10 * dt));
    if (!data) { dummy.push(M4.compose(V4.set(v.x, v.y, v.z), Q4.setFromAxisAngle(S4.set(0, 1, 0), v.h), S4.set(1, 1, 1)), [1, 1, 1]); return v; }

    const a = data.avatars[v.body], moving = v.speed > 0.15 && !seat;
    let want = moving ? (v.speed > 1.42 ? 'fast' : v.speed > 0.95 ? 'walk' : 'stroll') : clipFor(p, v, t);
    if (!moving && (p.anim === 'carry' || p.anim === 'clean')) want = 'idle';
    if (still[want] && !moving) want = still[want];
    const cur = v.layers[0]?.name; if (moving && cur !== want && still[cur] && Math.abs(v.speed - {fast: 1.42, walk: v.speed > 1.2 ? 1.42 : 0.95, stroll: 0.95}[want]) < 0.12) want = cur;       // do not flutter between two gaits
    if (cur !== want) {
      const old = v.layers.find((l) => l.name === want), gait = still[want] && v.layers.find((l) => still[l.name]), id = `${v.g}_${want}`, c = data.clips[id];
      v.layers = [old || {name: want, id, t: gait ? gait.t / data.clips[gait.id].seconds * c.seconds : c.stride ? 0 : ['hand', 'cheer', 'clap'].includes(want) ? 0 : v.seedf * c.seconds, w: v.layers.length ? 0 : 1}, ...v.layers.filter((l) => l !== old)].slice(0, 3);
    }
    const kk = dt / (want === 'sit' || want === 'play' ? 0.5 : 0.28); let rest = 0;
    v.layers.forEach((l, i) => { const c = data.clips[l.id]; l.w = i ? Math.max(0, l.w - kk) : Math.min(1, l.w + kk); if (i) rest += l.w; l.t += c.stride ? walked / (c.stride * a.leg / c.leg * v.scale) * c.seconds : dt * (0.94 + v.seedf * 0.12); });      // steps follow the distance covered, so feet never slide
    if (rest === 0) v.layers.length = 1; else v.layers = v.layers.filter((l, i) => !i || l.w > 0);

    v.dist = eye ? Math.hypot(eye.x - v.x, eye.z - v.z) : 5;
    sphere.center.set(v.x, 0.9, v.z); v.shown = !eye || frustum.intersectsSphere(sphere);
    if (!v.shown && Math.hypot(v.x - (eye?.x || 0), v.z - (eye?.z || 0)) > 9) return v;       // nobody will see this one, or their shadow
    sample(v, a);
    // Glance at the player when they are close by.
    let yaw = 0, tip = 0; if (eye && !moving && v.dist < 3.2 && !['sad', 'browse'].includes(p.anim)) { let y = Math.atan2(eye.x - v.x, eye.z - v.z) - v.h; y = Math.atan2(Math.sin(y), Math.cos(y)); if (Math.abs(y) < 1.7 && (p.anim === 'pay' || p.anim === 'queue' || Math.sin(t * 0.7 + v.seedf * 20) > -0.2)) { yaw = Math.max(-0.95, Math.min(0.95, y)); tip = Math.max(-0.25, Math.min(0.3, (1.62 * v.scale - eye.y) / Math.max(1, v.dist))); } }
    v.look += (yaw - v.look) * (1 - Math.exp(-5 * dt)); v.tip = (v.tip || 0) + (tip - (v.tip || 0)) * (1 - Math.exp(-5 * dt));
    chain(v, a, 0);
    if (Math.abs(v.look) > 0.01) { for (const [b, k] of [['Neck', 0.35], ['Head', 0.6]]) { const i = idx[b]; spin(v.look * k, v.tip * k); const q = Float32Array.from(tmp); qmul(tmp, 0, q, 0, v.qw, i * 4); v.qw.set(tmp, i * 4); if (b === 'Neck') { qmul(v.qw, idx.Head * 4, v.qw, i * 4, Q, idx.Head * 4); qrot(vec, 0, v.qw, i * 4, a.T[idx.Head * 3], a.T[idx.Head * 3 + 1], a.T[idx.Head * 3 + 2]); for (let e = 0; e < 3; e++) v.pw[idx.Head * 3 + e] = v.pw[i * 3 + e] + vec[e]; } } chain(v, a, idx.LEye, new Set([idx.LEye, idx.REye, idx.LEyeBlinkTop, idx.REyeBlinkTop])); }
    // Arms that have a job.
    const job = p.anim === 'carry' ? 'carry' : p.anim === 'clean' ? 'clean' : p.anim === 'reach' ? 'reach' : give && !seat && !moving ? 'give' : v.bag && !seat && p.anim !== 'pay' ? 'bag' : null;
    if (job) v.job = job; v.arms += ((job ? 1 : 0) - v.arms) * (1 - Math.exp(-9 * dt));
    v.box = null; v.broom = null;
    if (v.arms > 0.02 && v.job) {
      const k = v.arms, hip = v.pw[1], chest = at(v, idx.Spine2);
      if (v.job === 'carry') { const y = hip + 0.2, z = chest[2] + 0.36; for (const [s, sx] of [['L', 1], ['R', -1]]) reachTo(v, a, s, [chest[0] + sx * 0.262, y - 0.06, z - 0.03], [sx * 0.7, -0.8, -0.35], k, HOLD[s]); v.box = {x: chest[0], y: y - 0.2, z}; }
      else if (v.job === 'clean') { const w = Math.sin(t * 2.6 + v.seedf * 9), px = 0.1 + w * 0.17, pz = 0.62 + Math.cos(t * 2.6 + v.seedf * 9) * 0.05, foot = [px, 0.0, pz], topP = [-0.14 + w * 0.03, 1.32, 0.2], on = (q) => foot.map((f, i) => f + (topP[i] - f) * q); reachTo(v, a, 'R', on(0.93), [-0.8, -0.5, -0.2], k); reachTo(v, a, 'L', on(0.62), [0.8, -0.6, -0.1], k); v.broom = {foot, top: topP}; }
      else if (v.job === 'reach') { const s = at(v, idx['R UpperArm']); reachTo(v, a, 'R', [s[0] + 0.1, s[1] - 0.12 + Math.sin(t * 1.7 + v.seedf * 9) * 0.05, s[2] + 0.5], [-0.7, -0.7, 0], k * 0.9); }
      else if (v.job === 'give') { const s = at(v, idx['R UpperArm']); reachTo(v, a, 'R', [s[0] * 0.35, 1.13, s[2] + 0.43 + Math.sin(t * 1.3 + v.seedf * 9) * 0.008], [-0.5, -0.9, -0.1], k, PALM_UP); }
      else if (v.job === 'bag') { const s = at(v, idx['L UpperArm']); reachTo(v, a, 'L', [s[0] + 0.07, hip - 0.12, s[2] + 0.03 + (moving ? Math.sin(v.layers[0].t / data.clips[v.layers[0].id].seconds * Math.PI * 2) * 0.05 : 0)], [0.5, 0, -0.9], k * 0.92); }
    }

    // Write the skinning matrices, in world space.
    const out = tex.image.data, base = row * B * 12, ch = Math.cos(v.h), sh = Math.sin(v.h), s = v.scale; v.row = row++;
    if (v.row >= ROWS) return v;
    for (let i = 0; i < B; i++) {
      const W = a.W, w = i * 4; tmp[0] = -W[w]; tmp[1] = -W[w + 1]; tmp[2] = -W[w + 2]; tmp[3] = W[w + 3]; const q = [0, 0, 0, 0]; qmul(q, 0, v.qw, w, tmp, 0);
      qrot(vec, 0, q, 0, a.O[i * 3], a.O[i * 3 + 1], a.O[i * 3 + 2]); const tx3 = v.pw[i * 3] - vec[0], ty = v.pw[i * 3 + 1] - vec[1], tz3 = v.pw[i * 3 + 2] - vec[2], [x, y, z, u] = q;
      const m00 = 1 - 2 * (y * y + z * z), m01 = 2 * (x * y - z * u), m02 = 2 * (x * z + y * u), m10 = 2 * (x * y + z * u), m11 = 1 - 2 * (x * x + z * z), m12 = 2 * (y * z - x * u), m20 = 2 * (x * z - y * u), m21 = 2 * (y * z + x * u), m22 = 1 - 2 * (x * x + y * y), o = base + i * 12;
      out[o] = s * (ch * m00 + sh * m20); out[o + 1] = s * (ch * m01 + sh * m21); out[o + 2] = s * (ch * m02 + sh * m22); out[o + 3] = s * (ch * tx3 + sh * tz3) + v.x;
      out[o + 4] = s * m10; out[o + 5] = s * m11; out[o + 6] = s * m12; out[o + 7] = s * ty + v.y;
      out[o + 8] = s * (ch * m20 - sh * m00); out[o + 9] = s * (ch * m21 - sh * m01); out[o + 10] = s * (ch * m22 - sh * m02); out[o + 11] = s * (ch * tz3 - sh * tx3) + v.z;
    }
    const b = bodyOf(v.body), dust = Math.min(1, p.dusty || 0);
    if (v.shown) { put(v.dist < FAR ? b.near : b.far, v.row, dust); if (v.crew) put(b.apron, v.row, dust); }
    put(b.cast, v.row, 0);
    // Whatever is in their hands.
    if (v.shown) {
      const name = v.layers[0].name;
      if (name === 'phone' && v.layers[0].w > 0.6 && !v.bag) props.phone.push(handMatrix(v, 'R', M4).multiply(compose({x: 0.085, y: 0.035, z: 0.0, rx: -Math.PI / 2, rz: 0.1}, new THREE.Matrix4())), [1, 1, 1]);
      if (v.bag && v.job === 'bag' && v.arms > 0.3) { const h = idx['L Hand'] * 3; compose({x: v.x + s * (ch * v.pw[h] + sh * v.pw[h + 2]), y: v.y + s * v.pw[h + 1] - 0.06, z: v.z + s * (ch * v.pw[h + 2] - sh * v.pw[h]), ry: v.h + Math.PI / 2}, M4); props.bag.push(M4, [1, 1, 1]); }
      if (v.job === 'give' && v.arms > 0.6 && give && give !== 'open') { const q = give === 'cards' ? 'hand' : give; props[q].push(handMatrix(v, 'R', M4).multiply(compose(give === 'cards' ? {x: 0.12, y: 0.045, z: 0.01, ry: Math.PI / 2, rx: -0.5} : {x: 0.12, y: 0.012, z: 0.03, rx: Math.PI / 2}, new THREE.Matrix4())), [1, 1, 1]); }
      if (p.anim === 'play' && v.layers[0].w > 0.5) props.hand.push(handMatrix(v, 'L', M4).multiply(compose({x: 0.1, y: 0.05, z: 0, ry: Math.PI / 2, rx: 0}, new THREE.Matrix4())), [1, 1, 1]);
      if (v.broom) { const {foot: f, top: q} = v.broom, W = (g) => new THREE.Vector3(v.x + ch * g[0] + sh * g[2], v.y + g[1], v.z + ch * g[2] - sh * g[0]), A = W(f), D = W(q).sub(A).normalize(); props.broom.push(M4.compose(A, Q4.setFromUnitVectors(S4.set(0, 1, 0), D), new THREE.Vector3(1, 1, 1)), [1, 1, 1]); }
      if (p.anim === 'scan') props.gun.push(handMatrix(v, 'R', M4), [1, 1, 1]);
    }
    return v;
  }
  return {
    begin(camera) {
      frame++; row = 0; eye = camera ? camera.position : null; if (camera) { camera.updateMatrixWorld(); frustum.setFromProjectionMatrix(pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)); }
      for (const k in bodies) for (const m of Object.values(bodies[k])) m.n = 0;
      for (const k in props) props[k].begin(); dummy?.begin();
    },
    draw,
    end() {
      for (const k in props) props[k].end(); dummy?.end();
      for (const k in bodies) for (const m of Object.values(bodies[k])) { m.g.instanceCount = m.n; m.o.visible = m.n > 0; if (m.n) { m.row.clearUpdateRanges(); m.row.addUpdateRange(0, m.n * 2); m.row.needsUpdate = true; } }
      if (row) tex.needsUpdate = true;
      for (const [id, v] of views) if (v.seen !== frame) views.delete(id);
    },
    get count() { return row; },
    view: (id) => views.get(id), height: (v) => (data ? data.avatars[v.body].height * v.scale - (v.layers[0]?.name === 'sit' || v.layers[0]?.name === 'play' ? 0.42 : 0) : 1.8) + v.y, handMatrix, setSphere() {},
  };
}
