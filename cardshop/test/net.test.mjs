// Co-op without a network: a host and friends joined by lines that carry text with a delay, like the real thing.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createBus} from '../src/core/bus.js';
import {createRng} from '../src/core/rng.js';
import {newGame, migrate} from '../src/core/state.js';
import {createSim} from '../src/sim/index.js';
import * as cards from '../src/data/cards.js';
import {createHost} from '../src/net/host.js';
import {createGuest, enter} from '../src/net/guest.js';
import {COMMANDS, cleanName, read} from '../src/net/rules.js';

const wire = [];                                                          // [due step, function]
let step = 0;
function pair(lag = 1) {
  const end = () => ({onText: null, onClose: null, shut: false});
  const a = end(), b = end(), join = (from, to) => {
    from.send = (text) => { if (!from.shut) wire.push([step + lag, () => { if (!to.shut) to.onText?.(text); }]); };
    from.close = () => { if (from.shut) return; from.shut = true; wire.push([step + lag, () => { if (!to.shut) { to.shut = true; to.onClose?.(); } }]); };
  };
  join(a, b); join(b, a);
  return [a, b];
}
function shop(seed = 5, change = () => {}) {
  const state = newGame({seed}); change(state);
  const bus = createBus(), sim = createSim({state, bus, rng: createRng(3), cards}), heard = [];
  let t = 0;
  const host = createHost({state, sim, bus, name: 'Host', me: () => ({x: 0, z: -2, heading: 0, anim: 'idle', look: {seed: 1}}), now: () => t});
  bus.on('*', (type, p) => heard.push([type, p]));
  const peers = [];
  const world = {state, bus, sim, host, peers, heard,
    async run(n = 6, dt = 0.05) { for (let i = 0; i < n; i++) { step++; t += dt * 1000; for (const w of wire.splice(0)) if (w[0] <= step) w[1](); else wire.push(w); sim.tick(dt); host.update(dt); for (const p of peers) p.net.update(dt); await null; await null; await null; } },
    async join(name, token = null, lag = 1) {
      const [h, g] = pair(lag), box = {}; host.open(h);
      enter(g, {name, tokenFor: () => token, keepToken: (s, v) => { box.token = v; }}).then((joined) => {
        const gb = createBus(), gs = createSim({state: joined.state, bus: gb, rng: createRng(9), cards, me: joined.id}); box.heard = []; gb.on('*', (type, p) => box.heard.push([type, p]));
        Object.assign(box, {state: joined.state, bus: gb, sim: gs, id: joined.id, ended: null, line: g}); box.net = createGuest({joined, state: joined.state, sim: gs, bus: gb, me: () => box.pose || null, onEnd: (r) => { box.ended = r; }}); peers.push(box);
      }, (e) => { box.error = e.message; });
      for (let i = 0; i < 40 && !box.net && !box.error; i++) { await world.run(1); await new Promise((r) => setTimeout(r, 0)); }
      return box;
    }};
  return world;
}
const SHARED = ['cartons', 'furniture', 'money', 'prices', 'modules', 'licenses', 'style', 'level', 'phase', 'open', 'day'];
function agree(w, g) {
  for (const k of SHARED) assert.deepEqual(JSON.parse(JSON.stringify(g.state[k])), JSON.parse(JSON.stringify(w.state[k])), k);
  const b = w.state.friends[g.id].binder;
  for (const k of ['cards', 'seen', 'graded', 'duel']) assert.deepEqual(g.state[k], b[k], `binder ${k}`);
}

test('a friend gets the same shop with an empty binder, and secrets stay home', async () => {
  const w = shop(5, (s) => { s.cards['dawn-01-0'] = 3; }), g = await w.join('Sam');
  assert.ok(g.net, g.error); agree(w, g);
  assert.deepEqual(g.state.cards, {}); assert.deepEqual(g.state.friends, {});
  assert.ok(!JSON.stringify(g.state).includes(w.state.friends[g.id].token));
  assert.equal(w.state.cards['dawn-01-0'], 3);
  assert.equal(w.sim.runtime.mates.length, 1); assert.equal(g.sim.runtime.mates[0].name, 'Host');
});

