// Prices: what things are worth, how that moves, and how likely a shopper is to pay what you ask.
import {PRODUCTS, PRODUCT, CATEGORY_NAMES} from '../data/products.js';
import {SETS, SET} from '../data/sets.js';
import {NEWS} from '../data/events.js';
import {hash} from '../core/rng.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const HIST = 30;
// How sharply demand falls around the tipping point. Collectable gifts forgive a high price, sealed boxes do not.
const SPREAD = {pack: 0.056, boosterbox: 0.048, bulk: 0.08, figure: 0.08, plush: 0.085, comic: 0.075, binder: 0.07, card: 0.09};
export const roundPrice = (cents, mode) => Math.max(1, mode === 'whole' ? Math.max(100, Math.round(cents / 100) * 100) : mode === 'quarter' ? Math.max(25, Math.round(cents / 25) * 25) : Math.round(cents));
// A price with little loose change in it, so counting out coins stays quick: steps of 5 cents, then quarters from $2.00.
export const tidyPrice = (cents) => { const step = cents < 200 ? 5 : 25; return Math.max(step, Math.round(cents / step) * step); };
export const isCents = (n) => Number.isSafeInteger(n);

export function installMarket(S) {
  const {state, sim, rng, cards, bus, no, yes} = S;
  const m = state.market;
  m.products ||= {}; m.cards ||= {}; m.trend ??= null; m.news ||= [];

  for (const p of PRODUCTS) m.products[p.id] ||= {price: p.market, base: 1, hist: [p.market]};
  const indexIds = [...SETS.map((s) => s.id), ...cards.ELEMENTS.map((e) => e.id)];
  for (const id of indexIds) m.cards[id] ||= {price: 100, hist: [100]};   // index in percent of a card's base value

  const newsEffect = (kind, target) => m.news.reduce((n, e) => n + (e.kind === kind && e.target === target ? e.effect * (e.left > 0 ? 1 : 0) : 0), 0);

  S.marketPrice = (id) => m.products[id]?.price ?? 0;
  // Wholesale follows the market at half its swing, so a spike is worth riding and a dip still stings.
  S.unitCost = (id) => { const p = PRODUCT[id]; return Math.max(p.cost ? 1 : 0, Math.round(p.cost * (1 + (S.marketPrice(id) / p.market - 1) * 0.5))); };
  // Each card also has its own slow tide, fixed by its key, so no two cards move alike and nothing extra is saved.
  const tide = (key, day) => { const h = hash(key); return 1 + 0.07 * Math.sin((day + (h % 97)) * 2 * Math.PI / (11 + (h >>> 8) % 17)); };
  const valueOn = (ref, day, back = 0) => {
    const i = cards.cardInfo(ref.key), at = (id) => { const c = m.cards[id]; return (back ? c.hist[Math.max(0, c.hist.length - 1 - back)] : c.price) / 100; };
    return Math.max(1, Math.round(cards.baseValue(ref.key) * at(i.set) * at(i.element) * tide(ref.key, day) * (ref.grade ? cards.gradeMultiplier(ref.grade) : 1)));
  };
  S.cardValue = (ref) => valueOn(ref, state.day);

  // Demand curve: a smooth fall centred a little above market price. A better looking shop moves the tipping point up.
  S.tipping = () => 1.165 + 0.06 * (1 - Math.exp(-state.appeal / 45));
  S.chanceAt = (cat, ratio) => 1 / (1 + Math.exp((ratio - S.tipping()) / (SPREAD[cat] || 0.065)));
  // One shopper's personal limit, drawn so that a crowd of them reproduces the curve exactly.
  S.personalLimit = (cat) => { const u = clamp(rng(), 0.001, 0.999); return S.tipping() + (SPREAD[cat] || 0.065) * Math.log(u / (1 - u)); };

  const setPrice = (id, cents) => { state.prices[id] = cents; bus.emit('price', {product: id}); };
  S.ensurePrice = (id) => {
    if (state.prices[id]) return;
    const rule = state.rules[PRODUCT[id].cat];
    setPrice(id, rule ? roundPrice(S.marketPrice(id) * (1 + rule.markup / 100), rule.round) : tidyPrice(S.marketPrice(id)));
  };
  const applyRule = (cat) => {
    const rule = state.rules[cat];
    if (!rule) return 0;
    let n = 0;
    if (cat === 'card') {
      for (const f of state.furniture) f.cards.forEach((c, slot) => {
        if (!c || S.FURN[f.type].notForSale) return;
        const v = roundPrice(S.cardValue(c) * (1 + rule.markup / 100), rule.round);
        if (v !== c.price) { c.price = v; n++; bus.emit('price', {furn: f.uid, slot}); }
      });
      return n;
    }
    for (const p of PRODUCTS) if (p.cat === cat && (state.prices[p.id] || state.licenses.includes(p.id))) {
      const v = roundPrice(S.marketPrice(p.id) * (1 + rule.markup / 100), rule.round);
      if (v !== state.prices[p.id]) { setPrice(p.id, v); n++; }
    }
    return n;
  };
  S.applyRules = () => Object.keys(state.rules).reduce((n, c) => n + applyRule(c), 0);

  // One morning of market movement.
  S.marketDay = () => {
    for (const e of m.news) e.left--;
    m.news = m.news.filter((e) => e.left > 0);
    if (state.day >= 3 && m.news.length < 2 && rng.chance(m.news.length ? 0.15 : 0.45)) addNews();
    for (const p of PRODUCTS) {
      const r = m.products[p.id];
      // Sealed goods are repriced by the wholesalers once a week, each on its own weekday, and drift back to normal.
      if ((state.day + hash(p.id)) % 7 === 0) r.base = clamp(r.base + rng.normal() * 0.045 + (1 - r.base) * 0.35, 0.86, 1.18);
      r.price = Math.max(1, Math.round(p.market * r.base * (1 + newsEffect('cat', p.cat))));
      r.hist.push(r.price);
      if (r.hist.length > HIST) r.hist.shift();
    }
    for (const id of indexIds) {
      const c = m.cards[id], aim = 100 * (1 + newsEffect('set', id) + newsEffect('element', id));
      c.price = Math.round(clamp(c.price + (aim - c.price) * 0.4 + rng.normal() * 1.6, 60, 160) * 10) / 10;
      c.hist.push(c.price);
      if (c.hist.length > HIST) c.hist.shift();
    }
    m.trend = m.news[m.news.length - 1] || null;
  };
  function addNews() {
    const n = rng.pick(NEWS.filter((x) => x.kind !== 'cat' || state.level >= 4));
    const sets = SETS.filter((s) => state.licenses.includes(`pack_${s.id}`)), cats = [...new Set(state.licenses.map((id) => PRODUCT[id].cat))];
    const target = n.kind === 'element' ? rng.pick(cards.ELEMENTS).id : n.kind === 'set' ? rng.pick(sets).id : rng.pick(cats);
    if (m.news.some((e) => e.target === target)) return;
    const name = n.kind === 'element' ? cards.ELEMENTS.find((e) => e.id === target).name : n.kind === 'set' ? SET[target].name : CATEGORY_NAMES[target];
    m.news.push({id: n.id, kind: n.kind, target, effect: n.effect, left: n.days, day: state.day, title: n.title.replace('{name}', name), text: n.text.replace('{name}', name)});
  }

  Object.assign(sim, {
    marketPrice: S.marketPrice,
    unitCost: S.unitCost,
    cardValue: (ref) => (ref?.key ? S.cardValue(ref) : 0),
    cardHistory: (ref) => { const n = m.cards[indexIds[0]].hist.length; return Array.from({length: n}, (_, i) => valueOn(ref, state.day - (n - 1 - i), n - 1 - i)); },
    buyChance: (id, cents) => (PRODUCT[id] && cents > 0 ? S.chanceAt(PRODUCT[id].cat, cents / S.marketPrice(id)) : cents > 0 ? 0 : 1),
    cardBuyChance: (ref, cents) => S.chanceAt('card', cents / S.cardValue(ref)),
    // The price with the best expected profit per interested shopper.
    suggest(id) {
      const p = PRODUCT[id];
      if (!p) return 0;
      const market = S.marketPrice(id), cost = S.unitCost(id);
      let best = market, bestV = -1;
      for (let r = 0.9; r <= 1.4; r += 0.01) { const v = (market * r - cost) * S.chanceAt(p.cat, r); if (v > bestV) { bestV = v; best = market * r; } }
      return tidyPrice(best);
    },
    // One key press at the tag: market price plus a markup in percent, without odd cents.
    tidyPrice: (id, markup = 0) => (PRODUCT[id] ? tidyPrice(S.marketPrice(id) * (1 + markup / 100)) : 0),
    tidyCardPrice: (ref, markup = 0) => (ref?.key ? tidyPrice(S.cardValue(ref) * (1 + markup / 100)) : 0),
    setPrice(id, cents) {
      if (!PRODUCT[id]) return no('No such product');
      if (!isCents(cents) || cents < 1) return no('Enter a price above zero');
      if (cents > S.marketPrice(id) * 20) return no('Nobody would ever pay that');
      setPrice(id, cents);
      S.touch(id);
      S.stat('priced');
      return yes({price: cents});
    },
    setCardPrice(uid, slot, cents) {
      const f = S.furn(uid), c = f?.cards[slot];
      if (!c) return no('There is no card there');
      if (S.FURN[f.type].notForSale) return no('This one is only for show');
      if (!isCents(cents) || cents < 1) return no('Enter a price above zero');
      if (cents > 1e9) return no('Nobody would ever pay that');
      c.price = cents;
      bus.emit('price', {furn: uid, slot});
      return yes({price: cents});
    },
    setPriceRule(cat, rule) {
      if (cat === 'cards') cat = 'card';
      if (cat !== 'card' && !CATEGORY_NAMES[cat]) return no('No such category');
      if (!rule) { delete state.rules[cat]; return yes({changed: 0}); }
      const {markup, round = 'none'} = rule;
      if (!Number.isFinite(markup) || markup < -90 || markup > 300) return no('Pick a markup between -90 and 300 percent');
      if (!['none', 'quarter', 'whole'].includes(round)) return no('Unknown rounding');
      state.rules[cat] = {markup, round};
      S.stat('rules');
      return yes({changed: applyRule(cat)});
    },
  });
}
