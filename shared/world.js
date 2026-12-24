// World definition: a random course plus its set pieces. Built by the room (server, or browser when solo) and sent to every player as JSON,
// so only the terrain bake (gen.wasm, bit-exact on every device) runs locally.
export const WORLD = 2560, WATER_Y = 8, GATES = 12, LOOP_R = 13, LOOP_W = 4.6, LOOP_SHIFT = 5.2, WALL_R = 6.5, WALL_H = 6;
export const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const THEMES = {
  wadi:   { label: 'Red Wadi',      dune: .75, mesa: .10, height: 1.05, strata: 8.5, small: 1,   sand: [.70, .37, .19], rock: [.50, .22, .13], tods: ['golden', 'noon', 'dusk'] },
  empty:  { label: 'Empty Quarter', dune: 1.25, mesa: -.16, height: .8, strata: 9,   small: 1.1, sand: [.80, .54, .29], rock: [.52, .34, .22], tods: ['golden', 'noon', 'dusk'] },
  white:  { label: 'White Desert',  dune: .7, mesa: .04, height: .75, strata: 6,     small: .9,  sand: [.72, .61, .45], rock: [.66, .57, .45], tods: ['noon', 'golden', 'dusk'] },
  harrat: { label: 'Black Harrat',  dune: .85, mesa: .07, height: .95, strata: 12,   small: .8,  sand: [.62, .44, .27], rock: [.17, .13, .115], tods: ['golden', 'dusk', 'noon'] },
};
export const TODS = { golden: 'Golden hour', noon: 'Midday', dusk: 'Dusk' };
const cr = (a, b, c, d, t) => { const t2 = t * t, t3 = t2 * t; return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3); };

export class Track {
  constructor(ctrl) {
    const N = ctrl.length, raw = [];
    for (let i = 0; i < N; i++) for (let k = 0; k < 48; k++) {
      const a = ctrl[(i + N - 1) % N], b = ctrl[i], c = ctrl[(i + 1) % N], d = ctrl[(i + 2) % N], t = k / 48;
      raw.push([cr(a[0], b[0], c[0], d[0], t), cr(a[1], b[1], c[1], d[1], t)]);
    }
    let L = 0; const acc = [0];
    for (let i = 0; i < raw.length; i++) { const a = raw[i], b = raw[(i + 1) % raw.length]; L += Math.hypot(b[0] - a[0], b[1] - a[1]); acc.push(L); }
    const n = this.n = Math.round(L / 2), step = this.step = L / n; this.length = L;
    const x = this.x = new Float32Array(n), z = this.z = new Float32Array(n), dx = this.dx = new Float32Array(n), dz = this.dz = new Float32Array(n), curv = this.curv = new Float32Array(n);
    for (let i = 0, j = 0; i < n; i++) { const s = i * step; while (acc[j + 1] < s) j++; const t = (s - acc[j]) / (acc[j + 1] - acc[j]), a = raw[j], b = raw[(j + 1) % raw.length]; x[i] = a[0] + (b[0] - a[0]) * t; z[i] = a[1] + (b[1] - a[1]) * t; }
    for (let i = 0; i < n; i++) { const a = (i + n - 1) % n, b = (i + 1) % n, ex = x[b] - x[a], ez = z[b] - z[a], l = Math.hypot(ex, ez); dx[i] = ex / l; dz[i] = ez / l; }
    for (let i = 0; i < n; i++) { const a = (i + n - 4) % n, b = (i + 4) % n; curv[i] = (dx[a] * dz[b] - dz[a] * dx[b]) / (8 * step); }  // + = right-hander
    this.w = new Float32Array(n).fill(9); this.flag = {}; for (const k of ['asp', 'cany', 'pipe', 'ford', 'flat']) this.flag[k] = new Float32Array(n);
    this.startS = 0;
  }
  wrap(s) { const L = this.length; return ((s % L) + L) % L; }
  diff(a, b) { const L = this.length; let d = this.wrap(a - b); return d > L / 2 ? d - L : d; }
  at(s) {
    const f = this.wrap(s) / this.step, i = Math.floor(f) % this.n, j = (i + 1) % this.n, t = f - Math.floor(f), m = a => a[i] + (a[j] - a[i]) * t;
    const dx = m(this.dx), dz = m(this.dz), l = Math.hypot(dx, dz); return { x: m(this.x), z: m(this.z), dx: dx / l, dz: dz / l, w: m(this.w), curv: m(this.curv) };
  }
  pos(s, lat) { const p = this.at(s); return { x: p.x - p.dz * lat, z: p.z + p.dx * lat, dx: p.dx, dz: p.dz, yaw: Math.atan2(p.dx, p.dz) }; }
  nearest(px, pz, hint = -1, range = 40) {
    let best = 1e18, bi = 0; const n = this.n, a = hint < 0 ? 0 : hint - range, b = hint < 0 ? n : hint + range, st = hint < 0 ? 3 : 1;
    for (let k = a; k < b; k += st) { const i = ((k % n) + n) % n, ex = px - this.x[i], ez = pz - this.z[i], d = ex * ex + ez * ez; if (d < best) { best = d; bi = i; } }
    if (st > 1) return this.nearest(px, pz, bi, 5);
    const ex = px - this.x[bi], ez = pz - this.z[bi], al = ex * this.dx[bi] + ez * this.dz[bi];
    return { i: bi, s: this.wrap(bi * this.step + al), lat: -ex * this.dz[bi] + ez * this.dx[bi], dist: Math.sqrt(best) };
  }
  paint(name, s0, s1, fade = 40, v = 1) {
    const a = this.flag[name] || this.w, len = this.wrap(s1 - s0);
    for (let k = -Math.ceil(fade / this.step); k <= (len + fade) / this.step; k++) {
      const d = k * this.step, t = Math.min(1, Math.max(0, Math.min((d + fade) / fade, (len + fade - d) / fade))), e = t * t * (3 - 2 * t), i = ((Math.round(s0 / this.step) + k) % this.n + this.n) % this.n;
      if (name === 'w') a[i] += (v - a[i]) * e; else a[i] = Math.max(a[i], v * e);
    }
  }
  grid(i) { const p = this.pos(this.startS - 10 - Math.floor(i / 2) * 9.5 - (i % 2) * 4.5, i % 2 ? 3.6 : -3.6); return { x: p.x, z: p.z, yaw: p.yaw }; }
}

