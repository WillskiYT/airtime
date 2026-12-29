// The checkout is a real till: items, card reader and chip drawer are clicked in the shop. The interface adds one line that
// says what is needed next, so nobody is lost, and Space always does that next thing.
import {h} from './dom.js';
import {fmt, keycap} from './kit.js';

export function createCounter(env) {
  const {sim} = env;
  let uid = null;
  return {
    open(id) { uid = id; env.hud.draw(); },
    close() { uid = null; },
    get active() { return uid != null; },
    hint() {
      const c = uid != null && sim.runtime.counters[uid];
      if (!c) return null;
      const n = c.items.length, done = c.items.filter((i) => i.scanned).length, idle = c.phase === 'empty' || c.customerId == null, took = env.actions.taken();
      const text = idle ? (c.queue.length ? 'Next one is stepping up' : 'Nobody is waiting')
        : c.phase === 'scan' ? `Click each item to scan it, ${done} of ${n}`
          : !took ? (c.method === 'tap' ? 'Take their card' : 'Take their chips')
          : c.method === 'tap' ? `Key ${fmt(c.total)} into the card reader`
            : c.changeDue ? `Paid ${fmt(c.tendered)}. Hand back ${fmt(c.changeDue)}` : `Paid ${fmt(c.tendered)}, exactly right`;
      const space = idle ? null : c.phase === 'scan' ? 'Scan next' : !took ? 'Take it' : c.method === 'tap' ? 'Do it for me' : 'Count it for me';
      return h('div.hh-hint.hh-till-line.plate', {key: 'till', role: 'status'}, h('b', null, text), space && h('span.row', null, keycap('Space'), space), h('span.row', null, keycap('Esc'), 'Leave'));
    },
  };
}