test('carrying and stocking show at once and end up the same on both sides', async () => {
  const w = shop(), g = await w.join('Sam', null, 3), c = g.state.cartons[0].uid, f = g.state.furniture.find((x) => x.type === 'shelf_wall').uid;
  assert.ok(g.sim.pickUp(c).ok); assert.ok(g.sim.holds(g.state.cartons.find((x) => x.uid === c)));
  let n = 0;
  for (let i = 0; i < 9; i++) { assert.ok(g.sim.stockSlot(f, 0, c).ok); n++; await w.run(1); assert.equal(g.state.furniture.find((x) => x.uid === f).slots[0].qty, n, 'never flickers back'); }
  await w.run(14); agree(w, g);
  assert.equal(w.state.furniture.find((x) => x.uid === f).slots[0].qty, 9);
  assert.equal(w.sim.pickUp(c).ok, false, 'the host cannot take it out of their hands');
  assert.ok(w.sim.pickUp(w.state.cartons.find((x) => x.uid !== c).uid).ok, 'but can carry another');
  assert.ok(g.sim.putDown(c, 1, -4, 0).ok); await w.run(12); agree(w, g);
  assert.equal(w.state.cartons.find((x) => x.uid === c).who, undefined);
});

test('two people grab the same carton: one gets it, the other is told', async () => {
  const w = shop(), a = await w.join('Ana'), b = await w.join('Ben'), c = w.state.cartons[0].uid;
  assert.ok(a.sim.pickUp(c).ok); assert.ok(b.sim.pickUp(c).ok);
  await w.run(14); agree(w, a); agree(w, b);
  const owner = w.state.cartons.find((x) => x.uid === c).who; assert.equal(owner, a.id);
  assert.ok(b.heard.some(([t, p]) => t === 'friend:refused' && /holding/.test(p.reason)));
});

test('packs a friend rips land in their own binder', async () => {
  const w = shop(), g = await w.join('Sam'), c = w.state.cartons[0], before = JSON.stringify(w.state.cards), p = g.sim.ripFrom({carton: c.uid});
  let r; p.then((x) => { r = x; }); await w.run(10);
  assert.ok(r.ok); assert.equal(r.keys.length, 7); assert.equal(r.left, 31); agree(w, g);
  assert.equal(JSON.stringify(w.state.cards), before); assert.equal(Object.values(g.state.cards).reduce((x, y) => x + y, 0), 7);
  assert.equal(w.heard.filter(([t]) => t === 'card:new').length, 0, 'the host does not hear about them');
  assert.ok(g.heard.some(([t]) => t === 'card:new'));
});

test('switches: refused on both sides, allowed after the host says so', async () => {
  const w = shop(), g = await w.join('Sam'), send = (c, a) => g.line.send(JSON.stringify({t: 'cmd', n: 900, c, a}));
  assert.match(g.sim.setPrice('pack_dawn', 500).reason, /not let you/); assert.match(g.sim.finishDay().reason, /Only the host/);
  const was = JSON.stringify([w.state.prices, w.state.money, w.state.phase]);
  send('setPrice', ['pack_dawn', 1]); send('order', [[{product: 'pack_dawn', cartons: 1}], {}]); send('setOpen', [true]); send('finishDay', []); send('relocate', []); send('tick', [100]); send('as', [null]); send('release', ['x']); send('constructor', []); send('__proto__', []);
  await w.run(8); assert.equal(JSON.stringify([w.state.prices, w.state.money, w.state.phase]), was);
  w.host.allow(g.id, 'prices', true); w.host.allow(g.id, 'money', true); await w.run(8);
  assert.ok(g.sim.setPrice('pack_dawn', 500).ok); assert.ok(g.sim.order([{product: 'pack_dawn', cartons: 1}], {}).ok); await w.run(12);
  assert.equal(w.state.prices.pack_dawn, 500); assert.equal(w.state.orders.length, 1); agree(w, g);
  w.host.allow(g.id, 'rip', false); await w.run(8); let r; g.sim.ripFrom({carton: w.state.cartons[0].uid}).then((x) => { r = x; }); await w.run(3); assert.equal(r.ok, false);
});

