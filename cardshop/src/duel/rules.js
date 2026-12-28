// Far Survey duel rules. Pure logic: no DOM, no three.js, seeded random only.
// Two players, 12-card decks, 20 hull, three orbits (lanes). Both sides commit their plays in secret, then the round resolves.
// Fuel starts at 1, rises to 6. A creature costs its phase in fuel. Unblocked creatures hit the enemy hull.
export const HULL = 20, ORBITS = 3, DECK = 12, HAND = 4, MAX_FUEL = 6, MAX_ROUNDS = 14;

// Each element has the edge over the next one in the ring: +2 damage.
export const RING = ['flare', 'bloom', 'pulse', 'void', 'ore', 'frost'];
export const EDGE = 2;
export const hasEdge = (a, b) => RING[(RING.indexOf(a) + 1) % RING.length] === b;

// Ability ids that data/cards.js may use. `n` scales with phase.
export const ABILITIES = {
  none:   () => 'No ability.',
  swift:  () => 'Strikes first.',
  shell:  (n) => `Takes ${n} less damage from each hit.`,
  pierce: () => 'Leftover damage hits the enemy hull.',
  mend:   (n) => `Restores ${n} hull when it arrives.`,
  burst:  (n) => `Deals ${n} damage across its orbit when it arrives.`,
  drain:  () => 'Restores hull equal to half the damage it deals.',
  rally:  (n) => `Your other creatures gain ${n} power this round.`,
};

const clone = (u) => ({...u});
function unit(key, stats) {
  const s = stats(key), id = s.ability?.id in ABILITIES ? s.ability.id : 'none';
  return {key, element: s.element, power: s.power, guard: s.guard, max: s.guard, phase: s.phase, ability: id, n: s.phase, fresh: false};
}

export function createDuel({decks, rng, stats}) {
  const side = (deck) => {
    const pile = rng.shuffle(deck.slice(0, DECK).map((k) => unit(k, stats)));
    // Guarantee something playable on round one, so nobody loses to the shuffle.
    const cheap = pile.findIndex((u) => u.phase === 1);
    if (cheap > 0) [pile[0], pile[cheap]] = [pile[cheap], pile[0]];
    return {hull: HULL, pile, hand: pile.splice(0, HAND), board: Array(ORBITS).fill(null)};
  };
  return {round: 1, fuel: 1, sides: [side(decks[0]), side(decks[1])], winner: null, rng};
}

// plays: [{hand: index, orbit}]. Playing onto your own creature replaces it. Returns a reason string, or null when legal.
export function illegal(duel, who, plays) {
  const s = duel.sides[who], hands = new Set(), orbits = new Set();
  let fuel = 0;
  for (const p of plays) {
    const u = s.hand[p.hand];
    if (!u) return 'That card is not in hand';
    if (!(p.orbit >= 0 && p.orbit < ORBITS)) return 'No such orbit';
    if (hands.has(p.hand)) return 'That card is already committed';
    if (orbits.has(p.orbit)) return 'One card per orbit each round';
    hands.add(p.hand); orbits.add(p.orbit); fuel += u.phase;
  }
  return fuel > duel.fuel ? 'Not enough fuel' : null;
}

// Resolves a round and returns the list of things that happened, for the screen to animate in order.
export function resolve(duel, playsA, playsB) {
  if (duel.winner !== null) return [];
  const log = [], both = [playsA, playsB];
  for (const who of [0, 1]) { const why = illegal(duel, who, both[who]); if (why) throw new Error(why); }

  for (const who of [0, 1]) {
    const s = duel.sides[who];
    for (const p of both[who]) { const u = s.hand[p.hand]; u.fresh = true; s.board[p.orbit] = u; log.push({type: 'play', who, orbit: p.orbit, unit: clone(u)}); }
    const used = new Set(both[who].map((p) => p.hand));
    s.hand = s.hand.filter((_, i) => !used.has(i));
  }

  const hull = (who, amount, orbit) => {
    if (!amount) return;
    const s = duel.sides[who];
    s.hull = Math.min(HULL, s.hull + amount);
    log.push({type: amount < 0 ? 'hull' : 'mend', who, orbit, amount: Math.abs(amount), hull: Math.max(0, s.hull)});
  };
  const strike = (from, orbit, amount, src) => {                       // damage a unit; returns damage left over
    const t = duel.sides[1 - from].board[orbit];
    if (!t) return amount;
    const edge = src && hasEdge(src.element, t.element) ? EDGE : 0;
    const dealt = Math.max(1, amount + edge - (t.ability === 'shell' ? t.n : 0)), left = Math.max(0, dealt - t.guard);
    t.guard -= dealt;
    log.push({type: 'hit', who: 1 - from, orbit, amount: dealt, edge: edge > 0, guard: Math.max(0, t.guard)});
    return left;
  };
  const sweep = () => {
    for (const who of [0, 1]) duel.sides[who].board.forEach((u, o) => {
      if (u && u.guard <= 0) { duel.sides[who].board[o] = null; log.push({type: 'fade', who, orbit: o, key: u.key}); }
    });
  };

  for (let o = 0; o < ORBITS; o++) for (const who of [0, 1]) {         // arrival effects
    const u = duel.sides[who].board[o];
    if (!u?.fresh) continue;
    if (u.ability === 'mend') hull(who, u.n, o);
    if (u.ability === 'burst') strike(who, o, u.n, null);
  }
  sweep();

  const boost = [0, 1].map((who) => duel.sides[who].board.map((_, o) => duel.sides[who].board.reduce((n, u, i) => n + (u && i !== o && u.ability === 'rally' ? u.n : 0), 0)));
  const attack = (who, o, u) => {
    const power = u.power + boost[who][o], blocked = !!duel.sides[1 - who].board[o];
    log.push({type: 'attack', who, orbit: o, power});
    const left = strike(who, o, power, u);
    if (!blocked) hull(1 - who, -power, o);
    else if (u.ability === 'pierce') hull(1 - who, -left, o);
    if (u.ability === 'drain') hull(who, Math.floor(power / 2), o);
  };
  for (let o = 0; o < ORBITS; o++) {
    const a = duel.sides[0].board[o], b = duel.sides[1].board[o];
    const first = [a, b].map((u) => u?.ability === 'swift');
    if (first[0] !== first[1]) {                                       // one strikes first; the other answers only if it survives
      const w = first[0] ? 0 : 1, fast = [a, b][w], slow = [a, b][1 - w];
      attack(w, o, fast);
      if (slow && slow.guard > 0) attack(1 - w, o, slow);
    } else { if (a) attack(0, o, a); if (b) attack(1, o, b); }          // simultaneous: both land even if one falls
  }
  sweep();

  const [h0, h1] = duel.sides.map((s) => s.hull);
  const spent = duel.sides.every((s) => !s.pile.length && !s.hand.length && s.board.every((u) => !u));
  if (h0 <= 0 || h1 <= 0 || duel.round >= MAX_ROUNDS || spent) {
    duel.winner = h0 === h1 ? -1 : h0 > h1 ? 0 : 1;                    // -1 is a draw
    log.push({type: 'end', winner: duel.winner});
    return log;
  }
  duel.round++; duel.fuel = Math.min(MAX_FUEL, duel.round);
  for (const who of [0, 1]) {
    const s = duel.sides[who];
    s.board.forEach((u) => { if (u) u.fresh = false; });
    if (s.pile.length) { const u = s.pile.shift(); s.hand.push(u); log.push({type: 'draw', who, key: u.key}); }
  }
  log.push({type: 'round', round: duel.round, fuel: duel.fuel});
  return log;
}

