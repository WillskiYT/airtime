// Opening a pack where the player stands. The wrapper comes up in the hands with the live shop behind it: tear, thumb
// through the cards one at a time, see the total, next. The promise from open() says what the player wants after that.
import * as THREE from 'three';
import {drawCard, packArt, prepareCard} from './face.js';
import {makeCardMesh, canvasTexture, tickFoil} from './foil.js';
import {lens, glow, shreds, packMesh, TEAR} from './fx.js';
import {makeHand, prepareHands} from './hands.js';
import {cardInfo, excitement, FINISHES, RARITIES} from '../data/cards.js';
import {CARD_SIZE} from '../data/furniture.js';
import {PRODUCT} from '../data/products.js';
import {fmt} from '../core/money.js';
import css from './opening.css';

const VIEW = 10, FOV = 30, EYE = VIEW / 2 / Math.tan(FOV * Math.PI / 360), CARD_H = CARD_SIZE[1], RATIO = CARD_SIZE[0] / CARD_SIZE[1], PACK = [3.75, 5.8], HOLD_Y = -0.35;
const PULL = [0.17, 0.17, 0.24, 0.75, 1.15, 1.6], BIG = 3;                   // seconds to draw a card off the one below, by how good that one is
const LIGHT = ['#e9ddc6', '#dfe6ea', '#b9aede', '#e6b65e', '#e2653a', '#fff6e6'];
const KIND = {drift: ['Drift pack', 'Every card shares one foil'], supernova: ['Supernova pack', 'Every card is Solar or better']};
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = (t) => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
const el = (tag, cls = '', text = '') => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const lightOf = (key) => LIGHT[Math.max(cardInfo(key).finish, excitement(key) >= BIG ? 3 : 0)];
const copyOf = (src) => { const cv = el('canvas'); cv.width = src.width; cv.height = src.height; cv.getContext('2d').drawImage(src, 0, 0); return cv; };

export class PackOpening {
  constructor({renderer, bus, settings, host = document.body}) {
    this.renderer = renderer; this.bus = bus; this.settings = settings; this.active = false; this.overlay = true; this.stage = 'off';
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(FOV, 1.6, 0.1, 80); this.camera.position.z = EYE;
    this.lens = lens(); this.glow = glow(); this.bits = shreds(); this.scene.add(this.lens.mesh, this.glow.mesh, this.bits.mesh);
    this.pointer = {x: 0, y: 0, down: false}; this.cards = []; this.time = 0; this.level = {now: 0, want: 0}; this.dim = {now: 0, want: 0}; this.chain = false; this.halted = false;
    this.left = {x: -4, y: -9}; this.right = {x: 4, y: -9, r: 0};
    this.calm = matchMedia('(prefers-reduced-motion: reduce)');
    if (!document.getElementById('rip-css')) { const s = el('style'); s.id = 'rip-css'; s.textContent = css; document.head.append(s); }
    this.hud = this.buildHud(host); this.resize(innerWidth, innerHeight);
    // The gloves are drawn once, in small slices, while nothing else is going on.
    const idle = () => { if (!prepareHands(4)) setTimeout(idle, 40); }; setTimeout(idle, 1500);
  }

  // ---- Interface layer ----------------------------------------------------------------------------------------------------
  buildHud(host) {
    const root = el('div', 'rip'), h = {root}; root.hidden = true; root.tabIndex = -1; root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', 'Pack opening');
    const top = el('div', 'top'), name = el('div'), sum = el('div', 'sum');
    name.append(h.title = el('h2'), h.sub = el('p')); sum.append(h.sumLabel = el('span', '', 'Pack value'), h.total = el('b')); top.append(name, sum);
    h.sum = sum; h.banner = el('div', 'banner'); h.label = el('div', 'label off'); h.tags = el('div', 'tags'); h.hint = el('div', 'hint'); h.keys = el('div', 'keys'); h.grid = el('div', 'grid'); h.panel = el('div', 'panel'); h.live = el('div', 'sr'); h.live.setAttribute('aria-live', 'polite');
    root.append(h.grid, top, h.banner, h.label, h.tags, h.hint, h.keys, h.panel, h.live); host.append(root);
    return h;
  }
  button(label, cls, key, run) { const b = el('button', cls, label); b.type = 'button'; if (key) b.append(el('kbd', '', key)); b.onclick = (e) => { e.stopPropagation(); run(); }; return b; }
  hint(...parts) { const h = this.hud.hint; h.replaceChildren(...parts.flatMap(([k, t]) => [el('kbd', '', k), el('span', '', t)])); h.hidden = !parts.length; }
  show(...names) { for (const n of ['sum', 'tags', 'hint', 'keys', 'grid', 'panel']) this.hud[n].hidden = !names.includes(n); }
  px(x, y) { return [(x / (VIEW * this.aspect) + 0.5) * this.w, (0.5 - y / VIEW) * this.h]; }

