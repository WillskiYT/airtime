// The host's side of co-op. The shop runs here and nowhere else: friends send commands, this file checks and runs them, and
// ten times a second everyone gets whatever changed. `S.open(line)` takes any line with send(text), close(), onText, onClose,
// so the tests can join without a network.
import {BINDER, emptyBinder} from '../sim/friends.js';
import {COMMANDS, DEFAULTS, PLAYERS, PROTOCOL, cleanName, pick, read, refusal} from './rules.js';

const EVERY = 0.1, RESYNC = 4, MAX_TEXT = 200000, HELLO_MS = 15000, SILENT_MS = 25000, AWAY_MS = 30000, PER_SECOND = 70, BURST = 160;
const PRIVATE = new Set(['friends', 'flags', 'bags', 'rngState', 'savedAt', 'furniture', ...BINDER]);
const RARE = new Set(['history', 'market', 'reviews']);                              // big and slow to change: sent on change, never repeated
// What a friend's screen needs to know about a person. Everything else about them is the simulation's own business.
const PERSON = ['id', 'kind', 'name', 'look', 'heading', 'anim', 'speed', 'bag', 'dusty', 'bubble', 'seated', 'patience', 'do', 'entered', 'leaving', 'willDuel', 'duelled', 'holdBy', 'skill', 'hauls', 'till', 'status', 'idle', 'lineUid'];
// The friend hears about these by comparing copies, so they are not passed on as events.
const SHAPE = /^(furniture|carton):|^(slot|cardslot|module|style|price|save)$|^(rip|duel):/;
const PERSONAL = /^(toast|card:new|grade:sent|grade:back)$/;
// Which parts of the shop a command played on both sides may have changed, besides the furniture it names.
const TOUCHES = {clean: ['dust'], setPrice: ['prices'], setCardPrice: [], tableFee: ['fee'], setDeck: ['duel'], give: BINDER, showCard: BINDER, takeCard: BINDER, recycle: ['cartons', 'money']};
const HERE = ['walk', 'carry', 'clean', 'scan', 'idle', 'browse'];
const round = (v) => Math.round(v * 1000) / 1000;
const token = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');

