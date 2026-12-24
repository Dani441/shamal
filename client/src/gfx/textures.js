import * as THREE from 'three';
import { pass, blit, rt } from './common.js';
// Tileable procedural maps, drawn once on the GPU: normal, height and roughness for sand and rock, waves, caustics, dust sprites.
const NOI = `
uint uh(uvec2 v){v=v*1664525u+1013904223u;v.x+=v.y*1664525u;v.y+=v.x*1664525u;v^=v>>16u;v.x+=v.y*1664525u;v.y+=v.x*1664525u;v^=v>>16u;return v.x;}
float rnd(ivec2 p,int per,int s){p=((p%per)+per)%per;return float(uh(uvec2(p.x+s*131,p.y+s*17))&0xffffffu)/16777215.;}
vec2 rnd2(ivec2 p,int per,int s){return vec2(rnd(p,per,s),rnd(p,per,s+57));}
float vn(vec2 p,int per,int s){vec2 b=floor(p),f=p-b;ivec2 i=ivec2(b);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(rnd(i,per,s),rnd(i+ivec2(1,0),per,s),f.x),mix(rnd(i+ivec2(0,1),per,s),rnd(i+ivec2(1,1),per,s),f.x),f.y);}
float gn(vec2 p,int per,int s){vec2 b=floor(p),f=p-b;ivec2 i=ivec2(b);vec2 w=f*f*f*(f*(f*6.-15.)+10.);
 #define G(o) dot(normalize(rnd2(i+o,per,s)-.5+1e-4),f-vec2(o))
 return mix(mix(G(ivec2(0,0)),G(ivec2(1,0)),w.x),mix(G(ivec2(0,1)),G(ivec2(1,1)),w.x),w.y);}
float fb(vec2 u,int per,int o,int s){float a=.5,r=0.;vec2 p=u*float(per);for(int i=0;i<o;i++){r+=a*gn(p,per,s+i);p*=2.;per*=2;a*=.5;}return r;}
vec3 vor(vec2 u,int per,int s){vec2 p=u*float(per),b=floor(p),f=p-b;float d1=9.,d2=9.,id=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ivec2 o=ivec2(x,y);vec2 c=vec2(o)+rnd2(ivec2(b)+o,per,s)-f;float d=dot(c,c);if(d<d1){d2=d1;d1=d;id=rnd(ivec2(b)+o,per,s+9);}else if(d<d2)d2=d;}return vec3(sqrt(d1),sqrt(d2),id);}
`;
const sandH = `float H(vec2 u){float w=fb(u,4,3,1)*.055+fb(u+.3,9,2,5)*.016;float amp=.55+.9*fb(u,3,2,31);float ph=(u.y+w)*22.;float t=fract(ph);float r=t<.68?pow(t/.68,1.3):1.-pow((t-.68)/.32,.8);r=smoothstep(0.,1.,r);
  return r*.55*clamp(amp,.15,1.)+fb(u,24,4,7)*.22+vn(u*256.,256,3)*.07+.2;}`;
const rockH = `float H(vec2 u){vec2 q=u+vec2(fb(u,5,4,3),fb(u,5,4,13))*.05;float b=fb(q*vec2(1.,1.),4,6,21)*.9;float l=fb(vec2(q.x*1.,q.y*1.),3,3,61);float bed=fract((q.y+l*.10)*9.);bed=smoothstep(0.,.25,bed)*smoothstep(1.,.82,bed);
  vec3 v=vor(q,7,41);float cr=smoothstep(.0,.09,v.y-v.x);vec3 v2=vor(q+.13,17,43);float cr2=smoothstep(.0,.13,v2.y-v2.x);return .42+b*.55+bed*.13+cr*.10+cr2*.05*cr+(v.z-.5)*.14+fb(u,40,3,51)*.10;}`;
