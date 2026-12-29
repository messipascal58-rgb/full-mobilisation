// GAME RULES. No graphics here. Every player action is a command run on a fixed clock,
// so the same commands always give the same match (this is what online play needs).
(function (root) {
const C = typeof module !== 'undefined' ? require('./data.js') : root.CFG;
const { N, TPS, UNITS, BLDS, RES, COUNTRIES, VS, RESEARCH } = C;
const GROUND = 0, WATER = 1, BRIDGE = 2, FOREST = 3, RUIN = 4, CRAG = 5;
const cover = t => t === FOREST || t === RUIN, way = u => u.cls === 'veh' ? 1 : UNITS[u.type].jump ? 2 : 0;   // how a unit moves: 0 on foot, 1 vehicle, 2 jumps
const DX = [1, -1, 0, 0, 1, 1, -1, -1], DY = [0, 0, 1, -1, 1, -1, 1, -1];
const hyp = (x, y) => Math.sqrt(x * x + y * y);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const inMap = (x, y) => x >= 0 && y >= 0 && x < N && y < N;

function rnd(G) { G.rs = (G.rs * 1664525 + 1013904223) >>> 0; return G.rs / 4294967296; }

/* ---------- map (mirrored, so it is fair) ---------- */
if (typeof module !== 'undefined') require('./maps.js');
const FORD = 6, OUT = 7; let MAP = C.buildMap('valley');
const useMap = id => MAP = C.buildMap(id), mir = v => N - 1 - v, riverD = (x, y) => MAP.water(x, y);
function hillAt(x, y) {
  let h = 0;
  for (const [a, b, r] of MAP.hills) for (const [cx, cy] of [[a, b], [mir(a), mir(b)]]) {
    const d = hyp(x - cx, y - cy) / r; if (d < 1) { const k = 1 - d * d; h = Math.max(h, k * k * (3 - 2 * k)); }
  }
  return h;
}
function makeTerrain() {
  const t = new Uint8Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, d = riverD(x, y); if (x < MAP.lo || y < MAP.lo || x >= MAP.hi || y >= MAP.hi) { t[i] = OUT; continue; }
    if (MAP.mountK(x, y) > .3 && d > 2.7) { t[i] = CRAG; continue; }
    if (MAP.blocks) { const has = L => L.some(q => x >= q.x && y >= q.y && x < q.x + q.w && y < q.y + q.h); if (has(MAP.blocks)) { t[i] = CRAG; continue; } if (has(MAP.lots)) { t[i] = RUIN; continue; } }
    if (d < 2.7) { const c = MAP.span(x, y); t[i] = c ? (c.ford ? FORD : BRIDGE) : WATER; continue; }
    for (const [a, b, r] of MAP.forest) for (const [cx, cy] of [[a, b], [mir(a), mir(b)]])
      if (hyp(x - cx, y - cy) < r && d > 4) t[i] = FOREST;
    for (const [L, v] of [[MAP.ruins, RUIN], [MAP.crags, CRAG]]) for (const [a, b, r] of L) for (const [cx, cy] of [[a, b], [mir(a), mir(b)]]) if (hyp(x - cx, y - cy) < r && d > 3.6) t[i] = v;
  }
  return t;
}

/* ---------- set up ---------- */
function create(opt) {
  useMap(opt.map || 'valley'); const G = { map: MAP.id, lo: MAP.lo, hi: MAP.hi, tick: 0, rs: (opt.seed || 7) >>> 0, nid: 1, ter: makeTerrain(), hill: new Uint8Array(N * N), occ: new Uint8Array(N * N), occId: new Int32Array(N * N),
    ver: 1, fields: new Map(), units: [], blds: [], nodes: [], byId: new Map(), shots: [], strikes: [], mines: [], burnt: [], heat: {}, queue: [], ev: [], players: [], over: null };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (hillAt(x, y) > .45) G.hill[y * N + x] = 1;
  opt.players.forEach((o, p) => {
    const c = COUNTRIES[o.country], m = k => 1 + (c[k] - 3) * C.PER_POINT[k];
    G.players.push({ id: p, country: o.country, c, ai: o.ai || null, res: { ...C.START }, age: 1, up: { weapons: 0, armour: 0, gather: 0, train: 0, forts: 0 },
      mul: { power: m('power'), armour: m('armour'), speed: m('speed'), economy: m('economy') }, pop: 0, make: 0, use: 0, low: false,
      vis: new Uint8Array(N * N), exp: new Uint8Array(N * N), charge: 0, ready: false, has: {}, resch: {},
      stats: { gathered: 0, trained: 0, lost: 0, killed: 0, built: 0, razed: 0 }, lastHit: -999, mem: {} });
  });
  MAP.nodes.forEach(([k, x, y]) => { addNode(G, k, x, y); addNode(G, k, N - 2 - x, N - 2 - y); });
  G.players.forEach((P, p) => {
    const [hx, hy] = MAP.hq, bx = p ? mir(hx) - 3 : hx, by = p ? mir(hy) - 3 : hy;
    const hq = addBld(G, p, 'hq', bx, by, true);
    P.home = { x: hq.cx, y: hq.cy }; vision(G);
    for (let i = 0; i < 6; i++) { const u = addUnit(G, p, 'worker', hq.cx + (p ? -1 : 1) * (i - 2.5) * .8, hq.cy + (p ? 3 : -3)); autoGather(G, u, ['food', 'steel', 'food', 'steel', 'food', 'oil'][i]); }
    addUnit(G, p, 'rifle', hq.cx + (p ? -3 : 3), hq.cy + (p ? 2 : -2)); addUnit(G, p, 'rifle', hq.cx + (p ? -4 : 4), hq.cy + (p ? 2 : -2));
  });
  G.posts = findPosts(G); tally(G); vision(G);
  return G;
}
/* strongholds: one in the middle when there is room, and a mirrored pair out on the flanks */
function findPosts(G) {
  const mid = N / 2, sz = MAP.hi - MAP.lo, [A, B] = G.players.map(P => P.home), L = [];
  const open = (x, y, r) => { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (i * i + j * j > r * r + 1) continue; const c = cellOf(x + i, y + j), t = G.ter[c]; if (x + i < MAP.lo + 2 || y + j < MAP.lo + 2 || x + i > MAP.hi - 2 || y + j > MAP.hi - 2 || G.occ[c] || t !== GROUND && t !== RUIN && t !== BRIDGE) return false; } return true; };
  if (open(mid, mid, 2)) L.push([mid, mid]);
  const side = (ax, ay) => { let best = null, bs = 1e9; for (let y = Math.ceil(MAP.lo) + 3; y < MAP.hi - 3; y++) for (let x = Math.ceil(MAP.lo) + 3; x < MAP.hi - 3; x++) { const X = x + .5, Y = y + .5, a = hyp(X - A.x, Y - A.y), b = hyp(X - B.x, Y - B.y), s = hyp(X - ax, Y - ay) + Math.abs(a - b) * .8; if (s >= bs || L.some(p => hyp(p[0] - X, p[1] - Y) < 14) || hyp(X - mid, Y - mid) < 9 || !open(X, Y, 2) || G.nodes.some(n => hyp(n.cx - X, n.cy - Y) < 3.6)) continue; bs = s; best = [X, Y]; } if (best) { L.push(best); L.push([N - best[0], N - best[1]]); } };
  side(MAP.lo + sz * .24, MAP.lo + sz * .24); if (L.length < 3) side(MAP.lo + sz * .38, MAP.lo + sz * .38);
  return L.map(([x, y]) => ({ x, y, own: -1, by: -1, prog: 0 }));
}
const postLead = G => G.posts.reduce((n, s) => n + (s.own === 0 ? 1 : s.own === 1 ? -1 : 0), 0);
function stepPosts(G) {
  const Q = C.POST; if (pushed(G) > 0 && G.tick % 10 === 0) { const d = postLead(G); if (!d && pushed(G) > 7) for (const b of G.blds) if (b.type === 'hq') { b.hp -= b.max * Q.crumble * .6; b.hitT = G.tick; } if (d) { const b = G.blds.find(b => b.type === 'hq' && b.p === (d > 0 ? 1 : 0)); if (b) { b.hp -= b.max * Q.crumble * (1 + .5 * (Math.abs(d) - 1)); b.hitT = G.tick; } } }
  for (const s of G.posts) { if (G.tick % 5 === 0) { const n = [0, 0]; for (const u of G.units) if (u.hp > 0 && u.cls !== 'air' && UNITS[u.type].range && hyp(u.x - s.x, u.y - s.y) < Q.r) n[u.p]++;
      const w = n[0] && !n[1] ? 0 : n[1] && !n[0] ? 1 : -1; if (n[0] && n[1]) { /* fighting over it: nothing moves */ } else if (w < 0 || w === s.own) s.prog = Math.max(0, s.prog - .5 / Q.time); else { if (s.by !== w) { s.by = w; s.prog = 0; } s.prog += .5 / Q.time; if (s.prog >= 1) { const was = s.own; s.own = w; s.prog = 0; s.by = -1; G.ev.push({ t: 'post', p: w, was, x: s.x, y: s.y }); } } }
    if (s.own >= 0 && G.tick % 10 === 0) { const P = G.players[s.own]; for (const k in Q.give) { P.res[k] += Q.give[k]; P.stats.gathered += Q.give[k]; } } }
}
function addNode(G, kind, x, y) {
  const n = { id: G.nid++, k: 'n', kind, x, y, s: 2, cx: x + 1, cy: y + 1, amt: C.NODE[kind], max: C.NODE[kind] };
  G.nodes.push(n); G.byId.set(n.id, n); mark(G, n, 1);
}
function mark(G, b, v) {
  for (let j = 0; j < b.s; j++) for (let i = 0; i < b.s; i++) { const c = (b.y + j) * N + b.x + i; G.occ[c] = v; G.occId[c] = v ? b.id : 0; }
  G.ver++;
}
function addBld(G, p, type, x, y, done) {
  const d = BLDS[type], P = G.players[p], max = Math.round(d.hp * (1 + (P.mul.armour - 1) * .5));
  const b = { id: G.nid++, k: 'b', p, type, x, y, s: d.size, cx: x + d.size / 2, cy: y + d.size / 2, max, hp: done ? max : max * .1, prog: done ? 1 : 0, done: !!done,
    q: [], in: [], rs: null, rally: null, cd: 0, ta: p ? 2.3 : -.8, dis: 0, cls: 'bld', seen: [p === 0, p === 1], born: G.tick };
  G.blds.push(b); G.byId.set(b.id, b); mark(G, b, OCC[type] ? OCC[type] + p : 1);
  G.ev.push({ t: 'placed', id: b.id, p }); return b;
}
function unitMax(P, type) { return Math.round(UNITS[type].hp * P.mul.armour * (1 + .1 * P.up.armour)); }
function earn(G, u, e) { // a kill is worth more for bigger targets, and bigger units need more
  const d = UNITS[u.type]; if (!d || !d.range || d.wt === 'hack' && 0) return; u.kills = (u.kills | 0) + 1; u.xp = (u.xp || 0) + (e.k === 'b' ? (e.type === 'wall' ? 0 : 2) : e.type === 'worker' ? .5 : Math.max(.5, UNITS[e.type].pop * (e.cls === 'inf' ? 1 : 1.3)));
  const K = C.RANKS.points, r = u.rank | 0; if (r < 3 && u.xp >= K[r + 1] * Math.max(1, d.pop)) { u.rank = r + 1; const m = Math.round(u.max * (1 + C.RANKS.bonus * (r + 1)) / (1 + C.RANKS.bonus * r)); u.hp = Math.min(m, u.hp + m * .25); u.max = m; G.ev.push({ t: 'rank', id: u.id, p: u.p, x: u.x, y: u.y, r: u.rank, ty: u.type }); }
}
function stepMedic(G, u) { // returns true while busy healing
  const d = UNITS[u.type]; let t = u.heal ? G.byId.get(u.heal) : null; if (t && (t.hp <= 0 || t.hp >= t.max || hyp(t.x - u.x, t.y - u.y) > 10)) t = null;
  if (!t && (G.tick + u.id) % 4 === 0) { let bs = 0; for (const v of G.units) if (v.p === u.p && v !== u && v.cls === (d.heals || 'inf') && v.hp < v.max * .97) { const L = hyp(v.x - u.x, v.y - u.y); if (L > 7.5) continue; const s = (1 - v.hp / v.max) * 10 - L * .5 + 6; if (s > bs) { bs = s; t = v; } } }
  u.heal = t ? t.id : 0; if (!t) return false;
  const L = hyp(t.x - u.x, t.y - u.y); if (L < 2.4 + t.r) { u.work = 1; u.a = turn(u.a, C.atan2(t.y - u.y, t.x - u.x), .6); t.hp = Math.min(t.max, t.hp + d.heal / TPS); t.fix = G.tick; } else goTo(G, u, t.x, t.y, null, 2 + t.r * .6); return true;
}
function addUnit(G, p, type, x, y) {
  const d = UNITS[type], P = G.players[p], max = unitMax(P, type), a = p ? 2.3 : -.8;
  const u = { id: G.nid++, k: 'u', p, type, cls: d.cls, x, y, px: x, py: y, a, ta: a, r: d.r, hp: max, max, o: { t: 'idle' }, hx: x, hy: y, tgt: 0, cd: 0, dis: 0,
    wx: x, wy: y, wt: 0, sx: x, sy: y, stuck: 0, carry: 0, ck: null, lastRes: null, mv: 0, fired: -99, rev: 0, n: G.nid % 10 };
  G.units.push(u); G.byId.set(u.id, u); if (d.cls !== 'air') eject(G, u);
  return u;
}

