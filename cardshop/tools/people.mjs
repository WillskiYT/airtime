// Turns Microsoft Rocketbox avatars and motion clips (MIT) into the compact files src/world/people.js loads.
//   node tools/people.mjs SRC OUT
// SRC holds avatars/<Name>/<Name>.glb (fbx2gltf output) beside its .tga textures, and clips/<clip>.glb.
// Run from a folder where @gltf-transform/core, @gltf-transform/extensions, meshoptimizer and sharp are installed,
// or point NODE_LIB at one: these are build-time tools and never ship with the game.
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';

const lib = createRequire(path.resolve(process.env.NODE_LIB || '.', 'x.js'));
const load = async (n) => import(pathToFileURL(lib.resolve(n)));
const {NodeIO} = await load('@gltf-transform/core'), {ALL_EXTENSIONS} = await load('@gltf-transform/extensions');
const {MeshoptSimplifier: Simp, MeshoptEncoder: Enc} = await load('meshoptimizer'), sharp = (await load('sharp')).default;
const [SRC, OUT, ONLY] = process.argv.slice(2), io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
await Simp.ready; await Enc.ready;

const side = (s) => ['Clavicle', 'UpperArm', 'Forearm', 'Hand', ...[0, 1, 2, 3, 4].flatMap((f) => [`Finger${f}`, `Finger${f}1`]), 'Thigh', 'Calf', 'Foot', 'Toe0'].map((n) => `Bip01 ${s} ${n}`);
const BONES = ['Bip01', 'Bip01 Pelvis', 'Bip01 Spine', 'Bip01 Spine1', 'Bip01 Spine2', 'Bip01 Neck', 'Bip01 Head', 'Bip01 LEye', 'Bip01 REye', 'Bip01 LEyeBlinkTop', 'Bip01 REyeBlinkTop', ...side('L'), ...side('R')];
const AVATARS = {
  f01: 'Female_Adult_01', f05: 'Female_Adult_05', f06: 'Female_Adult_06', f08: 'Female_Adult_08', f09: 'Female_Adult_09', f13: 'Female_Adult_13', f14: 'Female_Adult_14', f15: 'Female_Adult_15',
  m02: 'Male_Adult_02', m03: 'Male_Adult_03', m04: 'Male_Adult_04', m06: 'Male_Adult_06', m07: 'Male_Adult_07', m09: 'Male_Adult_09', m11: 'Male_Adult_11', m12: 'Male_Adult_12', m13: 'Male_Adult_13', m17: 'Male_Adult_17',
};
// Shirt prints and a tattoo covered with cloth or skin from right beside them: [x, y, w, h, shift x, shift y] in body pixels.
const PLAIN = {f08: [[425, 470, 175, 175, 0, 178]], m09: [[455, 560, 145, 145, 0, 135], [545, 795, 70, 65, -75, 0], [88, 735, 48, 125, 56, 0]], m06: [[612, 805, 45, 45, -50, 0]], m13: [[205, 460, 60, 60, 0, 70]], m17: [[525, 492, 75, 45, -110, 0]]};
// name: [clip suffix, seconds to keep, start, samples per second, travels]
const CLIPS = {
  fast: ['walk_fast_01', 0, 0, 24, true], walk: ['walk_neutral_01', 0, 0, 24, true], stroll: ['walk_slow_01', 0, 0, 24, true],
  idle: ['idle_neutral_01', 9, 0, 12], breathe: ['idle_breathe_01', 0, 0, 12], look: ['idle_look_around_01', 0, 0, 15], think: ['gestic_thoughtful_01', 8, 0, 15],
  wait: ['idle_waiting_01', 10, 2, 12], phone: ['cell_phone_textmessage', 10, 6, 12], sit: ['sit_table_idle_neutral_01', 10, 2, 12], play: ['sit_table_gestic_thoughtful', 0, 0, 15],
  cheer: ['cheer_01', 6, 1, 20], clap: ['claphands_01', 5, 0.5, 20], sad: ['gestic_listen_sad_01', 9, 2, 12], hand: ['documents_take', 5, 0, 15], work: ['work_mid', 9, 1, 15], table: ['work_table', 9, 1, 15],
};

