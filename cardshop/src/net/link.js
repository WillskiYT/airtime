// The line between two browsers. First choice: a WebRTC data channel, introduced by the free PeerJS service, straight from
// browser to browser. When two networks refuse that, relay.js carries the same messages, sealed, through a public broker.
// The code in an invite link is the only key to a shop, so it is long and random.
import {Peer} from 'peerjs';
import {BROKERS, canRelay, relayKnock, relayRoom} from './relay.js';

const PREFIX = 'holo-harbor-1-', ABC = 'abcdefghjkmnpqrstuvwxyz23456789', LENGTH = 12, FULL = 1500000, WAIT = 20000, HEAD_START = 6000, ENOUGH = 9000;
export const newCode = () => { let s = ''; while (s.length < LENGTH) for (const b of crypto.getRandomValues(new Uint8Array(24))) if (b < ABC.length * 8 && s.length < LENGTH) s += ABC[b % ABC.length]; return s; };
// Takes a whole link, also with something behind it that a chat app put there, or just the code.
export const readCode = (text) => { const m = String(text || '').trim().toLowerCase().match(/(?:^|join(?:=|%3d))([a-z0-9]{12})(?![a-z0-9])/); return m ? m[1] : null; };
export const linkFor = (code) => `${location.origin === 'null' ? '' : location.origin}${location.pathname}#join=${code}`;

const WORDS = {
  'peer-unavailable': 'That shop is not open right now. Ask your friend for a new link.',
  'browser-incompatible': 'This browser cannot connect to other players. Try a current Chrome, Edge, Firefox or Safari.',
  network: 'The matchmaking service cannot be reached. Check your connection and try again.',
  'server-error': 'The matchmaking service is having trouble. Try again in a minute.',
  'socket-error': 'The matchmaking service cannot be reached. Check your connection and try again.',
  webrtc: 'Your two networks would not connect to each other, not even the long way round. Another network, such as a phone hotspot, may work.',
};
const explain = (e) => new Error(WORDS[e?.type] || 'The connection did not work. Try again in a moment.');