/* ---------- path finding: one shared "flow field" per destination ---------- */
// what stands on a tile: 1 solid, then pairs for each side: 2-3 wall, 4-5 tank trap, 6-7 wire, 8-9 sandbags
const OCC = { wall: 2, trap: 4, wire: 6, sand: 8 }, foeWire = (G, c, p) => (G.occ[c] === 6 || G.occ[c] === 7) && (G.occ[c] & 1) !== p;
function passable(G, c, veh, p) {
  const t = G.ter[c]; if (t === OUT) return false; if (veh !== 2 && (t === WATER || t === CRAG) || (veh === 1 && cover(t))) return false;
  const o = G.occ[c]; return o === 0 || o >= 6 || (o > 1 && ((o & 1) === p || veh === 2 || (o >= 4 && veh !== 1)));   // own obstacles never block you
}
const cellOf = (x, y) => clamp(y | 0, 0, N - 1) * N + clamp(x | 0, 0, N - 1);
function nearestFree(G, x, y, veh, p) {
  const cx = clamp(x | 0, 0, N - 1), cy = clamp(y | 0, 0, N - 1);
  if (passable(G, cy * N + cx, veh, p)) return cy * N + cx;
  for (let r = 1; r < 24; r++) { let best = -1, bd = 1e9;
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
      const a = cx + i, b = cy + j; if (!inMap(a, b) || !passable(G, b * N + a, veh, p)) continue;
      const d = (a + .5 - x) * (a + .5 - x) + (b + .5 - y) * (b + .5 - y); if (d < bd) { bd = d; best = b * N + a; } }
    if (best >= 0) return best; }
  return cy * N + cx;
}
function eject(G, u) {
  const veh = way(u), c = cellOf(u.x, u.y);
  if (passable(G, c, veh, u.p)) return;
  const f = nearestFree(G, u.x, u.y, veh, u.p); u.x = (f % N) + .5; u.y = ((f / N) | 0) + .5;
}
function field(G, target, veh, p) {   // target: cell number or an entity with a footprint
  const key = (typeof target === 'number' ? 'c' + target : 'e' + target.id) + 'ivj'[veh] + p;
  let f = G.fields.get(key); if (f && f.ver === G.ver) return f.d;
  if (G.fields.size > 160) { let k = 0; for (const x of G.fields.keys()) { G.fields.delete(x); if (++k > 60) break; } }
  const D = f ? f.d : new Int32Array(N * N); D.fill(1e6);
  const B = []; for (let i = 0; i < 128; i++) B.push([]);
  let left = 0;
  const seed = c => { D[c] = 0; B[0].push(c); left++; };
  if (typeof target === 'number') seed(target);
  else for (let j = 0; j < target.s; j++) for (let i = 0; i < target.s; i++) seed((target.y + j) * N + target.x + i);
  
  for (let d = 0; left > 0; d++) { const b = B[d & 127];
    while (b.length) { const c = b.pop(); left--; if (D[c] !== d) continue;
      const x = c % N, y = (c / N) | 0;
      for (let k = 0; k < 8; k++) { const a = x + DX[k], q = y + DY[k]; if (!inMap(a, q)) continue;
        const e = q * N + a; let w = k < 4 ? 10 : 14;
        if (!passable(G, e, veh, p)) { if (G.occ[e] >= 2 && G.ter[e] !== WATER && G.ter[e] !== CRAG && G.ter[e] !== OUT) w += 90; else continue; }
        if (k > 3 && (!passable(G, y * N + a, veh, p) || !passable(G, q * N + x, veh, p))) continue;
        if (veh === 0 && foeWire(G, e, p)) w += 40;
        if (d + w < D[e]) { D[e] = d + w; B[(d + w) & 127].push(e); left++; } } } }
  G.fields.set(key, { ver: G.ver, d: D }); return D;
}
function clear(G, x0, y0, x1, y1, veh, p) {   // straight line free of obstacles?
  const dx = x1 - x0, dy = y1 - y0, L = hyp(dx, dy), n = Math.ceil(L * 2.5); if (!n) return true;
  const ox = -dy / L * (veh === 1 ? .45 : .25), oy = dx / L * (veh === 1 ? .45 : .25);
  for (let i = 1; i <= n; i++) { const x = x0 + dx * i / n, y = y0 + dy * i / n;
    if ((veh === 0 && foeWire(G, cellOf(x, y), p)) || !passable(G, cellOf(x + ox, y + oy), veh, p) || !passable(G, cellOf(x - ox, y - oy), veh, p)) return false; }
  return true;
}

/* move a unit one step toward a point or entity. returns true once there */
function goTo(G, u, tx, ty, target, near, cap) {
  const d = UNITS[u.type], P = G.players[u.p], veh = way(u);
  const ddx = tx - u.x, ddy = ty - u.y, dist = hyp(ddx, ddy);
  if (dist <= near || (!target && u.bmp >= G.tick - 1 && dist < 5 && near < 1 && u.o.t !== 'gather')) { u.stuck = 0; return true; }
  let sp = Math.min(d.speed, cap || 99) * P.mul.speed / TPS;
  if (u.cls === 'air') { steer(u, ddx / dist, ddy / dist, Math.min(sp, dist), .25); return false; }
  if (cover(G.ter[cellOf(u.x, u.y)])) sp *= .75; if (G.ter[cellOf(u.x, u.y)] === FORD && u.cls !== 'air') sp *= .6; if (u.slow > G.tick) sp *= .5;
  if (G.tick >= u.wt || hyp(u.wx - u.x, u.wy - u.y) < .3) {
    u.wt = G.tick + 5 + (u.id & 1);
    const goal = target && target.s ? target : nearestFree(G, tx, ty, veh, u.p);
    if (!(target && target.s) && passable(G, cellOf(tx, ty), veh, u.p) && clear(G, u.x, u.y, tx, ty, veh, u.p)) { u.wx = tx; u.wy = ty; u.last = 1; }
    else {
      const F = field(G, goal, veh, u.p); let c = cellOf(u.x, u.y); u.last = 0;
      if (F[c] >= 1e6) { u.wx = tx; u.wy = ty; if (++u.lostT > 4) { u.lostT = 0; return true; } u.lostT = u.lostT || 1; }
      else { u.lostT = 0;
        if (F[c] <= 4 && !(target && target.s)) { return true; }
        let bx = u.wx, by = u.wy, first = true;
        for (let s = 0; s < 9; s++) { let bd = F[c], bc = -1; const x = c % N, y = (c / N) | 0;
          for (let k = 0; k < 8; k++) { const a = x + DX[k], b = y + DY[k]; if (!inMap(a, b)) continue; const e = b * N + a; if (F[e] >= bd) continue;
            if (k > 3 && (!passable(G, y * N + a, veh, u.p) || !passable(G, b * N + x, veh, u.p))) continue; bd = F[e]; bc = e; }
          if (bc < 0) break;
          if (!passable(G, bc, veh, u.p)) { if (s < 3) u.wall = G.occId[bc]; break; }
          const nx = (bc % N) + .5, ny = ((bc / N) | 0) + .5;
          if (first || clear(G, u.x, u.y, nx, ny, veh, u.p)) { bx = nx; by = ny; first = false; } else break;
          c = bc; if (F[c] === 0) break; }
        u.wx = bx; u.wy = by; } }
  }
  let mx = u.wx - u.x, my = u.wy - u.y, ml = hyp(mx, my) || 1;
  steer(u, mx / ml, my / ml, Math.min(sp, ml), veh === 1 ? .32 : 1);
  if ((G.tick + u.id) % 10 === 0) {
    if (hyp(u.x - u.sx, u.y - u.sy) < sp * 2.2) { u.stuck++; u.wt = 0;
      if (u.stuck > 1 && dist < near + 2.5 + (cap ? 1.5 : 0)) { u.stuck = 0; u.sx = u.x; u.sy = u.y; return true; }
      if (u.stuck > 2) { const c = nearestFree(G, u.x + (rnd(G) - .5) * 4, u.y + (rnd(G) - .5) * 4, veh, u.p); u.wx = (c % N) + .5; u.wy = ((c / N) | 0) + .5; u.wt = G.tick + 7; }
    } else u.stuck = 0;
    u.sx = u.x; u.sy = u.y;
  }
  return false;
}
function turn(a, b, max) { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return a + clamp(d, -max, max); }
function steer(u, dx, dy, sp, rate) {
  const want = C.atan2(dy, dx); u.a = turn(u.a, want, rate);
  if (rate < 1) { const al = C.cos(want - u.a); sp *= u.cls === 'air' ? Math.max(.5, al) : Math.max(0, al * al * al); }
  u.vx = dx * sp; u.vy = dy * sp; u.mv = 1;
}

