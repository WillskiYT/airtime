// The binder. In number order a spread is one creature family: three rows for its phases, six columns for the finishes.
import {h, clamp, pct, plural} from './dom.js';
import {btn, fmt, fmtShort, ic, search, meter, spark, trend, none, has} from './kit.js';
import {SETS, SET} from '../data/sets.js';
import {PRODUCTS} from '../data/products.js';

const PER = 18, COLS = 6;

const TURN = {ArrowRight: 1, PageDown: 1, KeyD: 1, ArrowLeft: -1, PageUp: -1, KeyA: -1, KeyE: 10, KeyQ: -10};

export function createBinder(env) {
  const {state, sim, cards, actions, settings} = env;
  const sets = SETS.map((s) => s.id);
  let tab = 'dawn', page = 0, q = '', sort = 'number', show = 'all', finish = 'any', element = 'any', at = null, turn = '', mode = 'view', sel = new Map(), job = null, resolve = null;

  const copies = (key) => state.cards[key] || 0;
  const setKeys = Object.fromEntries(sets.map((s) => [s, cards.allKeys(s)]));
  const found = (s) => setKeys[s].reduce((n, k) => n + (state.seen[k] ? 1 : 0), 0);
  const picking = () => mode === 'pick', selecting = () => mode === 'select';

  function entries() {
    let list;
    if (tab === 'slabs') list = state.graded.map((g) => ({id: `g${g.uid}`, key: g.key, grade: g.grade, uid: g.uid, n: 1, seen: true}));
    else list = setKeys[tab].map((key) => ({id: key, key, grade: null, uid: null, n: copies(key), seen: !!state.seen[key] || copies(key) > 0}));
    const want = picking() || selecting() ? 'own' : show, plain = finish === 'any' && element === 'any' && !q && want === 'all';
    if (!plain) list = list.filter((e) => {
      const i = env.info(e.key);
      if (want === 'own' && !e.n || want === 'missing' && e.seen || want === 'spare' && e.n < 2) return false;
      if (job?.allow && !job.allow(e)) return false;
      return (finish === 'any' || i.finish === +finish) && (element === 'any' || i.element === element) && has(`${i.name} ${i.num}`, q);
    });
    if (sort === 'number') return tab === 'slabs' ? list.sort((a, b) => (a.key < b.key ? -1 : 1)) : list;
    const v = new Map(list.map((e) => [e, sort === 'value' ? sim.cardValue(e) : sort === 'copies' ? e.n : sort === 'finish' ? env.info(e.key).finish : sort === 'grade' ? e.grade || 0 : 0]));
    if (sort === 'name') return list.sort((a, b) => env.info(a.key).name.localeCompare(env.info(b.key).name) || (a.key < b.key ? -1 : 1));
    return list.sort((a, b) => (b.n > 0) - (a.n > 0) || v.get(b) - v.get(a));
  }
  const pages = (n) => Math.max(1, Math.ceil(n / PER));
  function flip(d, list = entries()) {
    const n = clamp(page + d, 0, pages(list.length) - 1);
    if (n === page) return;
    page = n; turn = d > 0 ? 'next' : 'prev';
    env.audio.play('page', {dir: d});
    env.redraw();
    const el = env.layer.querySelector('.leaves');
    if (el) { el.classList.remove('next', 'prev'); void el.offsetWidth; el.classList.add(turn); }
  }
  const reset = () => { page = 0; env.redraw(); };
  const ref = (e) => ({key: e.key, grade: e.grade, uid: e.uid});
  const entry = () => at && (tab === 'slabs' ? state.graded.map((g) => ({id: `g${g.uid}`, key: g.key, grade: g.grade, uid: g.uid, n: 1, seen: true})).find((e) => e.id === at) : sets.includes(tab) && {id: at, key: at, grade: null, uid: null, n: copies(at), seen: !!state.seen[at] || copies(at) > 0}) || null;

  function press(e, ev) {
    at = e.id;
    if (picking() && ev?.detail === 2 && e.n) return choose(e);
    if (selecting() && e.n && !e.grade) {
      const have = sel.get(e.key) || 0, total = [...sel.values()].reduce((a, b) => a + b, 0), max = job?.max ?? 600;
      const free = env.spare(e.key), next = ev?.shiftKey ? free : have >= free ? 0 : have + 1;
      if (!free) env.toast('That one is in your duel deck', 'warn');
      if (next - have + total > max) env.toast(`${plural(max, 'card')} at most`, 'warn'); else if (next) sel.set(e.key, next); else sel.delete(e.key);
    }
    env.audio.play('card');
    env.redraw();
  }
  function choose(e) { const r = resolve; resolve = null; env.shut('binder'); r?.(ref(e)); }
  function confirm() {
    const keys = [...sel].flatMap(([k, n]) => Array(n).fill(k)), r = resolve;
    resolve = null; env.shut('binder'); r?.(keys);
  }

  function pocket(e) {
    if (!e) return h('span', {key: 'x'});
    const i = env.info(e.key), n = sel.get(e.key) || 0, label = `${i.name}, ${env.finish(i.finish)}${e.grade ? `, grade ${e.grade}` : ''}, ${e.n ? plural(e.n, 'copy', 'copies') : 'not owned'}`;
    return h('button.pocket', {key: e.id, type: 'button', class: `${n ? 'sel' : ''} ${at === e.id ? 'at' : ''}`, 'aria-label': label, 'aria-pressed': selecting() ? String(n > 0) : null, 'data-snd': 'none', onclick: (ev) => press(e, ev), title: label},
      e.seen ? env.cardPic(e.key, {grade: e.grade, w: 220, cls: e.n ? '' : 'gone'}) : h('span.miss', null, i.num),
      h('small', null, e.seen ? (settings.colorSafe || tab === 'slabs' ? `${i.name}, ${e.grade ? `grade ${e.grade}` : env.finish(i.finish)}` : i.name) : env.finish(i.finish)),
      e.n > 1 && h('span.cnt', null, n ? `${n} of ${e.n}` : `x${e.n}`), n > 0 && h('span.tick', null, ic('check', 0.95)));
  }
  function spread(list) {
    const from = page * PER, side = (s) => h('div.leaf', {style: {'--cols': COLS / 2}}, [...Array(PER)].map((_, i) => i).filter((i) => (i % COLS < COLS / 2) === (s === 0)).map((i) => { const e = list[from + i]; return e ? pocket(e) : h('span', {key: `e${i}`}); }));
    return h('div.leaves', null, side(0), side(1));
  }
  // The detail card leans with the pointer.
  const tilt = (el, first) => {
    if (!first) return;
    el.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5; el.firstElementChild.style.transform = `rotateY(${x * 26}deg) rotateX(${-y * 26}deg)`; });
    el.addEventListener('pointerleave', () => { el.firstElementChild.style.transform = ''; });
  };
  function detail() {
    const e = entry();
    if (!e) return h('div.detail', null, none('card', 'Pick a card', picking() ? 'Click a card, then choose it.' : 'Click any pocket to see the card, its price and its numbers.'));
    const i = env.info(e.key);
    if (!e.seen) return h('div.detail', null, h('h3', null, `Number ${i.num}`), h('p.sm.mut', null, `${env.finish(i.finish)} finish, ${SET[i.set].name}. You have not found this one yet.`), h('p.sm', null, 'It can turn up in any booster from this set.'));
    const d = cards.duelStats(e.key), value = sim.cardValue(ref(e)), hist = sim.cardHistory(ref(e)), rarity = cards.RARITIES.find((r) => r.id === i.rarity)?.name;
    return h('div.detail', null,
      h('div.tiltbox', {use: tilt}, env.cardPic(e.key, {grade: e.grade, w: 420})),
      picking() && e.n > 0 && btn('Choose this card', () => choose(e), {cls: 'go', focus: true}),
      h('div', null, h('h3', null, i.name), h('span.sm.mut', null, `${rarity}, ${env.finish(i.finish)}, number ${i.num}`)),
      h('div.row', {style: {'justify-content': 'space-between'}}, h('b.big', null, fmt(value)), h('span', {style: {width: '4.5rem'}}, spark(hist.slice(-14))), trend(value, hist[Math.max(0, hist.length - 8)])),
      h('span.sm', null, e.grade ? `Slab, grade ${e.grade}` : e.n ? `You own ${plural(e.n, 'copy', 'copies')}` : 'You owned this once'),
      h('div.box.sm.stack.tight', null, h('div.row', {style: {gap: '.45rem', 'white-space': 'nowrap'}}, env.element(d.element), h('span.grow', null, `Phase ${d.phase}`), h('span', null, h('b', null, d.power), ' power'), h('span', null, h('b', null, d.guard), ' guard')), h('span', null, h('b', null, `${d.ability.name}. `), d.ability.text)),
      !picking() && !selecting() && e.n > 0 && env.friends.others().length > 0 && h('div.stack.tight', {key: 'give'}, h('b.sm', null, 'Give it away'), h('div.row.wrap', null, env.friends.others().map((o) => btn(o.name, () => env.run(sim.give(ref(e), o.id), {sound: 'card', text: `${i.name} is ${o.name}'s now`}), {key: String(o.id), cls: 'small', ic: 'hand', aria: `Give ${i.name} to ${o.name}`})))),
      h('p.sm.mut', null, i.species.text));
  }
  // Every number here comes from the same table the packs are rolled from.
  function odds() {
    const boosters = PRODUCTS.filter((p) => p.cat === 'pack'), rows = cards.packOdds(boosters[0].id), std = boosters.find((p) => p.tier === 'std'), prism = boosters.find((p) => p.tier === 'prism');
    const a = cards.packOdds(std.id), b = cards.packOdds(prism.id), say = (c) => (c >= 0.995 ? 'Always' : c >= 0.2 ? pct(c) : `1 in ${Math.round(1 / c).toLocaleString('en-US')}`);
    return h('div.pad.stack', {style: {background: 'var(--panel)', border: '1px solid var(--line)', 'grid-column': '2 / -1'}},
      h('h2', null, 'What is in a pack'), h('p', null, `Seven cards. The last one is always rare or better. Every ${cards.PITY} packs without a Solar finish or better, the next one is guaranteed to hold one.`),
      h('div.cols', null,
        h('div.box', null, h('div.kv', {style: {'grid-template-columns': 'minmax(0,1fr) auto auto'}}, h('b', {key: 'h'}, 'At least one'), h('b', {key: 'h1'}, 'Booster'), h('b.num', {key: 'h2'}, 'Prism'), rows.flatMap((r, i) => [h('span', {key: `${r.id}l`, style: {'text-align': 'left', 'font-weight': 400}}, r.label), h('span.num', {key: `${r.id}a`, style: {'font-weight': 400}}, say(a[i].chance)), h('span.num', {key: `${r.id}b`, style: {'font-weight': 400}}, say(b[i].chance))]))),
        h('div.box.stack.tight', null, h('b', null, 'Grades'), h('p.sm', null, 'A copy has its grade before you send it. The lab only reveals it, and no service changes it.'),
          h('div.chart', {style: {height: '6.5rem'}}, cards.GRADE_ODDS.slice(1).map((c, i) => h('div', {key: String(i)}, h('span', null, pct(c)), h('i', {style: {'--v': pct(c / 0.24)}}))),), h('div.row', {style: {gap: '.35rem'}}, cards.GRADE_ODDS.slice(1).map((_, i) => h('b.sm', {key: String(i), style: {flex: 1, 'text-align': 'center'}}, i + 1))))),
      h('p.sm.mut', null, 'All odds are per pack and the same for every set. Your level, your money and the time of day never change them.'));
  }
  function spareUp() {
    const cap = job?.max ?? 600;
    let room = cap - [...sel.values()].reduce((a, b) => a + b, 0);
    const spare = Object.keys(state.cards).filter((k) => copies(k) > 1 && (!job?.allow || job.allow({key: k}))).sort((a, b) => env.worth(a) - env.worth(b));
    for (const k of spare) { if (room <= 0) break; const add = Math.min(room, Math.min(copies(k) - 1, env.spare(k)) - (sel.get(k) || 0)); if (add > 0) { sel.set(k, (sel.get(k) || 0) + add); room -= add; } }
    env.redraw();
  }

  function view() {
    const isOdds = tab === 'odds', list = isOdds ? [] : entries(), n = pages(list.length);
    page = clamp(page, 0, n - 1);
    const total = [...sel.values()].reduce((a, b) => a + b, 0), value = [...sel].reduce((v, [k, c]) => v + env.worth(k) * c, 0);
    const spines = [...SETS.map((s) => [s.id, s.name, s.colors[0]]), ...(!selecting() ? [['slabs', 'Slabs', '#c9cccd']] : []), ...(mode === 'view' ? [['odds', 'Pack odds', '#5a5f62']] : [])];
    const all = sets.reduce((s, x) => s + found(x), 0);
    const pick = (label, value2, set, opts) => h('select', {'aria-label': label, onchange: (e) => { set(e.target.value); reset(); }}, opts.map(([v, t]) => h('option', {key: v, value: v, selected: v === value2}, t)));
    return h('section.hh-binder', null,
      h('div.btop', null, h('h2.grow', null, picking() ? job?.title || 'Choose a card' : selecting() && job ? job.title : 'Card album'),
        !isOdds && search(q, (v) => { q = v; reset(); }, 'Name or number'),
        !isOdds && pick('Sort', sort, (v) => { sort = v; }, [['number', 'By number'], ['value', 'By value'], ['copies', 'By copies'], ['finish', 'By finish'], ['name', 'By name'], ...(tab === 'slabs' ? [['grade', 'By grade']] : [])]),
        !isOdds && mode === 'view' && tab !== 'slabs' && pick('Show', show, (v) => { show = v; }, [['all', 'Every card'], ['own', 'Owned'], ['missing', 'Missing'], ['spare', 'Duplicates']]),
        !isOdds && pick('Finish', finish, (v) => { finish = v; }, [['any', 'Any finish'], ...cards.FINISHES.map((f) => [String(f.id), f.name])]),
        !isOdds && pick('Element', element, (v) => { element = v; }, [['any', 'Any element'], ...cards.ELEMENTS.map((e) => [e.id, e.name])]),
        h('button.x', {type: 'button', 'aria-label': 'Close the album', onclick: () => env.shut('binder')}, ic('cross', 0.95), 'Esc')),
      h('div.bmid', null,
        h('div.spines', {role: 'tablist', 'aria-label': 'Sections'}, spines.map(([id, name, c]) => h('button', {key: id, type: 'button', role: 'tab', 'aria-selected': String(tab === id), style: {'--c': c}, 'data-snd': 'none', onclick: () => { if (tab === id) return; tab = id; page = 0; at = null; if (sort === 'grade' && id !== 'slabs') sort = 'number'; env.audio.play('page', {dir: 1}); env.redraw(); }}, name))),
        isOdds ? odds() : [list.length ? spread(list) : h('div.leaves', {key: 'none', style: {'grid-template-columns': '1fr'}}, h('div', {style: {display: 'grid', 'place-items': 'center'}}, tab === 'slabs' ? none('grading', 'No slabs yet', 'Send a card off at the grading box outside.') : none('card', 'Nothing here', 'No card fits these filters.'))), detail()]),
      h('div.bbot', null,
        !isOdds && h('span.row', null, btn('', () => flip(-1, list), {ic: 'left', cls: 'sq small', disabled: !page, aria: 'Previous page', snd: 'none'}), h('span.sm', {style: {'min-width': '5.6rem', 'text-align': 'center'}}, `Page ${page + 1} of ${n}`), btn('', () => flip(1, list), {ic: 'right', cls: 'sq small', disabled: page >= n - 1, aria: 'Next page', snd: 'none'})),
        selecting() ? [h('b', {key: 'n'}, `${plural(total, 'card')} picked, worth ${fmtShort(value)}`), btn('Add spares', spareUp, {key: 'sp', cls: 'small', title: 'Adds duplicates, cheapest first, and always keeps one of each'}), total > 0 && btn('Clear', () => { sel.clear(); env.redraw(); }, {key: 'cl', cls: 'small'}), h('span.grow', {key: 'g'}),
          job ? btn(job.label || 'Done', confirm, {key: 'ok', cls: 'go small', disabled: total < (job.min || 1)})
            : [btn('Grade these', () => toGrading(), {key: 'gr', cls: 'small', disabled: !total}), btn('Take to the bench', () => toBench(), {key: 'bk', cls: 'small', disabled: !total}), btn('Stop picking', () => { mode = 'view'; sel.clear(); env.redraw(); }, {key: 'st', cls: 'dark small'})]]
          : mode === 'view' && !isOdds && [
            h('span.row.grow', {key: 'c', style: {'min-width': '11rem'}}, h('span.sm', null, sets.includes(tab) ? `${found(tab)} of ${setKeys[tab].length} found` : `${state.graded.length} slabs`), sets.includes(tab) && h('span', {style: {width: '7rem'}}, meter(found(tab) / setKeys[tab].length, 'var(--amber)')), h('span.sm.mut', null, `${all} of 864 in all`)),
            btn('Pick several', () => { mode = 'select'; job = null; if (tab === 'slabs') tab = 'dawn'; env.redraw(); }, {key: 'p', cls: 'small', ic: 'check'}),
            btn('Practice duel', () => away(actions.practiceDuel), {key: 'pd', cls: 'small', ic: 'duel'}), btn('Edit deck', () => away(actions.editDeck), {key: 'ed', cls: 'small', ic: 'card'})]));
  }
  const away = (fn) => { env.ui.close(); fn?.(); };
  const picked = () => [...sel].flatMap(([k, n]) => Array(n).fill(k));
  function toGrading() { const k = picked(); env.shut('binder'); env.gradeDraft = k; env.toast(`${plural(k.length, 'card')} set aside. Take them to the grading box outside the entrance`, 'good', 'grading'); }
  function toBench() {
    const b = state.furniture.find((f) => f.type === 'bench');
    if (!b) return env.toast('You need a Sorting Bench for that', 'warn');
    const k = picked(); env.shut('binder'); env.benchDraft = k; env.ui.openBench(b.uid);
  }
  function key(e) {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return false;
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    const by = TURN[e.code];
    if (by) { flip(by); return true; }
    if ((e.code === 'KeyR' || e.code === 'KeyC') && !e.repeat) { env.shut('binder'); return true; }
    return false;
  }
  // o: {pick, filter: 'graded' | null} -> one card      {select: {title, label, min, max, allow, keys}} -> a list of keys
  function open(o = {}) {
    env.shut('binder');
    mode = o.pick ? 'pick' : o.select ? 'select' : 'view';
    job = o.select || (o.pick ? {title: o.title || (o.filter === 'graded' ? 'Choose a slab' : 'Choose a card to put up'), allow: o.filter === 'graded' ? (e) => !!e.grade : null} : null);
    sel = new Map(); page = 0; at = null; q = '';
    for (const k of o.select?.keys || []) sel.set(k, (sel.get(k) || 0) + 1);
    if (o.filter === 'graded') tab = 'slabs'; else if (mode !== 'view' && !sets.includes(tab)) tab = 'dawn';
    if (o.pick && sort === 'number') sort = 'value';
    if (mode === 'view' && !Object.keys(state.cards).length && !sets.includes(tab)) tab = 'dawn';
    return new Promise((done) => {
      resolve = o.pick || o.select ? done : null;
      if (!resolve) done(null);
      env.open('binder', {label: 'Card album', on: 'binder', prop: true, min: [62, 36], view, key, sound: 'binder', close: () => { const r = resolve; resolve = null; r?.(o.select ? [] : null); }});
    });
  }
  return {open};
}
