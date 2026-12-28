// Someone wants to deal. The cards are on the table in the shop; this is only a small note beside the person, worked with
// the wheel and three keys, or with the mouse.
import {h, clamp} from './dom.js';
import {btn, fmt, fmtShort, keycap} from './kit.js';
import {toScreen} from './fit.js';

const MOOD = [[0.75, 'Easy-going'], [0.45, 'Listening'], [0.2, 'Getting restless'], [-1, 'About to leave']];
export function createOffer(env) {
  const {state, sim} = env;
  let id = null, bid = null, reply = null;
  const O = () => sim.runtime.offers[id];
  const value = (refs) => refs.reduce((n, r) => n + env.worth(r), 0);
  // Nobody accepts worse than their own offer, so the price only moves in the direction that helps the shop.
  function room(o) {
    const up = o.kind === 'buy';
    return {can: o.ask > 0, lo: up ? o.ask : Math.max(1, Math.round(o.ask * 0.4)), hi: up ? Math.round(o.ask * 1.6) : o.ask, step: o.ask > 20000 ? 100 : o.ask > 3000 ? 25 : 5};
  }
  function nudge(dir) {
    const o = O(), r = o && room(o);
    if (!r?.can) return;
    bid = clamp((bid ?? o.ask) + dir * r.step, r.lo, r.hi); if (bid === o.ask) bid = null;
    env.audio.play('detent', {v: ((bid ?? o.ask) - r.lo) / Math.max(1, r.hi - r.lo)}); env.redraw();
  }
  function answer(r) {
    const o = O();
    if (!o) return env.shut('offer');
    if (r.accept && o.kind !== 'buy' && o.ask > state.money) return env.run({ok: false, reason: 'You cannot pay that much right now'});
    env.ask(() => sim.respond(id, r), (res) => {
      if (!res.ok) { env.run(res); return; }
      if (res.result === 'countered') { bid = null; reply = `They meet you part of the way: ${fmt(res.ask)}`; env.audio.play('hmm'); env.redraw(); return; }
      env.shut('offer');
      if (res.result === 'accepted') { env.audio.play('deal'); env.toast(res.price && o.kind !== 'trade' ? `Deal at ${fmt(res.price)}` : 'Deal done', 'good'); }
      else env.toast(res.result === 'left' ? 'They have had enough and walked off' : 'Maybe next time', 'info');
    });
  }
  const say = () => { if (bid != null) answer({counter: bid}); };

  function view() {
    const o = O();
    if (!o) return h('section.hh-deal', null, h('b', null, 'The offer is gone'), btn('Close', () => env.shut('offer'), {cls: 'small'}));
    const pay = o.kind === 'buy' ? -o.ask : o.ask, get = value(o.gives) + Math.max(0, -pay), give = value(o.wants) + Math.max(0, pay), gain = get - give, now = bid ?? o.ask, r = room(o);
    const line = (word, refs, cash) => (refs.length || cash) && h('div.line', null, h('small', null, word), h('span.what', null, refs.map((x, i) => h('span.row', {key: `${x.key}:${x.uid ?? i}`}, env.cardPic(x.key, {grade: x.grade, w: 160}), h('span', null, h('b', null, env.info(x.key).name), h('small', null, `${x.grade ? `Grade ${x.grade}` : env.finish(env.info(x.key).finish)}, worth ${fmtShort(env.worth(x))}${word === 'You give' && !x.grade ? `, you own ${state.cards[x.key] || 0}` : ''}`)))), cash > 0 && h('b.big', {key: 'cash'}, fmt(cash))));
    const key = (k, b) => h('span.act', {key: k}, keycap(k), b);
    return h('section.hh-deal', null,
      h('div.row', null, h('b.grow', null, {sell: 'Selling to you', buy: 'Wants to buy from you', trade: 'Wants to trade'}[o.kind] || 'A deal'), h('small', null, MOOD.find((m) => o.mood >= m[0])[1]), h('button.x', {type: 'button', onclick: () => env.shut('offer'), title: 'They wait for a while'}, 'Later', h('span.key', null, 'Esc'))),
      line('You get', o.gives, Math.max(0, -pay)), line('You give', o.wants, Math.max(0, pay)),
      h('span.sm', {class: gain > 0 ? 'good' : gain < 0 ? 'loss' : 'mut'}, gain === 0 ? 'An even swap' : gain > 0 ? `You come out ${fmt(gain)} ahead` : `You give ${fmt(-gain)} more than you get`),
      reply && h('b.sm', {role: 'status', key: reply}, reply),
      h('div.acts', null,
        r.can && h('span.act.bid', {key: 'bid'}, keycap('Wheel'), h('span.step', {role: 'group', 'aria-label': 'Your price'}, h('button', {type: 'button', 'aria-label': 'Lower', 'data-snd': 'none', disabled: now <= r.lo, onclick: () => nudge(-1)}, '-'), h('output', null, fmt(now)), h('button', {type: 'button', 'aria-label': 'Higher', 'data-snd': 'none', disabled: now >= r.hi, onclick: () => nudge(1)}, '+')),
          btn('Say this price', say, {cls: 'small', disabled: bid == null, snd: 'none'})),
        key('E', btn(o.kind === 'trade' ? 'Trade' : `Accept ${fmt(o.ask)}`, () => answer({accept: true}), {cls: 'go small', snd: 'none', disabled: pay > state.money})), key('X', btn('No thanks', () => answer({accept: false}), {cls: 'small', snd: 'none'}))));
  }
  function key(e) {
    const onButton = document.activeElement?.tagName === 'BUTTON' && env.layer.contains(document.activeElement);
    if (e.repeat && !/^Arrow/.test(e.code)) return false;
    if (e.code === 'KeyE') answer({accept: true}); else if (e.code === 'KeyX') answer({accept: false});
    else if (e.code === 'ArrowUp' || e.code === 'ArrowRight') nudge(1); else if (e.code === 'ArrowDown' || e.code === 'ArrowLeft') nudge(-1);
    else if (e.code === 'Enter' && !onButton) say(); else return false;
    return true;
  }
  // The note stands beside the person's shoulder and stays on screen when they turn or walk.
  function place(p) {
    const box = p.wrap.firstElementChild, who = env.customers().find((c) => c.id === id), at = who && toScreen(env.world.camera, who.x, 1.35, who.z), r = box?.getBoundingClientRect();
    if (!r) return;
    const x = clamp(at ? at.x + innerWidth * 0.07 : (innerWidth - r.width) / 2, 12, innerWidth - r.width - 12), y = clamp(at ? at.y - r.height / 2 : innerHeight * 0.52, 12, innerHeight - r.height - 12);
    if (Math.abs(x - p.x) + Math.abs(y - p.y) < 0.5) return;
    p.x = x; p.y = y; box.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
  }
  return {open(who) { id = who; bid = null; reply = null; env.open('offer', {label: 'A deal', near: true, x: -1, y: -1, view, key, place, rate: 2, wheel: (e) => { if (e.deltaY) nudge(e.deltaY < 0 ? 1 : -1); }}); }};
}
