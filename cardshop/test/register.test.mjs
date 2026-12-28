import test from 'node:test';
import assert from 'node:assert/strict';
import {createRegister} from '../src/core/register.js';
const make = (c) => {
  const calls = [], toasts = [], sim = {runtime: {counters: {1: c}}, scan: (u, i) => { c.items[i].scanned = true; calls.push(['scan', i]); return {ok: true}; },
    charge: (u, v) => { calls.push(['charge', v]); return v === c.total ? {ok: true} : {ok: false, reason: 'Wrong amount'}; }, giveChange: (u, v) => { calls.push(['give', v]); return v === c.changeDue ? {ok: true} : {ok: false, reason: 'Wrong change'}; }};
  const r = createRegister({sim, audio: {play() {}}, toast: (t) => toasts.push(t)}); r.open(1); r.sync();
  return {r, c, calls, toasts};
};
test('space scans, then counts exact change in the fewest chips, then hands it over', () => {
  const {r, c, calls} = make({customerId: 7, phase: 'scan', method: 'chips', items: [{}, {}], total: 1372, tendered: 2000, changeDue: 628});
  r.next(); r.next(); assert.deepEqual(calls, [['scan', 0], ['scan', 1]]);
  c.phase = 'pay'; for (let i = 0; i < 20 && calls.length < 3; i++) r.next();
  assert.deepEqual(calls[2], ['give', 628]);
});
test('card reader: digits, backspace, wrong amount kept, right amount charged', () => {
  const {r, calls, toasts} = make({customerId: 7, phase: 'pay', method: 'tap', items: [], total: 1372, changeDue: 0});
  for (const k of ['1', '3', '7', '9', 'back']) r.press(`key:${k}`);
  assert.equal(r.view().entry, 137); r.press('key:ok'); assert.equal(toasts[0], 'Wrong amount'); assert.equal(r.view().entry, 137);
  r.press('key:2'); r.press('key:ok'); assert.deepEqual(calls.at(-1), ['charge', 1372]); assert.equal(r.view().entry, 0);
});
test('chips can be taken back, exact payment needs none, a new customer clears the drawer', () => {
  const {r, c, calls} = make({customerId: 7, phase: 'pay', method: 'chips', items: [], total: 500, tendered: 500, changeDue: 0});
  r.press('chip:100'); r.press('tray'); assert.equal(r.view().givenTotal, 0);
  r.press('chip:100'); c.customerId = 8; r.sync(); assert.equal(r.view().givenTotal, 0);
  r.next(); assert.deepEqual(calls.at(-1), ['give', 0]);
});
test('one chosen chip can be taken back from the middle of the pile', () => {
  const {r} = make({customerId: 7, phase: 'pay', method: 'chips', items: [], total: 1, tendered: 1, changeDue: 700});
  r.press('chip:500'); r.press('chip:100'); r.press('chip:100'); r.press('tray:500');
  assert.deepEqual(r.view().given, [100, 100]); r.press('tray:500'); assert.equal(r.view().givenTotal, 200);
});
