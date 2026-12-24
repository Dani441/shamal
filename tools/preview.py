import numpy as np, cv2, sys
N=1280; ims=[]
for s in sys.argv[1:]:
    h=np.fromfile(f'/tmp/w{s}.h',np.float32).reshape(N,N); m=np.fromfile(f'/tmp/w{s}.m',np.uint8).reshape(N//2,N//2,4)
    gx=cv2.Sobel(h,cv2.CV_32F,1,0,scale=1/16);gy=cv2.Sobel(h,cv2.CV_32F,0,1,scale=1/16)
    n=1/np.sqrt(1+gx**2+gy**2); L=np.array([-.6,.5,-.62]);L/=np.linalg.norm(L)
    l=np.clip((-gx*L[0]+L[1]-gy*L[2])*n,0,1); rock=cv2.resize(m[...,0],(N,N))/255.; ao=cv2.resize(m[...,1],(N,N))/255.
    c=(np.array([120,175,225])*(1-rock[...,None])+np.array([85,110,165])*rock[...,None])*(.25+l[...,None])*ao[...,None]
    w=h<8.0; c[w]=c[w]*.3+np.array([120,110,20]); ims.append(np.clip(c,0,255).astype(np.uint8))
rows=[np.hstack(ims[i:i+2]) for i in range(0,len(ims),2)]; o=np.vstack(rows); cv2.imwrite('/tmp/prev.jpg',cv2.resize(o,(1500,1500*o.shape[0]//o.shape[1]),interpolation=cv2.INTER_AREA))
