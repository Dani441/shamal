// SHAMAL world generator. Compiled to WebAssembly so that every player's device builds the same map from the same seed.
// Build: npm run wasm   (python3 -m ziglang cc -target wasm32-wasi ...)
#include <math.h>
#include <string.h>
#include <stdint.h>
#define N 1280
#define M 640
#define TMAX 4096
#define I(x,y) ((y)*N+(x))
#define EX(n) __attribute__((export_name(#n)))
typedef float f;
static const f W=2560, H2=1280, px=2560.f/N;
static f P[32]; static f T[TMAX*8]; static int n;          // params; track rows: x z halfwidth asphalt canyon pipe ford flat
static f h[N*N], rk[N*N], sand[N*N], rock[N*N], tmp[N*N], td[N*N], tw[N*N], ry[TMAX], rs[TMAX], rt[TMAX]; static int16_t ti[N*N];
static uint8_t mk[M*M*4]; static f G2[256][2]; static uint8_t pm[512];
EX(params) f*params(void){return P;} EX(track) f*track(void){return T;} EX(height) f*height(void){return h;} EX(mask) uint8_t*mask(void){return mk;}
EX(size) int size(void){return N;}
static f clampf(f a,f l,f u){return a<l?l:a>u?u:a;}
static f sst(f a,f b,f x){x=clampf((x-a)/(b-a),0,1);return x*x*(3-2*x);}
static f mix(f a,f b,f t){return a+(b-a)*t;}
static f mx2(f a,f b){return a>b?a:b;} static f mn2(f a,f b){return a<b?a:b;}
static uint32_t rs_; static uint32_t rnd(void){rs_^=rs_<<13;rs_^=rs_>>17;rs_^=rs_<<5;return rs_;} static f rf(void){return (rnd()&0xffffff)/16777216.f;}
static inline f noise(f x,f y,int s){f fx=floorf(x),fy=floorf(y);int ix=(int)fx,iy=(int)fy;f u=x-fx,v=y-fy;f a=u*u*u*(u*(u*6-15)+10),b=v*v*v*(v*(v*6-15)+10);
  #define GR(X,Y,U,V) ({const f*g=G2[pm[(pm[((X)+s*57)&255]+(Y)+s*131)&255]];g[0]*(U)+g[1]*(V);})
  f p=GR(ix,iy,u,v),q=GR(ix+1,iy,u-1,v),r=GR(ix,iy+1,u,v-1),t=GR(ix+1,iy+1,u-1,v-1);
  return 1.5f*mix(mix(p,q,a),mix(r,t,a),b);}
static f fbm(f x,f y,int o,int s){f a=.5f,r=0;for(int i=0;i<o;i++){r+=a*noise(x,y,s+i);f t=x*.8f-y*.6f;y=(x*.6f+y*.8f)*2.02f;x=t*2.02f;a*=.5f;}return r;}
static f ridged(f x,f y,int o,int s){f a=.5f,r=0;for(int i=0;i<o;i++){r+=a*(1-fabsf(noise(x,y,s+i))*1.6f);f t=x*.8f-y*.6f;y=(x*.6f+y*.8f)*2.05f;x=t*2.05f;a*=.5f;}return r;}
static f prof(f t){const f c=.70f;if(t<c){f a=t/c;return a*sqrtf(a)*(1.12f-.12f*a);}f a=(t-c)/(1-c);return 1-a*(1.1f-.1f*a);}
static f dunes(f x,f z,f lam,f H,f ca,f sa,int s,f warp){
  f u=x*ca+z*sa,v=-x*sa+z*ca;u+=warp*lam*fbm(x/(lam*2.6f),z/(lam*2.6f),3,s)+.16f*lam*noise(v/(lam*.9f),u/(lam*3),s+9);
  f ph=u/lam,k=floorf(ph),t=ph-k;f amp=.55f+.9f*noise(v/(lam*2.1f)+k*7.31f,k*3.7f,s+17)+.25f*noise(x/(lam*4),z/(lam*4),s+5);return H*clampf(amp,.05f,1.4f)*prof(t);}
