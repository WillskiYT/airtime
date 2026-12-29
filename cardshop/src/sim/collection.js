// The player's own cards: ripping packs, displays, bulk, fusing, grading, the pack machine and the duel deck.
import {PRODUCT} from '../data/products.js';
import {GRADE_SERVICES} from '../data/events.js';
import {FURN} from '../data/furniture.js';
import {nextUid} from '../core/state.js';
import {fmt} from '../core/money.js';
import {problem} from '../duel/deck.js';
import {isCents} from './market.js';

export function installCollection(S) {
  const {state, sim, bus, rng, cards, no, yes} = S;
  const known = (key) => { try { return !!cards.cardInfo(key); } catch { return false; } };
  const deckCount = (key) => state.duel.deck.reduce((n, k) => n + (k === key), 0);

  S.loose = (key) => state.cards[key] || 0;
  S.spare = (key) => Math.max(0, S.loose(key) - deckCount(key));         // copies not promised to the duel deck
  S.gainCard = (key, n = 1) => {
    const fresh = !state.seen[key];
    if (fresh) { state.seen[key] = state.day; bus.emit('card:new', {key}); }
    if (n) state.cards[key] = S.loose(key) + n;
    return fresh;
  };
  S.dropCard = (key, n = 1) => { const left = S.loose(key) - n; if (left > 0) state.cards[key] = left; else delete state.cards[key]; };
  S.gainRef = (ref) => {
    if (!ref.grade) { S.gainCard(ref.key); return; }
    S.gainCard(ref.key, 0);
    state.graded.push({uid: ref.uid ?? nextUid(state), key: ref.key, grade: ref.grade, day: ref.day ?? state.day});
  };
  // Take one card out of the collection. Returns the stored ref, or null when the player does not have it.
  S.takeRef = (ref) => {
    if (ref?.grade || ref?.uid) {
      const i = state.graded.findIndex((g) => g.uid === ref.uid);
      return i < 0 ? null : state.graded.splice(i, 1)[0];
    }
    if (!ref?.key || !S.loose(ref.key)) return null;
    S.dropCard(ref.key);
    return {key: ref.key, grade: null, uid: null};
  };
  const wantAll = (keys) => {                                            // are these exact copies spare?
    const need = new Map();
    for (const k of keys) need.set(k, (need.get(k) || 0) + 1);
    for (const [k, n] of need) {
      if (S.loose(k) < n) return 'You do not have all of these cards';
      if (S.spare(k) < n) return 'Some of these are in your duel deck';
    }
    return null;
  };

  // Opening packs ----------------------------------------------------------------------------------
  S.openPack = (productId, by = 'hand') => {
    const r = cards.rollPack(productId, rng, {pity: state.pity});
    state.pity = r.pity ?? 0;
    state.totals.packs++;
    S.today().ripped++;
    S.today().goods += S.unitCost(productId);
    const values = r.keys.map((key) => S.cardValue({key, grade: null}));
    r.keys.forEach((key, i) => { if (!state.totals.bestPull || values[i] > state.totals.bestPull.value) state.totals.bestPull = {key, value: values[i], day: state.day}; });
    if (r.kind === 'supernova') S.stat('supernova');
    S.stat('ripped');
    S.addXp(by === 'hand' ? 2 + r.keys.reduce((n, k) => n + Math.max(0, cards.excitement(k) - 1) * 2, 0) : 1);
    return {keys: r.keys, kind: r.kind || 'normal', values};
  };
  const intoBinder = (keys) => keys.map((k) => S.gainCard(k));
  const packIn = (c) => (!c || c.kind !== 'stock' ? 'That carton is gone' : c.by ? 'Your crew is carrying that' : S.elsewhere(c) ? 'Someone else is holding that' : PRODUCT[c.product].cat !== 'pack' ? 'Only booster packs can be ripped' : c.qty < 1 ? 'No packs left' : null);
  const usePack = (c, n) => { c.qty -= n; if (!c.qty && (c.loose || c.where !== 'held')) S.removeCarton(c); else bus.emit('carton:change', {uid: c.uid}); };

  // Bulk, grading ----------------------------------------------------------------------------------
  const service = (id) => GRADE_SERVICES.find((s) => s.id === id);
  const gradeFee = (keys, s) => keys.reduce((n, key) => n + s.fee + Math.round(S.cardValue({key, grade: null}) * s.share), 0);
  const nthCopy = (key, n) => cards.latentGrade(key, state.seed, n);
  const machine = (uid) => { const f = S.furn(uid); return f?.type === 'packbot' ? f : null; };

  Object.assign(sim, {
    GRADE_SERVICES,
    spare: S.spare,
    ripFrom(source = {}) {
      let productId, left;
      if (source.carton !== undefined) {
        const c = S.carton(source.carton), why = packIn(c);
        if (why) return no(why);
        productId = c.product;
        usePack(c, 1); left = c.qty;
      } else {
        const f = S.furn(source.furn), s = f?.slots[source.slot];
        if (!s?.product || s.qty < 1) return no('No packs left');
        if (PRODUCT[s.product].cat !== 'pack') return no('Only booster packs can be ripped');
        productId = s.product;
        S.slotDelta(f, source.slot, -1); left = s.qty;
      }
      const p = S.openPack(productId);
      return yes({productId, keys: p.keys, isNew: intoBinder(p.keys), values: p.values, kind: p.kind, left});
    },
    ripCarton(uid, max = Infinity) {
      const c = S.carton(uid), why = packIn(c);
      if (why) return no(why);
      const n = Math.min(c.qty, Math.floor(max) || 0), productId = c.product, packs = [];
      if (n < 1) return no('No packs left');
      usePack(c, n);
      for (let i = 0; i < n; i++) { const p = S.openPack(productId); packs.push({keys: p.keys, isNew: intoBinder(p.keys), values: p.values, kind: p.kind}); }
      return yes({productId, packs});
    },
    fuse(keys) {
      if (!Array.isArray(keys) || keys.length !== 5) return no('Pick five cards');
      if (!keys.every(known)) return no('Unknown card');
      const info = keys.map((k) => cards.cardInfo(k)), {set, finish} = info[0];
      if (info.some((i) => i.set !== set || i.finish !== finish)) return no('All five need the same set and finish');
      if (finish >= 5) return no('Nothing shines brighter than this');
      const why = wantAll(keys);
      if (why) return no(why);
      for (const k of keys) S.dropCard(k);
      const key = rng.pick(cards.allKeys(set).filter((k) => cards.cardInfo(k).finish === finish + 1));
      const fresh = S.gainCard(key);
      S.stat('fused');
      S.addXp(3 + finish * 3);
      return yes({key, isNew: fresh, value: S.cardValue({key, grade: null})});
    },

    showCard(uid, slot, ref, price) {
      const f = S.furn(uid), t = f && FURN[f.type];
      if (!t?.cardSlots[slot]) return no('Cards cannot go there');
      if (f.cards[slot]) return no('There is already a card here');
      if (!ref?.key || !known(ref.key)) return no('Pick a card first');
      if (t.gradedOnly && !ref.grade) return no('The vault only takes graded cards');
      if (!t.notForSale && (!isCents(price) || price < 1 || price > 1e9)) return no('Enter a price above zero');
      if (!ref.grade && S.loose(ref.key) && !S.spare(ref.key)) return no('That card is in your duel deck');
      const got = S.takeRef(ref);
      if (!got) return no('You do not have that card');
      f.cards[slot] = {...got, price: t.notForSale ? 0 : price, ...(S.actor ? {owner: S.actor} : {})};
      bus.emit('cardslot', {uid, slot});
      S.stat('shown');
      if (t.appeal) S.refreshAppeal();
      return yes();
    },
    takeCard(uid, slot) {
      const f = S.furn(uid), c = f?.cards[slot];
      if (!c) return no('There is no card there');
      f.cards[slot] = null;
      S.returnRef(c);
      bus.emit('cardslot', {uid, slot});
      if (FURN[f.type].appeal) S.refreshAppeal();
      return yes({ref: {key: c.key, grade: c.grade, uid: c.uid}});
    },

    // Spare cards become tins and crates. Leftovers under a full tin stay in the binder.
    sellBulk(keys) {
      const bench = state.furniture.find((f) => f.type === 'bench');
      if (!bench) return no('You need a sorting bench');
      if (!Array.isArray(keys) || !keys.every(known)) return no('Unknown card');
      const small = PRODUCT.bulk_s, large = PRODUCT.bulk_l;
      if (keys.length < small.needs) return no(`A tin takes ${small.needs} cards`);
      const why = wantAll(keys);
      if (why) return no(why);
      const crates = Math.floor(keys.length / large.needs), tins = Math.floor((keys.length - crates * large.needs) / small.needs);
      const used = crates * large.needs + tins * small.needs;
      for (const k of keys.slice(0, used)) S.dropCard(k);
      const at = S.spot(bench) || bench, made = [];
      for (const [p, n] of [[large, crates], [small, tins]]) for (let left = n; left > 0; left -= p.carton) {
        const spot = S.nav.nearest(at.x, at.z, 4) || at;
        made.push(S.addCarton({product: p.id, qty: Math.min(left, p.carton)}, spot.x, spot.z).uid);
        S.ensurePrice(p.id);
      }
      S.stat('bulk', used);
      S.addXp(crates * 6 + tins * 2);
      return yes({cartons: made, used, crates, tins});
    },

    loadBot(uid, cartonUid) {
      const f = machine(uid), c = S.carton(cartonUid);
      if (!f) return no('That is not a pack machine');
      const why = packIn(c);
      if (why) return no(why === 'Only booster packs can be ripped' ? 'It only takes booster packs' : why);
      if (c.where === 'rack') return no('Take the carton off the rack first');
      const have = f.extra.queue.reduce((n, q) => n + q.qty, 0), n = Math.min(c.qty, FURN.packbot.hopper - have);
      if (n < 1) return no('The hopper is full');
      const q = f.extra.queue.find((o) => o.product === c.product);
      if (q) q.qty += n; else f.extra.queue.push({product: c.product, qty: n});
      f.extra.feed = c.product;                                          // what crew should keep putting in
      usePack(c, n);
      return yes({loaded: n});
    },
    collectBot(uid) {
      const f = machine(uid);
      if (!f) return no('That is not a pack machine');
      if (!f.extra.out.length) return no('No cards to collect yet');
      const keys = f.extra.out;
      f.extra.out = [];
      const isNew = intoBinder(keys);
      return yes({keys, isNew, values: keys.map((key) => S.cardValue({key, grade: null}))});
    },

    // The loupe shows wear, and the grades that wear can mean.
    inspect(key) {
      if (!known(key) || !S.loose(key)) return no('You do not have that card');
      const {clues} = nthCopy(key, state.gradeSeq[key] || 0);
      S.stat('inspected');
      return yes({clues, range: cards.gradeRange(clues)});
    },
    gradeQuote: (keys, serviceId) => { const s = service(serviceId); return s && keys?.every(known) ? yes({fee: gradeFee(keys, s), dueDay: state.day + s.days}) : no('No such grading service'); },
    gradeSend(keys, serviceId) {
      const s = service(serviceId);
      if (!s) return no('No such grading service');
      if (state.level < s.level) return no(`${s.name} opens at level ${s.level}`);
      if (!Array.isArray(keys) || !keys.length || keys.length > 20) return no('Send 1 to 20 cards at a time');
      if (!keys.every(known)) return no('Unknown card');
      const why = wantAll(keys);
      if (why) return no(why);
      const fee = gradeFee(keys, s);
      if (!S.spend(fee, 'grading')) return no(`That costs ${fmt(fee)}`);
      const copies = keys.map((key) => { const n = state.gradeSeq[key] || 0; state.gradeSeq[key] = n + 1; S.dropCard(key); return n; });
      state.grading.push({id: nextUid(state), service: s.id, keys: [...keys], copies, dueDay: state.day + s.days, back: false});
      S.stat('graded', keys.length);
      bus.emit('grade:sent');
      return yes({fee, dueDay: state.day + s.days});
    },
    gradeCollect() {
      const ready = state.grading.filter((g) => g.dueDay <= state.day);
      if (!ready.length) return no(state.grading.length ? 'Still at the lab' : 'Nothing sent for grading');
      state.grading = state.grading.filter((g) => g.dueDay > state.day);
      const out = [];
      for (const g of ready) g.keys.forEach((key, i) => {
        const {grade} = nthCopy(key, g.copies[i]), uid = nextUid(state);
        state.graded.push({uid, key, grade, day: state.day});
        out.push({key, grade, uid, value: S.cardValue({key, grade}), raw: S.cardValue({key, grade: null})});
        if (grade === 10) S.stat('tens');
        S.addXp(2 + grade);
      });
      return Object.assign(out, {ok: true, cards: out});                  // a plain list that also carries ok, like every command
    },
    setDeck(keys) {
      if (!Array.isArray(keys) || !keys.every(known)) return no('Unknown card');
      const why = problem(state, keys);
      if (why) return no(why);
      state.duel.deck = [...keys];
      return yes();
    },
  });

  S.tickMachines = (dt) => {
    for (const f of state.furniture) {
      if (f.type !== 'packbot' || !f.extra?.queue.length) continue;
      f.extra.t += dt;
      while (f.extra.t >= FURN.packbot.secondsPerPack && f.extra.queue.length) {
        f.extra.t -= FURN.packbot.secondsPerPack;
        const q = f.extra.queue[0];
        f.extra.out.push(...S.openPack(q.product, 'machine').keys);
        if (--q.qty <= 0) f.extra.queue.shift();
      }
    }
  };
  S.gradeMorning = () => S.eachPlayer(() => {
    let n = 0;
    for (const g of state.grading) if (!g.back && g.dueDay <= state.day) { g.back = true; n += g.keys.length; }
    if (n) { bus.emit('grade:back'); bus.emit('toast', {text: `${n} graded ${n === 1 ? 'card is' : 'cards are'} back`, tone: 'good'}); }
  });
}
