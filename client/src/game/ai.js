// Bot driver: follows the course with its own line, brakes for curvature ahead, takes pads, goes round the loop.
export class Driver {
  constructor(car, prog, W, seed = 0, skill = .9) { this.c = car; this.p = prog; this.W = W; this.lane = ((seed * 7.3) % 1 - .5) * 8; this.skill = skill; this.t = seed * 3; this.stuck = 0; this.rev = 0; this.seed = seed; }
  update(dt) {
    const c = this.c, T = this.p.t, s = this.p.s, v = Math.max(0, c.fwd), I = c.in; this.t += dt; const look = 9 + v * .62;
    let lane = this.lane + Math.sin(this.t * .23 + this.seed * 9) * 1.6, vmax = c.spec.top * (.86 + this.skill * .16);
    for (const l of this.W.loops) { const d = T.diff(l.s, s + look); if (d < 70 && d > -45) lane = (this.seed % 1 < .5 ? -1 : 1) * 13; }
    for (const p of this.W.pads) { const d = T.diff(p.s, s + look); if (!p.wall && d < 30 && d > -14 && Math.abs(p.lat) < 5.1 && !this.W.loops.some(l => Math.abs(T.diff(l.s, p.s)) < 80) && !this.W.walls.some(w => Math.abs(T.diff(w.s, p.s)) < 20)) lane = p.lat; }
    for (const w of this.W.walls) { const d = T.diff(s + look, w.s); if (d > -40 && d < w.len + 10) lane = -w.side * Math.min(3, Math.abs(lane)); }
    for (let d = 8; d < 30 + v * 2.6; d += 7) { const q = T.at(s + d), mu = 9.3 * (.78 + this.skill * .30), k = Math.abs(q.curv) + 1e-4, vc = Math.sqrt(mu / k), can = Math.sqrt(vc * vc + 2 * 7.5 * Math.max(0, d - 6)); if (can < vmax) vmax = can; }
    const q = T.pos(s + look, lane), dx = q.x - c.pos.x, dz = q.z - c.pos.z; const f = c._f ??= c.pos.clone(); f.set(0, 0, 1).applyQuaternion(c.q); let e = Math.atan2(dx, dz) - Math.atan2(f.x, f.z); e = Math.atan2(Math.sin(e), Math.cos(e)); // + = target to the left
    I.steer = Math.max(-1, Math.min(1, -e * 2.6)); vmax = Math.min(vmax, this.skill > .95 ? 99 : 14 + this.skill * 30) * (this.pace ?? 1); const err = vmax - v; I.gas = err > 0 ? Math.min(1, .35 + err * .25) : 0; I.brake = err < -1.5 ? Math.min(1, -err * .16) : 0; I.hand = 0; I.boost = c.boost > .45 && err > 9 && Math.abs(e) < .12 && v > 15 ? 1 : c.boosting && c.boost > .05 && err > 4 && c.turbo <= 0 ? 1 : 0;
    if (v < 2.5 && this.rev <= 0) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt * 2); if (this.rev > 0) { this.rev -= dt; I.gas = 0; I.brake = 1; I.steer = -I.steer; if (c.fwd > 1) this.rev = 0; } else if (this.stuck > 1.6 && this.rev <= 0) { this.rev = 1.3; this.tries = (this.tries || 0) + 1; this.stuck = -1; } if (v > 12) this.tries = 0;
    return this.tries > 2 || (this.p.dist > 45 && v < 14) ? this.clear() : null;
  }
  clear() { this.tries = 0; this.rev = 0; this.stuck = -1; return 'reset'; }
}
