import { LOOP_R, LOOP_W, LOOP_SHIFT, WALL_R, WALL_H, WATER_Y } from '../../../shared/world.js';
const N = 1280, mir = i => { const n = N; i = ((i % (2 * n)) + 2 * n) % (2 * n); return i < n ? i : 2 * n - 1 - i; };
// What the wheels touch: the same B-spline surface the GPU draws, plus analytic loops, wall rides and ramps.
export class Ground {
  constructor(h, W, track, mask) {
    const g = this.sg = new Float32Array(640 * 640).fill(1); for (let i = 0; i < g.length; i++) g[i] = 1 - .92 * mask[i * 4] / 255;
    for (let i = 0; i < track.n; i += 1) { const cx = (track.x[i] + 1280) / 4, cz = (track.z[i] + 1280) / 4, w = track.w[i] / 4 + .3, v = .16 * (1 - track.flag.asp[i]); for (let y = Math.floor(cz - w); y <= cz + w; y++) for (let x = Math.floor(cx - w); x <= cx + w; x++) if ((x - cx) ** 2 + (y - cz) ** 2 < w * w) g[y * 640 + x] = Math.min(g[y * 640 + x], v); }
    this.h = h; this.W = W; this.t = track; this.o = { h: 0, nx: 0, ny: 1, nz: 0 }; this.st = [];
    for (const l of W.loops) { const p = track.at(l.s), a = this.height(p.x, p.z), y0 = a.h + .06; this.st.push({ k: 'loop', x: p.x, z: p.z, y: y0, dx: p.dx, dz: p.dz, r: 32, s: l.s }); }
    for (const w of W.walls) { const S = []; const n = Math.round(w.len / 2); for (let i = 0; i <= n; i++) { const p = track.at(w.s + i * w.len / n), e = Math.min(1, i / n * w.len / 26, (1 - i / n) * w.len / 26), q = e * e * (3 - 2 * e), o = (p.w - 3.2) * w.side; const x = p.x - p.dz * o, z = p.z + p.dx * o; S.push({ x, z, dx: p.dx, dz: p.dz, y: this.height(x, z).h + .05, a: q * Math.PI / 2, e: q }); } for (let k = 0; k < 6; k++) for (let i = 1; i < n; i++) S[i].y = (S[i - 1].y + 2 * S[i].y + S[i + 1].y) / 4; const m = S[n >> 1]; this.st.push({ k: 'wall', S, side: w.side, x: m.x, z: m.z, r: w.len * .6 + 18, s: w.s, len: w.len }); }
    for (const r of W.ramps) { const p = track.pos(r.s, r.lat), y = this.height(p.x, p.z).h; this.st.push({ k: 'ramp', x: p.x, z: p.z, y, dx: p.dx, dz: p.dz, r: r.len + 6, len: r.len, w: r.w, h: r.h, y0: this.height(p.x - p.dx * r.len / 2, p.z - p.dz * r.len / 2).h, y1: this.height(p.x + p.dx * r.len / 2, p.z + p.dz * r.len / 2).h }); }
  }
  height(x, z) {
    const gx = (x + 1280) / 2, gz = (z + 1280) / 2, bx = Math.floor(gx), bz = Math.floor(gz), u = gx - bx, v = gz - bz, u2 = u * u, u3 = u2 * u, v2 = v * v, v3 = v2 * v, H = this.h;
    const wx0 = (1 - 3 * u + 3 * u2 - u3) / 6, wx1 = (4 - 6 * u2 + 3 * u3) / 6, wx2 = (1 + 3 * u + 3 * u2 - 3 * u3) / 6, wx3 = u3 / 6, dx0 = -(1 - 2 * u + u2) / 2, dx1 = (-4 * u + 3 * u2) / 2, dx2 = (1 + 2 * u - 3 * u2) / 2, dx3 = u2 / 2;
    const wz = [(1 - 3 * v + 3 * v2 - v3) / 6, (4 - 6 * v2 + 3 * v3) / 6, (1 + 3 * v + 3 * v2 - 3 * v3) / 6, v3 / 6], dz = [-(1 - 2 * v + v2) / 2, (-4 * v + 3 * v2) / 2, (1 + 2 * v - 3 * v2) / 2, v2 / 2];
    const inn = bx > 0 && bz > 0 && bx < N - 2 && bz < N - 2, a0 = inn ? bx - 1 : mir(bx - 1), a1 = inn ? bx : mir(bx), a2 = inn ? bx + 1 : mir(bx + 1), a3 = inn ? bx + 2 : mir(bx + 2);
    let h = 0, sx = 0, sz = 0; for (let j = 0; j < 4; j++) { const r = (inn ? bz + j - 1 : mir(bz + j - 1)) * N, p = H[r + a0], q = H[r + a1], s = H[r + a2], t = H[r + a3], k = p * wx0 + q * wx1 + s * wx2 + t * wx3; h += k * wz[j]; sx += (p * dx0 + q * dx1 + s * dx2 + t * dx3) * wz[j]; sz += k * dz[j]; }
    const o = this.o; o.h = h; sx /= 2; sz /= 2; const l = 1 / Math.sqrt(1 + sx * sx + sz * sz); o.nx = -sx * l; o.ny = l; o.nz = -sz * l; return o;
  }
  soft(x, z) { const i = Math.round((x + 1280) / 4), j = Math.round((z + 1280) / 4); return i < 0 || j < 0 || i > 639 || j > 639 ? 1 : this.sg[j * 640 + i]; }
  near(x, z, pad = 6) { const r = []; for (const s of this.st) { const a = x - s.x, b = z - s.z, q = s.r + pad; if (a * a + b * b < q * q) r.push(s); } return r; }
  // Signed distance from a set piece's riding surface. out: d, nx, ny, nz. Returns false when not over it.
  probe(s, x, y, z, out) {
    if (s.k === 'loop') {
      const ex = x - s.x, ez = z - s.z, al = ex * s.dx + ez * s.dz, la = -ex * s.dz + ez * s.dx, up = y - s.y; const cy = LOOP_R - up, rho = Math.hypot(al, cy); if (rho < 4) return false; let th = Math.atan2(al, cy); if (th < 0) th += Math.PI * 2;
      // entry and exit share the bottom, so the lateral side decides which end of the spiral we're on
      if (th < .7 && la > LOOP_SHIFT * .35) th += Math.PI * 2; else if (th > Math.PI * 2 - .7 && la < -LOOP_SHIFT * .35) th -= Math.PI * 2;
      const c = -LOOP_SHIFT + 2 * LOOP_SHIFT * Math.min(1, Math.max(0, th / (Math.PI * 2))); if (Math.abs(la - c) > LOOP_W + .2) return false; if (th < -.02 || th > Math.PI * 2 + .02) return false; const d = LOOP_R - rho; if (d < -1.2) return false;
      const ia = -al / rho, iu = cy / rho; out.d = d; out.nx = s.dx * ia; out.ny = iu; out.nz = s.dz * ia; out.th = th; out.c = c - la; return true;
    }
    if (s.k === 'wall') {
      let b = 1e9, k = 0; const S = s.S; for (let i = 0; i < S.length; i += 4) { const a = x - S[i].x, c = z - S[i].z, d = a * a + c * c; if (d < b) { b = d; k = i; } } for (let i = Math.max(0, k - 3), e = Math.min(S.length - 1, k + 3); i <= e; i++) { const a = x - S[i].x, c = z - S[i].z, d = a * a + c * c; if (d <= b) { b = d; k = i; } }
      let p = S[k], al = (x - p.x) * p.dx + (z - p.z) * p.dz; const m = al > 0 ? Math.min(S.length - 1, k + 1) : Math.max(0, k - 1); if (m === k && Math.abs(al) > 1.5) return false; const q = S[m], t = Math.min(1, Math.abs(al) / 2), L = (u, v) => u + (v - u) * t;
      const px = L(p.x, q.x), pz = L(p.z, q.z), dx = L(p.dx, q.dx), dz = L(p.dz, q.dz), py = L(p.y, q.y), A = L(p.a, q.a), e = L(p.e, q.e); if (A < .03) return false; const u = (-(x - px) * dz + (z - pz) * dx) * s.side, v = y - py; if (u < 0) return false;
      const R = WALL_R, cv = R - v, ph = Math.atan2(u, cv), H = WALL_H * e; let nu, nv, d;
      if (ph <= A || (v < R && ph < A)) { const rho = Math.hypot(u, cv); if (rho < 1) return false; d = R - rho; nu = -u / rho; nv = cv / rho; }
      else { const su = Math.sin(A), sv = Math.cos(A), tu = u - R * su, tv = v - (R - R * sv), al2 = tu * sv + tv * su; if (al2 > H + .3) return false; nu = -su; nv = sv; d = tu * nu + tv * nv; }
      if (d < -1.4 || d > 5) return false; out.d = d; out.nx = -dz * s.side * nu; out.ny = nv; out.nz = dx * s.side * nu; return true;
    }
    const ex = x - s.x, ez = z - s.z, al = ex * s.dx + ez * s.dz + s.len / 2, la = -ex * s.dz + ez * s.dx; if (al < 0 || al > s.len || Math.abs(la) > s.w) return false; const t = al / s.len, Y = s.y0 + (s.y1 - s.y0) * t + s.h * t * t * (1.6 - .6 * t), sl = (s.y1 - s.y0) / s.len + s.h * (3.2 * t - 1.8 * t * t) / s.len, l = 1 / Math.hypot(1, sl); const d = (y - Y) * l; if (d < -1.5) return false; out.d = d; out.nx = -sl * l * s.dx; out.ny = l; out.nz = -sl * l * s.dz; return true;
  }
  water(x, z) { const L = this.W.lake; if (!L) return -1; return Math.hypot(x - L.x, z - L.z) < L.r * 1.5 + 20 ? WATER_Y : -1; }
}
