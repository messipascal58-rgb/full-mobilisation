// COMPUTER PLAYER. Uses the same commands and the same fog of war as a person at every level.
(function (root) {
const C = typeof module !== 'undefined' ? require('./data.js') : root.CFG, S = typeof module !== 'undefined' ? require('./sim.js') : root.SIM;
const { UNITS, BLDS, RES, N, TPS, RESEARCH } = C, hyp = (x, y) => Math.sqrt(x * x + y * y);
const val = u => { const c = UNITS[u.type].cost; return ((c.food || 0) + (c.steel || 0) + (c.oil || 0) * 1.2 + (c.tech || 0) * 1.4) * (.4 + .6 * u.hp / u.max); };

function AI(G, P) {
  const L = C.LEVELS[P.ai], p = P.id; if ((G.tick + p * 5) % L.think) return;
  const M = P.mem; if (!M.init) { Object.assign(M, { init: 1, mode: 'mass', wave: 0, next: L.first * 60 * TPS, foe: {}, scoutI: 0, foeHome: { x: N - P.home.x, y: N - P.home.y } }); }
  const me = G.units.filter(u => u.p === p), workers = me.filter(u => u.type === 'worker'), army = me.filter(u => u.type !== 'worker' && u.id !== M.scout);
  const mine = G.blds.filter(b => b.p === p), f = p ? -1 : 1, cmd = c => S.exec(G, p, c), n = t => mine.filter(b => b.type === t).length;
  const foes = G.units.filter(u => u.p !== p && S.canSee(G, p, u));
  for (const k in M.foe) M.foe[k] *= .985; for (const u of foes) { const c = u.type === 'worker' ? 'w' : u.cls; M.foe[c] = Math.max(M.foe[c] || 0, foes.filter(v => v.type !== 'worker' && v.cls === u.cls).length); }
  if (L.idle && S.rnd(G) < L.idle * .5) return armyThink();

  /* economy */
  const queuedW = mine.reduce((s, b) => s + b.q.filter(q => q.type === 'worker').length, 0), wantW = Math.min(Math.round(L.workers * (G.hi - G.lo < 90 ? .9 : 1)), 10 + G.tick / 90, G.tick > 9000 ? 4 + G.nodes.length * 2 : 99);
  if (workers.length + queuedW < wantW && queuedW < 2) cmd({ t: 'train', type: 'worker' });
  const weight = { food: P.age < 3 ? 1.1 : .95, steel: P.age < 2 ? 1.5 : 2.1, oil: P.age < 2 ? .35 : 1, tech: P.age < 2 ? .15 : .5 }, near = {};
  for (const k of RES) { near[k] = G.nodes.some(e => e.kind === k && P.exp[S.cellOf(e.cx, e.cy)] && mine.some(b => (b.type === 'hq' || b.type === 'depot') && hyp(b.cx - e.cx, b.cy - e.cy) < 16)); }
  const tot = {}; let sum = 0; for (const k of RES) { tot[k] = near[k] ? weight[k] / (1 + (P.res[k] / 450) ** 2) : 0; sum += tot[k]; }
  const cnt = { food: 0, steel: 0, oil: 0, tech: 0 }; workers.forEach(u => { if (u.o.t === 'gather') { const e = G.byId.get(u.o.id); if (e) cnt[e.kind]++; } });
  const by = RES.slice().sort((a, b) => (cnt[a] - tot[a] / sum * workers.length) - (cnt[b] - tot[b] / sum * workers.length));
  const send = (u, k) => { const e = S.findNode(G, u, k); if (e) { cmd({ t: 'gather', ids: [u.id], id: e.id }); cnt[k]++; } };
  for (const u of workers) if (u.o.t === 'idle') send(u, by[0]);
  if (sum && cnt[by[3]] - tot[by[3]] / sum * workers.length > 1.6) { const u = workers.find(u => u.o.t === 'gather' && !u.carry && (G.byId.get(u.o.id) || {}).kind === by[3]); if (u) send(u, by[0]); }

  /* what to build next */
  const pending = mine.filter(b => !b.done); let goal = null; const sites = pending.filter(b => !BLDS[b.type].dmg && !BLDS[b.type].line).length;
  for (const b of mine) if ((!b.done || (b.hp < b.max * .7 && G.tick - (b.hitT || 0) > 60)) && !workers.some(u => u.o.t === 'build' && (u.o.id === b.id || (u.o.then || []).includes(b.id)))) { const w = workers.filter(u => u.o.t !== 'build').sort((a, c) => hyp(a.x - b.cx, a.y - b.cy) - hyp(c.x - b.cx, c.y - b.cy))[0]; if (w) cmd({ t: 'assist', ids: [w.id], id: b.id }); }
  const make = pending.reduce((s, b) => s + Math.max(0, BLDS[b.type].power), P.make), use = pending.reduce((s, b) => s + Math.max(0, -BLDS[b.type].power), P.use);
  const want = (t, c) => !goal && c && !S.lockReason(G, p, 'b', t).match(/^Needs|Limit/) && (goal = ['b', t]);
  const tryR = (k, c) => !goal && c && (!S.lockReason(G, p, 'r', k) || S.lockReason(G, p, 'r', k).startsWith('Not')) && (goal = ['r', k]);
  const T = G.tick / TPS, uq = P.c.building;
  want('power', n('power') === 0 || make - use < 18 && !pending.some(b => b.type === 'power'));
  want('barracks', !n('barracks'));
  want('mg', T > 45 && P.ai !== 'easy' && n('mg') < 1); want('depot', T > 70 && needDepot() && n('depot') < (T > 200 || P.ai === 'easy' ? 7 : 2)); want('mg', T > 80 && P.ai === 'hard' && n('mg') < 2);
  want('factory', !n('factory') && !n('mega'));
  tryR('age2', P.has.barracks && workers.length > (P.ai === 'easy' ? 9 : 12));
  const F0 = M.foe, guns = mine.filter(b => BLDS[b.type].dmg).length, gun = P.age < 2 ? 'mg' : (F0.air || 0) > 1.5 && n('sam') < 2 ? 'sam' : (F0.veh || 0) > (F0.inf || 0) && n('atgun') < 3 ? 'atgun' : P.age > 2 && n('railt') < 2 ? 'railt' : n('mg') < 2 ? 'mg' : 'turret';
  want('tower', T > 170 && !n('tower') && P.ai !== 'easy');
  want(gun, T > 200 && guns < 1);
  want('bunker', T > 300 && !n('bunker') && P.ai !== 'easy');
  tryR('gather', P.up.gather < 1 && P.ai !== 'easy' && P.has.depot); tryR('train', P.up.train < 1 && P.ai !== 'easy' && P.age > 1); tryR('forts', P.up.forts < 1 && P.ai === 'hard' && P.age > 1 && guns > 1);
  want('camp', n('camp') < 4 && P.pop > S.popCap(P) - 18);
  want('lab', !n('lab'));
  want(uq, P.country !== 'usa' && !n(uq) && n('lab'));
  tryR('weapons', P.up.weapons < 1 && P.has.lab);
  want('airfield', !n('airfield') && n('lab') && P.ai !== 'easy');
  want(uq, !n(uq) && n('lab'));
  tryR('age3', T > (P.ai === 'easy' ? 540 : 330));
  want('barracks', n('barracks') < 2 && P.ai !== 'easy');
  want(gun, guns < L.turrets + (P.age > 2 ? 2 : 0));
  want('minef', P.age > 1 && P.ai !== 'easy' && !n('minef') && G.mines.filter(m => m.p === p).length < 4);
  want('dome', P.age > 2 && !n('dome') && P.ai === 'hard');
  want('factory', n('factory') + n('mega') < 2 && P.ai !== 'easy');
  tryR('armour', P.up.armour < 2); tryR('weapons', P.up.weapons < 3);
  want('silo', P.age > 2 && !n('silo') && (P.ai !== 'easy' || T > 1500));
  tryR('armour', P.up.armour < 3); tryR('gather', P.up.gather < 3 && P.has.depot); tryR('train', P.up.train < (P.ai === 'easy' ? 1 : 3)); tryR('forts', P.up.forts < 1 && T > 600);
  want('factory', n('factory') + n('mega') < 3 && P.res.steel > 700);
  if (P.ai === 'hard' && P.age > 1 && P.res.steel > 420 && (M.lines | 0) < 2 && G.tick > (M.lineT || 0)) { const k = M.lines | 0, a = k ? 13 : 12, cx = Math.round(P.home.x + f * a), cy = Math.round(P.home.y - f * a); cmd({ t: 'line', type: k ? 'wire' : 'trap', x0: cx - 4, y0: cy - 4, x1: cx + 4, y1: cy + 4 }); M.lines = k + 1; M.lineT = G.tick + 600; }
  for (const b of mine) if (b.type === 'bunker' && b.done && (b.in || []).length < 3 && M.mode !== 'attack') { const g = army.filter(u => (u.type === 'rifle' || u.type === 'rocket') && u.o.t === 'idle').slice(0, 1).map(u => u.id); if (g.length) cmd({ t: 'enter', ids: g, id: b.id }); }
  // save up for something big: the national heavy or a Titan
  const nHave = t => me.filter(u => u.type === t).length + mine.reduce((s, b) => s + b.q.filter(q => q.type === t).length, 0);
  if (P.age > 2 && (!goal || goal[0] === 'r' || goal[1] === 'silo') && (P.ai !== 'easy' || T > 1080)) { const big = (P.country === 'russia' ? ['siege', 'titan'] : P.country === 'usa' ? ['titan', 'bomber'] : ['titan']).filter(t => nHave(t) < (t === 'titan' ? 2 : 3) && !S.lockReason(G, p, 'u', t).match(/^Needs|Limit|full|most/)).sort((a, b) => nHave(a) - nHave(b))[0]; if (big) goal = ['u', big]; }
  let reserve = null;
  if (goal) { const cost = goal[0] === 'b' ? BLDS[goal[1]].cost : goal[0] === 'u' ? UNITS[goal[1]].cost : RESEARCH[goal[1]].cost;
    if (RES.every(k => (cost[k] || 0) <= P.res[k])) { if (goal[0] === 'r') cmd({ t: 'research', type: goal[1] }); else if (goal[0] === 'u') { const m = S.makers(G, p, goal[1])[0]; if (m) cmd({ t: 'train', type: goal[1], id: m.id }); } else if (sites < (P.ai === 'hard' ? 3 : 2)) { const s = spot(goal[1]); if (s) cmd({ t: 'place', type: goal[1], x: s[0], y: s[1] }); } }
    else reserve = cost; }

  /* train an army that counters what we have seen */
  const F = M.foe, fv = (F.veh || 0) + 1, fi = (F.inf || 0) + 1, fa = F.air || 0, all = fv + fi + fa, have = t => me.filter(u => u.type === t).length + mine.reduce((s, b) => s + b.q.filter(q => q.type === t).length, 0);
  const late = P.age > 2 ? .5 : 1, W = { grenadier: .35 + fi / all * .4, shield: .3, sniper: .1 + fi / all * .35, flamer: .2 + fi / all * .4, engineer: P.ai === 'easy' ? 0 : have('tank') + have('exo') + have('siege') > 2 ? .15 : 0, caller: .16, gunner: .4 + fi / all * .4, jump: .4, rail: .25 + fv / all * .8, exo: .6 + fi / all * .8, fighter: fa ? .2 + fa / all * 1.6 : .03, rifle: (.9 + fi / all * .8) * late, rocket: .5 + fv / all * 1.4 + fa / all * 1.2, scout: .12, tank: 1.6 + fi / all, artillery: .5, aa: fa ? .3 + fa / all * 2.2 : .05, heli: .5 + fv / all * .5 - (F.air ? .1 : 0), jet: .5, bomber: .6, hound: .22, strider: P.ai === 'easy' ? .35 : .8, titan: P.ai === 'easy' ? .5 : 1.6, siege: 1.5, medic: P.ai === 'easy' ? 0 : have('rifle') + have('rocket') > 5 ? .22 : 0, hacker: .15 + fv / all * .5 };
  const under = foes.some(u => mine.some(b => hyp(b.cx - u.x, b.cy - u.y) < 12)), av = army.reduce((s, u) => s + val(u), 0);
  const spare = k => P.res[k] - (reserve && !under && av > (goal && (goal[0] === 'u' || goal[1] === 'age3') ? 300 + T * .5 : 350 + T * (P.ai === 'easy' ? .7 : 1.5)) ? (reserve[k] || 0) : 0);
  const opts = C.TRAIN_ORDER.filter(t => W[t] && (!UNITS[t].only || UNITS[t].only === P.country) && !S.lockReason(G, p, 'u', t) && RES.every(k => (UNITS[t].cost[k] || 0) <= spare(k)))
    .map(t => [(have(t) * UNITS[t].pop + .5) / W[t], t]).sort((a, b) => a[0] - b[0]);
  const pops = army.reduce((s, u) => s + UNITS[u.type].pop, 0) + mine.reduce((s, b) => s + b.q.reduce((n, q) => n + (q.type === 'worker' ? 0 : UNITS[q.type].pop), 0), 0), room = L.cap ? L.cap[0] + L.cap[1] * T / 60 : 999;   // gentler levels hold a smaller army
  let made = 0; if (pops < room) for (const [, t] of opts) { const ms = S.makers(G, p, t).filter(b => b.q.length < L.maxQ * (b.type === 'mega' ? 2 : 1)); if (ms.length) { cmd({ t: 'train', type: t, id: ms[0].id }); if (++made >= (P.ai === 'hard' ? 3 : 2)) break; } }

  /* swap what we have too much of for what we lack */
  if (T > 240) { const o = RES.slice().sort((a, b) => P.res[a] - P.res[b]), hi = o[3], lo = o[0]; const keep = reserve ? reserve[hi] || 0 : 0; if (P.res[hi] - (T > 840 ? 0 : keep) > (T > 840 ? 180 : 600) && P.res[lo] < 200) for (let i = 0; i < (P.ai === 'easy' ? 1 : 3); i++) cmd({ t: 'trade', from: hi, to: lo }); }

  /* superweapon: hit the richest thing we know about */
  if (P.ready) { let b = null, bs = 0; for (const e of G.blds) if (e.p !== p && e.seen[p]) { let s = 0; for (const o of G.blds) if (o.p !== p && o.seen[p] && hyp(o.cx - e.cx, o.cy - e.cy) < 5) s += o.type === 'hq' ? 6 : o.type === 'wall' ? .1 : 2; if (s > bs) { bs = s; b = e; } } if (b) cmd({ t: 'super', x: b.cx, y: b.cy }); }
  armyThink();

  function needDepot() {   // a resource patch we use or need that is far from a drop-off
    let best = null, bs = 1e9; for (const e of G.nodes) { if (!P.exp[S.cellOf(e.cx, e.cy)]) continue; const d = S.nearDrop(G, p, e.cx, e.cy); if (!d) continue; const dd = hyp(d.cx - e.cx, d.cy - e.cy), pend = pending.some(b => b.type === 'depot' && hyp(b.cx - e.cx, b.cy - e.cy) < 8); if (pend || dd < 7.5) continue;
      if (dd > 16 && near[e.kind] && !(T > 420 && P.ai !== 'easy')) continue; if (foes.some(u => hyp(u.x - e.cx, u.y - e.cy) < 10)) continue; if (hyp(e.cx - M.foeHome.x, e.cy - M.foeHome.y) < 40) continue;
      const s = hyp(e.cx - P.home.x, e.cy - P.home.y); if (s < bs) { bs = s; best = e; } } M.depotAt = best; return best; }
  function spot(type) {
    const z = BLDS[type].size, H = P.home; let best = null, bs = 1e9; let ox = H.x, oy = H.y, R = 16, gap = 1;
    if (type === 'depot') { ox = M.depotAt.cx; oy = M.depotAt.cy; R = 5; gap = 0; } const def = BLDS[type].dmg || ['bunker', 'tower', 'minef'].includes(type); if (def) { const k = mine.filter(b => BLDS[b.type].dmg || b.type === 'bunker' || b.type === 'tower').length; ox = H.x + f * (8 + (k % 3)) + (k % 2 ? 4 * f : 0); oy = H.y - f * 9 + (k % 2 ? 4 * f : 0) - (k % 3) * f; R = 7; gap = 0; }
    for (let y = Math.round(oy - R); y <= oy + R; y++) for (let x = Math.round(ox - R); x <= ox + R; x++) { if (!S.canPlace(G, p, type, x, y)) continue; const cx = x + z / 2, cy = y + z / 2; let d = hyp(cx - ox, cy - oy);
      if (type === 'depot') { d = Math.abs(d - 3.2) + hyp(cx - H.x, cy - H.y) * .02; if (hyp(cx - ox, cy - oy) < 2.6) continue; } else if (!def) { if (d < 4.8) continue; let bad = false;
        for (const e of G.nodes) { if (hyp(e.cx - cx, e.cy - cy) < z / 2 + 2.4) { bad = true; break; } const t = ((cx - H.x) * (e.cx - H.x) + (cy - H.y) * (e.cy - H.y)) / ((e.cx - H.x) ** 2 + (e.cy - H.y) ** 2); if (t > 0 && t < 1 && hyp(e.cx - H.x, e.cy - H.y) < 16 && hyp(H.x + (e.cx - H.x) * t - cx, H.y + (e.cy - H.y) * t - cy) < z / 2 + .7) { bad = true; break; } } if (bad) continue; d += ((cx - H.x) * -f + (cy - H.y) * f) * .15 * (type === 'silo' || type === 'lab' ? -1 : 0); }
      if (gap) { let bad = false; for (let j = -1; j <= z && !bad; j++) for (let i = -1; i <= z; i++) { const c = (y + j) * N + x + i; if (G.occ[c]) { bad = true; break; } } if (bad) continue; }
      if (d < bs) { bs = d; best = [x, y]; } } return best; }

  function armyThink() {
    const T = G.tick / TPS, H = P.home, home = { x: H.x + f * 9, y: H.y - f * 9 };
    if (!M.scout || !G.byId.get(M.scout)) { const s = me.find(u => u.type === 'scout') || (T > 60 && T < 200 && me.find(u => u.type === 'rifle')); M.scout = s ? s.id : 0; }
    const sc = M.scout && G.byId.get(M.scout); if (sc && sc.o.t === 'idle') { const own = S.MAP.nodes.slice(6).map(q => [q[1] + 1, q[2] + 3]), pts = [own[0], own[6], [N / 2, N / 2], own[3], ...own.map(([x, y]) => [N - x, N - y])].map(([x, y]) => p ? [N - x, N - y] : [x, y]); const q = pts[M.scoutI++ % pts.length]; cmd({ t: 'move', ids: [sc.id], x: q[0], y: q[1] }); }
    if (!army.length) { M.mode = 'mass'; return; }
    const ids = army.map(u => u.id), av = army.reduce((s, u) => s + val(u), 0), cnt = army.reduce((s, u) => s + UNITS[u.type].pop, 0);
    let threat = null, td = 1e9, tv = 0; for (const u of foes) { if (!UNITS[u.type].range) continue; for (const b of mine) { if (hyp(b.cx - H.x, b.cy - H.y) > 21 && T > 420) continue; const d = hyp(b.cx - u.x, b.cy - u.y); if (d < 13) { tv += val(u); if (d < td) { td = d; threat = u; } break; } } }
    if (threat) { const near = army.filter(u => hyp(u.x - threat.x, u.y - threat.y) < (M.mode === 'attack' ? 30 : 99)); const go = near.filter(u => !u.tgt && u.o.t !== 'attack').map(u => u.id); if (go.length) cmd({ t: 'amove', ids: go, x: threat.x, y: threat.y }); if (M.mode !== 'attack') return; }
    const small = G.hi - G.lo < 90, late = T > (small ? 720 : 960), need = Math.min(late ? Math.max(1, 34 - (T - (small ? 720 : 960)) / 18) : small ? 34 : 60, L.cap ? (L.cap[0] + L.cap[1] * T / 60) * .8 : 99, L.wave + M.wave * L.grow);
    /* send a small party to take strongholds */
    let sq = (M.sq || []).map(i => G.byId.get(i)).filter(Boolean); if (M.mode === 'mass' && T > (P.ai === 'easy' ? 330 : P.ai === 'medium' ? 200 : 140) && G.tick > (M.sqT || 0)) {
      const s = G.posts.filter(s => s.own !== p).map(s => [hyp(s.x - H.x, s.y - H.y) + (s.own >= 0 ? 8 : 0) + foes.filter(u => UNITS[u.type].range && hyp(u.x - s.x, u.y - s.y) < 9).length * 5, s]).sort((a, b) => a[0] - b[0])[0];
      if (s) { const want = S.pushed(G) > 0 ? 18 : Math.min(10, 3 + T / 150), pop = L => L.reduce((n, u) => n + UNITS[u.type].pop, 0), t = s[1]; if (pop(sq) < want * .5) { for (const u of army.filter(u => UNITS[u.type].range && u.cls !== 'air' && u.o.t === 'idle' && !sq.includes(u) && !UNITS[u.type].min).sort((a, b) => hyp(a.x - t.x, a.y - t.y) - hyp(b.x - t.x, b.y - t.y))) { if (pop(sq) >= want) break; sq.push(u); } if (pop(sq) < want * .5) { sq = []; M.sqT = G.tick + 150; } }
        const go = sq.filter(u => u.o.t !== 'amove' && !u.tgt && hyp(u.x - t.x, u.y - t.y) > 2.6).map(u => u.id); if (go.length) cmd({ t: 'amove', ids: go, x: t.x, y: t.y }); } else sq = []; } else if (M.mode !== 'mass') sq = [];
    M.sq = sq.map(u => u.id);
    if (M.mode === 'mass') { const far = army.filter(u => u.o.t === 'idle' && !M.sq.includes(u.id) && hyp(u.x - home.x, u.y - home.y) > 8).map(u => u.id); if (far.length) cmd({ t: 'move', ids: far, x: home.x, y: home.y });
      if ((cnt >= need || P.pop > S.popCap(P) * .88) && G.tick > M.next) { M.mode = 'attack'; M.start = av; M.wave++; M.t0 = G.tick; } else return; }
    if (M.mode === 'attack') {
      let cx = 0, cy = 0; army.forEach(u => { cx += u.x; cy += u.y; }); cx /= army.length; cy /= army.length;
      let e = null, bd = 1e9; for (const b of G.blds) if (b.p !== p && b.seen[p] && !BLDS[b.type].line) { const d = hyp(b.cx - cx, b.cy - cy) * (b.type === 'hq' ? .75 : 1); if (d < bd) { bd = d; e = b; } }
      const tx = e ? e.cx : M.foeHome.x, ty = e ? e.cy : M.foeHome.y;
      const ev = foes.filter(u => UNITS[u.type].range && hyp(u.x - cx, u.y - cy) < 15).reduce((s, u) => s + val(u), 0) + G.blds.filter(b => b.p !== p && BLDS[b.type].dmg && b.seen[p] && hyp(b.cx - cx, b.cy - cy) < 12).length * 150;
      const lv = army.filter(u => hyp(u.x - cx, u.y - cy) < 15).reduce((s, u) => s + val(u), 0);
      if ((!late && ev > lv * 1.7 && av < M.start * .75) || av < M.start * (late ? .15 : .3)) { M.mode = 'mass'; M.next = G.tick + L.gap * TPS; cmd({ t: 'move', ids, x: home.x, y: home.y }); return; }
      const idle = army.filter(u => u.o.t === 'idle' && !u.tgt || (u.o.t === 'move' && G.tick - M.t0 < L.think * 2)).map(u => u.id); if (idle.length) cmd({ t: 'amove', ids: idle, x: tx, y: ty }); }
  }
}
root.AI = AI; if (typeof module !== 'undefined') module.exports = AI;
})(typeof self !== 'undefined' ? self : globalThis);
