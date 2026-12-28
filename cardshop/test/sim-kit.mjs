// Shared by the sim-*.test.mjs files: a stub card module, a ledger that counts every unit and card, a crowd watch and an automated player.
import test from 'node:test';
import assert from 'node:assert/strict';
import {newGame, migrate} from '../src/core/state.js';
import {createRng, hash} from '../src/core/rng.js';
import {createBus} from '../src/core/bus.js';
import * as L from '../src/core/layout.js';
import {PRODUCTS, PRODUCT} from '../src/data/products.js';
import {FURN, FURNITURE} from '../src/data/furniture.js';
import {CREW} from '../src/data/crew.js';
import {EVENTS} from '../src/data/events.js';
import {STYLES} from '../src/data/styles.js';
import {createSim} from '../src/sim/index.js';
import * as real from '../src/data/cards.js';

// A tiny card module with the same shape as src/data/cards.js, so the sim is tested apart from the real card list.
const ELEMENTS = ['flare', 'frost', 'void', 'bloom', 'pulse', 'ore'].map((id) => ({id, name: id, color: '#fff'}));
export const stub = {
  ELEMENTS,
  FINISHES: ['Standard', 'Holo', 'Nebula', 'Solar', 'Eclipse', 'Supernova'].map((name, id) => ({id, name})),
  cardInfo(key) {
    const m = /^(dawn|rings|abyss|fall)-(\d\d)-([0-5])$/.exec(key), n = m && +m[2];
    if (!m || n < 1 || n > 36) throw new Error(`Unknown card key: ${key}`);
    return {key, set: m[1], num: m[2], finish: +m[3], name: `Card ${n}`, rarity: 'common', element: ELEMENTS[n % 6].id, species: {}};
  },
  allKeys: (set) => ['dawn', 'rings', 'abyss', 'fall'].filter((s) => !set || s === set).flatMap((s) => Array.from({length: 216}, (_, i) => `${s}-${String(Math.floor(i / 6) + 1).padStart(2, '0')}-${i % 6}`)),
  rollPack(id, rng, {pity}) {
    const keys = Array.from({length: 7}, () => `${PRODUCT[id].set}-${String(rng.int(1, 36)).padStart(2, '0')}-${rng.chance(0.15) ? rng.int(1, 3) : 0}`);
    return {keys, kind: 'normal', pity: pity + 1};
  },
  latentGrade: (key, seed, n) => ({grade: 1 + Math.abs(hash(`${key}${seed}${n}`)) % 10, clues: [{part: 'corners', wear: 1}, {part: 'edges', wear: 0}, {part: 'surface', wear: 2}, {part: 'centring', wear: 0}]}),
  gradeRange: () => [1, 10],
  baseValue: (key) => 20 + 60 * (+key.slice(-1)) ** 2,
  gradeMultiplier: (g) => 0.4 + g * 0.12,
  excitement: (key) => +key.slice(-1),
  duelStats: (key) => ({element: stub.cardInfo(key).element, power: 1 + +key.slice(-4, -2) % 3, guard: 3, phase: 1 + +key.slice(-4, -2) % 3, ability: {id: 'none', name: '', text: ''}}),
};

export function boot({seed = 7, cards = stub, state = null} = {}) {
  state ||= newGame({shopName: 'Test', seed});
  const bus = createBus(), rng = createRng(state.rngState), events = {};
  bus.on('*', (type) => { events[type] = (events[type] || 0) + 1; });
  const sim = createSim({state, bus, rng, cards});
  return {state, bus, rng, sim, cards, events, S: sim._test};
}
export const reload = (g) => boot({cards: g.cards, state: migrate(JSON.parse(JSON.stringify(g.state)))});
export const run = (g, secs, dt = 0.1, each = null) => { for (let t = 0; t < secs - 1e-9; t += dt) { g.sim.tick(dt); each?.(); } };
export const rich = (g, level = 30, money = 1e8) => { g.state.level = level; g.state.money = money; return g; };
export const good = (r) => { assert.equal(r.ok, true, r.reason); return r; };
export const bad = (r, like) => { assert.equal(r.ok, false, 'should have been refused'); assert.ok(typeof r.reason === 'string' && r.reason.length > 3); if (like) assert.match(r.reason, like); return r; };
export const kit = (g, furn) => g.S.addCarton({kind: 'furniture', furn, qty: 1}, 4, 3).uid;
export const box = (g, product, qty = PRODUCT[product].carton) => g.S.addCarton({product, qty}, 4, 3).uid;

