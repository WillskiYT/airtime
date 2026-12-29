// Shoppers: who arrives, what they look for, how they judge prices, where they sit, and why they leave.
import * as L from '../core/layout.js';
import {FURN} from '../data/furniture.js';
import {PRODUCTS, PRODUCT, CATEGORY_NAMES} from '../data/products.js';
import {VISITOR_SPECIES} from '../data/crew.js';
import {nextUid} from '../core/state.js';
import {hash, createRng} from '../core/rng.js';
import {autoDeck} from '../duel/rules.js';
import {REVIEWS, REVIEWERS, REVIEWS_KEPT} from '../data/reviews.js';
import {KINDS, REASONS, LINES, SPECIES_WEIGHTS, OUTFITS, SKINS, DUEL_NAMES} from './people.js';

export const MAX_PEOPLE = 25;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const DOOR = {x: 0, z: 0.85}, MAX_BAG = 9;
// When several things went wrong, this one is given as the reason. Earlier wins.
const BLAME = ['queue', 'nopay', 'crowd', 'dust', 'closing', 'price', 'stock', 'fee', 'seat', 'budget', 'range', 'offer', 'card', 'look'];

export function installCustomers(S) {
  const {state, sim, bus, run, rng, cards, nav, no, yes} = S;
  const byId = (id) => run.customers.find((p) => p.id === id);
  const inShop = (p) => p.z < 0;
  S.customer = byId;

  // Speech -----------------------------------------------------------------------------------------
  S.say = (p, line, secs = 3.2) => {
    if (p.sayT > secs * 0.5) return;
    p.bubble = {icon: line.icon, text: rng.pick(line.text || line.say)}; p.sayT = secs;
    bus.emit('customer:say', {id: p.id, icon: p.bubble.icon, text: p.bubble.text});
  };
  // Remember a problem, tell the player, and log the sale that got away.
  const note = (p, code, {what = null, value = 0, quiet = false} = {}) => {
    if (!p.notes.includes(code)) p.notes.push(code);
    if (what) S.logMissed(code, what, value);
    if (!quiet) S.say(p, REASONS[code]);
  };

  // Arrivals ---------------------------------------------------------------------------------------
  // A shop worth looking at holds a few more people before it feels crowded.
  S.capacity = () => Math.min(MAX_PEOPLE, 9 + 2 * state.modules.filter((m) => m.kind === 'shop').length + Math.floor(state.level / 6) + Math.min(4, Math.floor(state.appeal / 12)));
  const shipToday = () => S.shipOn(state.day);
  function look(kind) {
    const species = rng.weighted(SPECIES_WEIGHTS);
    return {seed: rng.int(1, 1e6), species: VISITOR_SPECIES.includes(species) ? species : 'people', colors: [rng.pick(OUTFITS), rng.pick(SKINS[species]), rng.pick(OUTFITS)], scale: Math.round((kind === 'cadet' ? rng.range(0.74, 0.9) : rng.range(0.92, 1.1)) * 100) / 100};
  }
  function pickKind(fromShip) {
    const ship = shipToday(), ev = S.eventNow();
    return rng.weighted(Object.entries(KINDS).filter(([, k]) => state.level >= k.level).map(([id, k]) => {
      let w = k.weight * (fromShip ? 0.25 + (ship.kinds[id] || 0) : 1);
      if (id === 'duelist' && ev.play > 1) w *= ev.play;
      if (id === 'broker' && ev.offers) w *= ev.offers;
      if (id === 'collector' && ev.cards) w *= ev.cards;
      return [id, w];
    }));
  }
  function makeWants(k, fromShip) {
    const ship = shipToday(), ev = S.eventNow(), stockedCats = S.stockedCats(), out = [];
    const cats = Object.entries(k.tastes).map(([cat, w]) => {
      const licensed = S.licensedCats().has(cat);
      const reach = stockedCats.has(cat) ? 1 : licensed ? 0.45 : cat === 'bulk' ? 0 : PRODUCTS.some((p) => p.cat === cat && p.license && p.license.level <= state.level) ? 0.12 : 0;
      return [cat, w * reach * (ev.cats[cat] || 1) * (fromShip && ship.wants.includes(cat) ? 2.6 : 1)];
    }).filter((e) => e[1] > 0);
    const n = 1 + rng.chance(0.62) + rng.chance(0.32) + rng.chance(0.14);
    for (let i = 0; i < n && cats.length; i++) {
      const cat = rng.weighted(cats);
      if (!out.some((w) => w.cat === cat)) out.push({cat, done: false, tries: 0});
    }
    return out;
  }
  S.spawn = (fromShip = false) => {
    if (run.customers.length >= MAX_PEOPLE) return null;
    const kind = pickKind(fromShip), k = KINDS[kind], ev = S.eventNow(), side = rng.chance(0.5) ? 1 : -1;
    const grown = 1 + 0.105 * (state.level - 1);
    const p = S.makePerson({
      id: `c${nextUid(state)}`, kind, look: look(kind), x: side * rng.range(15.8, 16.8), z: rng.range(4.2, 7.6), pace: k.pace * rng.range(0.9, 1.15), side,
      money: Math.round(k.budget * grown * Math.exp(rng.normal() * 0.42 - 0.05)), wait: k.wait * rng.range(0.85, 1.2),
      wants: makeWants(k, fromShip), notes: [], seen: {}, limits: {}, spent: 0, ship: fromShip,
      cardStops: rng.chance(clamp(k.cards * (ev.cards || 1), 0, 0.95)) ? 1 + rng.chance(0.4) : 0, element: rng.pick(cards.ELEMENTS).id,
      wantPlay: rng.chance(clamp(k.play * (ev.play || 1), 0, 0.9)), wantOffer: state.level >= 2 && rng.chance(clamp(k.offer * (ev.offers || 1), 0, 0.95)), willDuel: rng.chance(k.duel), skill: clamp(k.skill + rng.range(-0.15, 0.15) + state.level * 0.008, 0.05, 1),
      dusty: rng.chance(clamp(k.dust * (fromShip ? shipToday().dust ?? 1 : 1), 0, 0.85)) ? rng.range(0.45, 1) : 0, shed: 1, impulse: rng.chance(0.45) ? 1 : 0, paid: false, played: false, dealt: false, duelled: false,
    });
    p.pace *= 1.12;
    S.goTo(p, {x: DOOR.x + rng.range(-0.6, 0.6), z: DOOR.z}, 'door');
    run.customers.push(p);
    return p;
  };

  // Early birds: a few people already stand outside before the doors open. They give up in ones and twos, so a slow morning
  // costs a little. Day one waits for the player, who is still learning where things are.
  S.earlyBirds = () => Math.round((2 + S.capacity() / 5) * state.buzz);
  S.gatherOutside = () => {
    for (let i = 0, n = S.earlyBirds(); i < n; i++) {
      const p = S.spawn(false);
      if (!p) return;
      const at = nav.nearest(-1.9 - (i % 5) * 0.75 + rng.range(-0.12, 0.12), 1.3 + Math.floor(i / 5) * 0.8 + rng.range(-0.15, 0.15), 1.5);
      if (!at) { run.customers.pop(); return; }
      Object.assign(p, {x: at.x, z: at.z, do: 'outside', then: null, goal: null, path: null, speed: 0, anim: 'idle', heading: Math.PI, early: true, t: state.day === 1 ? 700 : rng.range(100, 320), lag: 0.4 + i * rng.range(0.7, 1.3)});
    }
  };

  // Shelves ----------------------------------------------------------------------------------------
  const purse = (p) => p.money - p.spent - p.bag.reduce((n, i) => n + i.price, 0);
  const faces = () => {
    const out = [];
    for (const f of state.furniture) {
      const t = FURN[f.type];
      if (!t.slots.length) continue;
      for (const face of t.slots.some((s) => s.face === -1) ? [1, -1] : [1]) out.push({f, face, slots: t.slots.map((s, i) => i).filter((i) => t.slots[i].face === face)});
    }
    return out;
  };
  // How tempting something is: people with money to spend lean towards the better things on the shelf.
  const lure = (p, price) => 0.35 + Math.min(1, price / (purse(p) * 0.3 + 1));
  const near = (p, at) => 1 / (1 + Math.hypot(at.x - p.x, at.z - p.z) * 0.12);
  function findShelf(p, want) {
    const options = [];
    let any = false;
    for (const o of faces()) {
      const ids = o.slots.map((i) => o.f.slots[i]).filter((s) => s?.qty > 0 && (want ? PRODUCT[s.product].cat === want.cat : true)).map((s) => s.product);
      if (!ids.length || p.seen[`${o.f.uid}:${o.face}`]) continue;
      const at = S.spot(o.f, o.face, rng.range(-0.35, 0.35));
      if (!at) continue;
      any = true;
      const afford = ids.filter((id) => state.prices[id] <= purse(p));
      if (!afford.length) continue;
      options.push([{...o, at}, near(p, at) * [...new Set(afford)].reduce((n, id) => n + lure(p, state.prices[id]), 0)]);
    }
    return options.length ? rng.weighted(options) : any ? 'poor' : null;
  }
  const limitFor = (p, cat) => (p.limits[cat] ??= S.personalLimit(cat) + (p.kind === 'captain' ? 0.05 : p.kind === 'cadet' ? -0.02 : 0));

  function judgeShelf(p) {
    const {f, face, slots, want} = p.target;
    p.seen[`${f.uid}:${face}`] = 1;
    if (!S.furn(f.uid)) return;
    const stock = slots.map((i) => ({i, s: f.slots[i]})).filter((o) => o.s?.qty > 0);
    const wanted = want ? stock.filter((o) => PRODUCT[o.s.product].cat === want.cat) : stock;
    const seen = new Set(), ids = [...new Set(wanted.map((o) => o.s.product))].map((id) => [id, rng() * lure(p, state.prices[id])]).sort((a, b) => b[1] - a[1]);
    let choice = null;
    for (const [id] of ids) {
      const p0 = PRODUCT[id];
      seen.add(id);
      const price = state.prices[id], ratio = price / S.marketPrice(id);
      if (price > purse(p)) { note(p, 'budget', {what: id, value: price, quiet: true}); continue; }
      if (ratio > limitFor(p, p0.cat)) { note(p, 'price', {what: id, value: price}); if (seen.size > 1) break; continue; }
      choice = {id, price, ratio, cat: p0.cat};
      break;
    }
    if (want) { want.tries++; if (choice || want.tries > 1) want.done = true; }
    if (!choice) return;
    const {id, price, ratio, cat} = choice;
    const flush = purse(p) > price * 5, pack = cat === 'pack';
    const keen = 1 + rng.chance(pack ? 0.62 : 0.12) + (pack && rng.chance(0.4) ? rng.int(1, 3) : 0) + (pack && ratio < 0.97 ? rng.int(1, 2) : 0) + (flush && rng.chance(0.5) ? rng.int(1, pack ? 3 : 1) : 0);
    let left = Math.min(keen, Math.floor(purse(p) / price), MAX_BAG - p.bag.length);
    if (ratio < 0.93) S.say(p, LINES.bargain);
    p.picks = [];
    for (const o of wanted) for (let k = 0; o.s.product === id && k < o.s.qty && left > 0; k++, left--) p.picks.push({f, slot: o.i, id, price});
  }
  // Nobody reaches past the player: a shelf being filled or repriced is left alone for a moment, though not for ever.
  const GRACE = 3, GRACE_MAX = 9;
  const hands = new Map();
  S.touch = (key) => hands.set(key, S.clock + GRACE);
  S.handsOn = (p, slots) => {
    const f = p.target.f, on = slots.some((i) => S.clock < Math.max(hands.get(`${f.uid}:${i}`) || 0, hands.get(f.slots[i]?.product) || 0));
    if (!on) { p.held = 0; return false; }
    return (p.held = (p.held || 0) + 0.3) < GRACE_MAX;
  };
  function takeOne(p) {                                                  // returns false when the shelf no longer matches the plan
    const {f, slot, id, price} = p.picks.shift(), s = f.slots[slot];
    if (!S.furn(f.uid) || s?.product !== id || s.qty < 1 || price > purse(p)) return false;
    S.slotDelta(f, slot, -1);
    const item = {type: 'product', id, price, cost: S.unitCost(id), from: {uid: f.uid, slot}};
    p.bag.push(item);
    state.bags[p.id] = p.bag;
    bus.emit('customer:pick', {id: p.id, item});
    return true;
  }

  // Single cards -----------------------------------------------------------------------------------
  const cardTables = () => state.furniture.filter((f) => FURN[f.type].cardSlots.length && !FURN[f.type].notForSale && f.cards.some(Boolean));
  function judgeCards(p) {
    const {f} = p.target;
    if (!S.furn(f.uid)) return;
    p.seen[`${f.uid}:1`] = 1;
    let eager = false;
    for (const slot of rng.shuffle(f.cards.map((c, i) => (c ? i : -1)).filter((i) => i >= 0)).slice(0, 9)) {
      const c = f.cards[slot], info = cards.cardInfo(c.key), worth = S.cardValue(c);
      const pull = (p.kind === 'collector' ? 0.2 : 0.11) * (info.element === p.element ? 2 : 1) * (c.grade >= 9 ? 1.5 : 1) * (1 + 0.12 * cards.excitement(c.key));
      if (!rng.chance(pull)) continue;
      if (c.price > purse(p)) { note(p, 'budget', {what: 'card', value: c.price, quiet: true}); continue; }
      eager = true;
      if (c.price / worth > limitFor(p, 'card')) { note(p, 'price', {what: 'card', value: c.price}); continue; }
      f.cards[slot] = null;
      const item = {type: 'card', ref: {key: c.key, grade: c.grade, uid: c.uid, ...(c.day ? {day: c.day} : {}), ...(c.owner ? {owner: c.owner} : {})}, price: c.price, worth, from: {uid: f.uid, slot}};
      p.bag.push(item);
      state.bags[p.id] = p.bag;
      bus.emit('cardslot', {uid: f.uid, slot});
      bus.emit('customer:pick', {id: p.id, item});
      S.say(p, LINES.pretty);
      p.anim = 'reach';
      return;
    }
    if (!eager) note(p, 'card', {quiet: true});
  }
  // Put something back where it came from, or anywhere sensible. Nothing is ever lost.
  S.returnItem = (item, x = 0, z = -2) => {
    const f = S.furn(item.from?.uid);
    if (item.type === 'card') {
      if (f && FURN[f.type].cardSlots[item.from.slot] && !f.cards[item.from.slot]) { f.cards[item.from.slot] = {...item.ref, price: item.price}; bus.emit('cardslot', {uid: f.uid, slot: item.from.slot}); }
      else S.returnRef(item.ref);
      return;
    }
    const fits = (o, i) => o.slots[i]?.product === item.id && o.slots[i].qty < S.slotCap(o, i, item.id);
    if (f && FURN[f.type].slots[item.from.slot] && fits(f, item.from.slot)) return S.slotDelta(f, item.from.slot, 1);
    for (const o of state.furniture) for (let i = 0; i < o.slots.length; i++) if (fits(o, i)) return S.slotDelta(o, i, 1);
    S.returnStock(item.id, 1, x, z);
  };
  S.emptyBag = (p) => {
    for (const item of p.bag) S.returnItem(item, p.x, p.z);
    p.bag = [];
    delete state.bags[p.id];
  };

  // Deciding ---------------------------------------------------------------------------------------
  const pause = (p, secs, then) => { p.do = 'pause'; p.t = secs; p.then = then; p.anim = 'idle'; p.speed = 0; };
  function decide(p) {
    if (state.phase !== 'open') { if (!p.bag.length && !p.paid && !p.played) note(p, 'closing', {quiet: true}); return finish(p); }
    if (!p.dustOk) {
      p.dustOk = true;
      if (state.cleanliness < 0.55) {
        if (rng.chance((0.55 - state.cleanliness) * 1.1)) { note(p, 'dust'); return finish(p); }
        S.say(p, LINES.noisy);
      } else if (rng.chance(0.12)) S.say(p, LINES.hello);
    }
    if (p.wantOffer) { p.wantOffer = false; if (goOffer(p)) return; }
    if (p.wantPlay) { p.wantPlay = false; if (goSeat(p)) return; }
    if (p.bag.length >= MAX_BAG) return finish(p);
    for (const w of p.wants) {
      if (w.done) continue;
      const o = findShelf(p, w);
      if (o && o !== 'poor') { p.target = {...o, want: w}; return S.goTo(p, o.at, 'browse', shelfHeading(o.f, o.face)); }
      w.done = true;
      if (o === 'poor') note(p, 'budget', {what: w.cat, value: 0});
      else if (!w.tries) note(p, S.licensedCats().has(w.cat) ? 'stock' : 'range', {what: w.cat, value: S.typicalPrice(w.cat)});
    }
    if (p.cardStops > 0) {
      p.cardStops--;
      const tables = cardTables().filter((f) => !p.seen[`${f.uid}:1`]).map((f) => [f, S.spot(f, 1, rng.range(-0.4, 0.4))]).filter((o) => o[1]);
      if (tables.length) {
        const [f, at] = rng.weighted(tables.map((o) => [o, near(p, o[1]) * (1 + o[0].cards.filter(Boolean).length)]));
        p.target = {f, face: 1};
        return S.goTo(p, at, 'cards', shelfHeading(f, 1));
      }
      if (p.kind === 'collector') note(p, 'card', {quiet: true});
    }
    if (p.impulse > 0) {
      p.impulse--;
      const o = findShelf(p, null);
      if (o && o !== 'poor') { p.target = {...o, want: null}; return S.goTo(p, o.at, 'browse', shelfHeading(o.f, o.face)); }
    }
    finish(p);
  }
  const shelfHeading = (f, face) => f.rot * L.TURN + (face === 1 ? Math.PI : 0);
  function finish(p) { if (p.bag.length) S.joinLine(p); else S.leave(p); }

  S.leave = (p, code = null) => {
    if (p.leaving) return;
    if (code) note(p, code);
    S.freeSeat(p); S.leaveLine(p);
    delete run.offers[p.id];
    if (p.bag.length) S.emptyBag(p);
    p.leaving = true;
    const happy = p.paid || p.played || p.dealt || p.duelled;
    if (!happy) {
      p.why = BLAME.find((c) => p.notes.includes(c)) || 'look';
      S.logWalkout(p.why);
      if (!p.bubble || p.sayT < 1) { p.sayT = 0; S.say(p, REASONS[p.why]); }
    } else S.logServed(p);
    p.mood = happy && !p.notes.some((c) => c === 'price' || c === 'dust' || c === 'queue') ? 'happy' : happy || p.why === 'look' ? 'fine' : 'upset';
    p.pace *= p.mood === 'upset' ? 1.15 : 1;
    review(p, !happy ? p.why : p.mood !== 'happy' ? 'mixed' : p.duelled ? 'duelled' : p.dealt ? 'dealt' : p.played && !p.paid ? 'played' : 'paid');
    exit(p);
  };
  // About two in five visitors write a few words. This has dice of its own, so it changes nothing else about the day.
  function review(p, why) {
    const r = createRng(hash(`${state.seed}:review:${p.id}`)), d = REVIEWS[why];
    if (!d || !r.chance(0.4)) return;
    const used = state.reviews.slice(0, 12).map((x) => x.text), fresh = d.text.filter((t) => !used.includes(t));
    state.reviews.unshift({id: p.id, name: r.pick(REVIEWERS), day: state.day, minute: Math.floor(state.minute), stars: r.int(...d.stars), text: r.pick(fresh.length ? fresh : d.text)});
    if (state.reviews.length > REVIEWS_KEPT) state.reviews.length = REVIEWS_KEPT;
    bus.emit('review', {id: p.id});
  }
  const exit = (p) => S.goTo(p, {x: (rng.chance(0.5) ? 1 : -1) * rng.range(15.8, 16.8), z: rng.range(4.2, 7.6)}, 'gone');
  const remove = (p) => { run.customers.splice(run.customers.indexOf(p), 1); };

  // Play tables ------------------------------------------------------------------------------------
  const seatPoint = (f, i) => { const s = FURN[f.type].seats[i], w = L.localToWorld(f, s.x, s.z), at = nav.nearest(w.x, w.z, 0.3); return at && at.d < 0.2 ? at : null; };
  S.playTables = () => state.furniture.filter((f) => FURN[f.type].seats.length);
  function goSeat(p) {
    const tables = S.playTables();
    if (!tables.length) { if (p.kind === 'duelist' && state.level >= 4 && rng.chance(0.35)) note(p, 'seat'); return false; }
    const ratio = state.fee / S.usualFee();
    if (ratio > 1.22 + 0.13 * rng.normal()) { note(p, 'fee', {what: 'table', value: state.fee}); return false; }
    if (state.fee > purse(p)) return false;
    let best = null;
    for (const f of tables) {
      const t = S.table(f);
      for (let i = 0; i < t.seats.length; i++) {
        if (t.seats[i]) continue;
        const other = t.seats[i ^ 1], at = seatPoint(f, i);
        if (!at) continue;
        const score = (other && !t.matches[i >> 1] ? 10 : 0) + near(p, at) + rng() * 0.2;
        if (!best || score > best.score) best = {f, i, at, score};
      }
    }
    if (!best) { note(p, 'seat'); p.wantPlayLater = true; return false; }
    S.table(best.f).seats[best.i] = p.id;
    p.seat = {uid: best.f.uid, seat: best.i};
    S.goTo(p, best.at, 'sit', (((FURN[best.f.type].seats[best.i].face + best.f.rot) & 3)) * L.TURN);
    return true;
  }
  S.freeSeat = (p) => {
    if (!p.seat) return;
    const t = run.tables[p.seat.uid];
    if (t && t.seats[p.seat.seat] === p.id) {
      t.seats[p.seat.seat] = null;
      const m = t.matches[p.seat.seat >> 1];
      if (m) { t.matches[p.seat.seat >> 1] = null; const o = byId(t.seats[p.seat.seat ^ 1]); if (o && o.do === 'seated') { o.anim = 'sit'; o.t = 0; } }
    }
    p.seat = null; p.seated = null;
  };
  S.tickTables = (dt) => {
    for (const f of S.playTables()) {
      const t = S.table(f);
      t.playing = false;
      for (let k = 0; k < t.matches.length; k++) {
        const a = byId(t.seats[k * 2]), b = byId(t.seats[k * 2 + 1]);
        let m = t.matches[k];
        const ready = a?.seated && b?.seated;
        if (!m && ready && state.phase === 'open' && !a.packing && !b.packing) {
          m = t.matches[k] = {t: 0, len: rng.range(45, 85)};
          for (const p of [a, b]) { p.spent += state.fee; p.played = true; p.anim = 'play'; }
          S.earn('table', state.fee * 2, {x: f.x, z: f.z, qty: 2});
          S.addXp(3 + Math.round(state.level / 5), f.x, f.z);
          S.stat('matches');
        }
        if (!m) continue;
        if (!ready) { t.matches[k] = null; continue; }
        t.playing = true;
        m.t += dt;
        if (state.phase !== 'open') m.len = Math.min(m.len, m.t + 8);
        if (m.t < m.len) continue;
        t.matches[k] = null;
        const w = rng.chance(0.5) ? a : b, l = w === a ? b : a;
        w.anim = 'cheer'; l.anim = 'sad';
        S.say(w, LINES.won); if (rng.chance(0.5)) S.say(l, LINES.lost);
        const again = state.phase === 'open' && Math.min(purse(a), purse(b)) > state.fee * 2 && rng.chance(0.3);
        for (const p of [a, b]) { p.packing = again ? 2.5 : 0; if (!again) { p.standIn = 2.2 + rng() * 1.5; p.impulse++; } }
      }
    }
  };

  // Offers -----------------------------------------------------------------------------------------
  function offerSpot() {
    const c = S.counters()[0], lines = S.allLineSpots();
    let best = null;
    for (let i = 0; i < 14; i++) {
      const m = rng.pick(state.modules.filter((o) => o.kind === 'shop')), r = L.room(m), at = nav.nearest(rng.range(r.x0 + 0.6, r.x1 - 0.6), -m.cz * 6 - rng.range(0.8, 5.4), 0.6);
      if (!at || at.z > -1.9 && Math.abs(at.x) < 1.6 || at.z > -0.3) continue;
      if (lines.some((s) => Math.hypot(s.x - at.x, s.z - at.z) < 0.8)) continue;
      const d = c ? Math.abs(Math.hypot(c.x - at.x, c.z - at.z) - 2) : 0;
      if (!best || d < best.d) best = {x: at.x, z: at.z, d};
    }
    return best;
  }
  function goOffer(p) {
    const at = Object.keys(run.offers).length < 3 && offerSpot();
    if (!at) return false;
    S.goTo(p, at, 'offer', 0);
    return true;
  }

  // Duels ------------------------------------------------------------------------------------------
  let poolFor = '', pool = [];
  S.duelPool = () => {                                                   // creatures from every set the shop may sell, plus the first
    const sets = ['dawn', 'rings', 'abyss', 'fall'].filter((s) => state.licenses.includes(`pack_${s}`)), id = sets.join();
    if (id !== poolFor) { poolFor = id; pool = sets.flatMap((s) => cards.allKeys(s)).filter((k) => k.endsWith('-0')); }
    return pool;
  };
  S.makeOpponent = (seedText, name, skill, lookOf) => {                  // own generator, so asking twice changes nothing
    const r = createRng(hash(`${state.seed}:${seedText}`)), keys = r.shuffle(S.duelPool().slice()).slice(0, 26 + Math.round(skill * 30));
    return {name: name || r.pick(DUEL_NAMES), skill: Math.round(skill * 100) / 100, deck: autoDeck(keys, cards.duelStats, r, 0.35 + skill * 0.65), look: lookOf};
  };

  // One customer, one tick -------------------------------------------------------------------------
  const arrive = {
    door(p) {
      if (state.phase !== 'open') { p.leaving = true; p.mood = 'fine'; return exit(p); }
      const inside = run.customers.reduce((n, o) => n + (inShop(o) && !o.leaving), 0);
      if (inside >= S.capacity()) { S.logTurnedAway(); note(p, 'crowd'); p.leaving = true; p.mood = 'upset'; review(p, 'crowd'); return exit(p); }
      const at = nav.nearest(rng.range(-0.5, 0.5), -1.2, 1) || {x: 0, z: -0.8};
      p.entered = true;
      S.today().customers++; state.totals.customers++;
      bus.emit('customer:enter', {id: p.id});
      S.goTo(p, at, 'decide');
    },
    decide,
    browse(p) { p.do = 'browse'; p.t = rng.range(1.3, 2.8); p.anim = 'browse'; },
    cards(p) { p.do = 'cards'; p.t = rng.range(2.2, 4.2); p.anim = 'browse'; },
    sit(p) {
      const f = S.furn(p.seat?.uid);
      if (!f) { S.freeSeat(p); return decide(p); }
      p.seated = {uid: f.uid, seat: p.seat.seat}; p.do = 'seated'; p.anim = 'sit'; p.t = 0; p.standIn = 0; p.packing = 0; p.patience = 1;
    },
    offer(p) {
      p.do = 'offer'; p.anim = 'idle'; p.patience = 1;
      if (!S.makeOffer(p)) return decide(p);
      S.say(p, LINES.deal, 5);
    },
    gone(p) { remove(p); },
  };
  function tickOne(p, dt) {
    if (p.sayT > 0 && (p.sayT -= dt) <= 0) p.bubble = null;
    if (p.dusty > 0) shed(p, dt);
    switch (p.do) {
      case 'walk': {
        const was = p.z, r = S.walk(p, dt);
        if (was < 0 && p.z >= 0 && p.entered && !p.left) { p.left = true; bus.emit('customer:leave', {id: p.id, mood: p.mood || 'fine'}); }
        if (r === 'arrived') { if (p.goal.face !== null) p.face = p.goal.face; arrive[p.then](p); }
        else if (r === 'lost') lost(p);
        return;
      }
      case 'line': return S.tickLine(p, dt);
      case 'outside':                                                    // in they come once the sign turns, one after another
        if (state.phase === 'open') { if ((p.lag -= dt) <= 0) S.goTo(p, {x: DOOR.x + rng.range(-0.6, 0.6), z: DOOR.z}, 'door'); return; }
        if ((p.t -= dt) <= 0 || state.phase !== 'prep') { p.leaving = true; p.mood = 'fine'; exit(p); }
        return;
      case 'pause': if ((p.t -= dt) <= 0) (arrive[p.then] || decide)(p); return;
      case 'browse':
        S.turn(p, p.face, dt);
        if ((p.t -= dt) > 0) return;
        if (S.handsOn(p, p.target.slots)) { p.t = 0.3; return; }
        p.picks = null; judgeShelf(p);
        if (p.picks?.length) { p.do = 'reach'; p.t = 0.35; p.anim = 'reach'; } else pause(p, 0.4, 'decide');
        return;
      case 'reach':
        S.turn(p, p.face, dt);
        if ((p.t -= dt) > 0) return;
        if (!p.picks.length) return pause(p, 0.3, 'decide');
        if (S.handsOn(p, [p.picks[0].slot])) { p.t = 0.3; p.anim = 'browse'; return; }
        p.anim = 'reach';
        takeOne(p); p.t = 0.42;
        return;
      case 'cards':
        S.turn(p, p.face, dt);
        if ((p.t -= dt) > 0) return;
        judgeCards(p); pause(p, 0.7, 'decide');
        return;
      case 'seated': {
        S.turn(p, p.face, dt);
        const t = run.tables[p.seat?.uid];
        if (!t) { S.freeSeat(p); return decide(p); }
        if (p.standIn > 0) { if ((p.standIn -= dt) <= 0) { S.freeSeat(p); decide(p); } return; }
        if (p.packing > 0) { if ((p.packing -= dt) <= 0) p.anim = 'sit'; return; }
        if (t.matches[p.seat.seat >> 1]) return;
        if (p.played && !t.seats[p.seat.seat ^ 1]) { S.freeSeat(p); return decide(p); }
        p.t += dt; p.patience = clamp(1 - p.t / 48, 0, 1);
        if (p.t > 6 && p.t - dt <= 6) S.say(p, LINES.waiting);
        if (p.patience <= 0 || state.phase !== 'open') { S.freeSeat(p); if (!p.played) note(p, 'seat', {quiet: p.patience > 0}); p.patience = 1; decide(p); }
        return;
      }
      case 'offer': {
        const o = run.offers[p.id];
        if (!o) return decide(p);
        p.t += dt;
        p.patience = clamp(p.patience - dt / (o.rounds ? 110 : 75), 0, 1);
        if (p.patience <= 0 || state.phase !== 'open' && (p.patience -= dt / 12) <= 0) { delete run.offers[p.id]; bus.emit('offer:done', {customerId: p.id, accepted: false}); note(p, 'offer'); p.patience = 1; decide(p); }
        return;
      }
      default: decide(p);
    }
  }
  function lost(p) {                                                     // the way is gone: pick something else, or be helped out
    if (p.leaving || p.then === 'door') { S.unstick(p); return; }
    if (p.then === 'sit') S.freeSeat(p);
    if ((p.lost = (p.lost || 0) + 1) > 6) { S.unstick(p); p.lost = 0; }
    pause(p, 0.6, 'decide');
  }

  // Moondust ---------------------------------------------------------------------------------------
  const tidy = () => { state.cleanliness = Math.round(clamp(1 - state.dust.reduce((n, d) => n + d.amount, 0) / 9, 0, 1) * 1000) / 1000; };
  S.addDust = (x, z, amount) => {
    const near = state.dust.find((d) => Math.hypot(d.x - x, d.z - z) < 0.7);
    if (near) near.amount = Math.min(1, near.amount + amount);
    else if (state.dust.length < 24) { const d = {id: nextUid(state), x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, amount}; state.dust.push(d); bus.emit('dust:add', {id: d.id}); }
    tidy();
  };
  S.removeDust = (d) => { state.dust.splice(state.dust.indexOf(d), 1); bus.emit('dust:remove', {id: d.id}); tidy(); };
  function shed(p, dt) {
    if (!inShop(p) || p.speed < 0.2 || (p.shed -= dt) > 0) return;
    p.shed = 5;                                                          // time to catch them before it reaches the floor
    if (p.dusty < 0.2) { p.dusty = 0; return; }
    S.addDust(p.x, p.z, 0.3 + p.dusty * 0.2);
    p.dusty = Math.max(0, p.dusty - 0.4);
  }
  S.cleanAt = (x, z, dt, reach = 0.8) => {
    let n = 0;
    for (const d of [...state.dust]) if (Math.hypot(d.x - x, d.z - z) < reach) { n++; if ((d.amount -= 1.5 * dt) <= 0) { S.removeDust(d); S.stat('dust'); S.addXp(1, d.x, d.z); } }
    for (const p of run.customers) if (p.dusty > 0 && Math.hypot(p.x - x, p.z - z) < reach + 0.2) { n++; p.dusty = Math.max(0, p.dusty - 1.6 * dt); if (!p.dusty) { S.stat('dust'); S.addXp(2, p.x, p.z); S.say(p, LINES.clean); } }
    if (n) tidy();
    return n;
  };
  let purifyT = 0;
  S.tickPurifiers = (dt) => {
    if ((purifyT += dt) < 0.25) return;
    const step = purifyT; purifyT = 0;
    if (!state.dust.length && !run.customers.some((p) => p.dusty > 0)) return;
    for (const f of state.furniture) {
      if (f.type !== 'purifier') continue;
      const r2 = FURN.purifier.radius ** 2;
      for (const d of [...state.dust]) if ((d.x - f.x) ** 2 + (d.z - f.z) ** 2 < r2 && (d.amount -= 0.12 * step) <= 0) S.removeDust(d);
      for (const p of run.customers) if (p.dusty > 0 && inShop(p) && (p.x - f.x) ** 2 + (p.z - f.z) ** 2 < r2) p.dusty = Math.max(0, p.dusty - 0.7 * step);
    }
    tidy();
  };

  // Layout changes ---------------------------------------------------------------------------------
  S.customersLayoutChanged = () => {
    for (const p of run.customers) {
      const at = nav.nearest(p.x, p.z, 3) || nav.nearest(0, 1.5, 3);
      if (at.d) { p.x = at.x; p.z = at.z; }
      S.repath(p);
      const shelf = ['browse', 'cards', 'reach'].includes(p.do) && (S.furn(p.target.f.uid) ? S.spot(p.target.f, p.target.face) : null);
      if (p.do === 'walk' && ['browse', 'cards', 'offer'].includes(p.then) || shelf === null || shelf && Math.hypot(shelf.x - p.x, shelf.z - p.z) > 1.2) pause(p, 0.2, 'decide');
      if (p.do === 'walk' && p.then === 'sit' && !(S.furn(p.seat.uid) && seatPoint(S.furn(p.seat.uid), p.seat.seat))) { S.freeSeat(p); pause(p, 0.2, 'decide'); }
    }
  };
  S.tickCustomers = (dt) => { for (const p of [...run.customers]) if (p.holdBy) { p.anim = 'idle'; p.speed = 0; } else tickOne(p, dt); };

  let catsAt = -1, stocked = new Set();
  S.stockedCats = () => {                                                // refreshed a few times a minute, only steers what people ask for
    if (Math.abs(S.clock - catsAt) > 4) { catsAt = S.clock; stocked = new Set(state.furniture.flatMap((f) => f.slots.filter((s) => s?.qty > 0).map((s) => PRODUCT[s.product].cat))); }
    return stocked;
  };
  S.licensedCats = () => new Set(state.licenses.map((id) => PRODUCT[id].cat));
  S.typicalPrice = (cat) => { const l = PRODUCTS.filter((p) => p.cat === cat && (!p.license || p.license.level <= state.level + 1)); return l.length ? S.marketPrice(l[0].id) : 0; };
  S.catName = (c) => (c === 'card' ? 'Single cards' : c === 'table' ? 'Play tables' : CATEGORY_NAMES[c] || PRODUCT[c]?.name || c);

  Object.assign(sim, {
    clean(x, z, dt) {
      if (![x, z, dt].every(Number.isFinite) || dt <= 0) return no('Nothing to clean');
      const n = S.cleanAt(x, z, Math.min(dt, 0.2));
      return n ? yes({cleaned: n}) : no('Nothing to clean here');
    },
    canDuel(id) {
      if (id === 'tournament') return S.tournamentOpponent();
      const p = byId(id);
      if (!p || p.leaving || !inShop(p)) return no('They have already gone');
      if (p.duelled) return no('They have had their duel for today');
      if (p.holdBy && p.holdBy !== S.me()) return no('They are already in a duel');
      if (!p.willDuel) return no('They are not up for a duel');
      if (p.do === 'line' || run.offers[id] || p.seated && run.tables[p.seated.uid]?.matches[p.seated.seat >> 1]) return no('They are busy right now');
      p.opponent ||= S.makeOpponent(id, null, p.skill, p.look);
      return yes({opponent: p.opponent});
    },
    // The visitor waits at the table until the match is scored, because the shop may run on meanwhile.
    startDuel(id) {
      const can = sim.canDuel(id);
      if (can.ok && id !== 'tournament') byId(id).holdBy = S.me();
      return can;
    },
    endDuel(id) { const p = byId(id); if (p?.holdBy === S.me()) p.holdBy = null; return yes(); },
    duelResult(id, {won = false, draw = false, left = false} = {}) {
      if (id === 'tournament') return S.tournamentResult({won, draw, left});
      const p = byId(id);
      if (!p?.opponent || p.duelled || (p.holdBy && p.holdBy !== S.me())) return no('No duel to score');
      p.duelled = true; p.holdBy = null;
      if (left) { p.notes.push('look'); S.mood(-0.02); S.say(p, {icon: 'sad', text: ['Oh. All right then']}); return yes({xp: 0}); }
      const xp = won ? 12 + state.level * 2 : draw ? 6 : 4;
      S.addXp(xp, p.x, p.z);
      if (!draw) state.duel[won ? 'wins' : 'losses']++;
      if (won) { state.duel.rank++; S.stat('duelWins'); p.impulse++; S.mood(0.01); }
      S.say(p, won ? LINES.lost : LINES.won);
      if (!won) return yes({xp});
      // The loser hands over a booster of something the shop already sells.
      const gift = rng.pick(state.licenses.filter((l) => PRODUCT[l].cat === 'pack' && PRODUCT[l].tier === 'std'));
      S.returnStock(gift, 1, p.x, p.z);
      S.stat('gifts');
      bus.emit('toast', {text: `${p.opponent.name} hands you a ${PRODUCT[gift].name}`, tone: 'good'});
      return yes({xp, gift});
    },
  });
}
