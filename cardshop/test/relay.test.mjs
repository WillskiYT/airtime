// The way round through a public broker, with a small broker on this computer.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {relayRoom, relayKnock} from '../src/net/relay.js';
import {reader} from '../src/net/mqtt.js';
const {createBroker} = createRequire(import.meta.url)('./broker.cjs');
const nap = (ms) => new Promise((r) => setTimeout(r, ms)), CODE = 'abcdefgh2345', until = async (f, ms = 6000) => { for (let t = 0; t < ms; t += 20) { if (f()) return true; await nap(20); } return false; };
async function meet(broker, extra = []) {
  const brokers = [...extra, {url: `ws://localhost:${broker.port}/`}], got = {host: [], friend: [], closed: []}, lines = [];
  const room = await relayRoom(CODE, (line) => { lines.push(line); line.onText = (t) => got.host.push(t); line.onClose = () => got.closed.push('host'); }, {brokers}); await room.ready;
  const knock = relayKnock(CODE, {brokers}), friend = await knock.found; friend.onText = (t) => got.friend.push(t); friend.onClose = () => got.closed.push('friend');
  assert.ok(await until(() => lines.length)); return {room, friend, host: lines[0], lines, got, brokers};
}

test('messages of any size arrive both ways, whole, in order and unreadable on the way', async () => {
  const broker = await createBroker(), {room, friend, host, got} = await meet(broker, [{url: 'ws://localhost:1/'}]);     // the first broker is down
  const noise = Array.from({length: 40000}, (_, i) => (i * 7919 % 104729).toString(36)).join(''), all = ['hello Sam', '', 'grüße ★', 'x'.repeat(200000), noise, ...Array.from({length: 30}, (_, i) => `tick ${i}`)];
  for (const t of all) { friend.send(t); host.send(t); } assert.ok(await until(() => got.host.length === all.length && got.friend.length === all.length), `${got.host.length} ${got.friend.length}`);
  assert.deepEqual(got.host, all); assert.deepEqual(got.friend, all); assert.ok(!/hello Sam|tick 1|abcdefgh2345/.test(broker.seen())); assert.equal(friend.busy, false);
  friend.close(); assert.ok(await until(() => got.closed.includes('host'))); room.close(); await nap(800); broker.close();
});
test('two friends, a retired room, and a wrong code', async () => {
  const broker = await createBroker(), {room, friend, lines, got, brokers} = await meet(broker), other = relayKnock(CODE, {brokers}); (await other.found).send('second'); assert.ok(await until(() => lines.length === 2 && got.host.includes('second')));
  const wrong = relayKnock('zzzzzzzz2345', {brokers}); let in_ = false; wrong.found.then(() => { in_ = true; }); room.retire(); const late = relayKnock(CODE, {brokers}); late.found.then(() => { in_ = true; }); await nap(1500); assert.equal(in_, false); wrong.stop(); late.stop();
  friend.send('still here'); assert.ok(await until(() => got.host.includes('still here'))); room.close(); assert.ok(await until(() => got.closed.includes('friend'))); await nap(800); broker.close();
});
test('a lost packet costs one message, a cut connection comes back, and old packets are worth nothing', async () => {
  let lose = false; const broker = await createBroker({drop: () => { const r = lose; lose = false; return r; }}), {room, friend, host, got} = await meet(broker);
  friend.send('one'); assert.ok(await until(() => got.host.length === 1)); lose = true; friend.send('two'); await nap(100); friend.send('three'); assert.ok(await until(() => got.host.length === 2)); assert.deepEqual(got.host, ['one', 'three']);
  broker.cut(); await nap(2300); friend.send('four'); assert.ok(await until(() => got.host.includes('four')), 'after the cut'); host.send('five'); assert.ok(await until(() => got.friend.includes('five')));
  room.close(); friend.close(); await nap(800); broker.close();
});
test('packets are cut out of the stream wherever the frames end', () => {
  const out = [], read = reader((k, b) => out.push([k, ...b])), all = [0x20, 2, 0, 0, 0xd0, 0, 0x30, 130, 1, ...Array(130).fill(7)];
  for (const b of all) read(new Uint8Array([b])); read(new Uint8Array(all)); assert.equal(out.length, 6); assert.deepEqual(out[0], [0x20, 0, 0]); assert.deepEqual(out[1], [0xd0]); assert.equal(out[2].length, 131); assert.deepEqual(out.slice(3), out.slice(0, 3));
});
