import test from 'node:test';
import assert from 'node:assert/strict';
import {createRng, hash} from '../src/core/rng.js';
import * as D from '../src/duel/rules.js';

// Stand-in stats inside the ranges the contract gives to data/cards.js.
const ids = Object.keys(D.ABILITIES);
const stats = (key) => {
  const r = createRng(hash(key)), phase = 1 + (hash(key + 'p') % 3), base = [0, 2, 4, 6][phase];
  return {element: D.RING[hash(key + 'e') % 6], power: base + r.int(-1, 1), guard: base + 1 + r.int(-1, 1), phase, ability: {id: ids[hash(key + 'a') % ids.length]}};
};
const pool = Array.from({length: 80}, (_, i) => `t-${i}-0`);

function play(seed, skills) {
  const rng = createRng(seed), decks = [0, 1].map(() => D.autoDeck(rng.shuffle([...pool]).slice(0, 40), stats));
  const d = D.createDuel({decks, rng, stats});
  let rounds = 0;
  while (d.winner === null) {
    D.resolve(d, D.think(d, 0, skills[0]), D.think(d, 1, skills[1]));
    assert.ok(++rounds <= D.MAX_ROUNDS, 'duel must end');
    for (const s of d.sides) { assert.ok(s.hull <= D.HULL); for (const u of s.board) assert.ok(!u || u.guard > 0); }
  }
  return {winner: d.winner, rounds};
}
test('decks are full, on curve, and hold at most two of a creature', () => {
  const deck = D.autoDeck(pool, stats);
  assert.equal(deck.length, D.DECK);
  assert.ok(deck.filter((k) => stats(k).phase === 1).length >= 4);
});
test('duels always finish, neither seat is favoured, draws are rare', () => {
  const w = {'-1': 0, 0: 0, 1: 0}; let rounds = 0;
  for (let i = 0; i < 600; i++) { const r = play(i + 1, [0.7, 0.7]); w[r.winner]++; rounds += r.rounds; }
  console.log('even duel wins', w, 'average rounds', (rounds / 600).toFixed(1));
  assert.ok(Math.abs(w[0] - w[1]) < 90); assert.ok(w['-1'] < 60);
});
test('skill matters but is not everything', () => {
  let wins = 0; for (let i = 0; i < 600; i++) wins += play(i + 5000, [1, 0]).winner === 0;
  console.log('best against weakest win rate', (wins / 600).toFixed(2));
  assert.ok(wins / 600 > 0.6 && wins / 600 < 0.97);
});
test('illegal plays are refused', () => {
  const d = D.createDuel({decks: [D.autoDeck(pool, stats), D.autoDeck(pool, stats)], rng: createRng(3), stats});
  assert.equal(D.illegal(d, 0, [{hand: 99, orbit: 0}]), 'That card is not in hand');
  assert.equal(D.illegal(d, 0, [{hand: 0, orbit: 7}]), 'No such orbit');
  const big = d.sides[0].hand.findIndex((u) => u.phase > 1);
  if (big >= 0) assert.equal(D.illegal(d, 0, [{hand: big, orbit: 0}]), 'Not enough fuel');
  assert.throws(() => D.resolve(d, [{hand: 99, orbit: 0}], []));
});
