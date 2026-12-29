// Downloads the people, the surface scans and the sky. Everything is optional: whatever fails to arrive is replaced by a plain
// stand-in, so the shop always opens. See assets/LICENSES.md for where each file comes from.
import {LAYER_NAMES, setSurfaces} from './material.js';
import {openPeople} from './people.js';

const ABOUT = 13.2e6;                                                       // total download in bytes, for the progress bar
const store = {people: null, sky: null, started: null};
export const loaded = store;

export function preload(onProgress = () => {}) { return (store.started ||= run(onProgress)); }

async function run(onProgress) {
  const base = new URL('assets/', document.baseURI), t0 = performance.now();
  let got = 0, last = 0;
  const tell = (v) => { if (v > last) { last = v; try { onProgress(v); } catch { /* a broken bar must not stop the load */ } } };
  async function bytes(path) {
    const r = await fetch(new URL(path, base)); if (!r.ok) throw new Error(`${r.status}`);
    if (!r.body) return r.arrayBuffer();
    const parts = [], reader = r.body.getReader(); let n = 0;
    for (;;) { const {done, value} = await reader.read(); if (done) break; parts.push(value); n += value.length; got += value.length; tell(Math.min(0.97, got / ABOUT)); }
    const out = new Uint8Array(n); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; }
    return out.buffer;
  }
  const image = async (path) => createImageBitmap(new Blob([await bytes(path)], {type: 'image/webp'}), {colorSpaceConversion: 'none', premultiplyAlpha: 'none'});
  const safe = (path, fn) => fn(path).catch((err) => { console.warn(`[world] ${path} is missing, using a stand-in (${err.message || err})`); return null; });
  // A few at a time keeps slow connections responsive.
  const queue = [], next = async () => { while (queue.length) await queue.shift()(); };
  const later = (fn) => new Promise((done) => queue.push(async () => done(await fn())));

  const meta = Promise.all([safe('people/people.json', async (p) => JSON.parse(new TextDecoder().decode(await bytes(p)))), safe('people/people.bin', bytes)]);
  const scans = Promise.all(LAYER_NAMES.flatMap((k) => [`surface/${k}.webp`, `surface/${k}_n.webp`]).map((p) => later(() => safe(p, image))));
  const space = Promise.all([later(() => safe('sky/milkyway.webp', image)), later(() => safe('sky/stars.bin', bytes))]).then(([map, stars]) => { store.sky = {map, stars}; });
  const folk = meta.then(([json, bin]) => {
    if (!json || !bin) return;
    store.people = openPeople(json, bin);
    return Promise.all(Object.keys(json.avatars).map((id) => later(async () => { const [color, normal] = await Promise.all([safe(`people/${id}.webp`, image), safe(`people/${id}_n.webp`, image)]); store.people.images[id] = {color, normal}; })));
  });
  await Promise.race([meta, new Promise((r) => setTimeout(r, 50))]);
  const work = () => Promise.all(Array.from({length: 6}, next));
  await work(); await meta; await new Promise((r) => setTimeout(r)); await work();
  const maps = await scans; await folk; await space;

  // Pack the scans into two texture stacks. A missing one becomes its own average.
  const S = 1024, SN = 512, color = new Uint8Array(S * S * 4 * LAYER_NAMES.length).fill(188), normal = new Uint8Array(SN * SN * 4 * LAYER_NAMES.length);
  const pen = (n) => { const c = document.createElement('canvas'); c.width = c.height = n; return c.getContext('2d', {willReadFrequently: true}); }, a = pen(S), b = pen(SN);
  LAYER_NAMES.forEach((_, i) => {
    const [c, n] = [maps[i * 2], maps[i * 2 + 1]];
    if (c) { a.drawImage(c, 0, 0, S, S); color.set(a.getImageData(0, 0, S, S).data, S * S * 4 * i); c.close(); }
    if (n) { b.drawImage(n, 0, 0, SN, SN); normal.set(b.getImageData(0, 0, SN, SN).data, SN * SN * 4 * i); n.close(); }
    else for (let k = 0; k < SN * SN; k++) normal.set([128, 128, 128, 255], (SN * SN * i + k) * 4);
  });
  setSurfaces(color, normal, S, SN);
  tell(1);
  return {people: !!store.people, ms: Math.round(performance.now() - t0)};
}
