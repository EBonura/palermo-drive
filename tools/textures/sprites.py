# The wild plants of Palermo's empty lots as 2D sprites (billboards, src/props.js): six cells of 64 x 64 in one strip, pixel art with a dark outline like the people of the game.
# python3 sprites.py out.png
import numpy as np, sys
from PIL import Image
C=64
def R(s): return np.random.default_rng(s)
def cell(): return np.zeros((C,C,4),float)
def px(A,x,y,col):
    x=int(round(x)); y=int(round(y))
    if 0<=x<C and 0<=y<C: A[y,x,:3]=col; A[y,x,3]=1
def line(A,x0,y0,x1,y1,col,w=1):
    n=int(max(abs(x1-x0),abs(y1-y0)))+1
    for i in range(n+1):
        t=i/n; x=x0+(x1-x0)*t; y=y0+(y1-y0)*t
        for k in range(w): px(A,x+k,y,col)
def blade(A,r,x0,y0,ang,L,cols,bend=0.0,w=1):
    x,y=x0,y0
    for i in range(int(L)):
        t=i/max(1,L-1); a=ang+bend*t*t
        col=cols[min(len(cols)-1,int(t*len(cols)))]
        for k in range(w if t<0.6 else 1): px(A,x+k,y,col)
        x+=np.sin(a); y-=np.cos(a)
    return x,y
def disc(A,cx,cy,rx,ry,col,r=None,rag=0.0):
    for y in range(int(cy-ry-1),int(cy+ry+2)):
        for x in range(int(cx-rx-1),int(cx+rx+2)):
            d=((x-cx)/rx)**2+((y-cy)/ry)**2
            if d<=1-(rag*r.random() if r is not None else 0): px(A,x,y,col)
def outline(A,col=(0.10,0.12,0.07)):
    a=A[...,3]>0; n=np.zeros_like(a)
    for dy,dx in ((1,0),(-1,0),(0,1),(0,-1)):
        s=np.zeros_like(a)
        ys=slice(max(dy,0),C+min(dy,0)); yd=slice(max(-dy,0),C+min(-dy,0)); xs=slice(max(dx,0),C+min(dx,0)); xd=slice(max(-dx,0),C+min(-dx,0))
        s[yd,xd]=a[ys,xs]; n|=s
    e=n&~a; A[e,:3]=col; A[e,3]=1
    return A
def shadow(A,col=(0.16,0.17,0.09)):
    a=A[...,3]>0; e=np.zeros_like(a); e[:,1:]|=a[:,:-1]; e[1:,:]|=a[:-1,:]; e&=~a; A[e,:3]=col; A[e,3]=1
    return A
def shade(A,r,light=(-0.5,-0.8)):
    """darker towards the bottom right and the foot, so the clump has volume"""
    y,x=np.mgrid[0:C,0:C]; a=A[...,3]>0
    if not a.any(): return A
    y0,y1=np.where(a)[0].min(),np.where(a)[0].max()
    k=1.12-0.34*((y-y0)/max(1,y1-y0))-0.10*(x/C-0.5)
    A[...,:3]*=np.clip(k,0.6,1.2)[...,None]
    return A

STRAW=[(0.55,0.47,0.26),(0.70,0.61,0.34),(0.82,0.74,0.46)]
GREEN=[(0.20,0.33,0.13),(0.30,0.45,0.17),(0.44,0.58,0.24)]
OLIVE=[(0.27,0.33,0.17),(0.37,0.43,0.22),(0.50,0.55,0.30)]
DARK=[(0.13,0.24,0.11),(0.19,0.33,0.14),(0.28,0.44,0.18)]

def grass():   # a tuft of dry grass, knee high
    r=R(1); A=cell()
    for i in range(30):
        a=(r.random()-.5)*1.9; L=10+r.random()*20*(1-abs(a)/1.4); x0=32+(r.random()-.5)*14
        blade(A,r,x0,62,a,L,STRAW if r.random()<0.8 else OLIVE,bend=(r.random()-.5)*1.2,w=2)
    return shadow(A)
def weed():    # a green clump of mallow and nettle
    r=R(2); A=cell()
    for i in range(30):
        a=(r.random()-.5)*2.2; L=10+r.random()*20; x0=32+(r.random()-.5)*16
        x,y=blade(A,r,x0,62,a,L,GREEN[:2],bend=(r.random()-.5)*1.0)
        disc(A,x,y,2.6+r.random()*2.6,2+r.random()*2,GREEN[int(r.integers(1,3))])
    for i in range(5): px(A,18+r.random()*28,34+r.random()*14,(0.93,0.86,0.30))   # yellow flowers (acetosella)
    return outline(shade(A,r))