// ---- Counting everything ----------------------------------------------------------------------------------------------
export function census(g) {
  const {state} = g, units = {}, n = (id, k) => { if (id && k) units[id] = (units[id] || 0) + k; };
  let cards = Object.values(state.cards).reduce((a, b) => a + b, 0) + state.graded.length + state.grading.reduce((a, s) => a + s.keys.length, 0);
  const holds = (o) => { for (const s of o.slots || []) if (s) n(s.product, s.qty); cards += (o.cards || []).filter(Boolean).length; for (const q of o.extra?.queue || []) n(q.product, q.qty); cards += o.extra?.out.length || 0; };
  for (const f of state.furniture) holds(f);
  for (const c of state.cartons) { n(c.product, c.qty); if (c.contents) holds(c.contents); }
  for (const o of state.orders) for (const l of o.lines) if (l.product) n(l.product, l.cartons * PRODUCT[l.product].carton);
  for (const bag of Object.values(state.bags)) for (const i of bag) if (i.type === 'card') cards++; else n(i.id, 1);
  for (const load of Object.values(state.carry)) for (const s of load) n(s.product, s.qty);
  return {units, cards};
}
// Every doorway goods and cards can use is wrapped once; the census must always equal the ledger.
export function ledger(g) {
  const {S, sim} = g, start = census(g), book = {units: start.units, cards: start.cards};
  const add = (id, k) => { book.units[id] = (book.units[id] || 0) + k; };
  const wrap = (o, k, fn) => { const was = o[k]; o[k] = (...a) => { const before = fn.before?.(...a), r = was(...a); fn.after(r, a, before); return r; }; };
  wrap(S, 'recordItem', {after: (_, [i]) => { if (i.type === 'card') book.cards--; else add(i.id, -1); }});
  wrap(S, 'openPack', {after: (r, [id]) => { add(id, -1); book.cards += r.keys.length; }});
  wrap(S, 'relief', {before: () => g.state.stats.relief || 0, after: (_, a, b) => { if ((g.state.stats.relief || 0) > b) add('pack_dawn', 64); }});
  wrap(sim, 'order', {after: (r, [lines]) => { if (r.ok) for (const l of lines) if (l.product) add(l.product, l.cartons * PRODUCT[l.product].carton); }});
  wrap(sim, 'recycle', {before: (uid) => { const c = S.carton(uid); return c && {...c}; }, after: (r, a, c) => { if (r.ok && c.product) add(c.product, -c.qty); }});
  wrap(sim, 'sellBulk', {after: (r) => { if (r.ok) { add('bulk_l', r.crates); add('bulk_s', r.tins); book.cards -= r.used; } }});
  wrap(sim, 'fuse', {after: (r) => { if (r.ok) book.cards -= 4; }});
  wrap(sim, 'fillContract', {before: (id) => g.state.contracts.find((c) => c.id === id)?.needs, after: (r, a, needs) => { if (r.ok) for (const n of needs) if (n.product) add(n.product, -n.qty); else book.cards -= n.qty; }});
  wrap(sim, 'respond', {before: (id) => { const o = g.sim.runtime.offers[id]; return o && {...o}; }, after: (r, a, o) => { if (r.ok && r.result === 'accepted') book.cards += o.gives.length - o.wants.length; }});
  return () => {
    const now = census(g);
    for (const id of new Set([...Object.keys(now.units), ...Object.keys(book.units)])) assert.equal(now.units[id] || 0, book.units[id] || 0, `${id} on day ${g.state.day}, minute ${g.state.minute.toFixed(1)}`);
    assert.equal(now.cards, book.cards, `cards on day ${g.state.day}, minute ${g.state.minute.toFixed(1)}`);
    sound(g);
  };
}
// Nothing negative, nothing fractional, nothing overfull.
export function sound({state, S}) {
  const whole = (n, what) => assert.ok(Number.isSafeInteger(n) && n >= 0, `${what} is ${n}`);
  whole(state.money, 'money'); whole(state.loan, 'loan'); whole(state.xp, 'xp');
  for (const k of ['rent', 'power', 'wages']) whole(state.bills[k], k);
  for (const [k, n] of Object.entries(state.cards)) { whole(n, k); assert.ok(n > 0); assert.ok(state.seen[k], `${k} was never marked as seen`); }
  for (const c of state.cartons) { whole(c.qty, 'carton'); if (c.product) assert.ok(c.qty <= PRODUCT[c.product].carton, 'overfull carton'); }
  for (const f of state.furniture) {
    f.slots.forEach((s, i) => { if (s) { whole(s.qty, 'slot'); assert.ok(s.qty <= S.slotCap(f, i, s.product), 'overfull slot'); assert.ok(state.prices[s.product] > 0); } });
    for (const c of f.cards) if (c) whole(c.price, 'card price');
  }
  const uids = [...state.furniture, ...state.cartons, ...state.graded].map((o) => o.uid);
  assert.equal(new Set(uids).size, uids.length, 'uids repeat');
  const racked = state.cartons.filter((c) => c.where === 'rack').map((c) => `${c.rack.uid}:${c.rack.slot}`);
  assert.equal(new Set(racked).size, racked.length, 'two cartons in one rack space');
}
// Nobody inside furniture or walls, and nobody going nowhere.
export function crowdWatch(g) {
  const seen = new Map(), S = g.S;
  let peak = 0, worst = 0;
  const look = (dt) => {
    peak = Math.max(peak, g.sim.runtime.customers.length);
    for (const p of [...g.sim.runtime.customers, ...g.sim.runtime.crew]) {
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z) && Number.isFinite(p.heading), `${p.id} has no position`);
      assert.ok(!S.nav.blocked(p.x, p.z, 0.19), `${p.id} (${p.do}/${p.then}) is inside something at ${p.x.toFixed(2)}, ${p.z.toFixed(2)}`);
      let o = seen.get(p);
      if (!o) seen.set(p, o = {x: p.x, z: p.z, t: 0, life: 0});
      o.life += dt;
      if (Math.hypot(p.x - o.x, p.z - o.z) > 0.15 || p.do !== 'walk') { o.x = p.x; o.z = p.z; o.t = 0; } else o.t += dt;
      worst = Math.max(worst, o.t);
      assert.ok(o.t < 13, `${p.id} has been walking on the spot at ${p.x.toFixed(2)}, ${p.z.toFixed(2)} towards ${p.then}`);
      if (p.kind !== 'crew') assert.ok(o.life < 900, `${p.id} never leaves (${p.do}/${p.then})`);
    }
  };
  return {look, stats: () => ({peak, worst})};
}

