// A friend's side of co-op. `state` and `sim.runtime` here are a copy that the host keeps up to date. Simple commands run on
// the copy at once, so stocking a shelf feels instant, and the host's version of events replaces it a moment later.
import {newGame} from '../core/state.js';
import {COMMANDS, PROTOCOL, read, refusal} from './rules.js';

const MAX_TEXT = 8000000, ANSWER_MS = 8000, POSE = 0.08, HOLD = 1.2, CLEAN = 0.1;
const say = (reason) => ({ok: false, reason});

// Shake hands and wait for the first copy. Resolves to {id, state, first, line} or throws an Error with a sentence to show.
export function enter(line, {name, tokenFor = () => null, keepToken = () => {}, wait = 20000}) {
  return new Promise((done, fail) => {
    let id = null;
    const stop = (text) => { clearTimeout(late); line.onText = line.onClose = null; line.close(); fail(new Error(text)); };
    const late = setTimeout(() => stop('The shop did not answer. Ask your friend for a new link.'), wait);
    line.onClose = () => stop('The connection closed before you got in.');
    line.onText = (text) => {
      const m = read(text, MAX_TEXT);
      if (!m) return;
      if (m.t === 'no') return stop(String(m.reason || 'The host said no.'));
      if (m.t === 'hi') {
        if (m.v !== PROTOCOL) return stop('You two have different versions of the game. Refresh the page on both computers.');
        line.send(JSON.stringify({t: 'hello', v: PROTOCOL, name, token: tokenFor(String(m.shop))}));
      } else if (m.t === 'in') { id = String(m.id); keepToken(String(m.shop), String(m.token)); }
      else if (m.t === 'tick' && id) {
        clearTimeout(late); line.onText = line.onClose = null;
        const state = newGame({seed: 1}), queued = [], alive = setInterval(() => line.send('{"t":"pose"}'), 5000);      // loading the shop can take a while
        line.onText = (t) => queued.push(t);
        Object.assign(state, m.s, {furniture: (m.o || []).map((uid) => m.f[uid]), friends: {}, flags: {guide: {step: -1, seen: []}}, bags: {}});
        done({id, state, first: m, line, queued, alive});
      }
    };
  });
}