// Every legal set of plays for a side (hands are small, so this stays cheap).
export function options(duel, who) {
  const s = duel.sides[who], out = [[]];
  const walk = (start, plays, fuel, orbits) => {
    for (let h = start; h < s.hand.length; h++) {
      if (s.hand[h].phase > fuel) continue;
      for (let o = 0; o < ORBITS; o++) {
        if (orbits & (1 << o)) continue;
        const next = [...plays, {hand: h, orbit: o}];
        out.push(next);
        walk(h + 1, next, fuel - s.hand[h].phase, orbits | (1 << o));
      }
    }
  };
  walk(0, [], duel.fuel, 0);
  return out;
}

// Opponent brain. skill 0..1: low skill picks among more of its ideas. It never looks at the other hand.
export function think(duel, who, skill = 0.5) {
  const me = duel.sides[who], foe = duel.sides[1 - who];
  const score = (plays) => {
    const board = me.board.map((u) => u && clone(u));
    let v = 0;
    for (const p of plays) { if (board[p.orbit]) v -= board[p.orbit].guard * 0.8 + board[p.orbit].phase; board[p.orbit] = me.hand[p.hand]; v += 0.4 * me.hand[p.hand].phase; }
    for (let o = 0; o < ORBITS; o++) {
      const u = board[o], t = foe.board[o];
      if (u && t) {
        const out = u.power + (hasEdge(u.element, t.element) ? EDGE : 0), back = t.power + (hasEdge(t.element, u.element) ? EDGE : 0);
        v += Math.min(out, t.guard) + (out >= t.guard ? 2.5 : 0) - (back >= u.guard ? 1.5 : 0) + (u.ability === 'pierce' ? Math.max(0, out - t.guard) : 0);
      } else if (u) v += u.power * 1.25 + (u.power >= foe.hull ? 50 : 0);
      else if (t) v -= t.power * 1.25 + (t.power >= me.hull ? 50 : 0);
      if (u?.ability === 'mend' && u.fresh !== false) v += Math.min(u.n, HULL - me.hull) * 0.5;
    }
    return v;
  };
  const ranked = options(duel, who).map((plays) => ({plays, v: score(plays)})).sort((a, b) => b.v - a.v);
  const spread = Math.max(1, Math.round((1 - skill) * Math.min(8, ranked.length)));
  return ranked[Math.floor(duel.rng() * spread)].plays;
}

// A playable deck from a pool of keys: a sensible fuel curve, best cards first. `quality` 0..1 for opponents.
export function autoDeck(pool, stats, rng = null, quality = 1) {
  const want = {1: 5, 2: 4, 3: 3}, deck = [], used = new Map();
  const worth = (k) => { const s = stats(k); return s.power + s.guard + (s.ability?.id && s.ability.id !== 'none' ? 1.5 : 0) + (rng ? rng() * (1 - quality) * 8 : 0); };
  const ranked = pool.map((k) => [k, worth(k)]).sort((a, b) => b[1] - a[1]).map((e) => e[0]);
  const same = (k) => k.replace(/-\d$/, '');                           // finishes of one creature count as the same card
  const take = (ok) => { for (const k of ranked) { if (deck.length >= DECK) return; if ((used.get(same(k)) || 0) < 2 && ok(k)) { deck.push(k); used.set(same(k), (used.get(same(k)) || 0) + 1); want[stats(k).phase]--; } } };
  take((k) => want[stats(k).phase] > 0);
  take(() => true);
  return deck;
}
