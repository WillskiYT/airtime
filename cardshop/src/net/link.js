// The line between two browsers: WebRTC data channels, introduced by the free PeerJS service. Game data goes straight from
// browser to browser, or encrypted through a relay when two networks refuse to talk. The code in an invite link is the only key, so it is long, random and new every time.
import {Peer} from 'peerjs';

const PREFIX = 'holo-harbor-1-', ABC = 'abcdefghjkmnpqrstuvwxyz23456789', LENGTH = 12, FULL = 1500000, WAIT = 20000;
export const newCode = () => { let s = ''; while (s.length < LENGTH) for (const b of crypto.getRandomValues(new Uint8Array(24))) if (b < ABC.length * 8 && s.length < LENGTH) s += ABC[b % ABC.length]; return s; };
// Takes a whole link or just the code.
export const readCode = (text) => { const m = String(text || '').trim().toLowerCase().match(/(?:^|join=)([a-z0-9]{12})$/); return m ? m[1] : null; };
export const linkFor = (code) => `${location.origin === 'null' ? '' : location.origin}${location.pathname}#join=${code}`;

const WORDS = {
  'peer-unavailable': 'That shop is not open right now. Ask your friend for a new link.',
  'browser-incompatible': 'This browser cannot connect to other players. Try a current Chrome, Edge, Firefox or Safari.',
  network: 'The matchmaking service cannot be reached. Check your connection and try again.',
  'server-error': 'The matchmaking service is having trouble. Try again in a minute.',
  'socket-error': 'The matchmaking service cannot be reached. Check your connection and try again.',
  webrtc: 'Your two networks would not connect to each other. Another network, such as a phone hotspot, may work.',
};
const explain = (e) => new Error(WORDS[e?.type] || 'The connection did not work. Try again in a moment.');

// Tests run their own introduction service on this computer.
function options() {
  const port = ['localhost', '127.0.0.1'].includes(location.hostname) && new URLSearchParams(location.search).get('signal');
  return port ? {host: 'localhost', port: +port, path: '/', secure: false, debug: 0, config: {iceServers: []}} : {debug: 0};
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
export function openRoom(onLine, onTrouble = () => {}) {
  return new Promise((done, fail) => {
    const code = newCode(), peer = new Peer(PREFIX + code, options());
    let open = false, shut = false, tries = 0;
    const late = setTimeout(() => { if (!open) { peer.destroy(); fail(explain({type: 'network'})); } }, WAIT);
    tidy(peer);
    peer.on('open', () => { tries = 0; onTrouble(''); if (open) return; open = true; clearTimeout(late); done({code, link: linkFor(code), close() { shut = true; peer.destroy(); }, retire() { shut = true; peer.disconnect(); }}); });
    peer.on('connection', (conn) => conn.on('open', () => onLine(lineOf(conn))));
    // Losing the introduction service does not touch friends who are already in; only new ones have to wait.
    peer.on('disconnected', () => { if (!open || shut) return; onTrouble('New friends cannot join for a moment. Reconnecting.'); setTimeout(() => { if (!shut && !peer.destroyed && peer.disconnected) peer.reconnect(); }, Math.min(30000, 1000 * 2 ** tries++)); });
    peer.on('error', (e) => { if (!open) { clearTimeout(late); peer.destroy(); fail(explain(e)); } });
  });
}
export function joinRoom(code) {
  return new Promise((done, fail) => {
    const peer = new Peer(options());
    let over = false;
    const stop = (e) => { if (over) return; over = true; clearTimeout(late); peer.destroy(); fail(explain(e)); };
    const late = setTimeout(() => stop({type: 'webrtc'}), WAIT);
    tidy(peer);
    peer.on('error', stop);
    peer.on('open', () => {
      const conn = peer.connect(PREFIX + code, {reliable: true});
      conn.on('error', () => stop({type: 'webrtc'}));
      conn.on('open', () => {
        if (over) return;
        over = true; clearTimeout(late);
        const line = lineOf(conn), close = line.close;
        line.close = () => { close(); setTimeout(() => peer.destroy(), 300); };
        done(line);
      });
    });
  });
}