// How this browser finds out its own address from outside. The library's own list also names relays that no longer exist.
const ICE = [{urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478']}];
// Tests run their own services on this computer: ?signal=PORT introduces, ?relay=PORT is a broker, and only what is named is used.
const local = (name) => (['localhost', '127.0.0.1'].includes(location.hostname) ? new URLSearchParams(location.search).get(name) : null);
function options() {
  const port = local('signal');
  return port ? {host: 'localhost', port: +port, path: '/', secure: false, debug: 0, config: {iceServers: []}} : {debug: 0, config: {iceServers: ICE}};
}
function ways() {
  const signal = local('signal'), relay = local('relay');
  return signal || relay ? {direct: !!signal, brokers: relay ? [{url: `ws://localhost:${+relay}/`}] : []} : {direct: true, brokers: BROKERS};
}
function lineOf(conn) {
  const line = {
    onText: null, onClose: null, over: false,
    send(text) { if (!line.over && conn.open) try { conn.send(text); } catch (err) { console.error('[co-op] could not send', err); } },
    // A slow connection skips updates instead of falling further and further behind.
    get busy() { return (conn.dataChannel?.bufferedAmount || 0) > FULL || (conn.bufferSize || 0) > 60; },
    close() { if (line.over) return; line.over = true; try { conn.close(); } catch { /* already gone */ } },
  };
  const ended = () => { if (line.over) return; line.over = true; line.onClose?.(); };
  conn.on('data', (d) => { if (!line.over && typeof d === 'string') line.onText?.(d); });
  conn.on('close', ended); conn.on('error', ended);
  return line;
}
const tidy = (peer) => { const bye = () => peer.destroy(); addEventListener('pagehide', bye); peer.on('close', () => removeEventListener('pagehide', bye)); };

// close: everyone is cut off. retire: nobody new can come in, but whoever is in stays connected.
// The room can be found two ways at once, through PeerJS for a direct line and through the relay. One is enough to open it.
// `code` opens the room under a link that was sent before.
export function openRoom(onLine, onTrouble = () => {}, code = newCode()) {
  const {direct, brokers} = ways();
  let peer = null, relay = null, shut = false, tries = 0, met = false, near = false, far = false, last = null;
  const tell = () => { if (met && !shut) onTrouble(near || far ? '' : 'New friends cannot join for a moment. Reconnecting.'); };
  const meet = () => new Promise((done, fail) => {
    if (shut) return;
    let was = false;
    const again = () => { if (!shut) setTimeout(() => { if (!shut) meet().catch(() => {}); }, Math.min(30000, 2000 * 2 ** tries++)); };
    const mine = peer = new Peer(PREFIX + code, options()); tidy(mine);
    mine.on('open', () => { tries = 0; near = was = true; tell(); done(); });
    mine.on('connection', (conn) => conn.on('open', () => onLine(lineOf(conn))));
    // Losing the introduction service does not touch friends who are already in; only new ones have to wait.
    mine.on('disconnected', () => { near = false; if (!was || shut) return; tell(); setTimeout(() => { if (!shut && !mine.destroyed && mine.disconnected) mine.reconnect(); }, Math.min(30000, 1000 * 2 ** tries++)); });
    // After a refresh the service can still hold the old visit under this name for a minute, so this keeps asking.
    mine.on('error', (e) => { if (was) return; last = e; mine.destroy(); fail(e); again(); });
  });
  const starts = [];
  if (direct) starts.push(meet());
  if (canRelay() && brokers.length) starts.push(relayRoom(code, onLine, {brokers, onUp: (up) => { far = up; tell(); }}).then((r) => { relay = r; if (shut) r.close(); return r.ready; }));
  return new Promise((done, fail) => {
    const stop = () => { shut = true; peer?.destroy(); relay?.close(); }, give = () => { if (met) return; stop(); clearTimeout(late); fail(explain(last || {type: 'network'})); };
    const late = setTimeout(give, WAIT);
    Promise.any(starts).then(() => { if (shut) return; met = true; clearTimeout(late); done({code, link: linkFor(code), close: stop, retire() { shut = true; peer?.disconnect(); relay?.retire(); }}); }, give);
  });
}

function straight(code) {                                                  // a direct line through PeerJS
  const peer = new Peer(options());
  tidy(peer);
  const found = new Promise((done, fail) => {
    peer.on('error', fail);
    peer.on('open', () => {
      const conn = peer.connect(PREFIX + code, {reliable: true});
      conn.on('error', () => fail({type: 'webrtc'}));
      conn.on('open', () => { const line = lineOf(conn), close = line.close; line.close = () => { close(); setTimeout(() => peer.destroy(), 300); }; done(line); });
    });
  });
  return {found, stop: () => peer.destroy()};
}
// The direct line gets a head start. If it is not there by then, or fails, the relay is tried as well and the first one wins.
export function joinRoom(code) {
  const {direct, brokers} = ways(), relay = canRelay() && brokers.length > 0;
  return new Promise((done, fail) => {
    let over = false, a = null, b = null, why = null, head = 0;
    const stop = (e) => { if (over) return; over = true; clearTimeout(late); clearTimeout(head); a?.stop(); b?.stop(); fail(explain(e)); };
    const win = (line, other) => { if (over) return line.close(); over = true; clearTimeout(late); clearTimeout(head); other?.stop(); done(line); };
    const late = setTimeout(() => stop(why || {type: 'webrtc'}), relay ? WAIT + HEAD_START : WAIT);
    const around = () => {
      clearTimeout(head); if (b || over || !relay) return;
      b = relayKnock(code, {brokers}); b.found.then((line) => win(line, a), () => {});
      if (why) setTimeout(() => stop(why), ENOUGH);                         // nobody home on the first way: the second needs only a moment to agree
    };
    if (direct) { a = straight(code); a.found.then((line) => win(line, b), (e) => { why = e; if (!relay) stop(e); else if (b) setTimeout(() => stop(e), ENOUGH); else around(); }); }
    if (relay) head = setTimeout(around, direct ? HEAD_START : 0);
  });
}
