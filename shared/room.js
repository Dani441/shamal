// One race room. Knows nothing about sockets: the Node server runs it for online play, the browser runs the same code for solo play.
import { makeWorld, trackOf, Progress, THEMES, TODS } from './world.js';
export const MAXP = 8, CAR_BYTES = 42, TRUCK_IDS = ['sandstorm', 'oryx', 'behemoth'];
export const ITEMS = ['nitro', 'shield', 'shock', 'devil'];
const BOTS = ['Saluki', 'Barchan', 'Haboob', 'Simoom', 'Ghaf', 'Dhub', 'Mirage', 'Khamsin', 'Falaj', 'Sidr', 'Caracal', 'Zephyr'];
const PAINT = ['#c8371b', '#e8a013', '#1f6f8b', '#e9e2d0', '#20262b', '#4d7a3a', '#7a2f6b', '#2e4fc4', '#d96a9a', '#0fa39a'];
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, n);
export const cleanLook = l => ({ truck: TRUCK_IDS.includes(l?.truck) ? l.truck : 'sandstorm', paint: /^#[0-9a-f]{6}$/i.test(l?.paint) ? l.paint : PAINT[0], livery: Math.max(0, Math.min(3, l?.livery | 0)), num: Math.max(0, Math.min(999, l?.num | 0)) });
export const cleanName = n => clean(n, 14) || 'Driver';
export class Room {
  constructor(code, { pub = false, solo = false, now = Date.now } = {}) { this.code = code; this.pub = pub; this.solo = solo; this.now = now; this.P = new Map(); this.state = 'lobby'; this.set = { laps: 2, theme: 'random', tod: 'random', bots: 5, mode: 'race', skill: 1 }; this.nid = 1; this.chat = []; this.timer = 0; this.reroll(); }
  reroll() { this.world = makeWorld((Math.random() * 2 ** 31) | 0, this.set.theme, this.set.tod); }
  humans() { return [...this.P.values()].filter(p => !p.bot); }
  all(m) { for (const p of this.P.values()) p.send?.(m); }
  info() { return { code: this.code, n: this.humans().length, state: this.state, map: this.world.name, theme: this.world.theme, mode: this.set.mode, laps: this.set.laps, host: [...this.P.values()].find(p => p.id === this.host)?.name }; }
  lobby() { return { t: 'room', code: this.code, pub: this.pub, solo: this.solo, state: this.state, host: this.host, set: this.set, world: this.world, auto: this.autoAt || 0, players: [...this.P.values()].map(p => ({ id: p.id, name: p.name, look: p.look, bot: !!p.bot, ready: !!p.ready, owner: p.owner, racing: !!p.prog })) }; }
  push() { this.all(this.lobby()); }
  id() { while (this.P.has(this.nid)) this.nid = this.nid % 250 + 1; const i = this.nid; this.nid = this.nid % 250 + 1; return i; }
  join(name, look, send, bin) {
    if (this.humans().length >= MAXP) return null; const p = { id: this.id(), name: cleanName(name), look: cleanLook(look), send, bin, ready: false, seen: this.now() }; this.P.set(p.id, p); if (!this.host) this.host = p.id; send({ t: 'you', id: p.id }); this.push(); return p;
  }
  leave(id) {
    const p = this.P.get(id); if (!p) return; this.P.delete(id); const h = this.humans(); if (!h.length) return; if (this.host === id) this.host = h[0].id; const run = h.find(q => q.prog) || h[0]; for (const b of this.P.values()) if (b.owner === id) b.owner = run.id; this.sys(`${p.name} left`); this.push();
    if (this.state === 'race' && !h.some(q => q.prog)) this.toLobby();
  }
  sys(m) { this.all({ t: 'chat', from: 0, name: '', m }); }
  msg(p, m) {
    p.seen = this.now(); const host = p.id === this.host, idle = this.state === 'lobby' || this.state === 'results';
    switch (m.t) {
      case 'look': p.look = cleanLook(m.look); if (m.name) p.name = cleanName(m.name); this.push(); break;
      case 'ready': if (idle) { p.ready = !!m.v; this.push(); } break;
      case 'chat': { const s = clean(m.m, 120), n = this.now(); if (!s || n - (p.lastChat || 0) < 600) break; p.lastChat = n; this.all({ t: 'chat', from: p.id, name: p.name, m: s }); break; }
      case 'set': if (host && idle) { const s = m.set || {}, S = this.set; let w = false; if (s.laps) S.laps = Math.max(1, Math.min(5, s.laps | 0)); if (s.bots !== undefined) S.bots = Math.max(0, Math.min(7, s.bots | 0)); if (s.skill !== undefined) S.skill = Math.max(0, Math.min(2, s.skill | 0)); if (s.mode) S.mode = s.mode === 'knockout' ? 'knockout' : 'race'; if (s.theme && (THEMES[s.theme] || s.theme === 'random') && s.theme !== S.theme) { S.theme = s.theme; w = true; } if (s.tod && (TODS[s.tod] || s.tod === 'random') && s.tod !== S.tod) { S.tod = s.tod; w = true; } if (s.reroll || w) this.reroll(); if (s.pub !== undefined) this.pub = !!s.pub; this.push(); } break;
      case 'kick': if (host && m.id !== p.id) { const k = this.P.get(m.id); if (k && !k.bot) { k.send({ t: 'kicked' }); this.leave(k.id); k.gone = true; } } break;
      case 'start': if (host && idle) this.start(); break;
      case 'loaded': if (m.seed === this.world.seed) { p.loaded = m.seed; } break;
      case 'box': this.box(p, m); break;
      case 'use': this.use(p, m); break;
      case 'again': if (this.state === 'results' && host) { this.state = 'lobby'; this.push(); } break;
      case 'quit': if (p.prog) { p.prog = null; for (const b of this.P.values()) if (b.owner === p.id) { const o = this.humans().find(q => q.prog); if (o) b.owner = o.id; } this.push(); if (!this.humans().some(q => q.prog) && this.state === 'race') this.toLobby(); } break;
    }
  }
  start() {
    this.autoAt = 0; for (const [i, b] of this.P) if (b.bot) this.P.delete(i); const h = this.humans(), n = Math.min(this.set.bots, MAXP - h.length), names = BOTS.slice().sort(() => Math.random() - .5);
    for (let i = 0; i < n; i++) { const id = this.id(); this.P.set(id, { id, bot: true, name: names[i], owner: h[i % h.length].id, skill: [.72, .88, 1.02][this.set.skill] + Math.random() * .08, look: { truck: TRUCK_IDS[(Math.random() * 3) | 0], paint: PAINT[(Math.random() * 10) | 0], livery: (Math.random() * 4) | 0, num: 2 + (Math.random() * 97 | 0) } }); }
    this.track = trackOf(this.world); this.state = 'loading'; this.loadBy = this.now() + 45000; this.box8 = new Map(); for (const p of this.P.values()) { p.prog = new Progress(this.track); p.fin = 0; p.out = 0; p.item = null; p.raw = null; p.ready = false; p.laps = []; p.gone_ = 0; } this.push();
  }
  toLobby() { this.state = 'lobby'; for (const [i, b] of this.P) { if (b.bot) this.P.delete(i); else { b.prog = null; b.ready = false; b.loaded = 0; } } this.reroll(); this.push(); }
  begin() {
    const L = [...this.P.values()].filter(p => p.prog), order = L.filter(p => p.bot).concat(L.filter(p => !p.bot).sort(() => Math.random() - .5)); this.goAt = this.now() + 5200; this.state = 'count'; this.koAt = this.goAt + 40000; this.endAt = 0; this.all({ t: 'go', at: this.goAt, now: this.now(), grid: order.map(p => p.id), bots: L.filter(p => p.bot).map(p => ({ id: p.id, skill: p.skill })) });
  }
  // binary car state: u8 kind, then CAR_BYTES per car. byte 0 of a car = id, bytes 2..5 = sender's estimate of server time (u32), 6..17 = position
  state_(p, buf) {
    if (this.state !== 'race' && this.state !== 'count') return; const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), n = Math.min(MAXP, Math.floor((buf.byteLength - 1) / CAR_BYTES)); p.seen = this.now();
    for (let i = 0; i < n; i++) { const o = 1 + i * CAR_BYTES, id = dv.getUint8(o), c = this.P.get(id); if (!c || !c.prog || (id !== p.id && c.owner !== p.id)) continue; const x = dv.getFloat32(o + 6, true), y = dv.getFloat32(o + 10, true), z = dv.getFloat32(o + 14, true); if (!(Math.abs(x) < 9000 && Math.abs(z) < 9000 && Math.abs(y) < 2000)) continue; c.raw = buf.slice(o, o + CAR_BYTES); c.x = x; c.y = y; c.z = z; c.at = this.now(); if (this.state === 'race') this.advance(c); }
  }
  advance(c) {
    if (c.fin || c.out) return; const n = this.now(), dt = Math.max(.02, (n - (c.pt || n - 50)) / 1000); if (c.px !== undefined && c.pt && Math.hypot(c.x - c.px, c.z - c.pz) > 125 * dt + 45) { c.px = c.x; c.pz = c.z; c.pt = n; c.prog.last = null; return; } c.px = c.x; c.pz = c.z; c.pt = n;
    if (c.prog.update(c.x, c.z) === 'lap') { const t = n - this.goAt; c.laps.push(t - (c.laps.length ? c.lapT : 0)); c.lapT = t; const best = Math.min(...c.laps); this.all({ t: 'lap', id: c.id, lap: c.prog.lap, time: c.laps[c.laps.length - 1], best }); if (this.set.mode === 'race' && c.prog.lap >= this.set.laps) this.finish(c, t); }
  }
  finish(c, t) { c.fin = t; const pos = [...this.P.values()].filter(p => p.fin).length; c.place = pos; this.all({ t: 'fin', id: c.id, time: t, place: pos }); if (!this.endAt || !this.humans().some(p => p.prog && !p.fin && !p.out)) this.endAt = Math.min(this.endAt || 1e15, this.now() + (this.humans().some(p => p.prog && !p.fin && !p.out) ? 45000 : 6000)); }
  ranking() { return [...this.P.values()].filter(p => p.prog).sort((a, b) => (a.fin && b.fin) ? a.fin - b.fin : a.fin ? -1 : b.fin ? 1 : (a.out ? 200 - a.out : 0) - (b.out ? 200 - b.out : 0) || b.prog.total - a.prog.total); }
  box(p, m) { const c = m.id === p.id ? p : this.P.get(m.id); if (this.state !== 'race' || !c || (c !== p && c.owner !== p.id) || c.out) return; const b = m.box | 0, n = this.now(); if (b < 0 || b >= this.world.boxes.length * 4 || (this.box8.get(b) || 0) > n) return; this.box8.set(b, n + 9000); this.all({ t: 'box', box: b, on: false }); if (c.item) return; const R = this.ranking(), r = R.indexOf(c) / Math.max(1, R.length - 1), w = [3, 2, 2, r < .01 ? 0 : 1 + r * 3.5]; let q = Math.random() * w.reduce((a, b) => a + b); let k = 0; while ((q -= w[k]) > 0 && k < 3) k++; c.item = ITEMS[k]; p.send({ t: 'item', id: c.id, item: c.item }); }
  use(p, m) {
    const c = m.id === p.id ? p : this.P.get(m.id); if (this.state !== 'race' || !c || (c !== p && c.owner !== p.id) || !c.item || c.out) return; const it = c.item, n = this.now(); c.item = null; const e = { t: 'fx', item: it, id: c.id, x: c.x, y: c.y, z: c.z }; if (it === 'shield') c.shield = n + 8000;
    if (it === 'devil') { const R = this.ranking(), i = R.indexOf(c), T = R.slice(0, i).reverse().find(q => !q.fin && !q.out) || R.slice(i + 1).find(q => !q.fin && !q.out); if (!T) return; e.to = T.id; e.dur = Math.max(900, Math.min(5200, Math.hypot(T.x - c.x, T.z - c.z) / 60 * 1000 + 700)); (this.dev ||= []).push({ at: n + e.dur, id: T.id, from: c.id }); }
    this.all(e);
  }
  tick() {
    const n = this.now(); for (const p of this.humans()) if (!this.solo && n - p.seen > 25000) { this.leave(p.id); p.gone = true; }
    if (this.state === 'lobby' && this.pub && !this.solo) { const h = this.humans(); if (h.length && h.every(p => p.ready)) this.start(); else if (h.length > 1 && !this.autoAt) { this.autoAt = n + 60000; this.push(); } else if (h.length < 2 && this.autoAt) { this.autoAt = 0; this.push(); } else if (this.autoAt && n > this.autoAt) this.start(); }
    if (this.state === 'results' && !this.solo && n > this.resAt) { this.state = 'lobby'; this.push(); }
    if (this.state === 'race' && !this.solo && n - (this.ownAt || 0) > 1000) { this.ownAt = n; let ch = 0; const live = this.humans().filter(p => p.prog && n - (p.at || 0) < 1500); for (const b of this.P.values()) if (b.bot && b.prog && live.length && !live.some(p => p.id === b.owner)) { b.owner = live[0].id; ch = 1; } if (ch) this.push(); }
    if (this.state === 'loading') { const h = this.humans().filter(p => p.prog); if (h.length && (h.every(p => p.loaded === this.world.seed) || (n > this.loadBy && h.some(p => p.loaded === this.world.seed)))) this.begin(); else if (n > this.loadBy + 60000) this.toLobby(); }
    if (this.state === 'count' && n >= this.goAt) this.state = 'race';
    if (this.state === 'race' || this.state === 'count') {
      const L = [...this.P.values()].filter(p => p.prog && p.raw); if (L.length && n - (this.sent || 0) >= 48) { this.sent = n; const b = new Uint8Array(1 + L.length * CAR_BYTES); b[0] = 2; L.forEach((p, i) => b.set(p.raw, 1 + i * CAR_BYTES)); for (const p of this.humans()) if (p.prog) p.bin?.(b); }
      if (n - (this.ranked || 0) > 400) { this.ranked = n; const R = this.ranking(); this.all({ t: 'rank', r: R.map(p => [p.id, p.prog.lap, Math.round(p.prog.total), p.fin || 0, p.out ? 1 : 0]), ko: this.set.mode === 'knockout' ? this.koAt : 0, end: this.endAt || 0 }); }
      for (const [b, t] of this.box8) if (t < n) { this.box8.delete(b); this.all({ t: 'box', box: b, on: true }); }
      if (this.dev?.length) this.dev = this.dev.filter(d => { if (d.at > n) return true; const c = this.P.get(d.id); if (c) { const ok = (c.shield || 0) > n; this.all({ t: 'hit', id: d.id, from: d.from, blocked: ok }); } return false; });
      if (this.state === 'race' && this.set.mode === 'knockout' && n > this.koAt) { const L = this.ranking().filter(p => !p.out); if (L.length > 1) { const x = L[L.length - 1]; x.out = 100 - L.length + 1; this.all({ t: 'out', id: x.id, left: L.length - 1 }); } this.koAt = n + 22000; const A = this.ranking().filter(p => !p.out); if (A.length <= 1 && !this.endAt) { if (A[0]) { A[0].fin = n - this.goAt; A[0].place = 1; this.all({ t: 'fin', id: A[0].id, time: A[0].fin, place: 1, ko: true }); } this.endAt = n + 6000; } else if (!this.humans().some(p => p.prog && !p.out) && !this.endAt) this.endAt = n + 7000; }
      if (this.state === 'race' && this.endAt && n > this.endAt) this.results();
    }
  }
  results() { if (this.set.mode === 'race') for (const p of this.P.values()) if (p.bot && p.prog && !p.fin) { const t = this.now() - this.goAt, d = Math.max(200, p.prog.total); p.fin = Math.round(t * this.set.laps * this.track.length / Math.min(d, this.set.laps * this.track.length - 20)); }
    const R = this.ranking(); this.state = 'results'; this.all({ t: 'results', mode: this.set.mode, r: R.map((p, i) => ({ id: p.id, name: p.name, bot: !!p.bot, look: p.look, place: i + 1, time: p.fin || 0, best: p.laps?.length ? Math.min(...p.laps) : 0, out: !!p.out, dnf: !p.fin && !p.out })) }); for (const [i, b] of this.P) if (b.bot) this.P.delete(i); else { b.prog = null; b.ready = false; b.loaded = 0; } this.reroll(); this.push(); this.resAt = this.now() + 20000; }
}
// ---------- car state packing (client side)
export function pack(dv, o, c) { dv.setUint8(o, c.id); dv.setUint8(o + 1, c.flags); dv.setUint32(o + 2, c.t >>> 0, true); dv.setFloat32(o + 6, c.pos.x, true); dv.setFloat32(o + 10, c.pos.y, true); dv.setFloat32(o + 14, c.pos.z, true); const q = v => Math.max(-32767, Math.min(32767, Math.round(v))); ['x', 'y', 'z', 'w'].forEach((k, i) => dv.setInt16(o + 18 + i * 2, q(c.q[k] * 32767), true)); ['x', 'y', 'z'].forEach((k, i) => { dv.setInt16(o + 26 + i * 2, q(c.vel[k] * 250), true); dv.setInt16(o + 32 + i * 2, q(c.w[k] * 3000), true); }); dv.setInt8(o + 38, Math.round(c.steer * 180)); dv.setUint8(o + 39, Math.round(c.gas * 255)); dv.setUint8(o + 40, Math.min(255, Math.round(c.rpm / 30))); dv.setInt8(o + 41, Math.max(-127, Math.min(127, Math.round(c.ws)))); }
export function unpack(dv, o) { const i = k => dv.getInt16(o + k, true); return { id: dv.getUint8(o), flags: dv.getUint8(o + 1), t: dv.getUint32(o + 2, true), pos: [dv.getFloat32(o + 6, true), dv.getFloat32(o + 10, true), dv.getFloat32(o + 14, true)], q: [i(18) / 32767, i(20) / 32767, i(22) / 32767, i(24) / 32767], vel: [i(26) / 250, i(28) / 250, i(30) / 250], w: [i(32) / 3000, i(34) / 3000, i(36) / 3000], steer: dv.getInt8(o + 38) / 180, gas: dv.getUint8(o + 39) / 255, rpm: dv.getUint8(o + 40) * 30, ws: dv.getInt8(o + 41) }; }
