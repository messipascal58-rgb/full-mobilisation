// PLAYING A FRIEND. The two devices talk straight to each other. Both run the same battle; only orders are swapped.
// An order given now happens a moment later on both sides at once, so neither player ever sees a different match.
(function () {
const S = SIM, C = CFG, TURN = 2, LAG = 2, AZ = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', PRE = 'fullmob-v1-';
const VER = ((document.querySelector('script[src*="net.js"]') || {}).src || '').split('v=')[1] || 'dev';
const ICE = { iceServers: [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }, { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' }] };
const X = window.NET = { on: false, host: false, me: 0, code: '', state: 'off', mate: null, picks: ['usa', 'russia'], wait: 0, again: [false, false], ui: () => {}, note: () => {} };
let peer = null, conn = null, token = '', G = null, info = null, epoch = 0, base = 0, inbox = {}, outbox = [], hashes = {}, theirs = {}, parts = {}, pid = 0, lastHeard = 0, lostAt = 0, retry = 0, beat = 0, tryT = 0, wantId = '', syncs = 0, dead = 0;
const now = () => performance.now(), rid = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), v => AZ[v % AZ.length]).join('');
const set = (s, m) => { X.state = s; X.msg = m || ''; X.ui(); };
function lib() { return window.Peer ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'peerjs.min.js'; s.onload = ok; s.onerror = no; document.head.appendChild(s); }); }
function send(o) { if (!conn || !conn.open) return; const s = JSON.stringify(o); try { if (s.length < 12000) { conn.send(s); return; } const id = ++pid, n = Math.ceil(s.length / 12000); for (let i = 0; i < n; i++) conn.send(JSON.stringify({ t: 'part', id, i, n, s: s.slice(i * 12000, (i + 1) * 12000) })); } catch (e) { console.warn(e); } }

/* ---------- finding each other ---------- */
async function open(id) { try { await lib(); } catch (e) { set('error', 'Online play could not load. Check your internet and try again.'); return false; }
  if (peer) { const p = peer; peer = null; p.destroy(); } wantId = id; const mine = ++dead; const p = peer = new Peer(id ? PRE + id : undefined, { debug: 0, config: ICE, ...(window.PEER_OPTS || {}) });
  p.on('open', () => { if (p !== peer) return; if (X.host) { if (X.state === 'opening') set('waiting'); } else dial(); });
  p.on('connection', c => { if (p !== peer || !X.host) return c.close(); c.on('open', () => hook(c)); });
  p.on('disconnected', () => { if (p === peer && !p.destroyed) setTimeout(() => { if (p === peer && p.disconnected && !p.destroyed) try { p.reconnect(); } catch (e) {} }, 1500); });
  p.on('error', e => { if (p !== peer) return; if (e.type === 'unavailable-id') { if (X.on || X.state === 'waiting') setTimeout(() => p === peer && open(id), 4000); else { X.code = rid(5); open(X.code); } }
    else if (e.type === 'peer-unavailable') { retry++; if (X.on) return; if (retry > 40) set('error', 'No match found with that code. Ask your friend for a new link.'); else { set('joining', retry > 1 ? 'Looking for your friend. They need the game open on their screen.' : ''); setTimeout(() => p === peer && !conn && dial(), 3000); } }
    else if (e.type === 'browser-incompatible') set('error', 'This browser cannot play online. Try Safari or Chrome.'); else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) { if (!X.on && X.state !== 'lobby') { X.msg = 'Having trouble reaching the internet. Still trying…'; X.ui(); setTimeout(() => { if (p === peer && (p.destroyed || p.disconnected)) open(id); }, 3000); } } else console.warn('net', e.type, e.message); });
  return true; }
function dial() { if (!peer || peer.destroyed) return open(''); if (peer.disconnected) { try { peer.reconnect(); } catch (e) {} return; } const c = peer.connect(PRE + X.code, { reliable: true, serialization: 'raw' }); if (!c) return; c.on('open', () => hook(c)); }
function hook(c) { // a line is open
  if (X.host && conn && conn !== c && conn.open && now() - lastHeard < 4000) { c.on('data', d => { if (c === conn) return; let m = {}; try { m = JSON.parse(d); } catch (e) {} if (m.t === 'hello' && token && m.token === token) { hook2(c); got(m); } else { c.send(JSON.stringify({ t: 'full' })); setTimeout(() => c.close(), 500); } }); return; } hook2(c); }