test('a friend can run the till, and only one person at a time', async () => {
  const w = shop(5, (s) => { for (const f of s.furniture) if (f.type === 'shelf_wall') f.slots = Array.from({length: 6}, () => ({product: 'pack_dawn', qty: 10})); }), g = await w.join('Sam'), till = w.state.furniture.find((f) => f.type === 'counter').uid;
  w.sim.setPrice('pack_dawn', w.sim.marketPrice('pack_dawn')); assert.ok(w.sim.setOpen(true).ok); assert.ok(g.sim.manCounter(till, 'player').ok); await w.run(6);
  assert.equal(w.sim.runtime.counters[till].operator, g.sim.me()); assert.equal(w.sim.manCounter(till, 'player').ok, false);
  const money = w.state.money; let sold = 0;
  for (let i = 0; i < 6000 && sold < 3; i++) {
    await w.run(1, 0.1); const c = g.sim.runtime.counters[till];
    if (c.phase === 'scan') { const k = c.items.findIndex((x) => !x.scanned); if (k >= 0) g.sim.scan(till, k); } else if (c.phase === 'pay') { if (c.method === 'tap') g.sim.charge(till, c.total); else g.sim.giveChange(till, c.changeDue); }
    sold = w.heard.filter(([t]) => t === 'counter:done').length;
  }
  assert.ok(sold >= 3, `sold ${sold}`); assert.ok(w.state.money > money); assert.ok(g.heard.some(([t]) => t === 'counter:done'));
  await w.run(10, 0.01); agree(w, g); assert.equal(g.sim.runtime.customers.length, w.sim.runtime.customers.length);
});

test('leaving puts things down, coming back keeps the binder, removal sticks', async () => {
  const w = shop(), g = await w.join('Sam'), c = w.state.cartons[0].uid;
  g.sim.ripFrom({carton: w.state.cartons[1].uid}); g.sim.pickUp(c); g.sim.manCounter(w.state.furniture[0].uid, 'player'); await w.run(8);
  const binder = structuredClone(w.state.friends[g.id].binder); g.net.close(); w.peers.length = 0; await w.run(8);
  assert.equal(w.host.live, false); assert.equal(w.state.cartons.find((x) => x.uid === c).where, 'floor'); assert.equal(Object.values(w.sim.runtime.counters)[0].operator, null);
  const saved = migrate(JSON.parse(JSON.stringify(w.state))); assert.deepEqual(saved.friends[g.id].binder, binder);
  const h = await w.join('Sam again', g.token); assert.equal(h.id, g.id); assert.deepEqual(h.state.cards, binder.cards);
  w.host.kick(h.id); await new Promise((r) => setTimeout(r, 350)); await w.run(6); assert.match(h.ended, /removed/); w.peers.length = 0;
  const again = await w.join('Sam', g.token); assert.match(again.error, /removed/);
});

test('cards on show and gifts find their owner', async () => {
  const w = shop(), g = await w.join('Sam'), table = w.state.furniture.find((f) => f.type === 'case_table').uid;
  g.sim.ripFrom({carton: w.state.cartons[0].uid}); await w.run(8); const [a, b] = Object.keys(g.state.cards);
  assert.ok(g.sim.showCard(table, 0, {key: a, grade: null, uid: null}, 500).ok); await w.run(8); agree(w, g);
  assert.equal(w.state.furniture.find((f) => f.uid === table).cards[0].owner, g.id);
  const mine = w.state.friends[g.id].binder.cards[a] || 0; assert.ok(w.sim.takeCard(table, 0).ok); assert.equal(w.state.friends[g.id].binder.cards[a], mine + 1); assert.equal(w.state.cards[a], undefined);
  assert.ok(g.sim.give({key: b, grade: null, uid: null}, null).ok); await w.run(8); assert.equal(w.state.cards[b], 1); agree(w, g);
  assert.ok(w.heard.some(([t, p]) => t === 'toast' && /Sam gave you/.test(p.text)));
});

test('four at most, bad input is ignored, names are tidied', async () => {
  const w = shop(); for (const n of ['a', 'b', 'c']) assert.ok((await w.join(n)).net);
  assert.match((await w.join('d')).error, /full/);
  const g = w.peers[0]; for (const t of ['', '{', '[]', 'null', '{"t":"cmd"}', '{"t":"cmd","c":"pickUp","a":5}', '{"t":"pose","x":"a"}', '{"t":"cmd","n":1e99,"c":"setDeck","a":[[["__proto__"]]]}', 'x'.repeat(300000)]) g.line.send(t);
  for (const name of Object.keys(COMMANDS)) for (const a of [[], [null, null, null], [{}, [], '__proto__'], [-1, 1e9, NaN], ['constructor', 'x', {accept: true}]]) g.line.send(JSON.stringify({t: 'cmd', n: 1, c: name, a}));
  const err = console.error; console.error = () => {}; for (let i = 0; i < 120; i++) await w.run(2); console.error = err;
  assert.ok(w.host.live); assert.ok(Number.isSafeInteger(w.state.money)); assert.equal({}.polluted, undefined);
  assert.equal(cleanName('  <b>\u0000x\u202e  y </b> and a very long name'), '<b>x y </b> and a'); assert.equal(read('{"__proto__":{"a":1},"b":1}', 99).a, undefined);
});

