// Friends who work in the shop. The host's browser runs the only real simulation; a friend's commands run in it through
// `sim.as(friendId, fn)`. The shop, its money and its stock are shared. A binder is personal, so the fields named in BINDER
// are swapped for the friend's own while one of their commands runs, and every rule written for one player keeps working.
import {pick} from '../net/rules.js';

export const BINDER = ['cards', 'seen', 'graded', 'grading', 'pity', 'duel'];
export const emptyBinder = () => ({cards: {}, seen: {}, graded: [], grading: [], pity: 0, duel: {deck: [], wins: 0, losses: 0, rank: 0}});

// me: set on a friend's own copy of the shop, where the binder in `state` is already theirs.
export function installFriends(S, me = null) {
  const {state, sim, bus, run, no, yes} = S;
  let hostBinder = null;
  S.actor = me; S.copy = me !== null;
  S.me = () => (S.actor ? `player:${S.actor}` : 'player');
  S.isPlayer = (who) => typeof who === 'string' && (who === 'player' || who.startsWith('player:'));
  // Held by one of the other players?
  S.elsewhere = (c) => c.where === 'held' && !c.by && (c.who || null) !== S.actor;
  S.nameOf = (id) => (id ? state.friends[id]?.name : state.hostName) || 'A friend';

  function become(id) {
    if (id === S.actor) return;
    const now = pick(state, BINDER);
    if (S.actor) state.friends[S.actor].binder = now; else hostBinder = now;
    Object.assign(state, id ? state.friends[id].binder : hostBinder);
    S.actor = id;
  }
  sim.as = (id, fn) => {
    if (S.copy) return fn();
    if (id && !Object.hasOwn(state.friends, id)) return no('You are not part of this shop');
    const was = S.actor;
    become(id);
    try { return fn(); } finally { become(was); }
  };
  // A card that was on show goes back to whoever put it there.
  S.returnRef = (ref) => {
    const {owner = null, ...card} = ref;
    if (S.copy ? owner !== S.actor : owner && !Object.hasOwn(state.friends, owner)) { if (!S.copy) S.gainRef(card); return; }
    sim.as(owner, () => S.gainRef(card));
  };
  // Everyone with a binder, one after another.
  S.eachPlayer = (fn) => { sim.as(null, fn); if (!S.copy) for (const id of Object.keys(state.friends)) sim.as(id, fn); };

  sim.remote = S.copy;
  Object.assign(sim, {
    me: S.me, isPlayer: S.isPlayer,
    actor: () => S.actor,
    holds: (c) => c?.where === 'held' && !c.by && (c.who || null) === S.actor,
    // Hand a loose card or a slab to another player.
    give(ref, to = null) {
      if (to === S.actor) return no('That is you');
      if (!S.copy && to !== null && !Object.hasOwn(state.friends, to)) return no('They are not here');
      if (!ref?.key) return no('Pick a card first');
      if (!ref.uid && !ref.grade && S.loose(ref.key) && !S.spare(ref.key)) return no('That card is in your duel deck');
      const got = S.takeRef(ref), from = S.nameOf(S.actor);
      if (!got) return no('You do not have that card');
      if (!S.copy) sim.as(to, () => { S.gainRef(got); bus.emit('toast', {text: `${from} gave you ${S.cards.cardInfo(got.key).name}`, tone: 'good'}); });
      return yes({to});
    },
    // Someone went home: whatever they had in hand stays in the shop.
    release(id, x = 0, z = -2) {
      for (const c of [...state.cartons]) if (c.where === 'held' && c.who === id) {
        const at = S.nav.nearest(x, z, 6) || {x: 4, z: 2.4};
        delete c.who;
        if (c.kind === 'stock' && c.qty < 1) { S.removeCarton(c); continue; }
        if (c.loose) { S.stowLoose(c); continue; }
        Object.assign(c, {where: 'floor', rack: null, x: at.x, z: at.z}); S.perch(c);
        bus.emit('carton:change', {uid: c.uid});
      }
      for (const c of Object.values(run.counters)) if (c.operator === `player:${id}`) c.operator = null;
      for (const p of run.customers) if (p.holdBy === `player:${id}`) p.holdBy = null;
    },
  });
}