  // ---- Start and finish ---------------------------------------------------------------------------------------------------
  begin(productId) {
    this.product = PRODUCT[productId];
    if (!this.chain) this.halted = false; this.chain = false;                 // a stopped run stays stopped until the player puts the packs down
    this.active = true; this.leaving = null; this.fast = !!this.settings.fastRip; this.focus = -1; this.level.want = 0; this.dim.want = 1; this.bits.clear(); this.pointer.down = false;
    if (!this.hands) { this.hands = [makeHand(1, EYE), makeHand(-1, EYE)]; this.scene.add(this.hands[0].group, this.hands[1].group); }
    document.exitPointerLock?.(); document.activeElement?.blur?.();
    const h = this.hud; h.root.hidden = false; h.root.focus({preventScroll: true}); h.title.textContent = this.product.name; h.sumLabel.textContent = 'Pack value'; h.banner.className = 'banner'; h.label.className = 'label off'; h.tags.replaceChildren(); h.live.textContent = '';
    this.bus.emit('rip:start', {product: productId});
    return new Promise((resolve) => { this.resolve = resolve; });
  }
  get running() { return !!this.settings.autoNext && !this.halted; }
  finish(result) {                                                           // whatever is still held drops out of view, then the promise settles
    if (!this.resolve || this.leaving) return;
    this.leaving = {result, t: result === 'next' ? 0.1 : 0.16}; this.level.want = 0; if (result !== 'next' && result !== 'all') this.dim.want = 0; this.show(); this.hud.label.className = 'label off';
  }
  settle() {
    const done = this.resolve, {result} = this.leaving; this.resolve = null; this.leaving = null; this.chain = result === 'next';
    this.clear(); this.active = false; this.stage = 'off'; if (result !== 'next' && result !== 'all') this.dim.now = 0; this.hud.root.hidden = true; done(result);
  }
  clear() {
    for (const c of this.cards) this.drop(c);
    this.cards = []; this.dropPack();
  }
  drop(c) { if (c.mesh) { this.scene.remove(c.mesh); c.mesh.userData.dispose(); c.mesh = null; } }
  dropPack() { if (this.pack) { this.scene.remove(this.pack.group); this.pack.u.map.value.dispose(); this.pack.dispose(); this.pack = null; } }

  open({productId, keys, isNew = [], values = [], kind = 'normal', packsLeft = 0}) {
    const promise = this.begin(productId);
    this.kind = kind; this.packsLeft = packsLeft; this.total = values.reduce((a, b) => a + b, 0); this.i = 0; this.tear = 0; this.goal = 0; this.pull = null; this.auto = this.fast; this.fall = 0; this.slide = null; this.rest = 0;
    this.cards = keys.map((key, i) => this.newCard(key, {i, isNew: !!isNew[i], value: values[i] || 0}));
    this.top = Math.max(...keys.map(excitement));
    const pw = Math.min(560, Math.round(this.h * 0.58 * PACK[0] / PACK[1] * this.dpr)), p = this.pack = packMesh(canvasTexture(packArt(productId, pw, pw * PACK[1] / PACK[0], {flat: true})), ...PACK, this.product.tier === 'prism' ? 1 : 0);
    p.group.position.set(0.3, -7.5, 0); p.u.uLeakColor.value.set(LIGHT[this.top >= 5 ? 5 : this.top >= 4 ? 4 : this.top >= BIG ? 3 : 0]); p.u.uDir.value = -1; this.scene.add(p.group);
    this.left.y = Math.min(this.left.y, -7); this.right.y = Math.min(this.right.y, -7);
    this.hud.sub.textContent = packsLeft ? `${plural(packsLeft, 'pack')} left` : 'Last pack'; this.setTotal(0); this.setStage('tear');
    if (this.running) this.hint(['Any key', 'stop']); else this.hint(['Space', 'open'], ['Drag', 'tear it yourself']);
    this.show(...(this.fast && !this.running ? [] : ['hint']), 'sum');
    return promise;
  }
  newCard(key, extra = {}) { return {key, thrill: excitement(key), info: cardInfo(key), mesh: null, x: 0, y: -8, z: 0, s: 1, rx: 0, ry: 0, rz: 0, to: {x: 0, y: 0, z: 0, s: 1, rz: 0}, k: 14, vis: false, seen: false, glint: 0, bend: 0, shade: 1, ...extra}; }
  // Wide enough for the screen and no wider, so drawing stays quick.
  get cardW() { return clamp(Math.round(this.h * 0.53 * RATIO * this.dpr / 20) * 20, 300, 640); }
  build(c) { if (c.mesh) return c; c.mesh = makeCardMesh(c.key, {w: this.cardW}); c.mesh.visible = false; this.scene.add(c.mesh); this.renderer.initTexture?.(c.mesh.userData.front.uniforms.map.value); return c; }
  prepare(ms) { const c = this.cards.find((x) => !x.mesh); if (c && prepareCard(c.key, this.cardW, ms)) this.build(c); }
  setStage(s) { this.stage = s; this.t = 0; }
  setTotal(v) { this.shown = v; this.hud.total.textContent = fmt(v); }

