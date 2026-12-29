// The way round for two networks that refuse a direct line: messages pass through a public MQTT broker. The broker carries
// sealed packets only. The key and the name of the room both come from the code in the invite link, which it never sees.
//
// A packet is the friend's id (16 characters), then a sealed body: kind, flags, a running number and the content. What was
// sealed for one direction, friend or visit cannot be opened as another, so nothing old can be played back into a shop.
import {mqtt} from './mqtt.js';

// Free services meant for anyone. The first uses the ordinary web port, which strict networks leave open.
export const BROKERS = [
  {url: 'wss://public.cloud.shiftr.io/', user: 'public', pass: 'public'},
  {url: 'wss://broker.emqx.io:8084/mqtt'},
  {url: 'wss://broker.hivemq.com:8884/mqtt'},
];
const KNOCK = 1, ANSWER = 2, HERE = 3, DATA = 4, BYE = 5, PACKED = 1, MORE = 2, CHUNK = 30000, SMALL = 400, FULL = 160000, MOST = 9000000, ID = 16;
const utf = new TextEncoder(), plain = new TextDecoder(), hex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join(''), dice = (n) => crypto.getRandomValues(new Uint8Array(n));
const join = (...parts) => { const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; };
export const canRelay = () => typeof WebSocket !== 'undefined' && !!globalThis.crypto?.subtle;

async function secrets(code) {
  const base = await crypto.subtle.importKey('raw', utf.encode(code), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt: utf.encode('holo-harbor relay 1'), iterations: 150000}, base, 384));
  return {key: await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']), room: `holoharbor/${hex(bits.slice(32))}`};
}
async function seal(key, context, bytes) { const iv = dice(12); return join(iv, new Uint8Array(await crypto.subtle.encrypt({name: 'AES-GCM', iv, additionalData: utf.encode(context)}, key, bytes))); }
async function unseal(key, context, bytes) { try { return new Uint8Array(await crypto.subtle.decrypt({name: 'AES-GCM', iv: bytes.subarray(0, 12), additionalData: utf.encode(context)}, key, bytes.subarray(12))); } catch { return null; } }
const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
const canPack = typeof CompressionStream !== 'undefined';

// A broker connection that comes back by itself. up(on) tells whether it is there.
function keep(broker, topic, onMessage, up = () => {}) {
  let mq = null, over = false, tries = 0, timer = 0;
  const dial = () => { if (over) return; mqtt(broker, [topic], (t, m) => onMessage(m), () => { mq = null; up(false); again(); }).then((c) => { if (over) return c.close(); mq = c; tries = 0; up(true); }, () => { up(false); again(); }); };
  const again = () => { if (!over) timer = setTimeout(dial, Math.min(30000, 1500 * 2 ** tries++)); };
  dial();
  return {send: (t, m) => mq?.send(t, m), get waiting() { return mq?.waiting || 0; }, get up() { return !!mq; }, close() { over = true; clearTimeout(timer); mq?.close(); mq = null; }};
}

// The same shape of line as link.js makes: send(text), close(), busy, onText, onClose. Everything on it stays in order.
function lineOver({key, id, visit, mine, theirs, wire, topic, gone}) {
  const out = `${mine}:${id}:${visit}`, back = `${theirs}:${id}:${visit}`;
  let made = 0, seen = 0, parts = [], size = 0, queued = 0, sending = Promise.resolve(), taking = Promise.resolve();
  const post = (kind, flags, body) => { const head = new Uint8Array(6); head[0] = kind; head[1] = flags; new DataView(head.buffer).setUint32(2, ++made); return seal(key, out, join(head, body)).then((b) => wire.send(topic, join(utf.encode(id), b))); };
  const line = {
    onText: null, onClose: null, over: false,
    get busy() { return queued > 6 || wire.waiting > FULL; },
    send(text) {
      if (line.over) return;
      queued++;
      sending = sending.then(async () => {
        let body = utf.encode(text), flags = 0;
        if (canPack && body.length > SMALL) { body = await through(body, new CompressionStream('deflate-raw')); flags = PACKED; }
        for (let i = 0; i === 0 || i < body.length; i += CHUNK) await post(DATA, flags | (i + CHUNK < body.length ? MORE : 0), body.subarray(i, i + CHUNK));
      }).catch((err) => console.error('[co-op] could not send', err)).finally(() => { queued--; });
    },
    close() { if (line.over) return; line.over = true; sending = sending.then(() => post(BYE, 0, new Uint8Array(0))).catch(() => {}); sending.then(() => setTimeout(gone, 300)); },
    here() { sending = sending.then(() => post(HERE, 0, new Uint8Array(0))); },
    take(bytes) {
      taking = taking.then(async () => {
        const b = await unseal(key, back, bytes); if (!b || line.over) return;
        const kind = b[0], flags = b[1], n = new DataView(b.buffer, b.byteOffset).getUint32(2);
        if (n <= seen) return;                                              // seen before
        if (n !== seen + 1) { parts = []; size = 0; line.torn = true; }     // one went missing: leave out what it belonged to, the host repeats itself
        seen = n;
        if (kind === BYE) { line.over = true; line.onClose?.(); gone(); return; }
        if (kind !== DATA) return;
        parts.push(b.slice(6)); size += b.length;
        if (size > MOST) { line.close(); line.onClose?.(); return; }
        if (flags & MORE) return;
        let body = join(...parts); const torn = line.torn; parts = []; size = 0; line.torn = false;
        try { if (flags & PACKED) body = await through(body, new DecompressionStream('deflate-raw')); } catch (err) { if (!torn) console.error('[co-op] unreadable message', err); return; }
        if (!line.over) line.onText?.(plain.decode(body));
      }).catch((err) => console.error('[co-op] could not read', err));
    },
  };
  return line;
}
const bye = (fn) => { if (typeof addEventListener !== 'function') return () => {}; addEventListener('pagehide', fn); return () => removeEventListener('pagehide', fn); };

