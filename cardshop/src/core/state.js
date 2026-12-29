// The save file: plain JSON only. Runtime-only things (customers, animation) live in sim.runtime.
import {PRODUCTS} from '../data/products.js';

export const SAVE_VERSION = 1;
const PREFIX = 'holo-harbor';

let uidCounter = 1;
export const nextUid = (state) => { state.uid = (state.uid || 0) + 1; return state.uid; };

export function newGame({shopName = 'Holo Harbor', seed = (Date.now() ^ (uidCounter++ * 7919)) | 0} = {}) {
  const s = {
    v: SAVE_VERSION, uid: 0, seed, rngState: seed, shopName, createdAt: Date.now(), playSeconds: 0,
    day: 1, minute: 480, open: false, phase: 'prep',          // phase: prep | open | closing | report
    money: 120000, xp: 0, level: 1, appeal: 0, cleanliness: 1,
    modules: [{cx: 0, cz: 0, kind: 'shop'}, {cx: 0, cz: 1, kind: 'shop'}],
    licenses: PRODUCTS.filter((p) => !p.license && !p.crafted).map((p) => p.id),
    prices: {},                                                // productId -> player price in cents
    market: {products: {}, cards: {}, trend: null},            // filled by sim: {id: {price, hist: [last 30 days]}}
    furniture: [], cartons: [], orders: [],
    cards: {}, seen: {}, graded: [], grading: [],              // cards: key -> loose copies; seen: key -> first day ever owned
    pity: 0, gradeSeq: {},                                     // packs since the last big hit; copies of each key graded so far
    crew: [], event: null, style: {wall: 'cream', floor: 'dockplate', trim: 'tangerine'}, stylesOwned: ['cream', 'dockplate', 'tangerine'],
    bills: {rent: 0, power: 0, wages: 0, due: 0}, loan: 0,
    reviews: [],                                               // newest first: {id, name, day, minute, stars, text}
    today: null, history: [],                                  // day reports, newest last, max 60
    duel: {deck: [], wins: 0, losses: 0, rank: 0},
    dust: [],                                                  // [{id, x, z, amount}]
    goals: {}, tutorial: 0, flags: {},
    friends: {}, hostName: '',                                 // co-op: id -> {name, token, can, binder}; see src/net
    totals: {customers: 0, sales: 0, revenue: 0, packs: 0, bestPull: null},
  };
  const furn = (type, x, z, rot) => s.furniture.push({uid: nextUid(s), type, x, z, rot, slots: [], cards: []});
  furn('counter', 1.7, -2.6, 3);
  furn('shelf_wall', -2.65, -3.4, 1);
  furn('shelf_wall', -2.65, -5.4, 1);
  furn('case_table', -2.5, -8.2, 1);
  furn('recycler', 2.6, -5.0, 3);
  furn('plant_fern', -2.6, -0.5, 0);
  const carton = (product, qty, x, z) => s.cartons.push({uid: nextUid(s), kind: 'stock', product, qty, furn: null, x, z, rot: 0, where: 'floor', rack: null});
  carton('pack_dawn', 32, 6.8, 2.4);
  carton('pack_dawn', 32, 7.7, 2.4);
  return s;
}

// Storage that never throws (private windows, sandboxed frames).
const mem = {};
export const store = {
  get(k) { try { const v = localStorage.getItem(`${PREFIX}:${k}`); return v ?? mem[k] ?? null; } catch { return mem[k] ?? null; } },
  set(k, v) { mem[k] = v; try { localStorage.setItem(`${PREFIX}:${k}`, v); return true; } catch { return false; } },
  del(k) { delete mem[k]; try { localStorage.removeItem(`${PREFIX}:${k}`); } catch { /* memory only */ } },
};

export const saveGame = (state, slot = 1) => store.set(`save:${slot}`, JSON.stringify({...state, savedAt: Date.now()}));
export const deleteSave = (slot) => store.del(`save:${slot}`);
export function loadGame(slot = 1) {
  const raw = store.get(`save:${slot}`);
  if (!raw) return null;
  try { return migrate(JSON.parse(raw)); } catch { return null; }
}
export function saveInfo(slot) {
  const s = loadGame(slot);
  return s && {slot, shopName: s.shopName, day: s.day, level: s.level, money: s.money, savedAt: s.savedAt || 0};
}
export function migrate(s) {
  if (!s || typeof s !== 'object' || !Array.isArray(s.furniture) || !(s.v <= SAVE_VERSION)) throw new Error('Not a Holo Harbor save');
  const base = newGame({seed: s.seed || 1});
  for (const k of Object.keys(base)) if (s[k] === undefined) s[k] = base[k];
  s.v = SAVE_VERSION;
  return s;
}
export const exportSave = (state) => btoa(unescape(encodeURIComponent(JSON.stringify(state))));
export const importSave = (code) => migrate(JSON.parse(decodeURIComponent(escape(atob(code.trim())))));

export const defaultSettings = {sensitivity: 1, fov: 72, master: 0.8, music: 0.5, sfx: 0.8, quality: 'auto', bob: true, invertY: false, fastRip: false, autoNext: false, calmSky: false, playerName: ''};
export const loadSettings = () => { try { return {...defaultSettings, ...JSON.parse(store.get('settings') || '{}')}; } catch { return {...defaultSettings}; } };
export const saveSettings = (s) => store.set('settings', JSON.stringify(s));