  // ---- Input --------------------------------------------------------------------------------------------------------------
  handle(e) {
    if (!this.active || !this.resolve || this.leaving) return;
    const onButton = e.target instanceof Element && e.target.closest('.rip button');
    if (e.type.startsWith('pointer')) {
      const x = (e.clientX / this.w - 0.5) * VIEW * this.aspect, y = (0.5 - e.clientY / this.h) * VIEW, p = this.pointer;
      p.x = x; p.y = y;
      if (e.type === 'pointerdown') { if (onButton || (e.button ?? 0) !== 0) return; if (this.interrupt()) return; p.down = true; p.x0 = x; p.moved = false; if (this.stage === 'tear') this.pull = {from: this.tear}; }
      else if (e.type === 'pointermove') { if (p.down) { if (Math.abs(x - p.x0) > 0.15) p.moved = true; this.drag(x - p.x0); } }
      else if (e.type === 'pointerup' && p.down) { p.down = false; this.release(); }
      return;
    }
    if (e.type !== 'keydown' || e.repeat || ['ShiftLeft', 'ShiftRight', 'ControlLeft', 'AltLeft', 'MetaLeft'].includes(e.code) || (onButton && ['Space', 'Enter', 'NumpadEnter'].includes(e.code))) return;
    if (this.interrupt()) return;
    const go = ['Space', 'Enter', 'NumpadEnter', 'ArrowRight', 'KeyE'].includes(e.code), esc = e.code === 'Escape';
    if (this.stage === 'done') { if (go) this.finish(this.packsLeft ? 'next' : 'done'); else if (e.code === 'KeyR' && this.packsLeft > 1) this.finish('all'); else if (esc) this.finish('done'); }
    else if (this.stage === 'sum') { if (go || esc) this.finish('done'); }
    else if (this.stage === 'cards') { if (go) this.advance(); else if (esc) this.skip(); }
    else if (this.stage === 'many') { if (go) this.hurry(); else if (esc) this.finishMany(); }
    else if (this.stage === 'tear' && (go || esc)) this.auto = true;
  }
  // While packs run by themselves, any key or click stops the run. On a big card it only moves the run along.
  interrupt() {
    if (!this.running || this.stage === 'many' || this.stage === 'sum') return false;
    if (this.stage === 'cards' && this.waiting) { this.waiting = false; this.advance(); return true; }
    this.halted = true; if (this.stage === 'done') this.offer(); else if (this.stage === 'cards') this.cardHint(); else { this.auto = true; this.hint(['Space', 'next card']); }
    return true;
  }
  drag(dx) {
    if (this.stage === 'tear' && this.pull) {
      if (this.tear < 0.02 && Math.abs(dx) > 0.1) this.pack.u.uDir.value = Math.sign(dx);
      const d = Math.max(0, dx * this.pack.u.uDir.value) / (PACK[0] * this.fit);
      this.goal = Math.max(this.goal, this.pull.from + (d < 0.1 ? d * 0.3 : 0.03 + (d - 0.1) * 1.2));   // foil holds, gives a little, then runs
    } else if (this.stage === 'cards' && !this.slide && this.pointer.moved) this.advance(0.8);
  }
  release() {
    const moved = this.pointer.moved;
    if (this.stage === 'tear') { this.pull = null; if (!moved) this.auto = true; }
    else if (this.stage === 'cards') { if (!moved) this.advance(); }
    else if (this.stage === 'many') this.hurry();
    else if (this.stage === 'done') { const n = this.under(); this.focus = this.focus >= 0 ? -1 : n; this.layoutDone(); }
  }
  under() { return this.cards.findIndex((c) => Math.abs(this.pointer.x - c.to.x) < c.to.s * CARD_H * RATIO / 2 && Math.abs(this.pointer.y - c.to.y) < c.to.s * CARD_H / 2); }

  // ---- Tear ---------------------------------------------------------------------------------------------------------------
  breakOpen() {
    this.setStage('cards'); this.tear = 1; const g = this.pack.group; this.pack.u.uTear.value = 1.15; this.bus.emit('rip:tear', {product: this.product.id});
    if (!this.calm.matches) for (let i = 0, y = g.position.y + PACK[1] * (TEAR - 0.5) * this.fit; i < 16; i++) this.bits.add(g.position.x + (Math.random() - 0.5) * PACK[0] * this.fit, y, (Math.random() - 0.5) * 3.4, 1 + Math.random() * 3, 0.03 + Math.random() * 0.06, i % 3 ? '#a9abaf' : '#d6d7da');
    this.build(this.cards[0]); if (this.cards[1]?.mesh === null && this.fast) this.build(this.cards[1]);
    const m = this.mainAt; this.cards.forEach((c, i) => { Object.assign(c, {x: g.position.x, y: g.position.y - 0.2, z: -0.02 - i * 0.02, s: m.s * 0.97, vis: i < 3}); }); this.pack.back.visible = false; g.position.z = 0.55;
    this.layoutDeck(); this.opened = {t: 0, slow: this.fast ? 1 : this.cards[0].thrill >= BIG ? 0.42 : 1};
    if (KIND[this.kind]) { const b = this.hud.banner; b.replaceChildren(el('b', '', KIND[this.kind][0]), el('span', '', KIND[this.kind][1])); b.className = 'banner on'; this.hud.live.textContent = KIND[this.kind].join('. '); }
    if (!this.running) this.cardHint();
  }
  cardHint() { this.hint(['Space', 'next card'], ['Esc', 'show all']); if (this.stage === 'cards') this.show('sum', 'hint'); }