/* ---------- commands ---------- */
const afford = (P, c) => RES.every(k => (c[k] || 0) <= P.res[k]);
const pay = (P, c, s = 1) => RES.forEach(k => { P.res[k] -= (c[k] || 0) * s; });
function lockReason(G, p, kind, type, rush) {   // plain-English reason, or '' if available
  const P = G.players[p];
  if (kind === 'b') { const d = BLDS[type];
    if (d.age > P.age) return 'Needs ' + C.AGES[d.age] + ' age';
    if (d.needs && !P.has[d.needs]) return 'Needs a ' + BLDS[d.needs].name.toLowerCase();
    if (d.max && G.blds.filter(b => b.p === p && b.type === type).length >= d.max) return 'Limit reached';
    return lack(P, d.cost); }
  if (kind === 'u') { const d = UNITS[type];
    if (d.age > P.age) return 'Needs ' + C.AGES[d.age] + ' age';
    if (!makers(G, p, type).length) return 'Needs ' + (d.from === 'airfield' ? 'an ' : 'a ') + BLDS[d.from].name.toLowerCase();
    if (d.max && G.units.filter(u => u.p === p && u.type === type).length + G.blds.reduce((n, b) => n + (b.p === p ? b.q.filter(q => q.type === type).length : 0), 0) >= d.max) return 'Limit reached';
    if (P.pop + d.pop > popCap(P)) return 'Army is full';
    return lack(P, d.cost, rush ? C.RUSH.cost : 1); }
  const r = RESEARCH[type];
  if (type === 'age2' && P.age > 1 || type === 'age3' && P.age > 2 || (r.max && P.up[type] >= r.max)) return 'Done';
  if (type === 'age3' && P.age < 2) return 'Needs Modern age';
  if (P.resch[type]) return 'In progress';
  if (!P.has[r.at]) return 'Needs a ' + BLDS[r.at].name.toLowerCase();
  if (r.needs && !P.has[r.needs]) return 'Needs a ' + BLDS[r.needs].name.toLowerCase();
  if (!G.blds.some(b => b.p === p && b.type === r.at && b.done && !b.rs)) return BLDS[r.at].name + ' is busy';
  return lack(P, r.cost);
}
// how far defences have come: one step for each new age, one more from research
const fortLv = P => Math.min(3, P.age - 1 + Math.min(1, P.up.forts | 0));
const popCap = P => C.POP[P.age] + C.POP_UP * (P.has.camp | 0);
function lack(P, cost, m = 1) { for (const k of RES) if ((cost[k] || 0) * m > P.res[k]) return 'Not enough ' + k; return ''; }
function researchCost(P, k) { return RESEARCH[k].cost; }
function makers(G, p, type) { const f = UNITS[type].from; return G.blds.filter(b => b.p === p && b.done && (b.type === f || (f === 'factory' && b.type === 'mega'))); }
function canPlace(G, p, type, x, y) {
  const d = BLDS[type], P = G.players[p]; if (x < 1 || y < 1 || x + d.size > N - 1 || y + d.size > N - 1) return false;
  for (let j = 0; j < d.size; j++) for (let i = 0; i < d.size; i++) { const c = (y + j) * N + x + i; if (G.ter[c] !== GROUND || G.occ[c] || !P.exp[c]) return false; }
  const cx = x + d.size / 2, cy = y + d.size / 2; if (G.posts.some(s => hyp(s.x - cx, s.y - cy) < 1.4 + d.size / 2)) return false;
  if (type === 'depot') return true;
  return G.blds.some(b => b.p === p && !BLDS[b.type].line && !BLDS[b.type].mines && hyp(b.cx - cx, b.cy - cy) < 13);
}
function cmd(G, p, c) { G.queue.push([p, c]); }
function setOrder(u, o) { u.o = o; u.al = null; u.tgt = 0; u.wt = 0; u.stuck = 0; u.wall = 0; u.pass = null; u.lostT = 0; }
function exec(G, p, c) {
  const P = G.players[p], mine = (c.ids || []).map(i => G.byId.get(i)).filter(u => u && u.k === 'u' && u.p === p && u.hp > 0);
  switch (c.t) {
    case 'move': case 'amove': case 'patrol': {
      if (!mine.length) break;
      let mx = 0, my = 0; mine.forEach(u => { mx += u.x; my += u.y; }); mx /= mine.length; my /= mine.length;
      let fx = c.x - mx, fy = c.y - my; const L = hyp(fx, fy) || 1; fx /= L; fy /= L;
      const rank = u => u.cls === 'air' ? 3 : UNITS[u.type].heal ? 2 : UNITS[u.type].range > 9 ? 2 : u.cls === 'veh' ? 0 : 1;
      const list = mine.slice().sort((a, b) => rank(a) - rank(b) || (a.x * -fy + a.y * fx) - (b.x * -fy + b.y * fx) || a.id - b.id);
      const w = Math.ceil(Math.sqrt(list.length * 1.8)), gap = Math.max(...list.map(u => u.r)) * 2 + .35;
      const slow = Math.min(...list.map(u => UNITS[u.type].speed));
      list.forEach((u, i) => { const row = (i / w) | 0, inRow = Math.min(w, list.length - row * w), sx = ((i % w) - (inRow - 1) / 2) * gap, sy = -row * gap;
        let x = clamp(c.x - fy * sx + fx * sy, G.lo + .5, G.hi - .5), y = clamp(c.y + fx * sx + fy * sy, G.lo + .5, G.hi - .5);
        if (u.cls !== 'air') { const f = nearestFree(G, x, y, way(u), p); if (f !== cellOf(x, y)) { x = (f % N) + .5; y = ((f / N) | 0) + .5; } }
        setOrder(u, { t: c.t, x, y, ax: u.x, ay: u.y, gx: c.x, gy: c.y, cap: list.length > 2 && L > 6 && u.cls !== 'air' ? slow * 1.12 : 0 }); });
      break; }
    case 'attack': { const e = G.byId.get(c.id); if (e && e.p !== p) mine.forEach(u => { if (UNITS[u.type].range) setOrder(u, { t: 'attack', id: c.id }); }); break; }
    case 'gather': { const n = G.byId.get(c.id); if (n && n.k === 'n') mine.forEach(u => { if (u.type === 'worker') gather(u, n); }); break; }
    case 'assist': { const b = G.byId.get(c.id); if (b && b.p === p && b.k === 'b') mine.forEach(u => { if (u.type === 'worker') setOrder(u, { t: 'build', id: b.id }); }); break; }
    case 'explore': mine.forEach(u => setOrder(u, { t: 'explore', x: u.x, y: u.y, avoid: [], skip: [], end: 0 })); break;
    case 'hold': mine.forEach(u => { if (UNITS[u.type].range) { setOrder(u, { t: 'hold' }); u.hx = u.x; u.hy = u.y; } }); break;
    case 'job': mine.forEach(u => { if (u.type !== 'worker') return; const n = findNode(G, u, c.kind, 200); if (n) gather(u, n); }); break;
    case 'repair': { const L = G.blds.filter(b => b.p === p && (!b.done || b.hp < b.max)); mine.forEach(u => { if (u.type !== 'worker' || !L.length) return; const b = L.slice().sort((a, b) => hyp(a.cx - u.x, a.cy - u.y) - hyp(b.cx - u.x, b.cy - u.y)); setOrder(u, { t: 'build', id: b[0].id, then: b.slice(1).map(x => x.id) }); }); break; }
    case 'capture': { const b = G.byId.get(c.id); if (b && b.k === 'b' && b.p !== p && b.type !== 'hq' && !BLDS[b.type].line && !(b.in && b.in.length)) mine.forEach(u => { if (u.type === 'engineer') setOrder(u, { t: 'capture', id: b.id }); }); break; }
    case 'line': { // a run of walls, wire, traps or sandbags
      const d = BLDS[c.type]; if (!d || !d.line) break; const made = []; for (const [x, y] of lineCells(c.x0, c.y0, c.x1, c.y1)) { if (lockReason(G, p, 'b', c.type)) break; if (!canPlace(G, p, c.type, x, y)) continue; pay(P, d.cost); made.push(addBld(G, p, c.type, x, y, false)); } if (!made.length) break;
      let w = mine.filter(u => u.type === 'worker'); const m = made[made.length >> 1]; if (!w.length) w = G.units.filter(u => u.p === p && u.type === 'worker').map(u => [hyp(u.x - m.cx, u.y - m.cy) + (u.o.t === 'build' ? 25 : 0), u]).sort((a, b) => a[0] - b[0] || a[1].id - b[1].id).slice(0, made.length > 5 ? 3 : 2).map(a => a[1]);
      const part = Math.ceil(made.length / Math.max(1, w.length)); w.forEach((u, i) => { const L = made.slice(i * part, i * part + part).map(b => b.id); if (!L.length) return; if (u.o.t === 'build') (u.o.then = u.o.then || []).push(...L); else setOrder(u, { t: 'build', id: L[0], then: L.slice(1) }); });
      G.units.forEach(u => { if (u.cls !== 'air') eject(G, u); }); break; }
    case 'enter': { const b = G.byId.get(c.id); if (b && b.k === 'b' && b.p === p && BLDS[b.type].holds) { let n = BLDS[b.type].holds - (b.in || []).length; mine.sort((a, q) => hyp(a.x - b.cx, a.y - b.cy) - hyp(q.x - b.cx, q.y - b.cy)); mine.forEach(u => { if (u.cls === 'inf' && u.type !== 'worker' && n-- > 0) setOrder(u, { t: 'enter', id: b.id }); }); } break; }
    case 'leave': { const b = G.byId.get(c.id); if (b && b.k === 'b' && b.p === p) empty(G, b, 1); break; }
    case 'shelter': mine.forEach(u => { if (u.type === 'worker') setOrder(u, { t: 'shelter', end: G.tick + 150 }); }); break;
    case 'mine': mine.forEach(u => { if (u.type !== 'engineer' || P.res.steel < C.MINE.cost || G.mines.filter(m => m.p === p).length >= C.MINE.max) return; const t = G.ter[cellOf(u.x, u.y)]; if (t === WATER || G.mines.some(m => hyp(m.x - u.x, m.y - u.y) < 1)) return; P.res.steel -= C.MINE.cost; G.mines.push({ id: G.nid++, p, x: u.x, y: u.y, at: G.tick + 15 }); G.ev.push({ t: 'mined', p, x: u.x, y: u.y }); }); break;
    case 'stop': mine.forEach(u => { setOrder(u, { t: 'idle' }); u.hx = u.x; u.hy = u.y; }); break;
    case 'place': {
      if (!BLDS[c.type] || c.type === 'hq' || BLDS[c.type].kit || (BLDS[c.type].only && BLDS[c.type].only !== P.country) || lockReason(G, p, 'b', c.type) || !canPlace(G, p, c.type, c.x, c.y)) break;
      pay(P, BLDS[c.type].cost); const b = addBld(G, p, c.type, c.x, c.y, false);
      let w = mine.filter(u => u.type === 'worker');
      if (!w.length) { const near = G.units.filter(u => u.p === p && u.type === 'worker').map(u => [hyp(u.x - b.cx, u.y - b.cy) + (u.o.t === 'build' ? 25 : 0) + (u.carry ? 2 : 0), u]).sort((a, b) => a[0] - b[0] || a[1].id - b[1].id);
        w = near.slice(0, c.n || (b.type === 'wall' ? 1 : 2)).map(a => a[1]); }
      w.forEach(u => { if (u.o.t === 'build') { (u.o.then = u.o.then || []).push(b.id); } else setOrder(u, { t: 'build', id: b.id }); });
      G.units.forEach(u => { if (u.cls !== 'air') eject(G, u); });
      break; }
    case 'train': {
      const d = UNITS[c.type]; if (!d || c.type === 'drone' || (d.only && d.only !== P.country) || lockReason(G, p, 'u', c.type, c.rush)) break;
      let m = makers(G, p, c.type); if (c.id) m = m.filter(b => b.id === c.id);
      m.sort((a, b) => a.q.length / (a.type === 'mega' ? 2 : 1) - b.q.length / (b.type === 'mega' ? 2 : 1) || a.id - b.id);
      if (m[0] && m[0].q.length < 10) { pay(P, d.cost, c.rush ? C.RUSH.cost : 1); m[0].q.push(c.rush ? { type: c.type, t: 0, r: 1 } : { type: c.type, t: 0 }); } break; }
    case 'cancel': { const b = c.id ? G.byId.get(c.id) : G.blds.filter(b => b.p === p && b.q.some(q => q.type === c.type)).sort((a, b) => b.q.length - a.q.length)[0];
      if (!b || b.k !== 'b' || b.p !== p) break; let i = b.q.length - 1; while (i >= 0 && b.q[i].type !== c.type) i--; if (i >= 0) { pay(P, UNITS[c.type].cost, b.q[i].r ? -C.RUSH.cost : -1); b.q.splice(i, 1); } break; }
    case 'research': { if (!RESEARCH[c.type] || lockReason(G, p, 'r', c.type)) break; const r = RESEARCH[c.type];
      const b = G.blds.find(b => b.p === p && b.type === r.at && b.done && !b.rs); pay(P, r.cost); b.rs = { type: c.type, t: 0 }; P.resch[c.type] = 1; break; }
    case 'rally': for (const i of c.ids || [c.id]) { const b = G.byId.get(i); if (b && b.k === 'b' && b.p === p) b.rally = c.clear ? null : { x: Math.max(G.lo + .5, Math.min(G.hi - .5, c.x)), y: Math.max(G.lo + .5, Math.min(G.hi - .5, c.y)), id: c.nid || 0, n: 0 }; } break;
    case 'sell': { const b = G.byId.get(c.id); if (b && b.p === p && b.k === 'b' && b.type !== 'hq' && b.hp > 0) { pay(P, BLDS[b.type].cost, -.5 * (b.done ? b.hp / b.max : 1)); RES.forEach(k => P.res[k] = Math.round(P.res[k])); b.hp = 0; b.sold = 1; } break; }
    case 'super': { if (!P.ready) break; const s = G.blds.find(b => b.p === p && b.type === 'silo' && b.done); if (!s) break;
      P.ready = false; P.charge = 0; launch(G, p, c.x, c.y); break; }
    case 'trade': if (RES.includes(c.from) && RES.includes(c.to) && c.from !== c.to && P.res[c.from] >= C.TRADE.give) { P.res[c.from] -= C.TRADE.give; P.res[c.to] += C.TRADE.get; } break;
    case 'resign': G.over = { winner: 1 - p, tick: G.tick }; break;
  }
}
function lineCells(x0, y0, x1, y1) { // every tile touched, with no diagonal gaps, at most 30
  const L = [[x0, y0]]; let x = x0, y = y0; const nx = Math.abs(x1 - x0), ny = Math.abs(y1 - y0), sx = Math.sign(x1 - x0), sy = Math.sign(y1 - y0); for (let i = 0, j = 0; (i < nx || j < ny) && L.length < 30;) { if ((i + .5) * ny < (j + .5) * nx) { x += sx; i++; } else { y += sy; j++; } L.push([x, y]); } return L; }