function hook2(c) {
  const old = conn; conn = c; if (old && old !== c) try { old.close(); } catch (e) {} lastHeard = now(); retry = 0; parts = {};
  c.on('data', d => { if (c !== conn) return; lastHeard = now(); let m; try { m = JSON.parse(typeof d === 'string' ? d : new TextDecoder().decode(d)); } catch (e) { return; } if (m.t === 'part') { if (!(m.n > 0 && m.n < 400) || !(m.i >= 0 && m.i < m.n)) return; const q = parts[m.id] = parts[m.id] || { n: 0, a: [] }; if (q.a[m.i] == null) { q.a[m.i] = String(m.s); q.n++; } if (q.n === m.n) { delete parts[m.id]; try { got(JSON.parse(q.a.join(''))); } catch (e) { console.warn(e); } } } else got(m); });
  c.on('close', () => { if (c === conn) lost(); }); if (!X.host) send({ t: 'hello', v: VER, token, pick: X.picks[1] }); }
function lost() { conn = null; if (X.on) { if (!lostAt) lostAt = now(); X.ui(); } else if (X.state === 'lobby') { X.mate = null; if (X.host) set('waiting', 'Your friend left. Waiting for them to come back.'); else { set('joining', 'Lost your friend. Trying again.'); setTimeout(() => !conn && X.state === 'joining' && dial(), 2000); } } }

/* ---------- what the other side says ---------- */
const okPick = p => Object.prototype.hasOwnProperty.call(C.COUNTRIES, p);
function got(m) { switch (m.t) {
  case 'hello': if (!X.host) return; if (m.v !== VER) { send({ t: 'old', v: VER }); set(X.state, 'Your friend has a different version. Both refresh the page, then try again.'); return; }
    if (X.on || info) { if (m.token !== token && !lostAt) { send({ t: 'full' }); return; } lostAt = 0; send({ t: 'resume', info, token }); if (G && !G.over) sync(); return; }
    token = rid(16); if (okPick(m.pick)) X.picks[1] = m.pick; X.mate = { on: 1 }; send({ t: 'lobby', token, picks: X.picks, map: X.map, night: X.night }); set('lobby'); break;
  case 'lobby': if (X.host) return; token = m.token; remember(); if (okPick(m.picks[0])) X.picks[0] = m.picks[0]; X.map = C.MAPS[m.map] ? m.map : 'valley'; X.night = !!m.night; X.mate = { on: 1 }; set('lobby'); break;
  case 'pick': if (okPick(m.pick)) { X.picks[X.host ? 1 : 0] = m.pick; X.ui(); } break;
  case 'old': set('error', 'You and your friend have different versions of the game. Both refresh the page, then try again.'); break;
  case 'full': set('error', 'That match already has two players.'); break;
  case 'start': if (!X.host) begin(m.info); break;
  case 'resume': if (!X.host) { info = m.info; X.map = info.map; if (m.token) { token = m.token; remember(); } } break;
  case 'state': if (!X.host && (info || m.info)) takeState(m); break;
  case 'o': if (m.e === epoch && Number.isInteger(m.k) && Array.isArray(m.c)) { inbox[m.k] = m.c.slice(0, 60).map(S.tidy).filter(Boolean); } else if (m.e > epoch) (X.early = X.early || []).push(m); break;
  case 'h': if (m.e === epoch) { theirs[m.k] = m.h; compare(m.k); } break;
  case 'odd': if (X.host && X.on && m.e === epoch) sync(); break;
  case 'again': X.again[X.host ? 1 : 0] = true; X.ui(); if (X.host) rematch(); break;
  case 'bye': X.gone = 1; if (X.on && !G.over) { X.on = false; X.left(); } else if (!X.on && info) { X.ui(); } else if (X.state === 'lobby') lost(); break; } }
const remember = () => { try { localStorage.setItem('fm-online', JSON.stringify({ code: X.code, token, at: Date.now() })); } catch (e) {} };

/* ---------- the match ---------- */
function begin(i) { info = i; X.map = i.map; X.again = [false, false]; X.gone = 0; lostAt = 0; syncs = 0; G = X.startMatch({ map: C.MAPS[i.map] ? i.map : 'valley', night: !!i.night, seed: i.seed >>> 0, picks: i.picks.map(p => okPick(p) ? p : 'usa'), me: X.me }); X.on = true; reset(i.epoch); set('playing'); }
function reset(e) { epoch = e; base = G.tick / TURN; inbox = {}; outbox = []; hashes = {}; theirs = {}; X.wait = 0; const q = X.early || []; X.early = []; for (const m of q) got(m); }
function sync() { // the host's battle is the true one: both sides reload it so they are exactly alike
  if (!X.host || !info || !G || G.over) return; syncs++; while (G.tick % TURN) S.step(G); const text = S.save(G), e = epoch + 1; send({ t: 'state', e, info, g: text }); G = X.loadMatch(text, info, X.me); reset(e); }