  // ---- Layouts ------------------------------------------------------------------------------------------------------------
  get mainAt() { const s = Math.min(5.3, (VIEW * this.aspect - 1.2) / RATIO); return {x: 0, y: 0.42, z: 0.1, s: s / CARD_H, rz: 0}; }
  layoutDeck() {
    const m = this.mainAt;
    this.cards.forEach((c, i) => { if (i >= this.i) { const j = i - this.i, q = Math.min(j, 4); c.to = {x: m.x - q * 0.028, y: m.y - q * 0.022, z: m.z - j * 0.03, s: m.s, rz: j ? ((i * 37) % 7 - 3) * 0.0022 : 0}; c.vis = j < 3; } });
  }
  grid(n) {
    let best = null; const W = VIEW * this.aspect - 0.9, top = this.h < 620 ? 3.4 : 3.7, H = top + 3.5;
    for (let cols = 1; cols <= n; cols++) { const rows = Math.ceil(n / cols), s = Math.min((W - (cols - 1) * 0.26) / cols / RATIO, H / rows - 0.66, 4.2); if (!best || s > best.s) best = {cols, rows, s}; }
    const {cols, rows, s} = best, cw = s * RATIO + 0.26, ch = s + 0.66, y0 = top - (H - rows * ch) / 2 - s / 2;
    return (i) => { const r = Math.floor(i / cols), inRow = r === rows - 1 ? n - r * cols : cols; return {x: (i % cols - (inRow - 1) / 2) * cw, y: y0 - r * ch, z: 0, s: s / CARD_H, rz: 0}; };
  }
  layoutDone() {
    const at = this.grid(this.cards.length);
    this.cards.forEach((c, i) => { c.to = at(i); c.vis = true; if (i === this.focus) c.to = {...this.mainAt, y: 0.1, z: 1.4}; });
    this.hud.tags.style.opacity = this.focus >= 0 ? 0.12 : 1; this.placeTags(at);
  }
  placeTags(at) {
    const best = Math.max(...this.cards.map((c) => c.value));
    this.cards.forEach((c, i) => {
      if (!c.tag) { c.tag = el('div', `tag${c.value === best ? ' prize' : ''}`); c.tag.append(el('span', '', fmt(c.value))); if (c.isNew) c.tag.append(el('span', 'new', 'New')); this.hud.tags.append(c.tag); }
      const t = at(i), [x, y] = this.px(t.x, t.y - t.s * CARD_H / 2 - 0.1); c.tag.style.left = `${x}px`; c.tag.style.top = `${y}px`;
    });
  }
  sayCard(c) {
    const l = this.hud.label, f = c.info.finish, rare = RARITIES.find((r) => r.id === c.info.rarity).name, h = el('h3', '', c.info.name), v = el('p', 'v', fmt(c.value)), m = this.mainAt;
    if (c.isNew) v.append(el('span', 'new', 'New')); l.replaceChildren(h, el('p', '', `${rare}${f ? `, ${FINISHES[f].name}` : ''}`), v); l.style.top = `${this.px(0, m.y - m.s * CARD_H / 2 - 0.22)[1]}px`; l.className = `label${c.thrill >= BIG ? ' big' : ''}`;
    this.hud.live.textContent = `${c.info.name}, ${rare}, ${FINISHES[f].name}, ${fmt(c.value)}${c.isNew ? ', new' : ''}`;
  }

  // ---- Thumb through ------------------------------------------------------------------------------------------------------
  // Draws the front card off the stack. The better the next one is, the slower it comes away.
  advance(rush = 1) {
    if (this.slide) { this.slide.T = Math.min(this.slide.T, this.slide.t + 0.16); return; }   // a second press cuts the wait short
    const c = this.cards[this.i]; if (!c?.seen) { if (this.opened) this.opened.slow = 2.5; return; }
    const n = this.cards[this.i + 1]; if (n) this.build(n); if (this.cards[this.i + 2]?.mesh) this.cards[this.i + 2].vis = true;
    const big = n && n.thrill >= BIG && !(this.fast && n.thrill < 4);
    this.slide = {c, n, t: 0, T: (this.fast ? (big ? 0.34 : 0.085) : PULL[n ? n.thrill : 0]) / rush, big, x0: c.x, y0: c.y}; this.hud.label.className = 'label off'; this.hud.banner.className = 'banner'; this.waiting = false;
    if (big) { this.aim(n); this.level.want = 0.3 + (n.thrill - 3) * 0.16; this.dim.want = 1.18 + (n.thrill - 3) * 0.12; } else { this.level.want = 0; this.dim.want = 1; }
  }
  aim(c) { this.glow.u.uColor.value.set(lightOf(c.key)); this.lit = c; }
  reveal(c) {
    if (c.seen) return; c.seen = true; this.rest = 0; this.bus.emit('rip:flip', {key: c.key, excitement: c.thrill}); this.setTotal(this.shown + c.value);
    if (c.thrill >= BIG) { this.aim(c); this.level.want = [0, 0, 0, 0.62, 0.85, 1.1][c.thrill]; c.glint = 0.001; this.waiting = this.running; }
    if (this.stage === 'cards' && (!this.fast || c.thrill >= BIG)) this.sayCard(c);
  }
  skip() {
    for (const c of this.cards) { this.build(c); if (!c.seen) { c.seen = true; this.setTotal(this.shown + c.value); this.bus.emit('rip:flip', {key: c.key, excitement: c.thrill}); if (c.thrill >= BIG) c.glint = 0.001; } }
    this.results();
  }
  results() {
    this.slide = null; this.waiting = false; this.setTotal(this.total); this.hud.label.className = 'label off'; this.hud.banner.className = 'banner'; this.level.want = 0; this.dim.want = 1.1; this.dropPack();
    for (const c of this.cards) { this.build(c); c.k = 17; } this.setStage('done'); this.layoutDone(); this.show('sum', 'tags', 'keys');
    const fresh = this.cards.filter((c) => c.isNew).length; this.hud.sub.textContent = `${fresh ? `${plural(fresh, 'new card')}. ` : ''}${this.packsLeft ? `${plural(this.packsLeft, 'pack')} left` : 'Last pack'}`;
    this.hud.live.textContent = `Pack value ${fmt(this.total)}. ${plural(fresh, 'new card')}.`; this.offer(); this.bus.emit('rip:done', {keys: this.cards.map((c) => c.key), total: this.total});
  }
  offer() {
    const n = this.packsLeft, k = this.hud.keys;
    if (this.running && n) { k.replaceChildren(el('span', 'note', 'Next pack coming up. Any key stops.')); return; }
    k.replaceChildren(...(n ? [this.button('Next pack', 'go', 'Space', () => this.finish('next'))] : []), ...(n > 1 ? [this.button(`Open the other ${n}`, '', 'R', () => this.finish('all'))] : []), this.button(n ? 'Stop' : 'Done', n ? '' : 'go', n ? 'Esc' : 'Space', () => this.finish('done')));
  }