function empty(G, b, keep) { for (const u of b.in || []) { u.hp *= keep; u.x = u.px = b.cx; u.y = u.py = b.cy + (b.p ? 1.6 : -1.6); u.o = { t: 'idle' }; u.tgt = 0; G.units.push(u); G.byId.set(u.id, u); eject(G, u); u.hx = u.x; u.hy = u.y; } b.in = []; }
function launch(G, p, x, y) {
  const k = G.players[p].c.superp, S = (dx, dy, t, r, d) => G.strikes.push({ p, k, x: x + dx, y: y + dy, at: G.tick + t, r, d });
  G.players[p].spy = { x, y, until: G.tick + 160 }; // you can watch your own strike land
  G.ev.push({ t: 'super', p, k, x, y });
  if (k === 'airstrike') for (let i = 0; i < 9; i++) { const s = (i - 4) * 1.5; S(s * .7071, -s * .7071, 40 + i * 2, 2.6, 330); }
  if (k === 'barrage') for (let i = 0; i < 14; i++) { const a = rnd(G) * 6.283, r = Math.sqrt(rnd(G)) * 5.2; S(C.cos(a) * r, C.sin(a) * r, 40 + i * 3, 2.2, 250); }
  if (k === 'emp') S(0, 0, 40, 8.5, 650);
}

/* ---------- workers ---------- */
function gather(u, n) { u.lastRes = n.kind; setOrder(u, { t: 'gather', id: n.id, s: u.carry >= C.CARRY ? 'back' : 'go' }); }
function nodeCrowd(G, id) { let c = 0; for (const u of G.units) if (u.o.t === 'gather' && u.o.id === id) c++; return c; }
function findNode(G, u, kind, far) {
  let best = null, bd = 1e9; const P = G.players[u.p];
  for (const n of G.nodes) { if (kind && n.kind !== kind) continue; if (!P.exp[cellOf(n.cx, n.cy)]) continue;
    const drop = nearDrop(G, u.p, n.cx, n.cy); const d = hyp(n.cx - u.x, n.cy - u.y) * .4 + (drop ? hyp(drop.cx - n.cx, drop.cy - n.cy) : 0) + Math.max(0, nodeCrowd(G, n.id) - 7) * 4;
    if (d < bd && d < (far || 45)) { bd = d; best = n; } }
  return best;
}
function autoGather(G, u, kind) {
  const P = G.players[u.p]; let n = kind && findNode(G, u, kind);
  if (!n) { const o = RES.slice().sort((a, b) => P.res[a] - P.res[b]); for (const k of o) { n = findNode(G, u, k); if (n) break; } }
  if (n) gather(u, n); else setOrder(u, { t: 'idle' });
}
function nearDrop(G, p, x, y) { let b = null, bd = 1e9; for (const e of G.blds) if (e.p === p && e.done && (e.type === 'hq' || e.type === 'depot')) { const d = hyp(e.cx - x, e.cy - y) - e.s / 2; if (d < bd) { bd = d; b = e; } } return b; }
const edge = (u, b) => { const dx = Math.max(b.x - u.x, 0, u.x - b.x - b.s), dy = Math.max(b.y - u.y, 0, u.y - b.y - b.s); return hyp(dx, dy); };
function stepWorker(G, u) {
  const P = G.players[u.p], o = u.o;
  if (o.t === 'gather') {
    if (o.s === 'back') { const b = nearDrop(G, u.p, u.x, u.y); if (!b) return;
      if (edge(u, b) < .75) { if (u.carry) { P.res[u.ck] += u.carry; P.stats.gathered += u.carry; G.ev.push({ t: 'drop', p: u.p, x: u.x, y: u.y, k: u.ck }); u.carry = 0; }
        if (!G.byId.get(o.id)) autoGather(G, u, u.lastRes); else { o.s = 'go'; u.wt = 0; } }
      else goTo(G, u, b.cx, b.cy, b, .1); return; }
    const n = G.byId.get(o.id); if (!n) { if (u.carry) { o.s = 'back'; u.wt = 0; } else autoGather(G, u, u.lastRes); return; }
    if (edge(u, n) < .75) { u.a = turn(u.a, C.atan2(n.cy - u.y, n.cx - u.x), .5); u.work = 1;
      if (u.ck !== n.kind) { u.ck = n.kind; u.carry = 0; }
      const rate = C.CARRY / C.GATHER_TIME / TPS * P.mul.economy * (P.c.gather[n.kind] || 1) * (1 + .2 * P.up.gather);
      const g = Math.min(rate, n.amt); u.carry += g; n.amt -= g;
      if (n.amt <= .001) { mark(G, n, 0); G.byId.delete(n.id); G.nodes.splice(G.nodes.indexOf(n), 1); G.ev.push({ t: 'empty', id: n.id }); }
      if (u.carry >= C.CARRY) { u.carry = C.CARRY; o.s = 'back'; u.wt = 0; } }
    else goTo(G, u, n.cx, n.cy, n, .1);
  } else if (o.t === 'build') {
    const b = G.byId.get(o.id);
    if (!b || b.p !== u.p || (b.done && b.hp >= b.max)) { const t = o.then && o.then.shift(); if (t) { const r = o.then; setOrder(u, { t: 'build', id: t, then: r }); } else {
      if (b && b.p === u.p && b.type === 'depot') { let n = null, bd = 9; for (const e of G.nodes) { const d = hyp(e.cx - b.cx, e.cy - b.cy); if (d < bd) { bd = d; n = e; } } if (n) { gather(u, n); return; } }
      autoGather(G, u, u.lastRes); } return; }
    if (edge(u, b) < .95) { u.a = turn(u.a, C.atan2(b.cy - u.y, b.cx - u.x), .5); u.work = 1; b.bt = (b.bt | 0) + 1; }
    else goTo(G, u, b.cx, b.cy, b, .1);
  }
}

/* ---------- fighting ---------- */
const stealthy = (G, u) => UNITS[u.type] && UNITS[u.type].stealth && u.rev < G.tick;
function canSee(G, p, e) { return e.k === 'b' ? (e.seen[p] || visB(G, p, e)) : G.players[p].vis[cellOf(e.x, e.y)] > 0 && !stealthy(G, e); }
function visB(G, p, b) { const v = G.players[p].vis; for (let j = 0; j < b.s; j++) for (let i = 0; i < b.s; i++) if (v[(b.y + j) * N + b.x + i]) return true; return false; }
const distTo = (u, e) => e.k === 'b' ? edge(u, e) : Math.max(0, hyp(e.x - u.x, e.y - u.y) - e.r);
function hits(u, d, e) { return d.wt === 'hack' ? e.cls === 'veh' && e.dis < u._t + 5 : (VS[d.wt][e.cls] || 0) > 0; }
function acquire(G, x, y, p, d, rad, self) {
  let best = null, bs = -1e9; self._t = G.tick;
  const x0 = clamp((x - rad) >> 2, 0, 23), x1 = clamp((x + rad) >> 2, 0, 23), y0 = clamp((y - rad) >> 2, 0, 23), y1 = clamp((y + rad) >> 2, 0, 23), H = G.hash[1 - p];
  for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) for (const e of H[j * 24 + i]) {
    if (e.hp <= 0 || !hits(self, d, e)) continue; const ds = hyp(e.x - x, e.y - y) - e.r; if (ds > rad || (d.min && ds < d.min) || !canSee(G, p, e)) continue;
    const s = (VS[d.wt] ? VS[d.wt][e.cls] * 5 : 5) - ds * 1.1 + (e.type === 'worker' ? -3 : 0) + (1 - e.hp / e.max) * 1.5 + (e.id === self.tgt ? 2 : 0); if (s > bs) { bs = s; best = e; } }
  if (!best && d.wt !== 'hack' && VS[d.wt].bld > .11) for (const b of G.blds) { if (b.p === p || b.hp <= 0 || OCC[b.type] > 2) continue; const ds = edge({ x, y }, b); if (ds > rad || (d.min && ds < d.min) || !canSee(G, p, b)) continue;
    const s = -ds + (BLDS[b.type].dmg || (b.in && b.in.length) ? 4 : b.type === 'wall' ? -14 : 0); if (s > bs) { bs = s; best = b; } }
  return best;
}
/* someone is being shot at: idle soldiers near them go after the shooter, even one too far away to see */
function rouse(G, e, by) {
  const x = e.cx || e.x, y = e.cy || e.y, bx = by.cx || by.x, bz = by.cy || by.y, R = e.k === 'b' || e.type === 'worker' ? 12 : 7;
  for (const u of G.units) { if (u.p !== e.p || u.hp <= 0 || u.tgt || !(u.o.t === 'idle' || u.o.home) || hyp(u.x - x, u.y - y) > R) continue;
    const d = UNITS[u.type]; if (!d.range || !(d.wt === 'hack' ? by.cls === 'veh' : (VS[d.wt] || {})[by.cls || 'bld'] > 0) || hyp(bx - u.hx, bz - u.hy) > 15) continue;
    if (u.o.home) u.o = { t: 'idle' }; u.al = [bx, bz, G.tick + 60]; } }
