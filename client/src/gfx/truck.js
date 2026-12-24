import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lit } from './common.js';
import { TRUCKS, WHEEL_R, SUSP } from '../game/car.js';
const V = THREE.Vector3, S0 = 156, ARC = -.27;
export const PAINTS = ['#c8371b', '#e8a013', '#1f6f8b', '#e9e2d0', '#20262b', '#4d7a3a', '#7a2f6b', '#2e4fc4', '#d96a9a', '#0fa39a'];
export const LIVERIES = ['Sadu', 'Falcon', 'Rally', 'Plain'];
// ---- material codes in vertex alpha: rubber, plastic, steel, chrome, white lamp, amber, red lamp
const M = { rubber: .05, plastic: .2, steel: .4, chrome: .6, paint: .75, amber: .85, red: .92, lamp: 1 };
const paintG = (g, c, m) => { if (g.index) g = g.toNonIndexed(); const n = g.attributes.position.count, a = new Float32Array(n * 4), k = new THREE.Color(c).convertSRGBToLinear ? new THREE.Color(c) : c; for (let i = 0; i < n; i++) a.set([k.r, k.g, k.b, m], i * 4); g.setAttribute('col', new THREE.BufferAttribute(a, 4)); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'col'].includes(k)) g.deleteAttribute(k); return g; };
const box = (w, h, d, x, y, z, c, m, rx = 0, ry = 0, rz = 0, bev = .012) => { // bevelled box
  const s = new THREE.Shape(), a = w / 2 - bev, b = h / 2 - bev; s.moveTo(-a, -b); s.lineTo(a, -b); s.lineTo(a, b); s.lineTo(-a, b); const g = new THREE.ExtrudeGeometry(s, { depth: d - bev * 2, bevelSize: bev, bevelThickness: bev, bevelSegments: 1 }); g.translate(0, 0, -(d / 2 - bev)); g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz); g.translate(x, y, z); return paintG(g, c, m); };
const cyl = (r, l, x, y, z, c, m, ax = 'y', seg = 14, r2 = r) => { const g = new THREE.CylinderGeometry(r2, r, l, seg); if (ax === 'x') g.rotateZ(Math.PI / 2); if (ax === 'z') g.rotateX(Math.PI / 2); g.translate(x, y, z); return paintG(g, c, m); };
const tube = (pts, r, c, m, seg = 8, n = 0) => paintG(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new V(...p)), false, 'catmullrom', .12), n || pts.length * 6, r, seg), c, m);
const mir = f => [f(-1), f(1)].flat();
const BLACK = '#0b0b0c', DARK = '#17181a', STEEL = '#3a3c40', ALU = '#b9bcc0';