function takeState(m) { if (m.info) info = m.info; G = X.loadMatch(m.g, info, X.me); X.on = true; lostAt = 0; reset(m.e); set('playing'); }
X.push = c => { const o = S.tidy(JSON.parse(JSON.stringify(c))); if (o && outbox.length < 60) outbox.push(o); };
X.ready = () => { if (!G || G.tick % TURN) return true; const k = G.tick / TURN; return k < base + LAG || !!inbox[k]; };
X.mine = {};
X.before = () => { if (G.tick % TURN) return; const k = G.tick / TURN; if (k >= base + LAG) { const a = X.mine[epoch + ':' + k] || [], b = inbox[k]; delete X.mine[epoch + ':' + k]; delete inbox[k]; const L = X.me ? [b, a] : [a, b]; L.forEach((q, p) => q.forEach(c => S.cmd(G, p, c))); }
  X.mine[epoch + ':' + (k + LAG)] = outbox; send({ t: 'o', e: epoch, k: k + LAG, c: outbox }); outbox = []; };
X.after = () => { if (G.tick % 40 === 0) { const h = hashes[G.tick] = S.hash(G); send({ t: 'h', e: epoch, k: G.tick, h }); compare(G.tick); } };
function compare(k) { if (hashes[k] == null || theirs[k] == null) return; const ok = hashes[k] === theirs[k]; delete hashes[k]; delete theirs[k]; if (!ok && syncs < 30) { console.warn('out of step at', k); if (X.host) sync(); else send({ t: 'odd', e: epoch }); } }
function rematch() { if (X.again[0] && X.again[1]) { const i = { ...info, picks: X.picks.slice(), seed: crypto.getRandomValues(new Uint32Array(1))[0], epoch: epoch + 1 }; send({ t: 'start', info: i }); begin(i); } }

/* ---------- buttons ---------- */
X.make = (map, night, pick) => { X.stop(); X.host = true; X.me = 0; X.map = map; X.night = night; X.picks = [pick, pick === 'russia' ? 'usa' : 'russia']; X.code = rid(5); set('opening'); open(X.code); };
X.join = (code, pick) => { X.stop(); X.host = false; X.me = 1; X.code = String(code).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5); X.picks = ['usa', pick]; token = ''; try { const o = JSON.parse(localStorage.getItem('fm-online')); if (o && o.code === X.code && Date.now() - o.at < 3 * 36e5) token = o.token; } catch (e) {} retry = 0; set('joining'); open(''); };
X.pick = p => { X.picks[X.me] = p; send({ t: 'pick', pick: p }); X.ui(); };
X.start = () => { if (!X.host || X.state !== 'lobby' || !conn) return; const i = { map: X.map, night: X.night ? 1 : 0, seed: crypto.getRandomValues(new Uint32Array(1))[0], picks: X.picks.slice(), epoch: epoch + 1 }; send({ t: 'start', info: i }); begin(i); };
X.wantAgain = () => { X.again[X.me] = true; send({ t: 'again' }); X.ui(); if (X.host) rematch(); };
X.stop = () => { send({ t: 'bye' }); const c = conn, p = peer; conn = peer = null; setTimeout(() => { try { c && c.close(); p && p.destroy(); } catch (e) {} }, 300); X.on = false; info = null; G = null; X.mate = null; X.gone = 0; lostAt = 0; token = ''; X.state = 'off'; X.msg = ''; X.mine = {}; X.early = []; X.again = [false, false]; };
X.link = () => location.origin + location.pathname + '?join=' + X.code;
X.lost = () => lostAt ? (now() - lostAt) / 1000 : 0;
X.over = () => { X.on = false; };
X.VER = VER;

/* ---------- keeping the line alive, also when the tab is in the background ---------- */
function pulse() { const t = now(); if (conn && t - beat > 1000) { beat = t; send({ t: 'p' }); } if (conn && (X.on || X.state === 'lobby') && t - lastHeard > 7000) { const c = conn; lost(); try { c.close(); } catch (e) {} }
  if (X.on && !conn && t - tryT > 3000) { tryT = t; if (!X.host) dial(); else if (peer && peer.disconnected && !peer.destroyed) try { peer.reconnect(); } catch (e) {} else if (!peer || peer.destroyed) open(X.code); }
  if (document.hidden && X.on && X.hidden) X.hidden(); }
try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),100)']))); w.onmessage = pulse; w.onerror = () => setInterval(pulse, 100); } catch (e) { setInterval(pulse, 100); }
let hidAt = 0; document.addEventListener('visibilitychange', () => { if (document.hidden) { hidAt = now(); return; } // phones cut the line while you are in another app: sign in again
  if (now() - hidAt > 3000 && peer && !peer.destroyed && X.state !== 'off') { const p = peer; try { if (!p.disconnected) p.disconnect(); } catch (e) {} setTimeout(() => { if (p === peer && p.disconnected && !p.destroyed) try { p.reconnect(); } catch (e) {} }, 400); } });
addEventListener('pagehide', e => { if (!e.persisted && X.state !== 'off' && X.host) send({ t: 'bye' }); });
})();