// The host's end: listens on every broker that answers. Resolves with the first one, rejects when none is there.
export async function relayRoom(code, onLine, {brokers = BROKERS, onUp = () => {}} = {}) {
  const {key, room} = await secrets(code), wires = [], lines = new Set(); let open = true;
  const status = () => onUp(wires.some((w) => w.wire.up));
  const ready = new Promise((done, fail) => {
    let down = 0;
    for (const broker of brokers) {
      const visits = new Map(); let failed = false;
      const wire = keep(broker, `${room}/h`, async (m) => {
        const id = plain.decode(m.subarray(0, ID)), body = m.subarray(ID), at = visits.get(id);
        if (!/^[0-9a-f]{16}$/.test(id)) return;
        if (at?.line) return at.line.take(body);
        if (at) {                                                            // someone we answered: do they hold the key to this visit?
          const line = at.wait || (at.wait = lineOver({key, id, visit: at.visit, mine: 'h', theirs: 'g', wire, topic: `${room}/${id}`, gone: () => { visits.delete(id); lines.delete(line); }}));
          if (await unseal(key, `g:${id}:${at.visit}`, body)) { if (!at.line) { at.line = line; clearTimeout(at.late); lines.add(line); onLine(line); } line.take(body); return; }
        }
        if (!open || visits.size > 12) return;
        const b = await unseal(key, `g:${id}`, body); if (b?.[0] !== KNOCK) return;
        let v = visits.get(id);
        if (!v) { v = {visit: hex(dice(16)), line: null}; v.late = setTimeout(() => { if (!v.line) visits.delete(id); }, 20000); visits.set(id, v); }
        wire.send(`${room}/${id}`, join(utf.encode(id), await seal(key, `h:${id}`, join(new Uint8Array([ANSWER]), utf.encode(v.visit)))));
      }, (up) => { status(); if (up) done(); else if (!failed) { failed = true; if (++down === brokers.length) fail(new Error('no relay')); } });
      wires.push({wire});
    }
    if (!brokers.length) fail(new Error('no relay'));
  });
  const shut = () => { open = false; for (const l of [...lines]) l.close(); setTimeout(() => { for (const w of wires) w.wire.close(); }, 700); }, off = bye(shut);
  ready.catch(() => {});
  return {ready, close() { off(); shut(); }, retire() { open = false; }};
}

// The friend's end: knocks on every broker and takes the first that answers. stop() gives up.
export function relayKnock(code, {brokers = BROKERS} = {}) {
  let over = false, wires = [], timer = 0;
  const stop = (but = null) => { over = true; clearInterval(timer); for (const w of wires) if (w !== but) w.close(); };
  const found = (async () => {
    const {key, room} = await secrets(code), id = hex(dice(8));
    return new Promise((done) => {
      if (over) return;
      const knock = async (w) => { if (!over && w.up) { const b = await seal(key, `g:${id}`, new Uint8Array([KNOCK])); w.send(`${room}/h`, join(utf.encode(id), b)); } };
      wires = brokers.map((broker) => {
        let line = null;
        const wire = keep(broker, `${room}/${id}`, async (m) => {
          const body = m.subarray(ID);
          if (line) return line.take(body);
          if (over) return;
          const b = await unseal(key, `h:${id}`, body); if (b?.[0] !== ANSWER || over || line) return;
          let off = () => {};
          line = lineOver({key, id, visit: plain.decode(b.subarray(1)), mine: 'g', theirs: 'h', wire, topic: `${room}/h`, gone: () => { off(); wire.close(); }});
          off = bye(() => line.close()); stop(wire); line.here(); done(line);
        }, (up) => { if (up) knock(wire); });
        return wire;
      });
      timer = setInterval(() => wires.forEach(knock), 2500);
    });
  })();
  return {found, stop: () => { if (!over) stop(); }};
}
