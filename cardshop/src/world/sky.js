// Everything outside the glass. The shop sits on the rim of a gravity ring, so the sky slowly rolls past the window:
// stars, a ringed gas giant with moons, and the sister ring, which turns with us and therefore stands still.
// All of it is generated here. The spin is far slower than real physics would need, so nobody gets motion sick.
import * as THREE from 'three';

const ROLL = Math.PI * 2 / 420;                                             // sky: one turn in seven minutes
const SPIN = Math.PI * 2 / 240;                                             // planet: one day in four minutes
const INNER = 1.42, OUTER = 2.35;                                           // rings, in planet radii
const OURS = 92;                                                            // radius of the ring we stand on; both wheels share one axle
const SISTER = {r: 107, z: 128, half: 7, deep: 9};                          // the other wheel: radius, distance, half width, thickness

const NOISE = `
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z); }
float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }`;
// How much of the light the rings stop at a distance r from the planet's centre. Shared, so rings and their shadow agree.
const RINGS = `
float density(float r) {
  float t = (r - ${INNER.toFixed(3)}) / ${(OUTER - INNER).toFixed(3)};
  if (t < 0.0 || t > 1.0) return 0.0;
  float fine = noise(vec3(t * 90.0, 1.5, 0.0)) * 0.45 + noise(vec3(t * 260.0, 4.5, 0.0)) * 0.25 + 0.3;
  float broad = mix(0.35, 1.0, smoothstep(0.1, 0.32, t)) * mix(1.0, 0.55, smoothstep(0.7, 0.95, t));
  float gaps = smoothstep(0.0, 0.012, abs(t - 0.62) - 0.022) * smoothstep(0.0, 0.006, abs(t - 0.86) - 0.006) * smoothstep(0.0, 0.006, abs(t - 0.24) - 0.004);
  return clamp(fine * broad * gaps * 1.25, 0.0, 1.0) * smoothstep(0.0, 0.03, t) * smoothstep(1.0, 0.97, t);
}`;
const END = 'gl_FragColor = vec4(c, a);\n#include <colorspace_fragment>';