/* the final push: late in a match, buildings wear out so somebody can win */
const pushAt = G => (G.hi - G.lo < 90 ? C.PUSH.small : C.PUSH.medium) * 60 * TPS, pushed = G => Math.max(0, (G.tick - pushAt(G)) / (60 * TPS));
const shielded = (G, b) => { const P = G.players[b.p]; return P.has.dome && !P.low && G.blds.some(d => d.type === 'dome' && d.p === b.p && d.done && d.dis <= G.tick && hyp(d.cx - b.cx, d.cy - b.cy) < 8.5); };
function hurt(G, e, dmg, by, wt) {
  if (e.hp <= 0) return; if (e.k === 'u' && e.cls === 'inf' && wt !== 'flame' && cover(G.ter[cellOf(e.x, e.y)])) dmg *= .7;
  if (e.k === 'u' && e.cls === 'inf' && wt !== 'flame' && wt !== 'grenade' && G.occ[cellOf(e.x, e.y)] === 8 + e.p) dmg *= .5; // behind sandbags
  if (e.k === 'b') dmg *= 1 + pushed(G) * C.PUSH.grow; if (e.k === 'b' && shielded(G, e)) dmg *= .6; if (e.k === 'b' && e.type !== 'hq') dmg /= 1 + .12 * fortLv(G.players[e.p]); if (e.o && e.o.t === 'shelter' && e.o.safe) dmg *= .25;
  e.hp -= dmg; const P = G.players[e.p]; e.hitT = G.tick;
  if (G.tick - P.lastHit > 150 && (e.k === 'b' || e.type === 'worker')) { G.ev.push({ t: 'alarm', p: e.p, x: e.cx || e.x, y: e.cy || e.y }); P.lastHit = G.tick; }
  if (by && by.p === 1 - e.p && by.hp > 0 && !(G.tick - e.alT < 10)) { e.alT = G.tick; rouse(G, e, by); }
  if (e.hp <= 0 && by && by.p !== e.p) { G.players[by.p].stats[e.k === 'b' ? 'razed' : 'killed']++; if (by.k === 'u') earn(G, by, e); }
}
function dealt(G, p, d, e, x, y, by) {
  const P = G.players[p]; let m = P.mul.power * (1 + .1 * P.up.weapons) * VS[d.wt][e.cls] * (1 + C.RANKS.bonus * ((by && by.rank) | 0));
  { const L = P.ai && C.LEVELS[P.ai]; if (L && L.hit) m *= L.hit; } // on Easy the computer's shots do less
  if (by && by.k === 'b') m *= Math.max(.35, 1 - pushed(G) * .06), m *= 1 + .1 * fortLv(P);
  if (G.hill[cellOf(x, y)]) m *= 1.15; const g = by && C.AGE_GUN[by.type]; if (g) m *= 1 + g * (P.age - 1);
  const r = UNITS[e.type] && UNITS[e.type].resist; if (r && (d.wt === 'bullet' || d.wt === 'turret' || d.wt === 'heavy' || d.wt === 'snipe')) m *= r; if (UNITS[e.type] && UNITS[e.type].evade && (d.wt === 'snipe' || d.wt === 'siege' || d.wt === 'shell')) m *= UNITS[e.type].evade; return d.dmg * m;
}
function fire(G, u, d, e) {
  const p = u.p, x = u.cx || u.x, y = u.cy || u.y, ex = e.cx || e.x, ey = e.cy || e.y;
  u.fired = G.tick; if (d.stealth) u.rev = G.tick + 25; else u.rev = G.tick + 10;
  if (d.wt === 'hack') { e.dis = G.tick + 55; hurt(G, e, d.dmg, u); G.ev.push({ t: 'hack', id: u.id, to: e.id, x, y, tx: ex, ty: ey }); return; }
  if (d.slows && e.k === 'u') e.slow = G.tick + 14;
  if (d.wt === 'rail') { // goes through everything in a line
    const a = C.atan2(ey - y, ex - x), cx = C.cos(a), cy = C.sin(a), R = d.range + 1.5; for (const v of G.units) { if (v.p === p || v.cls === 'air' || v.hp <= 0) continue; const f = (v.x - x) * cx + (v.y - y) * cy, s = Math.abs((v.x - x) * -cy + (v.y - y) * cx); if (v === e || (f > 0 && f < R && s < v.r + .15)) hurt(G, v, dealt(G, p, d, v, x, y, u), u); }
    if (e.k === 'b') hurt(G, e, dealt(G, p, d, e, x, y, u), u); G.ev.push({ t: 'fire', id: u.id, p, ty: u.type, wt: d.wt, x, y, to: 0, tx: x + cx * R, tz: y + cy * R, dl: 0, bld: e.k === 'b' }); return; }
  const L = hyp(ex - x, ey - y), dl = d.shot ? Math.max(1, Math.round(L / d.shot * TPS)) : d.jet ? 4 : 0;
  G.ev.push({ t: 'fire', id: u.id, p, ty: u.type, wt: d.wt, x, y, to: e.id, tx: ex, tz: ey, dl, air: e.cls === 'air', bld: e.k === 'b' });
  if (dl) G.shots.push({ p, by: u.id, d, x: ex, y: ey, ox: x, oy: y, to: e.id, at: G.tick + dl, home: d.wt === 'rocket' || d.wt === 'at' || d.wt === 'shell' || d.wt === 'air' || d.wt === 'flame' });
  else hurt(G, e, dealt(G, p, d, e, x, y, u), u);
}
function land(G, s) {
  const by = G.byId.get(s.by) || { p: s.p, hp: 0 }, t = G.byId.get(s.to); let x = s.x, y = s.y, direct = null;
  if (t && t.hp > 0 && (s.home || t.k === 'b')) { direct = t; if (t.k === 'u') { x = t.x; y = t.y; } hurt(G, t, dealt(G, s.p, s.d, t, s.ox, s.oy, by), by, s.d.wt); }
  if (s.d.splash) blast(G, s.p, x, y, s.d.splash, (e, k) => { if (e !== direct) hurt(G, e, dealt(G, s.p, s.d, e, s.ox, s.oy, by) * k, by, s.d.wt); });
  if (s.d.wt === 'flame') { const c = cellOf(x, y); if (G.ter[c] === FOREST) { G.heat[c] = (G.heat[c] || 0) + 1; if (G.heat[c] > 5) { delete G.heat[c]; G.ter[c] = GROUND; G.burnt.push(c); G.ver++; G.ev.push({ t: 'burnt', c, x, y }); } } }
  G.ev.push({ t: 'boom', wt: s.d.wt, hit: t && t.cls, x, y, r: s.d.splash || .4, air: t && t.cls === 'air', big: s.d.wt === 'bomb' || s.d.wt === 'siege' });
}
function blast(G, p, x, y, r, fn) {
  for (const e of G.units) if (e.p !== p && e.hp > 0) { const d = hyp(e.x - x, e.y - y) - e.r; if (d < r) { fn(e, 1 - .55 * Math.max(0, d) / r); if (e.cls === 'inf' && e.o.t === 'idle' && d > 0) { e.kx = (e.x - x) / (d + e.r) * .12; e.ky = (e.y - y) / (d + e.r) * .12; } } }
  for (const b of G.blds) if (b.p !== p && b.hp > 0) { const d = edge({ x, y }, b); if (d < r) fn(b, 1 - .55 * d / r); }
}
function engage(G, u, e, leash) {
  const d = UNITS[u.type], dist = distTo(u, e), ex = e.cx || e.x, ey = e.cy || e.y;
  if (d.jet) {
    if (u.pass) { const L = hyp(u.pass.x - u.x, u.pass.y - u.y); if (L < 1 || G.tick > u.pass.t) u.pass = null; else { steer(u, (u.pass.x - u.x) / L, (u.pass.y - u.y) / L, d.speed * G.players[u.p].mul.speed / TPS, .22); return; } }
    const L = hyp(ex - u.x, ey - u.y) || 1; steer(u, (ex - u.x) / L, (ey - u.y) / L, d.speed * G.players[u.p].mul.speed / TPS, .22);
    if (dist < d.range) { if (u.cd <= 0) { fire(G, u, d, e); u.cd = d.cd * TPS; } u.pass = { x: clamp(u.x + C.cos(u.a) * 9, G.lo + 1, G.hi - 1), y: clamp(u.y + C.sin(u.a) * 9, G.lo + 1, G.hi - 1), t: G.tick + 28 }; }
    return;
  }
  const want = C.atan2(ey - u.y, ex - u.x); u.ta = turn(u.ta, want, .5);
  if (d.min && dist < d.min) { const L = hyp(ex - u.x, ey - u.y) || 1; if (u.o.t === 'attack') return; goTo(G, u, u.x - (ex - u.x) / L * 3, u.y - (ey - u.y) / L * 3, null, .2); return; }
  if (dist <= d.range) { if (!d.turret) u.a = turn(u.a, want, u.cls === 'inf' ? 1 : .35);
    let off = want - (d.turret ? u.ta : u.a); off = Math.abs(C.atan2(C.sin(off), C.cos(off)));
    if (u.cd <= 0 && off < .35) { fire(G, u, d, e); u.cd = d.cd * TPS; } u.stuck = 0; return; }
  if (u.wall) { const w = G.byId.get(u.wall); if (w && w.hp > 0 && distTo(u, w) < d.range && VS[d.wt] && VS[d.wt].bld) { if (u.cd <= 0) { fire(G, u, d, w); u.cd = d.cd * TPS; } return; } u.wall = 0; }
  if (leash && hyp(u.x - u.hx, u.y - u.hy) > leash) { u.tgt = 0; u.al = null; u.o = { t: 'move', x: u.hx, y: u.hy, home: 1 }; return; }
  goTo(G, u, ex, ey, e.k === 'b' ? e : null, d.range * .85);
}
/* engineers: capture buildings and lay mines */
function stepCapture(G, u) {
  const b = G.byId.get(u.o.id); if (!b || b.p === u.p || b.hp <= 0) { setOrder(u, { t: 'idle' }); u.hx = u.x; u.hy = u.y; return; }
  if (edge(u, b) > .95) { goTo(G, u, b.cx, b.cy, b, .1); return; }
  u.work = 1; u.a = turn(u.a, C.atan2(b.cy - u.y, b.cx - u.x), .5); b.capT = G.tick; b.cap = (b.cap || 0) + 1 / (60 + 90 * b.hp / b.max);   // damaged buildings are quicker to take
  if (b.cap < 1) return; const was = b.p; mark(G, b, 0); if (b.rs) { delete G.players[was].resch[b.rs.type]; b.rs = null; } b.p = u.p; b.q = []; b.rally = null; b.cap = 0; b.tgt = 0; b.seen = [true, true]; mark(G, b, 1);
  if (b.type === 'silo') { G.players[was].charge = 0; G.players[was].ready = false; } u.hp = 0; u.gone = 1; tally(G); G.ev.push({ t: 'captured', id: b.id, p: u.p, ty: b.type, x: b.cx, y: b.cy });
}
const mineSeen = (G, p, m) => m.p === p || G.blds.some(b => b.p === p && b.type === 'tower' && b.done && hyp(b.cx - m.x, b.cy - m.y) < 12) || G.units.some(u => u.p === p && u.type === 'engineer' && hyp(u.x - m.x, u.y - m.y) < 6);
function stepMines(G) {
  if (!G.mines.length) return; const keep = []; for (const m of G.mines) { let hit = false; for (const u of G.units) if (u.p !== m.p && u.cls === 'veh' && u.hp > 0 && hyp(u.x - m.x, u.y - m.y) < u.r + .45) { hit = true; break; } if (!hit && G.units.some(u => u.p !== m.p && u.type === 'engineer' && hyp(u.x - m.x, u.y - m.y) < 1.6)) { G.ev.push({ t: 'defused', p: 1 - m.p, x: m.x, y: m.y }); continue; }
    if (!hit || G.tick < m.at) { keep.push(m); continue; } blast(G, m.p, m.x, m.y, C.MINE.r, (e, k) => hurt(G, e, C.MINE.dmg * k * (e.cls === 'inf' ? .5 : e.k === 'b' ? .3 : 1), { p: m.p, hp: 0 })); G.ev.push({ t: 'boom', x: m.x, y: m.y, r: 1.5, big: true }); } G.mines = keep;
}
/* scouting: keep walking to the nearest unseen part of the map, steering clear of trouble */
const explored = (G, p) => { const E = G.players[p].exp; let n = 0; for (let y = G.lo; y < G.hi; y++) for (let x = G.lo; x < G.hi; x++) n += E[y * N + x]; return n / (G.hi - G.lo) ** 2; };
function nextUnseen(G, u) {
  const o = u.o, E = G.players[u.p].exp, veh = way(u), air = u.cls === 'air'; let b = null, bd = 1e9;
  const foes = G.blds.filter(b => b.p !== u.p && b.seen[u.p] && b.type !== 'wall'), mates = G.units.filter(v => v.p === u.p && v !== u && v.o.t === 'explore');
  const F = air ? null : field(G, nearestFree(G, u.x, u.y, veh, u.p), veh, u.p);
  for (let y = 1; y < N; y += 3) for (let x = 1; x < N; x += 3) { const c = y * N + x; if (E[c] || (F && F[c] >= 1e6)) continue;
    let d = F ? F[c] / 10 : hyp(x - u.x, y - u.y); if (d >= bd || o.skip.includes(c)) continue;
    if (foes.some(b => hyp(b.cx - x, b.cy - y) < 15) || o.avoid.some(a => hyp(a.x - x, a.y - y) < 13)) continue;
    for (const m of mates) if (hyp(m.o.x - x, m.o.y - y) < 16) d += 35;
    if (d < bd) { bd = d; b = c; } }
  return b;
}
function stepExplore(G, u) {
  const o = u.o; let foe = null;
  if ((G.tick + u.id) % 3 === 0 && G.tick > (o.flee || 0)) for (const e of G.units) if (e.p !== u.p && UNITS[e.type].range && canSee(G, u.p, e) && hyp(e.x - u.x, e.y - u.y) < UNITS[e.type].range + 3) { foe = e; break; }
  if (!foe && G.tick > (o.flee || 0)) foe = G.blds.find(b => b.p !== u.p && b.done && (BLDS[b.type].dmg || b.type === 'hq' || b.type === 'tower') && b.seen[u.p] && hyp(b.cx - u.x, b.cy - u.y) < 10) || null;
  if (foe || (u.hitT && G.tick - u.hitT < 6 && G.tick > (o.flee || 0))) { // danger: back off toward home and avoid this area
    o.avoid.push(foe ? { x: foe.cx || foe.x, y: foe.cy || foe.y } : { x: u.x, y: u.y }); if (o.avoid.length > 8) o.avoid.shift(); const h = G.players[u.p].home, L = hyp(h.x - u.x, h.y - u.y) || 1, k = Math.min(14, L); o.x = u.x + (h.x - u.x) / L * k; o.y = u.y + (h.y - u.y) / L * k; o.flee = G.tick + 50; o.end = G.tick + 80; o.c = null; u.wt = 0; }
  const there = o.end && goTo(G, u, o.x, o.y, null, .8);
  if (!o.end || there || G.tick > o.end || (o.c != null && G.players[u.p].exp[o.c])) {
    if (o.c != null && !G.players[u.p].exp[o.c]) o.skip.push(o.c);
    const c = nextUnseen(G, u); if (c == null) { G.ev.push({ t: 'scouted', p: u.p, id: u.id }); if (u.type === 'worker') autoGather(G, u, u.lastRes); else { const h = G.players[u.p].home, f = u.p ? -1 : 1; setOrder(u, { t: 'move', x: h.x + 6 * f, y: h.y - 6 * f }); } return; }
    o.c = c; o.x = (c % N) + .5; o.y = ((c / N) | 0) + .5; o.end = G.tick + 450; u.wt = 0; }
  if (UNITS[u.type].turret) u.ta = turn(u.ta, u.a, .2);
}
function stepUnit(G, u) {
  const d = UNITS[u.type], o = u.o; if (u.cd > 0) u.cd--; u.work = 0;
  if (u.dis > G.tick) return;
  if (u.rank === 3 && u.hp < u.max) u.hp = Math.min(u.max, u.hp + u.max * C.RANKS.heal / TPS);
  if (d.stomp && (G.tick + u.id) % 6 === 0 && hyp(u.x - u.px, u.y - u.py) > .04) for (const v of G.units) if (v.p !== u.p && v.cls === 'inf' && v.hp > 0 && hyp(v.x - u.x, v.y - u.y) < u.r + .45) hurt(G, v, d.stomp, u);
  if (o.t === 'gather' || o.t === 'build') return stepWorker(G, u);
  if (d.heal && (o.t === 'idle' || o.t === 'amove' || o.t === 'patrol') && stepMedic(G, u)) return;
  let e = u.tgt ? G.byId.get(u.tgt) : null; if (e && (e.hp <= 0 || e.k === 'b' && e.p === u.p || !canSee(G, u.p, e))) { e = null; u.tgt = 0; }
  if (o.t === 'attack') { const t = G.byId.get(o.id); if (t && t.hp > 0 && t.p !== u.p && (t.k === 'b' || canSee(G, u.p, t))) {
      if (d.wt === 'hack' && t.k === 'b') return void goTo(G, u, t.cx, t.cy, t, 7);
      if (d.wt !== 'hack' && !(VS[d.wt][t.cls] > 0)) { setOrder(u, { t: 'amove', x: t.cx || t.x, y: t.cy || t.y }); return; }
      return engage(G, u, t, 0); }
    setOrder(u, { t: 'idle' }); u.hx = u.x; u.hy = u.y; return; }
  if (o.t === 'explore') return stepExplore(G, u);
  if (o.t === 'enter') { const b = G.byId.get(o.id); if (!b || b.p !== u.p || (b.in || []).length >= BLDS[b.type].holds) { setOrder(u, { t: 'idle' }); u.hx = u.x; u.hy = u.y; return; } if (!b.done || edge(u, b) > .95) { goTo(G, u, b.cx, b.cy, b, .1); return; } (b.in = b.in || []).push(u); u.inside = 1; u.tgt = 0; G.entered = 1; return; }
  if (o.t === 'shelter') { const h = G.blds.find(b => b.p === u.p && b.type === 'hq'); if (!h || G.tick > o.end) { autoGather(G, u, u.lastRes); return; } o.safe = edge(u, h) < 1.3; if (!o.safe) goTo(G, u, h.cx, h.cy, h, .1); return; }
  if (u.type === 'worker' && o.t === 'idle' && (G.tick + u.id) % 10 === 0) { const b = G.blds.find(b => b.p === u.p && (!b.done || b.hp < b.max * .98) && G.tick - (b.hitT || -99) > 50 && hyp(b.cx - u.x, b.cy - u.y) < 12); if (b) { setOrder(u, { t: 'build', id: b.id }); return; } } // idle workers fix what is near
  if (o.t === 'capture') return stepCapture(G, u);
  if (o.t === 'hold') { if (!d.range) return; if ((G.tick + u.id) % 4 === 0) { const a = acquire(G, u.x, u.y, u.p, d, d.range, u); u.tgt = a ? a.id : 0; e = a; } if (e && distTo(u, e) <= d.range && !(d.min && distTo(u, e) < d.min)) engage(G, u, e, 0); return; }
  if (d.range && (o.t === 'idle' || o.t === 'amove' || o.t === 'patrol')) {
    if ((G.tick + u.id) % 4 === 0 && !(u.pass)) { const a = acquire(G, u.x, u.y, u.p, d, Math.max(d.range, d.sight) + (o.t !== 'idle' ? .5 : 0), u); u.tgt = a ? a.id : 0; e = a; }
    if (e) { u.idleT = 0; return engage(G, u, e, o.t === 'idle' ? 9 : 0); }
    if (u.pass) u.pass = null;
    if (u.al && o.t === 'idle') { if (G.tick < u.al[2] && !goTo(G, u, u.al[0], u.al[1], null, 1)) return; u.al = null; u.o = { t: 'move', x: u.hx, y: u.hy, home: 1 }; return; } }
  if (o.t === 'move' && d.range && (o.home || d.turret)) { // on the way home anyone stops to shoot; tanks can fire while driving
    if ((G.tick + u.id) % 4 === 0) { const a = acquire(G, u.x, u.y, u.p, d, d.range, u); u.tgt = a ? a.id : 0; e = a; if (a && o.home) { u.o = { t: 'idle' }; return engage(G, u, a, 9); } }
    if (e && distTo(u, e) <= d.range) { const w = C.atan2((e.cy || e.y) - u.y, (e.cx || e.x) - u.x); u.ta = turn(u.ta, w, .5); const q = w - u.ta; if (u.cd <= 0 && Math.abs(C.atan2(C.sin(q), C.cos(q))) < .35) { fire(G, u, d, e); u.cd = d.cd * TPS; } if (goTo(G, u, o.x, o.y, null, .25, o.cap)) { u.o = { t: 'idle' }; u.hx = u.x; u.hy = u.y; } return; } }
  if (o.t === 'move' || o.t === 'amove' || o.t === 'patrol') {
    if (u.wall && d.range) { const w = G.byId.get(u.wall); if (w && w.hp > 0 && o.t !== 'move') { return engage(G, u, w, 0); } u.wall = 0; }
    if (d.turret) u.ta = turn(u.ta, u.a, .2);
    if (goTo(G, u, o.x, o.y, null, .25, o.cap)) { if (o.t === 'patrol') { const x = o.x, y = o.y; o.x = o.ax; o.y = o.ay; o.ax = x; o.ay = y; u.wt = 0; return; } u.o = { t: 'idle' }; u.hx = u.x; u.hy = u.y; } return; }
  if (d.turret) u.ta = turn(u.ta, u.a, .1);
  if (d.jet && o.t === 'idle') { const L = hyp(u.x - u.hx, u.y - u.hy); if (L > 4) steer(u, (u.hx - u.x) / L, (u.hy - u.y) / L, .4, .2); }
}