static f samp(const f*a,f x,f y){x=clampf(x,0,N-1.001f);y=clampf(y,0,N-1.001f);int i=(int)x,j=(int)y;f u=x-i,v=y-j;const f*q=a+I(i,j);return mix(mix(q[0],q[1],u),mix(q[N],q[N+1],u),v);}
static f smax(f a,f b,f k){f d=clampf(.5f+.5f*(a-b)/k,0,1);return mix(b,a,d)+k*d*(1-d);}
#define LAKEON (P[4]>0)
static f lakeR(f X,f Z){f a=atan2f(Z-P[3],X-P[2]);return P[4]*(1+.20f*sinf(a*2+P[8])+.13f*sinf(a*3+P[8]*2)+.07f*sinf(a*5));}
// P: 0 seed 1 nTrack 2 lakeX 3 lakeZ 4 lakeR 5 waterY 6 duneAmp 7 mesaBias 8 phase 9 windAngle 10 mesaHeight 11 strata 12 smallDune
static f B[10][3];
EX(begin) void begin(void){
  n=(int)P[1];rs_=(uint32_t)P[0]*2654435761u+77777u;if(!rs_)rs_=1;for(int i=0;i<256;i++){f a=(i+.5f)*(6.2831853f/256);G2[i][0]=cosf(a);G2[i][1]=sinf(a);pm[i]=i;}
  for(int i=255;i>0;i--){int j=rnd()%(i+1);uint8_t t=pm[i];pm[i]=pm[j];pm[j]=t;}memcpy(pm+256,pm,256);
  for(int i=0;i<10;i++){f a=rf()*6.2832f,r=i<5?1000+rf()*220:rf()*850;B[i][0]=cosf(a)*r;B[i][1]=sinf(a)*r;B[i][2]=50+rf()*85;}
}
EX(field) void field(void){ // distance to the course
  static int16_t cg[(N/8+1)*(N/8+1)];int C=N/8;
  for(int y=0;y<=C;y++)for(int x=0;x<=C;x++){f X=x*8*px-H2,Z=y*8*px-H2,b=1e18f;int bi=0;for(int i=0;i<n;i+=6){f a=X-T[i*8],q=Z-T[i*8+1],d=a*a+q*q;if(d<b){b=d;bi=i;}}cg[y*(C+1)+x]=bi;}
  for(int y=0;y<N;y++)for(int x=0;x<N;x++){f X=x*px-H2,Z=y*px-H2;int c=cg[((y+4)/8)*(C+1)+(x+4)/8],bi=c;f b=1e18f;
    f a0=X-T[c*8],q0=Z-T[c*8+1];int far=a0*a0+q0*q0>200*200;
    for(int k=-12;k<=12;k+=far?6:1){int i=(c+k+n)%n;f a=X-T[i*8],q=Z-T[i*8+1],d=a*a+q*q;if(d<b){b=d;bi=i;}}
    f best=b,wd=T[bi*8+2];for(int k=-1;k<=0;k++){int i=(bi+k+n)%n,j=(i+1)%n;f ax=T[i*8],az=T[i*8+1],ex=T[j*8]-ax,ez=T[j*8+1]-az,t=clampf(((X-ax)*ex+(Z-az)*ez)/(ex*ex+ez*ez),0,1),a=X-ax-ex*t,q=Z-az-ez*t,d=a*a+q*q;if(d<=best){best=d;wd=mix(T[i*8+2],T[j*8+2],t);}}
    int k=I(x,y);td[k]=sqrtf(best);ti[k]=bi;tw[k]=wd;}
}
EX(shapes) void shapes(int y0,int y1){
  f ca=cosf(P[9]),sa=sinf(P[9]);
  for(int y=y0;y<y1;y++)for(int x=0;x<N;x++){f X=x*px-H2,Z=y*px-H2;int k=I(x,y);
    f w1=fbm(X/310,Z/310,3,11),w2=fbm(X/310,Z/310,3,23),wx=X+70*w1,wz=Z+70*w2;
    f reg=noise(X/760+P[8]*3,Z/760-P[8],3)*.9f+noise(X/1500,Z/1500+9,5)*.5f;           // -: dune sea   +: rock country
    f edge=sst(980,1230,hypotf(X,Z)*.62f+.38f*mx2(fabsf(X),fabsf(Z)));
    f sea=sst(.18f,-.16f,reg-(P[6]-1)*.35f)*P[6];sea=mx2(sea,edge*.75f*P[6]);
    f base=17+10*fbm(X/520,Z/520,4,31)+sst(.05f,.5f,reg)*20;
    f s=base+(sea>.01f?dunes(X,Z,195,33,ca,sa,51,.75f)*sea:0)+dunes(X,Z,57,5.2f*P[12],ca,sa,61,.7f)*(.30f+.45f*sea);
    if(LAKEON){f d=hypotf(X-P[2],Z-P[3]);if(d<P[4]*1.5f+230){f R=lakeR(X,Z);f bowl=P[5]+2+(d-R)*.045f+1.2f*fbm(X/70,Z/70,3,71);if(d<R+25)bowl=mix(P[5]-3.4f*sst(R+4,R*.45f,d)+.15f,bowl,sst(R-14,R+25,d));s=mix(bowl,s,sst(R+15,R+190,d));}}
    s=smax(s,10.2f-(LAKEON&&hypotf(X-P[2],Z-P[3])<P[4]*1.5f+40?30:0),1.5f);
    f nn=fbm(wx/400,wz/400,5,101),e=nn+P[7]+.42f*sst(-.1f,.5f,reg)-.12f;
    int i=ti[k];f cany=T[i*8+4],near=expf(-(td[k]/150)*(td[k]/150));e+=cany*near*.75f;
    f bt=0;for(int q=0;q<10;q++){f ddx=wx-B[q][0],ddz=(wz-B[q][1])*(.75f+.06f*q);f dd=(sqrtf(ddx*ddx+ddz*ddz)+55*(w1-w2))/B[q][2];bt=mx2(bt,(1-dd)*.6f);}if(bt>0)e=mx2(e,bt+.22f*nn);
    if(LAKEON){f d=hypotf(X-P[2],Z-P[3]);e-=.6f*sst(P[4]*1.3f+110,P[4]*1.3f,d);}
    e-=T[i*8+7]*.6f*sst(120,40,td[k]);
    f r=base-14;
    if(e>-.08f){f gr=ridged(wx/46,wz/46,4,121)-.55f,e1=e+gr*.045f,lo=sst(.02f,.105f,e1),hi=sst(.23f,.31f,e1+gr*.02f),top=sst(.44f,.50f,e1);
      r+=(lo*60+hi*42+top*30)*P[10]+lo*9*fbm(X/90,Z/90,4,131);
      f q=(r+2.5f*fbm(X/200,Z/200,2,141))/P[11],fl=floorf(q);r=mix(r,(fl+sst(.32f,.95f,q-fl))*P[11],.62f*lo);r+=1.7f*ridged(X/15,Z/15,2,151)*lo;}
    sand[k]=s;rock[k]=r;}
}
EX(road) void road(void){
  static f raw[TMAX];for(int i=0;i<n;i++)raw[i]=samp(sand,(T[i*8]+H2)/px,(T[i*8+1]+H2)/px);
  for(int i=0;i<n;i++){f a=0,aw=0,b=0,bw=0,c=0,cw=0;for(int j=-75;j<=75;j++){f v=raw[(i+j+2*n)%n];f g=expf(-j*j/72.f),g2=expf(-j*j/500.f),g3=expf(-j*j/1800.f);a+=g*v;aw+=g;b+=g2*v;bw+=g2;c+=g3*v;cw+=g3;}
    f*t=T+i*8;f roll=(1-t[3])*(1-t[4]*.6f)*(1-t[5])*.62f;f y=b/bw+(a/aw-b/bw)*roll;ry[i]=mix(y,c/cw,mx2(t[7],t[5]));ry[i]=mix(ry[i],P[5]-.42f,t[6]);}
  f ms=(W>0?.155f:0)*2.f;for(int it=0;it<400;it++)for(int i=0;i<n;i++){int j=(i+1)%n;f d=ry[j]-ry[i],m=ms*(T[i*8+7]>.5f?.35f:1);if(fabsf(d)>m){f q=(fabsf(d)-m)*.5f*(d>0?1:-1);f wi=T[i*8+6]>.9f?0:1,wj=T[j*8+6]>.9f?0:1;ry[i]+=q*wi;ry[j]-=q*wj;}}
  for(int p=0;p<3;p++){for(int i=0;i<n;i++)rs[i]=.25f*ry[(i+n-1)%n]+.5f*ry[i]+.25f*ry[(i+1)%n];memcpy(ry,rs,4*n);}
}
EX(erode) void erode(int D){
  memcpy(h,rock,sizeof h);
  for(int k=0;k<D;k++){f x=rf()*(N-8)+3,y=rf()*(N-8)+3;int c=I((int)x,(int)y);if(rock[c]<sand[c]+4)continue;f dx=0,dy=0,vel=1,wat=1,se=0;
    for(int t=0;t<40;t++){int ix=(int)x,iy=(int)y;f u=x-ix,w=y-iy;f*q=h+I(ix,iy);f a=q[0],b=q[1],cc=q[N],d=q[N+1];f gx=(b-a)*(1-w)+(d-cc)*w,gy=(cc-a)*(1-u)+(d-b)*u,h0=mix(mix(a,b,u),mix(cc,d,u),w);
      dx=dx*.12f-gx*.88f;dy=dy*.12f-gy*.88f;f l=sqrtf(dx*dx+dy*dy);if(l<1e-5f)break;dx/=l;dy/=l;f nx=x+dx,ny=y+dy;if(nx<2||ny<2||nx>N-3||ny>N-3)break;
      f dh=samp(h,nx,ny)-h0,cap=mx2(-dh,.02f)*vel*wat*2.f;
      if(se>cap||dh>0){f z=dh>0?mn2(dh,se):(se-cap)*.25f;se-=z;q[0]+=z*(1-u)*(1-w);q[1]+=z*u*(1-w);q[N]+=z*(1-u)*w;q[N+1]+=z*u*w;}
      else{f z=mn2(mn2((cap-se)*.22f,-dh*.8f),.5f);se+=z;for(int oy=-1;oy<=2;oy++)for(int ox=-1;ox<=2;ox++)q[oy*N+ox]-=z*((ox==0||ox==1)&&(oy==0||oy==1)?.17f:.0267f);}
      vel=sqrtf(mx2(0,vel*vel-dh*.6f));wat*=.975f;x=nx;y=ny;}}
  memcpy(rock,h,sizeof h);
}
EX(carve) void carve(void){
  for(int y=0;y<N;y++)for(int x=0;x<N;x++){int k=I(x,y);if(td[k]>150)continue;int i=ti[k];f X=x*px-H2,Z=y*px-H2;f*t=T+i*8;
    f rh=0;for(int j=-3;j<=3;j++)rh+=ry[(i+j+n)%n];rh/=7;f d=td[k]-tw[k];
    f rag=5*fbm(X/34,Z/34,3,201)+2*noise(X/9,Z/9,205);
    rock[k]=mix(rh-6,rock[k],sst(2.5f,17+rag*1.2f,d-9*t[7]+rag*.3f*sst(0,8,d)));
    f span=mix(44,18,t[4]);span=mix(span,30,t[3]);f lip=.35f*(1-t[7])*expf(-((d-1.8f)/1.6f)*((d-1.8f)/1.6f));
    sand[k]=mix(rh+lip+.05f*mx2(d,0),sand[k],sst(0,span,d));if(d<0)sand[k]=rh;
    if(t[5]>.01f){const f R=17,F=4.5f,um=R*.90f;f u=td[k]-F,arc=0,e=sst(0,.45f,t[5]),os=sand[k],or=rock[k];if(u>0){f q=mn2(u,um);arc=R-sqrtf(R*R-q*q);}arc*=t[5];
      if(u<um+3){rock[k]=rh+arc;sand[k]=rh+arc-(u>0?2.5f*sst(0,6,u):0);}else{f q=sst(um+3,um+48,u),top=rh+arc+.6f*fbm(X/20,Z/20,2,211)*sst(um+3,um+9,u);sand[k]=mix(top-3,os,q);rock[k]=mix(top,mx2(or,os-4),q);}
      sand[k]=mix(os,sand[k],e);rock[k]=mix(or,rock[k],e);}
  }
}
EX(slump) void slump(int its){
  const f mx=.66f*px;static const int o[4]={1,-1,N,-N};
  for(int it=0;it<its;it++){for(int y=1;y<N-1;y++){f*S=sand+y*N,*R=rock+y*N,*D=tmp+y*N;for(int x=1;x<N-1;x++){f a=S[x];if(R[x]>a+.5f){D[x]=0;continue;}f acc=0;
      for(int q=0;q<4;q++){f sm=S[x+o[q]],rm=R[x+o[q]];f b=sm>rm?sm:rm;f dn=a-b-mx,up=sm-a-mx;if(dn>0)acc-=dn;if(up>0&&rm<sm+.5f)acc+=up;}D[x]=acc*.2f;}}
    for(int k=N;k<N*(N-1);k++)if(td[k]>tw[k]+1)sand[k]+=tmp[k];}
  for(int y=0;y<N;y++)for(int x=0;x<N;x++){int k=I(x,y);f d=td[k]-tw[k],r=rock[k],s=sand[k];f X=x*px-H2,Z=y*px-H2;f*t=T+ti[k]*8;f o1=sst(0,7,d);
    f a;if(t[5]>.05f&&td[k]<24){a=mx2(s,r);rk[k]=sst(4,8,td[k])*t[5];}else{a=smax(s,r,2.4f*sst(0,6,d)+.01f);if(d<0)a=s;rk[k]=sst(-.6f,1.8f,r-s)*sst(0,3,d);a+=o1*(1-rk[k])*.3f*fbm(X/9,Z/9,2,301);}
    a+=(1-o1)*.07f*noise(X/7,Z/7,311)*(1-t[3])*(1-t[7]);h[k]=a;}
}
EX(masks) void masks(int y0,int y1){
  static f ca[12],sa[12];for(int a=0;a<12;a++){f an=(a+.5f)*(6.2831853f/12);ca[a]=cosf(an);sa[a]=sinf(an);}
  for(int y=y0;y<y1;y++)for(int x=0;x<M;x++){f x0=x*2+.5f,yy=y*2+.5f,h0=samp(h,x0,yy)+.3f,occ=0,av=0;
    for(int a=0;a<12;a++){f m=0;for(f r=1.5f;r<62;r*=1.42f){f sl=(samp(h,x0+ca[a]*r,yy+sa[a]*r)-h0)/(r*px);if(sl>m)m=sl;}occ+=m*m/(1+m*m);av+=samp(h,x0+ca[a]*4.5f,yy+sa[a]*4.5f);}
    f X=x0*px-H2,Z=yy*px-H2,gr=0;if(LAKEON){f d=hypotf(X-P[2],Z-P[3]),R=lakeR(X,Z);gr=sst(R+75,R-2,d+30*fbm(X/40,Z/40,3,401));}
    uint8_t*m=mk+(y*M+x)*4;m[0]=255*samp(rk,x0,yy);m[1]=255*clampf(1-occ/12,0,1);m[2]=clampf(128+(h0-.3f-av/12)*55,0,255);m[3]=255*gr;}
}