test('a friend duels a visitor, who waits for them, and nobody else can cut in', async () => {
  const w = shop(5, (s) => { s.furniture.find((f) => f.type === 'shelf_wall').slots[0] = {product: 'pack_dawn', qty: 30}; }), g = await w.join('Sam');
  w.sim.setPrice('pack_dawn', w.sim.marketPrice('pack_dawn')); w.sim.setOpen(true);
  let p; for (let i = 0; i < 4000 && !p; i++) { await w.run(1); const x = w.sim.runtime.customers.find((c) => c.z < -0.5 && !c.leaving && c.do !== 'line'); if (x) { x.willDuel = true; if (w.sim.canDuel(x.id).ok) p = x; } }
  assert.ok(p); await w.run(6); assert.ok(g.sim.canDuel(p.id).ok, 'the friend sees they are up for it');
  let r; g.sim.startDuel(p.id).then((x) => { r = x; }); await w.run(8); assert.ok(r.ok); assert.ok(r.opponent.deck);
  const at = [p.x, p.z]; await w.run(200); assert.deepEqual([p.x, p.z], at); assert.equal(w.sim.startDuel(p.id).ok, false); assert.equal(w.sim.duelResult(p.id, {won: true}).ok, false);
  g.sim.duelResult(p.id, {won: true}); await w.run(10); assert.equal(p.duelled, true); assert.equal(p.holdBy, null); assert.equal(g.state.duel.wins, 1); assert.equal(w.state.duel.wins, 0); agree(w, g);
});

test('a whole day with friends in the shop stays in step and light on the network', async () => {
  const w = shop(8, (s) => { s.level = 12; s.money = 500000; for (const f of s.furniture) if (f.type === 'shelf_wall') f.slots = Array.from({length: 6}, () => ({product: 'pack_dawn', qty: 30})); }), a = await w.join('Ana'), b = await w.join('Ben');
  w.sim.setPrice('pack_dawn', w.sim.marketPrice('pack_dawn')); w.host.allow(a.id, 'money', true); await w.run(4); a.sim.setOpen(true); await w.run(4); assert.equal(w.state.open, true);
  let bytes = 0; const send = a.line.onText; a.line.onText = (t) => { bytes += t.length; send(t); };
  const till = w.state.furniture.find((f) => f.type === 'counter').uid; b.sim.manCounter(till, 'player'); let steps = 0;
  const serve = () => { const c = b.sim.runtime.counters[till]; if (steps % 5 || !c) return; if (c.phase === 'scan') { const k = c.items.findIndex((x) => !x.scanned); if (k >= 0) b.sim.scan(till, k); } else if (c.phase === 'pay') { if (c.method === 'tap') b.sim.charge(till, c.total); else b.sim.giveChange(till, c.changeDue); } };
  for (; steps < 18000 && w.state.phase !== 'closing'; steps++) { await w.run(1); serve(); }
  const rate = bytes / (steps * 0.05) / 1024; assert.ok(rate < 60, `${rate.toFixed(1)} KB a second`); assert.ok(w.state.totals.sales > 20, `${w.state.totals.sales} sold`);
  for (let i = 0; i < 6000 && !w.sim.finishDay().ok; i++, steps++) { await w.run(1); serve(); }
  await w.run(10); assert.equal(a.state.phase, 'report'); agree(w, a); agree(w, b); assert.ok(a.heard.some(([t]) => t === 'day:end'));
  assert.equal(a.sim.startNextDay().ok, false); w.sim.startNextDay(); await w.run(10); assert.equal(b.state.day, 2); agree(w, a); agree(w, b);
});

test('an idle friend does not block the till', async () => {
  const w = shop(), g = await w.join('Sam'), till = w.state.furniture.find((f) => f.type === 'counter').uid; g.pose = {x: 1, z: 2, h: 0, a: 'idle'};
  g.sim.manCounter(till, 'player'); await w.run(100); assert.equal(w.sim.manCounter(till, 'player').ok, false);
  await w.run(600); assert.ok(w.host.live); assert.ok(w.sim.manCounter(till, 'player').ok); await w.run(6); assert.equal(g.sim.runtime.counters[till].operator, 'player');
  assert.ok(w.sim.manCounter(till, null).ok); g.sim.manCounter(till, 'player'); await w.run(6); assert.equal(w.sim.runtime.counters[till].operator, g.sim.me()); assert.equal(w.sim.manCounter(till, 'player').ok, false);
});
