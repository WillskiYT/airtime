// Packs CC0 surface scans (Poly Haven, ambientCG) into the sheets src/world/material.js stacks into two array textures.
//   NODE_LIB=dir node tools/textures.mjs SRC OUT
// Colour is stored relative to the layer's own average (average = half brightness), so the game can tint any surface to
// an exact colour. The second sheet holds normal x, normal y and roughness.
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';

const sharp = createRequire(path.resolve(process.env.NODE_LIB || '.', 'x.js'))('sharp'), [SRC, OUT] = process.argv.slice(2);
const ph = (n) => ({color: `ph/${n}_diff.jpg`, normal: `ph/${n}_nor.jpg`, rough: `ph/${n}_rough.jpg`, from: `Poly Haven ${n}`});
const ac = (n) => ({color: `ac/${n}/${n}_1K-JPG_Color.jpg`, normal: `ac/${n}/${n}_1K-JPG_NormalGL.jpg`, rough: `ac/${n}/${n}_1K-JPG_Roughness.jpg`, from: `ambientCG ${n}`});
// Grain always runs left to right; `turn` rotates a scan that comes the other way.
// chroma: how much of the scan's own colour variation to keep. gain: contrast of the light and dark parts.
export const LAYERS = [
  ['smooth', ac('Plastic013A'), {chroma: 0, gain: 0.6}], ['concrete', ph('concrete_floor_worn_001'), {chroma: 0.5, gain: 1.35}], ['plaster', ph('painted_plaster_wall'), {chroma: 0, gain: 0.8}],
  ['oak', ph('oak_veneer_01'), {chroma: 1, gain: 1, turn: true}], ['walnut', ph('black_walnut_veneer_01'), {chroma: 1, gain: 1.2}], ['brushed', ac('Metal009'), {chroma: 0, gain: 1}],
  ['cardboard', ac('Cardboard002'), {chroma: 0.5, gain: 1}], ['fabric', ac('Fabric030'), {chroma: 0, gain: 1.2}], ['leather', ph('leather_white'), {chroma: 0, gain: 1}],
  ['carpet', ac('Carpet012'), {chroma: 0.35, gain: 0.9}], ['terrazzo', ac('Terrazzo013'), {chroma: 0.8, gain: 0.8}], ['planks', ph('oak_wood_planks'), {chroma: 1, gain: 1}],
  ['tile', ac('Tiles074'), {chroma: 0, gain: 1}], ['rubber', ac('Rubber004'), {chroma: 0, gain: 1}], ['plywood', ph('plywood'), {chroma: 1, gain: 1}],
];
const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), srgb = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
const raw = async (f, n, grey = false, turn = false) => { let s = sharp(path.join(SRC, f)).resize(n, n, {fit: 'fill'}).removeAlpha(); if (turn) s = sharp(await s.png().toBuffer()).rotate(90); if (grey) s = s.greyscale(); const {data, info} = await s.raw().toBuffer({resolveWithObject: true}); return {data, c: info.channels}; };
fs.mkdirSync(OUT, {recursive: true});
let total = 0;
for (const [name, src, o] of LAYERS) {
  const N = 1024, H = 512, c = await raw(src.color, N, false, o.turn), n = await raw(src.normal, H, false, o.turn), r = await raw(src.rough, H, true, o.turn), px = N * N, mean = [0, 0, 0];
  const v = new Float32Array(px * 3);
  for (let i = 0; i < px; i++) for (let k = 0; k < 3; k++) mean[k] += v[i * 3 + k] = lin(c.data[i * c.c + k] / 255);
  mean.forEach((_, k) => { mean[k] /= px; });
  const lumM = 0.3 * mean[0] + 0.6 * mean[1] + 0.1 * mean[2], out = Buffer.alloc(px * 3);
  for (let i = 0; i < px; i++) {
    const a = v.subarray(i * 3, i * 3 + 3), l = (0.3 * a[0] + 0.6 * a[1] + 0.1 * a[2]) / lumM;
    for (let k = 0; k < 3; k++) { const e = l + (a[k] / Math.max(1e-3, mean[k]) - l) * o.chroma; out[i * 3 + k] = Math.round(255 * srgb(Math.max(0, Math.min(1, 0.5 * Math.max(0, 1 + (e - 1) * o.gain))))); }
  }
  const nr = Buffer.alloc(H * H * 3); let rm = 0;
  for (let i = 0; i < H * H; i++) { const a = n.data[i * n.c], b = n.data[i * n.c + 1]; nr[i * 3] = o.turn ? b : a; nr[i * 3 + 1] = o.turn ? 255 - a : b; rm += nr[i * 3 + 2] = r.data[i * r.c]; }
  await sharp(out, {raw: {width: N, height: N, channels: 3}}).webp({quality: 76, effort: 6}).toFile(path.join(OUT, `${name}.webp`));
  await sharp(nr, {raw: {width: H, height: H, channels: 3}}).webp({quality: 80, effort: 6}).toFile(path.join(OUT, `${name}_n.webp`));
  const kb = [`${name}.webp`, `${name}_n.webp`].map((f) => fs.statSync(path.join(OUT, f)).size / 1024); total += kb[0] + kb[1];
  console.log(name.padEnd(10), src.from.padEnd(36), 'mean', mean.map((e) => Math.round(srgb(e) * 255)).join(','), 'rough', (rm / H / H / 255).toFixed(2), kb.map((k) => k.toFixed(0)).join(' + '), 'KB');
}
console.log('total', (total / 1024).toFixed(2), 'MB');