const NRM = (S, k, a) => `${NOI}${S}void main(){vec2 u=vUv;float e=1./${'SZ'};float h=H(u),x=H(u+vec2(e,0.))-H(u-vec2(e,0.)),y=H(u+vec2(0.,e))-H(u-vec2(0.,e));vec3 n=normalize(vec3(-x*${k},-y*${k},1.));gl_FragColor=vec4(n.xy*.5+.5,clamp(h,0.,1.),${a});}`;
export function makeTextures(r, aniso, hi) {
  const tile = (size, frag, o = {}) => { const t = rt(size, size, { type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: aniso, ...o }); const m = pass(frag.replaceAll('SZ', size.toFixed(1)), {}, { bare: true }); blit(r, m, t); m.dispose(); return t.texture; };
  const S = hi ? 1024 : 512;
  const T = {
    sand: tile(S, NRM(sandH, '7.', 'clamp(.78+fb(u,16,3,77)*.5-(h-.5)*.2,0.,1.)')),
    rock: tile(S, NRM(rockH, '10.', 'clamp(.72+fb(u,12,3,71)*.6+(h-.5)*.35,0.,1.)')),
    noise: tile(512, `${NOI}void main(){vec2 u=vUv;gl_FragColor=vec4(.5+fb(u,4,6,1)*.95,.5+fb(u,8,5,11)*.95,.5+fb(u+.5,16,4,23)*.95,rnd(ivec2(u*512.),512,5));}`),
    wave: tile(512, `${NOI}float H(vec2 u){vec2 q=u+vec2(fb(u,3,3,5),fb(u,3,3,8))*.06;return fb(q,5,5,1)*.7+(1.-abs(fb(q+.4,8,4,17))*2.6)*.32;}void main(){vec2 u=vUv;float e=1./512.;float h=H(u);vec2 g=vec2(H(u+vec2(e,0.))-H(u-vec2(e,0.)),H(u+vec2(0.,e))-H(u-vec2(0.,e)))*256.;gl_FragColor=vec4(clamp(g*.045+.5,0.,1.),h,1.);}`),
    caus: tile(512, `${NOI}void main(){vec2 u=vUv;vec2 q=u+vec2(fb(u,4,3,3),fb(u,4,3,9))*.09;float a=vor(q,6,1).y-vor(q,6,1).x;vec2 q2=u+vec2(fb(u,5,3,33),fb(u,5,3,39))*.08;vec3 v=vor(q2,11,2);float b=v.y-v.x;float c=pow(clamp(1.-a*1.9,0.,1.),5.)+.45*pow(clamp(1.-b*1.7,0.,1.),4.);gl_FragColor=vec4(vec3(c*.8),1.);}`),
  };
  // dust / splash atlas, 4x2: normal.xy, density, alpha detail. Row 0 billowing dust, row 1: water sheet, droplets, clods, soft glow
  T.sprite = tile(1024, `${NOI}
  float puff(vec2 p,float s){float r=length(p);vec2 q=p*.5+.5+s;float n=fb(q*.5+s,5,6,int(s*10.)+3);float m=fb(q*.5+.3*n+s,9,5,int(s*10.)+31);return clamp((1.-r*1.12)+n*1.15+m*.45,0.,1.)*smoothstep(1.,.62,r);}
  void main(){vec2 g=vUv*vec2(4.,2.);vec2 c=floor(g);vec2 p=(g-c)*2.-1.;p*=1.04;float d=0.;vec2 n=vec2(0.);float k=c.x;
   if(c.y<.5){float s=k*.23+.11;d=puff(p,s);float e=.02;n=vec2(puff(p-vec2(e,0.),s)-puff(p+vec2(e,0.),s),puff(p-vec2(0.,e),s)-puff(p+vec2(0.,e),s))*7.+p*.75;d=smoothstep(.0,.75,d);}
   else if(k<.5){vec2 q=p*.5+.5;float w=fb(q,4,5,3)*.9;float r=length(p*vec2(1.,.8)+w*.8);float v=vor(q+w*.12,9,4).x;float st=fb(vec2(q.x,q.y*.25),14,4,8);d=smoothstep(.95,.1,r)*smoothstep(.75,.25,v+st*.7)*smoothstep(1.,.7,length(p));n=vec2(w,st)*3.+p*.4;}
   else if(k<1.5){vec2 q=p*.5+.5;float m=0.;for(int i=0;i<3;i++){vec2 u=q*(9.+7.*float(i));vec2 b=floor(u);vec2 o=rnd2(ivec2(b),512,i*7+3)*.5+.25;float rr=.03+.17*pow(rnd(ivec2(b),512,i+90),2.);vec2 l=(u-b-o);l.y*=.5;float x=1.-smoothstep(rr*.5,rr,length(l));if(x>m){m=x;n=l/rr;}}d=m*smoothstep(1.,.35,length(p));}
   else if(k<2.5){vec2 q=p*.5+.5;float m=0.;for(int i=0;i<3;i++){vec2 u=q*(7.+5.*float(i));vec2 b=floor(u);vec2 o=rnd2(ivec2(b),512,i*5+63)*.6+.2;float rr=.05+.20*rnd(ivec2(b),512,i+40);float x=1.-smoothstep(rr*.6,rr,length(u-b-o)+.1*rnd(ivec2(b),512,3));m=max(m,x);n=(u-b-o)/rr*.8;}d=m*smoothstep(1.,.5,length(p));}
   else{d=pow(clamp(1.-length(p),0.,1.),2.);n=p;}
   gl_FragColor=vec4(clamp(n*.5+.5,0.,1.),d,1.);}`, { wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping });
  r.setRenderTarget(null); return T;
}
