// Driving help. Reads the road ahead and tells the truck how to follow it; the player's own steering always wins.
import { LOOP_SHIFT } from '../../../shared/world.js';
export const HELP = { easy: 2, normal: 1, pro: 0 };
const cl = (x, a, b) => x < a ? a : x > b ? b : x;
export const cornerSpeed = (T, s, v, grip) => { let m = 99; for (let d = 6; d < 26 + v * 2.4; d += 7) { const k = Math.abs(T.at(s + d).curv) + 1e-4, c = Math.sqrt(grip / k), can = Math.sqrt(c * c + 2 * 8.5 * Math.max(0, d - 8)); if (can < m) m = can; } return m; };
const facing0 = (c, h) => c.vel.x * h.dx + c.vel.z * h.dz > 0 ? 1 : 0;
export function guide(c, p, W, f) {
  const G = c.guide ??= { steer: 0, vmax: 99, on: false }, T = p.t, v = Math.max(0, c.fwd), s = p.s; if (!c.help || p.dist > 60) { G.on = false; G.vmax = 99; G.pull = G.air = null; return G; }
  const w = T.at(s).w, look = 9 + v * .52, edge = Math.max(3, w - 2.6); let lane = cl(p.lat, -edge, edge), free = false, pk = 0;
  for (const l of W.loops) { const d = T.diff(l.s, s); if (d > -16 && d < 70 + v * 1.4) { if (c.surf) lane = p.lat; else if (p.lat < 1.5) lane = -LOOP_SHIFT; else lane = 12.5; if (!c.surf && d > 4) pk = Math.max(pk, cl((62 + v - d) / 40, 0, 1)); } }
  for (const r of W.ramps) { const d = T.diff(r.s, s); if (d > -r.len * .6 && d < 50 + v) { const o = p.lat - r.lat; lane = Math.abs(o) < r.w + 1 ? (pk = Math.max(pk, cl((45 + v * .5 - d) / 25, 0, 1)), r.lat) : cl(p.lat, o > 0 ? r.lat + r.w + 2.6 : -edge, o > 0 ? edge + 1 : r.lat - r.w - 2.6); } }
  for (const q of W.walls) { const d = T.diff(s, q.s); const ol = p.lat * q.side; if (d > -55 && d < q.len - 30 && ol > 2.4 && !c.surf) { lane = q.side * (w - (d < 16 ? 4.6 : 1.6)); pk = d < 20 || ol > w - 1.6 ? 2 : 1; } if (d > 20 && d < q.len + 4 && ol > w - 4 || c.surf?.k === 'wall') free = true; }
  const q = T.pos(s + look, lane), dx = q.x - c.pos.x, dz = q.z - c.pos.z; f.set(0, 0, 1).applyQuaternion(c.q); let e = Math.atan2(dx, dz) - Math.atan2(f.x, f.z); e = Math.atan2(Math.sin(e), Math.cos(e));
  const h = T.at(s); if (pk > 0) { const P = G.pull = G.P ??= {}; P.x = -h.dz; P.z = h.dx; P.e = lane - p.lat; P.k = pk; } else G.pull = null; G.tx = h.dx; G.tz = h.dz; const Ar = G.air = G.A ??= {}; Ar.x = -h.dz; Ar.z = h.dx; Ar.e = cl(p.lat, -edge * .55, edge * .55) - p.lat; Ar.cf = facing0(c, h) * T.at(s + v * .2).curv * v * v; const facing = f.x * T.at(s).dx + f.z * T.at(s).dz; G.on = !free && !c.surf && facing > -.2 && v > 3; G.steer = Math.atan2(4 * c.spec.wb * Math.sin(-e), Math.hypot(dx, dz)); G.vmax = facing > .2 && !free && !c.surf ? cornerSpeed(T, s, v, c.help > 1 ? 11.5 : 13.5) : 99; return G;
}
