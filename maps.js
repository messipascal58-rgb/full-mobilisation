// MAPS. Each one is drawn for one side and turned half a circle for the other, so both sides are always equal.
// Positions are in tiles from the map's own top-left corner. The game grid is always 96 wide; small maps sit in the middle of it.
(function (root) {
const C = typeof module !== 'undefined' ? require('./data.js') : root.CFG, N = C.N, O = 22, STEP = .5, GW = Math.round((N + O * 2) / STEP) + 1;
const hyp = (x, y) => Math.sqrt(x * x + y * y);
// what every base starts with, measured from the bottom-left corner of the map
const BASE = [['food', 9, 19], ['food', 13, 11], ['steel', 21, 11], ['steel', 9, 25], ['oil', 24, 16], ['tech', 17, 26]];
const MAPS = {
  city: { name: 'Ruined City', size: 72, look: 'city', text: 'A bombed-out town in the rain. Fight street by street and hold the square in the middle',
    // s = standing ruin (nothing can drive or walk through), r = rubble (soldiers can hide in it), a small letter pair splits the block in two
    town: { at: 3, step: 10, size: 6, plan: ['srso...', 'rsso...', 'sosr...', 'oososoo', '...rsos', '...ossr', '...osrs'] },
    nodes: [['steel', 5, 34], ['food', 4, 38], ['oil', 34, 57], ['food', 34, 66], ['steel', 37, 63], ['tech', 32, 37], ['oil', 33, 33], ['steel', 14, 34], ['tech', 14, 24]],
    forest: [], ruins: [], crags: [], hills: [], roads: [[[17, 54], [21, 46], [21, 41]], [[17, 54], [28, 51], [31, 51]], [[17, 54], [11, 44], [11, 41]]] },
  pass: { name: 'Eagle Pass', size: 72, look: 'alpine', text: 'Snowy peaks split the map. Fight for one wide pass, or sneak round two narrow ones',
    mounts: [{ p: [[-14, -12], [-4, -5], [4, 5]], w: 6, h: 8 }, { p: [[15, 13], [20, 20], [25, 24]], w: 6.4, h: 9.5 }],
    nodes: [['steel', 7, 29], ['food', 12, 25], ['oil', 4, 24], ['food', 40, 62], ['steel', 46, 64], ['tech', 49, 60], ['oil', 27, 36], ['tech', 31, 41], ['steel', 25, 43]],
    forest: [[24, 34, 3], [5, 40, 3.2], [33, 65, 3.4], [38, 54, 3], [3, 66, 3], [54, 67, 3.6], [14, 22, 2.2]], ruins: [[33, 35, 2.4], [27, 58, 1.8]], crags: [[31, 48, 1.8], [44, 57, 1.4]], hills: [[29, 40, 4.6], [16, 36, 4.4], [47, 53, 4]],
    roads: [[[17, 54], [24, 46], [30, 41], [35.5, 35.5]], [[17, 54], [15, 40], [9, 24], [10, 9]], [[17, 54], [30, 58], [46, 60], [61, 62]]] },
  lake: { name: 'Mirror Lake', size: 72, look: 'green', text: 'An island full of riches in the middle. Two bridges lead to it, and two more lead round the back',
    rings: [{ c: [35.5, 35.5], r: 10.9, w: 7.8 }], rivers: [{ p: [[27.5, 27.5], [21, 19], [13, 15], [6, 5], [-6, -4], [-16, -14]], w: 4.6 }], cross: [{ at: [27.75, 43.25], a: Math.PI / 4, l: 11.5, w: 5.6 }, { on: 0, t: .42 }],
    nodes: [['steel', 7, 29], ['food', 12, 25], ['oil', 4, 24], ['food', 40, 62], ['steel', 46, 64], ['tech', 49, 60], ['tech', 31, 35], ['oil', 34, 39], ['steel', 24, 47]],
    forest: [[6, 38, 3.4], [30, 65, 3.4], [55, 66, 3.6], [3, 66, 3], [14, 22, 2.2], [47, 53, 3.2]], ruins: [[36, 57, 2], [21, 34, 1.8]], crags: [[52, 57, 1.4]], hills: [[16, 33, 4.6], [40, 56, 4.2]],
    roads: [[[17, 54], [22, 48], [27.7, 43.2], [35.5, 35.5]], [[17, 54], [16, 40], [13, 26], [17, 16]], [[17, 54], [32, 58], [48, 58], [54.5, 55]]] },
  canyon: { name: 'Red Canyon', size: 72, look: 'desert', text: 'A desert river with one bridge. Two shallow crossings let you wade over, but slowly',
    rivers: [{ p: [[-16, -20], [-4, -6], [6, 10], [18, 17], [27, 30], [35.5, 35.5]], w: 5.2, through: 1 }], cross: [{ on: 0, t: 1 }, { on: 0, t: .7, ford: 1 }],
    mounts: [{ p: [[21, 35], [24, 38]], w: 4, h: 4.2, mesa: 1 }, { p: [[37, 53], [41, 51]], w: 4.2, h: 4.8, mesa: 1 }, { p: [[-6, 33], [0, 36]], w: 5, h: 5.4, mesa: 1 }, { p: [[60, 78], [55, 71]], w: 5.4, h: 5.6, mesa: 1 }],
    nodes: [['steel', 7, 28], ['food', 12, 24], ['oil', 5, 22], ['food', 42, 62], ['steel', 47, 64], ['tech', 50, 60], ['oil', 25, 44], ['tech', 30, 50], ['steel', 24, 49]],
    forest: [[17, 27, 2.4], [30, 65, 2.8], [45, 57, 2.4], [3, 66, 2.6]], ruins: [[31, 56, 2.2], [13, 33, 1.8]], crags: [[51, 54, 1.5], [20, 44, 1.2]], hills: [[34, 44, 3.6], [15, 38, 4]],
    roads: [[[17, 54], [25, 45], [30, 40], [35.5, 35.5]], [[17, 54], [14, 40], [10, 26], [13, 15]], [[17, 54], [34, 60], [52, 60], [57, 56]]] },
  valley: { name: 'River Valley', size: 96, look: 'green', text: 'One winding river and two wide bridges. A good place to start', sine: 1, cross: [49, 141].map(s => { const k = 1.41421 * 3 * Math.sin((s - 95) / 14) / 2; return { at: [s / 2 + k, s / 2 - k], a: Math.PI / 4, l: 8.8, w: 7.07, one: 1 }; }),
    nodes: [['steel', 9, 42], ['food', 13, 38], ['oil', 8, 36], ['food', 50, 86], ['steel', 55, 88], ['tech', 58, 84], ['oil', 39, 53], ['tech', 42, 57], ['steel', 36, 57]],
    forest: [[29, 63, 3.6], [5, 56, 4], [36, 89, 4.2], [24, 40, 3.4], [55, 73, 3.4], [39, 72, 3.2], [4, 92, 4], [3, 27, 4], [68, 91, 4]],
    ruins: [[52, 63, 3], [30, 39, 2.6], [22, 62, 2]], crags: [[47, 70, 1.9], [9, 51, 2.2], [61, 78, 1.8], [40, 91, 0], [18, 33, 2]], hills: [[31, 50, 5.5], [19, 55, 5], [48, 78, 5]],
    roads: [[[17, 78], [16, 66], [19, 50], [25, 25]], [[17, 78], [30, 80], [47, 75], [60, 73], [71, 71]], [[17, 78], [27, 68], [34, 61], [42, 54]]] },
  rivers: { name: 'Two Rivers', size: 96, look: 'green', text: 'Cross your own river to reach the rich land in the middle, then theirs to reach the enemy',
    rivers: [{ p: [[-22, 22], [-6, 27], [10, 28], [25, 35], [34, 49], [48, 60], [61, 67], [68, 82], [70, 100], [74, 118]], w: 5 }], cross: [{ on: 0, t: .30 }, { on: 0, t: .52 }, { on: 0, t: .715, ford: 1 }],
    nodes: [['steel', 7, 43], ['food', 13, 45], ['oil', 6, 37], ['food', 47, 84], ['steel', 53, 87], ['tech', 56, 82], ['oil', 38, 40], ['tech', 44, 49], ['steel', 32, 33], ['food', 60, 58]],
    forest: [[31, 60, 3.4], [4, 54, 3.8], [37, 88, 4], [22, 45, 3], [53, 72, 3.2], [40, 71, 3], [4, 92, 4], [62, 90, 4], [20, 20, 3.6], [47, 53, 2.2]], ruins: [[41, 45, 2.2], [24, 62, 2]], crags: [[45, 77, 2], [12, 53, 1.8], [29, 27, 1.6]], hills: [[30, 66, 5], [46, 47, 4.8], [15, 60, 4.6]],
    roads: [[[17, 78], [16, 62], [18, 44], [21, 32], [28, 26]], [[17, 78], [27, 68], [35, 58], [42, 51], [47.5, 47.5]], [[17, 78], [34, 80], [52, 76], [64, 74], [74, 70]]] },
  frozen: { name: 'Frozen Front', size: 96, look: 'snow', text: 'Deep snow, an icy river and three bridges. Mountains guard the way to each base',
    rivers: [{ p: [[-22, -26], [-6, -4], [10, 4], [20, 18], [25, 31], [38, 38], [47.5, 47.5]], w: 5.2, through: 1 }], cross: [{ on: 0, t: 1 }, { on: 0, t: .56 }],
    mounts: [{ p: [[26, 54], [33, 59], [36, 66]], w: 6.6, h: 9 }, { p: [[-12, 42], [-2, 45], [4, 47]], w: 6.4, h: 8.5 }, { p: [[52, 108], [49, 98], [47, 92]], w: 6.6, h: 9 }, { p: [[54, 65], [59, 70]], w: 5, h: 6.5 }],
    nodes: [['steel', 9, 37], ['food', 14, 34], ['oil', 7, 32], ['food', 55, 85], ['steel', 60, 88], ['tech', 63, 83], ['oil', 38, 51], ['tech', 43, 55], ['steel', 36, 46]],
    forest: [[22, 45, 3.4], [13, 54, 3], [36, 78, 3.6], [47, 74, 3.4], [4, 92, 4], [30, 90, 3.6], [68, 90, 4], [4, 24, 3.6], [47, 61, 2.6]], ruins: [[29, 42, 2.4], [53, 77, 2.2]], crags: [[24, 34, 1.6], [66, 77, 1.8]], hills: [[18, 48, 4.8], [44, 81, 4.8], [41, 62, 3.4]],
    roads: [[[17, 78], [17, 60], [20, 42], [25, 31]], [[17, 78], [32, 73], [42, 62], [47.5, 47.5]], [[17, 78], [36, 83], [55, 79], [70, 64]]] },
};
const spline = p => { const L = []; for (let i = 0; i < p.length - 1; i++) { const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], d = p[i + 2] || c, n = Math.max(2, Math.ceil(hyp(c[0] - b[0], c[1] - b[1]) / 1.2)); for (let k = 0; k < n; k++) { const t = k / n, u = t * t, w = u * t; L.push([0, 1].map(q => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * u + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * w))); } } L.push(p[p.length - 1]); return L; };
const seg = (x, y, L) => { let m = 1e9; for (let i = 0; i < L.length - 1; i++) { const a = L[i], dx = L[i + 1][0] - a[0], dy = L[i + 1][1] - a[1]; let t = ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1); t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = x - a[0] - dx * t, ey = y - a[1] - dy * t, d = ex * ex + ey * ey; if (d < m) m = d; } return Math.sqrt(m); };
const smin = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k * .25; };
const made = {};
/* work a map out once: water distance (under 2.7 is water), mountains, crossings, everything in grid positions */
function build(id) {
  if (made[id]) return made[id]; const m = MAPS[id] || MAPS.valley, M = m.size, o = (N - M) / 2, mir = v => N - 1 - v, two = L => (L || []).flatMap(p => [p, [mir(p[0]), mir(p[1])]]), at = q => [q[0] + o, q[1] + o], turn = L => L.map(q => [mir(q[0]), mir(q[1])]);
  const rv = []; (m.rivers || []).forEach(r => { const L = spline((r.through ? r.p.concat(r.p.slice(0, -1).reverse().map(q => [M - 1 - q[0], M - 1 - q[1]])) : r.p).map(at)); r._h = L; rv.push({ L, w: r.w / 2 }); if (!r.through) rv.push({ L: turn(L), w: r.w / 2 }); });
  const rings = (m.rings || []).map(r => ({ x: r.c[0] + o, y: r.c[1] + o, r: r.r, w: r.w / 2 }));
  const wet = (x, y) => { if (m.sine) return Math.abs((x - y) / 1.41421356 - 3 * Math.sin((x + y - (N - 1)) / 14)); let d = 30; for (const r of rv) d = smin(d, seg(x, y, r.L) - r.w + 2.7, 2.2); for (const r of rings) { const q = hyp(x - r.x, y - r.y); d = smin(d, Math.abs(q - r.r + .5 * Math.sin(Math.atan2(y - r.y, x - r.x) * 4 + 1)) - r.w + 2.7, 2.2); } return Math.max(0, d); };
  const mts = []; (m.mounts || []).forEach(q => { const L = spline(q.p.map(at)); mts.push({ ...q, L }, { ...q, L: turn(L) }); });
  const W = new Float32Array(GW * GW), H = new Float32Array(GW * GW), K = new Float32Array(GW * GW);
  for (let j = 0; j < GW; j++) for (let i = 0; i < GW; i++) { const x = i * STEP - O, y = j * STEP - O, q = j * GW + i; W[q] = wet(x, y); let k = 0, h = 0; for (const t of mts) { const e = Math.max(0, 1 - seg(x, y, t.L) / t.w); if (e > k) k = e; const u = t.mesa ? t.h * Math.min(1, e * e * (3 - 2 * e) * 3.2) : t.h * e * e * (1.9 - .9 * e); if (u > h) h = u; } K[q] = k; H[q] = h; }
  const smp = A => (x, y) => { x = Math.max(0, Math.min(GW - 1.001, (x + O) / STEP)); y = Math.max(0, Math.min(GW - 1.001, (y + O) / STEP)); const i = x | 0, j = y | 0, a = x - i, b = y - j, q = j * GW + i; return (A[q] * (1 - a) + A[q + 1] * a) * (1 - b) + (A[q + GW] * (1 - a) + A[q + GW + 1] * a) * b; };
  const water = smp(W), cross = []; for (const c of m.cross || []) { let x, y, a = c.a, l = c.l, w = c.w || 6.6; if (c.at) [x, y] = at(c.at); else { const r = m.rivers[c.on], L = r._h, i = Math.round((r.through ? (L.length - 1) / 2 : L.length - 1) * c.t), p = L[Math.max(0, i - 2)], q = L[Math.min(L.length - 1, i + 2)]; [x, y] = L[i]; a = Math.atan2(q[0] - p[0], q[1] - p[1]); l = r.w + 3.4; } const b = { x, y, a, l, w: c.ford ? 7.5 : w, ford: !!c.ford }; cross.push(b); if (!c.one && hyp(mir(x) - x, mir(y) - y) > 2) cross.push({ ...b, x: mir(x), y: mir(y) }); }
  // a town on a grid of streets: which cells hold standing ruins, which are rubble, and where the streets run
  let blocks = null, lots = null, yards = null, streets = null; if (m.town) { const t = m.town, n = t.plan.length, ch = (i, j) => (t.plan[j] || '')[i] || '.'; blocks = []; lots = []; yards = []; streets = []; const city = (i, j) => i >= 0 && j >= 0 && i < n && j < n && ch(i, j) !== '.';
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = { x: t.at + i * t.step + o, y: t.at + j * t.step + o, w: t.size, h: t.size, v: [0, 3, 4, 1, 2, 0, 7, 3, 4, 5, 6, 0, 1, 4][(i * 3 + j * 5) % 14] }; if (ch(i, j) === 's') blocks.push(q); if (ch(i, j) === 'r') lots.push(q); if (ch(i, j) === 'o') yards.push(q); }
    const mid = i => t.at + i * t.step - (t.step - t.size) / 2 + o; for (let k = 1; k < n; k++) for (let j = 0; j < n; j++) { if (city(k, j) || city(k - 1, j)) streets.push([mid(k), mid(j), mid(k), mid(j + 1)]); if (city(j, k) || city(j, k - 1)) streets.push([mid(j), mid(k), mid(j + 1), mid(k)]); } }
  const spot = L => (L || []).map(q => [q[0] + o, q[1] + o, q[2]]), span = (x, y, e = 0) => { for (const c of cross) { const dx = x - c.x, dy = y - c.y, ca = Math.cos(c.a), sa = Math.sin(c.a), u = dx * ca - dy * sa, v = dx * sa + dy * ca; if (Math.abs(u) < c.l / 2 + 1 + e && Math.abs(v) < c.w / 2 + e) return c; } return null; };
  return made[id] = { id: MAPS[id] ? id : 'valley', name: m.name, size: M, lo: o, hi: N - o, look: m.look, water, grid: W, gw: GW, mountK: smp(K), mountH: smp(H), mounts: mts.length, cross, span, hq: [15 + o, M - 20 + o], roads: m.roads.map(L => L.map(at)), forest: spot(m.forest), ruins: spot(m.ruins), blocks, lots, yards, streets, crags: spot(m.crags), hills: spot(m.hills), nodes: BASE.map(([k, x, y]) => [k, x + o, M - y + o]).concat(m.nodes.map(([k, x, y]) => [k, x + o, y + o])) };
}
C.MAPS = MAPS; C.MAP_ORDER = ['city', 'pass', 'lake', 'canyon', 'valley', 'rivers', 'frozen']; C.buildMap = build; if (typeof module !== 'undefined') module.exports = C;
})(typeof self !== 'undefined' ? self : globalThis);
