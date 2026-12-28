// Lines and counters, worked by the player or by crew.
import * as L from '../core/layout.js';
import {FURN} from '../data/furniture.js';
import {fmt} from '../core/money.js';
import {REASONS, LINES} from './people.js';
import {isCents} from './market.js';

const LINE_MAX = 7, GAP = 0.62;
const DOORWAY = {x0: -1.4, x1: 1.4, z0: -1.6};                           // nobody ever queues in here
const DIR8 = [[0, 1], [0.7071, 0.7071], [1, 0], [0.7071, -0.7071], [0, -1], [-0.7071, -0.7071], [-1, 0], [-0.7071, 0.7071]];

export function installCheckout(S) {
  const {state, sim, bus, run, rng, nav, no, yes} = S;
  const blank = () => ({customerId: null, operator: null, phase: 'empty', items: [], total: 0, method: null, tendered: 0, changeDue: 0, queue: []});
  let lines = new Map();

  S.staffSpot = (f) => { const w = L.localToWorld(f, FURN.counter.staff.x, FURN.counter.staff.z); return nav.nearest(w.x, w.z, 0.6); };
  // Standing spots for one line: the counter first, then a tidy tail that avoids walls, doorways, gates and other lines.
  function layLine(f, taken) {
    const use = L.localToWorld(f, 0, FURN.counter.size[2] / 2 + 0.45), first = nav.nearest(use.x, use.z, 0.6);
    if (!first) return [];
    const gates = L.clearZones(state).slice(1), staff = S.counters().map((c) => L.localToWorld(c, 0, -0.75));
    const ok = (x, z, chain) => nav.free(x, z) && !nav.blocked(x, z) && z < -0.3 && L.zoneAt(state, x, z) === 'shop'
      && !(x > DOORWAY.x0 && x < DOORWAY.x1 && z > DOORWAY.z0)
      && !gates.some((g) => x > g.x0 - 0.25 && x < g.x1 + 0.25 && z > g.z0 - 0.25 && z < g.z1 + 0.25)
      && !staff.some((s) => Math.hypot(s.x - x, s.z - z) < 0.5) && !taken.some((s) => Math.hypot(s.x - x, s.z - z) < 0.55)
      && !chain.some((s) => Math.hypot(s.x - x, s.z - z) < 0.55);
    let best = [first], bestScore = -1;
    for (let start = 0; start < 8; start++) {
      const chain = [first];
      let dir = start;
      while (chain.length < LINE_MAX) {
        const at = chain[chain.length - 1];
        let next = null;
        for (const turn of [0, 1, -1, 2, -2]) {
          const d = (dir + turn + 8) % 8, x = at.x + DIR8[d][0] * GAP, z = at.z + DIR8[d][1] * GAP;
          if (ok(x, z, chain) && nav.clear(at.x, at.z, x, z)) { next = {x, z, d}; break; }
        }
        if (!next) break;
        dir = next.d; chain.push({x: next.x, z: next.z});
      }
      const last = chain[chain.length - 1], score = chain.length * 10 + Math.hypot(last.x, last.z) - (start % 2);
      if (score > bestScore) { best = chain; bestScore = score; }
    }
    return best;
  }
  S.layLines = () => {
    lines = new Map();
    const taken = [];
    for (const f of S.counters()) { const l = layLine(f, taken); lines.set(f.uid, l); taken.push(...l); }
  };
  S.line = (uid) => lines.get(uid) || [];
  S.allLineSpots = () => [...lines.values()].flat();

  // Runtime entry for a counter or a play table, made on first use so a piece without one can never stop the clock.
  S.till = (f) => (run.counters[f.uid] ||= blank());
  S.table = (f) => (run.tables[f.uid] ||= {seats: FURN[f.type].seats.map(() => null), matches: FURN[f.type].seats.filter((_, i) => i % 2 === 0).map(() => null), playing: false});
  // Keep runtime counters and tables in step with the furniture that exists.
  S.syncFurniture = () => {
    const live = new Set(state.furniture.map((f) => String(f.uid)));
    for (const uid of Object.keys(run.counters)) if (!live.has(uid)) dissolve(uid);
    for (const uid of Object.keys(run.tables)) if (!live.has(uid)) delete run.tables[uid];
    for (const f of S.counters()) S.till(f);
    for (const f of S.playTables()) S.table(f);
  };
  function dissolve(uid) {
    const c = run.counters[uid];
    delete run.counters[uid];
    for (const id of [c.customerId, ...c.queue]) { const p = S.customer(id); if (p) { p.lineUid = null; p.do = 'line'; } }
    if (c.operator && !S.isPlayer(c.operator)) S.crewLostCounter(c.operator);
  }
  // A counter moved: whoever was paying steps back to the front of the line and is served again.
  S.linesLayoutChanged = () => {
    const old = new Map([...lines].map(([k, v]) => [k, v[0]]));
    S.layLines();
    for (const [uid, c] of Object.entries(run.counters)) {
      const a = old.get(+uid), b = S.line(+uid)[0];
      if (c.customerId && (!a || !b || Math.hypot(a.x - b.x, a.z - b.z) > 0.1)) {
        c.queue.unshift(c.customerId);
        clear(c);
      }
      for (const id of c.queue) { const p = S.customer(id); if (p) p.lineAt = -1; }
    }
  };
  const clear = (c) => Object.assign(c, {customerId: null, phase: 'empty', items: [], total: 0, method: null, tendered: 0, changeDue: 0, timer: 0, wrongs: 0});

  S.leaveLine = (p) => {
    const c = run.counters[p.lineUid];
    p.lineUid = null;
    if (!c) return;
    if (c.customerId === p.id) clear(c);
    const i = c.queue.indexOf(p.id);
    if (i >= 0) c.queue.splice(i, 1);
  };
  S.joinLine = (p) => {
    p.do = 'line'; p.lineUid = null; p.lineAt = -1; p.anim = 'idle'; p.speed = 0;
    if (!p.inLine) { p.inLine = true; p.patience = 1; }
  };
  const pickLine = (p) => {
    let best = null, bestV = Infinity;
    for (const f of S.counters()) {
      const c = S.till(f), spots = S.line(f.uid), n = c.queue.length + (c.customerId ? 1 : 0);
      if (!spots.length || n >= spots.length) continue;
      const v = n + (c.operator ? 0 : 2.5) + Math.hypot(spots[0].x - p.x, spots[0].z - p.z) * 0.08;
      if (v < bestV) { bestV = v; best = f.uid; }
    }
    return best;
  };
  S.tickLine = (p, dt) => {
    const c = run.counters[p.lineUid];
    const served = c && c.customerId === p.id, helped = served && c.operator;
    // Patience runs out over the visitor's own waiting time, slower while someone is actually serving them.
    p.patience = Math.max(0, p.patience - dt / p.wait * (helped ? 0.3 : state.phase === 'open' ? 1 : 1.3));
    if (p.patience <= 0) {
      const code = S.counters().length && Object.values(run.counters).some((o) => o.operator) ? 'queue' : 'nopay';
      S.logMissed(code, 'basket', p.bag.reduce((n, i) => n + i.price, 0));
      return S.leave(p, code);
    }
    if (!c) {
      p.anim = 'queue'; p.speed = 0;
      if ((p.retry = (p.retry || 0) - dt) > 0) return;
      p.retry = 1;
      const uid = pickLine(p);
      if (uid === null) { if (rng.chance(0.15)) S.say(p, REASONS[S.counters().length ? 'queue' : 'nopay']); return; }
      p.lineUid = uid; p.lineAt = -1;
      run.counters[uid].queue.push(p.id);
      return;
    }
    const spots = S.line(p.lineUid), i = served ? 0 : c.queue.indexOf(p.id) + (c.customerId ? 1 : 0);
    if (!spots[i]) { S.leaveLine(p); return; }
    if (p.lineAt !== i) {
      if (p.lineAt > i) p.patience = Math.min(1, p.patience + 0.09);      // the line moved
      p.lineAt = i;
      p.goal = {x: spots[i].x, z: spots[i].z}; S.repath(p); p.walking = true; p.stuck = 0; p.tries = 0;
    }
    if (p.walking) {
      const r = S.walk(p, dt, 'walk');
      if (r === 'lost') { S.leaveLine(p); p.retry = 1; return; }
      if (r !== 'arrived') return;
      p.walking = false;
    }
    const f = S.furn(p.lineUid), ahead = i ? spots[i - 1] : f;
    S.turn(p, Math.atan2(ahead.x - p.x, ahead.z - p.z), dt);
    p.speed = 0;
    p.anim = served && c.phase === 'pay' ? 'pay' : 'queue';
    if (!served && i === 0 && !c.customerId) {
      c.queue.splice(c.queue.indexOf(p.id), 1);
      Object.assign(c, {customerId: p.id, phase: 'scan', items: p.bag, total: 0, timer: 0, wrongs: 0});
      for (const it of p.bag) it.scanned = false;
      bus.emit('counter:arrive', {uid: f.uid});
    }
    if (p.patience < 0.35 && !p.moaned) { p.moaned = true; S.say(p, REASONS[c.operator ? 'queue' : 'nopay']); }
  };
  // An idle, staffed counter takes the next person from the longest line.
  S.balanceLines = () => {
    for (const f of S.counters()) {
      const c = S.till(f);
      if (!c.operator || c.customerId || c.queue.length || !S.line(f.uid).length) continue;
      let from = null;
      for (const o of Object.values(run.counters)) if (o !== c && o.queue.length && (o.customerId || !o.operator) && (!from || o.queue.length > from.queue.length)) from = o;
      const p = from && S.customer(from.queue[0]);
      if (!p) continue;
      from.queue.shift(); c.queue.push(p.id); p.lineUid = f.uid; p.lineAt = -1;
    }
  };

  // Payment ----------------------------------------------------------------------------------------
  const NOTES = [100, 500, 1000, 2000, 5000, 10000];
  const tender = (total) => {
    if (rng.chance(0.14)) return total;
    const options = NOTES.map((n) => Math.ceil(total / n) * n).filter((v) => v > total && v - total < Math.max(1000, total));
    return options.length ? rng.weighted([...new Set(options)].map((v) => [v, 1 / (1 + (v - total) / 700)])) : Math.ceil(total / 100) * 100;
  };
  S.scanItem = (uid, i) => {
    const c = run.counters[uid];
    c.items[i].scanned = true;
    c.total = c.items.reduce((n, it) => n + (it.scanned ? it.price : 0), 0);
    bus.emit('counter:scan', {uid, index: i});
    if (!c.items.every((it) => it.scanned)) return;
    c.phase = 'pay';
    c.method = rng.chance(0.5) ? 'tap' : 'chips';
    c.tendered = c.method === 'chips' ? tender(c.total) : c.total;
    c.changeDue = c.tendered - c.total;
    bus.emit('counter:pay', {uid});
  };
  S.completeSale = (uid, by, care = 1) => {
    const f = S.furn(uid), c = run.counters[uid], p = S.customer(c.customerId), total = c.total;
    for (const it of c.items) S.recordItem(it);
    const tip = c.wrongs || !rng.chance((by === 'player' ? 0.38 : 0.16) * care * (0.4 + p.patience)) ? 0 : Math.max(10, Math.round(total * rng.range(0.02, 0.06) / 5) * 5);
    S.earn('sale', total, {x: f.x, z: f.z});
    if (tip) S.earn('tip', tip, {x: f.x, z: f.z});
    if (by === 'player') { S.addXp(2, f.x, f.z); S.stat('served'); }
    p.bag = [];
    delete state.bags[p.id];
    p.paid = true;
    p.lineUid = null;
    clear(c);
    bus.emit('counter:done', {uid, total, tip});
    p.sayT = 0;
    if (rng.chance(0.5)) S.say(p, LINES.paid);
    if (p.wantPlayLater && state.phase === 'open' && rng.chance(0.5)) { p.wantPlay = true; p.wantPlayLater = false; p.do = 'decide'; p.inLine = false; } else S.leave(p);
    return {total, tip};
  };
  const wrong = (uid, reason) => {
    const c = run.counters[uid], p = S.customer(c.customerId);
    c.wrongs = (c.wrongs || 0) + 1;
    p.patience = Math.max(0.05, p.patience - 0.1);
    p.sayT = 0; S.say(p, LINES.wrong);
    bus.emit('counter:wrong', {uid});
    return no(reason);
  };
  const atTill = (uid, phase) => {
    const c = run.counters[uid];
    if (!c) return 'That is not a counter';
    if (c.operator !== S.me()) return 'Step behind the counter first';
    if (!c.customerId) return 'Nobody is waiting here';
    if (c.phase !== phase) return phase === 'scan' ? 'Everything is scanned. Take the payment' : 'Scan everything first';
    return null;
  };

  Object.assign(sim, {
    manCounter(uid, who) {
      const c = run.counters[uid];
      if (!c) return no('That is not a counter');
      if (who === null || who === undefined) { if (c.operator === S.me()) c.operator = null; return yes(); }
      if (who !== 'player') return no('Give crew a job from the crew tab');
      if (S.isPlayer(c.operator) && c.operator !== S.me() && !run.away.has(c.operator)) return no('Someone is already working there');
      for (const o of Object.values(run.counters)) if (o.operator === S.me()) o.operator = null;
      if (c.operator) S.crewLostCounter(c.operator);
      c.operator = S.me();
      return yes();
    },
    scan(uid, i) {
      const why = atTill(uid, 'scan');
      if (why) return no(why);
      const it = run.counters[uid].items[i];
      if (!it) return no('Nothing there to scan');
      if (it.scanned) return no('Already scanned');
      S.scanItem(uid, i);
      return yes({total: run.counters[uid].total});
    },
    charge(uid, cents) {
      const why = atTill(uid, 'pay'), c = run.counters[uid];
      if (why) return no(why);
      if (c.method !== 'tap') return no('They are paying with chips');
      if (!isCents(cents) || cents <= 0) return no('Type the total first');
      if (cents > c.total) return wrong(uid, `That is ${fmt(cents - c.total)} too much`);
      if (cents < c.total) return wrong(uid, `That is ${fmt(c.total - cents)} short of the total`);
      return yes(S.completeSale(uid, 'player'));
    },
    giveChange(uid, cents) {
      const why = atTill(uid, 'pay'), c = run.counters[uid];
      if (why) return no(why);
      if (c.method !== 'chips') return no('They are paying by tap');
      if (!isCents(cents) || cents < 0) return no('Count out the change first');
      if (cents < c.changeDue) return wrong(uid, `They are owed ${fmt(c.changeDue - cents)} more`);
      if (cents > c.changeDue) return wrong(uid, `That is ${fmt(cents - c.changeDue)} too much`);
      return yes(S.completeSale(uid, 'player'));
    },
  });
}
