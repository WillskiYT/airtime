// Sorting bench (bundle spare cards, or fuse five into a better one) and the pack machine.
import {h, plural} from './dom.js';
import {btn, fmt, fmtShort, ic, seg, stepper, meter, none, toggle, range} from './kit.js';
import {SETS, SET} from '../data/sets.js';
import {PRODUCT} from '../data/products.js';
import {FURN} from '../data/furniture.js';

const SMALL = 'bulk_s', LARGE = 'bulk_l';
export function createBench(env) {
  const {state, sim, cards} = env;
  let view = 'bulk', keep = 1, limit = 100, picked = null, set = 'dawn', finish = 0, five = [], made = null, onlyDupes = true;

  // Bundling -------------------------------------------------------------------------------------------------------
  function auto() {
    const out = [];
    for (const k of Object.keys(state.cards)) {
      const n = Math.min(env.spare(k), state.cards[k] - keep);
      if (n > 0 && env.worth(k) <= limit) for (let i = 0; i < n; i++) out.push(k);
    }
    return out.sort((a, b) => env.worth(a) - env.worth(b));
  }
  function split(n) { const l = Math.floor(n / PRODUCT[LARGE].needs), s = Math.floor((n - l * PRODUCT[LARGE].needs) / PRODUCT[SMALL].needs); return {l, s, used: l * PRODUCT[LARGE].needs + s * PRODUCT[SMALL].needs}; }
  async function choose() {
    const from = picked || auto();
    const keys = await env.ui.openBinder({select: {title: 'Cards for the bench', label: 'Use these', keys: from, max: 600}});
    if (keys.length) picked = keys;
    env.redraw();
  }
  function bulk() {
    const keys = picked || auto(), use = split(keys.length), used = keys.slice(0, use.used), raw = used.reduce((n, k) => n + env.worth(k), 0);
    const worth = use.l * sim.marketPrice(LARGE) + use.s * sim.marketPrice(SMALL), missing = PRODUCT[SMALL].needs - keys.length, counts = new Map();
    for (const k of keys) counts.set(k, (counts.get(k) || 0) + 1);
    const show = [...counts].slice(0, 48);
    return h('div.stack', {key: 'bulk'},
      h('p', null, `Tins take ${PRODUCT[SMALL].needs} cards and crates take ${PRODUCT[LARGE].needs}. Both go on a shelf like any other product.`),
      picked ? h('div.row.wrap', null, h('b.grow', null, 'Using the cards you picked'), btn('Back to automatic', () => { picked = null; env.redraw(); }, {cls: 'small'})) : h('div.cols', null,
        h('div.box.stack.tight', null, h('div.row', null, h('b.grow', null, 'Leave out cards worth over'), h('b', null, fmt(limit))), range(limit, (v) => { limit = v; env.redraw(); }, {min: 10, max: 500, step: 5, label: 'Highest card value to bundle', text: fmt(limit)})),
        h('div.box.row', null, h('span.grow', null, h('b', null, 'Always keep'), h('small', null, 'Copies of each card')), stepper(keep, (v) => { keep = v; env.redraw(); }, {min: 0, max: 9, label: 'Copies to keep', input: false}))),
      h('div.stats', null, h('div.stat', null, h('small', null, 'Cards ready'), h('b', null, String(keys.length))), h('div.stat', null, h('small', null, 'Makes'), h('b', null, use.used ? [use.l && plural(use.l, 'crate'), use.s && plural(use.s, 'tin')].filter(Boolean).join(', ') : 'Nothing yet')),
        h('div.stat', null, h('small', null, 'Sells for about'), h('b', null, fmtShort(worth))), h('div.stat', null, h('small', null, 'Value as singles'), h('b', null, fmtShort(raw)))),
      show.length ? h('div.minis', {style: {'max-height': '11rem', overflow: 'auto'}}, show.map(([k, n]) => h('div.mini', {key: k, title: env.info(k).name}, env.cardPic(k, {w: 120}), `x${n}`)))
        : none('card', 'No spare cards fit', 'Raise the value limit, keep fewer copies, or rip some more packs.'),
      counts.size > 48 && h('p.sm.mut', null, `and ${plural(counts.size - 48, 'more card')}`),
      h('div.hh-foot.pin', null, btn(use.used ? `Bundle ${use.used} cards` : `${Math.max(0, missing)} more needed`, () => {
        if (env.run(sim.sellBulk(used), {sound: 'bundle', text: `${[use.l && plural(use.l, 'crate'), use.s && plural(use.s, 'tin')].filter(Boolean).join(' and ')} ready by the bench`})) { picked = null; env.redraw(); }
      }, {cls: 'go', disabled: !use.used, snd: 'none'}), btn('Choose cards myself', choose)));
  }

  // Fusing ---------------------------------------------------------------------------------------------------------
  const extra = (k) => Math.min(env.spare(k), onlyDupes ? state.cards[k] - 1 : env.spare(k));
  const pool = (s = set, f = finish) => cards.allKeys(s).filter((k) => env.info(k).finish === f && extra(k) > 0).sort((a, b) => extra(b) - extra(a) || env.worth(a) - env.worth(b));
  const amount = (s, f) => pool(s, f).reduce((n, k) => n + extra(k), 0);
  const used = (k) => five.filter((x) => x === k).length;
  function add(k) { if (five.length < 5 && used(k) < extra(k)) { made = null; five.push(k); env.audio.play('card'); env.redraw(); } }
  function fill() {
    made = null;
    const list = pool().sort((a, b) => env.worth(a) - env.worth(b));
    // Spread over different cards first, so no single one is drained.
    for (let round = 0; five.length < 5 && round < 5; round++) for (const k of list) if (five.length < 5 && used(k) <= round && used(k) < extra(k)) five.push(k);
    if (five.length < 5) env.toast('Not enough spare cards of this finish', 'warn'); else env.audio.play('page', {dir: 1});
    env.redraw();
  }
  function fuse() {
    env.ask(() => sim.fuse([...five]), (r) => {
      if (!env.run(r)) return;
      env.audio.play('fuse', {excitement: cards.excitement(r.key)});
      made = {key: r.key, isNew: r.isNew, id: (made?.id || 0) + 1}; five = [];
      env.redraw();
    });
  }
  function fusing() {
    const list = pool(), next = cards.FINISHES[finish + 1];
    return h('div.stack', {key: 'fuse'},
      h('p', null, `Five ${env.finish(finish)} cards from one set become one random ${next.name} card from the same set.`),
      h('div.row.wrap', null, seg(SETS.map((s) => [s.id, s.name]), set, (v) => { set = v; five = []; made = null; env.redraw(); }, 'Set'),
        h('select', {'aria-label': 'Finish to fuse', onchange: (e) => { finish = +e.target.value; five = []; made = null; env.redraw(); }}, cards.FINISHES.slice(0, 5).map((f) => h('option', {key: String(f.id), value: String(f.id), selected: f.id === finish}, `${f.name} (${amount(set, f.id)} spare)`)))),
      h('div.fusebar', null, [0, 1, 2, 3, 4].map((i) => h('button.slot', {key: `s${i}`, type: 'button', class: five[i] ? 'full' : '', disabled: !five[i], 'aria-label': five[i] ? `Take ${env.info(five[i]).name} out` : 'Empty spot', onclick: () => { five.splice(i, 1); env.redraw(); }}, five[i] ? env.cardPic(five[i], {w: 160}) : i + 1)),
        ic('right', 1.6), made ? h('div.slot.full', {key: `m${made.id}`, class: 'made'}, env.cardPic(made.key, {w: 260})) : h('div.slot.out', {key: 'out'}, h('span', null, ic('fuse', 1.6)), next.name)),
      made && h('p.box.row', {role: 'status', key: `t${made.id}`}, h('b', null, env.info(made.key).name), h('span.grow', null, `${env.finish(env.info(made.key).finish)}, worth ${fmt(env.worth(made.key))}`), made.isNew && h('span.pill.sun', null, 'New')),
      h('div.row.wrap', null, btn('Fuse', fuse, {cls: 'go', ic: 'fuse', disabled: five.length < 5, snd: 'none'}), btn(five.length ? 'Fill the rest' : 'Fill with spares', fill, {disabled: five.length > 4, snd: 'none'}), h('span.grow'),
        h('div', {style: {width: '14rem'}}, toggle('Keep one of each', onlyDupes, (v) => { onlyDupes = v; five = []; env.redraw(); }))),
      list.length ? h('div.minis', null, list.slice(0, 60).map((k) => h('button.mini', {key: k, type: 'button', class: used(k) >= extra(k) ? 'out' : '', disabled: used(k) >= extra(k) || five.length > 4, onclick: () => add(k), 'data-snd': 'none', title: env.info(k).name, 'aria-label': `Add ${env.info(k).name}`}, env.cardPic(k, {w: 120}), `${extra(k) - used(k)} spare`)))
        : none('card', `No spare ${env.finish(finish)} cards in ${SET[set].name}`, onlyDupes ? 'Turn off "Keep one of each" to use single copies too.' : 'Cards in your duel deck are left out.'));
  }
  return {
    open() {
      picked = env.benchDraft || null; env.benchDraft = null; if (picked) view = 'bulk';
      five = []; made = null;
      env.open('bench', {label: 'Sorting bench', view: () => env.panel('50rem', env.head('Sorting bench', 'bench', 'bin', seg([['bulk', 'Bundle'], ['fuse', 'Fuse']], view, (v) => { view = v; env.redraw(); }, 'Mode')), view === 'bulk' ? bulk() : fusing())});
    },
  };
}

