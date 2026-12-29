// The checkout as a physical thing: what you have keyed into the card reader or counted out of the drawer so far.
// It holds no rules. Money only moves when sim.charge or sim.giveChange says so.
import {CHIPS} from './money.js';

export function createRegister({sim, audio, toast}) {
  let uid = null, customer = null, entry = 0, given = [], taken = false;
  const counter = () => sim.runtime.counters[uid];
  const reset = () => { entry = 0; given = []; taken = false; };
  // Their card goes into the reader, or their chips into the drawer. Keying or counting straight away does it too.
  const accept = () => { if (!taken) { taken = true; audio.play(counter().method === 'tap' ? 'reader' : 'drawer'); } };
  const total = () => given.reduce((a, b) => a + b, 0);
  const settle = (r) => { if (r.pending) return r; if (r.ok) { entry = 0; given = []; } else { toast(r.reason, 'warn'); audio.play('deny'); } return r; };
  // The fewest chips that still make up what is owed, largest first.
  const nextChip = () => { const c = counter(), left = c ? c.changeDue - total() : 0; return CHIPS.find((v) => v <= left) || null; };

  const reg = {
    open(id) { uid = id; customer = null; reset(); },
    close() { uid = null; reset(); },
    // Call every frame: a new customer always starts with a clean register.
    sync() { const c = counter(); if (c && c.customerId !== customer) { customer = c.customerId; reset(); } },
    // part: 'item:N' 'key:0'..'key:9' 'key:back' 'key:ok' 'chip:VALUE' 'tray' (last chip back) 'tray:VALUE' (that chip back)
    // 'hand': take what the customer holds out, then hand over the change
    press(part) {
      const c = counter(), [kind, v] = part.split(':');
      if (!c) return null;
      if (kind === 'item' && c.phase === 'scan') return sim.scan(uid, +v);
      if (c.phase !== 'pay') return null;
      if (kind === 'hand' && !taken) { accept(); return null; }
      if (kind === 'key' || kind === 'chip') { if ((kind === 'key') !== (c.method === 'tap')) return null; accept(); }
      if (kind === 'key' && c.method === 'tap') {
        if (v === 'ok') return settle(sim.charge(uid, entry));
        const next = v === 'back' ? Math.floor(entry / 10) : entry * 10 + +v;
        if (next < 100000000) { entry = next; audio.play('key', {n: +v || 0}); }
      } else if (kind === 'chip' && c.method === 'chips') { given.push(+v); audio.play('chip', {value: +v}); }
      else if (kind === 'tray' && given.length) {
        const i = v ? given.lastIndexOf(+v) : given.length - 1;
        if (i >= 0) { given.splice(i, 1); audio.play('chip', {value: 1}); }
      }
      else if (kind === 'hand' && c.method === 'chips') return settle(sim.giveChange(uid, total()));
      return null;
    },
    // Space does the obvious next thing, so nobody has to aim at tiny keys.
    next() {
      const c = counter();
      if (!c) return null;
      if (c.phase === 'scan') { const i = c.items.findIndex((it) => !it.scanned); return i < 0 ? null : sim.scan(uid, i); }
      if (c.phase !== 'pay') return null;
      if (!taken) return reg.press('hand');
      if (c.method === 'tap') { if (entry !== c.total) { entry = c.total; audio.play('key', {n: 5}); return null; } return reg.press('key:ok'); }
      const chip = nextChip();
      return chip ? reg.press(`chip:${chip}`) : reg.press('hand');
    },
    view() {
      const c = counter();
      return c && {uid, phase: c.phase, method: c.method, items: c.items, total: c.total, tendered: c.tendered, changeDue: c.changeDue, entry, taken, given: [...given], givenTotal: total(), hint: c.phase === 'pay' && taken && c.method === 'chips' ? nextChip() : null};
    },
  };
  return reg;
}