  // ---- A whole carton -----------------------------------------------------------------------------------------------------
  openMany({productId, packs}) {
    const promise = this.begin(productId), n = packs.length, h = this.hud;
    this.packs = packs; this.at = 0; this.gap = 0.1; this.total = 0; this.queue = []; this.cards = []; this.deal = []; this.all = packs.flatMap((p) => p.keys.map((key, i) => ({key, value: p.values[i], isNew: p.isNew[i]})));
    this.left.y = this.right.y = -9; h.title.textContent = `${this.product.name} x ${n}`; h.sub.textContent = `Pack 0 of ${n}`; h.sumLabel.textContent = 'Total value'; this.setTotal(0); h.grid.replaceChildren(); h.grid.className = 'grid'; this.sizeGrid();
    this.setStage('many'); this.hint(['Space', 'hurry'], ['Esc', 'show the total']); this.show('sum', 'grid', 'hint');
    return promise;
  }
  sizeGrid() {
    const n = this.all.length, W = this.w - 48, H = this.h - 170; let best = {s: 0};
    for (let cols = 7; cols <= Math.max(7, n); cols += 7) { const s = Math.min(W / cols - 5, (H / Math.ceil(n / cols) - 5) / 1.4, 120); if (s > best.s) best = {s, cols}; }
    this.cell = Math.max(14, Math.floor(best.s)); this.hud.grid.style.gridTemplateColumns = `repeat(${best.cols},${this.cell}px)`;
  }
  get cellW() { return Math.round(Math.max(40, this.cell * this.dpr)); }
  // Cards land one after another as they are ready, so a full carton never holds up a frame.
  dealCards(budget) {
    for (const end = performance.now() + budget; this.deal.length && performance.now() < end;) {
      const {key, isNew, value} = this.deal[0]; if (!prepareCard(key, this.cellW, Math.max(1, end - performance.now()))) return;
      this.deal.shift(); const cell = el('i', `${isNew ? 'fresh' : ''}${excitement(key) >= BIG ? ' hit' : ''}`); cell.append(copyOf(drawCard(key, {w: this.cellW}))); this.hud.grid.append(cell); this.setTotal(this.total += value);
      if (excitement(key) >= 4 || cardInfo(key).finish >= 3) this.queue.push(this.newCard(key, {value, isNew}));
    }
  }
  spotlight(c) {
    const m = this.mainAt; this.build(c); this.cards = [c]; this.i = 0; Object.assign(c, {vis: true, x: 0.4, y: -6.5, z: 1, s: m.s, rz: 0.1, k: this.fast ? 14 : 6.5, linger: this.fast ? 0.75 : 1.5}); c.to = {...m, z: 1}; this.hud.grid.classList.add('dim'); this.aim(c); this.level.want = 0.5; this.dim.want = 1.25;
  }
  dropSpot() { for (const c of this.cards) this.drop(c); this.cards = []; this.level.want = 0; this.dim.want = 1; this.hud.label.className = 'label off'; this.hud.grid.classList.remove('dim'); this.gap = 0.05; }
  hurry() { const c = this.cards[0]; if (c) { if (c.seen) c.linger = 0; else c.k = 22; } else this.gap = 0; }
  updateMany(dt) {
    const c = this.cards[0];
    if (c) { if (!c.seen && Math.abs(c.y - c.to.y) < 0.35) { this.reveal(c); this.sayCard(c); this.setTotal(this.shown - c.value); } if (c.seen && (c.linger -= dt) < 0) { c.to = {...c.to, y: -7.5}; c.k = 13; this.level.want = 0; if (c.y < -5.5) this.dropSpot(); } return; }
    if (this.deal.length) { this.dealCards(this.fast ? 14 : 9); return; }
    if ((this.gap -= dt) > 0) return;
    if (this.queue.length) { if (prepareCard(this.queue[0].key, this.cardW, 10)) this.spotlight(this.queue.shift()); }
    else if (this.at < this.packs.length) { const p = this.packs[this.at++]; this.deal = p.keys.map((key, i) => ({key, isNew: p.isNew[i], value: p.values[i]})); this.bus.emit('rip:tear', {product: this.product.id}); this.hud.sub.textContent = `Pack ${this.at} of ${this.packs.length}`; this.gap = this.fast ? 0.03 : 0.12; }
    else this.finishMany();
  }
  finishMany() {
    if (this.stage !== 'many') return; this.dropSpot(); this.queue = []; this.deal = []; this.prints = []; this.setStage('sum'); this.hud.sub.textContent = ''; this.dim.want = 1.2;
    const all = this.all, total = all.reduce((a, c) => a + c.value, 0), n = this.packs.length, h = this.hud, best = [...all].sort((a, b) => b.value - a.value).slice(0, 6), facts = el('div', 'facts'), row = el('div', 'best'), keys = el('div', 'keys');
    for (const [v, t] of [[fmt(total), 'total value'], [fmt(Math.round(total / n)), 'average pack'], [String(all.filter((c) => c.isNew).length), 'new cards'], [String(all.filter((c) => cardInfo(c.key).finish).length), 'foils']]) { const d = el('div'); d.append(el('b', '', v), el('span', '', t)); facts.append(d); }
    for (const c of best) { const d = el('div'), i = cardInfo(c.key), cv = el('canvas'); cv.width = 280; cv.height = 392; this.prints.push([c.key, cv]); d.append(cv, el('b', '', i.name), el('span', '', `${FINISHES[i.finish].name}, ${fmt(c.value)}`)); if (c.isNew) d.append(el('span', 'new', 'New')); row.append(d); }
    keys.append(this.button('Done', 'go', 'Space', () => this.finish('done')));
    h.panel.replaceChildren(el('h2', '', `${plural(n, 'pack')} opened`), facts, row, keys); this.show('grid', 'panel'); h.grid.classList.add('dim'); h.live.textContent = `${plural(n, 'pack')} opened. Total value ${fmt(total)}.`;
    this.bus.emit('rip:done', {keys: all.map((c) => c.key), total});
  }