def cane():    # a stand of canes (Arundo donax), three metres: a thick clump, stalks leaning out, long leaves hanging, last year's plumes
    r=R(3); A=cell()
    G=[(0.27,0.36,0.16),(0.36,0.47,0.20),(0.47,0.58,0.26),(0.60,0.68,0.36)]; Y=[(0.52,0.47,0.24),(0.66,0.60,0.32),(0.78,0.72,0.44)]
    for i in range(40):       # the dark body of the clump, wider at the top like a sheaf
        cy=60-r.random()*40; t=(60-cy)/40; cx=32+(r.random()-.5)*(18+22*t); disc(A,cx,cy,3+r.random()*2,3.5+r.random()*3,G[0],r,0.4)
    for i in range(22):
        x0=22+r.random()*20; a=(x0-32)/32*0.9+(r.random()-.5)*0.2; L=38+r.random()*22; dry=r.random()<0.3
        cols=Y if dry else G[1:]
        x,y=x0,62.0
        for j in range(int(L)):
            t=j/L; px(A,x,y,cols[min(2,int(t*3))])
            if j>12 and r.random()<0.16:   # a leaf: out and down
                sgn=1 if r.random()<0.5 else -1; blade(A,r,x,y,sgn*(0.7+r.random()*0.5),6+r.random()*7,[cols[1],cols[2]],bend=sgn*1.5)
            x+=np.sin(a+0.25*t*np.sign(a)); y-=np.cos(a)
        if r.random()<0.55: blade(A,r,x,y,a+(r.random()-.5)*0.5,5+r.random()*4,[(0.76,0.70,0.54),(0.87,0.82,0.68)],w=2)   # plume
    return outline(A,(0.12,0.16,0.08))
def bush():    # bramble and lentisk: a dark dome, ragged
    r=R(4); A=cell()
    for i in range(60):
        cx=32+(r.random()-.5)*42; t=min(1,abs(cx-32)/23); top=58-36*np.sqrt(1-t*t); cy=58-r.random()**1.5*(58-top); disc(A,cx,cy,4+r.random()*3,3.5+r.random()*2.5,DARK[1],r,0.3)
    A=shade(A,r)
    for i in range(70):   # leaf lights and dark holes
        x,y=int(r.integers(4,60)),int(r.integers(14,62))
        if A[y,x,3]>0: A[y,x,:3]=DARK[2] if r.random()<0.6 else DARK[0]
    for i in range(14):   # lit clumps of leaves on the sunny side
        cx=14+r.random()*30; cy=22+r.random()*22
        if A[int(cy),int(cx),3]>0: disc(A,cx,cy,2.5+r.random()*2,1.5+r.random(),DARK[2],r,0.5)
    for i in range(6):    # arching bramble canes out of the top
        blade(A,r,20+r.random()*24,30,(r.random()-.5)*2.2,8+r.random()*9,DARK[1:],bend=(r.random()-.5)*2.5,w=2)
    return outline(A)
def pear():    # prickly pear (ficudinnia): pads on pads, a few red fruit
    r=R(5); A=cell(); P=[(0.33,0.50,0.30),(0.42,0.60,0.36),(0.53,0.70,0.44)]
    pads=[(32,53,7,9,0)]
    for i in range(13):
        bx,by,brx,bry,g=pads[int(r.integers(0,len(pads)))]
        if g>2: continue
        a=(r.random()-.5)*2.4; rx=4.5+r.random()*2.5; ry=6+r.random()*3
        pads.append((bx+np.sin(a)*(brx+rx*0.6),by-np.cos(a)*(bry+ry*0.55)-1,rx,ry,g+1))
    for (cx,cy,rx,ry,g) in pads:
        disc(A,cx,cy,rx,ry,P[1]); disc(A,cx-1,cy-1,rx-1.5,ry-1.5,P[2]); 
        for k in range(int(rx*ry/5)): px(A,cx+(r.random()-.5)*rx*1.3,cy+(r.random()-.5)*ry*1.3,P[0])     # the spine dots
        y,x=np.mgrid[0:C,0:C]; e=(((x-cx)/rx)**2+((y-cy)/ry)**2<=1)&(((x-cx-1)/rx)**2+((y-cy-1)/ry)**2>0.75); A[e,:3]=P[0]
    for (cx,cy,rx,ry,g) in pads[4:]:
        if r.random()<0.6 and cy<40: disc(A,cx+(r.random()-.5)*rx,cy-ry,1.6,1.9,(0.78,0.25,0.20) if r.random()<0.6 else (0.90,0.62,0.20))
    return outline(A)
def fennel():  # wild fennel and thistle gone dry: tall bare stalks with flat heads
    r=R(6); A=cell(); S=[(0.50,0.44,0.27),(0.62,0.56,0.34),(0.74,0.68,0.44)]
    for i in range(7):
        x0=24+i*2.6+r.random()*2; a=(x0-32)/40+(r.random()-.5)*0.25; L=28+r.random()*26
        x,y=blade(A,r,x0,62,a,L,S,bend=(r.random()-.5)*0.3,w=2)
        for k in range(5):   # the umbel: short rays and a flat head
            ex,ey=blade(A,r,x,y,a+(k-2)*0.45,4+r.random()*2,S[1:])
            px(A,ex,ey,(0.84,0.78,0.40)); px(A,ex+1,ey,(0.84,0.78,0.40)); px(A,ex-1,ey,(0.70,0.64,0.32))
        if r.random()<0.6: blade(A,r,x0+(x-x0)*0.5,62+(y-62)*0.5,a+(1 if r.random()<.5 else -1)*0.9,8,S[:2],bend=0.4)
    for i in range(16):  # green at the foot
        blade(A,r,26+r.random()*14,62,(r.random()-.5)*2.0,4+r.random()*7,OLIVE)
    return shadow(A)
CELLS=[grass,weed,cane,bush,pear,fennel]
if __name__=='__main__':
    W=np.zeros((C,C*len(CELLS),4))
    for i,f in enumerate(CELLS): W[:,i*C:(i+1)*C]=f()
    W[...,:3]=np.where(W[...,3:]>0,W[...,:3],np.array((0.25,0.30,0.15)))   # colour under the cut edge, so no pale fringe in the mipmaps
    Image.fromarray((np.clip(W,0,1)*255).astype(np.uint8),'RGBA').save(sys.argv[1])
