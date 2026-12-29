// Things you can touch: orders, cartons, shelves, racks, furniture, modules and styles.
import {PRODUCT, PRODUCTS} from '../data/products.js';
import {FURN, FURNITURE} from '../data/furniture.js';
import {STYLE, STYLE_SLOTS} from '../data/styles.js';
import {nextUid} from '../core/state.js';
import * as L from '../core/layout.js';
import {fmt} from '../core/money.js';

const PAD_COLS = 5, PAD_ROWS = 4, PAD_HIGH = 4, PAD_ROOM = PAD_COLS * PAD_ROWS * PAD_HIGH;
const HANDFUL = 8, DELIVERY = 12, RACK_FEE = 150, SELL_BACK = 0.5;
const count = (n, max) => Number.isInteger(n) && n >= 1 && n <= max;

export function installStock(S) {
  const {state, sim, bus, run, no, yes} = S;
  S.FURN = FURN;
  S.furn = (uid) => state.furniture.find((f) => f.uid === uid);
  S.carton = (uid) => state.cartons.find((c) => c.uid === uid);
  S.counters = () => state.furniture.filter((f) => f.type === 'counter');
  S.stocked = (id) => state.cartons.reduce((n, c) => n + (c.product === id ? c.qty : 0), 0);
  S.slotCap = (f, slot, id) => L.slotGrid(FURN[f.type].slots[slot], PRODUCT[id]).cap;
  S.normalise = (f) => {                                                 // saved arrays are always full length
    const t = FURN[f.type];
    f.slots = t.slots.map((_, i) => f.slots?.[i] || null);
    f.cards = t.cardSlots.map((_, i) => f.cards?.[i] || null);
    if (f.type === 'packbot') f.extra ||= {queue: [], out: [], t: 0};
    return f;
  };
  const playerCarton = () => state.cartons.find((c) => c.where === 'held' && !c.by && !S.elsewhere(c));

  // Cartons ----------------------------------------------------------------------------------------
  const cartonChanged = (c) => bus.emit('carton:change', {uid: c.uid});
  S.removeCarton = (c) => { state.cartons.splice(state.cartons.indexOf(c), 1); bus.emit('carton:remove', {uid: c.uid}); };
  S.addCarton = (data, x, z) => {
    const c = {uid: nextUid(state), kind: 'stock', product: null, qty: 0, furn: null, x, z, rot: 0, where: 'floor', rack: null, ...data};
    state.cartons.push(c);
    bus.emit('carton:add', {uid: c.uid});
    return c;
  };
  const stackAt = (x, z, skip) => state.cartons.filter((c) => c.where === 'floor' && c !== skip && Math.abs(c.x - x) < 0.4 && Math.abs(c.z - z) < 0.36);
  // Next space on the delivery pad: fill the ground first, then stack.
  const padSpot = () => {
    for (let h = 0; ; h++) for (let i = 0; i < PAD_COLS * PAD_ROWS; i++) {
      const x = L.PAD.x + (i % PAD_COLS - (PAD_COLS - 1) / 2) * 0.62, z = L.PAD.z + (Math.floor(i / PAD_COLS) - (PAD_ROWS - 1) / 2) * 0.56;
      if (stackAt(x, z).length <= h) return {x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100};
    }
  };
  const onPad = () => state.cartons.filter((c) => c.where === 'floor' && Math.abs(c.x - L.PAD.x) <= L.PAD.w / 2 + 0.2 && Math.abs(c.z - L.PAD.z) <= L.PAD.d / 2 + 0.2).length;
  S.freeRackSlots = () => {
    const used = new Set(state.cartons.filter((c) => c.where === 'rack').map((c) => `${c.rack.uid}:${c.rack.slot}`)), out = [];
    for (const f of state.furniture) FURN[f.type].rackSlots.forEach((_, slot) => { if (!used.has(`${f.uid}:${slot}`)) out.push({uid: f.uid, slot}); });
    return out;
  };
  // Put loose units somewhere safe: top up a part-used carton, else start a new one near (x, z).
  S.returnStock = (id, qty, x, z) => {
    const p = PRODUCT[id];
    for (const c of state.cartons) {
      if (!qty) return;
      if (c.kind !== 'stock' || c.product !== id || c.where === 'held' || c.qty >= p.carton) continue;
      const n = Math.min(qty, p.carton - c.qty);
      c.qty += n; qty -= n; cartonChanged(c);
    }
    while (qty > 0) {
      const n = Math.min(qty, p.carton), at = S.nav.nearest(x, z, 6) || padSpot();
      S.addCarton({product: id, qty: n}, at.x, at.z);
      qty -= n;
    }
  };
  // A handful: up to HANDFUL packs taken off a shelf without a carton. It is a held carton marked `loose`, so ripping,
  // stocking and co-op work as usual. It never stands on the floor: it goes back to its shelves, and what is left into a carton.
  S.stowLoose = (c) => {
    let left = c.qty;
    S.removeCarton(c);
    for (const f of state.furniture) f.slots.forEach((s, i) => {
      const n = s?.product === c.product ? Math.min(left, S.slotCap(f, i, c.product) - s.qty) : 0;
      if (n > 0) { left -= n; S.slotDelta(f, i, n); }
    });
    if (left) S.returnStock(c.product, left, c.x, c.z);
  };
  const OTHERS = 'Someone else is holding that';
  // Does a boxed piece still hold goods, cards or packs? A shelf label alone does not count.
  const loaded = (c) => !!c.contents && (c.contents.slots.some((s) => s?.qty > 0) || c.contents.cards.some(Boolean) || ['queue', 'out'].some((k) => c.contents.extra?.[k]?.length));
  const cartonUp = (c) => { c.where = 'held'; c.rack = null; if (S.actor) c.who = S.actor; else delete c.who; cartonChanged(c); };

  // Shelves ----------------------------------------------------------------------------------------
  S.slotDelta = (f, slot, d) => { f.slots[slot].qty += d; bus.emit('slot', {uid: f.uid, slot, delta: d}); };
  const shelfAndCarton = (uid, slot, cartonUid) => {
    const f = S.furn(uid), c = S.carton(cartonUid);
    if (!f || !FURN[f.type].slots[slot]) return {bad: no('That is not a shelf')};
    if (!c || c.kind !== 'stock') return {bad: no('That is not a stock carton')};
    if (c.by) return {bad: no('Your crew is using that carton')};
    if (S.elsewhere(c)) return {bad: no(OTHERS)};
    if (c.where === 'rack') return {bad: no('Take the carton off the rack first')};
    return {f, c, s: f.slots[slot]};
  };

  // Layout -----------------------------------------------------------------------------------------
  const DOOR_ZONE = {x0: -L.DOOR_W / 2 - 0.25, x1: L.DOOR_W / 2 + 0.25, z0: -1.55, z1: 0};
  const counterFault = (f) => {
    const use = L.localToWorld(f, 0, FURN.counter.size[2] / 2 + 0.45), staff = L.localToWorld(f, FURN.counter.staff.x, FURN.counter.staff.z);
    if ((S.nav.nearest(use.x, use.z, 0.5)?.d ?? 9) > 0.45) return 'Shoppers could not reach the counter';
    if ((S.nav.nearest(staff.x, staff.z, 0.4)?.d ?? 9) > 0.3) return 'Leave room to stand behind the counter';
    if (use.x > DOOR_ZONE.x0 && use.x < DOOR_ZONE.x1 && use.z > DOOR_ZONE.z0) return 'The line would block the doorway';
    return null;
  };
  // Try a layout change. Undoes it and returns a reason when it would cut people off, else keeps it and returns null.
  S.tryLayout = (apply, undo, movedUid = null) => {
    const before = new Set(S.counters().filter((f) => !counterFault(f)).map((f) => f.uid));
    apply();
    S.nav.rebuild();
    let why = null;
    for (const f of S.counters()) if (f.uid === movedUid || before.has(f.uid)) why ||= counterFault(f);
    if (!why && (!S.nav.free(0.1, -0.9) || !S.nav.nearest(0, -1.2, 0.4))) why = 'That would block the entrance';
    if (!why) for (const p of [...run.customers, ...run.crew, ...(run.player ? [run.player] : []), ...run.mates]) {
      if (S.nav.pocket(p.x, p.z)) { why = 'That would trap someone'; break; }
      if ((S.nav.nearest(p.x, p.z, 1.1)?.d ?? 9) > 1) { why = 'Someone is standing there'; break; }
    }
    if (why) { undo(); S.nav.rebuild(); return why; }
    S.layoutChanged();
    return null;
  };
  S.layoutChanged = () => {
    for (const c of state.cartons) if (c.where === 'floor' && S.nav.blocked(c.x, c.z, 0.2)) {
      const at = S.nav.nearest(c.x, c.z, 4) || padSpot();
      c.x = at.x; c.z = at.z; cartonChanged(c);
    }
    for (const d of [...state.dust]) if (S.nav.blocked(d.x, d.z, 0.1)) S.removeDust(d);
    S.refreshAppeal();
    S.peopleLayoutChanged();
  };
  S.refreshAppeal = () => {
    let a = 0;
    const seen = {};
    for (const f of state.furniture) {                                   // copies of one piece count for less each time
      const t = FURN[f.type];
      if (!t.appeal || t.cardSlots.length && !f.cards.some(Boolean)) continue;
      seen[f.type] = (seen[f.type] || 0) + 1;
      a += t.appeal / (1 + (seen[f.type] - 1) * 0.35);
    }
    for (const slot of STYLE_SLOTS) a += STYLE[state.style[slot]]?.appeal || 0;
    state.appeal = Math.round(a * 10) / 10;
  };

  // Orders -----------------------------------------------------------------------------------------
  function quote(lines, {toRacks = false} = {}) {
    if (!Array.isArray(lines) || !lines.length) return no('Nothing in the order');
    let goods = 0, cartons = 0, kits = 0;
    for (const l of lines) {
      if (l.furn !== undefined) {
        const t = FURN[l.furn];
        if (!t) return no('No such furniture');
        if (!count(l.qty, 20)) return no('Pick a quantity from 1 to 20');
        if (state.level < t.level) return no(`${t.name} unlocks at rank ${t.level}`);
        if (t.max) {
          const have = state.furniture.filter((f) => f.type === l.furn).length + state.cartons.filter((c) => c.furn === l.furn).length
            + state.orders.reduce((n, o) => n + o.lines.reduce((k, x) => k + (x.furn === l.furn ? x.qty : 0), 0), 0);
          if (have + l.qty > t.max) return no(`You can own ${t.max} of these at most`);
        }
        goods += t.cost * l.qty; kits += l.qty;
      } else {
        const p = PRODUCT[l.product];
        if (!p || p.crafted) return no('No such product');
        if (!state.licenses.includes(p.id)) return no(`You need the licence for ${p.name}`);
        if (!count(l.cartons, 40)) return no('Pick 1 to 40 cartons');
        goods += S.unitCost(p.id) * p.carton * l.cartons; cartons += l.cartons;
      }
    }
    const fee = toRacks ? cartons * RACK_FEE : 0;
    return yes({goods, fee, total: goods + fee, cartons, kits, eta: DELIVERY});
  }
  const arrive = (o) => {
    const made = [], free = o.toRacks ? S.freeRackSlots() : [];
    for (const l of o.lines) for (let i = 0; i < (l.cartons || l.qty); i++) {
      const data = l.furn ? {kind: 'furniture', furn: l.furn, qty: 1} : {product: l.product, qty: PRODUCT[l.product].carton};
      const rack = !l.furn && free.shift();
      const at = rack ? S.furn(rack.uid) : padSpot();
      made.push(S.addCarton(rack ? {...data, where: 'rack', rack} : data, at.x, at.z).uid);
    }
    bus.emit('order:arrived', {cartons: made});
  };
  S.tickOrders = (dt) => {
    for (const o of [...state.orders]) if ((o.eta -= dt) <= 0) { state.orders.splice(state.orders.indexOf(o), 1); arrive(o); }
  };

  // Modules ----------------------------------------------------------------------------------------
  // The two that come with building B do not make the next one dearer.
  const docked = () => state.modules.length - (L.hasLot(state) ? L.LOT.start.length : 0);
  const moduleCost = () => Math.round(38000 * 1.24 ** (docked() - 2) / 1000) * 1000;
  const moduleLevel = () => Math.max(2, Math.ceil((docked() - 1) * 1.5));
  const LEASE = {cost: 100000, level: 3};                                // building B: two modules and two doors in one go
  // Walls move when modules dock, so every existing piece must still be legal afterwards.
  const moduleFault = (next) => {
    const was = state.modules;
    state.modules = next;
    const bad = state.furniture.find((f) => !L.canPlace(state, f.type, f.x, f.z, f.rot, f.uid).ok);
    state.modules = was;
    return bad ? `Move the ${FURN[bad.type].name} first` : null;
  };
  const changeModules = (next) => {
    const was = state.modules;
    return moduleFault(next) || S.tryLayout(() => { state.modules = next; }, () => { state.modules = was; });
  };

  Object.assign(sim, {
    quote,
    order(lines, opts = {}) {
      const q = quote(lines, opts);
      if (!q.ok) return q;
      const pending = state.orders.reduce((n, o) => n + o.lines.reduce((k, l) => k + (l.cartons || l.qty), 0), 0);
      const racked = opts.toRacks ? Math.min(q.cartons, Math.max(0, S.freeRackSlots().length - state.orders.reduce((n, o) => n + (o.toRacks ? o.lines.reduce((k, l) => k + (l.cartons || 0), 0) : 0), 0))) : 0;
      if (opts.toRacks && racked < q.cartons) return no(racked ? `Only ${racked} free rack spaces` : 'No free rack space');
      if (onPad() + pending + q.cartons + q.kits - racked > PAD_ROOM) return no('The delivery pad is full. Clear some cartons first');
      if (state.money < q.total) return no(`That costs ${fmt(q.total)}. You have ${fmt(state.money)}`);
      const kits = lines.reduce((n, l) => n + (l.furn ? FURN[l.furn].cost * l.qty : 0), 0);
      if (q.total - kits) S.spend(q.total - kits, 'stock');
      if (kits) S.spend(kits, 'furniture');
      state.orders.push({id: nextUid(state), lines: lines.map((l) => ({...l})), toRacks: !!opts.toRacks, eta: DELIVERY, total: q.total});
      S.stat('ordered', q.cartons);
      if (q.kits) S.stat('kits', q.kits);
      bus.emit('order:placed');
      return yes({total: q.total, eta: DELIVERY});
    },
    buyLicense(id) {
      const p = PRODUCT[id];
      if (!p || p.crafted) return no('No such licence');
      if (state.licenses.includes(id)) return no('You already have this licence');
      if (state.level < p.license.level) return no(`Unlocks at rank ${p.license.level}`);
      if (!S.spend(p.license.cost, 'licence')) return no(`This licence costs ${fmt(p.license.cost)}`);
      state.licenses.push(id);
      S.ensurePrice(id);
      S.stat('licences');
      bus.emit('license', {product: id});
      return yes({product: id});
    },
    moduleQuote: () => ({cost: moduleCost(), level: moduleLevel(), rent: S.moduleRent(), spots: L.dockable(state)}),
    buyModule(cx, cz, kind = 'shop') {
      if (!['shop', 'storage'].includes(kind)) return no('Pick shop or storage');
      if (!L.dockable(state).some((c) => c.cx === cx && c.cz === cz)) return no(cx < 0 && !L.hasLot(state) ? 'That side is building B. Rent it first' : 'Nothing can dock there');
      if (state.level < moduleLevel()) return no(`Your next module unlocks at rank ${moduleLevel()}`);
      const cost = moduleCost();
      if (state.money < cost) return no(`A module costs ${fmt(cost)}`);
      const why = changeModules([...state.modules, {cx, cz, kind, ...(cx < 0 && L.hasLot(state) ? {b: true} : {})}]);
      if (why) return no(why);
      S.spend(cost, 'module');
      S.stat('modules');
      bus.emit('module', {cx, cz, kind});
      return yes({cost});
    },
    lotQuote: () => ({...LEASE, rent: S.moduleRent() * L.LOT.start.length, owned: L.hasLot(state), taken: L.lotTaken(state)}),
    // Building B starts as a stock room, like any back room. Each half can be turned into shop floor later.
    leaseLot() {
      if (L.hasLot(state)) return no('Building B is already yours');
      if (L.lotTaken(state)) return no('Your shop already fills that side');
      if (state.level < LEASE.level) return no(`Building B unlocks at rank ${LEASE.level}`);
      if (state.money < LEASE.cost) return no(`Building B costs ${fmt(LEASE.cost)}`);
      const why = changeModules([...state.modules, ...L.LOT.start.map(([cx, cz]) => ({cx, cz, kind: 'storage', b: true}))]);
      if (why) return no(/^Move/.test(why) ? `${why}. The new door goes there` : why);
      S.spend(LEASE.cost, 'module');
      S.stat('modules', L.LOT.start.length); S.stat('lot');
      bus.emit('module', {cx: L.LOT.start[0][0], cz: 0, kind: 'storage'});
      return yes({cost: LEASE.cost});
    },
    setModuleKind(cx, cz, kind) {
      const m = L.moduleAt(state, cx, cz);
      if (!m) return no('No module there');
      if (!['shop', 'storage'].includes(kind)) return no('Pick shop or storage');
      if (cx === 0 && cz === 0) return no('The front module has to stay a shop');
      if (m.kind === kind) return no(`It is already ${kind === 'shop' ? 'a shop' : 'a stock room'}`);
      const why = changeModules(state.modules.map((o) => (o === m ? {...o, kind} : o)));
      if (why) return no(why);
      bus.emit('module', {cx, cz, kind});
      return yes();
    },
    buyStyle(id) {
      const s = STYLE[id];
      if (!s) return no('No such style');
      if (state.stylesOwned.includes(id)) return no('You already own this style');
      if (state.level < s.level) return no(`Unlocks at rank ${s.level}`);
      if (!S.spend(s.cost, 'style')) return no(`This costs ${fmt(s.cost)}`);
      state.stylesOwned.push(id);
      return yes();
    },
    setStyle(slot, id) {
      if (!STYLE_SLOTS.includes(slot) || STYLE[id]?.slot !== slot) return no('That does not go there');
      if (!state.stylesOwned.includes(id)) return no('Buy this style first');
      state.style[slot] = id;
      S.refreshAppeal();
      S.stat('styled');
      bus.emit('style', {slot, id});
      return yes();
    },

    stockSlot(uid, slot, cartonUid, n = 1) {
      const {bad, f, c, s} = shelfAndCarton(uid, slot, cartonUid);
      if (bad) return bad;
      if (!(n >= 1)) return no('Nothing to stock');
      if (c.qty < 1) return no('This carton is empty');
      if (s?.product && s.product !== c.product && s.qty > 0) return no('That shelf holds something else');
      const cap = S.slotCap(f, slot, c.product);
      if (!cap) return no('Too big for this shelf');
      const have = s?.product === c.product ? s.qty : 0, put = Math.min(Math.floor(n), c.qty, cap - have);
      if (put < 1) return no('This shelf is full');
      if (s?.product !== c.product) f.slots[slot] = {product: c.product, qty: 0};
      c.qty -= put;
      S.slotDelta(f, slot, put);
      S.touch(`${uid}:${slot}`);
      S.ensurePrice(c.product);
      S.stat('stocked', put);
      if (!c.qty && (c.loose || c.where === 'floor')) S.removeCarton(c); else { if (c.where === 'held' && !c.loose) c.open = true; cartonChanged(c); }
      return yes({moved: put});
    },
    unstockSlot(uid, slot, cartonUid, n = 1) {
      const {bad, c, f, s} = shelfAndCarton(uid, slot, cartonUid);
      if (bad) return bad;
      if (!s?.product || s.qty < 1) return no('Nothing on this shelf');
      if (c.loose) return sim.takePacks(uid, slot);
      if (c.qty > 0 && c.product !== s.product) return no('That carton holds something else');
      const room = PRODUCT[s.product].carton - (c.product === s.product ? c.qty : 0), take = Math.min(Math.floor(n) || 0, s.qty, room);
      if (room < 1) return no('This carton is full');
      if (take < 1) return no('Nothing to take');
      if (c.product !== s.product) { c.product = s.product; c.qty = 0; }
      c.qty += take; if (c.where === 'held') c.open = true;
      S.slotDelta(f, slot, -take);
      cartonChanged(c);
      return yes({moved: take});
    },
    // One more pack off the shelf into your hand.
    takePacks(uid, slot) {
      const f = S.furn(uid), s = f?.slots[slot], c = playerCarton();
      if (!s?.product || s.qty < 1) return no('Nothing on this shelf');
      if (PRODUCT[s.product].cat !== 'pack') return no('Use a carton to take these');
      if (c && !c.loose) return no('Your hands are full');
      if (c && c.product !== s.product) return no('You are holding other packs');
      if (c && c.qty >= HANDFUL) return yes({uid: c.uid, qty: c.qty, full: true});
      const hand = c || S.addCarton({product: s.product, loose: true, where: 'held', ...(S.actor ? {who: S.actor} : {})}, f.x, f.z);
      hand.qty++; cartonChanged(hand);
      S.slotDelta(f, slot, -1);
      return yes({uid: hand.uid, qty: hand.qty});
    },
    openBox(uid, open) {
      const c = S.carton(uid);
      if (!c || c.where !== 'held' || c.by || S.elsewhere(c)) return no('You are not holding that');
      if (c.kind !== 'stock' || c.loose) return no('There is nothing to open');
      c.open = !!open; cartonChanged(c);
      return yes({open: c.open});
    },
    clearSlot(uid, slot) {
      const f = S.furn(uid), s = f?.slots[slot];
      if (!s?.product) return no('No label here');
      if (s.qty > 0) return no('Take the stock out first');
      f.slots[slot] = null;
      bus.emit('slot', {uid, slot, delta: 0});
      return yes();
    },

    pickUp(uid) {
      const c = S.carton(uid);
      if (!c) return no('That carton is gone');
      if (c.where === 'rack') return sim.fromRack(c.rack.uid, c.rack.slot);
      if (c.by) return no('Your crew is carrying that');
      if (S.elsewhere(c)) return no(OTHERS);
      if (c.where === 'held') return yes({uid});
      if (playerCarton()) return no('Your hands are full');
      cartonUp(c);
      return yes({uid});
    },
    putDown(uid, x, z, rot = 0) {
      const c = S.carton(uid);
      if (!c || c.where !== 'held' || c.by || S.elsewhere(c)) return no('You are not holding that');
      if (c.kind === 'stock' && c.qty < 1) { S.removeCarton(c); return yes({gone: true}); }
      if (c.loose) { S.stowLoose(c); return yes({stowed: true}); }
      if (!Number.isFinite(x) || !Number.isFinite(z)) return no('No room there');
      const at = S.nav.nearest(x, z, 2.5);
      if (!at) return no('No room there');
      const pile = stackAt(at.x, at.z, c);
      if (pile.length && pile.length < PAD_HIGH) { at.x = pile[0].x; at.z = pile[0].z; }
      Object.assign(c, {x: at.x, z: at.z, rot: (rot | 0) & 3, where: 'floor', rack: null}); delete c.who;
      state.cartons.push(...state.cartons.splice(state.cartons.indexOf(c), 1));      // newest on top of its pile
      cartonChanged(c);
      return yes({x: c.x, z: c.z});
    },
    toRack(uid, furnUid, slot) {
      const c = S.carton(uid), f = S.furn(furnUid);
      if (c?.loose) return no('Racks hold cartons');
      if (!f || !FURN[f.type].rackSlots[slot]) return no('That is not a rack');
      if (!c || c.by || c.where === 'rack' || S.elsewhere(c)) return no('You are not holding that');
      if (state.cartons.some((o) => o.where === 'rack' && o.rack.uid === furnUid && o.rack.slot === slot)) return no('That space is taken');
      if (c.kind === 'stock' && c.qty < 1) { S.removeCarton(c); return yes({gone: true}); }
      Object.assign(c, {x: f.x, z: f.z, where: 'rack', rack: {uid: furnUid, slot}}); delete c.who; delete c.open;
      cartonChanged(c);
      return yes();
    },
    fromRack(furnUid, slot) {
      const c = state.cartons.find((o) => o.where === 'rack' && o.rack.uid === furnUid && o.rack.slot === slot);
      if (!c) return no('Nothing stored there');
      if (playerCarton()) return no('Your hands are full');
      cartonUp(c);
      return yes({uid: c.uid});
    },
    // Empty cartons earn a little; full ones are bought back below cost.
    recycle(uid) {
      const c = S.carton(uid);
      if (!c || c.by) return no('That carton is gone');
      if (S.elsewhere(c)) return no(OTHERS);
      if (c.loose) return no('Put those back on a shelf');
      if (!state.furniture.some((f) => f.type === 'recycler')) return no('You need a recycler');
      if (loaded(c)) return no('Unpack this first. It still has stock inside');
      const back = c.kind === 'furniture' ? Math.round(FURN[c.furn].cost * SELL_BACK) : c.qty ? Math.round(S.unitCost(c.product) * c.qty * SELL_BACK) : 10;
      if (c.furn === 'counter' && !S.counters().length) return no('You need at least one counter');
      S.removeCarton(c);
      if (back) S.gain(back, 'recycle');
      return yes({refund: back});
    },

    place(cartonUid, x, z, rot) {
      const c = S.carton(cartonUid);
      if (!c || c.kind !== 'furniture' || c.by) return no('That is not a furniture kit');
      if (S.elsewhere(c)) return no(OTHERS);
      if (![0, 1, 2, 3].includes(rot) || !Number.isFinite(x) || !Number.isFinite(z)) return no('It does not fit there');
      if (c.where === 'rack') return no('Take the kit off the rack first');
      const check = L.canPlace(state, c.furn, x, z, rot);
      if (!check.ok) return no(check.reason);
      const f = S.normalise({uid: nextUid(state), type: c.furn, x, z, rot, slots: c.contents?.slots, cards: c.contents?.cards, ...(c.contents?.extra ? {extra: c.contents.extra} : {})});
      const why = S.tryLayout(() => state.furniture.push(f), () => state.furniture.splice(state.furniture.indexOf(f), 1), f.uid);
      if (why) return no(why);
      S.removeCarton(c);
      S.stat('placed');
      bus.emit('furniture:add', {uid: f.uid});
      return yes({uid: f.uid, ...S.reachNote(f)});
    },
    move(uid, x, z, rot) {
      const f = S.furn(uid);
      if (!f) return no('That is gone');
      if (![0, 1, 2, 3].includes(rot) || !Number.isFinite(x) || !Number.isFinite(z)) return no('It does not fit there');
      const busy = S.furnitureBusy(f);
      if (busy) return no(busy);
      const check = L.canPlace(state, f.type, x, z, rot, uid);
      if (!check.ok) return no(check.reason);
      const was = {x: f.x, z: f.z, rot: f.rot};
      const why = S.tryLayout(() => Object.assign(f, {x, z, rot}), () => Object.assign(f, was), uid);
      if (why) return no(why);
      for (const c of state.cartons) if (c.where === 'rack' && c.rack.uid === uid) { c.x = x; c.z = z; }
      bus.emit('furniture:move', {uid});
      return yes(S.reachNote(f));
    },
    pack(uid) {
      const f = S.furn(uid);
      if (!f) return no('That is gone');
      const busy = S.furnitureBusy(f);
      if (busy) return no(busy);
      if (state.cartons.some((c) => c.where === 'rack' && c.rack.uid === uid)) return no('Take the cartons off the rack first');
      if (f.type === 'counter' && state.phase !== 'prep' && S.counters().length < 2) return no('You need a counter while people are here');
      S.dropFurniture(f);
      const full = f.slots.some(Boolean) || f.cards.some(Boolean) || f.extra;
      const at = S.nav.nearest(f.x, f.z, 3) || padSpot();
      const c = S.addCarton({kind: 'furniture', furn: f.type, qty: 1, ...(full ? {contents: {slots: f.slots, cards: f.cards, ...(f.extra ? {extra: f.extra} : {})}} : {})}, at.x, at.z);
      return yes({uid: c.uid, carton: c.uid});
    },
    // A boxed piece goes straight back to the maker.
    kitValue: (c) => Math.round(FURN[c.furn].cost * SELL_BACK),
    sellKit(uid) {
      const c = S.carton(uid);
      if (!c || c.kind !== 'furniture' || c.by) return no('That is not a furniture kit');
      if (S.elsewhere(c)) return no(OTHERS);
      if (loaded(c)) return no('Unpack this first. It still has stock inside');
      if (c.furn === 'counter' && !S.counters().length) return no('You need at least one counter');
      const refund = sim.kitValue(c);
      S.removeCarton(c);
      S.gain(refund, 'furniture');
      return yes({refund});
    },
    sell(uid) {
      const f = S.furn(uid);
      if (!f) return no('That is gone');
      const busy = S.furnitureBusy(f);
      if (busy) return no(busy);
      if (f.type === 'counter' && S.counters().length < 2) return no('You need at least one counter');
      if (f.slots.some((s) => s?.qty > 0) || f.cards.some(Boolean) || f.extra?.queue?.length || f.extra?.out?.length || state.cartons.some((c) => c.where === 'rack' && c.rack.uid === uid)) return no('Empty it first');
      S.dropFurniture(f);
      const back = Math.round(FURN[f.type].cost * SELL_BACK);
      S.gain(back, 'furniture');
      return yes({refund: back});
    },
    // Furniture shoppers cannot walk up to, for a warning on the tablet.
    reachable() {
      const blocked = state.furniture.filter((f) => S.reachNote(f).warn).map((f) => f.uid);
      return {ok: !blocked.length, blocked};
    },
  });

  S.dropFurniture = (f) => {
    state.furniture.splice(state.furniture.indexOf(f), 1);
    S.nav.rebuild();
    S.layoutChanged();
    bus.emit('furniture:remove', {uid: f.uid});
  };
  // Standing point for a slot, card spot or machine. Null when nobody can get there.
  let spots = new Map(), spotsFor = -1;
  S.spot = (f, face = 1, lx = 0) => {
    if (spotsFor !== S.nav.version) { spots = new Map(); spotsFor = S.nav.version; }
    const id = `${f.uid}:${face}:${lx.toFixed(2)}`;
    if (spots.has(id)) return spots.get(id);
    const t = FURN[f.type], dist = t.mount === 'wall' ? t.use.z : t.size[2] / 2 + 0.45;
    const p = L.localToWorld(f, lx, face * dist), at = S.nav.nearest(p.x, p.z, 0.5);
    const v = at && {x: at.x, z: at.z};
    spots.set(id, v);
    return v;
  };
  S.reachNote = (f) => {
    const t = FURN[f.type];
    if (t.group === 'decor' || t.flat) return {};
    const ok = t.seats.length ? t.seats.some((s) => { const p = L.localToWorld(f, s.x, s.z); return (S.nav.nearest(p.x, p.z, 0.3)?.d ?? 9) < 0.2; }) : S.spot(f, 1) || t.slots.some((s) => s.face === -1) && S.spot(f, -1);
    return ok ? {} : {warn: 'Nobody can reach this from here'};
  };
  S.products = PRODUCTS; S.furnitureList = FURNITURE;
}
