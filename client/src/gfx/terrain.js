import * as THREE from 'three';
import { U, lit, pass, blit, rt } from './common.js';
import { THEMES } from '../../../shared/world.js';
const VERT = /* glsl */`
attribute float lvl;uniform float uS0;uniform vec3 uTC;uniform float uG;
uniform highp sampler2D tHeight;
int mirV(int i){int n=1280;i=((i%(2*n))+2*n)%(2*n);return i<n?i:2*n-1-i;}
float hV(ivec2 p){return texelFetch(tHeight,ivec2(mirV(p.x),mirV(p.y)),0).r;}
float hAt(vec2 w){vec2 g=(w+1280.)*.5;vec2 b=floor(g),f=g-b;ivec2 i=ivec2(b);vec2 f2=f*f,f3=f2*f;
  vec4 wx=vec4(1.-3.*f.x+3.*f2.x-f3.x,4.-6.*f2.x+3.*f3.x,1.+3.*f.x+3.*f2.x-3.*f3.x,f3.x)/6.,wy=vec4(1.-3.*f.y+3.*f2.y-f3.y,4.-6.*f2.y+3.*f3.y,1.+3.*f.y+3.*f2.y-3.*f3.y,f3.y)/6.;float r=0.;
  for(int y=0;y<4;y++)r+=dot(vec4(hV(i+ivec2(-1,y-1)),hV(i+ivec2(0,y-1)),hV(i+ivec2(1,y-1)),hV(i+ivec2(2,y-1))),wx)*wy[y];return r;}
`;
const FRAG_HEAD = /* glsl */`
vec3 tri3(sampler2D t,vec3 p,vec3 w,out vec4 hr){vec3 n=vec3(0.);hr=vec4(0.);
  if(w.x>.02){vec4 a=texture(t,p.zy);vec2 q=a.xy*2.-1.;n+=vec3(0.,q.y,q.x)*w.x;hr+=a*w.x;}
  if(w.y>.02){vec4 a=texture(t,p.xz);vec2 q=a.xy*2.-1.;n+=vec3(q.x,0.,q.y)*w.y;hr+=a*w.y;}
  if(w.z>.02){vec4 a=texture(t,p.xy);vec2 q=a.xy*2.-1.;n+=vec3(q.x,q.y,0.)*w.z;hr+=a*w.z;}return n;}
`;
// Shared by terrain, boulders and arches so everything reads as one geology.
export const ROCK_GLSL = /* glsl */`
void rockSurf(vec3 P,vec3 Ng,float dist,out vec3 alb,out vec3 N,out float rough,out float cav){
  vec3 w=pow(abs(Ng),vec3(6.));w/=w.x+w.y+w.z;vec4 a,b;vec3 n1=tri3(tRock,P*vec3(.075,.105,.075),w,a);vec3 n=n1*1.15;cav=a.z;rough=a.w;
  #if TQ>0
  if(dist<140.){float k=smoothstep(140.,60.,dist);vec3 n2=tri3(tRock,P.zxy*vec3(.41,.41,.41)+.3,w.yzx,b);n+=n2.yzx*.0+tri3(tRock,P*.37+.31,w,b)*k*.85;cav=mix(cav,cav*.55+b.z*.45,k);}
  #endif
  float wob=texture(tNoise,P.xz*.0031).r*9.+texture(tNoise,P.xz*.021).g*1.6;float y=P.y+wob;
  float l1=texture(tNoise,vec2(.37,y*.0137)).r,l2=texture(tNoise,vec2(.71,y*.052)).g,l3=texture(tNoise,vec2(.13,y*.19)).b;
  vec3 c=uRockCol*(.55+.95*l1);c=mix(c,uRockCol*vec3(1.55,1.62,1.6)+.05,smoothstep(.55,.72,l2)*.65);c*=.72+.56*l3;
  float side=1.-abs(Ng.y);vec2 sv=vec2(dot(P.xz,normalize(vec2(-Ng.z,Ng.x)+1e-4)),P.y);float st=texture(tNoise,vec2(sv.x*.055,sv.y*.0045)).g;c=mix(c,c*vec3(.36,.31,.31),smoothstep(.5,.74,st)*side*.7);   // desert varnish
  c*=.45+1.0*cav;alb=c;N=normalize(Ng+n);}
`;
const FRAG = /* glsl */`
  float dist=length(uCam-vP);vec2 X=vP.xz,uv=wuv(X);vec4 sl=texture(tSlope,uv);vec3 Ng=normalize(vec3(-sl.x,1.,-sl.y));
  vec4 mk=texture(tMask,uv),tk=texture(tTrack,uv);float road=tk.x,lat=tk.y,asp=tk.z;
  vec4 n0=texture(tNoise,X*.0019),n1=texture(tNoise,X*.017),n2=texture(tNoise,X*.13);
  float slope=1.-Ng.y;
  // ---------- sand
  vec2 wd=uWind,wp=vec2(-wd.y,wd.x);vec2 q=vec2(dot(X,wp),dot(X,wd));float near=smoothstep(95.,18.,dist),mid=smoothstep(520.,90.,dist);
  float slip=smoothstep(.10,.155,slope);float crest=(mk.z-.5)*2.;
  float edge=road+(n1.g-.5)*4.2+(n2.r-.5)*1.4;float onroad=1.-smoothstep(-1.1,1.3,edge);
  float ripA=(1.-slip*.85)*(1.-onroad*.92)*smoothstep(.28,.55,n0.g+n1.r*.35);
  vec4 r1=texture(tSand,q*vec2(.19,.23)),r2=texture(tSand,q*vec2(.043,.061)+.37);
  vec2 dn=(r1.xy*2.-1.)*near*ripA*1.15+(r2.xy*2.-1.)*mid*(.35+.4*ripA)*.75;
  float hD=mix(.5,r1.z,near*ripA)*.6+r2.z*.4;float relief=1.;
  #if TQ>0
  {vec2 l2=vec2(dot(uSun.xz,wp),dot(uSun.xz,wd));float tl=.055/max(uSun.y,.16);vec2 o1=l2*tl*vec2(.19,.23)*1.5,o2=l2*tl*vec2(.043,.061)*4.;float a1=texture(tSand,q*vec2(.19,.23)+o1).z-r1.z,b1=texture(tSand,q*vec2(.19,.23)+o1*.45).z-r1.z,a2=texture(tSand,q*vec2(.043,.061)+.37+o2).z-r2.z;relief=1.-near*ripA*.62*smoothstep(.02,.20,max(a1,b1*1.4))-.30*mid*(1.-onroad)*smoothstep(.04,.26,a2);}
  #endif
  #if TQ>0
  vec4 r3=texture(tSand,X*1.7);dn+=(r3.xy*2.-1.)*smoothstep(26.,5.,dist)*.30*(1.-onroad*.5);
  #endif
  vec3 T=normalize(vec3(wp.x,0.,wp.y)-Ng*dot(Ng,vec3(wp.x,0.,wp.y))),B=normalize(vec3(wd.x,0.,wd.y)-Ng*dot(Ng,vec3(wd.x,0.,wd.y)));
  vec3 sc=uSandCol;float big=n0.r+(n1.b-.5)*.3;sc*=mix(vec3(.90,.80,.70),vec3(1.10,1.08,1.05),smoothstep(.3,.7,big));sc*=1.+.16*crest;sc=mix(sc,sc*vec3(1.05,.93,.82),slip*.6);sc*=.80+.40*hD;
  sc*=.94+.12*n2.g;vec3 N=normalize(Ng+T*dn.x+B*dn.y);float rough=.93-.10*slip,ao=1.;vec3 alb=sc;float sss=1.;
  // dark heavy minerals collect in ripple troughs, pebbles on the flats
  float peb=smoothstep(.60,.70,n2.b+(n1.r-.5)*.3)*(1.-slip)*smoothstep(.5,.66,n0.b)*near*(1.-onroad);
  // ---------- road
  vec3 emi=vec3(0.);
  if(onroad>.002){
    vec4 g1=texture(tRock,X*.33),g2=texture(tNoise,X*vec2(.6,.6));
    float ru=exp(-sq((abs(abs(lat)-2.6+(n1.r-.5)*1.4)-.95)/.38))*.8+exp(-sq((lat+(n1.g-.5)*5.)/.8))*.35;
    vec3 dirt=mix(uSandCol*vec3(.90,.83,.77),uRockCol*1.25,.24)*(.88+.20*g1.z+.30*(g2.r-.5)+.2*(n1.r-.5));dirt*=1.-.30*ru;float gr=smoothstep(.56,.80,g1.z+(n2.r-.5)*.6);dirt=mix(dirt,uRockCol*1.5+.03,gr*.35*near);
    vec3 dN=normalize(Ng+vec3(g1.x*2.-1.,0.,g1.y*2.-1.)*(.05+.30*smoothstep(.55,.78,n1.b))*mid+vec3(n2.r-.5,0.,n2.g-.5)*.35*near);float dr=.88;
    if(asp>.01){ // old highway, half reclaimed by drifting sand
      float w9=road;float ed=smoothstep(-.9,-2.0,w9+(n2.g-.5)*1.6);float grain=texture(tNoise,X*1.9).a;vec3 a=vec3(.050,.048,.046)*(.75+.5*grain)*(.8+.5*n1.g);float crk=smoothstep(.36,.30,texture(tRock,X*.052+.2).z)*.7;a*=1.-crk;
      float wear=smoothstep(.30,.62,n2.r+.25*grain);float ln=(smoothstep(.13,.07,abs(w9+2.7))*.85+smoothstep(.12,.07,abs(lat))*step(0.,tk.w))*wear;vec3 pc=abs(lat)<1.?vec3(.62,.60,.55):vec3(.70,.43,.07);a=mix(a,pc,ln);
      float drift=smoothstep(.50,.70,n1.r*.55+n2.g*.30+n0.b*.18+smoothstep(-5.,-1.,w9)*.22+(r1.z-.4)*.18);vec3 an=normalize(Ng+vec3(g1.x*2.-1.,0.,g1.y*2.-1.)*.10*near);
      float k=asp*ed*(1.-drift);dirt=mix(mix(dirt,sc*.97,asp*.8),a,k);dN=normalize(mix(dN,an,k));dr=mix(dr,.62-.12*ru,k);}
    alb=mix(alb,dirt,onroad);N=normalize(mix(N,dN,onroad));rough=mix(rough,dr,onroad);sss*=1.-onroad*.7;}
  if(peb>.01){vec4 g=texture(tRock,X*.9);float k=peb*smoothstep(.45,.62,g.z);alb=mix(alb,uRockCol*1.3*(.6+g.z),k);N=normalize(N+vec3(g.x*2.-1.,0.,g.y*2.-1.)*k);}
  // ---------- fresh ruts pressed by tyres
  vec2 rd=abs(X-uRutC.xy);if(max(rd.x,rd.y)<uRutC.z*.97&&dist<70.){vec2 ru=X/(uRutC.z*2.);float e=1.6/2048.;vec4 a=texture(tRut,ru);
    if(a.r<.499||a.r>.503||a.b>.01){float dx=texture(tRut,ru+vec2(e,0.)).r-texture(tRut,ru-vec2(e,0.)).r,dz=texture(tRut,ru+vec2(0.,e)).r-texture(tRut,ru-vec2(0.,e)).r;float soft=(1.-asp*onroad*.93)*smoothstep(70.,45.,dist);
      N=normalize(N+vec3(-dx,0.,-dz)*3.4*soft);float dig=sat((.5-a.r)*2.)*soft;alb*=1.-.36*dig+.10*sat((a.r-.5)*4.)*soft;ao*=1.-.45*dig;alb=mix(alb,alb*.42,a.b*.8);rough=mix(rough,.35,a.b*.7);}}
  // ---------- rock
  float rk=smoothstep(.30,.62,mk.x+(n2.r-.5)*.38+(n1.g-.5)*.22);
  if(rk>.003){vec3 ra,rn;float rr,cv;rockSurf(vP,Ng,dist,ra,rn,rr,cv);
    float dust=smoothstep(.74,.93,rn.y+(n1.r-.5)*.25)*smoothstep(.72,.35,cv+.12);dust=max(dust,smoothstep(.93,.985,Ng.y)*.72*smoothstep(.75,.4,cv));ra=mix(ra,sc*.92,dust*.85);rn=normalize(mix(rn,normalize(Ng+T*dn.x*.6+B*dn.y*.6),dust*.6));
    alb=mix(alb,ra,rk);N=normalize(mix(N,rn,rk));rough=mix(rough,mix(.55+.35*rr,.93,dust),rk);sss*=1.-rk;ao*=mix(1.,.55+.45*smoothstep(.1,.5,cv),rk);}
  // ---------- damp shore, green tint
  float lm=lakeMask(X);if(lm>0.){float dy=vP.y-uLake.w;float wet=smoothstep(.55+(n2.g-.5)*.5,.02,dy)*(1.-rk*.4);alb*=mix(vec3(1.),vec3(.40,.37,.34),wet);rough=mix(rough,.28,wet*.85);N=normalize(mix(N,Ng,wet*.55));sss*=1.-wet;
    alb=mix(alb,vec3(.13,.17,.045)*(.6+n2.r),mk.w*smoothstep(.45,.62,n1.b*.6+n2.r*.5)*(1.-onroad)*(1.-wet)*.55*(1.-rk));}
  // saltation: sheets of grains streaming low across the ground
  float stw=texture(tNoise,vec2(q.x*.045+n1.r*.12,q.y*.0055-uTime*.21)).r*texture(tNoise,vec2(q.x*.21,q.y*.018-uTime*.55)).g;float stk=smoothstep(.27,.46,stw)*smoothstep(260.,20.,dist)*(1.-rk*.6)*smoothstep(3.,60.,dist+20.);alb=mix(alb,uSandCol*1.18,stk*.38);N=normalize(mix(N,Ng,stk*.4));
  s.N=N;s.Ng=Ng;s.alb=alb;s.rough=rough;s.ao=ao*(.12+.88*mk.y)*mix(1.,.72+.5*hD,near*.6);s.ao*=mix(1.,relief,.45);s.alb*=mix(1.,relief,.55*(1.-rk));s.wrap=.22*sss;s.sss=alb*vec3(.55,.36,.20)*sss*sat(.35+crest*1.6);
  // mica sparkle
  #if TQ>0
  if(dist<55.&&rk<.5){vec2 g=X*38.;vec2 c=floor(g);float h=hash12(c);if(h>.986+.014*onroad){vec3 gn=normalize(N+(vec3(hash12(c+3.),hash12(c+9.),hash12(c+17.))-.5)*1.5);float sp=pow(sat(dot(reflect(-s.V,gn),uSun)),260.);s.emi+=uSunCol*sp*22.*smoothstep(.5,.1,length(g-c-.5))*smoothstep(55.,10.,dist)*uSpecks*sat(terrainSun(vP))*(1.-onroad);}}
  #endif
`;
export class Terrain {
  constructor(r, cells = 128) {
    this.r = r; this.group = new THREE.Group();
    this.mat = lit({ vertHead: VERT.replace('uniform highp sampler2D tHeight;', 'uniform highp sampler2D tHeight;uniform vec3 uCam;'), uniforms: { uS0: { value: 1 }, uTC: { value: new THREE.Vector3() }, uG: { value: cells / 2 } }, defines: { TQ: 1 },
      vert: `float s=uS0*exp2(lvl);vec2 b=floor(uTC.xz/(2.*s))*(2.*s);vec2 g=position.xz;vec2 a=abs(uTC.xz-(b+g*s))/(s*uG);float m=smoothstep(.66,.9,max(a.x,a.y));g-=mod(g,2.)*m;vec2 w=b+g*s;W=vec4(w.x,hAt(w),w.y,1.);n=vec3(0.,1.,0.);`,
      fragHead: FRAG_HEAD + '\n' + ROCK_GLSL, frag: FRAG });
    this.mat.uniforms.tHeight = U.tHeight; this.setCells(cells);
  }
  setCells(c) {
    if (this.cells === c) return; this.cells = c; if (this.mesh) { this.group.remove(this.mesh); this.mesh.geometry.dispose(); }
    const G = c / 2, L = c >= 128 ? 9 : 9, pos = [], lv = [], idx = []; 
    for (let l = 0; l < L; l++) {
      const base = pos.length / 3; for (let y = -G; y <= G + 1; y++) for (let x = -G; x <= G + 1; x++) { pos.push(x, 0, y); lv.push(l); }
      const R = c + 2, H = G / 2 - 1; for (let y = -G; y <= G; y++) for (let x = -G; x <= G; x++) {
        if (l && x >= -H && x < H && y >= -H && y < H) continue; const i = base + (y + G) * R + x + G;
        if ((x + y) & 1) idx.push(i, i + R, i + 1, i + 1, i + R, i + R + 1); else idx.push(i, i + R, i + R + 1, i, i + R + 1, i + 1);
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(pos.length), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.setAttribute('lvl', new THREE.Float32BufferAttribute(lv, 1)); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.group.add(this.mesh); this.mat.uniforms.uG.value = G; this.mat.uniforms.uS0.value = 64 / G * .75;
  }
  center(p) { this.mat.uniforms.uTC.value.copy(p); }
  load(data, W, track) {
    const { N, h, mask } = data, r = this.r, th = THEMES[W.theme], hf = THREE.DataUtils.toHalfFloat, ds = t => t?.dispose();
    const ht = new THREE.DataTexture(h, N, N, THREE.RedFormat, THREE.FloatType); ht.minFilter = ht.magFilter = THREE.NearestFilter; ht.needsUpdate = true; ds(U.tHeight.value); U.tHeight.value = ht;
    const mt = new THREE.DataTexture(mask, N / 2, N / 2, THREE.RGBAFormat); mt.minFilter = THREE.LinearMipmapLinearFilter; mt.magFilter = THREE.LinearFilter; mt.generateMipmaps = true; mt.wrapS = mt.wrapT = THREE.MirroredRepeatWrapping; mt.needsUpdate = true; ds(U.tMask.value); U.tMask.value = mt;
    // course field: distance to the verge, lateral offset, asphalt, dash phase
    const td = new Float32Array(N * N).fill(1e9), out = new Uint16Array(N * N * 4), F = hf(40), Z = hf(0), M1 = hf(-1); for (let i = 0; i < N * N; i++) { out[i * 4] = F; out[i * 4 + 1] = Z; out[i * 4 + 2] = Z; out[i * 4 + 3] = M1; }
    for (let i = 0; i < track.n; i++) { const cx = (track.x[i] + 1280) / 2, cz = (track.z[i] + 1280) / 2; for (let y = Math.max(0, cz - 20 | 0); y <= Math.min(N - 1, cz + 20); y++) for (let x = Math.max(0, cx - 20 | 0); x <= Math.min(N - 1, cx + 20); x++) {
      const ex = x * 2 - 1280 - track.x[i], ez = y * 2 - 1280 - track.z[i], d = ex * ex + ez * ez, k = y * N + x; if (d < td[k]) { td[k] = d; const lat = -ex * track.dz[i] + ez * track.dx[i], al = ex * track.dx[i] + ez * track.dz[i]; const a = Math.abs(lat); out[k * 4] = hf(Math.min(40, Math.max(a, Math.sqrt(d) - 2) - track.w[i])); out[k * 4 + 1] = hf(a > 22 ? lat * Math.max(0, (36 - a) / 14) : lat); out[k * 4 + 2] = hf(track.flag.asp[i]); out[k * 4 + 3] = hf(Math.cos((i * track.step + al) * Math.PI * 2 / (track.length / Math.round(track.length / 13)))); } } }
    const tt = new THREE.DataTexture(out, N, N, THREE.RGBAFormat, THREE.HalfFloatType); tt.minFilter = tt.magFilter = THREE.LinearFilter; tt.needsUpdate = true; ds(U.tTrack.value); U.tTrack.value = tt;
    const o = { wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.MirroredRepeatWrapping };
    this.slope ??= rt(N, N, { ...o, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 }); this.sunH ??= rt(1024, 1024, o);
    this.pSlope ??= pass('void main(){ivec2 i=ivec2(gl_FragCoord.xy);float a[9];for(int y=0;y<3;y++)for(int x=0;x<3;x++)a[y*3+x]=hTex(i+ivec2(x-1,y-1));float gx=((a[2]-a[0])+4.*(a[5]-a[3])+(a[8]-a[6]))/24.,gz=((a[6]-a[0])+4.*(a[7]-a[1])+(a[8]-a[2]))/24.;float h=(a[0]+a[2]+a[6]+a[8]+4.*(a[1]+a[3]+a[5]+a[7])+16.*a[4])/36.;gl_FragColor=vec4(gx,gz,h,1.);}');
    blit(r, this.pSlope, this.slope); U.tSlope.value = this.slope.texture;
    const L = W.lake; U.uLake.value.set(L?.x || 0, L?.z || 0, L?.r || -1, 8); U.uSandCol.value.set(...th.sand); U.uRockCol.value.set(...th.rock); U.uWind.value.set(Math.cos(W.wind), Math.sin(W.wind));
  }
  // For every ground point: the height a thing must reach to see the sun, and how far away its occluder is.
  bakeSun() {
    this.pSun ??= pass('void main(){vec2 p=vUv*WS-WS*.5;vec2 d=normalize(uSun.xz);float tn=uSun.y/length(uSun.xz);float m=-1e3,md=0.,t=3.;for(int i=0;i<104;i++){float h=texture(tSlope,wuv(p+d*t)).z-t*tn;if(h>m){m=h;md=t;}t+=max(2.,t*.045);}gl_FragColor=vec4(m,md,0.,1.);}');
    const r = this.r, sc = r.autoClear; r.autoClear = false; this.sunH.scissorTest = true; for (let i = 0; i < 8; i++) { this.sunH.scissor.set(0, i * 128, 1024, 128); blit(r, this.pSun, this.sunH); } this.sunH.scissorTest = false; r.autoClear = sc; U.tSunH.value = this.sunH.texture;
  }
}
// Tyre ruts: a world-anchored, wrapping height map around the player that wheels press into.
export class Ruts {
  constructor(r, size, half = 48) {
    this.r = r; this.half = half; this.t = rt(size, size, { type: THREE.UnsignedByteType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: false }); this.c = [1e9, 1e9]; this.max = 220;
    const g = this.g = new THREE.BufferGeometry(); this.p = new Float32Array(this.max * 4 * 3); this.uv = new Float32Array(this.max * 4 * 4); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('q', new THREE.BufferAttribute(this.uv, 4).setUsage(THREE.DynamicDrawUsage));
    const ix = []; for (let i = 0; i < this.max; i++) ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3); g.setIndex(ix);
    this.m = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: 'attribute vec4 q;varying vec4 vQ;void main(){vQ=q;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `precision highp float;varying vec4 vQ;void main(){
      if(vQ.w<0.){gl_FragColor=vec4(.501,0.,0.,1.);return;} float x=vQ.x,a=abs(x);float body=smoothstep(.70,.60,a),berm=smoothstep(.62,.76,a)*smoothstep(1.,.80,a);
      float v=vQ.y*2.6+abs(x)*1.15;float lug=smoothstep(.30,.42,abs(fract(v)-.5)*2.)*body;float d=.5-body*(.20+.24*lug)*vQ.z+berm*.13*vQ.z;gl_FragColor=vec4(d,lug,vQ.w,max(body,berm*.8)*clamp(vQ.z*1.6,0.,1.));}` });
    this.scene = new THREE.Scene(); this.mesh = new THREE.Mesh(g, this.m); this.mesh.frustumCulled = false; this.scene.add(this.mesh); this.cam = new THREE.Camera(); this.n = 0;
  }
  quad(ax, az, bx, bz, nx, nz, v0, v1, k, wet, hw) { // world-space strip from a to b, repeated where the wrap crosses an edge
    if (this.n >= this.max) return; const S = this.half * 2, ox = Math.floor(ax / S), oz = Math.floor(az / S);
    const f = (x, o) => (x / S - o) * 2 - 1, mx = f(ax, ox), mz = f(az, oz), e = .06, sx = [0], sz = [0]; if (mx < -1 + e) sx.push(2); if (mx > 1 - e) sx.push(-2); if (mz < -1 + e) sz.push(2); if (mz > 1 - e) sz.push(-2);
    for (const dx of sx) for (const dz of sz) { if (this.n >= this.max) return; const i = this.n++, P = this.p, Q = this.uv; [[ax, az, -1, v0], [ax, az, 1, v0], [bx, bz, -1, v1], [bx, bz, 1, v1]].forEach(([x, z, s, v], j) => { const a = (i * 4 + j); P[a * 3] = f(x + nx * hw * s, ox) + dx; P[a * 3 + 1] = f(z + nz * hw * s, oz) + dz; Q[a * 4] = s; Q[a * 4 + 1] = v; Q[a * 4 + 2] = k; Q[a * 4 + 3] = wet; }); }
  }
  clearStrip(x0, z0, x1, z1) { // axis aligned world rect, may span wraps
    const S = this.half * 2, f = x => ((x / S % 1) + 1) % 1; const seg = (a, b) => { const l = Math.min(b - a, S), u = f(a), v = u + l / S; return v > 1 ? [[u, 1], [0, v - 1]] : [[u, v]]; };
    for (const [a, b] of seg(x0, x1)) for (const [c, d] of seg(z0, z1)) { if (this.n >= this.max) return; const i = this.n++; [[a, c], [b, c], [a, d], [b, d]].forEach(([x, z], j) => { const k = i * 4 + j; this.p[k * 3] = x * 2 - 1; this.p[k * 3 + 1] = z * 2 - 1; this.uv.set([0, 0, 0, -1], k * 4); }); }
  }
  follow(x, z) {
    const st = 6, cx = Math.round(x / st) * st, cz = Math.round(z / st) * st, [ox, oz] = this.c, H = this.half; U.tRut.value = this.t.texture;
    if (Math.abs(cx - ox) >= H || Math.abs(cz - oz) >= H) this.clearStrip(cx - H, cz - H, cx + H, cz + H);
    else { if (cx > ox) this.clearStrip(ox + H, cz - H, cx + H, cz + H); if (cx < ox) this.clearStrip(cx - H, cz - H, ox - H, cz + H); if (cz > oz) this.clearStrip(cx - H, oz + H, cx + H, cz + H); if (cz < oz) this.clearStrip(cx - H, cz - H, cx + H, oz - H); }
    this.c = [cx, cz]; U.uRutC.value.set(cx, cz, H);
  }
  reset() { this.c = [1e9, 1e9]; }
  flush() { if (!this.n) return; const g = this.g; g.attributes.position.needsUpdate = g.attributes.q.needsUpdate = true; g.setDrawRange(0, this.n * 6); const a = this.r.autoClear; this.r.autoClear = false; this.r.setRenderTarget(this.t); this.r.render(this.scene, this.cam); this.r.autoClear = a; this.n = 0; }
}