// ---- maths --------------------------------------------------------------------------------------------
const mul = (a, b) => { const o = Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; } return o; };
const trs = (t, q, s = [1, 1, 1]) => { const [x, y, z, w] = q; return [(1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0, 2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0, 2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, ...t, 1]; };
const point = (m, p) => [0, 1, 2].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]);
const turn = (m, p) => [0, 1, 2].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2]);
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const nlerp = (a, b, k) => { const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -1 : 1; return unit(a.map((x, i) => x + (b[i] * s - x) * k)); };

// ---- textures -------------------------------------------------------------------------------------------
function tga(file) {                                                          // uncompressed 24 or 32 bit, as Rocketbox ships them
  const b = fs.readFileSync(file), w = b.readUInt16LE(12), h = b.readUInt16LE(14), n = b[16] / 8, up = !(b[17] & 32), at = 18 + b[0], out = Buffer.alloc(w * h * n);
  if (b[2] !== 2) throw new Error(`${file}: TGA type ${b[2]}`);
  for (let y = 0; y < h; y++) { const s = at + (up ? h - 1 - y : y) * w * n, d = y * w * n; for (let x = 0; x < w * n; x += n) { out[d + x] = b[s + x + 2]; out[d + x + 1] = b[s + x + 1]; out[d + x + 2] = b[s + x]; if (n === 4) out[d + x + 3] = b[s + x + 3]; } }
  return {data: out, info: {width: w, height: h, channels: n}};
}
const raw = (t) => sharp(t.data, {raw: t.info});
// Atlas layout in 1792 x 1024: body, then head over the hair cards, with a strip of apron cloth in the corner.
const AW = 1792, AH = 1024, CELL = {body: [0, 0, 1024, 1024], head: [1024, 0, 768, 768], opacity: [1024, 768, 704, 256], cloth: [1728, 768, 64, 256]};

