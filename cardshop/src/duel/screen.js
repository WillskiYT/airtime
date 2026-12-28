// The duel table, the lobby before it, and the deck editor. Rules live in rules.js; this only shows them.
import * as R from './rules.js';
import {pool, problem, readyDeck, sameCreature, COPIES} from './deck.js';
import css from './style.css';

const el = (tag, cls = '', text = '') => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
const btn = (label, cls, run) => { const b = el('button', cls, label); b.type = 'button'; b.onclick = run; return b; };

export function createDuelScreen({root, cards, audio, bus, settings, rng}) {
  const stats = cards.duelStats, info = cards.cardInfo;
  const loaners = cards.allKeys('dawn').filter((k) => k.endsWith('-0'));
  const colour = Object.fromEntries(cards.ELEMENTS.map((e) => [e.id, e.color]));
  const elementName = Object.fromEntries(cards.ELEMENTS.map((e) => [e.id, e.name]));
  let host = null, keys = null;
  if (!document.getElementById('duel-css')) { const s = el('style'); s.id = 'duel-css'; s.textContent = css; document.head.append(s); }

  const wait = (ms) => new Promise((r) => setTimeout(r, settings.fastRip ? ms * 0.45 : ms));
  function face(key, w = 220) {
    const src = cards.drawCard(key, {w}), c = el('canvas');
    c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0);
    return c;
  }
  function describe(key) {
    const s = stats(key), a = R.ABILITIES[s.ability.id] ? s.ability.id : 'none';
    return `${info(key).name}: ${elementName[s.element]}, costs ${s.phase} fuel, ${s.power} power, ${s.guard} guard.${a === 'none' ? '' : ` ${R.ABILITIES[a](s.phase)}`}`;
  }
  const onKey = (e) => { if (host && keys) { if (keys(e) !== false) e.stopPropagation(); } };
  function mount() { host = el('div', 'duel'); host.setAttribute('role', 'dialog'); host.setAttribute('aria-label', 'Card duel'); root.append(host); window.addEventListener('keydown', onKey, true); }
  function unmount() { host?.remove(); host = null; keys = null; window.removeEventListener('keydown', onKey, true); }
  const show = (node) => { host.replaceChildren(node); };

  function ringDiagram() {
    const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '-50 0 330 210'); s.setAttribute('class', 'ring'); s.setAttribute('role', 'img');
    s.setAttribute('aria-label', `Each element beats the next: ${R.RING.map((e) => elementName[e]).join(', ')}, and round again`);
    const add = (t, at, text) => { const n = document.createElementNS(NS, t); for (const k in at) n.setAttribute(k, at[k]); if (text) n.textContent = text; s.append(n); return n; };
    const at = (i, r) => { const a = i * Math.PI / 3 - Math.PI / 2; return [115 + Math.cos(a) * r, 102 + Math.sin(a) * r]; };
    for (let i = 0; i < 6; i++) {
      const [x1, y1] = at(i + 0.28, 70), [x2, y2] = at(i + 0.72, 70), a = Math.atan2(y2 - y1, x2 - x1);
      add('path', {d: `M${x1} ${y1}L${x2} ${y2}M${x2 - 8 * Math.cos(a - 0.6)} ${y2 - 8 * Math.sin(a - 0.6)}L${x2} ${y2}L${x2 - 8 * Math.cos(a + 0.6)} ${y2 - 8 * Math.sin(a + 0.6)}`, stroke: '#f6efe2', 'stroke-width': 2.5, fill: 'none', 'stroke-linecap': 'round'});
    }
    R.RING.forEach((id, i) => { const [x, y] = at(i, 72); add('circle', {cx: x, cy: y, r: 14, fill: colour[id]}); const side = Math.round(Math.cos(i * Math.PI / 3 - Math.PI / 2) * 2); add('text', {x: x + side * 20, y: side ? y + 5 : i ? y + 30 : y - 20, style: `text-anchor:${side > 0 ? 'start' : side < 0 ? 'end' : 'middle'}`}, elementName[id]); });
    return s;
  }

  // Lobby ------------------------------------------------------------------------------------------
  function lobby({state, sim, opponent, practice}) {
    return new Promise((done) => {
      const page = el('div', 'lobby'), draw = () => {
        const mine = readyDeck(state, stats, loaners), row = el('div', 'deckrow');
        for (const k of mine.deck) { const c = face(k, 160); c.title = describe(k); row.append(c); }
        const list = el('ol');
        for (const t of ['Put creatures into three orbits. Each costs its phase in fuel, and you get one more fuel every round.', 'Both sides reveal together, then creatures hit whatever is across from them.', 'An empty orbit lets the hit through to your hull. Lose all 20 hull and you lose.', `Elements beat the next one round the ring for ${R.EDGE} extra damage.`]) list.append(el('li', '', t));
        const rules = el('div', 'rules'); rules.append(list, ringDiagram());
        const bar = el('div', 'bar');
        const go = btn(practice ? 'Start practice' : 'Start duel', 'go', () => done(mine.deck));
        bar.append(go);
        if (sim) bar.append(btn('Edit deck', '', async () => { await editor({state, sim}); show(page); draw(); }));
        bar.append(btn('Not now', '', () => done(null)));
        page.replaceChildren(el('h2', '', practice ? 'Practice duel' : `Duel with ${opponent.name}`),
          el('div', 'muted', mine.loaned ? `Your deck, with ${mine.loaned} loan cards from the house until your binder fills up` : 'Your deck'), row, rules, bar);
        go.focus();
      };
      keys = (e) => { if (e.code === 'Escape') { e.preventDefault(); done(null); } };
      show(page); draw();
    });
  }

  // Table ------------------------------------------------------------------------------------------
  async function table({deck, opponent, practice}) {
    const duel = R.createDuel({decks: [deck, opponent.deck], rng, stats});
    const page = el('div', 'table'), top = el('div', 'side'), mid = el('div', 'orbits'), foot = el('div', 'foot'), you = el('div', 'side'), hand = el('div', 'hand'), tip = el('div', 'tip');
    let plays = [], sel = null, busy = false, finish, quitting = false;
    const ended = new Promise((r) => { finish = r; });
    const bar = (name, who) => {
      const h = el('div', 'hull'), fill = el('i'), n = el('span'), label = el('b', '', name);
      h.append(fill, n);
      return {nodes: [label, h], set(v) { const s = Math.max(0, v); fill.style.transform = `scaleX(${s / R.HULL})`; n.textContent = `Hull ${s}`; h.classList.toggle('low', s <= 6); }, h, who};
    };
    const foe = bar(opponent.name, 1), me = bar('You', 0), fuel = el('div', 'fuel'), fuelText = el('span', 'muted'), roundText = el('span', 'muted'), foeHand = el('span', 'muted');
    const go = btn('Lock in', 'go', commit);
    top.append(...foe.nodes, foeHand, el('span', 'grow'), roundText, btn('Leave', '', () => { if (!busy) { quitting = true; finish(-2); } }));
    you.append(...me.nodes, fuel, fuelText, el('span', 'grow'), go);
    foot.append(you, hand, tip); page.append(top, mid, foot);

    const spots = [0, 1, 2].map((o) => {
      const wrap = el('div', 'orbit'), a = btn('', 'spot', () => {}), b = btn('', 'spot mine', () => choose(o));
      a.tabIndex = -1; wrap.append(a, b); mid.append(wrap);
      return {wrap, 1: a, 0: b};
    });
    function fill(node, u, label) {
      node.replaceChildren(); node.className = node.className.replace(/ ?(empty|gone|lunge-\w+|shake)/g, '');
      if (!u) { node.classList.add('empty'); node.setAttribute('aria-label', `${label}, empty`); return; }
      node.append(face(u.key), el('span', 'stat pow', String(u.power)), el('span', `stat grd${u.guard < u.max ? ' hurt' : ''}`, String(Math.max(0, u.guard))));
      node.title = describe(u.key); node.setAttribute('aria-label', `${label}: ${describe(u.key)}`);
    }
    const planned = (o) => plays.find((p) => p.orbit === o), left = () => duel.fuel - plays.reduce((n, p) => n + duel.sides[0].hand[p.hand].phase, 0);
    function draw() {
      const [a, b] = duel.sides;
      me.set(a.hull); foe.set(b.hull);
      roundText.textContent = `Round ${duel.round} of ${R.MAX_ROUNDS}`; foeHand.textContent = `${b.hand.length} in hand`;
      fuel.replaceChildren(...[...Array(duel.fuel)].map((_, i) => el('i', i < left() ? 'on' : ''))); fuelText.textContent = `${left()} fuel left`;
      for (let o = 0; o < 3; o++) {
        fill(spots[o][1], b.board[o], `${opponent.name}, orbit ${o + 1}`);
        fill(spots[o][0], planned(o) ? a.hand[planned(o).hand] : a.board[o], `Your orbit ${o + 1}`);
        spots[o].wrap.classList.toggle('can', sel !== null && !busy);
      }
      hand.replaceChildren(...a.hand.map((u, i) => {
        const c = btn('', `handcard${sel === i ? ' sel' : ''}`, () => { sel = sel === i ? null : i; audio.play('card'); draw(); hand.children[i]?.focus(); });
        c.append(face(u.key), el('span', 'stat pow', String(u.power)), el('span', 'stat grd', String(u.guard)));
        c.title = describe(u.key); c.setAttribute('aria-label', describe(u.key)); c.setAttribute('aria-pressed', String(sel === i));
        c.disabled = busy || plays.some((p) => p.hand === i) || (sel !== i && u.phase > left());
        if (plays.some((p) => p.hand === i)) c.style.opacity = 0.25;
        return c;
      }));
      go.disabled = busy;
      tip.textContent = busy ? '' : sel !== null ? describe(a.hand[sel].key) : practice && duel.round <= 3
        ? ['Pick a card below, then click one of your three orbits.', 'Block the creature that hits hardest, or race it down an empty orbit.', 'Out of space? A new creature can replace one already in orbit.'][duel.round - 1]
        : plays.length ? 'Click a planned card to take it back, or lock in.' : 'Pick a card, then an orbit. Locking in with no card is allowed.';
    }
    function choose(o) {
      if (busy) return;
      if (sel === null) { if (planned(o)) { plays = plays.filter((p) => p.orbit !== o); audio.play('card'); draw(); } return; }
      const next = [...plays.filter((p) => p.orbit !== o), {hand: sel, orbit: o}], why = R.illegal(duel, 0, next);
      if (why) { tip.textContent = why; audio.play('deny'); return; }
      plays = next; sel = null; audio.play('stock'); draw();
    }
    const flash = (node, cls) => { node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls); };
    const pop = (node, text, good) => { const p = el('span', `pop${good ? ' good' : ''}`, text); node.append(p); setTimeout(() => p.remove(), 720); };
    async function commit() {
      if (busy) return;
      busy = true; sel = null;
      const theirs = R.think(duel, 1, opponent.skill), log = R.resolve(duel, plays, theirs);
      plays = []; draw(); go.disabled = true;
      // Rebuild the board as it was, then replay the log on top of it.
      for (const s of log.filter((x) => x.type === 'play')) { fill(spots[s.orbit][s.who], s.unit, ''); audio.play('stock'); bus.emit('duel:play', {key: s.unit.key}); await wait(180); }
      await wait(260);
      for (const s of log) {
        const node = s.orbit != null ? spots[s.orbit]?.[s.who] : null;
        if (s.type === 'attack') { flash(node, s.who ? 'lunge-down' : 'lunge-up'); await wait(130); }
        else if (s.type === 'hit') { flash(node, 'shake'); pop(node, `${s.amount}${s.edge ? '+' : ''}`); const g = node.querySelector('.grd'); if (g) { g.textContent = s.guard; g.classList.add('hurt'); } bus.emit('duel:hit', {amount: s.amount}); await wait(260); }
        else if (s.type === 'hull') { (s.who ? foe : me).set(s.hull); pop((s.who ? foe : me).h.parentNode === top ? spots[s.orbit][1] : spots[s.orbit][0], `${s.amount} hull`); bus.emit('duel:hit', {amount: s.amount}); await wait(300); }
        else if (s.type === 'mend') { (s.who ? foe : me).set(s.hull); pop(node, `+${s.amount}`, true); await wait(260); }
        else if (s.type === 'fade') { node.classList.add('gone'); await wait(140); }
      }
      await wait(260);
      busy = false;
      if (quitting) return;
      draw();
      if (duel.winner !== null) finish(duel.winner);
    }
    keys = (e) => {
      if (e.code === 'Escape') { e.preventDefault(); if (sel !== null) { sel = null; draw(); } }
      else if (/^Digit[1-9]$/.test(e.code)) hand.children[+e.code.slice(5) - 1]?.click();
      else if (['KeyA', 'KeyS', 'KeyD'].includes(e.code)) choose('ASD'.indexOf(e.code[3]));
      else if (e.code === 'Enter' && document.activeElement === document.body) commit();
      else return false;
    };
    show(page); draw();
    bus.emit('duel:start');
    const w = await ended;
    if (w === -2) return {won: false, left: true};
    bus.emit('duel:end', {won: w === 0});
    await new Promise((r) => {
      const end = el('div', 'end'), b = btn('Done', 'go', r);
      end.append(el('h2', '', w === 0 ? 'You win' : w === 1 ? `${opponent.name} wins` : 'A draw'), el('div', '', `${duel.round} rounds. Your hull ${Math.max(0, duel.sides[0].hull)}, theirs ${Math.max(0, duel.sides[1].hull)}.`), b);
      host.append(end); b.focus();
      keys = (e) => { if (e.code === 'Escape') { e.preventDefault(); r(); } };
    });
    return {won: w === 0, draw: w === -1};
  }

  // Deck editor --------------------------------------------------------------------------------------
  function editor({state, sim}) {
    const old = keys;
    return new Promise((done) => {
      let deck = problem(state, state.duel.deck) ? [] : [...state.duel.deck], phase = 0;
      const page = el('div', 'editor'), head = el('header', 'bar'), grid = el('div', 'grid'), list = el('div', 'list'), note = el('span', 'muted');
      const save = btn('Save deck', 'go', () => { const r = sim.setDeck(deck); if (r.ok) close(); else note.textContent = r.reason; });
      const tabs = ['All', 'Phase 1', 'Phase 2', 'Phase 3'].map((t, i) => btn(t, '', () => { phase = i; draw(); }));
      head.append(el('h2', '', 'Duel deck'), note, el('span', 'grow'), ...tabs, btn('Auto-build', '', () => { deck = R.autoDeck(pool(state), stats); draw(); }), btn('Clear', '', () => { deck = []; draw(); }), save, btn('Cancel', '', () => close()));
      page.append(head, grid, list);
      const count = (k) => deck.filter((d) => d === k).length, copies = (k) => deck.filter((d) => sameCreature(d) === sameCreature(k)).length;
      function draw() {
        tabs.forEach((t, i) => t.setAttribute('aria-pressed', String((t.classList.toggle('go', i === phase), i === phase))));
        const owned = Object.keys(state.cards).filter((k) => state.cards[k] > 0 && (!phase || stats(k).phase === phase)).sort((a, b) => stats(a).phase - stats(b).phase || stats(b).power + stats(b).guard - stats(a).power - stats(a).guard);
        const at = grid.scrollTop;
        grid.replaceChildren(...owned.slice(0, 240).map((k) => {
          const full = deck.length >= R.DECK || count(k) >= state.cards[k] || copies(k) >= COPIES, s = stats(k);
          const b = btn('', `pick${full ? ' max' : ''}`, () => { if (!full) { deck.push(k); audio.play('card'); draw(); } });
          b.append(face(k, 160), el('small', '', `${s.phase} fuel, ${s.power}/${s.guard}${count(k) ? `, ${count(k)} in deck` : ''}`)); b.title = describe(k); b.setAttribute('aria-label', `Add ${describe(k)}`);
          return b;
        }));
        if (!owned.length) grid.append(el('p', 'muted', 'No loose cards here yet. Rip a few packs first; the house lends you a deck until then.'));
        grid.scrollTop = at;
        list.replaceChildren(el('h3', '', `${deck.length} of ${R.DECK}`), ...[...deck].sort((a, b) => stats(a).phase - stats(b).phase).map((k) => {
          const b = btn('', '', () => { deck.splice(deck.indexOf(k), 1); audio.play('card'); draw(); });
          b.append(el('span', '', info(k).name), el('span', '', `${stats(k).phase} fuel`)); b.setAttribute('aria-label', `Remove ${info(k).name}`);
          return b;
        }));
        const why = problem(state, deck); note.textContent = why || 'Ready to save'; save.disabled = !!why;
      }
      const close = () => { keys = old; done(); };
      keys = (e) => { if (e.code === 'Escape') { e.preventDefault(); close(); } };
      show(page); draw();
    });
  }

  return {
    get active() { return !!host; },
    update() {},
    // Resolves {won, draw?, left?}, or null when the player backs out before starting.
    async play({state, sim, opponent, practice = false}) {
      mount();
      try { const deck = await lobby({state, sim, opponent, practice}); return deck && await table({deck, opponent, practice}); }
      finally { unmount(); }
    },
    practice({state, sim}) {
      const deck = R.autoDeck(rng.shuffle([...loaners]).slice(0, 24), stats);
      return this.play({state, sim, practice: true, opponent: {name: 'Practice drone', skill: 0.15, deck}});
    },
    async editDeck({state, sim}) { mount(); try { await editor({state, sim}); } finally { unmount(); } },
  };
}
