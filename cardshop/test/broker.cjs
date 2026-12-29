// A tiny MQTT broker on this computer for the relay tests. It hands on every message like the public ones do: whole, without receipts, and nothing over 64 KB.
const {WebSocketServer} = require('ws');
exports.createBroker = ({drop = () => false} = {}) => new Promise((done) => {
  const subs = new Map(), log = []; let passed = 0;
  const server = new WebSocketServer({port: 0, host: 'localhost', handleProtocols: () => 'mqtt'}, () => done({port: server.address().port, passed: () => passed, seen: () => Buffer.concat(log).toString('latin1'), cut() { for (const c of server.clients) c.terminate(); }, close: () => { for (const c of server.clients) c.terminate(); server.close(); }}));
  server.on('connection', (ws) => {
    subs.set(ws, new Set()); ws.on('close', () => subs.delete(ws)); ws.on('error', () => {});
    ws.on('message', (d) => {
      const kind = d[0] >> 4; let i = 1, n = 0, s = 0, b; do { b = d[i++]; n |= (b & 127) << s; s += 7; } while (b & 128);
      const body = d.subarray(i, i + n), str = (at) => body.subarray(at + 2, at + 2 + body.readUInt16BE(at)).toString();
      if (kind === 1) ws.send(Buffer.from([0x20, 2, 0, 0]));
      else if (kind === 8) { subs.get(ws)?.add(str(2)); ws.send(Buffer.from([0x90, 3, body[0], body[1], 0])); }
      else if (kind === 12) ws.send(Buffer.from([0xd0, 0]));
      else if (kind === 3) { log.push(Buffer.from(d)); if (d.length > 65000) return ws.terminate(); passed++; if (drop(passed, d)) return; const topic = str(0); for (const [to, set] of subs) if (set.has(topic)) to.send(d); }
    });
  });
});