function cover(img, W, list = []) {
  for (const [x, y, w, h, sx, sy] of list) { const src = Buffer.from(img); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const e = Math.min(i, j, w - 1 - i, h - 1 - j), k = Math.min(1, e / 12), d = ((y + j) * W + x + i) * 4, q = ((y + j + sy) * W + x + i + sx) * 4; for (let c = 0; c < 3; c++) img[d + c] = src[d + c] * (1 - k) + src[q + c] * k; } }
}
async function textures(id, dir, out) {
  const file = (s) => fs.readdirSync(dir).find((f) => f.endsWith(`_${s}.tga`)), find = (s) => path.join(dir, file(s));
  const cells = [];
  for (const part of ['body', 'head']) cells.push({part, img: await raw(tga(find(`${part}_color`))).resize(CELL[part][2], CELL[part][3]).ensureAlpha().raw().toBuffer()});
  cover(cells[0].img, 1024, PLAIN[id]);
  // Hair cards: spread hair colour under the see-through parts so mipmaps do not pull in white edges.
  const op = file('opacity_color') ? tga(find('opacity_color')) : {data: Buffer.alloc(16), info: {width: 2, height: 2, channels: 4}}, sm = await raw(op).resize(CELL.opacity[2], CELL.opacity[3], {fit: 'fill'}).ensureAlpha().raw().toBuffer(), sum = [0, 0, 0, 0];
  for (let i = 0; i < sm.length; i += 4) { const a = sm[i + 3]; for (let k = 0; k < 3; k++) sum[k] += sm[i + k] * a; sum[3] += a; }
  const avg = sum.slice(0, 3).map((v) => v / (sum[3] || 1));
  for (let i = 0; i < sm.length; i += 4) { const a = Math.min(1, sm[i + 3] / 90); for (let k = 0; k < 3; k++) sm[i + k] = sm[i + k] * a + avg[k] * (1 - a); }
  cells.push({part: 'opacity', img: sm});
  const cloth = Buffer.alloc(64 * 256 * 4);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 64; x++) { const i = (y * 64 + x) * 4, t = ((x + y) % 4 < 2 ? 5 : 0) + ((x * 7919 + y * 104729) % 7); cloth.set([30 + t, 32 + t, 36 + t, 255], i); }
  cells.push({part: 'cloth', img: cloth});
  const base = Buffer.alloc(AW * AH * 4, Buffer.from([60, 50, 45, 255]));
  for (const {part, img} of cells) { const [x, y, w, h] = CELL[part]; for (let r = 0; r < h; r++) img.copy(base, ((y + r) * AW + x) * 4, r * w * 4, (r + 1) * w * 4); }
  await sharp(base, {raw: {width: AW, height: AH, channels: 4}}).webp({quality: 80, alphaQuality: 80, effort: 6}).toFile(`${out}.webp`);

  // Second sheet at half size: normal x and y in red and green, roughness in blue.
  const w = AW / 2, h = AH / 2, nrm = Buffer.alloc(w * h * 3);
  for (let i = 0; i < nrm.length; i += 3) nrm.set([128, 128, 215], i);
  for (const part of ['body', 'head']) {
    const [x0, y0, cw, ch] = CELL[part].map((v) => v / 2);
    const n = await raw(tga(find(`${part}_normal`))).resize(cw, ch).removeAlpha().raw().toBuffer(), s = await raw(tga(find(`${part}_specular`))).resize(cw, ch).removeAlpha().greyscale().raw().toBuffer();
    const sc = s.length / (cw * ch);
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const i = y * cw + x, d = ((y0 + y) * w + x0 + x) * 3, g = s[i * sc] / 255; nrm[d] = n[i * 3]; nrm[d + 1] = n[i * 3 + 1]; nrm[d + 2] = Math.round(255 * Math.max(0.34, (part === 'head' ? 0.74 : 0.9) - g * 1.25)); }
  }
  await sharp(nrm, {raw: {width: w, height: h, channels: 3}}).webp({quality: 84, effort: 6, smartSubsample: true}).toFile(`${out}_n.webp`);
}