// ---------- body shells: [z, halfWidth, yBottom, yShoulder, yTop, topWidth, crown]
const SHAPES = {
  sandstorm: {
    tub: [[2.62, .74, .34, .62, .74, .62, .01], [2.56, .88, .24, .66, .83, .72, .02], [2.30, .96, .18, .70, .90, .78, .035], [1.72, .985, .15, .73, .96, .80, .05], [1.05, .985, .14, .75, 1.00, .82, .045], [.80, .985, .14, .76, 1.01, .84, .03], [-.95, .985, .14, .78, 1.01, .86, .01], [-1.10, .985, .14, .78, 1.00, .88, .0], [-2.45, .985, .20, .80, 1.00, .88, .0], [-2.60, .95, .26, .78, .98, .86, .0], [-2.64, .86, .34, .74, .92, .78, 0]],
    cab: [[1.02, .76, .92, .93, .95, .70, 0], [.52, .80, .92, 1.14, 1.33, .64, .02], [.28, .80, .92, 1.20, 1.45, .635, .03], [-.20, .80, .92, 1.21, 1.50, .64, .03], [-.72, .80, .92, 1.20, 1.47, .645, .03], [-.93, .79, .92, 1.16, 1.38, .66, .02], [-1.06, .78, .92, .97, 1.00, .70, 0]],
    win: [[[.80, 1.02], [.33, 1.36], [-.12, 1.40], [-.12, 1.02]], [[-.20, 1.02], [-.20, 1.40], [-.66, 1.38], [-.86, 1.05]]], doors: [[.86, -.16], [-.16, -.98]], hood: [1.12, 2.42], bed: [-2.42, -1.2], shieldY: [1.0, 1.42], backY: [1.06, 1.40],
  },
  oryx: {
    tub: [[2.42, .66, .38, .60, .68, .52, .02], [2.34, .82, .27, .63, .77, .62, .05], [2.05, .92, .20, .68, .86, .68, .08], [1.55, .95, .17, .72, .95, .72, .09], [.98, .955, .15, .76, 1.01, .76, .07], [.70, .955, .15, .77, 1.03, .80, .03], [-1.30, .955, .16, .80, 1.05, .84, .01], [-2.10, .94, .24, .82, 1.06, .82, .01], [-2.30, .88, .32, .80, 1.02, .78, .0], [-2.36, .76, .42, .76, .94, .68, 0]],
    cab: [[1.02, .72, .94, .95, .97, .62, 0], [.48, .77, .94, 1.13, 1.31, .60, .03], [.20, .775, .94, 1.20, 1.44, .60, .04], [-.35, .775, .94, 1.22, 1.50, .61, .04], [-1.25, .77, .94, 1.20, 1.46, .61, .035], [-1.85, .75, .94, 1.15, 1.35, .60, .03], [-2.22, .71, .94, 1.00, 1.04, .62, 0]],
    win: [[[.74, 1.05], [.28, 1.34], [-.22, 1.40], [-.22, 1.05]], [[-.30, 1.05], [-.30, 1.40], [-1.02, 1.38], [-1.02, 1.05]], [[-1.12, 1.06], [-1.12, 1.36], [-1.70, 1.28], [-1.86, 1.08]]], doors: [[.80, -.26], [-.26, -1.06]], hood: [1.10, 2.22], shieldY: [1.02, 1.40], backY: [1.08, 1.32],
  },
  behemoth: {
    tub: [[2.72, .84, .32, .74, .90, .76, .0], [2.66, .97, .20, .78, 1.02, .88, .01], [2.45, 1.03, .16, .82, 1.07, .92, .02], [1.70, 1.04, .13, .84, 1.10, .94, .03], [1.02, 1.04, .12, .85, 1.11, .95, .02], [.80, 1.04, .12, .86, 1.11, .95, .01], [-1.70, 1.04, .12, .86, 1.11, .95, 0], [-2.62, 1.04, .18, .86, 1.11, .95, 0], [-2.78, 1.00, .24, .84, 1.08, .92, 0], [-2.82, .90, .32, .80, 1.0, .84, 0]],
    cab: [[1.00, .84, 1.02, 1.03, 1.05, .78, 0], [.72, .88, 1.02, 1.22, 1.42, .74, .01], [.58, .885, 1.02, 1.30, 1.58, .73, .02], [0, .885, 1.02, 1.32, 1.64, .735, .02], [-1.15, .885, 1.02, 1.32, 1.63, .735, .02], [-1.42, .875, 1.02, 1.28, 1.52, .74, .01], [-1.52, .86, 1.02, 1.07, 1.10, .78, 0]],
    win: [[[.84, 1.13], [.60, 1.47], [-.02, 1.52], [-.02, 1.13]], [[-.11, 1.13], [-.11, 1.52], [-1.06, 1.51], [-1.24, 1.13]]], doors: [[.88, -.06], [-.06, -1.14]], hood: [1.10, 2.55], bed: [-2.6, -1.64], shieldY: [1.10, 1.56], backY: [1.14, 1.5],
  },
};
const profile = ([z, hw, y0, y1, yt, tw, cr]) => { // half cross-section, soft corners by corner cutting
  let p = [[0, y0], [hw * .80, y0], [hw * .965, y0 + (y1 - y0) * .16], [hw, y0 + (y1 - y0) * .52], [hw * .988, y1 - .015], [(hw * .985 + tw) / 2 + .02, y1 + (yt - y1) * .55], [tw, yt], [tw * .55, yt + cr * .8], [0, yt + cr]];
  for (let k = 0; k < 2; k++) { const o = [p[0]]; for (let i = 0; i < p.length - 1; i++) { const a = p[i], b = p[i + 1], t = k ? .25 : .16; o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], [a[0] + (b[0] - a[0]) * (1 - t), a[1] + (b[1] - a[1]) * (1 - t)]); } o.push(p[p.length - 1]); p = o; } return p.map(q => [q[0], q[1], z]);
};
function loft(st, sub = 7) {
  const rows = []; const cr = (a, b, c, d, t) => { const m1 = (c - a) * .5, m2 = (d - b) * .5, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * b + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * c + (t3 - t2) * m2; };
  for (let i = 0; i < st.length - 1; i++) { const g = k => st[Math.max(0, Math.min(st.length - 1, k))], A = g(i - 1), B = g(i), C = g(i + 1), D = g(i + 2), h = B[0] - C[0], ha = (A[0] - B[0]) || h, hd = (C[0] - D[0]) || h; for (let k = 0; k < sub; k++) { const t = k / sub; rows.push(B.map((b, j) => { if (j === 0) return b + (C[0] - b) * t; const a2 = b + (A[j] - b) * h / ha, d2 = C[j] + (D[j] - C[j]) * h / hd; let v = cr(a2, b, C[j], d2, t); const lo = Math.min(b, C[j]), hi = Math.max(b, C[j]), e = (hi - lo) * .12 + .004; return Math.max(lo - e, Math.min(hi + e, v)); })); } } rows.push(st[st.length - 1]);
  const P = rows.map(profile), K = P[0].length, R = P.length, W = K * 2 - 1, pos = new Float32Array(W * R * 3); P.forEach((p, r) => { for (let i = 0; i < W; i++) { const q = i < K ? p[K - 1 - i] : p[i - K + 1], s = i < K ? -1 : 1; pos.set([q[0] * s, q[1], q[2]], (r * W + i) * 3); } });
  const ix = []; for (let r = 0; r < R - 1; r++) for (let i = 0; i < W - 1; i++) { const a = r * W + i, b = a + 1, c = a + W, d = c + 1; ix.push(a, b, c, b, d, c); } // profile runs top(-x side) -> bottom -> top(+x)
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); const N = g.attributes.normal; // weld seam normals at the crown
  for (let r = 0; r < R; r++) { const a = r * W, b = a + W - 1, n = new V(0, N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, 0, n.y, n.z); N.setXYZ(b, 0, n.y, n.z); }
  // caps
  const f = g.toNonIndexed(); let c = f.attributes.position.getZ(0) - f.attributes.position.getZ(3) ; const out = [f]; for (const r of [0, R - 1]) { const cp = [], z = rows[r][0], s = r ? -1 : 1, my = (rows[r][2] + rows[r][4]) / 2; for (let i = 0; i < W - 1; i++) { const a = (r * W + i) * 3, b = a + 3, A = [pos[a], pos[a + 1], z], B = [pos[b], pos[b + 1], z]; s < 0 ? cp.push(0, my, z, ...B, ...A) : cp.push(0, my, z, ...A, ...B); } const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(cp, 3)); h.computeVertexNormals(); const n = h.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, 0, 0, s); out.push(h); }
  const m = mergeGeometries(out), p = m.attributes.position, n = m.attributes.normal, uv = new Float32Array(p.count * 2), PX = 1024;
  // make every triangle face outward
  for (let i = 0; i < p.count; i += 3) { const a = new V().fromBufferAttribute(p, i), b = new V().fromBufferAttribute(p, i + 1), d = new V().fromBufferAttribute(p, i + 2), q = b.clone().sub(a).cross(d.clone().sub(a)), cen = new V(0, .7, a.z); if (q.dot(a.clone().add(b).add(d).divideScalar(3).sub(cen)) < 0 && Math.abs(q.z) < q.length() * .9) { p.setXYZ(i + 1, d.x, d.y, d.z); p.setXYZ(i + 2, b.x, b.y, b.z); const n1 = new V().fromBufferAttribute(n, i + 1), n2 = new V().fromBufferAttribute(n, i + 2); n.setXYZ(i + 1, n2.x, n2.y, n2.z); n.setXYZ(i + 2, n1.x, n1.y, n1.z); }
    const e = new V(p.getX(i + 1) - p.getX(i), p.getY(i + 1) - p.getY(i), p.getZ(i + 1) - p.getZ(i)).cross(new V(p.getX(i + 2) - p.getX(i), p.getY(i + 2) - p.getY(i), p.getZ(i + 2) - p.getZ(i))).normalize(); for (let k = 0; k < 3; k++) { const nn = new V().fromBufferAttribute(n, i + k); if (nn.dot(e) < 0 && Math.abs(nn.z) < .99) n.setXYZ(i + k, -nn.x, -nn.y, -nn.z); }
    const kind = Math.abs(e.x) > .55 ? (e.x > 0 ? 1 : 0) : e.z > .34 ? 3 : e.z < -.34 ? 4 : 2; for (let k = 0; k < 3; k++) { const x = p.getX(i + k), y = p.getY(i + k), z = p.getZ(i + k); let u, v; if (kind === 0) { u = (z + 3.05) * S0; v = (1.5 - (y - .15)) * S0; } else if (kind === 1) { u = (3.05 - z) * S0; v = (1.5 - (y - .15)) * S0 + 234; } else if (kind === 2) { u = (z + 3.05) * S0; v = (x + 1) * S0 + 468; } else { u = ((kind === 3 ? x : -x) + 1.1) * S0 + (kind === 4 ? 343 : 0); v = (1.5 - (y - .15)) * S0 + 780; } uv[(i + k) * 2] = u / PX; uv[(i + k) * 2 + 1] = 1 - v / PX; } }
  m.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return m;
}
// ---------- livery: colour atlas + material atlas (R glass, G trim, B relief lines)
export function livery(type, paint, style, num, size = 1024) {
  const sh = SHAPES[type], mk = () => { const c = document.createElement('canvas'); c.width = c.height = size; const x = c.getContext('2d'); x.scale(size / 1024, size / 1024); return [c, x]; }, [ca, A] = mk(), [cm, B] = mk();
  const base = new THREE.Color(paint), hsl = {}; base.getHSL(hsl); const dark = new THREE.Color().setHSL(hsl.h, hsl.s * .8, hsl.l * .30).getStyle(), light = hsl.l > .6 ? '#c8371b' : '#f0e4c8', acc = hsl.l > .6 ? '#20262b' : new THREE.Color().setHSL((hsl.h + .06) % 1, Math.min(1, hsl.s * 1.1 + .1), Math.min(.72, hsl.l + .22)).getStyle();
  A.fillStyle = paint; A.fillRect(0, 0, 1024, 1024); B.fillStyle = '#000'; B.fillRect(0, 0, 1024, 1024);
  const side = (fn, flip) => { for (const c of [A, B]) { c.save(); c.beginPath(); c.rect(0, flip ? 234 : 0, 1024, 234); c.clip(); if (flip) { c.translate(3.05 * S0, 234 + 1.65 * S0); c.scale(-S0, -S0); } else { c.translate(3.05 * S0, 1.65 * S0); c.scale(S0, -S0); } } fn(A, B, flip); A.restore(); B.restore(); };
  const poly = (c, p) => { c.beginPath(); p.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.closePath(); };
  const sadu = (c, x0, x1, y, h, a, b, d) => { c.fillStyle = a; c.fillRect(x0, y, x1 - x0, h); const n = Math.round((x1 - x0) / h), w = (x1 - x0) / n; for (let i = 0; i < n; i++) { const X = x0 + i * w; c.fillStyle = b; poly(c, [[X, y], [X + w / 2, y + h / 2], [X, y + h]]); c.fill(); poly(c, [[X + w, y], [X + w / 2, y + h / 2], [X + w, y + h]]); c.fill(); c.fillStyle = d; poly(c, [[X + w / 2, y + h * .2], [X + w * .7, y + h / 2], [X + w / 2, y + h * .8], [X + w * .3, y + h / 2]]); c.fill(); } };
  const text = (c, s, x, y, h, flip, col, w = 900) => { c.save(); c.translate(x, y); c.scale(flip ? -1 : 1, -1); c.scale(h / 100, h / 100); c.fillStyle = col; c.font = `${w} 130px "Saira Condensed",sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(s, 0, 6); c.restore(); };
  for (const flip of [0, 1]) side((a, b) => {
    if (style === 0) { a.fillStyle = dark; a.fillRect(-3.1, 0, 6.2, .36); sadu(a, -2.75, 2.75, .37, .15, light, dark, acc); }
    if (style === 1) { a.fillStyle = dark; poly(a, [[-3.1, .1], [-3.1, 1.12], [-1.1, .92], [1.1, .52], [2.9, .46], [2.9, .1]]); a.fill(); a.fillStyle = acc; poly(a, [[-3.1, 1.12], [-3.1, 1.2], [-1.0, .99], [1.2, .57], [2.9, .49], [2.9, .46], [1.1, .52], [-1.1, .92]]); a.fill(); a.fillStyle = light; for (let i = 0; i < 5; i++) { poly(a, [[-2.6 + i * .34, .30 + i * .045], [-2.0 + i * .34, .62 - i * .02], [-1.9 + i * .34, .62 - i * .02], [-2.45 + i * .34, .30 + i * .045]]); a.fill(); } }
    if (style === 2) { a.fillStyle = light; poly(a, [[-3.1, .1], [-3.1, .60], [-.4, .60], [.5, .1]]); a.fill(); a.fillStyle = acc; poly(a, [[.5, .1], [-.4, .6], [-.1, .6], [.8, .1]]); a.fill(); a.fillStyle = dark; poly(a, [[.92, .1], [.02, .6], [.12, .6], [1.02, .1]]); a.fill(); }
    // number plate
    a.fillStyle = '#f3efe6'; a.beginPath(); a.roundRect(-.22 - .5, .47, .62, .40, .05); a.fill(); text(a, String(num), -.41, .67, .33, flip, '#141414'); text(a, 'SHAMAL', 1.62, .30, .10, flip, style === 2 ? '#141414' : light, 700); text(a, 'RAID', -1.98, .90, .09, flip, light, 700);
    // sills, door cuts, handles
    b.fillStyle = '#0f0'; b.fillRect(-3.1, 0, 6.2, .205); a.fillStyle = BLACK; a.fillRect(-3.1, 0, 6.2, .205); b.strokeStyle = '#00f'; b.lineWidth = .016; b.lineJoin = 'round'; const top = sh.cab[1][2] + .01; for (const [f, r] of sh.doors) { b.beginPath(); b.moveTo(f, top); b.lineTo(f - .02, .26); b.lineTo(r, .26); b.lineTo(r, top); b.stroke(); a.fillStyle = BLACK; a.beginPath(); a.roundRect(r + .07, top - .13, .17, .035, .015); a.fill(); b.fillStyle = '#0f0'; b.fillRect(r + .07, top - .13, .17, .035); }
    b.beginPath(); b.moveTo(sh.hood[0] - .02, top - .05); b.lineTo(sh.hood[1], top - .20); b.stroke(); if (sh.bed) { b.beginPath(); b.moveTo(sh.bed[1] + .13, .24); b.lineTo(sh.bed[1] + .13, top); b.stroke(); }
    for (const w of sh.win) { b.lineWidth = .07; b.strokeStyle = '#0f0'; a.strokeStyle = BLACK; a.lineWidth = .07; poly(a, w); a.stroke(); a.fillStyle = '#07090b'; a.fill(); poly(b, w); b.stroke(); b.fillStyle = '#f00'; b.fill(); }
  }, flip);
  // top view: u along z, v across
  for (const c of [A, B]) { c.save(); c.beginPath(); c.rect(0, 468, 1024, 312); c.clip(); c.translate(3.05 * S0, 468 + S0); c.scale(S0, S0); }
  if (style === 0) { sadu(A, 1.0, 2.75, -.16, .32, light, dark, acc); } if (style === 1) { A.fillStyle = dark; A.fillRect(-3, -.42, 6, .84); A.fillStyle = acc; A.fillRect(-3, -.47, 6, .05); A.fillRect(-3, .42, 6, .05); } if (style === 2) { A.fillStyle = light; A.fillRect(-3, -.5, 6, .30); A.fillStyle = acc; A.fillRect(-3, -.18, 6, .07); }
  B.strokeStyle = '#00f'; B.lineWidth = .016; { const [a, b] = sh.hood; B.strokeRect(a, -.70, b - a, 1.40); A.fillStyle = BLACK; B.fillStyle = '#0f0'; for (const s of [-1, 1]) for (let i = 0; i < 5; i++) { A.fillRect(a + .25 + i * .085, s * .42 - .15, .045, .30); B.fillRect(a + .25 + i * .085, s * .42 - .15, .045, .30); } } A.fillStyle = '#f3efe6'; A.beginPath(); A.roundRect(-.62, -.30, .62, .60, .05); A.fill(); A.save(); A.translate(-.31, 0); A.rotate(Math.PI / 2); A.scale(.0046, .0046); A.fillStyle = '#141414'; A.font = '900 120px "Saira Condensed",sans-serif'; A.textAlign = 'center'; A.textBaseline = 'middle'; A.fillText(String(num), 0, 8); A.restore();
  if (sh.bed) { const [a, b] = sh.bed; A.fillStyle = '#101113'; B.fillStyle = '#0f0'; A.fillRect(a, -.80, b - a, 1.6); B.fillRect(a, -.80, b - a, 1.6); B.fillStyle = '#0ff'; for (let i = 0; i < 9; i++) B.fillRect(a, -.72 + i * .18, b - a, .03); }
  A.restore(); B.restore();
  // front and rear faces
  for (const rear of [0, 1]) { const ox = rear ? 343 : 0; for (const c of [A, B]) { c.save(); c.beginPath(); c.rect(ox, 780, 343, 234); c.clip(); c.translate(ox + 1.1 * S0, 780 + 1.65 * S0); c.scale(S0, -S0); } const [y0, y1] = rear ? sh.backY : sh.shieldY, w = sh.cab[2][5];
    const g = [[-w - .10, y0], [-w + .03, y1], [w - .03, y1], [w + .10, y0]]; A.strokeStyle = BLACK; B.strokeStyle = '#0f0'; A.lineWidth = B.lineWidth = .07; poly(A, g); A.stroke(); A.fillStyle = '#07090b'; A.fill(); poly(B, g); B.stroke(); B.fillStyle = '#f00'; B.fill();
    A.fillStyle = BLACK; B.fillStyle = '#0f0'; const gy = sh.tub[1][2]; A.fillRect(-1.1, 0, 2.2, gy + .08); B.fillRect(-1.1, 0, 2.2, gy + .08); if (rear) { text(A, 'SHAMAL', 0, .60, .19, 0, light); } A.restore(); B.restore(); }
  const T = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; }; return { map: T(ca, 1), mask: T(cm, 0) };
}
// ---------- hard parts
function trim(type) {
  const sh = SHAPES[type], f = sh.tub[0], w = f[1], zf = f[0], zr = sh.tub[sh.tub.length - 1][0], P = [], wb = TRUCKS[type].wb, tw = TRUCKS[type].tw, hw = sh.tub[4][1], yt = sh.tub[4][4], roof = sh.cab[3][4] + sh.cab[3][6], rz = sh.cab[2][0], big = type === 'behemoth';
  // grille with mesh bars, headlights, LED strips
  const gy = (f[2] + f[4]) / 2 + .02, gh = (f[4] - f[2]) * .72, gw = w * 1.10; P.push(box(gw, gh, .06, 0, gy, zf + .005, BLACK, M.plastic)); for (let i = 0; i < 5; i++) P.push(box(gw * .94, .018, .05, 0, gy - gh * .36 + i * gh * .18, zf + .03, i === 2 ? ALU : DARK, i === 2 ? M.chrome : M.steel, 0, 0, 0, .004)); for (let i = -6; i <= 6; i++) P.push(box(.012, gh * .86, .03, i * gw * .07, gy, zf + .02, DARK, M.steel, 0, 0, 0, .003));
  P.push(...mir(s => { const x = s * w * .80, r = big ? .115 : .10; return [cyl(r + .035, .10, x, gy + .01, zf - .01, BLACK, M.plastic, 'z', 24), cyl(r, .03, x, gy + .01, zf + .045, '#fff6e2', M.lamp, 'z', 24), cyl(r + .014, .02, x, gy + .01, zf + .048, ALU, M.chrome, 'z', 24, r + .02), box(.20, .035, .05, x * 1.02, gy - gh * .52, zf - .01, '#ffb14a', M.amber)]; }));
  // tubular bull bar, winch, skid plate, tow hooks
  const by = f[2] - .02; P.push(tube([[-w * 1.02, by + .12, zf - .15], [-w * .92, by + .02, zf + .16], [-w * .45, by, zf + .25], [w * .45, by, zf + .25], [w * .92, by + .02, zf + .16], [w * 1.02, by + .12, zf - .15]], .038, DARK, M.steel, 10, 40), tube([[-w * .50, by, zf + .245], [-w * .46, by + .36, zf + .20], [w * .46, by + .36, zf + .20], [w * .50, by, zf + .245]], .032, DARK, M.steel, 10, 30)); if (big) P.push(tube([[-w * .92, by + .02, zf + .16], [-w * .90, by + .55, zf + .10], [w * .90, by + .55, zf + .10], [w * .92, by + .02, zf + .16]], .034, DARK, M.steel, 10, 34));
  P.push(cyl(.06, .36, 0, by + .06, zf + .11, ALU, M.chrome, 'x', 16), box(.10, .15, .14, -.22, by + .06, zf + .11, DARK, M.steel), box(.10, .15, .14, .22, by + .06, zf + .11, DARK, M.steel), box(w * 1.5, .02, .62, 0, by - .09, zf - .12, ALU, M.steel, .42)); P.push(...mir(s => [new THREE.TorusGeometry(.045, .014, 8, 16).rotateY(Math.PI / 2).translate(s * w * .52, by - .04, zf + .24)].map(g => paintG(g, '#c8371b', M.paint))));
  // light bar on the roof
  const lw = sh.cab[2][5] * 1.7, ly = roof + .085, lz = rz - .08; P.push(box(lw + .06, .10, .09, 0, ly, lz, BLACK, M.plastic)); for (let i = 0; i < 8; i++) P.push(box(lw / 8 - .02, .062, .02, (i - 3.5) * lw / 8, ly, lz + .05, '#fff6e2', M.lamp, 0, 0, 0, .004)); P.push(...mir(s => box(.04, .12, .05, s * lw * .46, ly - .06, lz - .02, BLACK, M.steel)));
  // roof scoop / rack
  if (type === 'oryx') { P.push(box(.44, .10, .5, 0, roof + .03, -.35, BLACK, M.plastic, -.10)); P.push(...mir(s => tube([[s * .52, roof - .02, .0], [s * .52, roof + .09, -.12], [s * .52, roof + .08, -1.35], [s * .52, roof - .03, -1.5]], .02, DARK, M.steel, 8, 24))); for (let i = 0; i < 4; i++) P.push(tube([[-.52, roof + .085, -.25 - i * .32], [.52, roof + .085, -.25 - i * .32]], .016, DARK, M.steel, 6, 2)); }
  else if (type === 'behemoth') P.push(...mir(s => [cyl(.065, 1.15, s * .97, 1.42, -1.62, ALU, M.chrome, 'y', 16), cyl(.075, .30, s * .97, 1.12, -1.62, DARK, M.steel, 'y', 16), cyl(.065, .16, s * .97, 2.02, -1.66, ALU, M.chrome, 'y', 16, .075)])); 
  // sport bar and spare wheel in the bed
  if (sh.bed) { const z = sh.bed[1] - .12, h = roof - .02; P.push(tube([[-hw * .82, yt - .02, z], [-hw * .74, h - .10, z - .03], [-hw * .62, h, z - .04], [hw * .62, h, z - .04], [hw * .74, h - .10, z - .03], [hw * .82, yt - .02, z]], .038, DARK, M.steel, 10, 40)); P.push(...mir(s => tube([[s * hw * .72, h - .08, z - .03], [s * hw * .80, yt, z - .75]], .032, DARK, M.steel, 8, 4))); if (!big) P.push(...mir(s => [box(.13, .13, .09, s * .30, h + .02, z + .03, BLACK, M.plastic), cyl(.052, .02, s * .30, h + .02, z + .085, '#fff6e2', M.lamp, 'z', 16)])); const sp = tyreGeo(.82).clone(); sp.rotateZ(Math.PI / 2); sp.scale(.72, .60, .72); sp.translate(0, yt + .17, (sh.bed[0] + sh.bed[1]) / 2 - .06); P.push(sp); P.push(...mir(s => box(.17, .40, .30, s * .72, yt + .18, sh.bed[1] - .38, '#7d1f12', M.paint))); }
  // fenders: rubber-lipped arches over each wheel
  for (const z of [wb, -wb]) P.push(...mir(s => { const g = new THREE.TorusGeometry(.965, .05, 8, 34, Math.PI * .70); g.rotateZ(Math.PI * .15); g.scale(1, 1, 1.9); g.rotateY(Math.PI / 2); g.translate(s * (hw - .005), ARC, z); return paintG(g, BLACK, M.plastic); }));
  // mirrors, wipers, tail lights, exhausts, mud flaps, antenna
  P.push(...mir(s => { const x = s * (sh.cab[1][1] + .02), y = sh.cab[0][2] + .14, z = sh.cab[0][0] - .22; return [box(.10, .15, .07, x + s * .22, y + .05, z, BLACK, M.plastic, 0, 0, 0, .02), tube([[x - s * .02, y - .06, z - .02], [x + s * .18, y + .0, z]], .014, BLACK, M.plastic, 6, 3), box(.10, .26, .04, s * sh.tub[sh.tub.length - 1][1] * .92, .68, zr + .0, '#ff1a08', M.red, 0, 0, 0, .01), cyl(.045, .5, s * .42, .06, zr + .12, ALU, M.chrome, 'z', 14), box(.44, .36, .018, s * tw, -.14, z - 99, BLACK, M.rubber)]; }));
  P.push(...mir(s => box(.42, .34, .016, s * tw * .92, .02, -wb - 1.02, BLACK, M.rubber, -.12))); P.push(tube([[-hw * .8, yt, -.9], [-hw * .8, yt + 1.05, -1.02]], .006, DARK, M.steel, 5, 4)); P.push(box(w * 1.6, .13, .12, 0, sh.tub.at(-1)[2] - .02, zr - .02, DARK, M.steel)); P.push(tube([[-.62, .05, zr - .05], [-.5, -.05, zr - .16], [.5, -.05, zr - .16], [.62, .05, zr - .05]], .035, DARK, M.steel, 8, 24));
  // ladder frame, cage, engine, gearbox, fuel tank under the shell
  P.push(...mir(s => [box(.09, .13, 4.5, s * .42, .06, 0, DARK, M.steel), tube([[s * .42, .06, wb + .55], [s * .60, .40, wb], [s * .42, .06, wb - .60]], .04, '#b3300f', M.paint, 8, 14), tube([[s * .42, .06, -wb + .60], [s * .60, .40, -wb], [s * .42, .06, -wb - .55]], .04, '#b3300f', M.paint, 8, 14)])); for (const z of [wb, .7, -.5, -wb]) P.push(box(.90, .07, .08, 0, .04, z, DARK, M.steel)); P.push(box(.56, .46, .78, 0, .26, wb - .35, STEEL, M.steel, 0, 0, 0, .04), box(.36, .26, .7, 0, -.02, .45, STEEL, M.steel, 0, 0, 0, .05), cyl(.055, 1.35, 0, -.08, -.75, ALU, M.steel, 'z', 12), box(.8, .24, .6, 0, .05, -wb + .0 - .2, DARK, M.plastic, 0, 0, 0, .05), box(hw * 1.72, .05, 4.6, 0, .15, 0, BLACK, M.plastic));
  // inner arch liners hide the cut
  for (const z of [wb, -wb]) P.push(...mir(s => { const r = new THREE.CylinderGeometry(.97, .97, .62, 28, 1, true, Math.PI * .14, Math.PI * .72); r.rotateZ(Math.PI / 2); r.computeBoundingBox(); r.translate(s * (hw - .36), ARC, z); return paintG(r, '#050505', M.rubber); }));
  return mergeGeometries(P.filter(Boolean));
}
// ---------- wheel: carcass + chevron lugs + beadlock rim
export function tyreGeo(hw = 1) {
  const R = WHEEL_R, W = .33, P = [], pf = [[.40, -W * .80], [.43, -W * .92], [.55, -W * 1.02], [.655, -W * 1.0], [.70, -W * .86], [.712, -W * .45], [.716, 0], [.712, W * .45], [.70, W * .86], [.655, W * 1.0], [.55, W * 1.02], [.43, W * .92], [.40, W * .80]]; const g = new THREE.LatheGeometry(pf.map(p => new THREE.Vector2(p[0], p[1])), 48); g.rotateZ(-Math.PI / 2); P.push(paintG(g, '#121212', M.rubber));
  const n = 17, lug = [], pt = (x, a, r) => [x, Math.cos(a) * r, Math.sin(a) * r]; const quad = (a, b, c, d) => lug.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const a0 = (i + (s > 0 ? .5 : 0)) / n * Math.PI * 2, K = 5, st = []; for (let k = 0; k <= K; k++) { const t = k / K, x = s * (.012 + t * (W + .012)), a = a0 + .02 + .30 * Math.pow(t, .85), w = .058 + .030 * t, r = R - .035 * t * t * t, rb = .69 - .05 * t * t * t; st.push([pt(x, a - w, r), pt(x, a + w, r), pt(x, a + w * 1.28, rb), pt(x, a - w * 1.28, rb)]); } { const a = a0 + .32, w = .085, x = s * (W + .022); st.push([pt(x, a - w, .69), pt(x, a + w, .69), pt(x - s * .03, a + w, .60), pt(x - s * .03, a - w, .60)]); }
    for (let k = 0; k <= K; k++) { const A = st[k], B = st[k + 1], o = s > 0 ? 1 : 0; for (const [p, q] of [[0, 1], [1, 2], [3, 0]]) o ? quad(A[p], A[q], B[q], B[p]) : quad(A[q], A[p], B[p], B[q]); } { const A = st[0]; s < 0 ? quad(A[0], A[1], A[2], A[3]) : quad(A[1], A[0], A[3], A[2]); } }
  const l = new THREE.BufferGeometry(); l.setAttribute('position', new THREE.Float32BufferAttribute(lug, 3)); l.computeVertexNormals(); P.push(paintG(l, '#1a1918', M.rubber)); for (const s of [-1, 1]) { const t = new THREE.TorusGeometry(.525, .012, 6, 40); t.rotateY(Math.PI / 2); t.translate(s * W * 1.02, 0, 0); P.push(paintG(t, '#1c1c1c', M.rubber)); } return mergeGeometries(P);
}
function wheelGeo() {
  const P = [tyreGeo()], W = .33; const L = (p, c, m, n = 40) => { const g = new THREE.LatheGeometry(p.map(q => new THREE.Vector2(...q)), n); g.rotateZ(-Math.PI / 2); return paintG(g, c, m); };
  P.push(L([[.41, -W * .82], [.385, -W * .7], [.37, 0], [.385, W * .7], [.41, W * .82]], '#6d7075', M.steel)); for (const s of [-1, 1]) { const x = s * W * .84; const t = new THREE.TorusGeometry(.415, .026, 10, 44); t.rotateY(Math.PI / 2); t.translate(x, 0, 0); P.push(paintG(t, '#c9ccd0', M.chrome)); for (let i = 0; i < 20; i++) { const a = i / 20 * 6.2832; P.push(cyl(.0115, .02, x + s * .026, Math.cos(a) * .415, Math.sin(a) * .415, '#e4e6ea', M.chrome, 'x', 6)); }
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832; for (const e of [-1, 1]) { const g = new THREE.BoxGeometry(.045, .30, .042); g.translate(0, .245, 0); g.rotateX(e * .13); g.rotateX(a); g.translate(x - s * .06, 0, 0); P.push(paintG(g, '#aeb2b7', M.chrome)); } } P.push(cyl(.115, .10, x - s * .04, 0, 0, '#2a2c2f', M.steel, 'x', 20), cyl(.062, .15, x - s * .01, 0, 0, '#c8371b', M.paint, 'x', 16)); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832 + .2; P.push(cyl(.013, .03, x + s * .012, Math.cos(a) * .09, Math.sin(a) * .09, ALU, M.chrome, 'x', 6)); } }
  P.push(cyl(.26, .03, -.05, 0, 0, '#8d8f93', M.steel, 'x', 32), box(.09, .16, .20, -.05, .20, .06, '#c8371b', M.paint)); return mergeGeometries(P);
}
const axleGeo = () => mergeGeometries([cyl(.075, 1.9, 0, 0, 0, STEEL, M.steel, 'x', 14), paintG(new THREE.SphereGeometry(.20, 20, 14).scale(1, 1, .9), STEEL, M.steel), cyl(.16, .10, 0, 0, .17, DARK, M.steel, 'z', 18), ...mir(s => [box(.10, .22, .16, s * .62, .02, 0, DARK, M.steel), cyl(.12, .10, s * .92, 0, 0, DARK, M.steel, 'x', 16)])]);
// unit-length coil-over along +y: body, rod and spring
const shockGeo = () => { const pts = []; for (let i = 0; i <= 90; i++) { const a = i / 90 * Math.PI * 2 * 7; pts.push(new V(Math.cos(a) * .078, .18 + i / 90 * .68, Math.sin(a) * .078)); } return mergeGeometries([cyl(.048, .55, 0, .72, 0, ALU, M.chrome, 'y', 14), cyl(.024, .5, 0, .24, 0, '#dfe2e6', M.chrome, 'y', 10), paintG(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 110, .0135, 6), '#d8a013', M.paint), cyl(.09, .02, 0, .17, 0, DARK, M.steel, 'y', 16), cyl(.09, .02, 0, .87, 0, DARK, M.steel, 'y', 16)]); };

const DIRT = /* glsl */`uniform float uDirt,uWetC;`;
const HARD = /* glsl */`float m=vC.a;s.alb=vC.rgb;
  if(m<.12){s.rough=.88;}else if(m<.3){s.rough=.62;}else if(m<.5){s.rough=.42;s.metal=.85;}else if(m<.7){s.rough=.16;s.metal=1.;}else if(m<.8){s.rough=.38;s.coat=.6;}
  else if(m<.88){s.emi=vec3(1.,.42,.06)*1.2;s.rough=.2;}else if(m<.96){s.emi=vec3(1.,.03,.01)*(.35+BR*9.);s.rough=.2;}else{s.alb=vec3(.7);s.rough=.08;s.emi=vec3(1.,.93,.8)*(LAMP);}
  float dn=texture(tNoise,vL.xz*.45+vL.y*.31).r;float d=DI*smoothstep(.25,.75,dn+DI*.35-m*.15);if(m<.8){s.alb=mix(s.alb,uSandCol*.82,d*DK);s.rough=mix(s.rough,.95,d*.9);s.metal*=1.-d;s.coat*=1.-d;}
`;
const hardMat = () => lit({ dynamic: true, defines: { USE_VCOL: 1 }, uniforms: { uBrake: { value: 0 }, uLamp: { value: 1 }, uDirt: { value: .3 } }, fragHead: 'uniform float uBrake,uLamp,uDirt;', frag: HARD.replaceAll('BR', 'uBrake').replaceAll('LAMP', 'uLamp*(1.5+uNight*9.)').replaceAll('DI', 'uDirt').replaceAll('DK', '.8') });
const instMat = (dk, ao) => lit({ dynamic: true, defines: { USE_VCOL: 1 }, vertHead: 'attribute float iD;varying float vD;', vert: 'vD=iD;', fragHead: 'varying float vD;', frag: HARD.replaceAll('BR', '0.').replaceAll('LAMP', '1.').replaceAll('DI', 'vD').replaceAll('DK', dk) + (ao ? 'float rr=length(vL.yz);s.ao=mix(.35,1.,smoothstep(.66,.74,rr))*mix(1.,.6,smoothstep(.40,.30,rr));' : 's.ao=.6;') });
const bodyMat = () => lit({ dynamic: true, uniforms: { tMap: { value: null }, tMk: { value: null }, uDirt: { value: .3 }, uWetC: { value: 0 }, uWB: { value: 1.7 } }, fragHead: DIRT + 'uniform sampler2D tMap,tMk;uniform float uWB;', frag: `
  vec2 wz=vec2(abs(vL.z)-uWB,vL.y-(${ARC.toFixed(2)}));if(length(wz)<.95&&abs(vL.x)>.40)discard;
  vec4 c=texture(tMap,vUv);vec3 k=texture(tMk,vUv).rgb;s.alb=c.rgb;s.rough=.34;s.metal=.0;s.coat=1.;
  float flake=hash12(floor(vL.xz*420.)+floor(vL.y*420.)*7.);s.N=normalize(s.N+(vec3(flake,fract(flake*7.3),fract(flake*13.7))-.5)*.09);s.metal=.35;s.alb*=1.12;
  float line=k.b;s.alb*=1.-line*.88;s.ao*=1.-line*.7;if(k.g>.5){s.alb=min(s.alb,vec3(.03));s.rough=.68;s.coat=0.;s.metal=0.;}
  if(k.r>.5){s.alb=vec3(.006,.008,.010);s.rough=.05;s.metal=0.;s.coat=1.;s.N=s.Ng;}
  s.ao*=mix(.45,1.,smoothstep(-.05,.5,vL.y));
  float dn=texture(tNoise,vL.zy*.35+vL.x*.2).r*.65+texture(tNoise,vL.zy*1.7+vL.x).g*.45;float hgt=smoothstep(1.15,.10,vL.y);float back=smoothstep(.3,-2.6,vL.z);float d=sat(uDirt*(.35+1.15*hgt+.45*back))*smoothstep(.22,.72,dn+uDirt*.30);
  float fan=smoothstep(.55,.0,abs(length(wz)-1.05))*uDirt;d=max(d,fan*smoothstep(.3,.6,dn+.12)*.9);if(k.r>.5)d*=.45;
  s.alb=mix(s.alb,uSandCol*.80,d*.88);s.rough=mix(s.rough,.94,d);s.coat*=1.-d*.95;s.metal*=1.-d;s.alb*=1.-.25*uWetC;s.rough=mix(s.rough,.12,uWetC*.7);s.coat=max(s.coat,uWetC*.8);
  // fresnel rim: grazing sky light wrapping the silhouette
  s.emi+=pow(1.-sat(dot(s.Ng,s.V)),4.)*uAmbHor*.35*(1.-d*.6);` });
const cache = {};
export class TruckFleet { // shared instanced wheels, axles and shocks for every truck on screen
  constructor(scene, max = 9) {
    this.scene = scene; this.max = max; const mk = (g, m, n) => { const o = new THREE.InstancedMesh(g, m, n); g.setAttribute('iD', new THREE.InstancedBufferAttribute(new Float32Array(n), 1)); o.frustumCulled = false; o.count = 0; o.layers.enable(1); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); scene.add(o); return o; };
    this.wheels = mk(wheelGeo(), instMat('.62', 1), max * 4); this.axles = mk(axleGeo(), instMat('.7', 0), max * 2); this.shocks = mk(shockGeo(), instMat('.5', 0), max * 8); this.list = [];
  }
  begin() { this.wheels.count = this.axles.count = this.shocks.count = 0; }
  end() { for (const o of [this.wheels, this.axles, this.shocks]) { o.instanceMatrix.needsUpdate = true; o.geometry.attributes.iD.needsUpdate = true; } }
}
const m4 = new THREE.Matrix4(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v1 = new V(), v2 = new V(), v3 = new V(1, 1, 1), X = new V(1, 0, 0), Y = new V(0, 1, 0);
export class Truck {
  constructor(fleet, type, paint, style, num, hero) {
    this.fleet = fleet; this.root = new THREE.Group(); fleet.scene.add(this.root); this.dirt = .25; this.wet = 0; this.bm = bodyMat(); this.hm = hardMat(); this.build(type, paint, style, num, hero);
  }
  build(type, paint, style, num, hero) {
    const k = [type, paint, style, num].join(); if (k === this.key) return; this.key = k; this.type = type; this.root.clear(); const c = cache[type] ??= { tub: loft(SHAPES[type].tub), cab: loft(SHAPES[type].cab), trim: trim(type) }; const L = livery(type, paint, style, num, hero ? 2048 : 1024); this.L?.map.dispose(); this.L?.mask.dispose(); this.L = L; const u = this.bm.uniforms; u.tMap.value = L.map; u.tMk.value = L.mask; u.uWB.value = TRUCKS[type].wb;
    for (const [g, m] of [[c.tub, this.bm], [c.cab, this.bm], [c.trim, this.hm]]) { const o = new THREE.Mesh(g, m); o.layers.enable(1); o.frustumCulled = true; this.root.add(o); } this.wb = TRUCKS[type].wb; this.tw = TRUCKS[type].tw;
  }
  // pose: {pos,q,steer,wheels:[{len,rot}],brake,lamp}
  update(p, dt) {
    const r = this.root, F = this.fleet; r.position.copy(p.pos); r.quaternion.copy(p.q); r.updateMatrixWorld(); const h = this.hm.uniforms, b = this.bm.uniforms; h.uBrake.value = p.brake; h.uLamp.value = p.lamp ?? 1; h.uDirt.value = this.dirt; b.uDirt.value = this.dirt; b.uWetC.value = this.wet;
    if (F.wheels.count >= F.max * 4) return; const hy = [];
    for (let i = 0; i < 4; i++) { const w = p.wheels[i], s = i % 2 ? 1 : -1, f = i < 2, y = .10 - SUSP + Math.min(w.len, .62); hy.push(y); const n = F.wheels.count++; q1.setFromAxisAngle(Y, f ? -p.steer : p.steer * .16); q2.setFromAxisAngle(X, w.rot); q1.multiply(q2); m4.compose(v1.set(-s * this.tw, y, f ? this.wb : -this.wb), q1, v3).premultiply(r.matrixWorld); F.wheels.setMatrixAt(n, m4); F.wheels.geometry.attributes.iD.array[n] = Math.min(1, this.dirt * 1.1 + .15) * (1 - this.wet * .6); }
    for (let k = 0; k < 2; k++) { const a = hy[k * 2], c = hy[k * 2 + 1], z = k ? -this.wb : this.wb, roll = Math.atan2(a - c, this.tw * 2), n = F.axles.count++; q1.setFromAxisAngle(v1.set(0, 0, 1), roll); m4.compose(v1.set(0, (a + c) / 2, z), q1, v3).premultiply(r.matrixWorld); F.axles.setMatrixAt(n, m4); F.axles.geometry.attributes.iD.array[n] = this.dirt;
      for (const s of [-1, 1]) for (const e of [-1, 1]) { const x0 = s * .66, y0 = (a + c) / 2 + (s > 0 ? 1 : -1) * Math.tan(roll) * .66 + .04; v1.set(x0, y0, z + e * .10); v2.set(s * .55, .52, z + e * .34).sub(v1); const l = v2.length(); q1.setFromUnitVectors(Y, v2.divideScalar(l)); m4.compose(v1, q1, v2.set(1.1, l, 1.1)).premultiply(r.matrixWorld); const j = F.shocks.count++; F.shocks.setMatrixAt(j, m4); F.shocks.geometry.attributes.iD.array[j] = this.dirt * .6; } }
  }
  dispose() { this.fleet.scene.remove(this.root); this.L.map.dispose(); this.L.mask.dispose(); }
}