export function createGuest({joined, state, sim, bus, me = () => null, onEnd = () => {}}) {
  const {line, id, first, queued} = joined, run = sim.runtime, S = sim._test, asked = new Map(), raw = {};
  let seq = 0, sent = 0, ack = 0, inside = false, over = false, held = null, heldFor = 0, since = 0, quiet = 0, dirt = null, dirtFor = 0;
  let can = {}, others = [];
  const people = {u: run.customers, r: run.crew};

  // Commands ----------------------------------------------------------------------------------------
  const send = (o) => { if (!over) line.send(JSON.stringify(o)); };
  function local(name, args) { inside = true; try { return raw[name](...args); } finally { inside = false; } }
  function call(name, args) {
    if (inside) return raw[name](...args);
    const {how} = COMMANDS[name], why = over ? 'You are no longer connected' : refusal(name, args, can, state);
    if (why) return how === 'ask' ? Promise.resolve(say(why)) : say(why);
    if (name === 'clean') return clean(args);
    if (how === 'now') {
      const r = local(name, args);
      if (r?.ok === false) return r;
      send({t: 'cmd', n: sent = ++seq, c: name, a: args});
      return r;
    }
    const same = `${name}:${JSON.stringify(args)}`;
    if (how === 'tell' && [...asked.values()].some((x) => x.same === same)) return {ok: true, pending: true};      // pressed twice before the answer came
    const n = ++seq;
    let answer = null;
    const p = how === 'ask' ? new Promise((done) => { answer = done; }) : null;
    asked.set(n, {name, same, answer, at: setTimeout(() => settle(n, say('The host did not answer')), ANSWER_MS)});
    send({t: 'cmd', n, c: name, a: args});
    return p || {ok: true, pending: true};
  }
  function settle(n, r) {
    const q = asked.get(n);
    if (!q) return;
    asked.delete(n); clearTimeout(q.at);
    if (q.answer) q.answer(r); else if (r?.ok === false) bus.emit('friend:refused', {command: q.name, reason: r.reason});
  }
  // Cleaning happens every frame; the host hears about it in small lumps.
  function clean([x, z, dt]) {
    const r = local('clean', [x, z, dt]);
    if (r.ok) { dirt = {x, z, dt: (dirt?.dt || 0) + dt}; }
    return r;
  }
  for (const name of Object.keys(COMMANDS)) { raw[name] = sim[name]; sim[name] = (...args) => call(name, args); }

  // Taking over the host's version ------------------------------------------------------------------
  const events = [];
  function shop(m) {
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    if (m.s) {
      const {cartons, modules, style, prices} = state, was = new Map(cartons.map((c) => [c.uid, c]));
      if (m.s.cartons) {
        const next = m.s.cartons.map((c) => { const o = was.get(c.uid); if (!o) { events.push(['carton:add', {uid: c.uid}]); return c; } was.delete(c.uid); if (!same(o, c)) { for (const k of Object.keys(o)) if (!(k in c)) delete o[k]; Object.assign(o, c); events.push(['carton:change', {uid: c.uid}]); } return o; });
        for (const uid of was.keys()) events.push(['carton:remove', {uid}]);
        m.s.cartons = next;
      }
      Object.assign(state, m.s);
      if (m.s.modules && !same(modules, m.s.modules)) { m.nav = true; events.push(['module', {}]); }
      if (m.s.style && !same(style, m.s.style)) events.push(['style', {}]);
      if (m.s.prices && !same(prices, m.s.prices)) events.push(['price', {}]);
    }
    if (m.f || m.o) {
      const by = new Map(state.furniture.map((f) => [f.uid, f]));
      for (const [key, f] of Object.entries(m.f || {})) {
        const uid = +key, o = by.get(uid);
        if (!o) { by.set(uid, f); m.nav = true; events.push(['furniture:add', {uid}]); continue; }
        const moved = o.x !== f.x || o.z !== f.z || o.rot !== f.rot, slots = o.slots, cards = o.cards;
        Object.assign(o, f);
        if (moved) { m.nav = true; events.push(['furniture:move', {uid}]); }
        f.slots.forEach((s, slot) => { if (!same(s, slots[slot])) events.push(['slot', {uid, slot, delta: (s?.qty || 0) - (slots[slot]?.qty || 0)}]); });
        f.cards.forEach((c, slot) => { if (!same(c, cards[slot])) events.push(['cardslot', {uid, slot}]); });
      }
      const order = m.o || state.furniture.map((f) => f.uid), live = new Set(order);
      for (const uid of by.keys()) if (!live.has(uid)) { m.nav = true; events.push(['furniture:remove', {uid}]); }
      state.furniture = order.map((uid) => by.get(uid)).filter(Boolean);
    }
    if (m.nav) S.nav.rebuild();
  }
  function crowd(m) {
    for (const [key, x, z, d] of m.p || []) {
      const list = people[key[0]], pid = key.slice(1);
      if (!list) continue;
      let p = list.find((q) => String(q.id) === pid);
      if (!p) { if (!d) continue; p = {x, z}; list.push(p); }
      if (d) for (const [k, v] of Object.entries(d)) p[k] = v;
      p.aim = {x, z, left: 0.12};
    }
    for (const key of m.g || []) { const list = people[key[0]], i = list ? list.findIndex((q) => String(q.id) === key.slice(1)) : -1; if (i >= 0) list.splice(i, 1); }
    for (const [k, v] of Object.entries(m.r || {})) if (['counters', 'tables', 'offers'].includes(k)) run[k] = v;
    if (m.m) run.mates = m.m.map((n) => { const o = run.mates.find((q) => q.id === n.id), {x, z, ...rest} = n; if (!o) return {...n, aim: {x, z, left: 0.12}}; Object.assign(o, rest); o.aim = {x, z, left: 0.12}; return o; });
    if (m.w) { [others, can] = m.w; api.changed?.(); }
  }
  function merge(a, b) { return a ? {s: {...a.s, ...b.s}, f: {...a.f, ...b.f}, o: b.o || a.o} : {s: b.s, f: b.f, o: b.o}; }
  function flush() {
    if (held && (ack >= sent || heldFor > HOLD)) { const m = held; held = null; heldFor = 0; shop(m); }
    while (events.length) { const [type, payload] = events.shift(); bus.emit(type, payload); }
  }
  function take(text) {
    const m = read(text, MAX_TEXT);
    if (!m || over) return;
    if (m.t === 'no') return end(String(m.reason || 'The host closed the shop.'));
    if (m.t === 're') { if (asked.has(m.n)) settle(m.n, m.r); else if (m.r?.ok === false) bus.emit('friend:refused', {command: m.c, reason: m.r.reason}); return; }
    if (m.t !== 'tick') return;
    ack = m.ack; quiet = 0;
    // While a command is still on its way the host's picture is older than ours; showing it would make shelves flicker.
    if (m.s || m.f || m.o) held = merge(held, m);
    crowd(m);
    for (const e of m.e || []) if (Array.isArray(e) && typeof e[0] === 'string') events.push(e);
    flush();
  }
  function end(reason) {
    if (over) return;
    over = true; line.onText = line.onClose = null;
    try { line.close(); } catch { /* already gone */ }
    for (const n of [...asked.keys()]) settle(n, say('You are no longer connected'));
    onEnd(reason);
  }

  const api = {
    role: 'guest', id, live: true, changed: null,
    get can() { return can; },
    others: () => others.filter((o) => o.id !== id),
    host: () => others.find((o) => o.id === null)?.name || 'The host',
    update(dt) {
      for (const list of [run.customers, run.crew, run.mates]) for (const p of list) {
        const a = p.aim;
        if (!a || a.left <= 0) continue;
        const k = Math.min(1, dt / a.left); p.x += (a.x - p.x) * k; p.z += (a.z - p.z) * k; a.left -= dt;
      }
      if (held) { heldFor += dt; flush(); }
      if ((dirtFor += dt) >= CLEAN) { dirtFor = 0; if (dirt) { send({t: 'cmd', n: ++seq, c: 'clean', a: [dirt.x, dirt.z, dirt.dt]}); dirt = null; } }
      if ((since += dt) >= POSE) { since = 0; send({t: 'pose', ...me()}); }
      if ((quiet += dt) > 20) end('The connection to the host was lost.');
    },
    close() { end('You left the shop.'); },
  };
  clearInterval(joined.alive);
  crowd(first);
  for (const [k, v] of Object.entries(first.r || {})) run[k] = v;
  line.onText = take;
  line.onClose = () => end('The connection to the host was lost.');
  sim.tick = () => {};
  while (queued.length) take(queued.shift());
  return api;
}
