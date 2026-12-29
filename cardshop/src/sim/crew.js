// Crew: they pick sensible jobs, carry several cartons' worth per trip, and always say why they are idle.
import {CREW_BY_ID, CREW, TASKS, SKILLS, MAX_SKILL, MAX_CREW} from '../data/crew.js';
import {FURN} from '../data/furniture.js';
import {PRODUCT} from '../data/products.js';
import * as L from '../core/layout.js';
import {fmt} from '../core/money.js';
import {tidyPrice} from './market.js';

const speed = (lvl) => 1 + 0.3 * (lvl - 1);                              // one star to the next is easy to see
const TASK_NAME = Object.fromEntries(TASKS.map((t) => [t.id, t.name]));

export function installCrew(S) {
  const {state, sim, bus, run, nav, cards, no, yes} = S;
  const entry = (id) => state.crew.find((c) => c.id === id);
  const person = (id) => run.crew.find((c) => c.id === id);
  const name = (id) => PRODUCT[id].name;
  const boosted = (e) => e.boostDay === state.day;                        // a bonus paid this morning lifts the whole shift
  const skill = (p, k) => entry(p.id).skills[k] + (boosted(entry(p.id)) ? 1 : 0);
  const setPace = (p) => { p.pace = CREW_BY_ID[p.id].pace * 1.15 * (boosted(entry(p.id)) ? 1.15 : 1); };

  S.spawnCrew = (e, inside) => {
    const d = CREW_BY_ID[e.id], at = (inside ? nav.nearest(-0.5 + run.crew.length * 0.4, -2, 3) : null) || nav.nearest(-3 - run.crew.length * 0.8, 3.4, 3);
    run.crew.push(S.makePerson({id: e.id, kind: 'crew', name: d.name, look: d.look, x: at.x, z: at.z, pace: d.pace * 1.15, carry: d.carry, job: null, till: null, hauls: [], idle: null, status: 'Starting the shift', wait: 0}));
    setPace(run.crew[run.crew.length - 1]);
  };
  const carrying = (p) => (state.carry[p.id] ||= []);
  const setIdle = (p, why) => { p.idle = why; p.status = why; p.anim = 'idle'; p.speed = 0; p.do = 'idle'; p.wait = 1; };
  const busy = (p, status) => { p.idle = null; p.status = status; entry(p.id).worked = true; };
  const learn = (p, k, n) => {
    const e = entry(p.id);
    if (e.skills[k] >= MAX_SKILL) return;
    if ((e.xp[k] = (e.xp[k] || 0) + n * (boosted(e) ? 2 : 1)) < 140 * e.skills[k] ** 1.8) return;
    e.xp[k] = 0; e.skills[k]++;
    bus.emit('crew:level', {id: p.id, skill: k, level: e.skills[k]});
  };

  // Put everything down and forget the plan.
  S.crewDrop = (p) => {
    for (const s of carrying(p)) if (s.qty > 0) S.returnStock(s.product, s.qty, p.x, p.z);
    delete state.carry[p.id];
    for (const uid of p.hauls) { const c = S.carton(uid); if (c) floor(c, p); }
    p.hauls = [];
    const c = run.counters[p.till];
    if (c?.operator === p.id) c.operator = null;
    p.till = null; p.job = null; p.do = 'idle'; p.wait = 0;
  };
  const floor = (c, p) => { const at = nav.nearest(p.x, p.z, 4) || {x: L.PAD.x, z: L.PAD.z}; delete c.by; Object.assign(c, {where: 'floor', rack: null, x: at.x, z: at.z}); S.perch(c); bus.emit('carton:change', {uid: c.uid}); };
  S.crewLostCounter = (id) => { const p = person(id); if (!p) return; const c = run.counters[p.till]; if (c?.operator === id) c.operator = null; p.till = null; p.job = null; setIdle(p, 'Someone else is on the counter'); p.wait = 2; };

  // Finding work: each finder starts a job and returns null, or returns the reason there is none ------
  const taken = (p, key) => run.crew.some((o) => o !== p && o.job?.claims?.includes(key));
  const free = (c) => c.kind === 'stock' && c.qty > 0 && c.where !== 'held';
  const cartonSpot = (c) => { if (c.where !== 'rack') return nav.nearest(c.x, c.z, 1.2); const f = S.furn(c.rack.uid); return f && S.spot(f, 1, FURN[f.type].rackSlots[c.rack.slot].x * 0.8); };

  function findStock(p) {
    const avail = {}, needs = [];
    for (const c of state.cartons) if (free(c)) avail[c.product] = (avail[c.product] || 0) + c.qty;
    let labelled = 0, missing = null;
    for (const f of state.furniture) f.slots.forEach((s, slot) => {
      if (!s?.product) return;
      labelled++;
      const cap = S.slotCap(f, slot, s.product), gap = cap - s.qty;
      if (gap < 1 || taken(p, `${f.uid}:${slot}`)) return;
      if (!avail[s.product]) { if (s.qty < cap / 2) missing ||= s.product; return; }
      if (gap < cap * 0.15 && s.qty > 1) return;
      const d = FURN[f.type].slots[slot], at = S.spot(f, d.face, d.x * d.face * 0.9);
      if (at) needs.push({f, slot, product: s.product, gap, full: s.qty / cap, at});
    });
    if (!needs.length) return !labelled ? 'No shelf is labelled yet. Put one unit on it to label it' : missing ? `Out of ${name(missing)}. Order more` : 'Every labelled shelf is full';
    needs.sort((a, b) => a.full - b.full || a.f.uid - b.f.uid || a.slot - b.slot);
    let room = p.carry;
    const fills = [], want = {};
    for (const n of needs) {
      if (fills.length >= 6 || room <= 0.01) break;
      const unit = 1 / PRODUCT[n.product].carton, qty = Math.min(n.gap, avail[n.product] - (want[n.product] || 0), Math.floor(room / unit + 1e-6));
      if (qty < 1) continue;
      want[n.product] = (want[n.product] || 0) + qty; room -= qty * unit;
      fills.push({uid: n.f.uid, slot: n.slot, product: n.product});
    }
    if (!fills.length) return 'Nothing light enough to carry';
    // Part-used cartons first and emptiest first, so half-empty boxes never pile up.
    const takes = [];
    for (const [product, total] of Object.entries(want)) {
      let left = total;
      const list = state.cartons.filter((c) => free(c) && c.product === product && cartonSpot(c)).sort((a, b) => (a.qty < PRODUCT[product].carton ? 0 : 1) - (b.qty < PRODUCT[product].carton ? 0 : 1) || a.qty - b.qty || Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
      for (const c of list) { if (left < 1) break; const n = Math.min(left, c.qty); takes.push({carton: c.uid, qty: n}); left -= n; }
    }
    if (!takes.length) return 'Cannot reach the cartons';
    p.job = {type: 'stock', takes, fills, claims: fills.map((x) => `${x.uid}:${x.slot}`)};
    busy(p, `Stocking ${name(fills[0].product)}`);
    nextStock(p);
    return null;
  }
  function nextStock(p) {
    const j = p.job;
    while (j.takes.length) {
      const c = S.carton(j.takes[0].carton), at = c && free(c) && cartonSpot(c);
      if (at) return S.goTo(p, at, 'take');
      j.takes.shift();
    }
    while (j.fills.length && carrying(p).length) {
      const x = j.fills[0], f = S.furn(x.uid), s = f?.slots[x.slot];
      if (s?.product === x.product && s.qty < S.slotCap(f, x.slot, x.product) && carrying(p).some((k) => k.product === x.product && k.qty > 0)) {
        const d = FURN[f.type].slots[x.slot], at = S.spot(f, d.face, d.x * d.face * 0.9);
        if (at) return S.goTo(p, at, 'fill', f.rot * L.TURN + (d.face === 1 ? Math.PI : 0));
      }
      j.fills.shift();
    }
    const bot = j.type === 'feed' && carrying(p).length && S.furn(j.uid), at = bot && S.spot(bot, 1);
    if (at) return S.goTo(p, at, 'feed', bot.rot * L.TURN + Math.PI);
    S.crewDrop(p);
  }
  function findHaul(p) {
    const racks = S.freeRackSlots().filter((r) => !taken(p, `r${r.uid}:${r.slot}`) && S.spot(S.furn(r.uid), 1));
    const loose = state.cartons.filter((c) => c.where === 'floor' && c.kind === 'stock' && c.qty > 0 && !taken(p, `c${c.uid}`));
    if (!loose.length) return 'Nothing to put away';
    if (!racks.length) return state.furniture.some((f) => FURN[f.type].rackSlots.length) ? 'No rack space left for the cartons outside' : 'No cargo rack to put cartons on';
    loose.sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
    const n = Math.min(p.carry, racks.length, loose.length), picks = loose.slice(0, n).map((c) => c.uid), drops = racks.slice(0, n);
    p.job = {type: 'haul', picks, drops, claims: [...picks.map((u) => `c${u}`), ...drops.map((r) => `r${r.uid}:${r.slot}`)]};
    busy(p, 'Moving cartons to the rack');
    nextHaul(p);
    return null;
  }
  function nextHaul(p) {
    const j = p.job;
    while (j.picks.length) {
      const c = S.carton(j.picks[0]), at = c?.where === 'floor' && nav.nearest(c.x, c.z, 1.2);
      if (at) return S.goTo(p, at, 'lift');
      j.picks.shift();
    }
    while (j.drops.length && p.hauls.length) {
      const r = j.drops[0], f = S.furn(r.uid), at = f && !state.cartons.some((c) => c.where === 'rack' && c.rack.uid === r.uid && c.rack.slot === r.slot) && S.spot(f, 1, FURN[f.type].rackSlots[r.slot].x * 0.8);
      if (at) return S.goTo(p, at, 'shelve', f.rot * L.TURN + Math.PI);
      j.drops.shift();
    }
    S.crewDrop(p);
  }
  // Packs for the machine come from cartons only, and one carton always stays back for the shelves.
  function findFeed(p) {
    let machines = 0, why = 'Put a carton in the machine first, so they know what to load';
    for (const f of state.furniture) {
      if (f.type !== 'packbot') continue;
      machines++;
      const id = f.extra.feed, room = FURN.packbot.hopper - f.extra.queue.reduce((n, q) => n + q.qty, 0);
      if (!id) continue;
      if (room < FURN.packbot.hopper / 2) { why = 'The machine has plenty to do'; continue; }
      const list = state.cartons.filter((c) => free(c) && c.product === id && cartonSpot(c)).sort((a, b) => a.qty - b.qty);
      let left = Math.min(room, p.carry * PRODUCT[id].carton, list.reduce((n, c) => n + c.qty, 0) - PRODUCT[id].carton);
      if (left < 1) { why = `Too little ${name(id)} in stock for the machine`; continue; }
      if (!S.spot(f, 1) || taken(p, `m${f.uid}`)) { why = 'Someone is already on it'; continue; }
      const takes = [];
      for (const c of list) { if (left < 1) break; const n = Math.min(left, c.qty); takes.push({carton: c.uid, qty: n}); left -= n; }
      p.job = {type: 'feed', uid: f.uid, takes, fills: [], claims: [`m${f.uid}`]};
      busy(p, 'Feeding the pack machine');
      nextStock(p);
      return null;
    }
    return machines ? why : 'No pack machine to feed';
  }
  function pickCard() {
    const r = state.cardRefill, shown = {};
    for (const f of state.furniture) if (!FURN[f.type].notForSale) for (const c of f.cards) if (c) shown[c.key] = (shown[c.key] || 0) + 1;
    let best = null;
    for (const key of Object.keys(state.cards)) {
      if (S.spare(key) - (r.keepOne ? 1 : 0) < 1 || (shown[key] || 0) >= 2) continue;
      const v = S.cardValue({key, grade: null});
      if (v < r.minValue || v > r.maxValue) continue;
      if (!best || v - (shown[key] || 0) * v * 0.6 > best.v) best = {key, v: v - (shown[key] || 0) * v * 0.6, value: v};
    }
    return best;
  }
  function findCards(p) {
    if (!state.cardRefill) return 'Set your card refill rules first';
    let tables = 0, target = null;
    for (const f of state.furniture) {
      const t = FURN[f.type];
      if (!t.cardSlots.length || t.notForSale || t.gradedOnly) continue;
      tables++;
      const empty = f.cards.filter((c) => !c).length;
      if (empty && !taken(p, `t${f.uid}`) && S.spot(f, 1) && (!target || empty > target.empty)) target = {f, empty};
    }
    if (!tables) return 'No card table to fill';
    if (!target) return 'Every card table is full';
    if (!pickCard()) return 'No spare cards match your rules';
    p.job = {type: 'cards', uid: target.f.uid, claims: [`t${target.f.uid}`]};
    busy(p, 'Filling a card table');
    S.goTo(p, S.spot(target.f, 1), 'deal', target.f.rot * L.TURN + Math.PI);
    return null;
  }
  function findDust(p) {
    let best = null, bestD = Infinity;
    for (const d of state.dust) {
      const dist = Math.hypot(d.x - p.x, d.z - p.z) - d.amount * 2;
      if (dist < bestD && !taken(p, `d${d.id}`) && nav.nearest(d.x, d.z, 0.7)) { best = d; bestD = dist; }
    }
    if (!best) return 'The shop is spotless';
    p.job = {type: 'clean', dust: best.id, claims: [`d${best.id}`]};
    busy(p, 'Cleaning up moondust');
    S.goTo(p, nav.nearest(best.x, best.z, 0.7), 'sweep');
    return null;
  }
  function findTill(p, needLine = false) {
    let best = null, bestV = -1;
    for (const f of S.counters()) {
      const c = S.till(f), v = c.queue.length + (c.customerId ? 1 : 0);
      if (c.operator || taken(p, `k${f.uid}`) || !S.staffSpot(f)) continue;
      if (needLine && !v) continue;
      if (v > bestV) { best = f; bestV = v; }
    }
    if (!best) return S.counters().length ? 'Every counter is staffed' : 'No counter to work at';
    p.job = {type: 'till', uid: best.uid, claims: [`k${best.uid}`]};
    busy(p, 'Walking to the counter');
    S.goTo(p, S.staffSpot(best), 'till', best.rot * L.TURN);
    return null;
  }
  const finders = {
    checkout: findTill,
    stock: (p) => { const a = findStock(p); if (!a) return null; const b = findHaul(p); return b ? (b === 'Nothing to put away' || !a.startsWith('Every') ? a : b) : null; },
    cards: findCards,
    packs: findFeed,
    clean: findDust,
    auto: (p) => {
      if (state.phase === 'open' && !findTill(p, true)) return null;
      if (state.cleanliness < 0.85 && !findDust(p)) return null;
      const a = findStock(p);
      if (!a || !findCards(p) || !findHaul(p) || !findDust(p)) return null;
      return a;
    },
    rest: () => 'Day off',
  };

  // A second job fills the gaps in the first one. Someone on the counter goes back as soon as there is a line.
  function findWork(p) {
    const e = entry(p.id), first = finders[e.task] || finders.auto;
    if (!e.second) return first(p);
    const why = e.task === 'checkout' ? findTill(p, true) : first(p);
    return why && finders[e.second](p) && (e.task === 'checkout' ? findTill(p) : why);
  }

  // Doing it ---------------------------------------------------------------------------------------
  const arrive = {
    take(p) {
      const t = p.job.takes.shift(), c = S.carton(t.carton);
      if (c && free(c)) {
        const n = Math.min(t.qty, c.qty), load = carrying(p), same = load.find((k) => k.product === c.product);
        c.qty -= n;
        if (same) same.qty += n; else load.push({product: c.product, qty: n});
        if (c.qty < 1) S.removeCarton(c); else bus.emit('carton:change', {uid: c.uid});
        p.bagged = load.reduce((k, s) => k + s.qty, 0);
      }
      work(p, 0.9 / speed(skill(p, 'stock')), 'reach', nextStock);
    },
    fill(p) { work(p, 0.3, 'reach', fillOne); },
    feed(p) {
      const f = S.furn(p.job.uid), load = carrying(p);
      let room = f ? FURN.packbot.hopper - f.extra.queue.reduce((n, q) => n + q.qty, 0) : 0;
      for (const s of load) {
        const n = Math.min(room, s.qty), q = f?.extra.queue.find((o) => o.product === s.product);
        if (n < 1) continue;
        if (q) q.qty += n; else f.extra.queue.push({product: s.product, qty: n});
        s.qty -= n; room -= n;
        learn(p, 'stock', 2);
      }
      work(p, 1.2 / speed(skill(p, 'stock')), 'reach', S.crewDrop);       // whatever did not fit goes back into a carton
    },
    lift(p) {
      const c = S.carton(p.job.picks.shift());
      if (c?.where === 'floor') { c.where = 'held'; c.by = p.id; p.hauls.push(c.uid); bus.emit('carton:change', {uid: c.uid}); }
      work(p, 0.6, 'reach', nextHaul);
    },
    shelve(p) {
      const r = p.job.drops.shift(), c = S.carton(p.hauls[0]), f = S.furn(r.uid);
      if (c && f && !state.cartons.some((o) => o.where === 'rack' && o.rack.uid === r.uid && o.rack.slot === r.slot)) {
        p.hauls.shift(); delete c.by;
        Object.assign(c, {where: 'rack', rack: {uid: r.uid, slot: r.slot}, x: f.x, z: f.z});
        bus.emit('carton:change', {uid: c.uid});
        learn(p, 'stock', 4);
      } else if (!c) p.hauls.shift();
      work(p, 0.7, 'reach', nextHaul);
    },
    deal(p) { work(p, 0.8, 'reach', dealOne); },
    sweep(p) { p.do = 'sweep'; p.anim = 'clean'; },
    till(p) {
      const c = run.counters[p.job.uid];
      if (!c || c.operator) return S.crewDrop(p);
      c.operator = p.id; c.timer = 0; p.till = p.job.uid; p.do = 'till'; p.lull = 0; p.face = p.goal.face;
    },
  };
  const work = (p, secs, anim, next) => { p.do = 'work'; p.t = secs; p.anim = anim; p.speed = 0; p.next = next; };
  function fillOne(p) {
    const x = p.job.fills[0], f = S.furn(x?.uid), s = f?.slots[x.slot], load = carrying(p), have = load.find((k) => k.product === x?.product);
    if (!have || s?.product !== x.product || s.qty >= S.slotCap(f, x.slot, x.product)) { p.job.fills.shift(); return nextStock(p); }
    have.qty--;
    if (!have.qty) load.splice(load.indexOf(have), 1);
    S.slotDelta(f, x.slot, 1);
    learn(p, 'stock', 1);
    work(p, 0.34 / speed(skill(p, 'stock')), 'reach', fillOne);
  }
  function dealOne(p) {
    const f = S.furn(p.job.uid), slot = f ? f.cards.findIndex((c) => !c) : -1, pick = state.cardRefill && slot >= 0 && pickCard();
    if (!pick) return S.crewDrop(p);
    S.dropCard(pick.key);
    f.cards[slot] = {key: pick.key, grade: null, uid: null, price: tidyPrice(pick.value * (1 + state.cardRefill.markup / 100))};
    bus.emit('cardslot', {uid: f.uid, slot});
    if (FURN[f.type].appeal) S.refreshAppeal();
    learn(p, 'cards', 4);
    work(p, 1.4 / speed(skill(p, 'cards')), 'reach', dealOne);
  }
  function tickTill(p, dt) {
    const c = run.counters[p.till], lvl = skill(p, 'checkout');
    if (!c || c.operator !== p.id) return S.crewDrop(p);
    S.turn(p, p.face, dt);
    p.speed = 0;
    if (!c.customerId) {
      p.anim = 'idle'; p.idle = c.queue.length ? null : 'Nobody in line'; p.status = p.idle || 'Next, please';
      p.lull += c.queue.length ? 0 : dt;
      if ((entry(p.id).task === 'auto' || entry(p.id).second) && p.lull > 9) S.crewDrop(p);
      return;
    }
    p.lull = 0; busy(p, 'Serving at the counter');
    if ((c.timer = (c.timer || 0) + dt) < (c.phase === 'scan' ? 1.7 : 3) / speed(lvl)) { p.anim = 'scan'; return; }
    c.timer = 0;
    if (c.phase === 'scan') { S.scanItem(p.till, c.items.findIndex((it) => !it.scanned)); learn(p, 'checkout', 1); } else { S.completeSale(p.till, p.id, 0.7 + lvl * 0.15); learn(p, 'checkout', 3); }
  }
  S.tickCrew = (dt) => {
    for (const p of run.crew) {
      if (p.sayT > 0 && (p.sayT -= dt) <= 0) p.bubble = null;
      if (p.hauls.length) for (const uid of p.hauls) { const c = S.carton(uid); if (c) { c.x = p.x; c.z = p.z; } }
      if (p.do === 'walk') {
        const loaded = p.hauls.length || state.carry[p.id]?.length, r = S.walk(p, dt, loaded ? 'carry' : 'walk');
        if (r === 'arrived') arrive[p.then](p);
        else if (r === 'lost') { S.crewDrop(p); setIdle(p, 'Cannot get there'); p.wait = 2; }
      } else if (p.do === 'work') {
        if (p.goal?.face != null) S.turn(p, p.goal.face, dt);
        if ((p.t -= dt) <= 0) p.next(p);
      } else if (p.do === 'till') tickTill(p, dt);
      else if (p.do === 'sweep') {
        const d = state.dust.find((o) => o.id === p.job?.dust);
        if (!d) { learn(p, 'clean', 6); S.crewDrop(p); continue; }
        S.cleanAt(d.x, d.z, dt * speed(skill(p, 'clean')) * 0.7, 0.5);
      } else if ((p.wait -= dt) <= 0) {
        const why = findWork(p);
        if (why) { setIdle(p, why); if (entry(p.id).task === 'rest' && !p.bubble) { p.bubble = {icon: 'rest', text: why}; p.sayT = 6; } }
      }
    }
  };
  S.crewLayoutChanged = () => {
    for (const p of run.crew) {
      const at = nav.nearest(p.x, p.z, 3) || nav.nearest(0, 1.5, 3);
      if (at.d) { p.x = at.x; p.z = at.z; }
      S.repath(p);
      if (p.till != null && !run.counters[p.till]) { p.till = null; S.crewDrop(p); }
      else if (p.till != null) { const s = S.staffSpot(S.furn(p.till)); if (!s || Math.hypot(s.x - p.x, s.z - p.z) > 0.3) S.crewDrop(p); }
      else if (p.job) S.crewDrop(p);                                      // plan again around the new layout
    }
  };
  S.wageFor = (e) => (e.task === 'rest' && !e.worked ? 0 : CREW_BY_ID[e.id].wage);

  Object.assign(sim, {
    crewList: () => CREW.map((d) => { const e = entry(d.id), p = person(d.id); return {...d, hired: !!e, task: e?.task || null, second: e?.second || null, boosted: !!e && boosted(e), boostCost: Math.round(d.wage / 2), skills: e?.skills || d.skills, xp: e?.xp || {}, status: p?.status || null, idle: p?.idle || null, trainCost: e ? trainCost(e) : null}; }),
    hire(id) {
      const d = CREW_BY_ID[id];
      if (!d) return no('No such person');
      if (entry(id)) return no(`${d.name} already works here`);
      if (state.level < d.level) return no(`${d.name} will apply at level ${d.level}`);
      if (state.crew.length >= MAX_CREW) return no(`You can employ ${MAX_CREW} people at most`);
      if (!S.spend(d.hire, 'crew')) return no(`Hiring costs ${fmt(d.hire)}`);
      const e = {id, task: 'auto', skills: {...d.skills}, xp: {}, hiredDay: state.day, trainedDay: 0, worked: false};
      state.crew.push(e);
      if (state.phase !== 'report') S.spawnCrew(e, false);
      S.stat('hired');
      bus.emit('crew:hire', {id});
      return yes();
    },
    fire(id) {
      const e = entry(id), p = person(id);
      if (!e) return no('They do not work here');
      if (p) { S.crewDrop(p); run.crew.splice(run.crew.indexOf(p), 1); }
      if (e.worked) state.bills.wages += CREW_BY_ID[id].wage;             // today's work is still owed
      if (e.worked) S.today().running.wages += CREW_BY_ID[id].wage;
      if (e.worked) S.billDue();
      state.crew.splice(state.crew.indexOf(e), 1);
      return yes();
    },
    // second: what to do when the first job has nothing left. Leave it out to keep it, pass null for none.
    assign(id, task, second) {
      const e = entry(id), p = person(id);
      if (!e) return no('They do not work here');
      if (!TASK_NAME[task]) return no('No such job');
      if (second && (!TASK_NAME[second] || second === 'auto' || second === 'rest')) return no('That cannot be a second job');
      if (second !== undefined) e.second = second;
      if (['auto', 'rest', e.second].includes(task)) e.second = null;    // judgement already covers everything
      if (e.task === task) return yes();
      e.task = task;
      if (p) { S.crewDrop(p); p.status = TASK_NAME[task]; }
      return yes();
    },
    // A cash bonus for one day: quicker hands and feet, and lessons sink in twice as fast.
    boost(id) {
      const e = entry(id), p = person(id);
      if (!e) return no('They do not work here');
      if (state.phase === 'report') return no('Wait for the next morning');
      if (e.task === 'rest') return no('They have the day off');
      if (boosted(e)) return no('They already had a bonus today');
      const cost = Math.round(CREW_BY_ID[id].wage / 2);
      if (!S.spend(cost, 'crew')) return no(`A bonus costs ${fmt(cost)}`);
      e.boostDay = state.day;
      if (p) setPace(p);
      S.stat('boosts');
      return yes({cost});
    },
    train(id, k) {
      const e = entry(id);
      if (!e) return no('They do not work here');
      const s = SKILLS.includes(k) ? k : SKILLS.includes(e.task) ? e.task : 'stock';
      if (e.skills[s] >= MAX_SKILL) return no('Nothing left to teach here');
      if (e.trainedDay === state.day) return no('One lesson a day is enough');
      if (!S.spend(trainCost(e, s), 'crew')) return no(`Training costs ${fmt(trainCost(e, s))}`);
      e.trainedDay = state.day; e.skills[s]++; e.xp[s] = 0;
      S.stat('trained');
      bus.emit('crew:level', {id, skill: s, level: e.skills[s]});
      return yes({skill: s, level: e.skills[s]});
    },
    setCardRefill(rule) {
      if (!rule) { state.cardRefill = null; return yes(); }
      const {minValue = 0, maxValue = 1e9, keepOne = true, markup = 5} = rule;
      if (![minValue, maxValue, markup].every(Number.isFinite) || minValue < 0 || maxValue < minValue) return no('The lowest value has to be under the highest');
      if (markup < -90 || markup > 300) return no('Pick a markup between -90 and 300 percent');
      state.cardRefill = {minValue: Math.round(minValue), maxValue: Math.round(maxValue), keepOne: !!keepOne, markup};
      return yes();
    },
  });
  const trainCost = (e, s = SKILLS.includes(e.task) ? e.task : 'stock') => CREW_BY_ID[e.id].wage * 3 * e.skills[s];
}