/* ---------- buildings ---------- */
function stepBld(G, b) {
  const P = G.players[b.p]; let d = BLDS[b.type];
  if (b.bt) { const n = b.bt; b.bt = 0; const r = (n === 1 ? 1 : 1 + (n - 1) * .6) / (d.time * TPS);
    if (!b.done) { b.prog += r; b.hp = Math.min(b.max, b.hp + b.max * .9 * r); if (b.prog >= 1) { b.prog = 1; b.done = true; P.stats.built++; tally(G); G.ev.push({ t: 'built', id: b.id, p: b.p, ty: b.type }); } }
    else b.hp = Math.min(b.max, b.hp + b.max * .02 * r * TPS * 4); }
  if (b.done && d.mines) { b.hp = 0; b.sold = 1; for (const [i, j] of [[.5, .5], [1.5, .6], [.55, 1.5], [1.5, 1.5]]) G.mines.push({ id: G.nid++, p: b.p, x: b.x + i, y: b.y + j, at: G.tick + 20 }); G.ev.push({ t: 'mined', p: b.p, x: b.cx, y: b.cy }); return; }
  for (const u of b.in || []) { const q = UNITS[u.type]; u.x = u.px = b.cx; u.y = u.py = b.cy; if (u.cd > 0) u.cd--; if (q.heal) for (const v of b.in) v.hp = Math.min(v.max, v.hp + .4); if (!q.range) continue; let e = u.tgt ? G.byId.get(u.tgt) : null; if ((G.tick + u.id) % 4 === 0 || !e || e.hp <= 0) { e = b.done ? acquire(G, b.cx, b.cy, b.p, q, q.range + 1.5, u) : null; u.tgt = e ? e.id : 0; } if (e && u.cd <= 0) { fire(G, u, q, e); u.cd = q.cd * TPS; } }
  if (!b.done || b.dis > G.tick) return;
  const rate = P.low ? .45 : 1;
  const slots = b.type === 'mega' ? 2 : 1;
  for (let i = 0; i < Math.min(slots, b.q.length); i++) { const q = b.q[i], u = UNITS[q.type]; q.t += rate / TPS / u.time * (.94 + .06 * P.age) * (1 + .25 * P.up.train) * (q.r ? C.RUSH.speed : 1);
    if (q.t >= 1) { if (P.pop + u.pop > popCap(P)) { q.t = 1; continue; } b.q.splice(i, 1); i--; spawn(G, b, q.type); } }
  if (b.rs) { const r = RESEARCH[b.rs.type]; b.rs.t += rate / TPS / r.time; if (b.rs.t >= 1) { const k = b.rs.type; b.rs = null; delete P.resch[k];
    if (k === 'age2' || k === 'age3') { P.age = +k[3]; G.ev.push({ t: 'age', p: b.p, age: P.age }); }
    else { P.up[k]++; if (k === 'armour') G.units.forEach(u => { if (u.p === b.p) { const m = Math.round(unitMax(P, u.type) * (1 + C.RANKS.bonus * (u.rank | 0))); u.hp *= m / u.max; u.max = m; } }); G.ev.push({ t: 'upgraded', p: b.p, k }); } } }
  if (d.gun && fortLv(P)) d = { ...d, ...d.gun };
  if (d.dmg) { if (b.cd > 0) b.cd -= rate; let e = b.tgt ? G.byId.get(b.tgt) : null;
    if ((G.tick + b.id) % 4 === 0 || !e || e.hp <= 0) { e = acquire(G, b.cx, b.cy, b.p, d, d.range, b); b.tgt = e ? e.id : 0; }
    if (e) { const ex = e.cx || e.x, ey = e.cy || e.y; b.ta = turn(b.ta, C.atan2(ey - b.cy, ex - b.cx), .4); if (b.cd <= 0) { fire(G, b, d, e); b.cd = d.cd * TPS; } } }
  if (b.type === 'repair' && G.tick % 5 === 0 && !P.low) { for (const u of G.units) if (u.p === b.p && u.cls === 'veh' && u.hp < u.max && hyp(u.x - b.cx, u.y - b.cy) < 9) { u.hp = Math.min(u.max, u.hp + u.max * .012); u.fix = G.tick; }
    for (const e of G.blds) if (e.p === b.p && e.done && e.hp < e.max && hyp(e.cx - b.cx, e.cy - b.cy) < 9) e.hp = Math.min(e.max, e.hp + e.max * .003); }
  if (b.type === 'drones' && !P.low) { b.dt = (b.dt | 0) + 1; if (b.dt >= UNITS.drone.time * TPS) { b.dt = 0; if (G.units.filter(u => u.p === b.p && u.type === 'drone').length < 4) spawn(G, b, 'drone'); } }
  if (b.type === 'silo' && !P.ready && !P.low) { P.charge += 1 / TPS / C.SUPER_TIME; if (P.charge >= 1) { P.charge = 1; P.ready = true; G.ev.push({ t: 'superready', p: b.p }); } }
}
function spawn(G, b, type) {
  const P = G.players[b.p], air = UNITS[type].cls === 'air', f = b.p ? -1 : 1;
  const u = addUnit(G, b.p, type, b.cx + (air ? 0 : (b.s / 2 + .5) * f * .6), b.cy + (air ? 0 : -(b.s / 2 + .6) * f)); P.stats.trained++; P.pop += UNITS[type].pop;
  G.ev.push({ t: 'spawn', p: b.p, id: u.id, ty: type });
  if (type === 'worker') { const n = b.rally && G.byId.get(b.rally.id); if (n && n.k === 'n') gather(u, n); else if (b.rally && !b.rally.id) setOrder(u, { t: 'move', x: b.rally.x, y: b.rally.y }); else autoGather(G, u); }
  else if (b.rally) { // line up around the chosen spot instead of piling on top of it
    const r = b.rally, n = r.n = ((r.n | 0) + 1) % 40, q = n * 2.4, d = .62 * Math.sqrt(n) * (UNITS[type].cls === 'inf' ? 1 : 1.5); setOrder(u, { t: 'amove', x: Math.max(G.lo + .5, Math.min(G.hi - .5, r.x + C.cos(q) * d)), y: Math.max(G.lo + .5, Math.min(G.hi - .5, r.y + C.sin(q) * d)) }); }
  else setOrder(u, { t: 'amove', x: b.cx + 4.5 * f + (rnd(G) - .5) * 2, y: b.cy - 4.5 * f + (rnd(G) - .5) * 2 });
}
function tally(G) {
  for (const P of G.players) { P.pop = 0; P.make = 0; P.use = 0; P.has = {}; }
  for (const u of G.units) G.players[u.p].pop += UNITS[u.type].pop; for (const b of G.blds) for (const u of b.in || []) G.players[b.p].pop += UNITS[u.type].pop;
  for (const b of G.blds) if (b.done) { const P = G.players[b.p], w = BLDS[b.type].power; P.has[b.type] = (P.has[b.type] | 0) + 1; if (b.type === 'mega') P.has.factory = (P.has.factory | 0) + 1; if (w > 0) { if (b.dis <= G.tick) P.make += w; } else P.use -= w; }
  for (const P of G.players) P.low = P.use > P.make;
}
function vision(G) {
  for (const P of G.players) P.vis.fill(0);
  const see = (p, x, y, r) => { const V = G.players[p].vis, E = G.players[p].exp, r2 = r * r; for (let j = Math.max(0, Math.ceil(y - r)); j <= Math.min(N - 1, y + r); j++) { const w = Math.sqrt(Math.max(0, r2 - (j + .5 - y) * (j + .5 - y))); const a = Math.max(0, Math.round(x - w)), b = Math.min(N, Math.round(x + w)); V.fill(1, j * N + a, j * N + b); E.fill(1, j * N + a, j * N + b); } };
  for (const u of G.units) see(u.p, u.x, u.y, UNITS[u.type].sight + (G.hill[cellOf(u.x, u.y)] ? 2 : 0));
  for (const b of G.blds) see(b.p, b.cx, b.cy, b.done ? BLDS[b.type].sight + b.s / 2 + (b.type === 'tower' ? 2 * fortLv(G.players[b.p]) : 0) : 3);
  for (const s of G.posts || []) if (s.own >= 0) see(s.own, s.x, s.y, C.POST.sight);
  for (const P of G.players) if (P.spy && P.spy.until > G.tick) see(P.id, P.spy.x, P.spy.y, 10);
  for (const b of G.blds) for (let p = 0; p < 2; p++) if (!b.seen[p] && visB(G, p, b)) b.seen[p] = true;
  for (const u of G.units) if (UNITS[u.type].stealth && u.rev < G.tick + 6) { // stealth is broken near defences
    const near = G.units.some(e => e.p !== u.p && (e.type === 'aa' || e.type === 'rocket' || e.type === 'fighter') && hyp(e.x - u.x, e.y - u.y) < 6) || G.blds.some(b => b.p !== u.p && b.done && (BLDS[b.type].dmg || b.type === 'hq' || b.type === 'tower') && hyp(b.cx - u.x, b.cy - u.y) < 7);
    if (near) u.rev = G.tick + 8; }
}

