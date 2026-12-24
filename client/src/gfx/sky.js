import * as THREE from 'three';
import { U, pass, WORLD_GLSL } from './common.js';
// Single-scattering atmosphere integrated on the CPU into a small table, which also yields sun colour and ambient light.
const RG = 6360e3, RT = 6420e3, BR = [5.8e-6, 13.5e-6, 33.1e-6], HR = 8000, HM = 1300;
const dens = (o, d, len, N, bm) => { let r = 0, m = 0; const st = len / N; for (let i = 0; i < N; i++) { const t = (i + .5) * st, x = o[0] + d[0] * t, y = o[1] + d[1] * t, z = o[2] + d[2] * t, h = Math.sqrt(x * x + y * y + z * z) - RG; if (h < -200) return null; r += Math.exp(-h / HR) * st; m += Math.exp(-h / HM) * st; } return [r, m]; };
const hit = (o, d, R) => { const b = o[0] * d[0] + o[1] * d[1] + o[2] * d[2], c = o[0] * o[0] + o[1] * o[1] + o[2] * o[2] - R * R, q = b * b - c; return q < 0 ? -1 : -b + Math.sqrt(q); };
export const TOD = {
  golden: { el: 17, I: 23, mie: 7e-6, exp: 1.0, fog: .72, night: 0, amb: 1.0 },
  noon: { el: 52, I: 19, mie: 6e-6, exp: .70, fog: .7, night: 0, amb: 1.0 },
  dusk: { el: 3.2, I: 26, mie: 11e-6, exp: 1.75, fog: 1.25, night: 1, amb: 1.25 },
};
export function setSky(key, az, theme) {
  const q = TOD[key], el = q.el * Math.PI / 180, sun = [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)], o = [0, RG + 60, 0], BM = q.mie;
  const trans = d => { const L = hit(o, d, RT), D = dens(o, d, L, 24, BM) || [1e7, 1e7]; return BR.map((b, i) => Math.exp(-(b * D[0] + BM * 1.1 * D[1] * [.8, 1, 1.3][i]))); };
  const W = 128, H = 64, data = new Uint16Array(W * H * 4), raw = new Float32Array(W * H * 3), sh = Math.hypot(sun[0], sun[2]), sx = sun[0] / sh, sz = sun[2] / sh, hf = THREE.DataUtils.toHalfFloat, dust = theme.sand;
  for (let y = H / 2; y < H; y++) for (let x = 0; x < W; x++) {
    const v = (y + .5) / H * 2 - 1, e = v * v * Math.PI / 2 + .004, a = x / (W - 1) * Math.PI, c = Math.cos(e), d = [c * (sx * Math.cos(a) - sz * Math.sin(a)), Math.sin(e), c * (sz * Math.cos(a) + sx * Math.sin(a))];
    const L = hit(o, d, RT), N = 20, st = L / N; let R = [0, 0, 0], M = [0, 0, 0], or = 0, om = 0;
    for (let i = 0; i < N; i++) { // quadratic step spacing: detail near the ground
      const t0 = L * (i / N) ** 2, t1 = L * ((i + 1) / N) ** 2, t = (t0 + t1) / 2, ds = t1 - t0, p = [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t], h = Math.hypot(...p) - RG, dr = Math.exp(-h / HR) * ds, dm = Math.exp(-h / HM) * ds; or += dr; om += dm;
      const l = dens(p, sun, hit(p, sun, RT), 8, BM); if (!l) continue;
      for (let k = 0; k < 3; k++) { const T = Math.exp(-(BR[k] * (or + l[0]) + BM * 1.1 * (om + l[1]) * [.8, 1, 1.3][k])); R[k] += T * dr; M[k] += T * dm; }
    }
    const mu = d[0] * sun[0] + d[1] * sun[1] + d[2] * sun[2], pr = .0597 * (1 + mu * mu), g = .74, pm = .1194 * ((1 - g * g) * (1 + mu * mu)) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * mu, 1.5)), hz = Math.exp(-e * 9);
    for (let k = 0; k < 3; k++) { let C = q.I * (R[k] * BR[k] * pr + M[k] * BM * pm + (R[k] * BR[k] + M[k] * BM) * .035); C = C * (1 - hz * .28) + hz * .28 * C * (dust[k] / dust[1] * .75 + .25); C += [.016, .022, .046][k] * q.night * (1.2 - .7 * v); raw[(y * W + x) * 3 + k] = C; }
  }
  // below the horizon: mirrored haze, darkened by ground
  for (let y = 0; y < H / 2; y++) for (let x = 0; x < W; x++) for (let k = 0; k < 3; k++) raw[(y * W + x) * 3 + k] = raw[((H / 2) * W + x) * 3 + k] * .92;
  for (let i = 0; i < W * H; i++) { for (let k = 0; k < 3; k++) data[i * 4 + k] = hf(Math.min(raw[i * 3 + k], 6e4)); data[i * 4 + 3] = hf(1); }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.HalfFloatType); tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true; U.tSky.value?.dispose(); U.tSky.value = tex;
  // irradiance / pi for up and horizontal normals
  const up = [0, 0, 0], ho = [0, 0, 0]; let wu = 0, wh = 0; for (let y = H / 2; y < H; y++) { const v = (y + .5) / H * 2 - 1, e = v * v * Math.PI / 2, dw = Math.cos(e) * v; for (let x = 0; x < W; x++) { const a = Math.sin(e) * dw, b = Math.cos(e) * dw; wu += a; wh += b; for (let k = 0; k < 3; k++) { const c = Math.min(raw[(y * W + x) * 3 + k], 8); up[k] += c * a; ho[k] += c * b; } } }
  const T = trans(sun), sc = T.map(t => t * q.I * .20 * (q.night ? 1.6 : 1)), gnd = sc.map((s, k) => (s * sun[1] + up[k] / wu) * theme.sand[k]);
  U.uSun.value.set(...sun); U.uSunCol.value.set(...sc); U.uAmbUp.value.set(...up.map(v => v / wu * q.amb)); U.uAmbHor.value.set(...ho.map((v, k) => (v / wh * .5 + gnd[k] * .5) * q.amb)); U.uAmbDn.value.set(...gnd.map(v => v * .85)); U.uFogK.value = q.fog; U.uNight.value = q.night;
  return q;
}
export const SKY_FRAG = /* glsl */`
vec3 skyFull(vec3 d,float discs){vec3 c=skyCol(d);float mu=dot(d,uSun);
  if(d.y>0.){ // two drifting cloud decks, lit by how much sun leaks through them
    vec2 p=d.xz/(d.y+.12);vec2 w=uWind*uTime*.0016;vec2 ls=normalize(uSun.xz+1e-4)*.03;float a=texture(tNoise,p*.055+w).r,b=texture(tNoise,p*.17+w*1.7+a*.12).g,e=texture(tNoise,vec2(dot(p,uWind),dot(p,vec2(-uWind.y,uWind.x))*3.2)*.11+w*2.).r;
    float cl=smoothstep(.52,.86,a*.62+b*.40)*.75+smoothstep(.5,.85,e*.7+a*.35)*.35;cl*=smoothstep(.02,.20,d.y);float th=texture(tNoise,(p+ls*2.)*.055+w).r*.62+texture(tNoise,(p+ls)*.17+w*1.7+a*.12).g*.40;float lit=smoothstep(.26,-.12,th-(a*.62+b*.40))*(1.1-.55*sat(cl));vec3 lc=uSunCol*lit*.42+uSunCol*(.06+.55*pow(sat(mu*.5+.5),6.)+1.3*pow(sat(mu),40.))+uAmbUp*.9;c=mix(c,lc,sat(cl)*.72);
    if(uNight>.5){vec2 g=d.xz/(1.+d.y)*190.;vec2 i=floor(g);float h=hash12(i);vec2 f=g-i-.5-(vec2(hash12(i+7.),hash12(i+13.))-.5)*.6;c+=step(.965,h)*smoothstep(.13,.0,length(f))*vec3(.8,.9,1.1)*.35*smoothstep(.12,.55,d.y)*(1.-cl)*(.6+.4*sin(uTime*3.+h*99.));}}
  float disc=smoothstep(.99994,.99998,mu)*step(0.,d.y+.02);c+=discs*uSunCol*disc*160.;return c;}
`;
export function skyMesh() {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 1, 3, -1, 1, -1, 3, 1]), 3));
  const m = new THREE.ShaderMaterial({ uniforms: { ...U, uInvVP: { value: new THREE.Matrix4() } }, depthWrite: false, depthFunc: THREE.LessEqualDepth, vertexShader: 'varying vec2 vS;void main(){vS=position.xy;gl_Position=vec4(position.xy,.9999999,1.);}', fragmentShader: `precision highp float;precision highp int;varying vec2 vS;uniform mat4 uInvVP;${WORLD_GLSL}${SKY_FRAG}void main(){vec4 a=uInvVP*vec4(vS,1.,1.);gl_FragColor=vec4(min(skyFull(normalize(a.xyz/a.w-uCam),1.),vec3(400.)),1.);}` });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 100; const v = new THREE.Matrix4(); o.onBeforeRender = (r, s, c) => { m.uniforms.uInvVP.value.copy(c.matrixWorld).multiply(c.projectionMatrixInverse); m.uniformsNeedUpdate = true; }; return o;
}