export function createHost({state, sim, bus, name = 'Host', me = () => null, onChange = () => {}, now = () => performance.now()}) {
  const guests = new Map(), waiting = new Set();
  let since = 0, resync = 0, ticking = false, skip = null, closed = false;
  state.friends ||= {}; state.netId ||= token(); state.hostName = cleanName(name);

  // Events: who should hear about this one? ---------------------------------------------------------
  bus.tap = (type, payload) => {
    const who = sim.actor(), personal = PERSONAL.test(type);
    if (!SHAPE.test(type)) for (const g of guests.values()) {
      if (g.id === skip || (personal && g.id !== who && !(ticking && !who))) continue;
      g.events.push([type, payload]);
    }
    return !(personal && who);
  };
  const tick = sim.tick;
  sim.tick = (dt) => { ticking = true; try { tick(dt); } finally { ticking = false; } };

  // Copies ------------------------------------------------------------------------------------------
  function shopNow() {
    const s = {}, f = {};
    for (const k of Object.keys(state)) if (!PRIVATE.has(k)) s[k] = JSON.stringify(state[k]) ?? 'null';
    for (const x of state.furniture) f[x.uid] = JSON.stringify(x);
    const p = {};
    for (const kind of ['customers', 'crew']) for (const x of sim.runtime[kind]) p[`${kind[1]}${x.id}`] = [x, Object.fromEntries(PERSON.map((k) => [k, k === 'heading' ? String(round(x[k] || 0)) : JSON.stringify(x[k])]))];
    const r = {}; for (const k of ['counters', 'tables', 'offers']) r[k] = JSON.stringify(sim.runtime[k]);
    return {s, f, p, r, order: JSON.stringify(state.furniture.map((x) => x.uid))};
  }
  const raw = (text) => ({raw: text});
  // JSON that is already text goes in as it is, so nothing is written out twice.
  const write = (v) => (v && v.raw !== undefined ? v.raw : Array.isArray(v) ? `[${v.map((x) => write(x) ?? 'null').join(',')}]` : v && typeof v === 'object' ? `{${Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => `${JSON.stringify(k)}:${write(x)}`).join(',')}}` : JSON.stringify(v));

  const matesFor = (id) => {
    const list = [...guests.values()].filter((g) => g.id !== id && g.mate).map((g) => g.mate), m = me();
    if (m) list.unshift({id: 'mate:host', name: state.hostName, ...m});
    return list;
  };
  const roster = () => [{id: null, name: state.hostName}, ...[...guests.values()].map((g) => ({id: g.id, name: g.friend.name}))];

  function update(g, shop) {
    const out = {t: 'tick', ack: g.done}, s = {}, f = {}, L = g.last, B = g.friend.binder;
    for (const [k, v] of Object.entries(shop.s)) if (L.s[k] !== v) { L.s[k] = v; s[k] = raw(v); }
    for (const k of BINDER) { const v = JSON.stringify(B[k]); if (L.s[k] !== v) { L.s[k] = v; s[k] = raw(v); } }
    for (const [k, v] of Object.entries(shop.f)) if (L.f[k] !== v) { L.f[k] = v; f[k] = raw(v); }
    if (Object.keys(s).length) out.s = s;
    if (Object.keys(f).length) out.f = f;
    if (L.order !== shop.order) { L.order = shop.order; out.o = raw(shop.order); for (const k of Object.keys(L.f)) if (!shop.f[k]) delete L.f[k]; }
    const p = [], gone = [];
    for (const [id, [x, now_]] of Object.entries(shop.p)) {
      const old = L.p[id] || {}, d = {}; let any = false;
      for (const k of PERSON) if (old[k] !== now_[k]) { d[k] = raw(now_[k] ?? 'null'); any = true; }
      const at = `${round(x.x)},${round(x.z)}`;
      if (old.at !== at || any) p.push([id, round(x.x), round(x.z), any ? d : 0]);
      L.p[id] = {...now_, at};
    }
    for (const id of Object.keys(L.p)) if (!shop.p[id]) { delete L.p[id]; gone.push(id); }
    if (p.length) out.p = p;
    if (gone.length) out.g = gone;
    for (const k of ['counters', 'tables', 'offers']) if (L.r[k] !== shop.r[k]) { L.r[k] = shop.r[k]; (out.r ||= {})[k] = raw(shop.r[k]); }
    out.m = matesFor(g.id);
    const who = JSON.stringify([roster(), g.friend.can]);
    if (L.who !== who) { L.who = who; out.w = raw(who); }
    if (g.events.length) { out.e = g.events; g.events = []; }
    g.line.send(write(out));
  }
  const fresh = () => ({s: {}, f: {}, p: {}, r: {}, order: '', who: ''});

  // Commands ----------------------------------------------------------------------------------------
  function run(g, name_, args) {
    if (!Array.isArray(args) || args.length > 6) return {ok: false, reason: 'That did not work'};
    const why = refusal(name_, args, g.friend.can, state);
    if (why) return {ok: false, reason: why};
    if (name_ === 'manCounter' && args[1] !== 'player') args[1] = null;
    if (COMMANDS[name_].how === 'now') skip = g.id;                       // their own copy has already played these
    try { return sim.as(g.id, () => sim[name_](...args)) || {ok: false, reason: 'That did not work'}; }
    catch (err) { console.error(`[co-op] ${name_} failed`, err); return {ok: false, reason: 'That did not work'}; }
    finally { skip = null; }
  }
  function command(g, m) {
    g.acted = now(); sim.runtime.away.delete(`player:${g.id}`);
    const t = now(); g.tokens = Math.min(BURST, g.tokens + (t - g.at) / 1000 * PER_SECOND); g.at = t;
    const r = g.tokens-- < 1 ? {ok: false, reason: 'Slow down a little'} : run(g, m.c, m.a);
    if (g.tokens < 0) g.tokens = 0;
    if (Number.isSafeInteger(m.n)) g.done = m.n;
    const rule = Object.hasOwn(COMMANDS, m.c) ? COMMANDS[m.c] : null;
    if (rule?.how === 'now') {
      // Their copy ran this first and may have ended up somewhere else, so whatever it touched is sent again.
      if (r.ok === false) g.last = {...fresh(), p: g.last.p}; else { for (const a of m.a) if (typeof a === 'number') delete g.last.f[a]; for (const k of TOUCHES[m.c] || ['cartons']) delete g.last.s[k]; }
      if (r.ok === false && m.c !== 'clean') g.line.send(JSON.stringify({t: 're', n: m.n, c: m.c, r: {ok: false, reason: r.reason}}));
      return;
    }
    // A list that also carries `ok` loses it on the way, so it is put back by hand.
    g.line.send(JSON.stringify({t: 're', n: m.n, c: m.c, r: Array.isArray(r) ? {ok: true, cards: r.cards} : r}));
  }
  function pose(g, m) {
    if (![m.x, m.z, m.h].every(Number.isFinite)) return;
    if (g.mate && Math.hypot(g.mate.x - m.x, g.mate.z - m.z) > 0.05) { g.acted = now(); sim.runtime.away.delete(`player:${g.id}`); }
    const mine = state.cartons.filter((c) => c.where === 'held' && c.who === g.id && !c.loose).map((c) => c.uid);
    g.mate = {id: `mate:${g.id}`, kind: 'mate', name: g.friend.name, look: {seed: g.friend.seed, species: 'people', colors: null, scale: 1}, x: Math.max(-18, Math.min(18, m.x)), z: Math.max(-26, Math.min(9, m.z)), heading: m.h % 7,
      anim: mine.length ? 'carry' : HERE.includes(m.a) ? m.a : 'idle', speed: 0, bag: [], dusty: 0, bubble: m.b === 'cards' ? {icon: 'cards', text: ''} : null, seated: null, patience: 1, hauls: mine};
  }

  // Joining and leaving -----------------------------------------------------------------------------
  function hello(line, m) {
    const refuse = (reason) => { line.send(JSON.stringify({t: 'no', reason})); setTimeout(() => line.close(), 400); };
    if (m.v !== PROTOCOL) return refuse('You two have different versions of the game. Refresh the page on both computers.');
    const old = typeof m.token === 'string' && m.token.length === 32 ? Object.entries(state.friends).find(([, f]) => f.token === m.token) : null;
    if (old?.[1].blocked) return refuse('The host has removed you from this shop.');
    const same = old && guests.get(old[0]);
    if (same) drop(same, null);                                             // the same friend again, after a refresh
    if (guests.size >= PLAYERS - 1) return refuse('This shop is full. Four can play at once.');
    let id = old?.[0];
    if (!id) { do id = `f${token().slice(0, 8)}`; while (Object.hasOwn(state.friends, id)); state.friends[id] = {token: token(), can: {...DEFAULTS}, seed: 1 + crypto.getRandomValues(new Uint16Array(1))[0], binder: emptyBinder()}; }
    const friend = state.friends[id];
    friend.name = cleanName(m.name); friend.binder = {...emptyBinder(), ...friend.binder};
    const g = {id, friend, line, last: fresh(), events: [], done: 0, tokens: BURST, at: now(), heard: now(), acted: now(), mate: null};
    guests.set(id, g); waiting.delete(line);
    line.send(JSON.stringify({t: 'in', id, token: friend.token, shop: state.netId}));
    update(g, shopNow());
    pose(g, {x: 0.6, z: 3.2, h: Math.PI, a: 'idle'}); mates();
    line.onText = (text) => { const x = read(text, MAX_TEXT); if (!x || guests.get(id) !== g) return; g.heard = now(); if (x.t === 'cmd' && Array.isArray(x.a)) command(g, x); else if (x.t === 'pose') { pose(g, x); mates(); } };
    line.onClose = () => drop(g, `${friend.name} went home`);
    bus.emit('friend:join', {id, name: friend.name}); onChange();
  }
  const mates = () => { sim.runtime.mates = [...guests.values()].map((g) => g.mate).filter(Boolean); };
  function drop(g, text) {
    if (guests.get(g.id) !== g) return;
    guests.delete(g.id); sim.runtime.away.delete(`player:${g.id}`);
    sim.release(g.id, g.mate?.x, g.mate?.z); mates();
    try { g.line.close(); } catch { /* already gone */ }
    if (text) bus.emit('friend:leave', {id: g.id, name: g.friend.name, text});
    onChange();
  }
  function open(line) {
    if (closed || waiting.size > 8) return line.close();
    waiting.add(line);
    const late = setTimeout(() => { if (waiting.delete(line)) line.close(); }, HELLO_MS);
    line.onClose = () => { clearTimeout(late); waiting.delete(line); };
    line.onText = (text) => { const m = read(text, 2000); clearTimeout(late); line.onText = null; if (m?.t === 'hello') hello(line, m); else { waiting.delete(line); line.close(); } };
    line.send(JSON.stringify({t: 'hi', v: PROTOCOL, shop: state.netId, name: state.shopName}));
  }

  return {
    role: 'host', open,
    get live() { return guests.size > 0; },
    get size() { return guests.size + 1; },
    friends: () => Object.entries(state.friends).map(([id, f]) => ({id, name: f.name, can: f.can, here: guests.has(id), blocked: !!f.blocked, cards: Object.values(f.binder.cards).reduce((a, b) => a + b, 0)})),
    others: () => roster().slice(1),
    allow(id, what, on) { const f = state.friends[id]; if (f && Object.hasOwn(DEFAULTS, what)) { f.can[what] = !!on; onChange(); } },
    kick(id) { const f = state.friends[id], g = guests.get(id); if (!f) return; f.blocked = true; if (g) { g.line.send(JSON.stringify({t: 'no', reason: 'The host has removed you from this shop.'})); setTimeout(() => drop(g, `${f.name} was removed`), 300); } onChange(); },
    pardon(id) { if (state.friends[id]) { delete state.friends[id].blocked; onChange(); } },
    rename(v) { state.hostName = cleanName(v); },
    update(dt) {
      if (!guests.size || (since += dt) < EVERY) return;
      since = Math.min(since - EVERY, EVERY);
      if ((resync += EVERY) >= RESYNC) { resync = 0; for (const g of guests.values()) { const keep = Object.fromEntries([...RARE].map((k) => [k, g.last.s[k]])); g.last = {...fresh(), s: keep, p: g.last.p}; } }
      for (const g of [...guests.values()]) if (now() - g.heard > SILENT_MS) drop(g, `${g.friend.name} lost the connection`);
      for (const g of guests.values()) if (now() - g.acted > AWAY_MS) sim.runtime.away.add(`player:${g.id}`);      // their till is free to take
      const shop = shopNow();
      for (const g of [...guests.values()]) if (!g.line.busy) update(g, shop);
    },
    close() {
      if (closed) return; closed = true;
      for (const g of [...guests.values()]) { g.line.send(JSON.stringify({t: 'no', reason: 'The host has closed the shop for now.'})); const line = g.line; g.line = {send() {}, close: () => setTimeout(() => line.close(), 300)}; drop(g, null); }
      for (const l of waiting) l.close();
      waiting.clear(); bus.tap = null; sim.tick = tick; onChange();
    },
  };
}