// Lap progress for one car. Gates must be crossed in order, so cutting across the desert gains nothing.
export class Progress {
  constructor(track) { this.t = track; this.hint = -1; this.lap = 0; this.gate = 0; this.rel = 0; this.lat = 0; this.dist = 0; this.s = 0; this.delta = 0; this.last = null; this.airGate = 0; }
  update(x, z) {
    const T = this.t; let n = T.nearest(x, z, this.hint); if (n.dist > 60) { const g = T.nearest(x, z); if (g.dist < n.dist - 15) n = g; }
    this.hint = n.i; this.lat = n.lat; this.dist = n.dist; this.s = n.s; const L = T.length, rel = T.wrap(n.s - T.startS); let ev = null;
    if (this.last !== null) {
      const d = this.delta = T.diff(rel, this.last);
      if (n.dist < 34 && Math.abs(d) < 80) { const nx = (this.gate + 1) % GATES, tg = T.diff(rel, nx * L / GATES); if (tg >= 0 && tg < 120) { this.gate = nx; ev = 'gate'; if (!nx) { this.lap++; ev = 'lap'; } } }
    }
    this.last = rel; this.rel = rel; return ev;
  }
  get total() { const L = this.t.length, gs = this.gate * L / GATES; return this.lap * L + gs + Math.min(this.t.diff(this.rel, gs), L / GATES); }
}

const A = ['Wadi', 'Umm', 'Jebel', 'Khor', 'Rub', 'Ras', 'Bir', 'Naqa', 'Ain', 'Qalat'], Bn = ['Al Sarab', 'Zekreet', 'Al Nar', 'Sumood', 'Al Rimal', 'Nujoom', 'Al Saqr', 'Hisma', 'Al Ghada', 'Barq', 'Al Fahd', 'Dhahab', 'Al Reeh', 'Qamar', 'Shiraa'];