/* ---------- one step of the game clock ---------- */
function step(G) {
  if (G.over) return; G.tick++; if (G.tick === pushAt(G)) G.ev.push({ t: 'push' });
  const q = G.queue; G.queue = []; for (const [p, c] of q) try { exec(G, p, c); } catch (e) { /* a nonsense order is ignored, the same way on both sides */ }
  G.hash = [[], []]; for (let i = 0; i < 576; i++) { G.hash[0].push([]); G.hash[1].push([]); }
  for (const u of G.units) { u.px = u.x; u.py = u.y; u.vx = 0; u.vy = 0; u.mv = 0; G.hash[u.p][clamp(u.y >> 2, 0, 23) * 24 + clamp(u.x >> 2, 0, 23)].push(u); }
  for (const u of G.units) stepUnit(G, u);
  if (G.entered) { G.entered = 0; G.units = G.units.filter(u => { if (u.inside) { G.byId.delete(u.id); delete u.inside; return false; } return true; }); }
  // keep units from overlapping, then apply movement without entering obstacles
  const list = G.units;
  for (let j = 0; j < 24; j++) for (let i = 0; i < 24; i++) { const c = j * 24 + i, A = G.hash[0][c].concat(G.hash[1][c]); if (!A.length) continue;
    const near = A.slice(); for (const [a, b] of [[1, 0], [0, 1], [1, 1], [-1, 1]]) { const x = i + a, y = j + b; if (x < 0 || x > 23 || y > 23) continue; const e = y * 24 + x; for (const u of G.hash[0][e]) near.push(u); for (const u of G.hash[1][e]) near.push(u); }
    for (let a = 0; a < A.length; a++) for (let b = a + 1; b < near.length; b++) { const u = A[a], v = near[b]; if ((u.cls === 'air') !== (v.cls === 'air')) continue;
      if (u.type === 'worker' && v.type === 'worker' && u.p === v.p && (u.o.t !== 'idle' || v.o.t !== 'idle')) continue;
      const dx = v.x - u.x, dy = v.y - u.y, m = u.r + v.r + .04, d2 = dx * dx + dy * dy; if (d2 >= m * m) continue;
      const d = Math.sqrt(d2) || .01, k = (m - d) * .5, nx = d2 ? dx / d : 1, ny = d2 ? dy / d : 0, wu = v.r * v.r / (u.r * u.r + v.r * v.r), wv = 1 - wu;
      u.vx -= nx * k * wu * 1.6; u.vy -= ny * k * wu * 1.6; v.vx += nx * k * wv * 1.6; v.vy += ny * k * wv * 1.6;
      if (u.p === v.p) { if (u.mv && !v.mv && v.o.t === 'idle') u.bmp = G.tick; else if (v.mv && !u.mv && u.o.t === 'idle') v.bmp = G.tick; }
      if (u.mv && v.mv) { u.vx += ny * .015; u.vy -= nx * .015; v.vx -= ny * .015; v.vy += nx * .015; } } }
  for (const u of list) { if (u.kx) { u.vx += u.kx; u.vy += u.ky; u.kx *= .7; u.ky *= .7; if (Math.abs(u.kx) + Math.abs(u.ky) < .01) u.kx = 0; }
    const nx = clamp(u.x + u.vx, .4, N - .4), ny = clamp(u.y + u.vy, .4, N - .4);
    if (u.cls === 'air') { u.x = nx; u.y = ny; continue; }
    const veh = way(u); if (passable(G, cellOf(nx, ny), veh, u.p)) { u.x = nx; u.y = ny; } else if (passable(G, cellOf(nx, u.y), veh, u.p)) u.x = nx; else if (passable(G, cellOf(u.x, ny), veh, u.p)) u.y = ny; else eject(G, u); }
  // enemy wire slows and cuts soldiers; vehicles flatten wire and sandbags
  for (const u of G.units) { if (u.cls === 'air' || UNITS[u.type].jump) continue; const c = cellOf(u.x, u.y), k = G.occ[c]; if (k < 6 || (k & 1) === u.p) continue; if (u.cls === 'veh') { const b = G.byId.get(G.occId[c]); if (b) b.hp -= b.max * .12; } else if (k < 8) { u.slow = G.tick + 4; if (G.tick % 5 === 0) hurt(G, u, 2.5, { p: 1 - u.p, hp: 0 }); } }
  for (const b of G.blds) stepBld(G, b);
  if (G.shots.length) { const keep = []; for (const s of G.shots) if (s.at <= G.tick) land(G, s); else keep.push(s); G.shots = keep; }
  stepMines(G); stepPosts(G);
  for (const b of G.blds) if (b.cap && G.tick - b.capT > 20) b.cap = 0;
  if (G.strikes.length) { const keep = []; for (const s of G.strikes) { if (s.at > G.tick) { keep.push(s); continue; }
      G.ev.push({ t: 'strike', k: s.k, x: s.x, y: s.y, r: s.r });
      if (s.k === 'emp') { blast(G, s.p, s.x, s.y, s.r, (e, k) => { if (e.k === 'b') { hurt(G, e, s.d * k, { p: s.p, hp: 0 }); e.dis = G.tick + 150; } else if (e.cls !== 'inf') { e.dis = G.tick + 150; hurt(G, e, e.max * .45, { p: s.p, hp: 0 }); } }); tally(G); }
      else blast(G, s.p, s.x, s.y, s.r, (e, k) => hurt(G, e, s.d * k, { p: s.p, hp: 0 })); } G.strikes = keep; }
  let dead = false;
  for (const e of G.units) if (e.hp <= 0) { dead = true; G.byId.delete(e.id); if (!e.gone) G.players[e.p].stats.lost++; G.ev.push({ t: 'die', id: e.id, ty: e.type, gone: e.gone, cls: e.cls, p: e.p, x: e.x, y: e.y, a: e.a }); }
  if (dead) G.units = G.units.filter(e => e.hp > 0);
  let raz = false;
  for (const b of G.blds) if (b.hp <= 0) { raz = true; G.byId.delete(b.id); mark(G, b, 0); if (b.in && b.in.length) empty(G, b, b.sold ? 1 : .6); b.q.forEach(q => pay(G.players[b.p], UNITS[q.type].cost, q.r ? -C.RUSH.cost : -1)); if (b.rs) delete G.players[b.p].resch[b.rs.type];
    G.ev.push({ t: 'raze', id: b.id, ty: b.type, p: b.p, x: b.cx, y: b.cy, s: b.s, sold: b.sold });
    if (b.type === 'silo') { G.players[b.p].charge = 0; G.players[b.p].ready = false; } if (b.type === 'hq') G.over = { winner: 1 - b.p, tick: G.tick }; }
  if (raz) { G.blds = G.blds.filter(b => b.hp > 0); }
  if (dead || raz || G.tick % 10 === 0) tally(G);
  if (G.tick % 3 === 0) vision(G);
  if (G.tick % 50 === 0) for (const P of G.players) if (P.res.food < 50 && !G.units.some(u => u.p === P.id && u.type === 'worker') && !G.blds.some(b => b.p === P.id && b.q.some(q => q.type === 'worker'))) P.res.food = 50;
  for (const P of G.players) if (P.ai) root.AI ? root.AI(G, P) : G.ai && G.ai(G, P);
}
/* a short fingerprint of the match, to check that both players still see the same battle */
function hash(G) { let h = 2166136261; const s = JSON.stringify([G.tick, G.rs, G.nid, G.units.map(u => [u.id, u.x, u.y, u.hp]), G.blds.map(b => [b.id, b.hp, b.p]), G.players.map(p => [p.res, p.pop]), G.posts.map(q => [q.own, q.prog])]); for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
/* keep only what a real order can contain */
const ORDERS = new Set(['move', 'amove', 'patrol', 'attack', 'gather', 'assist', 'explore', 'hold', 'job', 'repair', 'capture', 'line', 'enter', 'leave', 'shelter', 'mine', 'stop', 'place', 'train', 'cancel', 'research', 'rally', 'sell', 'super', 'trade', 'resign']);
function tidy(c) { if (!c || typeof c !== 'object' || !ORDERS.has(c.t)) return null; const o = { t: c.t }; for (const k of ['x', 'y', 'x0', 'y0', 'x1', 'y1', 'id', 'nid', 'n', 'rush', 'clear']) if (c[k] != null) { const v = +c[k]; if (!isFinite(v) || Math.abs(v) > 1e7) return null; o[k] = v; } for (const k of ['type', 'kind', 'from', 'to']) if (typeof c[k] === 'string' && c[k].length < 16) o[k] = c[k]; if (Array.isArray(c.ids)) o.ids = c.ids.filter(Number.isInteger).slice(0, 400);
  if (['move', 'amove', 'patrol', 'super', 'place'].includes(o.t) && (o.x == null || o.y == null) || o.t === 'line' && [o.x0, o.y0, o.x1, o.y1].some(v => !Number.isInteger(v) || v < 0 || v >= N) || o.t === 'place' && !(Number.isInteger(o.x) && Number.isInteger(o.y)) || o.t === 'rally' && !o.clear && (o.x == null || o.y == null)) return null; return o; }
function odds(a, b) { // equal spending, from the same numbers the fight uses
  const A = UNITS[a.type], B = UNITS[b.type] || BLDS[b.type], money = c => RES.reduce((s, k) => s + (c[k] || 0), 0) || 60, hit = (x, y, cy) => { if (!x.dmg || !VS[x.wt]) return 0; let m = VS[x.wt][cy]; if (y.evade && ['snipe', 'siege', 'shell'].includes(x.wt)) m *= y.evade; if (y.resist && ['bullet', 'turret', 'heavy', 'snipe'].includes(x.wt)) m *= y.resist; return x.dmg * m / x.cd * (x.splash > 1 ? 1.5 : 1) * (.7 + Math.min(12, x.range) * .06); };
  const f = hit(A, B, b.cls) / B.hp * money(B.cost), r = hit(B, A, a.cls) / A.hp * money(A.cost); if (!f) return 0; if (!r) return 9; return f / r;
}
/* ---------- saving: the whole match as text ---------- */
const pack = a => { let s = '', c = a[0], n = 0; for (const v of a) { if (v === c) n++; else { s += c + ':' + n + ','; c = v; n = 1; } } return s + c + ':' + n; };
const unpack = (s, a) => { let i = 0; for (const q of s.split(',')) { const [v, n] = q.split(':'); a.fill(+v, i, i += +n); } return a; };
function save(G) {
  const P = G.players.map(p => ({ ...p, c: undefined, vis: undefined, exp: pack(p.exp), mem: { ...p.mem, depotAt: undefined } }));
  return JSON.stringify({ map: G.map, tick: G.tick, rs: G.rs, nid: G.nid, players: P, units: G.units, blds: G.blds, nodes: G.nodes, shots: G.shots, strikes: G.strikes, queue: G.queue, mines: G.mines, burnt: G.burnt, heat: G.heat, posts: G.posts });
}
function load(text) {
  const o = typeof text === 'string' ? JSON.parse(text) : text, G = create({ seed: 1, map: o.map, players: o.players.map(p => ({ country: p.country, ai: p.ai })) });
  G.players = o.players.map(p => ({ ...p, up: { train: 0, forts: 0, ...p.up }, c: COUNTRIES[p.country], vis: new Uint8Array(N * N), exp: unpack(p.exp, new Uint8Array(N * N)) }));
  for (const k of ['tick', 'rs', 'nid', 'units', 'blds', 'nodes', 'shots', 'strikes', 'queue']) G[k] = o[k]; if (o.posts) G.posts = o.posts; G.mines = o.mines || []; G.burnt = o.burnt || []; G.heat = o.heat || {}; for (const c of G.burnt) G.ter[c] = GROUND;
  G.byId = new Map(); G.occ.fill(0); G.occId.fill(0); G.fields.clear(); G.ev = [];
  for (const e of [...G.units, ...G.blds, ...G.nodes]) G.byId.set(e.id, e); for (const n of G.nodes) mark(G, n, 1); for (const b of G.blds) mark(G, b, OCC[b.type] ? OCC[b.type] + b.p : 1);
  tally(G); vision(G); return G;
}
const API = { hash, tidy, postLead, pushed, popCap, fortLv, pushAt, lineCells, mineSeen, shielded, odds, save, load, explored, create, step, cmd, canPlace, lockReason, canSee, makers, findNode, nearDrop, nearestFree, cellOf, hillAt, riverD, useMap, get MAP() { return MAP; }, stealthy, visB, distTo, edge, mir, rnd, nodeCrowd, TER: { GROUND, WATER, BRIDGE, FOREST, RUIN, CRAG, FORD, OUT }, exec, researchCost };
root.SIM = API; if (typeof module !== 'undefined') module.exports = API;
})(typeof self !== 'undefined' ? self : globalThis);