// ---- apron -----------------------------------------------------------------------------------------------
// A cloth panel fitted round the resting body: at each height, rays from the middle find the outermost surface, the
// convex outline of those hits gives the hang, and weights come from the body underneath.
function apron(P, J, W, tris, at) {
  const arm = new Set(BONES.map((n, i) => (/Arm|Hand|Finger|Forearm/.test(n) ? i : -1))), bad = (v) => { let s = 0; for (let k = 0; k < 4; k++) if (arm.has(J[v * 4 + k])) s += W[v * 4 + k]; return s > 0.4; };
  const T = tris.filter((t) => !t.some(bad)), y0 = at('Bip01 L Thigh')[1], chest = at('Bip01 Spine2')[1], neck = at('Bip01 Neck')[1], zc = at('Bip01 Spine1')[2], hem = y0 - 0.3, top = chest + 0.13, waist = at('Bip01 Spine')[1] + 0.05;
  const N = 48, ring = (y) => {
    const hits = [];
    for (let i = 0; i < N; i++) {
      const a = i / N * Math.PI * 2, d = [Math.sin(a), Math.cos(a)]; let far = 0;
      for (const [i0, i1, i2] of T) {
        const A = P[i0], B = P[i1], C = P[i2]; if (Math.max(A[1], B[1], C[1]) < y || Math.min(A[1], B[1], C[1]) > y) continue;
        for (const [p, q] of [[A, B], [B, C], [C, A]]) { if ((p[1] - y) * (q[1] - y) > 0 || p[1] === q[1]) continue; const k = (y - p[1]) / (q[1] - p[1]), x = p[0] + (q[0] - p[0]) * k, z = p[2] + (q[2] - p[2]) * k - zc, along = x * d[0] + z * d[1]; if (along > far) far = along; }
      }
      hits.push(far);                                                         // farthest reach in this direction: the outline's support line
    }
    return (a) => {                                                           // radius of the convex outline at angle a
      let r = Infinity;
      for (let i = 0; i < N; i++) { const b = i / N * Math.PI * 2, c = Math.cos(a - b); if (c > 0.05) r = Math.min(r, hits[i] / c); }
      return r;
    };
  };
  const pos = [], ids = [], idx = [], nu = 14, nv = 20, rows = [];
  const weigh = (p) => {
    if (p[1] < y0 - 0.02) { const k = Math.max(0, Math.min(1, 0.5 + p[0] / 0.2)), s = k * k * (3 - 2 * k), low = Math.min(0.75, (y0 - p[1]) * 3.2); return [[BONES.indexOf('Bip01 L Thigh'), s * low], [BONES.indexOf('Bip01 R Thigh'), (1 - s) * low], [1, 1 - low]]; }
    let best = 0, bd = 1e9; for (let v = 0; v < P.length; v++) { if (bad(v)) continue; const q = P[v], e = (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2; if (e < bd) { bd = e; best = v; } }
    return [0, 1, 2, 3].map((k) => [J[best * 4 + k], W[best * 4 + k]]);
  };
  const add = (p) => { pos.push(p); ids.push(weigh(p)); return pos.length - 1; };
  let last = null;
  for (let j = 0; j <= nv; j++) {
    const y = top + (hem - top) * j / nv, r = ring(y), bib = Math.max(0, Math.min(1, (waist + 0.05 - y) / 0.05)), half = 0.62 + (1.72 - 0.62) * bib, row = [], rad = [];
    for (let i = 0; i <= nu; i++) { const a = (i / nu * 2 - 1) * half; let R = r(a) + 0.014 + (y < y0 ? 0.01 : 0); if (last && y < waist) R = Math.max(R, last[i] - 0.004); rad.push(R); row.push(add([Math.sin(a) * R, y, Math.cos(a) * R + zc])); }
    last = rad; rows.push(row);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) idx.push([rows[j][i], rows[j + 1][i], rows[j + 1][i + 1]], [rows[j][i], rows[j + 1][i + 1], rows[j][i + 1]]);
  const strip = (pts, w, up) => { let prev = null; for (const [a, y, extra = 0] of pts) { const R = ring(y)(a) + 0.012 + extra, c = [Math.sin(a) * R, y, Math.cos(a) * R + zc], e = up ? [0, w / 2, 0] : [Math.cos(a) * w / 2, 0, -Math.sin(a) * w / 2], row = [add([c[0] - e[0], c[1] - e[1], c[2] - e[2]]), add([c[0] + e[0], c[1] + e[1], c[2] + e[2]])]; if (prev) idx.push([prev[0], row[0], row[1]], [prev[0], row[1], prev[1]], [prev[0], row[1], row[0]], [prev[0], prev[1], row[1]]); prev = row; } };
  for (const s of [-1, 1]) {
    strip(Array.from({length: 9}, (_, i) => [s * (1.66 + (Math.PI - 1.66) * i / 8), waist - 0.02 - 0.01 * i / 8]), 0.028, true);
    strip([[s * 0.55, top - 0.02], [s * 0.6, top + 0.04], [s * 0.72, top + (neck - top) * 0.55], [s * 1.0, neck - 0.012], [s * 1.6, neck + 0.02, 0.002], [s * 2.3, neck + 0.025, 0.002], [s * Math.PI, neck + 0.02, 0.002]], 0.024, false);
  }
  return {pos, ids, idx};
}

// ---- one avatar ------------------------------------------------------------------------------------------
const bin = []; let size = 0;
const put = (ta) => { while (size % 4) { bin.push(Buffer.alloc(1)); size++; } const at = size, b = Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength); bin.push(b); size += b.length; return [at, ta.length]; };