function tryCourse(r) {
  const K = 12 + Math.floor(r() * 5), pts = [], ph = r() * 6.283, ecc = .75 + r() * .35, rot = r() * 3.14;
  for (let i = 0; i < K; i++) {
    const a = ph + (i + (r() - .5) * .55) / K * 6.2832, R = 480 + r() * 500, X = Math.cos(a) * R * 1.05, Z = Math.sin(a) * R * ecc;
    pts.push([X * Math.cos(rot) - Z * Math.sin(rot), X * Math.sin(rot) + Z * Math.cos(rot)]);
  }
  for (let it = 0; it < 30; it++) {
    const T = new Track(pts); let bad = false;
    for (let i = 0; i < T.n; i += 4) if (Math.abs(T.curv[i]) > 1 / 52) { bad = true; const k = Math.round(i / T.n * K) % K, a = pts[(k + K - 1) % K], b = pts[k], c = pts[(k + 1) % K]; b[0] = b[0] * .94 + (a[0] + c[0]) * .03; b[1] = b[1] * .94 + (a[1] + c[1]) * .03; }
    if (bad) continue;
    if (T.length < 3600 || T.length > 5600) return null;
    for (let i = 0; i < T.n; i += 8) { if (Math.max(Math.abs(T.x[i]), Math.abs(T.z[i])) > 1090) return null; for (let j = i + 110; j < Math.min(T.n, i + T.n - 110); j += 8) if (Math.hypot(T.x[i] - T.x[j], T.z[i] - T.z[j]) < 120) return null; }
    return pts;
  }
  return null;
}
export function makeWorld(seed, theme = 'random', tod = 'random') {
  const r = rng(seed); let pts; do pts = tryCourse(r); while (!pts); pts = pts.map(p => p.map(v => Math.round(v * 10) / 10)); if (r() < .5) pts.reverse();
  const T = new Track(pts), L = T.length, keys = Object.keys(THEMES), th = THEMES[theme] ? theme : keys[Math.floor(r() * keys.length)], tods = ['golden', 'golden', 'noon', 'dusk'];
  const mean = (s, a, b) => { let m = 0, c = 0; for (let d = a; d <= b; d += 8) { m = Math.max(m, Math.abs(T.at(s + d).curv)); c++; } return m; };
  let bs = 0, bv = 9; for (let s = 0; s < L; s += 12) { const v = mean(s, -110, 170); if (v < bv) { bv = v; bs = s; } }
  const W = { seed, name: A[Math.floor(r() * A.length)] + ' ' + Bn[Math.floor(r() * Bn.length)], theme: th, tod: TODS[tod] ? tod : tods[Math.floor(r() * 4)], ctrl: pts, start: Math.round(bs), sec: [], loops: [], walls: [], ramps: [], pads: [], rings: [], boxes: [], lake: null, phase: r() * 6, wind: .3 + r() * .7 };
  const used = [[bs - 160, bs + 200]]; const free = (a, b) => used.every(([c, d]) => { const w = T.wrap(a - c), l = d - c; return w > l && T.wrap(c - a) > b - a; }), take = (a, b) => used.push([a, b]);
  const find = (len, ok, tries = 60) => { for (let i = 0; i < tries; i++) { const s = Math.round(r() * L); if (free(s, s + len) && ok(s)) { take(s, s + len); return s; } } return null; };
  const rnd = v => Math.round(v * 10) / 10;
  // big sections: canyon, half-pipe, oasis ford
  W.sec.push(['asp', rnd(bs - 230), rnd(bs + 260)]);
  { const l = 380 + r() * 260, s = find(l, () => true); if (s !== null) { W.sec.push(['cany', s, rnd(s + l)]); used.pop(); used.push([s + l * .3, s + l * .4]); } }
  if (r() < .8) { const s = find(240, s => mean(s, 0, 240) < 1 / 70); if (s !== null) W.sec.push(['pipe', s, s + 240]); }
  if (r() < .85) { const s = find(330, s => mean(s, 60, 270) < 1 / 80); if (s !== null) { const R = 92 + r() * 34, side = r() < .5 ? -1 : 1, p = T.pos(s + 165, side * R * .35); W.lake = { x: rnd(p.x), z: rnd(p.z), r: rnd(R) }; W.sec.push(['ford', s + 165 - 62, s + 165 + 62]); } }
  // stunts
  const nLoop = r() < .75 ? 1 : 2; for (let i = 0; i < nLoop; i++) { const s = find(190, s => mean(s, 10, 180) < 1 / 170, 300); if (s !== null) { W.loops.push({ s: s + 95 }); W.pads.push({ s: s + 30, lat: -LOOP_SHIFT }, { s: s + 48, lat: -LOOP_SHIFT }); } }
  for (let i = 0; i < 3; i++) { const l = 130 + r() * 60, s = find(l, s => { let k = 0, g = 1; for (let d = 0; d <= l; d += 10) { const c = T.at(s + d).curv; k += c; if (Math.abs(c) > 1 / 54) g = 0; } return g && Math.abs(k) / (l / 10) > 1 / 210; }, 200); if (s !== null) { const c = T.at(s + l / 2).curv, side = c > 0 ? -1 : 1; W.walls.push({ s: s, len: rnd(l), side }); W.pads.push({ s: s + 6, lat: side * 5, }, { s: rnd(s + l * .45), lat: side, wall: 1 }); } }
  for (let i = 0; i < 4; i++) { const s = find(170, s => mean(s, 20, 170) < 1 / 200, 260); if (s !== null) { const big = r() < .5; W.ramps.push({ s: s + 40, lat: rnd((r() - .5) * 7), w: big ? 4.4 : 3.2, len: big ? 13 : 9, h: big ? 3.1 : 1.9 }); const q = W.ramps[W.ramps.length - 1]; W.pads.push({ s: s + 8, lat: q.lat }); W.rings.push({ s: s + (big ? 88 : 74), lat: q.lat, h: big ? 6.2 : 4.4 }); } }
  for (let i = 0; i < 9; i++) { const s = find(24, () => true); if (s !== null) W.pads.push({ s: s + 12, lat: rnd((r() - .5) * 9) }); }
  const nb = Math.floor(L / 560); for (let i = 0; i < nb; i++) { const s = bs + 300 + i * (L - 420) / nb; W.boxes.push(rnd(T.wrap(s))); }
  W.length = Math.round(L); return W;
}
export function trackOf(W) {
  const T = new Track(W.ctrl); T.startS = W.start;
  for (const [k, a, b] of W.sec) T.paint(k, a, b, k === 'cany' ? 60 : k === 'ford' ? 45 : k === 'pipe' ? 45 : 60);
  T.paint('flat', W.start - 90, W.start + 60, 60); T.paint('w', W.start - 80, W.start + 40, 50, 11);
  for (const l of W.loops) { T.paint('flat', l.s - 45, l.s + 45, 50); T.paint('w', l.s - 40, l.s + 40, 45, 17); }
  for (const w of W.walls) T.paint('flat', w.s, w.s + w.len, 40, .85);
  for (const [k, a, b] of W.sec) if (k === 'cany') T.paint('w', a, b, 40, 7.6);
  return T;
}
export function genParams(W, T) {
  const th = THEMES[W.theme], P = new Float32Array(32); P.set([W.seed % 1e6, T.n, W.lake?.x || 0, W.lake?.z || 0, W.lake?.r || 0, WATER_Y, th.dune, th.mesa, W.phase, W.wind, th.height, th.strata, th.small]);
  const R = new Float32Array(T.n * 8), F = T.flag; for (let i = 0; i < T.n; i++) R.set([T.x[i], T.z[i], T.w[i], F.asp[i], F.cany[i], F.pipe[i], F.ford[i], F.flat[i]], i * 8);
  return { P, R };
}
// The whole bake. `step(progress)` may be async to let a worker report back.
export function bake(wasm, W, step = () => { }) {
  const e = wasm.exports, T = trackOf(W), { P, R } = genParams(W, T), mem = () => e.memory.buffer; e._initialize?.();
  new Float32Array(mem(), e.params(), 32).set(P); new Float32Array(mem(), e.track(), R.length).set(R); const N = e.size();
  e.begin(); e.field(); step(.12); for (let y = 0; y < N; y += 160) { e.shapes(y, Math.min(N, y + 160)); step(.12 + .4 * y / N); }
  e.road(); e.erode(260000); step(.68); e.carve(); e.slump(70); step(.86); const M = N / 2; e.masks(0, M); step(1);
  return { N, h: new Float32Array(mem(), e.height(), N * N).slice(), mask: new Uint8Array(mem(), e.mask(), M * M * 4).slice() };
}
