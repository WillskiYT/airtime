// Just enough MQTT 3.1.1 over a WebSocket to pass messages through a public broker: connect, subscribe, publish without receipts.
const utf = new TextEncoder(), text = (s) => { const b = utf.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
function packet(first, head, body = new Uint8Array(0)) {
  let n = head.length + body.length; const len = [];
  do { len.push((n & 127) | (n > 127 ? 128 : 0)); n >>= 7; } while (n);
  const out = new Uint8Array(1 + len.length + head.length + body.length);
  out[0] = first; out.set(len, 1); out.set(head, 1 + len.length); out.set(body, 1 + len.length + head.length);
  return out;
}
// Splits the byte stream into packets. A broker may send several in one frame, or one over several frames.
export function reader(each) {
  let rest = new Uint8Array(0);
  return (chunk) => {
    const buf = new Uint8Array(rest.length + chunk.length); buf.set(rest); buf.set(chunk, rest.length);
    let at = 0;
    for (;;) {
      let n = 0, i = at + 1, shift = 0, b = 128;
      while (i < buf.length && b & 128 && shift < 28) { b = buf[i++]; n |= (b & 127) << shift; shift += 7; }
      if (at + 1 >= buf.length || (b & 128 && shift < 28) || i + n > buf.length) break;
      each(buf[at], buf.subarray(i, i + n)); at = i + n;
    }
    rest = buf.slice(at);
  };
}
const PING = 25000, SLOW = 12000;

// Resolves once connected and listening to `topics`. onMessage(topic, bytes). onClose fires once, however the line ends.
export function mqtt({url, user = '', pass = ''}, topics, onMessage, onClose = () => {}) {
  return new Promise((done, fail) => {
    let ready = false, over = false, beat = 0, heard = Date.now();
    const ws = new WebSocket(url, 'mqtt'), end = (why) => { if (over) return; over = true; clearTimeout(late); clearInterval(beat); try { ws.close(); } catch { /* never opened */ } if (ready) onClose(); else fail(new Error(why)); };
    const late = setTimeout(() => end('no answer'), SLOW);
    ws.binaryType = 'arraybuffer';
    ws.onerror = () => end('refused'); ws.onclose = () => end('closed');
    ws.onopen = () => { const id = `hh${[...crypto.getRandomValues(new Uint8Array(10))].map((b) => (b % 36).toString(36)).join('')}`; ws.send(packet(16, [...text('MQTT'), 4, 2 | (user ? 0xc0 : 0), 0, 60, ...text(id), ...(user ? [...text(user), ...text(pass)] : [])])); };
    const read = reader((first, body) => {
      const kind = first >> 4;
      if (kind === 2) { if (body[1]) end('not allowed'); else ws.send(packet(0x82, [0, 1, ...topics.flatMap((t) => [...text(t), 0])])); }
      else if (kind === 9) {
        if (body.subarray(2).some((c) => c > 2)) return end('not allowed');
        ready = true; clearTimeout(late); beat = setInterval(() => { if (Date.now() - heard > PING * 4) end('silent'); else ws.send(new Uint8Array([0xc0, 0])); }, PING);
        done({send(topic, bytes) { if (!over && ws.readyState === 1) ws.send(packet(0x30, text(topic), bytes)); }, get waiting() { return ws.bufferedAmount; }, close() { over = true; clearInterval(beat); ws.close(); }});
      } else if (kind === 3) { const n = (body[0] << 8) | body[1], skip = first & 6 ? 2 : 0; onMessage(new TextDecoder().decode(body.subarray(2, 2 + n)), body.slice(2 + n + skip)); }
    });
    ws.onmessage = (e) => { heard = Date.now(); if (!over) read(new Uint8Array(e.data)); };
  });
}
