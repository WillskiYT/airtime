// First steps. Each step reads what the shop has already done, so acting early or in another order still counts.
// The step number lives in state.flags.guide, apart from the sim's own goal counter; -1 means the player turned it off.
import {h} from './dom.js';
import {keycap, btn, ic} from './kit.js';
import {FURN} from '../data/furniture.js';

export function createTutorial(env) {
  const {state, bus, world} = env, guide = (state.flags.guide ||= {step: 0, seen: []});
  let from = null, t = 0;
  const flag = (name) => { if (!guide.seen.includes(name)) guide.seen.push(name); }, seen = (name) => guide.seen.includes(name);
  const did = (stat, n = 1) => () => (state.stats?.[stat] || 0) >= n;
  bus.on('duel:end', () => flag('duel'));
  const K = (...keys) => h('span.row.wrap', {style: {gap: '.35rem', display: 'inline-flex'}}, keys.map((k) => keycap(k)));

  // title, what to do, why it matters, keys, done(), tab: page that belongs to the step, rank: wait until this rank
  const STEPS = [
    {title: `Welcome to ${state.shopName}`, text: 'Your shop is a unit on a gravity ring, high above a planet with rings of its own. Walk around and look with the mouse. This note follows what you do, so there is no wrong order.', why: 'Prefer to find your own way? Esc opens the menu, and the guide can be turned off there.', keys: ['W', 'A', 'S', 'D'], done: () => { const p = world.camera?.position; if (!p || did('stocked')()) return true; from ||= {x: p.x, z: p.z}; return Math.hypot(p.x - from.x, p.z - from.z) > 1.6; }},
    {title: 'Bring in the delivery', text: 'Two cartons of boosters wait on the pad outside, to the right of the door. Look at one and pick it up.', keys: ['LMB'], done: () => state.cartons.some((c) => c.where === 'held') || did('stocked')()},
    {title: 'Fill a shelf', text: 'Aim at a shelf inside and hold the left button to stock it.', why: 'The right button takes stock back. A shelf remembers what goes on it, even when it sells out.', keys: ['LMB', 'RMB'], done: did('stocked')},
    {title: 'Set your price', text: 'Put the carton down, look at the stocked shelf and click to set its price. The wheel nudges it on the spot.', why: 'About 10% over the market price is a good start.', keys: ['Q', 'LMB', 'Wheel'], done: did('priced')},
    {title: 'Open the shop', text: 'Use the sign by the entrance. The clock only runs while you are open.', keys: ['LMB'], done: did('opened')},
    {title: 'Serve a customer', text: 'Stand at the counter when someone queues. Click each item to scan it, then take the card or chips they hold out. Key in the total, or count out the change.', why: 'Space does the next step for you, and the right button takes change back.', keys: ['LMB', 'Space', 'RMB'], done: did('served')},
    {title: 'Order more stock', text: 'Take out your phone and tap Products, or Restock when a shelf runs low. Press the green cart to add a carton, then check out.', why: 'The console on the wall right of the entrance shows the same pages on a bigger screen.', keys: ['Tab', 'LMB'], tab: 'orders', done: did('ordered')},
    {title: 'Rip a pack', text: 'Hold a carton of boosters, or look at one on a shelf, and open a pack for yourself.', why: 'Everything you pull goes in your album, which opens with R.', keys: ['E', 'R'], done: did('ripped')},
    {title: 'Sell a single card', text: 'Look at an empty spot on the card table and put up a card you can spare.', why: 'Good singles earn more than sealed packs.', keys: ['LMB'], done: did('shown')},
    {title: 'Close up for the day', text: 'The doors close at 20:00. Use the sign, let the last ones leave, then finish the day.', keys: ['LMB', 'Enter'], done: did('days')},
    {title: 'Let rules set your prices', text: 'On your phone, open Prices, then Rules, and choose a markup for a whole category. It reprices every morning.', keys: ['Tab'], tab: 'prices', done: did('rules')},
    {title: 'Get a licence', text: 'New products need a licence. Your phone sells them under Products, next to the goods. Your level decides which ones are on offer.', keys: ['Tab'], tab: 'licences', done: did('licences')},
    {title: 'Try a practice duel', text: 'Your cards can be played too. Open your album and choose Practice duel. Nothing is at stake.', keys: ['R'], done: () => seen('duel') || state.duel.wins + state.duel.losses > 0},
    {title: 'Set up a Duel Table', text: 'Order one under Furniture, carry the kit in and place it with room for both chairs. Visitors sit down on their own and pay for each match.', why: 'Any piece can be moved later with Q, or boxed up with C.', keys: ['Tab', 'LMB', 'R'], tab: 'furniture', rank: FURN.play_small.level, done: () => state.furniture.some((f) => FURN[f.type].seats.length)},
    {title: 'Hire some help', text: 'Crew can stock shelves, work the counter and clean. See who applied under Hiring on your phone, or on the notice board left of the entrance.', keys: ['Tab'], tab: 'crew', rank: 3, done: did('hired')},
    {title: 'Send a card for grading', text: 'Take a good card to the grading box outside the entrance. The loupe shows wear before you pay.', keys: ['LMB'], tab: 'grading', rank: 4, done: did('graded')},
  ];
  const step = () => STEPS[guide.step];
  const active = () => guide.step >= 0 && !!step() && state.level >= (step().rank || 0);

  const set = (n) => { guide.step = n; };
  function next() {
    set(guide.step + 1);
    env.audio.play('step_done');
    if (guide.step === STEPS.length) env.toast('That is everything. The goals on the notice board take it from here.', 'gold');
    env.redraw();
  }
  return {
    active, next,
    restart() { set(0); from = null; env.toast('The guide is back on'); },
    stop() { set(-1); env.redraw(); },
    running: () => guide.step >= 0 && !!step(),
    update(dt) {
      if ((t += dt) < 0.25) return;
      t = 0;
      if (active() && step().done()) next();
    },
    coach() {
      if (!active()) return null;
      const s = step();
      return h('div.hh-coach', {key: `c${guide.step}`}, h('h3', null, s.title), h('p.sm', null, s.text), s.why && h('p.sm.mut', null, s.why), K(...s.keys),
        h('div.dots', {'aria-hidden': 'true'}, STEPS.map((_, i) => h('i', {class: i < guide.step ? 'on' : ''}))));
    },
    // The same step on the console, where it can also be skipped with a click.
    line(tab) {
      if (!active()) return null;
      const s = step(), here = !s.tab || s.tab === tab || !env.stations.onConsole(s.tab);
      return h('div.coachline', null, ic('flat', 1), h('span.grow', null, h('b', null, `${s.title}. `), s.text),
        !here && btn('Take me there', () => env.ui.openTablet(s.tab), {cls: 'dark small'}), btn('Skip', next, {cls: 'dark small'}));
    },
  };
}