export function createBot(env) {
  const {state, sim} = env;
  let uid = null, got = null;
  function view() {
    const f = state.furniture.find((x) => x.uid === uid), t = FURN.packbot;
    if (!f) return env.panel('30rem', env.head('Pack machine', 'bot', 'bot'), none('bot', 'The machine is gone'));
    const {queue, out, t: run} = f.extra, load = queue.reduce((n, q) => n + q.qty, 0), secs = Math.max(0, load * t.secondsPerPack - run);
    const boxes = state.cartons.filter((c) => c.kind === 'stock' && c.qty > 0 && !c.by && c.where !== 'rack' && PRODUCT[c.product]?.cat === 'pack');
    const byKind = [...new Set(boxes.map((c) => c.product))].map((p) => ({p, list: boxes.filter((c) => c.product === p)}));
    return env.panel('46rem', env.head(t.name, 'bot', 'bot'), h('div.stack', null,
      h('div.box.stack.tight', null, h('div.row', null, h('b.grow', null, load ? `Ripping ${PRODUCT[queue[0].product].name}` : 'Hopper is empty'), h('span', null, `${load} of ${t.hopper} packs`)), meter(load / t.hopper, 'var(--amber)'),
        load > 0 && meter(run / t.secondsPerPack, 'var(--amber)'), h('span.sm.mut', null, load ? `Done in about ${secs > 90 ? `${Math.ceil(secs / 60)} min` : `${Math.ceil(secs)} s`} while the shop runs` : 'It opens packs while you do something else. Your odds stay the same.')),
      h('div.stack.tight', null, h('h3', null, 'Load packs'), byKind.length ? byKind.map(({p, list}) => h('div.row', {key: p}, env.porthole(p), h('span.grow', null, h('b', null, PRODUCT[p].name), h('small', null, `${list.reduce((n, c) => n + c.qty, 0)} packs in ${plural(list.length, 'carton')}`)),
        btn('Load', () => { let r = null, n = 0; for (const c of list) { const x = sim.loadBot(uid, c.uid); if (!x.ok) { r ||= x; break; } n += x.loaded; r = x; } env.run(n ? {ok: true} : r, {sound: 'load', text: `${plural(n, 'pack')} loaded`}); }, {cls: 'small', disabled: load >= t.hopper, snd: 'none'})))
        : h('p.sm.mut', null, 'Bring a carton of boosters inside, off the rack, and it shows up here.')),
      h('div.row', null, h('h3.grow', null, out.length ? `${plural(out.length, 'card')} waiting` : got ? 'Last batch' : 'No cards waiting'), btn('Collect cards', () => env.ask(() => sim.collectBot(uid), (r) => { if (env.run(r, {sound: 'collect'})) { got = r.keys.map((k, i) => ({k, v: r.values?.[i] ?? env.worth(k), fresh: r.isNew?.[i]})).sort((a, b) => b.v - a.v); env.redraw(); } }), {cls: 'go', disabled: !out.length, snd: 'none'})),
      got && h('div.stack.tight', null, h('span.sm.mut', null, `${plural(got.length, 'card')} worth ${fmt(got.reduce((n, g) => n + g.v, 0))}, ${got.filter((g) => g.fresh).length} new`),
        h('div.minis', null, got.slice(0, 84).map((g, i) => h('div.mini', {key: `${g.k}:${i}`, class: g.fresh ? 'new' : ''}, env.cardPic(g.k, {w: 120}), fmtShort(g.v)))))));
  }
  return {open(id) { uid = id; got = null; env.open('bot', {label: 'Pack machine', view, rate: 2}); }};
}
