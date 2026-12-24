import * as THREE from 'three';
import { U, pass, blit, rt, setQualityDefines, WORLD_GLSL, Q } from './common.js';
import { skyMesh } from './sky.js';
// Tiers: internal scale, MSAA, shadow size/quality/taps, AO, fog steps & divisor, reflections, water sim, bloom, motion blur, detail
export const TIERS = {
  low:    { px: 1.0, msaa: 0, taa: 0, cs: 0, sh: 1024, shq: 1, sht: 4, ao: 0, fogN: 8, fogD: 4, refl: 0, sim: 0, mb: 0, tq: 0, cells: 96, rut: 1024, parts: 380, env: 0, veg: .45 },
  medium: { px: 1.4, msaa: 0, taa: 1, cs: 0, sh: 1024, shq: 1, sht: 6, ao: 1, fogN: 10, fogD: 3, refl: .4, sim: 256, mb: 0, tq: 1, cells: 112, rut: 1024, parts: 600, env: 0, veg: .75 },
  high:   { px: 2.0, msaa: 2, taa: 1, cs: 1, sh: 2048, shq: 2, sht: 12, ao: 1, fogN: 14, fogD: 2, refl: .5, sim: 512, mb: 1, tq: 1, cells: 128, rut: 2048, parts: 900, env: 1, veg: 1 },
  ultra:  { px: 2.0, msaa: 4, taa: 1, cs: 1, sh: 4096, shq: 2, sht: 12, ao: 1, fogN: 22, fogD: 2, refl: .75, sim: 512, mb: 1, tq: 1, cells: 128, rut: 2048, parts: 1200, env: 1, veg: 1 },
};
const DEPTH = /* glsl */`uniform highp sampler2D tDepth;uniform mat4 uInvVP;uniform vec2 uNF;
float lin(float z){float n=uNF.x,f=uNF.y;return n*f/(f-z*(f-n));}
vec3 wpos(vec2 uv,float z){vec4 p=uInvVP*vec4(vec3(uv,z)*2.-1.,1.);return p.xyz/p.w;}
`;
const SHADOWMAT = () => new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: `void main(){vec4 p=vec4(position,1.);
  #ifdef USE_INSTANCING
  p=instanceMatrix*p;
  #endif
  gl_Position=projectionMatrix*modelViewMatrix*p;}`, fragmentShader: 'void main(){gl_FragColor=vec4(gl_FragCoord.z*300.,0.,0.,1.);}' });
