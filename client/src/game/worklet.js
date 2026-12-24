// Sound engine on the audio thread. Up to four V8s modelled cylinder by cylinder, plus tyres, grit, wind and water for the player's truck.
const SR = sampleRate, TAU = Math.PI * 2; let seed = 22222; const rnd = () => { seed = (seed * 1664525 + 1013904223) | 0; return seed / 2147483648; };
class BP { constructor() { this.a = this.b = 0; } set(f, q) { const g = Math.tan(Math.PI * Math.min(f, SR * .45) / SR), k = 1 / q; this.g1 = 1 / (1 + g * (g + k)); this.g2 = g * this.g1; this.g3 = g * this.g2; this.k = k; return this; } run(x) { const v3 = x - this.b, v1 = this.g1 * this.a + this.g2 * v3, v2 = this.b + this.g2 * this.a + this.g3 * v3; this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b; this.lp = v2; this.hp = x - this.k * v1 - v2; return v1 * this.k; } }
class V8 {
  constructor(i) {
    this.i = i; this.ph = Math.random() * 8; this.rpm = 900; this.gas = 0; this.vol = 0; this.pan = 0; this.dull = 0; this.t = { rpm: 900, gas: 0, vol: 0, pan: 0, dull: 0 }; const L = (Math.ceil(SR * .02)); this.d = [new Float32Array(L), new Float32Array(L), new Float32Array(L)]; this.w = 0; this.L = L; this.len = [SR * .0061, SR * .0068, SR * .0113].map(Math.round); this.ex = [0, 0]; this.exf = [0, 0]; this.lpR = [0, 0, 0]; this.cyl = Float32Array.from({ length: 8 }, () => .86 + Math.random() * .28); this.r1 = new BP().set(78, 1.6); this.r2 = new BP().set(168, 1.3); this.r3 = new BP().set(430, .9); this.r4 = new BP().set(1250, .7); this.out = new BP(); this.air = new BP(); this.inn = new BP().set(520, .8); this.hp = new BP().set(32, .7); this.bw = 0; this.pop = 0; this.pg = 0; this.tick = 0; this.whp = 0; this.lg = 0; this.jit = 0;
  }
  // bank by firing order 1-8-4-3-6-5-7-2: the uneven left/right pattern is what makes a V8 burble
  static BANK = [0, 1, 1, 0, 1, 0, 0, 1];
  render(l, r, n, blower) {
    const t = this.t; if (t.vol < .0005 && this.vol < .0005) return; const k = 1 / n; const dv = (t.vol - this.vol) * .12, dr = (t.rpm - this.rpm) * .30, dg = (t.gas - this.gas) * .22, dp = (t.pan - this.pan) * .15; if (this.lg > .5 && t.gas < .2 && this.rpm > 3300) this.pop = SR * (.35 + Math.random() * .5); this.lg += (t.gas - this.lg) * .08; this.dull += (t.dull - this.dull) * .1; this.out.set(1100 + this.gas * 4300 + this.rpm * .3, .75); this.air.set(9000 * (1 - this.dull) + 380, .7); this.r1.set(62 + this.rpm * .011, 1.5); this.r2.set(140 + this.rpm * .018, 1.2);
    for (let i = 0; i < n; i++) {
      const vol = this.vol + dv * i * k, rpm = this.rpm + dr * i * k, gas = this.gas + dg * i * k, pan = this.pan + dp * i * k; const o = this.ph; this.jit += rnd() * .0006 - this.jit * .002; this.ph += rpm / 60 * 4 / SR * (1 + this.jit); if (this.ph >= 8) this.ph -= 8; const c = this.ph | 0; if (c !== (o | 0)) { const b = V8.BANK[c], amp = (.30 + gas * .85) * this.cyl[c] * (1 + rnd() * (.10 + (1 - gas) * .22)); this.ex[b] += amp; this.tick = 1; if (this.pop > 0 && Math.random() < .16) this.pg = 1.2 + Math.random() * 1.6; }
      if (this.pop > 0) this.pop--; const dec = 1 - 1 / (SR * (.0016 + 1.1 / Math.max(900, rpm))); this.ex[0] *= dec; this.ex[1] *= dec; this.pg *= .9972; let bank = 0; const nz = rnd(); // exhaust gas pulse, then a pipe that rings back
      for (let b = 0; b < 2; b++) { const e = this.ex[b]; this.exf[b] += (e - this.exf[b]) * .35; const src = this.exf[b] * (1 + nz * (.22 + gas * .30)) + (b ? 0 : this.pg * nz * .9), D = this.d[b]; const rd = D[(this.w - this.len[b] + this.L) % this.L]; this.lpR[b] += (rd - this.lpR[b]) * .42; const y = src - this.lpR[b] * .52; D[this.w] = y; bank += y * (b ? .92 : 1); }
      { const D = this.d[2], rd = D[(this.w - this.len[2] + this.L) % this.L]; this.lpR[2] += (rd - this.lpR[2]) * .3; D[this.w] = bank - this.lpR[2] * .38; bank = D[this.w]; } this.w = (this.w + 1) % this.L; bank = this.hp.run(bank) * 0 + this.hp.hp;
      let y = this.r1.run(bank) * 1.9 + this.r2.run(bank) * 1.5 + this.r3.run(bank) * (.85 + gas * .35) + this.r4.run(bank) * (.16 + gas * .46) + bank * .10; this.tick *= .93; const intake = this.inn.run(nz * (.25 + this.exf[0] * .9 + this.exf[1] * .9)) * gas * .55; this.whp += rpm / 60 * 13.2 * TAU / SR; if (this.whp > TAU * 64) this.whp -= TAU * 64; const wh = blower ? (Math.sin(this.whp) + .45 * Math.sin(this.whp * 1.503) + .25 * Math.sin(this.whp * 2.01)) * (.006 + gas * gas * .030) * Math.min(1, rpm / 4200) : 0;
      this.out.run(y); y = this.out.lp; y = Math.tanh(y * (1.1 + gas * 1.0)) * .72 + intake + wh + this.tick * rnd() * .018; this.air.run(y); y = this.air.lp * vol; const p = (pan + 1) * Math.PI / 4; l[i] += y * Math.cos(p); r[i] += y * Math.sin(p);
    }
    this.vol += dv; this.rpm += dr; this.gas += dg; this.pan += dp;
  }
}
class Shamal extends AudioWorkletProcessor {
  constructor() { super(); this.v = [0, 1, 2, 3].map(i => new V8(i)); this.s = { on: 0, speed: 0, slip: 0, soft: 0, deck: 0, road: 0, wind: 0, wet: 0, boost: 0, load: 1 }; this.c = { ...this.s }; this.br = this.pk = this.pk2 = 0; this.gr = Array.from({ length: 14 }, () => ({ a: 0, f: new BP().set(1500, 3), d: .99, p: 0 })); this.f1 = new BP().set(900, .6); this.f2 = new BP().set(500, .5); this.f3 = new BP().set(1500, .6); this.f4 = new BP().set(700, .6); this.f5 = new BP().set(1100, .9); this.sq = new BP().set(820, 7); this.lug = 0; this.lu = 0; this.port.onmessage = e => { const m = e.data; if (m.v) m.v.forEach((q, i) => Object.assign(this.v[i].t, q)); if (m.s) Object.assign(this.s, m.s); }; }
  process(_, outs) {
    const [l, r] = outs[0]; if (!r) return true; const n = l.length, c = this.c, s = this.s; for (const k in c) c[k] += (s[k] - c[k]) * .14; this.v.forEach((v, i) => v.render(l, r, n, i === 0));
    const sp = c.speed, gnd = c.on * (c.soft + c.road + c.deck > .02 ? 1 : 0); this.f1.set(320 + sp * 26 + c.slip * 500, .6); this.f2.set(220 + sp * 13, .45); this.f3.set(1100 + sp * 30, .5); this.f5.set(700 + sp * 8, .8); this.sq.set(720 + c.slip * 160 + sp * 3, 8); const rate = gnd * (c.soft * 1 + c.road * .7) * (sp * 9 + c.slip * 260) / SR, lugF = sp / (TAU * .78) * 34;
    for (let i = 0; i < n; i++) {
      const w = rnd(); this.br = this.br * .985 + w * .12; this.pk = this.pk * .97 + w * .25; let L = 0, R = 0; // stones and grit
      if (Math.random() < rate) { const g = this.gr[(Math.random() * 14) | 0], b = Math.random(); g.a = (.05 + b * b * .55) * (.35 + Math.min(1, sp / 30)); g.f.set(500 + Math.random() * Math.random() * 5200, 2 + Math.random() * 4); g.d = 1 - 1 / (SR * (.0018 + Math.random() * .007)); g.p = rnd(); }
      for (const g of this.gr) if (g.a > .0008) { const y = g.f.run(w) * g.a; g.a *= g.d; L += y * (1 - g.p); R += y * (1 + g.p); } L *= .45; R *= .45;
      this.lug += lugF / SR; if (this.lug > 1) this.lug--; const hum = Math.sin(this.lug * TAU) + .5 * Math.sin(this.lug * TAU * 2 + .6) + .3 * Math.sin(this.lug * TAU * 3); this.f1.run(this.pk); const roll = this.f1.lp * (c.soft * .11 + c.road * .075) * (.10 + Math.min(1.1, sp / 32)) + this.f1.lp * c.soft * c.slip * .26, tread = hum * Math.min(1, sp / 22) * (c.deck * .085 + c.road * .030) * (1 + this.br * .5), rumble = this.br * .07 * gnd * Math.min(1, sp / 25), skid = (this.sq.run(w) * 1.6 + this.f3.run(w) * .22) * c.slip * (c.deck + c.road * .35) * .5;
      const wind = this.f2.run(this.pk) * c.wind * .8, water = (this.f3.run(w) * 0 + this.f4.run(w) * .7 + this.pk * .35) * c.wet * Math.min(1, .15 + sp / 16) * .36, jet = this.f5.run(w + this.br * .5) * c.boost * .6; const m = roll + tread + rumble + skid + water + jet; l[i] += m + L + wind * 1.05; r[i] += m + R + wind * .95;
    }
    return true;
  }
}
registerProcessor('shamal', Shamal);
