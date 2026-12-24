import * as THREE from 'three';
import { WATER_Y } from '../../../shared/world.js';
// Monster-truck rigid body at 120 Hz: long-travel suspension, combined-slip tyres on spinning wheels, geared engine, AWD.
export const TRUCKS = {
  sandstorm: { label: 'Sandstorm', blurb: 'Balanced pickup', mass: 1900, power: 1.0, grip: 1.0, top: 62, wb: 1.72, tw: 1.22, stats: [7, 7, 7] },
  oryx:      { label: 'Oryx',      blurb: 'Light, quick off the line', mass: 1550, power: .93, grip: 1.07, top: 58, wb: 1.60, tw: 1.18, stats: [6, 9, 9] },
  behemoth:  { label: 'Behemoth',  blurb: 'Heavy, fastest flat out', mass: 2500, power: 1.42, grip: .96, top: 67, wb: 1.82, tw: 1.28, stats: [9, 5, 5] },
};
const G = 9.81, DT = 1 / 120, WR = .78, REST = .62, TRAVEL = .62, GEARS = [0, 30, 20.5, 15.2, 12, 9.9, 8.5], V = THREE.Vector3;
const a = new V(), b = new V(), c = new V(), n = new V(), f = new V(), r = new V(), u = new V(), F = new V(), Tq = new V(), tmp = new V(), pr = { d: 0, nx: 0, ny: 1, nz: 0 }, q = new THREE.Quaternion();
const clamp = (x, l, h) => x < l ? l : x > h ? h : x;
export class Car {
  constructor(type = 'sandstorm') {
    this.pos = new V(); this.vel = new V(); this.q = new THREE.Quaternion(); this.w = new V(); this.in = { steer: 0, gas: 0, brake: 0, hand: 0, boost: 0 }; this.steer = 0; this.gear = 1; this.rpm = 900; this.boost = .5; this.acc = 0; this.fwd = 0; this.air = 0; this.shiftT = 0; this.turbo = 0; this.shield = 0; this.spin = 0; this.ev = []; this.wet = 0; this.surf = null; this.drift = 0; this.assist = 1; this.help = 0; this.setType(type);
    this.wheels = [0, 1, 2, 3].map(i => ({ i, front: i < 2, side: i % 2 ? 1 : -1, w: 0, rot: 0, len: REST, prev: REST, load: 0, on: false, sx: 0, sy: 0, slip: 0, p: new V(), n: new V(0, 1, 0), v: new V(), st: null, deep: 0 }));
  }
  setType(t) { const s = this.spec = TRUCKS[t] || TRUCKS.sandstorm; this.type = t; this.I = new V(s.mass * 1.55, s.mass * 1.75, s.mass * .72); }
  place(x, y, z, yaw) { this.pos.set(x, y, z); this.vel.set(0, 0, 0); this.w.set(0, 0, 0); this.q.setFromAxisAngle(tmp.set(0, 1, 0), yaw); this.wheels.forEach(w => { w.w = 0; w.len = w.prev = REST; }); this.gear = 1; this.steer = 0; this.air = 0; this.spin = 0; this.turbo = 0; }
  addForce(px, py, pz) { F.x += f_.x; F.y += f_.y; F.z += f_.z; Tq.x += py * f_.z - pz * f_.y; Tq.y += pz * f_.x - px * f_.z; Tq.z += px * f_.y - py * f_.x; }
  update(dt, g, others) { this.acc = Math.min(this.acc + dt, .1); while (this.acc >= DT) { this.acc -= DT; this.step(g, others); } }
  step(g, others) {
    const S = this.spec, I = this.in, m = S.mass; f.set(0, 0, 1).applyQuaternion(this.q); u.set(0, 1, 0).applyQuaternion(this.q); r.set(-1, 0, 0).applyQuaternion(this.q); // r = driver's right (z forward, y up)
    const vf = this.fwd = this.vel.dot(f), sp = this.speed = this.vel.length(), near = g.near(this.pos.x, this.pos.z); this.near = near;
    // steering narrows with speed; a little counter-steer help keeps slides catchable
    const slipA = sp > 4 ? Math.atan2(this.vel.dot(r), Math.abs(vf) + .5) : 0, max = .62 / (1 + Math.max(0, sp - 6) * .043); const H = this.help, gd = this.guide, spun = this.spin > 0; const onLoop = this.surf?.k === 'loop' || this.loopT > .02 && this.air < .6; let us = I.steer * (onLoop ? 1 - H * .42 : 1); if (H && !onLoop && gd?.on && !spun) { const au = clamp(gd.steer / max, -1, 1) * (H > 1 ? .5 : .3), k = Math.min(1, Math.abs(us)); us = clamp(us * (H > 1 ? .72 : .85) + au * (1 - k * (Math.sign(au) === Math.sign(us) ? .45 : .8)), -1, 1); } this.us = us; let tgt = us * max + clamp(slipA * .55 * this.assist, -.35, .35) * (vf > 0 ? 1 : 0); this.steer += clamp(tgt - this.steer, -DT * 4.2, DT * 4.2);
    F.set(0, -m * G, 0); Tq.set(0, 0, 0); const wasOn = this.nOn; let on = 0, stick = null, slipSum = 0; this.wet = 0; this.surf = null;
    // ---- engine
    const dw = (this.wheels[0].w + this.wheels[1].w + this.wheels[2].w + this.wheels[3].w) / 4; let rpm = Math.abs(dw) * GEARS[this.gear] * 9.55 * .92; if (this.shiftT > 0) this.shiftT -= DT;
    if (this.shiftT <= 0) { if (rpm > 6350 && this.gear < 6 && I.gas > .2 && !this.locked) { this.gear++; this.shiftT = .13; this.ev.push(['shift']); } else if (rpm < 3300 && this.gear > 1) { this.gear--; this.shiftT = .08; } }
    this.rpm += (clamp(Math.max(rpm, 950 + I.gas * (this.locked ? 5400 : on || wasOn ? 1500 : 5200)), 900, 7000) - this.rpm) * .12; const x = this.rpm / 7000, torque = 400 * S.power * (1 - Math.pow(Math.abs(x - .62) * 1.25, 2)) * (rpm > 6950 ? 0 : 1);
    const boosting = !this.locked && (I.boost && this.boost > 0 && this.spin <= 0 || this.turbo > 0); if (this.turbo > 0) this.turbo -= DT; else if (boosting) this.boost = Math.max(0, this.boost - DT * .24); this.boosting = boosting; if (this.shield > 0) this.shield -= DT; if (this.spin > 0) this.spin -= DT;
    let gasIn = I.gas, brkIn = I.brake; if (H && gd && vf > gd.vmax && !I.hand && !this.locked) { const ov = vf - gd.vmax; gasIn *= clamp(1 - ov * (H > 1 ? .45 : .2), 0, 1); if (H > 1) brkIn = Math.max(brkIn, clamp((ov - 1) * .16, 0, .85)); } this.helpBrake = brkIn > I.brake + .1; const rev = I.brake > .05 && vf < 1.5 && I.gas < .05; let drive = 0; if (this.shiftT <= 0 && this.spin <= 0) drive = rev ? -I.brake * 6200 * S.power * (vf < -9 ? 0 : 1) : gasIn * torque * GEARS[this.gear] * .92; const over = vf / (S.top * (boosting ? 1.32 : 1)); if (over > .9 && drive > 0) drive *= clamp((1.04 - over) / .14, 0, 1);
    let brk = rev ? 0 : brkIn * 7200; if (this.locked) { drive = 0; brk = 9000; }
    // ---- wheels
    for (const w of this.wheels) {
      tmp.set(-w.side * S.tw, .10, w.front ? S.wb : -S.wb).applyQuaternion(this.q); a.copy(this.pos).add(tmp); // mount
      c.copy(a).addScaledVector(u, -REST); // hub at full droop
      let best = -1, st = null; const h = g.height(c.x, c.z), un = h.nx * u.x + h.ny * u.y + h.nz * u.z; const gy = h.h; if (un > .15) { const d = (c.y - gy) * h.ny; const comp = (WR - d) / un; if (comp > best) { best = comp; n.set(h.nx, h.ny, h.nz); } }
      for (const s of near) if (g.probe(s, c.x, c.y, c.z, pr) && !this.ghost(s, pr)) { const k = pr.nx * u.x + pr.ny * u.y + pr.nz * u.z; if (k > .15) { const comp = (WR - pr.d) / k; if (comp > best && comp < 2) { best = comp; n.set(pr.nx, pr.ny, pr.nz); st = s; } } }
      w.prev = w.len; const comp = clamp(best, 0, TRAVEL + .25); w.len = comp; w.on = best > 0; w.st = st; const R = tmp; // tmp = mount offset
      const surf = st ? 'deck' : null; w.deep = 0; if (!st) { const wy = g.water(c.x, c.z); if (wy > 0 && gy < wy) { w.deep = wy - gy; this.wet = Math.max(this.wet, clamp((wy - (c.y + w.len - WR)) / WR, 0, 2)); } }
      if (w.on) {
        on++; if (st) { stick = st; this.surf = st; } const rate = clamp((comp - w.prev) / DT, -9, 9), k = m * 17, bump = comp > TRAVEL * .82 ? (comp - TRAVEL * .82) * m * 95 : 0; let load = comp * k * (1 + comp * .9) + bump + rate * m * (rate > 0 ? 1.55 : 2.3 + H * .5); load = clamp(load, 0, m * G * 5.5); w.load = load;
        const ox = R.x - u.x * (REST - comp), oy = R.y - u.y * (REST - comp), oz = R.z - u.z * (REST - comp); f_.copy(n).multiplyScalar(load); this.addForce(ox, oy, oz);
        // contact frame
        const ang = w.front ? this.steer : -this.steer * .16 * clamp(1 - sp / 22, 0, 1); a.copy(f).multiplyScalar(Math.cos(ang)).addScaledVector(r, Math.sin(ang)); a.addScaledVector(n, -a.dot(n)).normalize(); b.crossVectors(a, n); // b = right along ground
        const cx = ox - n.x * WR * .8, cy = oy - n.y * WR * .8, cz = oz - n.z * WR * .8; w.v.set(this.vel.x + this.w.y * cz - this.w.z * cy, this.vel.y + this.w.z * cx - this.w.x * cz, this.vel.z + this.w.x * cy - this.w.y * cx); const vx = w.v.dot(a), vy = w.v.dot(b);
        const soft = st ? 0 : g.soft(c.x, c.z), mu = (st ? 1.28 : 1.12 - soft * .20 - (w.deep > .05 ? .16 : 0) + H * (.11 + soft * .05)) * S.grip * (this.spin > 0 ? .35 : 1), hand = !w.front && I.hand; const den = Math.max(Math.abs(vx), 3.2);
        const sx = clamp((w.w * WR - vx) / den, -3, 3), sy = Math.atan2(vy, den); const kx = sx / .16, ky = sy / (.17 + soft * .05), kk = Math.hypot(kx, ky), mg = kk > 1e-4 ? Math.sin(1.42 * Math.atan(kk * 1.15 * (1.2 - .0 * soft))) / kk : 1.6; const N_ = Math.min(load, m * G * 1.6); let Fx = mu * N_ * mg * kx, Fy = -mu * N_ * mg * ky * (hand ? .52 : w.front ? 1.0 : 1.08);
        w.sx = sx; w.sy = sy; w.slip = clamp(Math.hypot(sx * Math.max(4, Math.abs(vx)) * .5, vy) / 9, 0, 1.5); slipSum += Math.abs(vy);
        // sand ploughs sideways and drags; water piles up in front
        const drag = (soft * 1.05 + .16) * load * .055 * clamp(vx * .25, -1, 1) + w.deep * m * .28 * vx * Math.min(1.6, .35 + Math.abs(vx) * .05) * .35; Fx -= drag; if (soft > 0) Fy -= soft * vy * load * .018;
        f_.copy(a).multiplyScalar(Fx).addScaledVector(b, Fy); const lift = st ? .8 : .86; this.addForce(cx + u.x * lift, cy + u.y * lift, cz + u.z * lift); // applied a little high: forgiving in corners, still rolls
        // wheel spin, integrated implicitly against tyre stiffness
        const tc = H && !hand && sx > .22 && drive > 0 ? clamp(1 - (sx - .22) * 3.5, .15, 1) : 1; const Iw = 24, Td = drive * tc * (w.front ? .23 : .27) , Tb = (brk * (w.front ? .30 : .20) + (hand ? 5200 : 0) + 40) * Math.sign(w.w), kd = mu * N_ * 1.6 / .16 / den * WR * WR; let nw = (w.w + DT / Iw * (Td - (Fx + drag) * WR + kd * w.w)) / (1 + DT / Iw * kd); const bb = Tb * DT / Iw; nw = Math.abs(bb) > Math.abs(nw) ? 0 : nw - bb; w.w = clamp(nw, -30, 125); w.p.copy(this.pos).add(b.set(ox - n.x * WR, oy - n.y * WR, oz - n.z * WR)); w.n.copy(n);
      } else { w.load = 0; w.slip = 0; w.sx = w.sy = 0; w.w += DT / 24 * (drive * .25); w.w *= 1 - DT * (I.brake > .1 ? 6 : .5); w.w = clamp(w.w, -30, 125); }
      w.rot += w.w * DT;
    }
    // anti-roll
    for (const k of [0, 2]) { const L = this.wheels[k], R = this.wheels[k + 1], d = (L.len - R.len) * m * 6; if (L.on || R.on) { Tq.addScaledVector(f, d * S.tw * .9); } }
    if (this.loopT > 0) this.loopT -= DT; this.nOn = on; this.drift = on > 2 && sp > 9 ? Math.abs(slipA) : 0;
    // ---- body forces
    if (boosting) F.addScaledVector(f, m * (this.turbo > 0 ? 13 : 9.5) * clamp(1.5 - sp / (S.top * 1.32) * 1.2, .0, 1)); F.addScaledVector(this.vel, -sp * .62 - 14); if (on) F.addScaledVector(u, -sp * sp * .85);
    if (stick && stick.k !== 'ramp') { // magnetic decks: loops and walls hold on as long as you keep moving
      const w = this.wheels.find(w => w.st) ; F.addScaledVector(w.n, -m * clamp(sp * .62, 0, 21)); if (stick.k === 'loop') { this.loopT = Math.max(this.loopT || 0, .01); if (w.n.y < .2) this.loopT = 2.5; F.y += m * G * .55; if (g.probe(stick, this.pos.x, this.pos.y, this.pos.z, pr)) { const L = stick; tmp.set(-L.dz, 0, L.dx); F.addScaledVector(tmp, m * (pr.c * (9 + H * 7) - this.vel.dot(tmp) * (3.2 + H * 2) + 1.5 + H)); // stay on the ribbon
          Tq.addScaledVector(u, (f.dot(tmp) - .127) * m * (9 + H * 9) - this.w.dot(u) * m * H * 2); } if (sp < 24 + H * 3) F.addScaledVector(f, m * (9 + H * 4)); } else { if (H && gd?.tx !== undefined && vf > 6) { v2.set(gd.tx, 0, gd.tz); v2.addScaledVector(w.n, -v2.dot(w.n)).normalize(); tmp.crossVectors(f, v2); Tq.addScaledVector(u, (tmp.dot(u) * 7 - this.w.dot(u) * 1.6) * m * H * (1 - .6 * Math.abs(I.steer))); tmp.crossVectors(w.n, v2); if (tmp.y < 0) tmp.negate(); F.addScaledVector(tmp, clamp((w.n.y - .42) * 15 - this.vel.dot(tmp) * 2.6 + 5.5 * (1 - w.n.y), -14, 14) * m * .5 * H); } } if (stick.k !== 'loop' && Math.abs(w.n.y) < .8) { F.y += m * G * .45; Tq.addScaledVector(this.w, -m * .8); } }
    if (!on) { // gentle air control and self-righting
      this.air += DT; const pit = I.gas * -.12 + I.brake * .7; Tq.addScaledVector(r, m * pit * 1.6); Tq.addScaledVector(u, -I.steer * m * (1.7 - H * .65)); if (H && gd?.air && !this.surf && !(this.loopT > 0)) { const P = gd.air, vl2 = this.vel.x * P.x + this.vel.z * P.z, fx = clamp(P.cf + P.e * 1.3 - vl2 * 2, -13, 13) * .5 * H * m; F.x += P.x * fx; F.z += P.z * fx; } if (H && sp > 9) { v2.copy(this.vel).setY(0).normalize(); const yw = v2.x * r.x + v2.z * r.z; Tq.addScaledVector(u, -yw * m * 5 * H); } Tq.addScaledVector(this.w, -m * 2.5);
      b.set(0, 1, 0); if (sp > 8 && vf > 0) b.addScaledVector(this.vel, -clamp(this.vel.y, -14, 9) / (sp * sp)).normalize(); tmp.crossVectors(u, b); if (!near.some(s => s.k !== 'ramp') || this.air > .5) Tq.addScaledVector(tmp, m * (this.air > .06 ? 7.5 + H * 3.5 : 0)); if (u.y < .35 && this.hit > 0 || u.y < .2 && sp < 7) { this.flip = (this.flip || 0) + DT; if (this.flip > .35) { F.y += m * 6.5; if (tmp.lengthSq() < .05) tmp.copy(f); Tq.addScaledVector(tmp.normalize(), m * 9); } } else this.flip = 0;
    } else { if (this.air > .55 && on > 1) this.ev.push(['land', this.air, clamp(-this.landV / 14, .2, 1.5)]); this.air = 0; Tq.addScaledVector(u, -this.w.dot(u) * m * (1.1 + this.assist * .7)); if (!stick || stick.k === 'ramp') { const h = g.height(this.pos.x, this.pos.z), kk = Math.min(1, u.x * h.nx + u.y * h.ny + u.z * h.nz); tmp.crossVectors(u, b.set(h.nx, h.ny, h.nz)); const ex = clamp((.955 - kk) * 7, 0, 1.6); if (ex > 0) { Tq.addScaledVector(tmp.normalize(), m * ex * 15); Tq.addScaledVector(f, -this.w.dot(f) * m * ex * 2.5); } } } this.landV = this.vel.y;
    if (H && on > 1 && !spun && (!stick || stick.k === 'ramp') && sp > 2) {
      const amax = (H > 1 ? 15 : 13) * S.grip, hb = I.hand ? .25 : 1, wd = clamp(vf * Math.tan(this.steer) / (2 * S.wb) * .9, -amax / Math.max(sp, 6), amax / Math.max(sp, 6)) * (I.hand ? 1.7 : 1), yaw = -this.w.dot(u), k = m * 1.75 * (H > 1 ? 9 : 5.5) * (I.hand ? .6 : 1); Tq.addScaledVector(u, -clamp(wd - yaw, -2.5, 2.5) * k);
      const vl = this.vel.dot(r), fl = -clamp(vl * (H > 1 ? 3.4 : 1.9) * hb, -9, 9) * m * on / 4; F.addScaledVector(r, fl); if (vf > 4) F.addScaledVector(f, Math.abs(fl) * Math.min(.5, Math.abs(vl) / sp)); // turn slide back into forward speed
      if (gd?.pull) { const P = gd.pull, vl2 = this.vel.x * P.x + this.vel.z * P.z, fx = clamp(P.e * 1.6 - vl2 * 2.4, -7, 7) * P.k * (.5 + .25 * H) * m; F.x += P.x * fx; F.z += P.z * fx; }
      const wr = this.w.dot(f); Tq.addScaledVector(f, -wr * m * .72 * 3 * H); }
    if (this.spin > 0) Tq.addScaledVector(u, m * 9);
    const wy = g.water(this.pos.x, this.pos.z); if (wy > 0) { const sub = clamp((wy - this.pos.y + .35) / 1.5, 0, 1); if (sub > 0) { F.y += sub * m * 11; F.addScaledVector(this.vel, -m * sub * 1.1); Tq.addScaledVector(this.w, -m * sub * 2); } }
    // ---- chassis contact
    this.hit = Math.max(0, (this.hit || 0) - DT * 3);
    for (const [px, py, pz] of BODY) { tmp.set(px, py, pz).applyQuaternion(this.q); const X = this.pos.x + tmp.x, Y = this.pos.y + tmp.y, Z = this.pos.z + tmp.z, h = g.height(X, Z); let d = (Y - h.h) * h.ny; if (d < 0) this.contact(tmp, h.nx, h.ny, h.nz, -d, .45); for (const s of near) if (g.probe(s, X, Y, Z, pr) && !this.ghost(s, pr) && pr.d < 0) this.contact(tmp, pr.nx, pr.ny, pr.nz, -pr.d, .15); }
    for (const o of g.rocks?.near(this.pos.x, this.pos.z) || []) { const X = this.pos.x - o.x, Y = this.pos.y - o.y, Z = this.pos.z - o.z, l = Math.hypot(X, o.tall ? 0 : Y, Z), R = o.r + 1.25; if (l < R && l > .01) { const k = 1 / l, nx = X * k, ny = o.tall ? 0 : Y * k, nz = Z * k; this.contact(tmp.set(-nx * 1.2, -ny * 1.2, -nz * 1.2), nx, ny, nz, R - l, .3); } }
    if (others) for (const o of others) { const X = this.pos.x - o.pos.x, Y = this.pos.y - o.pos.y, Z = this.pos.z - o.pos.z; if (X * X + Z * Z > 30 || Math.abs(Y) > 2.6) continue; // two capsules, three spheres each
      const of = tmp.set(0, 0, 1).applyQuaternion(o.q), ofx = of.x, ofz = of.z; let best = 0, nx = 0, nz = 0, ax = 0, az = 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const px = f.x * i * 1.5, pz = f.z * i * 1.5, ex = X + px - ofx * j * 1.5, ez = Z + pz - ofz * j * 1.5, l = Math.hypot(ex, ez), p = 2.35 - l; if (p > best && l > .01) { best = p; nx = ex / l; nz = ez / l; ax = px - nx * 1.1; az = pz - nz * 1.1; } }
      if (best > 0) { const rv = (this.vel.x - o.vel.x) * nx + (this.vel.z - o.vel.z) * nz, M = (o.mass || 1900) / ((o.mass || 1900) + m) * 2; const j = m * Math.max(0, -rv) * .75 * M; this.imp(ax, 0, az, nx * j, 0, nz * j); f_.set(nx, 0, nz).multiplyScalar(best * m * 60); F.add(f_); if (-rv > 3 && !this.hit) this.ev.push(['bump', -rv, o]); if (-rv > 1) this.hit = 1; } }
    // ---- integrate
    this.vel.addScaledVector(F, DT / m); if (sp > 105) this.vel.multiplyScalar(105 / sp); this.pos.addScaledVector(this.vel, DT); q.copy(this.q).invert(); tmp.copy(Tq).applyQuaternion(q); tmp.x /= this.I.x; tmp.y /= this.I.y; tmp.z /= this.I.z; tmp.applyQuaternion(this.q); this.w.addScaledVector(tmp, DT); const wl = this.w.length(); if (wl > 9) this.w.multiplyScalar(9 / wl); q.set(this.w.x * DT * .5, this.w.y * DT * .5, this.w.z * DT * .5, 0).multiply(this.q); this.q.set(this.q.x + q.x, this.q.y + q.y, this.q.z + q.z, this.q.w + q.w).normalize();
    if (!isFinite(this.pos.x + this.vel.x + this.q.x)) { this.vel.set(0, 0, 0); this.w.set(0, 0, 0); this.q.identity(); this.pos.copy(this.safe || new V(0, 60, 0)); }
  }
  // the far half of a loop only exists for trucks that drove up the near half, so nobody rams it from behind
  ghost(s, p) { return s.k === 'loop' && p.th > Math.PI && !(this.loopT > 0); }
  imp(px, py, pz, ix, iy, iz) { const m = this.spec.mass; this.vel.x += ix / m; this.vel.y += iy / m; this.vel.z += iz / m; tmp.set(py * iz - pz * iy, pz * ix - px * iz, px * iy - py * ix).applyQuaternion(q.copy(this.q).invert()); tmp.x /= this.I.x; tmp.y /= this.I.y; tmp.z /= this.I.z; tmp.applyQuaternion(this.q); this.w.add(tmp); }
  contact(p, nx, ny, nz, pen, fr) {
    const m = this.spec.mass, px = p.x, py = p.y, pz = p.z, vx = this.vel.x + this.w.y * pz - this.w.z * py, vy = this.vel.y + this.w.z * px - this.w.x * pz, vz = this.vel.z + this.w.x * py - this.w.y * px, vn = vx * nx + vy * ny + vz * nz; if (vn < -5 && !this.hit) { this.ev.push(['crash', -vn]); this.hit = 1; }
    if (vn < 0) { const j = -vn * m * .30; const tx = vx - nx * vn, ty = vy - ny * vn, tz = vz - nz * vn, tl = Math.hypot(tx, ty, tz) || 1, jt = Math.min(j * fr, tl * m * .2); this.imp(px, py, pz, nx * j - tx / tl * jt, ny * j - ty / tl * jt, nz * j - tz / tl * jt); } const k = Math.min(pen, .5); this.pos.x += nx * k * .22; this.pos.y += ny * k * .22; this.pos.z += nz * k * .22;
  }
}
const f_ = new V(), v2 = new V();
const BODY = [[-.95, -.12, 2.3], [.95, -.12, 2.3], [-.95, -.05, -2.3], [.95, -.05, -2.3], [-.8, 1.3, .4], [.8, 1.3, .4], [-.8, 1.3, -.9], [.8, 1.3, -.9], [-.95, .5, 2.2], [.95, .5, 2.2], [-.95, .5, -2.2], [.95, .5, -2.2], [0, -.3, 0]];
export const WHEEL_R = WR, SUSP = REST;