export function createSky(scene, detail = 2200) {
  const g = new THREE.Group(), roll = new THREE.Group(); g.name = 'space'; g.add(roll);
  const axis = new THREE.Vector3(0, Math.sin(0.085), Math.cos(0.085)).normalize();        // what the sky turns around: out of the window, a little up
  const sunLocal = new THREE.Vector3(0.80, 0.42, -0.62).normalize(), uSun = {value: sunLocal.clone()}, uTime = {value: 0};

  const dome = new THREE.Mesh(new THREE.SphereGeometry(330, 24, 16), new THREE.ShaderMaterial({side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 d; void main() { d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 d; ${NOISE}
void main() { float band = pow(max(0.0, 1.0 - abs(dot(normalize(d), normalize(vec3(0.35, 0.8, -0.3))))), 6.0), n = noise(d * 6.0) * 0.6 + noise(d * 14.0) * 0.3 + noise(d * 31.0) * 0.1, a = 1.0;
vec3 c = vec3(0.0012, 0.0017, 0.0032) + vec3(0.030, 0.026, 0.030) * band * smoothstep(0.25, 0.8, n); ${END} }`}));
  dome.renderOrder = -10; dome.name = 'sky';

  const pos = new Float32Array(detail * 3), col = new Float32Array(detail * 3), tints = ['#ffffff', '#ffe9d2', '#d3e4ff', '#ffffff'].map((c) => new THREE.Color(c));
  let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < detail; i++) {
    const u = rnd() * 2 - 1, a = rnd() * Math.PI * 2, q = Math.sqrt(1 - u * u), k = 0.05 + rnd() ** 7 * 1.1, t = tints[Math.floor(rnd() * 4)];
    pos.set([Math.cos(a) * q * 300, u * 300, Math.sin(a) * q * 300], i * 3); col.set([t.r * k, t.g * k, t.b * k], i * 3);
  }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({size: 1.6, sizeAttenuation: false, vertexColors: true, depthWrite: false, toneMapped: false}));
  stars.renderOrder = -9; stars.name = 'stars';

  // Planet, rings and moons share one tilted frame. Light and shadow are worked out there, in planet radii.
  const world = new THREE.Group(), R = 29; world.name = 'planet';
  world.position.copy(axis).multiplyScalar(262).add(new THREE.Vector3(-8, 3, 0)); world.scale.setScalar(R); world.rotation.set(0.24, 0.3, -0.36);
  const uLit = {value: new THREE.Vector3()}, uEye = {value: new THREE.Vector3()}, u = {uLit, uEye, uTime};
  const vs = 'varying vec3 p, o; uniform mat4 uTurn; void main() { p = (uTurn * vec4(position, 1.0)).xyz; o = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }';
  const turn = {value: new THREE.Matrix4()}, still = {value: new THREE.Matrix4()};
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), new THREE.ShaderMaterial({uniforms: {...u, uTurn: turn}, vertexShader: vs, fragmentShader: `
varying vec3 p, o; uniform vec3 uLit, uEye; uniform float uTime; ${NOISE} ${RINGS}
void main() {
  vec3 N = normalize(p), V = normalize(uEye - p), q = normalize(o);
  float l = dot(N, uLit), a = 1.0;
  vec3 w = vec3(fbm(q * vec3(3.0, 7.0, 3.0) + uTime * 0.004), 0.0, fbm(q * vec3(5.0, 16.0, 5.0) + 9.0)) - 0.47;       // wind that bends the bands
  float y = q.y + w.x * 0.075 + w.z * 0.035, bands = fbm(vec3(y * 8.0, 2.0, 0.5)), thin = noise(vec3(y * 46.0, 0.0, 3.0)), curl = fbm(q * vec3(9.0, 30.0, 9.0) + w * 5.0);
  vec3 c = mix(vec3(0.025, 0.085, 0.115), vec3(0.36, 0.20, 0.105), smoothstep(0.34, 0.60, bands));
  c = mix(c, vec3(0.62, 0.46, 0.30), smoothstep(0.58, 0.88, thin) * 0.5); c = mix(c, vec3(0.20, 0.055, 0.03), smoothstep(0.50, 0.70, curl) * 0.55);
  vec2 e = vec2(atan(q.z, q.x) - 0.9, (q.y + 0.34) * 2.6); float storm = length(e * vec2(1.0, 1.25)) + w.z * 0.25;                // one long-lived storm, so the turning shows
  c = mix(c, mix(vec3(0.62, 0.70, 0.70), vec3(0.12, 0.24, 0.28), 0.5 + 0.5 * sin(storm * 42.0 + atan(e.y, e.x))), smoothstep(0.34, 0.20, storm) * 0.85);
  c = mix(c, vec3(0.09, 0.13, 0.17), smoothstep(0.72, 0.98, abs(q.y)) * 0.8);
  float sh = 1.0, k = -p.y / uLit.y; if (k > 0.0) sh = 1.0 - 0.82 * density(length(p + uLit * k));                         // shadow of the rings on the clouds
  float day = smoothstep(-0.06, 0.75, l); c *= day * sh * 1.35 + 0.0025;
  float rim = pow(1.0 - max(0.0, dot(N, V)), 3.2); c += vec3(0.30, 0.42, 0.50) * rim * smoothstep(-0.15, 0.4, l) * 0.55;
  ${END}
}`}));
  const flat = new THREE.RingGeometry(INNER, OUTER, 160, 1).rotateX(-Math.PI / 2);
  const rings = new THREE.Mesh(flat, new THREE.ShaderMaterial({uniforms: {...u, uTurn: still}, vertexShader: vs, side: THREE.DoubleSide, transparent: true, depthWrite: false, fragmentShader: `
varying vec3 p, o; uniform vec3 uLit, uEye; uniform float uTime; ${NOISE} ${RINGS}
void main() {
  float r = length(p.xz), t = (r - ${INNER.toFixed(3)}) / ${(OUTER - INNER).toFixed(3)}, a = density(r);
  float an = atan(p.z, p.x) + uTime * 0.05 / pow(r, 1.5), grit = noise(vec3(cos(an) * 26.0, sin(an) * 26.0, r * 40.0));       // inner lanes orbit faster
  vec3 c = mix(vec3(0.52, 0.44, 0.35), vec3(0.70, 0.68, 0.64), noise(vec3(t * 24.0, 7.0, 1.0))) * (0.82 + 0.36 * grit);
  float b = dot(p, uLit), off = length(p - uLit * b), sh = b < 0.0 ? smoothstep(0.965, 1.03, off) : 1.0;                       // shadow of the planet on the rings
  float same = step(0.0, uLit.y * dot(vec3(0.0, 1.0, 0.0), uEye - p)); c *= (mix(0.45, 1.0, same) * sh + 0.004) * 1.05;
  ${END}
}`}));
  ball.name = 'globe'; rings.name = 'rings'; ball.renderOrder = -8; rings.renderOrder = -7;
  const moonMat = new THREE.ShaderMaterial({uniforms: u, vertexShader: 'varying vec3 n, o, c0; void main() { o = position; n = normalize(mat3(instanceMatrix) * position); c0 = (instanceMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(c0, 1.0); }',
    fragmentShader: `varying vec3 n, o, c0; uniform vec3 uLit; ${NOISE}
void main() { float a = 1.0, m = fbm(o * 5.0), pit = smoothstep(0.62, 0.70, noise(o * 11.0)), b = dot(c0, uLit), dark = b < 0.0 ? smoothstep(0.95, 1.05, length(c0 - uLit * b)) : 1.0;
vec3 c = mix(vec3(0.20, 0.18, 0.17), vec3(0.52, 0.50, 0.47), m) * (1.0 - pit * 0.35) * (smoothstep(-0.02, 0.5, dot(normalize(n), uLit)) * dark * 1.2 + 0.003); ${END} }`});
  const MOONS = [[2.75, 0.062, 260, 0.4], [3.35, 0.10, 410, 2.6], [1.36, 0.022, 120, 4.4]], moons = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 24, 16), moonMat, MOONS.length);
  moons.renderOrder = -8; moons.frustumCulled = false; moons.name = 'moons';
  world.add(ball, rings, moons);

  // The sister ring: same spin as ours, so it hangs still while the sky turns behind it.
  const wheel = new THREE.Group(), {r, z, half, deep} = SISTER; wheel.name = 'sister ring'; wheel.position.set(0, OURS, z);
  const hull = new THREE.ShaderMaterial({uniforms: {uSun, uTime}, vertexShader: `varying vec3 n, w, o; void main() { mat4 m = modelMatrix;
#ifdef USE_INSTANCING
  m = m * instanceMatrix;
#endif
  o = position; n = normalize(mat3(m) * normal); vec4 q = m * vec4(position, 1.0); w = q.xyz; gl_Position = projectionMatrix * viewMatrix * q; }`,
    fragmentShader: `varying vec3 n, w, o; uniform vec3 uSun; uniform float uTime; ${NOISE}
void main() {
  vec3 N = normalize(n), d = w - vec3(0.0, ${OURS.toFixed(1)}, ${z.toFixed(1)}); float a = 1.0, rad = length(d.xy), at = atan(d.x, -d.y) * ${r.toFixed(1)}, l = max(0.0, dot(N, uSun));
  vec2 cell = vec2(at / 3.2, abs(N.z) > 0.6 ? rad / 3.0 : d.z / 3.5), f = abs(fract(cell) - 0.5); float seam = smoothstep(0.5, 0.47, max(f.x, f.y)), tone = hash(vec3(floor(cell), 2.0));
  vec3 c = mix(vec3(0.10, 0.105, 0.115), vec3(0.22, 0.22, 0.225), tone) * mix(0.45, 1.0, seam) * (l * 1.5 + 0.045);
  if (rad > ${(r - deep).toFixed(1)} && abs(N.z) > 0.6) {                                                               // decks of lit windows along the rim
    vec2 q = vec2(at / 1.15, (rad - ${(r - deep).toFixed(1)}) / 2.25), i = floor(q), g = fract(q); float h = hash(vec3(i, 5.0)), block = noise(vec3(i.x * 0.07, i.y * 3.0, 1.0));
    float pane = step(0.18, g.x) * step(g.x, 0.82) * step(0.30, g.y) * step(g.y, 0.72), on = step(0.62 - block * 0.45, h);
    c = mix(c, mix(vec3(1.0, 0.70, 0.40), vec3(0.62, 0.80, 1.0), step(0.86, hash(vec3(i, 9.0)))) * (0.35 + h * 0.75), pane * on);
  }
  ${END}
}`});
  const P = [[r - deep, -half], [r - 1.2, -half], [r, -half + 1.4], [r, half - 1.4], [r - 1.2, half], [r - deep, half], [r - deep, -half]].map(([x, y]) => new THREE.Vector2(x, y));
  const shape = []; for (let i = 1; i < P.length; i++) shape.push(new THREE.LatheGeometry([P[i - 1], P[i]], 144).rotateX(Math.PI / 2));       // one strip each keeps the edges crisp
  for (const s of shape) wheel.add(new THREE.Mesh(s, hull));
  const hubs = [[9, 9, 34, 0], [13, 13, 10, 0], [5, 9, 9, 21.5], [9, 5, 9, -21.5]];
  for (const [a, b, h, at] of hubs) { const m = new THREE.Mesh(new THREE.CylinderGeometry(a, b, h, 32).rotateX(Math.PI / 2), hull); m.position.z = at; wheel.add(m); }
  const SPOKES = 6, arm = r - deep - 11, spokes = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), hull, SPOKES * 9), M = new THREE.Matrix4(), T = new THREE.Matrix4(); let n = 0;
  for (let i = 0; i < SPOKES; i++) {
    M.makeRotationZ((i + 0.5) / SPOKES * Math.PI * 2);
    const bar = (w, h, d, x, y, zz) => spokes.setMatrixAt(n++, T.makeScale(w, h, d).setPosition(x, y, zz).premultiply(M));
    bar(2.6, arm, 2.6, 0, 11 + arm / 2, 0); for (const x of [-2.6, 2.6]) bar(0.5, arm, 0.5, x, 11 + arm / 2, 0); for (let k = 0; k < 6; k++) bar(6.2, 0.7, 0.9, 0, 17 + k * (arm - 8) / 5, 0);
  }
  spokes.frustumCulled = false; wheel.add(spokes);
  // Docking lights blink around the rim.
  const lamps = new Float32Array(24 * 3); for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2; lamps.set([Math.sin(a) * (r + 0.4), Math.cos(a) * (r + 0.4), -half], i * 3); }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(lamps, 3));
  const beacon = new THREE.PointsMaterial({color: '#ff5a3c', size: 3, sizeAttenuation: false, transparent: true, depthWrite: false}); wheel.add(new THREE.Points(lg, beacon));

  roll.add(dome, stars, world); g.add(wheel); scene.add(g);
  const inv = new THREE.Matrix4(), mm = new THREE.Matrix4();
  let t = 0;
  const api = {
    group: g, wheel, planet: world,
    update(dt, camera) {
      t += dt; uTime.value = t; g.position.set(camera.position.x, 0, camera.position.z).multiplyScalar(0.985);
      wheel.position.set(-g.position.x, OURS, z - g.position.z);                 // near enough to shift as you walk
      roll.quaternion.setFromAxisAngle(axis, t * ROLL); turn.value.makeRotationY(t * SPIN);
      MOONS.forEach(([d, size, period, at], i) => { const a = at + t * Math.PI * 2 / period; moons.setMatrixAt(i, mm.makeScale(size, size, size).setPosition(Math.cos(a) * d, Math.sin(a * 1.0 + i) * 0.05 * d, Math.sin(a) * d)); });
      moons.instanceMatrix.needsUpdate = true; beacon.opacity = Math.max(0, Math.sin(t * 2.2)) ** 6;
      uSun.value.copy(sunLocal).applyQuaternion(roll.quaternion);
      g.updateMatrixWorld(true); inv.copy(world.matrixWorld).invert(); uLit.value.copy(uSun.value).transformDirection(inv); uEye.value.copy(camera.position).applyMatrix4(inv);
    },
    setStars(k) { sg.setDrawRange(0, Math.round(detail * k)); },
  };
  return api;
}
