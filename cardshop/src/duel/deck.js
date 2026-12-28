// Deck helpers shared by the duel screen and the deck editor. Pure logic.
import {DECK, autoDeck} from './rules.js';

export const sameCreature = (key) => key.replace(/-\d$/, '');
export const COPIES = 2;                                                // most copies of one creature in a deck

// Loose copies the player can duel with, newest finish kept as is. Each key appears once per usable copy.
export function pool(state) {
  const used = new Map(), out = [];
  for (const key of Object.keys(state.cards).sort((a, b) => b.slice(-1) - a.slice(-1))) {
    const s = sameCreature(key);
    for (let i = 0; i < state.cards[key] && (used.get(s) || 0) < COPIES; i++) { out.push(key); used.set(s, (used.get(s) || 0) + 1); }
  }
  return out;
}
export function problem(state, deck) {
  if (deck.length !== DECK) return `A deck needs ${DECK} cards`;
  const count = new Map(), creature = new Map();
  for (const k of deck) { count.set(k, (count.get(k) || 0) + 1); const s = sameCreature(k); creature.set(s, (creature.get(s) || 0) + 1); }
  for (const [k, n] of count) if ((state.cards[k] || 0) < n) return 'Some of these cards are no longer in your binder';
  for (const n of creature.values()) if (n > COPIES) return `Only ${COPIES} copies of a creature`;
  return null;
}
// The deck to duel with right now: the saved one, else the best the binder can make, topped up with loan cards from the house.
export function readyDeck(state, stats, loaners) {
  if (!problem(state, state.duel.deck)) return {deck: [...state.duel.deck], loaned: 0};
  const own = autoDeck(pool(state), stats);
  if (own.length >= DECK && own.some((k) => stats(k).phase === 1)) return {deck: own, loaned: 0};
  const keep = own.slice(0, 8), have = new Set(keep.map(sameCreature));
  const loan = autoDeck(loaners.filter((k) => !have.has(sameCreature(k))), stats).sort((a, b) => stats(a).phase - stats(b).phase).slice(0, DECK - keep.length);
  return {deck: [...keep, ...loan], loaned: loan.length};
}