async function avatar(id, name) {
  const dir = path.join(SRC, 'avatars', name), doc = await io.read(path.join(dir, `${name}.glb`)), root = doc.getRoot(), nodes = Object.fromEntries(root.listNodes().map((n) => [n.getName(), n]));
  const world = new Map(), W4 = (n) => { if (!n || !n.getTranslation) return trs([0, 0, 0], [0, 0, 0, 1]); if (!world.has(n)) world.set(n, mul(W4(n.getParentNode()), trs(n.getTranslation(), n.getRotation(), n.getScale()))); return world.get(n); };
  const keep = new Map(BONES.map((n, i) => [nodes[n], i])), nearest = (n) => { while (n && !keep.has(n)) n = n.getParentNode(); return n ? keep.get(n) : 0; };
  const meshNode = root.listNodes().find((n) => n.getMesh()), skin = meshNode.getSkin(), joints = skin.listJoints(), map = joints.map(nearest), ibm = skin.getInverseBindMatrices();
  const bind = joints.map((j, i) => mul(W4(j), ibm.getElement(i, [])));
  const P = [], N = [], UV = [], J = [], W = [], tris = [];
  for (const prim of meshNode.getMesh().listPrimitives()) {
    const part = /opacity/.test(prim.getMaterial().getName()) ? 'opacity' : /head/.test(prim.getMaterial().getName()) ? 'head' : 'body', c = CELL[part], base = P.length, g = (s) => prim.getAttribute(s), n = g('POSITION').getCount();
    for (let v = 0; v < n; v++) {
      const p = g('POSITION').getElement(v, []), nr = g('NORMAL').getElement(v, []), uv = g('TEXCOORD_0').getElement(v, []), jt = g('JOINTS_0').getElement(v, []), wt = g('WEIGHTS_0').getElement(v, []);
      const q = [0, 0, 0], m = [0, 0, 0], merged = new Map(); let sw = 0;
      for (let k = 0; k < 4; k++) { if (!wt[k]) continue; sw += wt[k]; const a = point(bind[jt[k]], p), b = turn(bind[jt[k]], nr); for (let e = 0; e < 3; e++) { q[e] += a[e] * wt[k]; m[e] += b[e] * wt[k]; } merged.set(map[jt[k]], (merged.get(map[jt[k]]) || 0) + wt[k]); }
      const list = [...merged].sort((a, b) => b[1] - a[1]).slice(0, 4); while (list.length < 4) list.push([0, 0]);
      P.push(q.map((e) => e / sw)); N.push(unit(m)); J.push(...list.map((e) => e[0])); W.push(...list.map((e) => e[1] / sw));
      const f = uv.map((e) => (e < -0.001 || e > 1.001 ? e - Math.floor(e) : Math.max(0, Math.min(1, e))));
      UV.push([(c[0] + 0.5 + f[0] * (c[2] - 1)) / AW, (c[1] + 0.5 + f[1] * (c[3] - 1)) / AH]);
    }
    const ix = prim.getIndices().getArray(); for (let i = 0; i < ix.length; i += 3) tris.push([ix[i] + base, ix[i + 1] + base, ix[i + 2] + base]);
  }
  const at = (n) => W4(nodes[n]).slice(12, 15), body = tris.length, ap = apron(P, J, W, tris, at), v0 = P.length;
  for (const p of ap.pos) { P.push(p); N.push([0, 0, 0]); UV.push([(CELL.cloth[0] + 8 + (P.length * 13 % 48)) / AW, (CELL.cloth[1] + 20 + ((1.5 - p[1]) * 200) % 210) / AH]); }
  for (const l of ap.ids) { const s = l.sort((a, b) => b[1] - a[1]).slice(0, 4); while (s.length < 4) s.push([0, 0]); const t = s.reduce((a, e) => a + e[1], 0) || 1; J.push(...s.map((e) => e[0])); W.push(...s.map((e) => e[1] / t)); }
  for (const t of ap.idx) { const [a, b, c] = t.map((i) => P[i + v0]), u = b.map((x, i) => x - a[i]), v = c.map((x, i) => x - a[i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const i of t) for (let e = 0; e < 3; e++) N[i + v0][e] += n[e]; }
  for (let i = v0; i < P.length; i++) { N[i] = unit(N[i]); const p = P[i], out = [p[0], 0, p[2]]; if (N[i][0] * out[0] + N[i][2] * out[2] < 0) N[i] = N[i].map((e) => -e); }

  const flat = Float32Array.from(P.flat()), full = Uint32Array.from(tris.flat());
  const attr = new Float32Array(P.length * 5); P.forEach((_, i) => attr.set([UV[i][0] * 2, UV[i][1] * 2, N[i][0], N[i][1], N[i][2]], i * 5));
  const [far] = Simp.simplifyWithAttributes(full, flat, 3, attr, 5, [1, 1, 0.3, 0.3, 0.3], null, 2300 * 3, 0.06, []);
  const apFull = Uint32Array.from(ap.idx.flat().map((i) => i + v0));
  const lo = P.reduce((a, p) => Math.min(a, p[1]), 9), hi = P.reduce((a, p) => Math.max(a, p[1]), 0);
  const S = 1.1, pos = new Int16Array(P.length * 4), nor = new Int8Array(P.length * 4), uv = new Uint16Array(P.length * 2), jo = Uint8Array.from(J), we = new Uint8Array(W.length);
  P.forEach((p, i) => { pos.set([p[0] / S, (p[1] - 1) / S, p[2] / S].map((e) => Math.round(Math.max(-1, Math.min(1, e)) * 32767)), i * 4); nor.set(N[i].map((e) => Math.round(e * 127)), i * 4); uv.set(UV[i].map((e) => Math.round(e * 65535)), i * 2); });
  for (let v = 0; v < P.length; v++) { let left = 255; for (let k = 3; k > 0; k--) { we[v * 4 + k] = Math.round(W[v * 4 + k] * 255); left -= we[v * 4 + k]; } we[v * 4] = Math.max(0, left); }
  const rest = BONES.map((n) => ({t: nodes[n].getTranslation(), q: nodes[n].getRotation()}));
  const leg = ['Bip01 L Calf', 'Bip01 L Foot'].reduce((a, n) => a + Math.hypot(...nodes[n].getTranslation()), 0);
  await textures(id, dir, path.join(OUT, id));
  console.log(id, name, 'verts', P.length, 'tris', body, 'far', far.length / 3, 'apron', ap.idx.length, 'height', hi.toFixed(2), 'floor', lo.toFixed(3));
  return {verts: P.length, height: +hi.toFixed(3), leg: +leg.toFixed(4), pos: put(pos), nor: put(nor), uv: put(uv), joint: put(jo), weight: put(we), near: put(Uint16Array.from(full)), far: put(Uint16Array.from(far)), apron: put(Uint16Array.from(apFull)), rest: rest.flatMap((r) => [...r.t, ...r.q].map((e) => +e.toFixed(5)))};
}

// ---- clips ------------------------------------------------------------------------------------------------
async function clip(file, [, keep, start, fps, travels]) {
  const doc = await io.read(file), root = doc.getRoot(), nodes = Object.fromEntries(root.listNodes().map((n) => [n.getName(), n])), anim = root.listAnimations()[0], ch = {};
  for (const c of anim.listChannels()) ch[`${c.getTargetNode().getName()}|${c.getTargetPath()}`] = {t: c.getSampler().getInput().getArray(), v: c.getSampler().getOutput()};
  const end = Math.max(...Object.values(ch).map((c) => c.t[c.t.length - 1])), first = Math.min(...Object.values(ch).map((c) => c.t[0]));
  const from = first + (start || 0), len = keep ? Math.min(keep, end - from) : end - from, n = Math.max(2, Math.round(len * fps)), fade = travels ? 0 : Math.min(0.6, len * 0.2, keep ? Math.max(0, end - from - len) : 0);
  const at = (key, rest, t) => { const c = ch[key]; if (!c) return rest; let i = 0; while (i < c.t.length - 2 && c.t[i + 1] <= t) i++; const k = Math.max(0, Math.min(1, (t - c.t[i]) / (c.t[i + 1] - c.t[i] || 1))), a = c.v.getElement(i, []), b = c.v.getElement(Math.min(i + 1, c.t.length - 1), []); return a.length === 4 ? nlerp(a, b, k) : a.map((x, e) => x + (b[e] - x) * k); };
  const rot = new Int16Array(n * BONES.length * 4), move = new Float32Array(n * 3), leg = ['Bip01 L Calf', 'Bip01 L Foot'].reduce((a, m) => a + Math.hypot(...nodes[m].getTranslation()), 0);
  const p0 = at('Bip01|translation', nodes.Bip01.getTranslation(), from), p1 = at('Bip01|translation', nodes.Bip01.getTranslation(), from + len), go = [p1[0] - p0[0], p1[2] - p0[2]];
  for (let f = 0; f < n; f++) {
    const u = f / n, t = from + u * len, blend = fade ? Math.max(0, (fade - u * len) / fade) : 0;                // the frames just past the end lead into the start, so clips loop without a jump
    BONES.forEach((b, i) => { let q = at(`${b}|rotation`, nodes[b]?.getRotation() || [0, 0, 0, 1], t); if (blend) q = nlerp(q, at(`${b}|rotation`, nodes[b]?.getRotation() || [0, 0, 0, 1], t + len), blend); rot.set(q.map((e) => Math.round(e * 32767)), (f * BONES.length + i) * 4); });
    let p = at('Bip01|translation', nodes.Bip01.getTranslation(), t); if (blend) { const e = at('Bip01|translation', p, t + len); p = p.map((x, i) => x + (e[i] - x) * blend); }
    move.set(travels ? [p[0] - p0[0] - go[0] * u, p[1], p[2] - p0[2] - go[1] * u] : [p[0], p[1], p[2]], f * 3);
  }
  return {frames: n, fps, seconds: +len.toFixed(3), leg: +leg.toFixed(4), stride: travels ? +Math.hypot(...go).toFixed(3) : 0, dir: travels ? go.map((v) => +v.toFixed(3)) : undefined, rot: put(rot), move: put(move), gap: +(end - from - len).toFixed(2)};
}

fs.mkdirSync(OUT, {recursive: true});
const parent = (await io.read(path.join(SRC, 'avatars/Male_Adult_04/Male_Adult_04.glb'))).getRoot().listNodes().filter((n) => BONES.includes(n.getName())).reduce((o, n) => ({...o, [n.getName()]: BONES.indexOf(n.getParentNode()?.getName())}), {});
const out = {bones: BONES.map((n) => n.replace('Bip01 ', '')), parent: BONES.map((n) => parent[n]), scale: 1.1, avatars: {}, clips: {}};
for (const [k, spec] of Object.entries(CLIPS)) for (const g of ['m', 'f']) { const c = out.clips[`${g}_${k}`] = await clip(path.join(SRC, 'clips', `${g}_${spec[0]}.glb`), spec); console.log(g, k, c.frames, c.seconds, 'stride', c.stride, c.dir || '', 'gap', c.gap); }
for (const [id, name] of Object.entries(AVATARS)) if (!ONLY || ONLY.split(',').includes(id)) out.avatars[id] = await avatar(id, name);
fs.writeFileSync(path.join(OUT, 'people.bin'), Buffer.concat(bin));
fs.writeFileSync(path.join(OUT, 'people.json'), JSON.stringify(out));
console.log('people.bin', (size / 1048576).toFixed(2), 'MB');