// ---- A person playing ---------------------------------------------------------------------------------------------------
// One pair of hands. Every job takes about as long as it would take with a mouse, prices follow the tablet's suggestion.
export function createPlayer(g, style = {}) {
  const {state, sim, S} = g, dice = createRng(state.seed + 99), live = sim.runtime;
  const opt = {rip: 1, ...style}, me = {busy: 0, till: null, ordered: 0};
  const free = (c) => c.kind === 'stock' && c.qty > 0 && c.where !== 'held';
  const back = (id) => state.cartons.reduce((n, c) => n + (free(c) && c.product === id ? c.qty : 0), 0);
  const shelf = (id) => state.furniture.reduce((n, f) => n + f.slots.reduce((k, s) => k + (s?.product === id ? s.qty : 0), 0), 0);
  const coming = (id) => state.orders.reduce((n, o) => n + o.lines.reduce((k, l) => k + (l.product === id ? l.cartons * PRODUCT[id].carton : 0), 0), 0);
  const slots = () => state.furniture.flatMap((f) => f.slots.map((s, slot) => ({f, slot, s})));
  const daily = (id) => { const h = state.history.slice(-3); return h.length ? h.reduce((n, d) => n + (d.sales[id]?.qty || 0), 0) / h.length : 0; };
  const count = (id) => state.furniture.filter((f) => f.type === id).length;

  function placeKit(c) {
    const t = FURN[c.furn], base = new Set(sim.reachable().blocked), byWall = t.mount === 'wall' || !t.flat && !t.seats.length && t.id !== 'counter' && !t.slots.some((s) => s.face === -1);
    for (let i = 0; i < 90; i++) {
      const m = dice.pick(state.modules.filter((o) => t.rackSlots.length || o.kind === 'shop'));
      let x = m.cx * 6 + dice.range(-2.8, 2.8), z = -m.cz * 6 - dice.range(0.2, 5.8), rot = dice.int(0, 3);
      if (byWall) { const w = L.snapToWall(state, c.furn, x, z, 3); if (!w) continue; ({x, z, rot} = w); }
      const r = sim.place(c.uid, x, z, rot);
      if (!r.ok) continue;
      if (!r.warn && sim.reachable().blocked.every((u) => base.has(u))) return true;
      const again = sim.pack(r.uid);
      if (!again.ok) return true;
      c = S.carton(again.uid);
    }
    return false;
  }
  function fillShelf(full) {                                             // one trip; returns the seconds it took
    const list = slots().filter((o) => o.s).map((o) => ({...o, cap: S.slotCap(o.f, o.slot, o.s.product)})).filter((o) => (full ? o.s.qty / o.cap < full : o.s.qty < o.cap) && back(o.s.product) > 0).sort((a, b) => a.s.qty / a.cap - b.s.qty / b.cap);
    let to = list[0];
    const empty = slots().find((o) => !o.s);
    if (empty) {
      const cap = (id) => S.slotCap(empty.f, empty.slot, id);
      const need = PRODUCTS.filter((p) => back(p.id) > 0 && cap(p.id) > 0).map((p) => { const k = slots().filter((o) => o.s?.product === p.id).length; return [p.id, k ? daily(p.id) / (k * cap(p.id)) : 99]; }).sort((a, b) => b[1] - a[1])[0];
      if (need && (need[1] > 0.7 || !to)) to = {...empty, s: {product: need[0]}};
    }
    if (!to) return 0;
    const c = state.cartons.filter((o) => free(o) && o.product === to.s.product).sort((a, b) => a.qty - b.qty)[0];
    if (!sim.pickUp(c.uid).ok) return 0;
    const r = sim.stockSlot(to.f.uid, to.slot, c.uid, 64);
    if (state.cartons.includes(c)) sim.putDown(c.uid, to.f.x, to.f.z, 0);
    return r.ok ? 5 + r.moved * 0.12 : 0.5;
  }
  function showCards() {
    let secs = 0;
    const keys = Object.keys(state.cards).filter((k) => S.spare(k) > 0).map((k) => [k, sim.cardValue({key: k})]).filter((e) => e[1] >= 25).sort((a, b) => b[1] - a[1]);
    for (const f of state.furniture) if (FURN[f.type].cardSlots.length && !FURN[f.type].gradedOnly && !FURN[f.type].notForSale) f.cards.forEach((c, slot) => {
      if (c || !keys.length) return;
      const [key, v] = keys[0];
      if (S.spare(key) <= 1) keys.shift();
      if (sim.showCard(f.uid, slot, {key, grade: null, uid: null}, Math.max(1, Math.round(v * 1.06))).ok) secs += 1.6;
    });
    return secs;
  }
  const keep = () => (S.rentToday() + S.powerToday() + S.wagesToday()) * 1.5 + 8000 + sim.billsInfo().owed;
  function office() {                                                    // the tablet, before opening
    let secs = 10;
    const {level} = state;
    if (state.bills.due && state.money > sim.billsInfo().owed + 15000) sim.payBills();
    for (const t of sim.goals()) if (t.done && !t.claimed) sim.claimGoal(t.id);
    if (state.loan && state.money > keep() * 4) sim.repayLoan(Math.min(state.loan, state.money - Math.ceil(keep() * 3)));
    const lines = [];
    let spend = 0;
    for (const id of state.licenses.slice().sort((a, b) => daily(b) - daily(a))) {
      const p = PRODUCT[id], rate = Math.max(daily(id) * 1.15, p.cat === 'pack' ? 16 : p.carton * 0.6);
      const n = Math.min(12, Math.max(0, Math.ceil((rate - back(id) - shelf(id) - coming(id)) / p.carton))), cost = n * p.carton * sim.unitCost(id);
      if (n && spend + cost < state.money - (state.day === 1 ? 20000 : 0)) { lines.push({product: id, cartons: n}); spend += cost; }
    }
    if (lines.length) { sim.order(lines); secs += 4; }
    const pending = (id) => state.cartons.some((c) => c.furn === id) || state.orders.some((o) => o.lines.some((l) => l.furn === id));
    const buy = (id) => { const t = FURN[id]; if (level >= t.level && !pending(id) && state.money - t.cost >= keep() && sim.order([{furn: id, qty: 1}]).ok) secs += 2; };
    const shops = state.modules.filter((m) => m.kind === 'shop').length, load = state.furniture.filter((f) => FURN[f.type].mount !== 'wall').length / shops, labels = slots().length;
    const shelfType = level >= 11 ? 'shelf_tall' : level >= 4 && dice.chance(0.3) ? 'shelf_double' : 'shelf_wall';
    if (labels < state.licenses.length * 1.2 + 3 && state.money - 20000 > keep() * 0.4 && !pending('shelf_wall') && !pending('shelf_tall') && sim.order([{furn: shelfType, qty: 1}]).ok) secs += 2;
    for (const c of sim.crewList()) if (!c.hired && c.level <= level && state.crew.length < Math.min(6, level / 3.6) && state.money - c.hire > keep() + c.wage * 3) { if (sim.hire(c.id).ok) assign(); break; }
    const crowd = state.history.at(-1)?.walkouts.find((w) => w.code === 'crowd')?.count || 0, waiting = state.cartons.filter((c) => c.kind === 'furniture').length, mq = sim.moduleQuote();
    if ((crowd > 6 || waiting) && level >= mq.level && state.money - mq.cost > keep() * 0.6 && state.modules.length < 16) { const s = dice.pick(mq.spots); sim.buyModule(s.cx, s.cz, level >= 8 && shops > 3 && shops === state.modules.length ? 'storage' : 'shop'); }
    for (const p of PRODUCTS.filter((x) => x.license && !state.licenses.includes(x.id) && x.license.level <= level).sort((a, b) => a.license.cost - b.license.cost)) {
      if (state.money - p.license.cost - p.cost * p.carton < keep()) break;
      if (sim.buyLicense(p.id).ok) { sim.order([{product: p.id, cartons: 1}]); secs += 3; }
    }
    if (load < 6.5 && waiting < 2) {
      if (labels < state.licenses.length * 1.5 + 3) buy(shelfType);
      const wish = [['play_small', Math.min(4, level / 4)], ['play_big', level >= 20 ? 2 : 1], ['case_table', level >= 8 ? 2 : 1], ['rack_small', level >= 7 ? 2 : 1], ['case_glass', 1], ['purifier', shops / 3], ['counter', level >= 18 ? 3 : level >= 9 ? 2 : 1], ['plant_fern', 2], ['lamp_orb', 2], ['tank_jelly', 1], ['arcade_pod', 1], ['statue_drift', 1], ['bench', 1]];
      for (const [id, n] of wish) if (count(id) < n) buy(id);
    }
    if (!count('sign_neon')) buy('sign_neon');
    if (level >= 5 && dice.chance(0.5)) { const e = sim.eventList().filter((x) => x.open && x.cost < state.money * 0.05).pop(); if (e) sim.setEvent(e.id); }
    sim.tableFee(sim.tableFee().usual);
    for (const c of sim.contracts()) if (!c.active && c.needs.every((n) => n.product)) sim.acceptContract(c.id); else if (c.ready) sim.fillContract(c.id);
    if (count('bench')) { const spare = []; for (const k of Object.keys(state.cards)) if (sim.cardValue({key: k}) < 25 * (1 + level / 8)) for (let i = 1; i < S.spare(k); i++) spare.push(k); if (spare.length >= 50) sim.sellBulk(spare); }
    sim.gradeCollect();
    return secs;
  }
  function assign() {
    const plan = ['checkout', 'stock', 'auto', 'checkout', 'clean', 'stock'];
    state.crew.forEach((c, i) => sim.assign(c.id, plan[i]));
    if (state.crew.length >= 2) sim.setCardRefill({minValue: 25, maxValue: 100000, keepOne: true, markup: 6});
  }
  const price = () => { for (const id of Object.keys(state.prices)) sim.setPrice(id, sim.suggest(id)); for (const id of state.licenses) sim.setPrice(id, sim.suggest(id)); };
  const kits = () => { let secs = 0; for (const c of state.cartons.filter((o) => o.kind === 'furniture' && o.where === 'floor')) if (placeKit(c)) secs += 8; return secs; };
  function reorder() {
    const lines = [];
    let left = state.money - 5000;
    for (const id of state.licenses) { const p = PRODUCT[id], have = back(id) + shelf(id) + coming(id), n = have < daily(id) * 0.45 || have < 3 ? 1 + Math.floor(daily(id) * 0.5 / p.carton) : 0, cost = n * p.carton * sim.unitCost(id); if (n && cost < left) { lines.push({product: id, cartons: n}); left -= cost; } }
    return lines.length && sim.order(lines).ok ? 5 : 0;
  }
  function act() {                                                       // the next job while people are around
    const till = state.furniture.filter((f) => f.type === 'counter').map((f) => ({f, c: live.counters[f.uid]})).filter((o) => o.c && (!o.c.operator || o.c.operator === 'player')).map((o) => ({...o, n: o.c.queue.length + (o.c.customerId ? 1 : 0)})).sort((a, b) => b.n - a.n)[0];
    if (till?.n) {
      const {f, c} = till;
      if (c.operator !== 'player') { good(sim.manCounter(f.uid, 'player')); me.till = f.uid; return 1.6; }
      if (!c.customerId) return 0.4;
      if (c.phase === 'scan') { good(sim.scan(f.uid, c.items.findIndex((i) => !i.scanned))); return 0.55; }
      const tap = c.method === 'tap';
      good(tap ? sim.charge(f.uid, c.total) : sim.giveChange(f.uid, c.changeDue));
      return tap ? 2.2 : 3.2;
    }
    if (me.till !== null) { sim.manCounter(me.till, null); me.till = null; }
    const o = Object.values(live.offers)[0];
    if (o) {
      const v = (l) => l.reduce((n, r) => n + sim.cardValue(r), 0), worth = o.kind === 'buy' ? v(o.wants) : v(o.gives) - v(o.wants), fair = o.kind === 'buy' ? o.ask >= worth * 0.95 : worth >= o.ask * 1.1;
      sim.respond(o.customerId, fair ? {accept: true} : {counter: Math.max(0, Math.round(o.kind === 'buy' ? worth : worth * 0.85))});
      return 4;
    }
    const s = fillShelf(0.55);
    if (s) return s;
    if (state.dust.length && state.cleanliness < 0.9) { const d = state.dust[0]; for (let i = 0; i < 6 && state.dust.includes(d); i++) sim.clean(d.x, d.z, 0.1); return 1.5; }
    const cs = showCards();
    if (cs) return cs;
    const packs = state.cartons.find((c) => c.where === 'floor' && PRODUCT[c.product]?.cat === 'pack' && c.qty);
    if (packs && state.minute > 700 && S.today().ripped < opt.rip * (4 + state.level / 2) && back(packs.product) > 30) { sim.ripFrom({carton: packs.uid}); return 4; }
    if (state.minute > 800 && state.minute < 830) return 3 + kits();
    if (state.minute - me.ordered > 90 || me.ordered > state.minute) { me.ordered = state.minute; return 0.5 + reorder(); }
    return 0.5;
  }
  const spend = (secs, dt) => run(g, secs, dt, () => { g.look?.(dt); state.playSeconds += dt; });
  me.day = (dt = 0.1) => {
    if (state.phase === 'report') good(sim.startNextDay());
    price();
    spend(office() + 13, dt);
    let work = kits();
    for (let i = 0, s; i < 60 && (s = fillShelf(0)); i++) work += s;
    spend(work + showCards(), dt);
    price();
    good(sim.setOpen(true));
    me.busy = 0;
    const step = () => { if ((me.busy -= dt) <= 0) me.busy = act(); spend(dt, dt); };
    while (state.phase === 'open') step();
    me.closing = 0;
    while (live.customers.some((p) => p.entered && !p.leaving)) { step(); me.closing += dt; assert.ok(me.closing < 200, 'the shop never empties'); }
    if (me.till !== null) { sim.manCounter(me.till, null); me.till = null; }
    return good(sim.finishDay()).report;
  };
  return me;
}