  // ---- Frame --------------------------------------------------------------------------------------------------------------
  resize(w, h) {
    this.w = Math.max(1, w); this.h = Math.max(1, h); this.dpr = Math.min(2, this.renderer.getPixelRatio?.() || 1); this.aspect = this.w / this.h; this.camera.aspect = this.aspect; this.camera.updateProjectionMatrix(); this.lens.u.uAspect.value = this.aspect; this.fit = Math.min(1, (VIEW * this.aspect - 1.4) / PACK[0]);
    if (this.stage === 'cards') this.layoutDeck(); else if (this.stage === 'done') this.layoutDone(); else if (this.stage === 'many') this.sizeGrid();
  }
  update(dt) {
    if (!this.active) return;
    this.time += dt; this.t += dt; tickFoil(dt);
    if (this.leaving) { if ((this.leaving.t -= dt) <= 0) { this.settle(); return; } }
    else if (this.stage === 'tear') this.updateTear(dt);
    else if (this.stage === 'cards') this.updateStack(dt);
    else if (this.stage === 'many') this.updateMany(dt);
    else if (this.stage === 'sum') { const p = this.prints[0]; if (p && prepareCard(p[0], 280, 11)) { p[1].getContext('2d').drawImage(drawCard(p[0], {w: 280}), 0, 0); this.prints.shift(); } }   // pictures fill in as they are ready
    else if (this.stage === 'done' && this.running && this.packsLeft && this.t > (this.fast ? 0.7 : 1.5)) this.finish('next');
    if (this.stage !== 'many' && this.stage !== 'sum') this.prepare(this.stage === 'tear' ? 9 : this.slide ? 5 : 9);
    this.updateCards(dt); this.updateHands(dt); this.updateLight(dt); this.bits.update(dt);
  }
  updateTear(dt) {
    const p = this.pack, g = p.group, u = p.u, k = 1 - Math.exp(-(this.fast ? 24 : 13) * dt), px = clamp(this.pointer.x / 8, -1, 1), py = clamp(this.pointer.y / 5, -1, 1), tug = this.pull && this.pointer.down ? clamp((this.pointer.x - this.pointer.x0) / 4, -1, 1) : 0;
    if (this.running && this.t > 0.25) this.auto = true;
    if (this.auto && this.t > (this.fast ? 0.1 : 0.2)) this.goal += dt * (this.fast ? 8 : 2.9);
    const catchy = 0.5 + 0.8 * Math.abs(Math.sin(this.tear * 21) * Math.cos(this.tear * 47 + 1)), before = this.tear;
    this.tear += (Math.min(1.02, this.goal) - this.tear) * (1 - Math.exp(-(this.fast ? 40 : 20) * catchy * dt)); u.uTear.value = this.tear;
    const sway = this.calm.matches ? 0 : 1; g.position.x += (0.1 + tug * 0.2 - g.position.x) * k; g.position.y += (HOLD_Y + Math.sin(this.time * 1.3) * 0.025 * sway - g.position.y) * k; g.scale.setScalar(this.fit);
    g.rotation.set(-0.10 - py * 0.12, px * 0.2 + tug * 0.1 + Math.sin(this.time * 0.8) * 0.02 * sway, 0.035 - tug * 0.05); u.uLean.value.set(px + Math.sin(this.time * 0.7) * 0.12 * sway + tug * 0.4, py - (g.position.y - HOLD_Y) * 0.3); u.uLeak.value += ((this.top >= BIG ? 0.9 : 0.16) * clamp(this.tear * 2) - u.uLeak.value) * k;
    if (this.tear - before > 0.004 && !this.calm.matches && Math.random() < 0.4) { const s = u.uDir.value; this.bits.add(g.position.x + s * (this.tear - 0.5) * PACK[0] * this.fit, g.position.y + (TEAR - 0.5) * PACK[1] * this.fit, s * Math.random(), 1 + Math.random() * 1.6, 0.02 + Math.random() * 0.035, '#a9abaf'); }
    if (this.tear > 0.86) this.breakOpen();
  }
  updateStack(dt) {
    const o = this.opened;
    if (o) {                                                                 // the empty wrapper slips away below the cards
      const p = this.pack, f = (this.fast ? 2.6 : 1.25) * o.slow, s = p.u.uDir.value; o.t += dt * f; this.fall += dt * 46 * f * f; p.group.position.y -= this.fall * dt; p.group.position.z = 0.55; p.group.rotation.x += dt * 0.5 * f; p.strip.position.x += s * dt * 6 * f; p.strip.position.y += dt * (this.fall * 0.9 + 3 * f); p.strip.rotation.z -= s * dt * 2 * f; p.u.uLeak.value *= Math.exp(-3 * dt);
      if (o.t > 0.2) this.reveal(this.cards[0]); if (p.group.position.y < -9) { this.dropPack(); this.opened = null; }
    }
    const s = this.slide;
    if (s) {
      s.t += dt; const q = clamp(s.t / s.T), m = this.mainAt, W = m.s * CARD_H * RATIO, c = s.c; let g = s.big && !this.fast ? mix(ease(q) * 0.42, 1, ease(clamp((q - 0.72) / 0.28))) : q * (2 - q) * 0.4 + q * q * 0.6;
      c.to = {x: m.x + W * 1.12 * g, y: m.y - g * g * 0.5, z: m.z + 0.25, s: m.s, rz: -0.16 * g * g}; c.x = c.to.x; c.y = mix(s.y0, c.to.y, clamp(q * 4)); c.rz = c.to.rz; c.bend = 0.10 * Math.sin(g * Math.PI); if (s.n) s.n.shade = 0.55 + 0.45 * clamp(g * 1.15);
      if (s.n && g > (s.big ? 0.5 : 0.55)) this.reveal(s.n);
      if (q >= 1) { this.slide = null; this.i++; Object.assign(c, {bend: 0, z: 1.2, to: {x: m.x + W * 1.9, y: -8.5, z: 1.5, s: m.s, rz: -0.9}, k: 9}); if (this.i >= this.cards.length) { this.results(); return; } this.cards[this.i].shade = 1; this.layoutDeck(); }
      return;
    }
    const c = this.cards[this.i]; if (!c?.seen) return; this.rest += dt;
    if (this.waiting) { if (this.rest > 0.5) this.hint(['Space', 'go on']); return; }
    if (this.fast ? this.rest > (c.thrill >= 4 ? 0.65 : c.thrill >= BIG ? 0.4 : 0.035) : this.running && this.rest > 0.32) { if (this.running) this.hint(['Any key', 'stop']); this.advance(); }
  }
  updateCards(dt) {
    const p = this.pointer, done = this.stage === 'done', hover = done && this.focus < 0 ? this.under() : -1;
    this.cards.forEach((c, i) => {
      if (!c.mesh) return;
      const k = 1 - Math.exp(-c.k * dt), t = this.leaving ? {...c.to, y: -9} : c.to, up = done && i === hover, held = this.stage === 'cards' && i >= this.i || this.stage === 'many' || i === this.focus, sliding = this.slide?.c === c;
      if (!sliding) { c.x += (t.x - c.x) * k; c.y += (t.y + (up ? 0.1 : 0) - c.y) * k; c.rz += (t.rz - c.rz) * k; } c.z += (t.z + (up ? 0.5 : 0) - c.z) * k; c.s += (t.s * (up ? 1.04 : 1) - c.s) * k;
      if (c.glint > 0) { c.glint += dt / 1.1; if (c.glint >= 1) c.glint = 0; }
      const sway = held && !this.calm.matches ? 1 : 0, dx = clamp((p.x - c.x) / 5, -1, 1), dy = clamp((p.y - c.y) / 5, -1, 1), amt = held ? 0.26 : up ? 0.3 : 0.05, wx = Math.sin(this.time * 0.9) * 0.035 * sway, wy = Math.sin(this.time * 0.63 + 1) * 0.028 * sway;
      c.ry += (dx * amt + wx - c.ry) * Math.min(1, dt * 12); c.rx += (-dy * amt + wy - (held ? 0.05 : 0) - c.rx) * Math.min(1, dt * 12);
      const m = c.mesh; m.visible = c.vis && c.y > -7.8; m.position.set(c.x, c.y, c.z); m.scale.setScalar(c.s); m.rotation.set(c.rx, c.ry + (sliding ? -c.bend * 1.6 : 0), c.rz); m.userData.setTilt(dx * 0.3, dy * 0.3); m.userData.setBend(c.bend + (held ? 0.012 : 0), sliding ? 0.05 : 0); m.userData.setGlint(c.glint); m.userData.setShade(c.shade);
    });
  }
  // The left hand holds, the right one tears the strip and then thumbs cards off the stack.
  updateHands(dt) {
    const L = this.left, R = this.right, k = 1 - Math.exp(-(this.fast ? 26 : 15) * dt), m = this.mainAt, w = m.s * CARD_H * RATIO / 2, h = m.s * CARD_H / 2, f = this.fit; let l, r;
    if (this.stage === 'tear' && this.pack && !this.leaving) {
      const g = this.pack.group.position, W = PACK[0] * f, H = PACK[1] * f, s = this.pack.u.uDir.value; l = [g.x - W / 2 + 0.16, g.y - H * 0.33, 0.05];
      if (this.goal > 0 || this.pull) { const t = clamp(this.tear); r = s < 0 ? [g.x + W / 2 - 0.15 - t * W * 0.55, g.y + H * 0.47 + Math.sin(t * 2.4) * 0.5, -0.16 - t * 0.2] : [g.x - W / 2 + 0.3 + t * W * 1.15, g.y + H * 0.46 + Math.sin(t * 2.4) * 0.45, 0.35 - t * 0.2]; } else r = [g.x + W / 2 - 0.16, g.y - H * 0.33, 0.05];
      L.x = l[0]; L.y += (l[1] - L.y) * Math.min(1, k * 2.2);
    } else if (this.stage === 'cards' && !this.leaving) {
      l = [m.x - w + 0.02, m.y - h * 0.84, 0.1]; const s = this.slide; r = s ? [s.c.x + w - 0.12, s.c.y - h * 0.72, 0.1 - s.c.rz * 0.6] : [m.x + w - 0.02, m.y - h * 0.8, 0.1]; if (s) { R.x = mix(R.x, r[0], Math.min(1, k * 3)); R.y = mix(R.y, r[1], Math.min(1, k * 3)); }
      if (this.fast && !s) r = [m.x + w - 0.02, m.y - h * 0.8, 0.1];
    } else { l = [-w - 1.2, -8.5, 0]; r = [w + 1.2, -8.5, 0]; }
    L.x += (l[0] - L.x) * k; L.y += (l[1] - L.y) * k; R.x += (r[0] - R.x) * k; R.y += (r[1] - R.y) * k; R.r += (r[2] - R.r) * k;
    this.hands[1].pinch(this.stage === 'tear' && !this.leaving && (this.goal > 0 || !!this.pull)); const size = 1.45 * f; this.hands[0].place(L.x, L.y, Math.sin(this.time * 1.3) * 0.008, size); this.hands[1].place(R.x, R.y, R.r, size);
    for (const [q, o] of [[this.hands[0], L], [this.hands[1], R]]) q.group.visible = o.y > -6.6;
  }
  updateLight(dt) {
    const step = (o, up, down) => { o.now += clamp(o.want - o.now, -down * dt, up * dt); return o.now; }, dim = step(this.dim, 5, this.leaving ? 8 : 2.4), u = this.lens.u; u.uDim.value = dim * 0.46; u.uBlur.value = Math.min(1, dim);
    const v = step(this.level, 1.3, 1.6), c = this.lit, g = this.glow.mesh; this.glow.u.uLevel.value = v * (0.94 + 0.06 * Math.sin(this.time * 1.7)); g.visible = v > 0.004 && !!c?.mesh;
    if (g.visible) { const m = this.stage === 'cards' ? this.mainAt : c; g.position.set(m.x, m.y, -0.25); g.scale.set(m.s * CARD_H * RATIO * 3, m.s * CARD_H * 3, 1); }
    for (const q of this.hands) q.shade(1 - 0.18 * clamp(dim - 1));
  }
  // Draws over a finished frame of the shop. Colour is never cleared; the only extra cost is one copy of the screen.
  render() {
    if (!this.active) return;
    const r = this.renderer, u = this.lens.u, soft = this.settings.quality !== 'low';
    if (soft) {
      const s = r.getDrawingBufferSize(this.buf ||= new THREE.Vector2());
      if (!this.shot || this.shot.image.width !== s.x || this.shot.image.height !== s.y) { this.shot?.dispose(); this.shot = new THREE.FramebufferTexture(s.x, s.y); this.shot.minFilter = this.shot.magFilter = THREE.LinearFilter; u.map.value = this.shot; }
      r.copyFramebufferToTexture(this.shot);
    }
    u.uSharp.value = soft ? 0 : 1; const was = r.autoClear; r.autoClear = false;
    try { r.render(this.scene, this.camera); } finally { r.autoClear = was; }
  }
}