export class Pipeline {
  constructor(renderer) {
    const r = this.r = renderer; r.autoClear = true; r.setClearColor(0, 1); r.info.autoReset = false; this.scene = new THREE.Scene(); this.fx = new THREE.Scene(); this.scene.matrixWorldAutoUpdate = true;
    this.cam = new THREE.PerspectiveCamera(60, 1, .3, 14000); this.cam.layers.enable(0); this.sky = skyMesh(); this.scene.add(this.sky); this.shCam = [0, 1].map(() => { const c = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 300); c.layers.set(1); return c; }); this.shMat = SHADOWMAT();
    this.rCam = new THREE.PerspectiveCamera(); this.rM = new THREE.Matrix4(); this.prevVP = new THREE.Matrix4(); this.VP = new THREE.Matrix4(); this.inv = new THREE.Matrix4(); this.scale = 1; this.focus = new THREE.Vector3(); this.frame = 0; this.stamps = []; this.simC = [0, 0]; this.fxp = { boost: 0, wet: 0, flash: 0, exp: 1, dust: 0 };
    const u = v => ({ value: v }); const D = this.D = { tDepth: u(null), uInvVP: u(this.inv), uNF: u(new THREE.Vector2(.3, 14000)) };
    this.mAO = pass(`${DEPTH}uniform vec2 uPx;uniform float uP;vec2 sn(vec2 u){return (floor(u/uPx)+.5)*uPx;}void main(){vec2 u0=sn(vUv);float z=texture(tDepth,u0).r;if(z>=1.){gl_FragColor=vec4(1.);return;}float d=lin(z);vec3 P=wpos(u0,z);
      vec3 a=wpos(u0+vec2(uPx.x,0.),texture(tDepth,u0+vec2(uPx.x,0.)).r)-P,b=P-wpos(u0-vec2(uPx.x,0.),texture(tDepth,u0-vec2(uPx.x,0.)).r),c=wpos(u0+vec2(0.,uPx.y),texture(tDepth,u0+vec2(0.,uPx.y)).r)-P,e=P-wpos(u0-vec2(0.,uPx.y),texture(tDepth,u0-vec2(0.,uPx.y)).r);
      vec3 N=cross(dot(a,a)<dot(b,b)?a:b,dot(c,c)<dot(e,e)?c:e);N/=max(length(N),1e-12);float r0=min(1.7*uP/d,.16);float j=ign(gl_FragCoord.xy),o=0.;
      for(int i=0;i<10;i++){float f=(float(i)+j)/10.;float an=(float(i)*2.4+j*6.2832);vec2 q=sn(u0+vec2(cos(an)*uPx.x/uPx.y,sin(an))*r0*f);vec3 S=wpos(q,texture(tDepth,q).r)-P;float l=dot(S,S);o+=max(dot(S,N)-.012*d*.12-.02,0.)/(l+.06)*smoothstep(7.,.5,l);}
      gl_FragColor=vec4(pow(clamp(1.-o*.30,0.,1.),1.5),d,0.,1.);}`, { ...D, uPx: u(new THREE.Vector2()), uP: u(1) });
    this.mAOb = pass('uniform sampler2D tA;uniform vec2 uPx;void main(){vec2 c=texture(tA,vUv).rg;float s=c.r*1e-3,w=1e-3;for(int y=-1;y<=2;y++)for(int x=-1;x<=2;x++){vec2 a=texture(tA,vUv+(vec2(x,y)-.5)*uPx).rg;float k=exp(-abs(a.g-c.g)/(c.g*.03+.02));s+=a.r*k;w+=k;}gl_FragColor=vec4(s/w,c.g,0.,1.);}', { tA: u(null), uPx: u(new THREE.Vector2()) }, { bare: true });
    this.mFog = pass(`${DEPTH}
      float dens(vec3 p){float g=texture(tSlope,wuv(p.xz)).z;float h=max(p.y-g,0.);float n=texture(tNoise,p.xz*.0042+uWind*uTime*.010+vec2(p.y*.004)).r;float m=texture(tNoise,p.xz*.021+uWind*uTime*.035-vec2(p.y*.012)).g;return uFogK*(.00010+.0034*exp(-h/7.)*smoothstep(.34,.80,n*.7+m*.35)+.00085*exp(-max(p.y-12.,0.)/42.)*(.35+n));}
      void main(){float z=texture(tDepth,vUv).r;vec3 P=wpos(vUv,min(z,.99999));vec3 d=P-uCam;float L=length(d);d/=L;L=min(z>=1.?1400.:L,1400.);float j=ign(gl_FragCoord.xy+float(${'0'}));vec3 I=vec3(0.);float T=1.;float mu=dot(d,uSun);float g=.72,ph=mix(.0796,.0796*(1.-g*g)/pow(1.+g*g-2.*g*mu,1.5),.8);vec3 sc=uSunCol*PI*ph*.9,am=mix(uAmbHor,uAmbUp,.4)*.55;
      float pt=0.;for(int i=0;i<FN;i++){float f=(float(i)+j)/float(FN);float t=L*f*f*(.25+.75*f)+.5;float ds=max(t-pt,0.);pt=t;vec3 p=uCam+d*t;float k=dens(p)*ds;float a=exp(-k);vec3 li=sc*terrainSun(p)+am;
        for(int q=0;q<2;q++)if(uHead[q].w>0.){vec3 l=uHead[q].xyz-p;float e=dot(l,l);float cs=dot(-l*inversesqrt(e),uHeadD[q].xyz);li+=vec3(1.,.92,.8)*uHead[q].w*smoothstep(.90,.99,cs)/(e+80.)*.35;}
        I+=T*(1.-a)*li;T*=a;}
      gl_FragColor=vec4(I,T);}`, { ...D }, { defines: { FN: 14 } });
    this.mSim = pass('uniform sampler2D tP;uniform vec2 uShift,uOrg;uniform vec4 uSt[24];uniform int uN;uniform float uPxx;void main(){vec2 u=vUv+uShift;vec4 c=texture(tP,u);if(u.x<0.||u.y<0.||u.x>1.||u.y>1.)c=vec4(0.);float l=texture(tP,u-vec2(uPxx,0.)).r,r=texture(tP,u+vec2(uPxx,0.)).r,a=texture(tP,u-vec2(0.,uPxx)).r,b=texture(tP,u+vec2(0.,uPxx)).r;float v=(l+r+a+b)*.5-c.g;float h=mix(c.r,v,1.)*.985;vec2 w=uOrg+(vUv-.5)*100.;float fo=c.b*.984;fo=mix(fo,(texture(tP,u-vec2(uPxx,uPxx)).b+texture(tP,u+vec2(uPxx,uPxx)).b)*.492,.35);for(int i=0;i<uN;i++){float q=length(w-uSt[i].xy)/uSt[i].z;float e=exp(-q*q*2.);h-=uSt[i].w*e*(1.-q*q*.8);fo+=abs(uSt[i].w)*e*1.6;}float gr=uLake.w-texture(tSlope,wuv(w)).z;h*=smoothstep(-.02,.25,gr);vec2 e=abs(vUv-.5);h*=smoothstep(.5,.46,max(e.x,e.y));gl_FragColor=vec4(clamp(h,-1.2,1.2),c.r,min(fo,1.),1.);}', { tP: u(null), uShift: u(new THREE.Vector2()), uOrg: u(new THREE.Vector2()), uSt: u(Array.from({ length: 24 }, () => new THREE.Vector4())), uN: u(0), uPxx: u(1 / 512) });
    this.mComp = pass(`${DEPTH}uniform sampler2D tCol,tAO,tFog,tRefl,tRip;uniform mat4 uRM;uniform float uWaterOn,uReflOn,uAOOn,uSimOn,uCS;uniform mat4 uVPn;uniform vec2 uFogPx,uHalfPx;uniform vec3 uRipC;
      vec2 waveN(vec2 p,float t,out float hh){float f1=smoothstep(160.,20.,t),f2=smoothstep(60.,6.,t);vec3 a=texture(tWave,p*.028+uWind*uTime*.011).xyz,b=texture(tWave,p*.071-uWind.yx*uTime*.019+.3).xyz,c=texture(tWave,p*.23+uWind*uTime*.05).xyz;hh=a.z+b.z*.5;return (a.xy-.5)*.55+(b.xy-.5)*.55*f1+(c.xy-.5)*.40*f2;}
      vec3 aerial(vec3 c,vec3 d,float t,vec4 fog){float k=1.-exp(-t*.000135*uFogK);k=k*k*.35+k*.65;vec3 h=skyCol(normalize(vec3(d.x,max(d.y,.012)+.02,d.z)));c=mix(c,h,k*(1.-.25*sat(d.y*4.)));return c*fog.a+fog.rgb;}
      void main(){float z=texture(tDepth,vUv).r;vec4 col=texture(tCol,vUv);vec3 P=wpos(vUv,z);vec3 d=normalize(wpos(vUv,.5)-uCam);float dist=z>=1.?1e5:length(P-uCam);float ld=lin(z);
        if(uAOOn>.5&&z<1.){float s=0.,w=0.;for(int i=0;i<4;i++){vec2 o=(vec2(i&1,i>>1)-.5)*uHalfPx;vec2 a=texture(tAO,vUv+o).rg;float k=1./(abs(a.g-ld)/ld*40.+.02);s+=a.r*k;w+=k;}float ao=s/w;float lum=dot(col.rgb,vec3(.3,.6,.1));col.rgb*=mix(ao,1.,.25*sat(lum*.6));}
        if(uCS>.5&&z<1.&&dist<70.){ // short screen-space rays toward the sun: grass, stones, tread lugs and bumpers touch the ground
          float st=.55+dist*.012,j=ign(gl_FragCoord.xy+3.),oc=0.;for(int i=0;i<8;i++){float f=(float(i)+j)/8.;vec3 S=P+uSun*st*(f*f+.03);vec4 q=uVPn*vec4(S,1.);vec2 u=q.xy/q.w*.5+.5;float sd=lin(texture(tDepth,u).r),df=q.w-sd;if(df>.012+.002*dist&&df<.35+dist*.004)oc=max(oc,1.-f*.6);}col.rgb*=1.-oc*.48*smoothstep(70.,45.,dist)*terrainSun(P);}
        if(z<1.&&dist>260.&&uNight<.5){float hz=smoothstep(260.,900.,dist)*smoothstep(.09,.0,abs(d.y+.012));vec2 o=vec2(texture(tNoise,vec2(vUv.x*9.,vUv.y*42.-uTime*.55)).r-.5,texture(tNoise,vec2(vUv.x*13.,vUv.y*50.-uTime*.7)).g-.5)*hz*.0032;col.rgb=texture(tCol,vUv+o).rgb;}
        vec4 fog=vec4(0.);for(int i=0;i<4;i++)fog+=texture(tFog,vUv+(vec2(i&1,i>>1)*2.-1.)*uFogPx*.75);fog*=.25;
        vec3 c=col.rgb;float mask=col.a;
        if(uWaterOn>.5&&d.y<0.&&uCam.y>uLake.w){float t=(uLake.w-uCam.y)/d.y;vec3 H=uCam+d*t;
          if(t<dist&&lakeMask(H.xz)>0.){float hh;vec2 n2=waveN(H.xz,t,hh);float foam=0.;vec2 rp=(H.xz-uRipC.xy)/100.+.5;
            if(uSimOn>.5&&all(greaterThan(rp,vec2(.01)))&&all(lessThan(rp,vec2(.99)))){float e=1./512.;float hx=texture(tRip,rp+vec2(e,0.)).r-texture(tRip,rp-vec2(e,0.)).r,hy=texture(tRip,rp+vec2(0.,e)).r-texture(tRip,rp-vec2(0.,e)).r;n2+=vec2(-hx,-hy)*1.9;foam=texture(tRip,rp).b;}
            vec3 N=normalize(vec3(n2.x,1.,n2.y));float dep=max(uLake.w-P.y,0.);vec2 off=N.xz*min(dep,1.2)*.16/(1.+t*.05);vec2 ru=clamp(vUv+vec2(off.x,-off.y),.001,.999);float rz=texture(tDepth,ru).r;vec3 RP=wpos(ru,rz);if(RP.y>uLake.w-.01||rz>=1.){ru=vUv;RP=P;}
            vec3 bed=texture(tCol,ru).rgb;float path=length(RP-H);dep=max(uLake.w-RP.y,0.);vec3 tr=exp(-path*vec3(.46,.115,.095));float ts=terrainSun(H+vec3(0.,.3,0.));vec3 body=vec3(.012,.085,.082)*(uSunCol*ts*(.35+.65*uSun.y)+uAmbUp)*1.35;
            // light glowing through wave faces that lean toward the sun
            float sss=pow(sat(dot(d,normalize(vec3(uSun.x,.12,uSun.z)))),3.)*sat(hh-.35);body+=vec3(.02,.16,.13)*uSunCol*sss*.7*ts;
            vec3 w=bed*tr+body*(1.-tr);float nv=sat(dot(N,-d));float F=.02+.98*pow(1.-nv,5.);vec3 R=reflect(d,N);R.y=abs(R.y)+.01;vec3 rf;
            if(uReflOn>.5){vec4 q=uRM*vec4(H+vec3(N.x,0.,N.z)*min(t*.035,.9),1.);rf=textureLod(tRefl,q.xy/q.w,0.).rgb;}else rf=mix(skyCol(normalize(R)),textureLod(tEnv,R,1.5).rgb,.6);
            w=mix(w,rf,F);float a=.045+sat(t/300.)*.12;vec3 Hh=normalize(uSun-d);float nh=sat(dot(N,Hh)),a2=a*a;float D=a2/(PI*sq(nh*nh*(a2-1.)+1.));w+=uSunCol*ts*min(D*.25*(.02+.98*pow(1.-sat(dot(Hh,-d)),5.))*sat(dot(N,uSun))*PI,60.);
            float fn=texture(tNoise,H.xz*.31+uWind*uTime*.03).g*.6+texture(tNoise,H.xz*.9-uTime*.02).r*.5;float edge=smoothstep(.20,.0,dep+.05*sin(uTime*1.1+fn*7.+H.x*.2));float fm=smoothstep(.50,.72,fn*.8+edge*.42)*edge*.8+smoothstep(.42,.95,foam*1.15+fn*.55-.18)*sat(foam*2.2);w=mix(w,(uSunCol*ts*(.35+.65*uSun.y)+uAmbUp)*.72,sat(fm)*.85);
            float soft=smoothstep(0.,.06,dep);c=mix(c,w,soft);dist=t;mask=1.;}}
        if(dist<5e4)c=aerial(c,d,dist,fog);else c=c*mix(1.,fog.a,.8)+fog.rgb*.8;
        gl_FragColor=vec4(c,mask);}`, { ...D, tCol: u(null), tAO: u(null), tFog: u(null), tRefl: u(null), tRip: u(null), uRM: u(this.rM), uWaterOn: u(0), uReflOn: u(0), uAOOn: u(0), uSimOn: u(0), uCS: u(0), uVPn: u(this.VP), uFogPx: u(new THREE.Vector2()), uHalfPx: u(new THREE.Vector2()), uRipC: U.uRipC });
    this.mDown = pass('uniform sampler2D t;uniform vec2 p;uniform float f;void main(){vec3 s=vec3(0.);float w=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec3 a=texture(t,vUv+vec2(x,y)*p*1.4).rgb;float k=(x==0?2.:1.)*(y==0?2.:1.);if(f>0.){float l=max(a.r,max(a.g,a.b));a*=smoothstep(f,f*3.,l);k/=1.+l*.25;}s+=min(a,vec3(60.))*k;w+=k;}gl_FragColor=vec4(s/w,1.);}', { t: u(null), p: u(new THREE.Vector2()), f: u(0) }, { bare: true });
    this.mUp = pass('uniform sampler2D t;uniform vec2 p;uniform float k;void main(){vec3 s=vec3(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)s+=texture(t,vUv+vec2(x,y)*p).rgb*(x==0?2.:1.)*(y==0?2.:1.);gl_FragColor=vec4(s/16.*k,1.);}', { t: u(null), p: u(new THREE.Vector2()), k: u(1) }, { bare: true, blending: THREE.AdditiveBlending });
    this.exA = rt(1, 1, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.exB = this.exA.clone(); this.mExp = pass('uniform sampler2D tC,tP;uniform float uK,uJ;void main(){float s=0.,w=0.;for(int y=0;y<9;y++)for(int x=0;x<12;x++){vec2 u=(vec2(x,y)+.5+.4*vec2(sin(uJ+float(x)),cos(uJ*1.7+float(y))))/vec2(12.,9.);vec3 c=min(texture(tC,u).rgb,vec3(6.));float k=exp(-dot(u-.5,u-.5)*3.);s+=log(max(dot(c,vec3(.3,.6,.1)),.003))*k;w+=k;}float v=exp(s/w);float p=texture(tP,vec2(.5)).r;if(!(p>0.))p=v;gl_FragColor=vec4(mix(p,v,uK),0.,0.,1.);}', { tC: u(null), tP: u(null), uK: u(1), uJ: u(0) }, { bare: true });
    this.mFinal = pass(`uniform sampler2D tC,tB,tN,tE;uniform highp sampler2D tDepth;uniform mat4 uInvVP,uPrev;uniform vec2 uPx;uniform float uTime,uExp,uMB,uBoost,uWet,uFlash,uBloom,uSharp,uDust;
      vec3 aces(vec3 v){v=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*v;vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081;return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.);}
      float h1(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
      vec2 drops(vec2 u,float k){vec2 r=vec2(0.);for(int i=0;i<2;i++){vec2 g=u*(6.+7.*float(i))+float(i)*4.;g.y+=uTime*.10*float(1-i);vec2 b=floor(g),f=fract(g)-.5;float h=h1(b+float(i)*19.);vec2 o=(vec2(h1(b+3.),h1(b+7.))-.5)*.5;vec2 l=f-o;l.y*=.75;float s=.05+.20*pow(h1(b+11.),2.);float m=smoothstep(s,s*.4,length(l))*step(1.-k*.32,h);r+=l*m*.42;}return r;}
      vec3 tap(vec2 u){return min(texture(tC,u).rgb,vec3(80.));}
      void main(){vec2 u=vUv,c=u-.5;float asp=uPx.y/uPx.x;if(uWet>.01)u+=drops(u*vec2(asp,1.),uWet)*uWet;vec4 o=texture(tC,u);vec3 x=min(o.rgb,vec3(80.));
        vec3 n=(tap(u+vec2(uPx.x,0.))+tap(u-vec2(uPx.x,0.))+tap(u+vec2(0.,uPx.y))+tap(u-vec2(0.,uPx.y)))*.25;x=max(x+(x-n)*uSharp/(1.+max(x.g,n.g)*.6),0.);
        if(uMB>.0){float z=texture(tDepth,u).r;vec4 P=uInvVP*vec4(vec3(u,min(z,.99999))*2.-1.,1.);P/=P.w;vec4 q=uPrev*P;vec2 v=(u-(q.xy/q.w*.5+.5))*uMB;float l=length(v);if(l>.0008&&q.w>0.){v*=min(1.,.035/l);if(o.a>.5){float j=h1(gl_FragCoord.xy);vec3 s=x;float w=1.;for(int i=1;i<7;i++){vec4 a=texture(tC,u-v*(float(i)-j)/6.);s+=min(a.rgb,vec3(80.))*a.a;w+=a.a;}x=s/w;}}}
        if(uBoost>.01){vec2 v=c*uBoost*.05;float m=smoothstep(.12,.6,length(c));vec3 s=x;for(int i=1;i<6;i++)s+=tap(u-v*float(i)*.35*m);x=mix(x,s/6.,m);}
        x+=texture(tB,u).rgb*uBloom;float av=texture(tE,vec2(.5)).r*uExp;x*=uExp*clamp(pow(.34/max(av,.01),.42),.80,1.75);x*=1.-dot(c,c)*.62;x=mix(x,vec3(.62,.44,.28)*.55,uDust*(.25+.75*texture(tN,u*1.3).r)*smoothstep(.1,.75,length(c)));x+=uFlash*vec3(1.,.8,.5);
        x=aces(x*1.05);float l=dot(x,vec3(.2126,.7152,.0722));x=mix(vec3(l),x,1.05);x=mix(x,x*x*(3.-2.*x),.18);x=pow(max(x,0.),vec3(1./2.2));x+=(h1(gl_FragCoord.xy+fract(uTime)*61.)-.5)*.014;gl_FragColor=vec4(x,1.);}`,
      { tC: u(null), tB: u(null), tE: u(null), tN: U.tNoise, tDepth: D.tDepth, uInvVP: D.uInvVP, uPrev: u(this.prevVP), uPx: u(new THREE.Vector2()), uTime: U.uTime, uExp: u(1), uMB: u(0), uBoost: u(0), uWet: u(0), uFlash: u(0), uBloom: u(.11), uSharp: u(.55), uDust: u(0) }, { bare: true });
    // temporal anti-aliasing: sub-pixel jitter resolved over frames, with each truck's own motion followed exactly
    this.mTAA = pass(`${DEPTH}uniform sampler2D tC,tH;uniform mat4 uCur,uPrev,uCarM[9];uniform vec4 uCarP[9];uniform vec2 uPx;uniform float uReset;
      vec3 Y(vec3 c){return vec3(dot(c,vec3(.25,.5,.25)),dot(c,vec3(.5,0.,-.5)),dot(c,vec3(-.25,.5,-.25)));}vec3 iY(vec3 c){float t=c.x-c.z;return vec3(t+c.y,c.x+c.z,t-c.y);}
      vec3 tm(vec3 c){return c/(1.+max(c.r,max(c.g,c.b))*.35);}vec3 itm(vec3 c){return c/max(1.-max(c.r,max(c.g,c.b))*.35,.004);}
      vec4 cub(vec2 u){vec2 s=u/uPx,c=floor(s-.5)+.5,f=s-c,w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f),w12=w1+w2,o=w2/w12;vec2 a=(c-1.)*uPx,b=(c+2.)*uPx,m=(c+o)*uPx;vec4 r=texture(tH,m)*w12.x*w12.y;float w=w12.x*w12.y;r+=texture(tH,vec2(m.x,a.y))*w12.x*w0.y+texture(tH,vec2(a.x,m.y))*w0.x*w12.y+texture(tH,vec2(b.x,m.y))*w3.x*w12.y+texture(tH,vec2(m.x,b.y))*w12.x*w3.y;w+=w12.x*w0.y+w0.x*w12.y+w3.x*w12.y+w12.x*w3.y;return r/w;}
      void main(){vec4 c0=texture(tC,vUv);vec3 m1=vec3(0.),m2=vec3(0.),cc=Y(tm(min(c0.rgb,vec3(200.))));float zb=1.,mk=c0.a;vec2 zu=vUv;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 u=vUv+vec2(x,y)*uPx;vec4 s=texture(tC,u);vec3 q=Y(tm(min(s.rgb,vec3(200.))));m1+=q;m2+=q*q;float z=texture(tDepth,u).r;if(z<zb){zb=z;zu=u;mk=s.a;}}
        m1/=9.;vec3 sd=sqrt(max(m2/9.-m1*m1,0.));vec3 P=wpos(zu,min(zb,.999999));vec3 Q=P;if(mk<.5){float b=30.;int k=-1;for(int i=0;i<9;i++){vec3 e=P-uCarP[i].xyz;float d=dot(e,e)+(1.-uCarP[i].w)*1e6;if(d<b){b=d;k=i;}}for(int i=0;i<9;i++)if(i==k)Q=(uCarM[i]*vec4(P,1.)).xyz;}
        vec4 a=uCur*vec4(P,1.),b=uPrev*vec4(Q,1.);vec2 v=(a.xy/a.w-b.xy/b.w)*.5,hu=vUv-v;float ok=step(0.,hu.x)*step(0.,hu.y)*step(hu.x,1.)*step(hu.y,1.)*step(0.,b.w)*(1.-uReset);vec4 h4=cub(clamp(hu,0.,1.));vec3 h=Y(tm(max(h4.rgb,0.)));
        vec3 e=sd*1.35+.0015,d=h-m1;vec3 k=abs(d/e);float mx=max(k.x,max(k.y,k.z));if(mx>1.)h=m1+d/mx;float sp=length(v/uPx);float w=mix(.075,.22,sat(sp*.02))+.12*sat(mx-1.)*.5;w=mix(1.,w,ok);vec3 r=itm(iY(mix(h,cc,w)));gl_FragColor=vec4(r.x+r.y+r.z<1e6?max(r,0.):c0.rgb,mix(h4.a,c0.a,w));}`, { ...D, tC: u(null), tH: u(null), uCur: u(this.VP), uPrev: u(this.prevVP), uPx: u(new THREE.Vector2()), uReset: u(1), uCarM: u(Array.from({ length: 9 }, () => new THREE.Matrix4())), uCarP: u(Array.from({ length: 9 }, () => new THREE.Vector4())) }); this.cars = []; this.cut = true;
    this.envCube = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); this.cubeCam = new THREE.CubeCamera(.5, 9000, this.envCube); U.tEnv.value = this.blackCube(); this.setTier('high');
  }
  blackCube() { const d = new Uint8Array(4), c = new THREE.CubeTexture(Array.from({ length: 6 }, () => { const t = new THREE.DataTexture(d, 1, 1); t.needsUpdate = true; return t; })); c.needsUpdate = true; return c; }
  setTier(name) {
    const T = this.T = TIERS[name]; this.tier = name; setQualityDefines(T.shq, T.sht); this.mFog.defines.FN = T.fogN; this.mFog.needsUpdate = true;
    this.shRT?.dispose(); this.shRT?.depthTexture?.dispose(); const S = T.sh, dt = new THREE.DepthTexture(S * 2, S, THREE.UnsignedIntType); dt.compareFunction = THREE.LessEqualCompare; dt.minFilter = dt.magFilter = THREE.LinearFilter;
    this.shRT = new THREE.WebGLRenderTarget(S * 2, S, { type: THREE.HalfFloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: dt }); this.r.initRenderTarget(this.shRT); U.tShadow.value = dt; U.tShadowZ.value = this.shRT.texture;
    for (const k of ['simA', 'simB', 'refl']) { this[k]?.dispose(); this[k] = null; }
    if (T.sim) { this.simA = rt(T.sim, T.sim); this.simB = rt(T.sim, T.sim); this.simReset = true; } if (this.W) this.resize(this.W, this.H, this.dpr);
  }
  resize(w, h, dpr) {
    this.cut = true; for (const q of ['hA', 'hB']) { this[q]?.dispose(); this[q] = null; }
    this.W = w; this.H = h; this.dpr = dpr; const T = this.T, k = this.resH ? this.resH / Math.min(w, h) : Math.min(dpr, T.px); let W = Math.max(2, Math.round(w * k * this.scale)), H = Math.max(2, Math.round(h * k * this.scale)); const mxs = Math.min(1, 7680 / Math.max(W, H)); W = Math.round(W * mxs); H = Math.round(H * mxs); this.w = W; this.h = H; const ck = Math.min(dpr, Math.max(1, k));
    this.r.setPixelRatio(1); this.r.setSize(Math.round(w * ck), Math.round(h * ck), false); if (T.taa) { this.hA = rt(W, H); this.hB = rt(W, H); } for (const q of ['main', 'comp', 'ao', 'aob', 'fog', 'refl']) { this[q]?.depthTexture?.dispose(); this[q]?.dispose(); } this.mips?.forEach(m => m.dispose());
    const dt = new THREE.DepthTexture(W, H, THREE.FloatType); this.main = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: T.msaa, depthTexture: dt, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.comp = rt(W, H); const h2 = [W >> 1, H >> 1]; this.ao = rt(...h2, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); this.aob = rt(...h2); this.fog = rt(Math.ceil(W / T.fogD), Math.ceil(H / T.fogD));
    if (T.refl) this.refl = new THREE.WebGLRenderTarget(Math.round(W * T.refl), Math.round(H * T.refl), { type: THREE.HalfFloatType }); this.mips = []; let a = W >> 1, b = H >> 1; for (let i = 0; i < 6 && b > 6; i++) { this.mips.push(rt(a, b)); a >>= 1; b >>= 1; }
    this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
  }
  captureEnv(pos, face = -1) { // reflections of the real desert, refreshed one face per frame on high tiers
    const r = this.r, c = this.cubeCam; if (c.coordinateSystem !== r.coordinateSystem) { c.coordinateSystem = r.coordinateSystem; c.updateCoordinateSystem(); } const old = U.uCam.value.clone(), sh = U.uShOn.value; if (face <= 0) { c.position.copy(pos); c.updateMatrixWorld(true); } U.uCam.value.copy(c.position); U.uShOn.value = 0; const t = this.envCube.texture; const e = U.tEnv.value; if (e === t) U.tEnv.value = this.blackEnv ??= this.blackCube();
    const hid = this.noEnv || []; hid.forEach(o => { o._v = o.visible; o.visible = false; });
    for (let f = face < 0 ? 0 : face; f <= (face < 0 ? 5 : face); f++) { t.generateMipmaps = f === 5; r.setRenderTarget(this.envCube, f); r.render(this.scene, c.children[f]); }
    hid.forEach(o => o.visible = o._v); U.tEnv.value = t; U.uCam.value.copy(old); U.uShOn.value = sh; r.setRenderTarget(null);
  }
  shadows() {
    const r = this.r, S = this.T.sh, s = U.uSun.value, ext = [44, 260], rt = this.shRT, B = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1), fwd = this.fwd ??= new THREE.Vector3(); this.cam.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
    const sc = this.scene; sc.overrideMaterial = this.shMat; this.sky.visible = false; const ac = r.autoClear; r.autoClear = false; rt.scissorTest = true;
    for (let i = 0; i < 2; i++) {
      const c = this.shCam[i], e = ext[i], tx = e / S; if (i === 1 && this.frame % 2 && this.frame > 4) continue; c.left = c.bottom = -e / 2; c.right = c.top = e / 2; c.updateProjectionMatrix(); const f = this.focus.clone().addScaledVector(fwd, i ? 80 : 8); c.up.set(0, 1, 0); c.position.copy(f).addScaledVector(s, 150); c.lookAt(f); c.updateMatrixWorld(true);
      const p = f.clone().applyMatrix4(c.matrixWorldInverse), dx = p.x, dy = p.y, o = new THREE.Vector3(0, 0, 0).applyMatrix4(c.matrixWorldInverse); const ax = o.x - Math.round(o.x / tx) * tx, ay = o.y - Math.round(o.y / tx) * tx; c.translateX(ax); c.translateY(ay); c.updateMatrixWorld(true);
      U.uShM.value[i].copy(B).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse); rt.viewport.set(i * S, 0, S, S); rt.scissor.set(i * S, 0, S, S); r.setClearColor(0xffffff, 1); r.setRenderTarget(rt); r.clear(); r.render(sc, c);
    }
    sc.overrideMaterial = null; this.sky.visible = true; r.autoClear = ac; r.setClearColor(0, 1);
  }
  water(dt) {
    const L = U.uLake.value, cam = this.cam, C = this.mComp.uniforms, on = L.z > 0 && Math.hypot(cam.position.x - L.x, cam.position.z - L.y) < 900 && cam.position.y > L.w; let vis = on;
    if (on) { const f = new THREE.Frustum().setFromProjectionMatrix(this.VP); vis = f.intersectsSphere(new THREE.Sphere(new THREE.Vector3(L.x, L.w, L.y), L.z * 1.45)); } C.uWaterOn.value = vis ? 1 : 0; C.uReflOn.value = 0; C.uSimOn.value = 0;
    if (vis && this.refl) {
      const v = this.rCam, r = this.r; const p = cam.position, d = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion); v.position.set(p.x, 2 * L.w - p.y, p.z); v.up.set(up.x, -up.y, up.z).negate(); v.up.set(-up.x, up.y, -up.z); v.up.set(up.x, -up.y, up.z).multiplyScalar(1); const t = new THREE.Vector3(p.x + d.x, 2 * L.w - (p.y + d.y), p.z + d.z); v.lookAt(t); v.projectionMatrix.copy(cam.projectionMatrix); v.projectionMatrixInverse.copy(cam.projectionMatrixInverse); v.updateMatrixWorld(true);
      this.rM.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse); const old = U.uCam.value.clone(); U.uCam.value.copy(v.position); U.uClipY.value = L.w - .04; r.setRenderTarget(this.refl); r.render(this.scene, v); U.uCam.value.copy(old); U.uClipY.value = -1e4; C.uReflOn.value = 1; C.tRefl.value = this.refl.texture;
    }
    if (vis && this.simA) {
      const S = this.mSim.uniforms, n = this.T.sim, tx = 100 / n, gx = Math.round(this.focus.x / tx) * tx, gz = Math.round(this.focus.z / tx) * tx; if (this.simReset) { this.r.setRenderTarget(this.simA); this.r.clear(); this.simReset = false; this.simC = [gx, gz]; }
      this.simT = Math.min((this.simT || 0) + dt, .05); let first = true; while (this.simT > 1 / 60) { this.simT -= 1 / 60; S.uShift.value.set((gx - this.simC[0]) / 100, (gz - this.simC[1]) / 100); this.simC = [gx, gz]; S.uOrg.value.set(gx, gz); const st = first ? this.stamps.slice(-24) : []; S.uN.value = st.length; st.forEach((s, i) => S.uSt.value[i].set(...s)); first = false; S.tP.value = this.simA.texture; S.uPxx.value = 1 / n; blit(this.r, this.mSim, this.simB);[this.simA, this.simB] = [this.simB, this.simA]; }
      C.uSimOn.value = 1; C.tRip.value = this.simA.texture; U.uRipC.value.set(...this.simC, 0);
    } else this.simReset = true; this.stamps.length = 0;
  }
  render(dt) {
    const r = this.r, c = this.cam, T = this.T, u = this.mComp.uniforms; this.frame++; r.info.reset(); c.updateMatrixWorld(true); U.uCam.value.copy(c.position); this.D.uNF.value.set(c.near, c.far); this.VP.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); const pe = c.projectionMatrix.elements, j8 = pe[8], j9 = pe[9]; if (T.taa) { const n = this.frame % 16 + 1, hal = (i, b) => { let f = 1, q = 0; while (i > 0) { f /= b; q += f * (i % b); i = Math.floor(i / b); } return q; }; pe[8] += (hal(n, 2) - .5) * 2 / this.w; pe[9] += (hal(n, 3) - .5) * 2 / this.h; U.uFr.value = this.frame % 64; } else U.uFr.value = 0; this.inv.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse).invert(); c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); r.autoClear = true;
    this.scene.updateMatrixWorld(); this.shadows(); if (T.env && this.envPos && this.frame % 2 === 0) { this.ef = ((this.ef ?? -1) + 1) % 6; this.captureEnv(this.envPos, this.ef); } this.water(dt);
    r.setRenderTarget(this.main); r.render(this.scene, c); this.D.tDepth.value = this.main.depthTexture;
    if (T.ao) { this.mAO.uniforms.uPx.value.set(1 / this.w, 1 / this.h); this.mAO.uniforms.uP.value = c.projectionMatrix.elements[5] * .5; blit(r, this.mAO, this.ao); this.mAOb.uniforms.tA.value = this.ao.texture; this.mAOb.uniforms.uPx.value.set(2 / this.w, 2 / this.h); blit(r, this.mAOb, this.aob); u.tAO.value = this.aob.texture; } u.uAOOn.value = T.ao;
    blit(r, this.mFog, this.fog); u.tFog.value = this.fog.texture; u.tCol.value = this.main.texture; u.uFogPx.value.set(1 / this.fog.width, 1 / this.fog.height); u.uHalfPx.value.set(2 / this.w, 2 / this.h); blit(r, this.mComp, this.comp);
    r.autoClear = false; r.setRenderTarget(this.comp); r.render(this.fx, c);
    let out = this.comp; if (T.taa) { const q = this.mTAA.uniforms; q.tC.value = this.comp.texture; q.tH.value = this.hA.texture; q.uPx.value.set(1 / this.w, 1 / this.h); q.uReset.value = this.cut ? 1 : 0; for (let i = 0; i < 9; i++) { const o = this.cars[i], p = q.uCarP.value[i]; if (!o || !o.visible) { p.w = 0; continue; } o._pm ??= o.matrixWorld.clone(); p.set(o.matrixWorld.elements[12], o.matrixWorld.elements[13], o.matrixWorld.elements[14], 1); q.uCarM.value[i].copy(o.matrixWorld).invert().premultiply(o._pm); } r.autoClear = true; blit(r, this.mTAA, this.hB); [this.hA, this.hB] = [this.hB, this.hA]; out = this.hA; } this.wasCut = this.cut; this.cut = false; for (const o of this.cars) (o._pm ??= new THREE.Matrix4()).copy(o.matrixWorld); u.uCS.value = T.cs;
    const M = this.mips, d = this.mDown.uniforms, p = this.mUp.uniforms; let src = out; r.autoClear = true; for (let i = 0; i < M.length; i++) { d.t.value = src.texture; d.p.value.set(1 / src.width, 1 / src.height); d.f.value = i ? 0 : 1.6 / this.fxp.exp; blit(r, this.mDown, M[i]); src = M[i]; }
    r.autoClear = false; for (let i = M.length - 1; i > 0; i--) { p.t.value = M[i].texture; p.p.value.set(1 / M[i].width, 1 / M[i].height); p.k.value = .95; blit(r, this.mUp, M[i - 1]); } r.autoClear = true;
    { const e = this.mExp.uniforms; e.tC.value = out.texture; e.tP.value = this.exA.texture; e.uK.value = this.exInit && !this.wasCut ? 1 - Math.exp(-dt * 1.5) : 1; e.uJ.value = this.frame * .7; this.exInit = true; r.autoClear = true; blit(r, this.mExp, this.exB); [this.exA, this.exB] = [this.exB, this.exA]; }
    const f = this.mFinal.uniforms, x = this.fxp; f.tE.value = this.exA.texture; f.tC.value = out.texture; f.tB.value = M[0].texture; f.uPx.value.set(1 / this.w, 1 / this.h); f.uExp.value = x.exp; f.uMB.value = T.mb * (this.blur ?? .2); f.uBoost.value = x.boost; f.uWet.value = x.wet; f.uFlash.value = x.flash; f.uDust.value = x.dust; blit(r, this.mFinal, null); this.prevVP.copy(this.VP); pe[8] = j8; pe[9] = j9; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
  }
}
