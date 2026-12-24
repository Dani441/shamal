import * as THREE from 'three';
// Every material reads the same uniform objects, so one write updates the whole frame.
const u = v => ({ value: v });
export const U = {
  uTime: u(0), uCam: u(new THREE.Vector3()), uSun: u(new THREE.Vector3(0, 1, 0)), uSunCol: u(new THREE.Vector3()), uAmbUp: u(new THREE.Vector3()), uAmbHor: u(new THREE.Vector3()), uAmbDn: u(new THREE.Vector3()),
  tHeight: u(null), tSlope: u(null), tSunH: u(null), tMask: u(null), tTrack: u(null), tSky: u(null), tEnv: u(null), tSand: u(null), tRock: u(null), tNoise: u(null), tWave: u(null), tCaus: u(null),
  tRut: u(null), uRutC: u(new THREE.Vector3(0, 0, 0)), tShadow: u(null), tShadowZ: u(null), uShM: u([new THREE.Matrix4(), new THREE.Matrix4()]), uShOn: u(1), uShTexel: u(new THREE.Vector2(1 / 2048, 1 / 1024)),
  uSandCol: u(new THREE.Vector3()), uRockCol: u(new THREE.Vector3()), uLake: u(new THREE.Vector4(0, 0, -1, 8)), uWind: u(new THREE.Vector2(1, 0)),
  uHead: u([new THREE.Vector4(), new THREE.Vector4()]), uHeadD: u([new THREE.Vector4(), new THREE.Vector4()]), uClipY: u(-1e4), uFogK: u(1), uNight: u(0), uSpecks: u(1), uFr: u(0), uCloud: u(.6),
  tRip: u(null), uRipC: u(new THREE.Vector3(0, 0, 0)),
};
export const WORLD_GLSL = /* glsl */`
#define PI 3.14159265
uniform float uFr,uCloud,uTime,uClipY,uFogK,uNight,uShOn,uSpecks; uniform vec3 uCam,uSun,uSunCol,uAmbUp,uAmbHor,uAmbDn,uSandCol,uRockCol; uniform vec4 uLake,uHead[2],uHeadD[2]; uniform vec2 uWind,uShTexel; uniform vec3 uRutC;
uniform highp sampler2D tHeight; uniform sampler2D tSlope,tSunH,tMask,tTrack,tSky,tSand,tRock,tNoise,tWave,tCaus,tRut; uniform samplerCube tEnv;
uniform highp sampler2DShadow tShadow; uniform highp sampler2D tShadowZ; uniform mat4 uShM[2];
const float WS=2560.; const float HN=1280.;
vec2 wuv(vec2 p){return (p+WS*.5)/WS+.5/HN;}
float sat(float x){return clamp(x,0.,1.);} vec3 sat(vec3 x){return clamp(x,0.,1.);} float sq(float x){return x*x;}
float hash12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float ign(vec2 p){p+=uFr*5.588238;return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
int mir(int i){int n=int(HN);i=((i%(2*n))+2*n)%(2*n);return i<n?i:2*n-1-i;}
float hTex(ivec2 p){return texelFetch(tHeight,ivec2(mir(p.x),mir(p.y)),0).r;}
// uniform cubic B-spline, identical to the physics sampler
float heightAt(vec2 w){vec2 g=(w+WS*.5)*.5;vec2 b=floor(g),f=g-b;ivec2 i=ivec2(b);vec2 f2=f*f,f3=f2*f;
  vec4 wx=vec4(1.-3.*f.x+3.*f2.x-f3.x,4.-6.*f2.x+3.*f3.x,1.+3.*f.x+3.*f2.x-3.*f3.x,f3.x)/6.,wy=vec4(1.-3.*f.y+3.*f2.y-f3.y,4.-6.*f2.y+3.*f3.y,1.+3.*f.y+3.*f2.y-3.*f3.y,f3.y)/6.;float r=0.;
  for(int y=0;y<4;y++){vec4 q=vec4(hTex(i+ivec2(-1,y-1)),hTex(i+ivec2(0,y-1)),hTex(i+ivec2(1,y-1)),hTex(i+ivec2(2,y-1)));r+=dot(q,wx)*wy[y];}return r;}
vec3 skyCol(vec3 d){float el=asin(clamp(d.y,-1.,1.))/(PI*.5);vec2 h=normalize(d.xz+1e-5),s=normalize(uSun.xz+1e-5);float a=acos(clamp(dot(h,s),-1.,1.))/PI;return textureLod(tSky,vec2(a*(127./128.)+.5/128.,.5+.5*sign(el)*sqrt(abs(el))),0.).rgb;}
float lakeMask(vec2 p){return uLake.z>0.?step(length(p-uLake.xy),uLake.z*1.5+20.):0.;}
float cloudSun(vec3 P){vec2 p=(P.xz+uSun.xz/max(uSun.y,.12)*(420.-P.y))*.00033+uWind*uTime*.0011;float n=texture(tNoise,p).r*.62+texture(tNoise,p*3.3+.4).g*.40;return 1.-uCloud*smoothstep(.50,.72,n);}
float terrainSunRaw(vec3 P){vec4 s=texture(tSunH,wuv(P.xz));float pen=.35+s.y*.035;return smoothstep(-pen,pen,P.y-s.x+pen*.4);}
float terrainSun(vec3 P){return terrainSunRaw(P)*cloudSun(P);}
const vec2 PD[12]=vec2[](vec2(-.326,-.406),vec2(-.840,-.074),vec2(-.696,.457),vec2(-.203,.621),vec2(.962,-.195),vec2(.473,-.480),vec2(.519,.767),vec2(.185,-.893),vec2(.507,.064),vec2(.896,.412),vec2(-.322,-.933),vec2(-.792,-.598));
`;
export const LIT_GLSL = /* glsl */`
// Percentage-closer soft shadows on a two-cascade atlas, multiplied by the baked terrain shadow volume.
float carShadow(vec3 P,vec3 N,vec2 fc){
  if(uShOn<.5)return 1.; float r=ign(fc)*6.2832;mat2 R=mat2(cos(r),sin(r),-sin(r),cos(r));
  for(int c=0;c<2;c++){float ts=c==0?.03:.16;vec3 Q=P+N*ts*1.5;vec4 q=(c==0?uShM[0]:uShM[1])*vec4(Q,1.);vec3 s=q.xyz;
    if(all(greaterThan(s.xy,vec2(.02)))&&all(lessThan(s.xy,vec2(.98)))&&s.z<1.){
      vec2 sc=vec2(.5,1.);vec2 of=vec2(float(c)*.5,0.);float ext=c==0?44.:260.;
      #if SHQ>1
      float bl=0.,n=0.;for(int i=0;i<6;i++){float z=texture(tShadowZ,(s.xy+R*PD[i*2]*1.1/ext)*sc+of).r;float d=q.z*300.-z;if(d>.06){bl+=d;n++;}}
      if(n<.5)return 1.; float w=clamp(bl/n*.026,.02,.75)/ext;
      #else
      float w=.09/ext;
      #endif
      w=max(w,(c==0?.022:.13)/ext);float a=0.;
      for(int i=0;i<SHT;i++)a+=texture(tShadow,vec3((s.xy+R*PD[i]*w)*sc+of,s.z-.0004*float(c+1)));
      a/=float(SHT); if(c==1){vec2 e=abs(s.xy-.5)*2.;a=mix(a,1.,smoothstep(.8,.96,max(e.x,e.y)));} return a;}}
  return 1.;}
float D_GGX(float a,float nh){float a2=a*a;float d=(nh*a2-nh)*nh+1.;return a2/(PI*d*d);}
float V_S(float a,float nv,float nl){float a2=a*a;return .5/(nl*sqrt((nv-a2*nv)*nv+a2)+nv*sqrt((nl-a2*nl)*nl+a2)+1e-5);}
vec3 ambient(vec3 N){return N.y>0.?mix(uAmbHor,uAmbUp,sqrt(N.y)):mix(uAmbHor,uAmbDn,sqrt(-N.y));}
vec2 envBRDF(float r,float nv){vec4 c0=vec4(-1.,-.0275,-.572,.022),c1=vec4(1.,.0425,1.04,-.04),k=r*c0+c1;float a=min(k.x*k.x,exp2(-9.28*nv))*k.x+k.y;return vec2(-1.04,1.04)*a+k.zw;}
vec3 caustic(vec3 P){vec2 q=P.xz-uSun.xz/max(uSun.y,.25)*(P.y-uLake.w);vec2 a=q*.16+uTime*vec2(.031,.022),b=q*.19-uTime*vec2(.024,.035)+.37;float o=.0045;
  vec3 A=vec3(texture(tCaus,a+o).r,texture(tCaus,a).r,texture(tCaus,a-o).r),B=vec3(texture(tCaus,b+o).r,texture(tCaus,b).r,texture(tCaus,b-o).r);return min(A,B);}
struct Surf{vec3 P,N,Ng,V,alb;float rough,metal,ao;vec3 sss;float wrap,coat;vec3 emi;};
vec3 spec1(vec3 N,vec3 V,vec3 L,float a,vec3 F0){vec3 H=normalize(V+L);float nl=sat(dot(N,L)),nv=abs(dot(N,V))+1e-4,nh=sat(dot(N,H)),lh=sat(dot(L,H));float f90=sat(1.25-sqrt(a)*1.25);vec3 F=F0+(max(vec3(f90),F0)-F0)*pow(1.-lh,5.);return F*D_GGX(a,nh)*V_S(a,nv,nl)*nl;}
vec3 shade(Surf s,vec2 fc){
  vec3 N=s.N,V=s.V;float nv=sat(dot(N,V));vec3 F0=mix(vec3(.04),s.alb,s.metal),dif=s.alb*(1.-s.metal);float a=max(s.rough*s.rough,.003);
  float ts=terrainSun(s.P);float sh=ts>.002?ts*carShadow(s.P,s.Ng,fc):0.;
  float ndl=dot(N,uSun);float w=s.wrap;vec3 wr=vec3(sat((ndl+w)/((1.+w)*(1.+w))));wr=mix(wr,pow(wr,vec3(.8,1.,1.18)),step(.001,w)); // warm terminator: light bleeding through grains
  vec3 sun=uSunCol*sh;
  float under=lakeMask(s.P.xz);vec3 cau=vec3(0.);
  if(under>0.){float dep=uLake.w-s.P.y;if(dep>0.){cau=caustic(s.P)*sat(dep*3.)*exp(-dep*.35)*5.5;sun*=exp(-dep*vec3(.55,.18,.13))*(.55+cau);s.rough=min(s.rough,.6);}
    else if(dep>-3.){float k=.55*exp(dep*.9)*sat(1.-N.y*.7);cau=caustic(s.P+vec3(s.P.y*.7,0.,s.P.y*.4))*k*1.2;}}
  vec3 c=dif*sun*wr+spec1(N,V,uSun,a,F0)*sun*PI;
  c+=dif*uSunCol*ts*cau*.16*step(uLake.w,s.P.y)*under;
  // transmitted light: sun coming through thin crests and leaves toward the eye
  float th=pow(sat(dot(V,-normalize(uSun+N*.35))),4.);c+=s.sss*sun*(th*1.2+.12*sat(-ndl+.25));
  vec3 ma=max(vec3(s.ao),((s.ao*(2.0404*dif-.3324)+(-4.7951*dif+.6417))*s.ao+(2.7552*dif+.6903))*s.ao);vec3 amb=ambient(N)*ma+uSunCol*dif*(1.-s.ao)*(.17-.06*N.y);c+=dif*amb;
  vec3 R=reflect(-V,N);R=mix(R,N,a*.6);vec2 eb=envBRDF(s.rough,nv);float so=sat(pow(nv+s.ao,exp2(-16.*s.rough-1.))-1.+s.ao);
  vec3 env=textureLod(tEnv,R,s.rough*(1.7-.7*s.rough)*6.).rgb;c+=env*(F0*eb.x+eb.y*sat(1.3-s.rough*1.05))*so;
  if(s.coat>0.){float fc2=.04+.96*pow(1.-nv,5.);vec3 Rc=reflect(-V,s.Ng);c=c*(1.-fc2*s.coat)+textureLod(tEnv,Rc,.35).rgb*fc2*s.coat*s.ao;c+=spec1(s.Ng,V,uSun,.004,vec3(.04))*sun*PI*s.coat;}
  for(int i=0;i<2;i++)if(uHead[i].w>0.){vec3 L=uHead[i].xyz-s.P;float d2=dot(L,L);L*=inversesqrt(d2);float cs=dot(-L,uHeadD[i].xyz);float sp=smoothstep(.80,.985,cs)+smoothstep(.55,.95,cs)*.12;if(sp>0.){vec3 lc=vec3(1.,.93,.80)*uHead[i].w*sp/(d2+80.)*smoothstep(1.,.3,d2/14000.);c+=(dif*sat(dot(N,L))+spec1(N,V,L,max(a,.02),F0))*lc;}}
  c+=s.emi;return c.x+c.y+c.z<1e6?max(c,0.):vec3(0.);}
`;
export const VERT_LIT = /* glsl */`
varying vec3 vP,vN,vL;varying vec2 vUv;varying vec4 vC;
#ifdef USE_INSTANCING_COLOR
#define HASIC
#endif
`;
export function shared() { return { ...U }; }
export const Q = { SHQ: 2, SHT: 12, level: 2 };
const mats = new Set();
// One factory for all lit surfaces. `vert` may edit p (local), `frag` fills Surf s.
export function lit({ uniforms = {}, vertHead = '', vert = '', fragHead = '', frag, defines = {}, dynamic = false, ...rest }) {
  const m = new THREE.ShaderMaterial({
    uniforms: { ...U, ...uniforms }, defines: { SHQ: Q.SHQ, SHT: Q.SHT, ...defines }, ...rest,
    vertexShader: `varying vec3 vP,vN,vL,vLN;varying vec2 vUv;varying vec4 vC;\n#ifdef USE_VCOL\nattribute vec4 col;\n#endif\n${vertHead}
    void main(){vec3 p=position,n=normal;vUv=uv;vL=p;vLN=n;vC=vec4(1.);
    #ifdef USE_VCOL
    vC=col;
    #endif
    #ifdef USE_INSTANCING
    mat4 M=modelMatrix*instanceMatrix;
    #else
    mat4 M=modelMatrix;
    #endif
    ${vert.includes('W=') ? 'vec4 W;' + vert : vert + '\nvec4 W=M*vec4(p,1.);'}
    vP=W.xyz;mat3 m3=mat3(M);vN=normalize(m3*(n/vec3(dot(m3[0],m3[0]),dot(m3[1],m3[1]),dot(m3[2],m3[2]))));gl_Position=projectionMatrix*viewMatrix*W;}`,
    fragmentShader: `precision highp float;precision highp int;varying vec3 vP,vN,vL,vLN;varying vec2 vUv;varying vec4 vC;\n${WORLD_GLSL}${LIT_GLSL}${fragHead}
    void main(){if(vP.y<uClipY)discard;Surf s;s.P=vP;s.N=normalize(vN);if(!gl_FrontFacing)s.N=-s.N;s.Ng=s.N;s.V=normalize(uCam-vP);s.alb=vec3(.5);s.rough=.8;s.metal=0.;s.ao=1.;s.sss=vec3(0.);s.wrap=0.;s.coat=0.;s.emi=vec3(0.);
    ${frag}
    gl_FragColor=vec4(min(shade(s,gl_FragCoord.xy),vec3(400.)),${dynamic ? '0.' : '1.'});}`,
  });
  mats.add(m); return m;
}
export function setQualityDefines(shq, sht) { Q.SHQ = shq; Q.SHT = sht; for (const m of mats) { m.defines.SHQ = shq; m.defines.SHT = sht; m.needsUpdate = true; } }
// fullscreen helper
const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); tri.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
const fsCam = new THREE.Camera(), fsScene = new THREE.Scene(), fsMesh = new THREE.Mesh(tri); fsMesh.frustumCulled = false; fsScene.add(fsMesh);
export function pass(frag, uniforms = {}, opt = {}) {
  return new THREE.ShaderMaterial({ uniforms: opt.bare ? uniforms : { ...U, ...uniforms }, defines: opt.defines || {}, depthTest: false, depthWrite: false, blending: opt.blending ?? THREE.NoBlending, transparent: !!opt.blending, vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `precision highp float;precision highp int;varying vec2 vUv;\n${opt.bare ? '' : WORLD_GLSL}${opt.lit ? '#define SHQ 1\n#define SHT 4\n' + LIT_GLSL : ''}\n${frag}` });
}
export function blit(r, mat, target) { fsMesh.material = mat; r.setRenderTarget(target); r.render(fsScene, fsCam); }
export const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false, ...o });