// Lines never stand in the doorway, in a gate between modules, or inside something.
export function linesClear({S, state}) {
  const gates = L.clearZones(state).slice(1);
  for (const p of S.allLineSpots()) {
    assert.ok(!(Math.abs(p.x) < 1.3 && p.z > -1.5), `a line blocks the entrance at ${p.x.toFixed(2)}, ${p.z.toFixed(2)}`);
    assert.ok(!S.nav.blocked(p.x, p.z, 0.2), 'a line runs through something');
  }
  for (const f of S.counters()) for (const p of S.line(f.uid).slice(1)) assert.ok(!gates.some((g) => p.x > g.x0 && p.x < g.x1 && p.z > g.z0 && p.z < g.z1), 'a line blocks a gate');
}

export const openWith = (g, product = 'pack_dawn') => {                         // a stocked, open shop with one shopper at the counter
  const {sim, state} = g, shelf = state.furniture.find((f) => f.type === 'shelf_wall');
  if (!shelf.slots[0]) for (const [i, c] of state.cartons.filter((o) => o.product === product).entries()) sim.stockSlot(shelf.uid, i, c.uid, 20);
  if (state.phase === 'prep') good(sim.setOpen(true));
  const uid = state.furniture.find((f) => f.type === 'counter').uid, c = sim.runtime.counters[uid];
  for (let i = 0; i < 4000 && !c.customerId; i++) sim.tick(0.1);
  assert.ok(c.customerId, 'somebody comes to pay');
  return {uid, c};
};

export {test, assert, L, real, newGame, migrate, createRng, PRODUCTS, PRODUCT, FURN, FURNITURE, CREW, EVENTS, STYLES};
