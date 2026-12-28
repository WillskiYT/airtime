// Visitors who bring a deal: selling you a card, swapping one, or asking for one from your binder.
import {fmt} from '../core/money.js';
import {isCents} from './market.js';

const MAX_ROUNDS = 4;

export function installDeals(S) {
  const {state, sim, bus, run, rng, cards, no, yes} = S;
  const value = (ref) => S.cardValue(ref);
  const purse = (p) => p.money - p.spent;

  const wantable = (p) => {
    const out = [];
    for (const key of Object.keys(state.cards)) if (S.spare(key) > 0) { const v = value({key, grade: null}); if (v >= 120 && v <= purse(p) * 1.1) out.push([{key, grade: null, uid: null}, Math.sqrt(v)]); }
    for (const g of state.graded) { const v = value(g); if (v <= purse(p) * 1.1) out.push([{key: g.key, grade: g.grade, uid: g.uid}, Math.sqrt(v)]); }
    return out;
  };
  function theirCard() {                                                 // the best card out of a pack or two they opened earlier
    const packs = state.licenses.filter((id) => id.startsWith('pack_') || id.startsWith('prism_'));
    let best = null;
    for (let i = 0; i < 3; i++) for (const key of cards.rollPack(rng.pick(packs), rng, {pity: 0}).keys) { const v = value({key, grade: null}); if (!best || v > best.v) best = {key, v}; }
    const grade = state.level >= 8 && rng.chance(0.12) ? rng.int(6, 10) : null;
    return {key: best.key, grade, uid: null};
  }
  S.makeOffer = (p) => {
    const mine = wantable(p), kind = rng.weighted([['sell', 5], ['buy', mine.length ? 4 : 0], ['trade', mine.length ? 2.2 : 0]]);
    let gives = [], wants = [], ask = 0;
    if (kind === 'sell') {
      gives = [theirCard()];
      ask = Math.max(25, Math.round(value(gives[0]) * rng.range(0.6, 1) / 25) * 25);
      p.limit = Math.round(ask * rng.range(0.76, 0.95));                 // lowest they would take
    } else if (kind === 'buy') {
      wants = [rng.weighted(mine)];
      ask = Math.max(25, Math.round(value(wants[0]) * rng.range(0.82, 1.1) / 25) * 25);
      p.limit = Math.round(ask * rng.range(1.04, 1.24));                 // most they would pay
    } else {
      wants = [rng.weighted(mine)];
      const v = value(wants[0]), sets = new Set(state.licenses.filter((id) => id.startsWith('pack_')).map((id) => id.slice(5)));
      const fits = [];
      for (const set of sets) for (const key of cards.allKeys(set)) { const w = value({key, grade: null}); if (w > v * 0.75 && w < v * 1.45 && key !== wants[0].key) fits.push(key); }
      if (!fits.length) return false;
      gives = [{key: rng.pick(fits), grade: null, uid: null}];
      ask = Math.max(0, Math.round((value(gives[0]) - v) * rng.range(0.5, 1) / 25) * 25);
      p.limit = Math.round(ask * rng.range(0.4, 0.9));
    }
    run.offers[p.id] = {customerId: p.id, kind, gives, wants, ask, mood: 1, rounds: 0};
    bus.emit('offer:new', {customerId: p.id});
    return true;
  };
  const end = (p, accepted) => {
    delete run.offers[p.id];
    p.patience = 1; p.do = 'pause'; p.t = 0.8; p.then = 'decide';
    bus.emit('offer:done', {customerId: p.id, accepted});
  };
  function seal(p, o, cents) {
    if (S.actor && o.wants.length) return no('They want a card from the host\'s binder');
    const has = (r) => (r.uid ? state.graded.some((g) => g.uid === r.uid) : S.loose(r.key) > 0);
    if (!o.wants.every(has)) return no('You no longer have that card');
    if (o.kind !== 'buy' && state.money < cents) return no(`You need ${fmt(cents)}`);
    if (o.kind !== 'buy') { if (cents) S.spend(cents, 'cards'); S.today().goods += cents; }
    for (const r of o.wants) S.takeRef(r);
    for (const r of o.gives) S.gainRef(r);
    if (o.kind === 'buy') {
      S.earn('offer', cents, {x: p.x, z: p.z});
      const r = (S.today().sales.card ||= {qty: 0, revenue: 0});
      r.qty++; r.revenue += cents;
      p.spent += cents;
    }
    p.dealt = true;
    S.stat('deals'); S.addXp(5 + Math.min(20, Math.round(Math.sqrt(cents / 100))), p.x, p.z);
    p.sayT = 0; S.say(p, {icon: 'heart', text: ['Deal', 'Pleasure doing business', 'Fair enough']});
    end(p, true);
    return yes({result: 'accepted', price: cents});
  }
  const refuse = (p) => { p.notes.push('offer'); p.sayT = 0; S.say(p, {icon: 'sad', text: ['Never mind then', 'I will ask elsewhere']}); end(p, false); };

  sim.respond = (id, answer = {}) => {
    const o = run.offers[id], p = S.customer(id);
    if (!o || !p) return no('They have already gone');
    if (answer.accept === true) return seal(p, o, o.ask);
    if (answer.accept === false) { refuse(p); return yes({result: 'refused'}); }
    const c = answer.counter;
    if (!isCents(c) || c < 0) return no('Enter an amount');
    const selling = o.kind === 'buy';                                    // you are the seller
    if (selling ? c <= o.ask : c >= o.ask) return seal(p, o, o.ask);     // you never do worse than their own offer
    if (selling ? c <= p.limit : c >= p.limit) return seal(p, o, c);
    o.rounds++;
    const gap = Math.abs(c - p.limit) / Math.max(100, p.limit);
    o.mood = Math.max(0, Math.round((o.mood - 0.16 - gap * 0.9) * 100) / 100);
    if (o.mood <= 0 || o.rounds >= MAX_ROUNDS) { refuse(p); return yes({result: 'left'}); }
    o.ask = Math.round(o.ask + (p.limit - o.ask) * 0.4);                  // they meet you part of the way
    p.patience = Math.min(1, p.patience + 0.15);
    p.sayT = 0; S.say(p, {icon: 'deal', text: selling ? ['That is steep. How about this?', 'Meet me here'] : ['I need a bit more', 'It is worth more than that']});
    return yes({result: 'countered', ask: o.ask, mood: o.mood, rounds: o.rounds});
  };
}
