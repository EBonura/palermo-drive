import numpy as np, sys, os
from PIL import Image
S=128
def R(seed): return np.random.default_rng(seed)
def tnoise(r,p):
    g=r.random((p,p)); y,x=np.mgrid[0:S,0:S]; fx=x/S*p; fy=y/S*p
    ix=fx.astype(int); iy=fy.astype(int); tx=fx-ix; ty=fy-iy
    sx=tx*tx*(3-2*tx); sy=ty*ty*(3-2*ty)
    a=g[iy%p,ix%p]; b=g[iy%p,(ix+1)%p]; c=g[(iy+1)%p,ix%p]; d=g[(iy+1)%p,(ix+1)%p]
    return a+(b-a)*sx+(c-a)*sy+(a-b-c+d)*sx*sy
def fbm(r,ps,ws): return sum(tnoise(r,p)*w for p,w in zip(ps,ws))
def new(): return np.ones((S,S,3))
def mul(M,y,x,k,t=(1,1,1)):
    M[y%S,x%S]*=np.array(t)*k
def blob(r,cx,cy,rad,rag=0.45):
    """ragged blob mask (tile-wrapped)"""
    y,x=np.mgrid[0:S,0:S]; dx=(x-cx+S/2)%S-S/2; dy=(y-cy+S/2)%S-S/2
    n=tnoise(r,16)
    return np.hypot(dx,dy) < rad*(1-rag+2*rag*n)
def edges(mask):
    up=np.roll(mask,1,0); dn=np.roll(mask,-1,0); lf=np.roll(mask,1,1); rt=np.roll(mask,-1,1)
    return mask&~up, mask&~dn, mask&~lf, mask&~rt   # top,bottom,left,right inner edges
def walk(r,x,y,n,dx,dy,jx,jy):
    pts=[]
    for i in range(n):
        pts.append((int(round(y))%S,int(round(x))%S)); x+=dx+(r.random()-.5)*jx; y+=dy+(r.random()-.5)*jy
    return pts

WARM=(1.0,0.965,0.90); COOL=(0.97,0.99,1.03)

def plaster():
    r=R(11); M=new()
    lo=fbm(r,[2,4,8],[.5,.3,.2]); M*= (1+0.12*(lo-.5))[...,None]
    g=r.random((S,S)); M*=(1+0.05*(g-.5))[...,None]
    # trowel patches of old repainting: slightly lighter, cooler
    for cx,cy,rad in [(30,40,20),(96,100,16)]:
        m=blob(r,cx,cy,rad,0.3); M[m]*=np.array(COOL)*1.03
    # rain streaks: dirt running down from sills
    for i in range(14):
        x=r.integers(0,S); y=r.integers(0,S); L=r.integers(28,100); w=r.integers(1,5); s=0.06+0.07*r.random()
        xx=float(x)
        for j in range(L):
            f=1-j/L; xx+=(r.random()-.5)*0.25
            for k in range(w):
                if r.random()<0.35+0.65*f: mul(M,y+j,int(xx)+k,1-s*(0.4+0.6*f),WARM)
    # flaked patches: the darker arriccio under the skin, a shadow under the upper lip, light on the lower one
    for cx,cy,rad in [(108,60,4),(20,96,3)]:
        m=blob(r,cx,cy,rad,0.75); gg=r.random((S,S))
        M[m]*=np.array(WARM)*(0.80+0.08*gg[m])[:,None]
        t,b,l,rr=edges(m); M[t]*=0.80; out_b=np.roll(m,1,0)&~m; M[out_b]*=1.07
    # hairline cracks
    for (x,y,n,dx) in [(50,60,58,0.35),(118,10,40,-0.5)]:
        for (py,px) in walk(r,x,y,n,dx,1,1.2,0): mul(M,py,px,0.74); mul(M,py,px+1,1.06)
    return M

def stone():
    r=R(23); M=new(); rows=8; bh=16
    pit=r.random((S,S)); er=tnoise(r,6)
    for row in range(rows):
        lens=list(r.permutation([24,32,40,32])); x0=int(r.integers(0,S)); y0=row*bh
        for L in lens:
            sh=0.93+0.14*r.random(); t=[(1,1,1),(1.02,1.0,0.94),(0.985,0.99,1.0),(1.03,0.99,0.93)][r.integers(0,4)]
            ys=np.arange(y0,y0+bh)[:,None]; xs=np.arange(x0,x0+L)[None,:]
            grad=np.linspace(1.035,0.965,bh)[:,None]
            M[ys%S,xs%S]*=np.array(t)*sh*grad[...,None]
            # joints: bottom row and right column dark, the next pixel in lit
            M[(y0+bh-1)%S,xs%S]*=0.66; M[ys%S,(x0+L-1)%S]*=0.70
            M[y0%S,xs[:, :-1]%S]*=1.07; M[ys[1:-1]%S,x0%S]*=1.04
            # chipped corners
            for (cy,cx,sy,sx) in [(y0,x0,1,1),(y0+bh-2,x0,-1,1),(y0,x0+L-2,1,-1),(y0+bh-2,x0+L-2,-1,-1)]:
                if r.random()<0.4:
                    n=r.integers(2,4)
                    for a in range(n):
                        for b in range(n-a): mul(M,cy+a*sy,cx+b*sx,0.76)
            x0+=L
    # alveolar pitting of the calcarenite, in clusters; a light pixel under each pit
    m=pit < 0.012+0.16*np.clip(er-0.55,0,1)*2
    M[m]*=0.72; M[np.roll(m,1,0)&~m]*=1.06
    lo=fbm(r,[3,6],[.6,.4]); M*=(1+0.08*(lo-.5))[...,None]
    return M

def paint():
    r=R(37); M=new()
    lo=fbm(r,[2,4],[.6,.4]); M*=(1+0.035*(lo-.5))[...,None]
    y,x=np.mgrid[0:S,0:S]
    # dried scirocco rain: rings of dust where drops dried
    for i in range(10):
        cx,cy=r.integers(0,S,2); rad=1.5+2.5*r.random()
        d=np.hypot((x-cx+S/2)%S-S/2,(y-cy+S/2)%S-S/2)
        ring=(np.abs(d-rad)<0.6)&(r.random((S,S))<0.85); M[ring]*=np.array((1.04,1.037,1.02)); M[d<rad-0.6]*=0.985
    # a hand wiped across the dust
    for i in range(3):
        y0=r.integers(0,S); h=r.integers(3,6); x0=r.integers(0,S); L=r.integers(50,100)
        for j in range(L):
            yy=y0+int(3*np.sin(j/17)); 
            for k in range(h):
                if r.random()<0.8: mul(M,yy+k,x0+j,0.972)
    g=r.random((S,S)); M[g<0.02]*=1.045; M[g>0.996]*=0.86   # dust specks, stone chips
    for i in range(4):   # light scratches
        x0,y0=r.integers(0,S,2); sl=(r.random()-.5)*0.5; L=r.integers(14,40)
        for j in range(L):
            if r.random()<0.85: mul(M,int(y0+j*sl),x0+j,1.10)
    return M

def roof():
    r=R(41); M=new(); M*=np.array((0.985,0.995,1.02))
    lo=fbm(r,[2,4,8],[.5,.3,.2]); M*=(1+0.16*(lo-.5))[...,None]
    g=r.random((S,S)); M*=(1+0.11*(g-.5))[...,None]; M[g>0.965]*=1.13   # slate granules
    # rolls of membrane 32 texels wide, lapped: a dark lap line, a lit edge, bitumen squeezed out of it
    for s in range(4):
        y0=s*32; xs=np.arange(S)
        wob=(tnoise(r,8)[0]*2).astype(int)
        for xx in xs:
            mul(M,y0+wob[xx],xx,0.66); mul(M,y0+wob[xx]+1,xx,1.10)
            if r.random()<0.30:
                for k in range(r.integers(1,4)): mul(M,y0+wob[xx]-1-k,xx,0.80)
        xe=int(r.integers(0,S))
        for yy in range(y0+1,y0+32): mul(M,yy,xe,0.70); mul(M,yy,xe+1,1.08)
    # where puddles dried: a pale floor of dust, a darker rim
    for cx,cy,rad in [(36,50,13),(96,110,10),(100,20,7)]:
        m=blob(r,cx,cy,rad,0.35); inner=blob(R(cx),cx,cy,rad-2,0.35)&m
        M[m&~inner]*=0.88; M[inner]*=np.array((1.10,1.09,1.05))
    # a patch of newer tar torched on
    ys=np.arange(70,94)[:,None]; xs=np.arange(8,42)[None,:]; M[ys,xs]*=0.80
    M[70,8:42]*=1.15; M[70:94,8]*=1.12; M[93,8:42]*=0.8; M[70:94,41]*=0.8
    return M

def wood():
    r=R(53); M=new(); bw=16
    for b in range(8):
        x0=b*bw; sh=0.92+0.16*r.random(); M[:,x0:x0+bw]*=sh*np.array([(1,1,1),(1.03,1.0,0.95),(0.98,0.99,1.0)][r.integers(0,3)])
        for gl in range(4):   # grain
            x=x0+2+r.random()*(bw-4); k=0.88+0.06*r.random()
            for yy in range(S):
                x+=(r.random()-.5)*0.5; x=min(max(x,x0+2),x0+bw-2)
                if r.random()<0.9: mul(M,yy,int(x),k)
        M[:,x0]*=0.55; M[:,x0+1]*=1.09; M[:,x0+bw-1]*=0.9
        for ny in (10,74): mul(M,ny,x0+bw//2,0.5); mul(M,ny+1,x0+bw//2,1.15)   # nail heads
        # paint gone at the foot of some boards: bare, greyed wood
        if r.random()<0.6:
            h=int(r.integers(8,26)); y1=int(r.integers(0,S))
            for yy in range(h):
                for xx in range(x0+2,x0+bw-1):
                    if r.random()<1-yy/h*0.9: mul(M,y1-yy,xx,1.13,(1.0,1.0,1.06))
    for cx,cy in [(22,40),(90,96),(118,24)]:   # knots
        y,x=np.mgrid[0:S,0:S]; d=np.hypot((x-cx)*1.0,(y-cy)*0.55)
        M[d<2.2]*=0.6; M[(d>=2.2)&(d<3.4)]*=0.85; M[(d>=3.4)&(d<4.3)]*=1.05
    g=r.random((S,S)); M*=(1+0.04*(g-.5))[...,None]
    return M

def plastic():
    r=R(61); M=new()
    y,x=np.mgrid[0:S,0:S]; g=r.random((S,S))
    M*=(1+0.05*(tnoise(r,32)-.5))[...,None]                          # moulded grain, soft
    lo=fbm(r,[2,4],[.6,.4]); M*=(1+0.07*(lo-.5))[...,None]
    for cx,cy,rad in [(40,90,15),(100,30,12)]:                       # chalked by the sun
        m=blob(r,cx,cy,rad,0.4); M[m]*=np.array((1.05,1.055,1.07))
    for i in range(5):                                               # scuffs
        x0,y0=r.integers(0,S,2); sl=(r.random()-.5)*0.8; L=r.integers(8,22)
        for j in range(L): mul(M,int(y0+j*sl),x0+j,1.10); 
    return M

def asphalt():
    """the road of the photos, laid ALONG the street (the picture's x runs with the kerb): gritty grey tarmac, a utility trench re-laid darker down its length, a narrow
    cut across it, a long crack, a patch of alligator cracking, a filled pothole, the oil that drips down the middle of the lane. Matte, nothing shines"""
    r=R(173); M=new(); y,x=np.mgrid[0:S,0:S]; g=r.random((S,S)); g2=r.random((S,S))
    lo=fbm(r,[2,4,8],[.5,.3,.2]); M*=(1+0.12*(lo-.5))[...,None]
    c2=np.kron(r.random((S//2,S//2)),np.ones((2,2))); M*=(1+0.07*(c2-.5))[...,None]      # chunky 2-texel mottling
    def grit(M,sel=slice(None)):
        pass
    M*=(1+0.10*(g-.5))[...,None]; M[g<0.12]*=1.20; M[g<0.03]*=1.10; M[g>0.91]*=0.80          # aggregate: pale stones, dark pits
    # the trench along the road
    eT=84+(tnoise(r,8)[0]*2.5).astype(int); eB=104+(tnoise(r,8)[5]*2.5).astype(int)
    for xx in range(14,104):                                                 # (a length of it, ends inside the tile: the road's triangles do not all agree on the tile's place)
        if xx in (14,103): M[eT[xx]:eB[xx]+1,xx]*=0.70
        M[eT[xx]:eB[xx],xx]*=0.87*(1+0.06*(g2[eT[xx]:eB[xx],xx,None]-.5))
        M[eT[xx],xx]*=0.70; M[eB[xx],xx]*=0.70
        if g2[0,xx]<0.45: M[eT[xx]-1,xx]*=0.80
        if g2[1,xx]<0.45: M[(eB[xx]+1)%S,xx]*=0.80
    # a narrow cut across (a cable laid later), paler, its edges opened
    eL=40+(tnoise(r,8)[:,3]*1.6).astype(int)
    for yy in range(8,70):
        M[yy,eL[yy]:eL[yy]+7]*=np.array((1.06,1.06,1.04)); M[yy,eL[yy]]*=0.70; M[yy,eL[yy]+7]*=0.72
    # a long crack running with the road, meeting itself at the tile's edge
    yy=30.0
    for xx in range(S):
        yy+=(r.random()-.5)*1.7; yy+=(30-yy)*0.5*(xx/S)**4
        M[int(yy)%S,xx]*=0.66
        if r.random()<0.25: M[(int(yy)+1)%S,xx]*=0.78
    # alligator cracking where the base gave way
    pts=np.array([(r.integers(78,126),r.integers(36,72)) for _ in range(14)])
    d=np.sort(np.stack([np.hypot(x-px,y-py) for px,py in pts]),0); reg=blob(r,102,54,20,0.4)
    M[((d[1]-d[0])<0.75)&reg]*=0.68
    # a pothole filled with cold tar: dark, smooth, a crumbled pale rim
    m=blob(r,18,62,9,0.45); rim=blob(R(99),18,62,11.5,0.45)&~m
    M[rim&(g2>0.35)]*=1.12; M[m]=np.array((0.74,0.74,0.76))*(1+0.05*(g[m]-.5))[:,None]
    t,b,l,rr=edges(m); M[t]*=0.75
    # oil down the middle of the lane
    for i in range(9):
        cx=int(r.integers(0,S)); cy=64+int(r.integers(-5,6)); m=blob(R(i+7),cx,cy,2+3*r.random(),0.5); M[m]*=0.84
    M*=np.array((1.04,1.02,0.98))
    return M

def asphalt2():
    """the same road where nothing has happened to it: grit, a few hairline cracks, the odd drip of oil. The shader lays this on most of the road and lets the
    patched, cracked picture (asphalt) show through in patches, so its pothole and trench do not come round every 3.2 m"""
    r=R(173); M=new(); g=r.random((S,S))
    lo=fbm(r,[2,4,8],[.5,.3,.2]); M*=(1+0.12*(lo-.5))[...,None]
    c2=np.kron(r.random((S//2,S//2)),np.ones((2,2))); M*=(1+0.07*(c2-.5))[...,None]
    M*=(1+0.10*(g-.5))[...,None]; M[g<0.12]*=1.20; M[g<0.03]*=1.10; M[g>0.91]*=0.80
    r2=R(211)
    for (x0,y0,n) in [(10,40,50),(70,100,40)]:
        for (py,px) in walk(r2,x0,y0,n,1,(r2.random()-.5)*0.6,0,1.5):
            if r2.random()<0.8: M[py,px]*=0.74
    for i in range(4):
        m=blob(R(i+31),int(r2.integers(0,S)),int(r2.integers(0,S)),1.5+2*r2.random(),0.5); M[m]*=0.88
    M*=np.array((1.04,1.02,0.98))
    return M

def slabs(r,M,rows,lens_opts,joint=0.6):
    out=[]
    bh=S//rows
    for row in range(rows):
        x0=int(r.integers(0,S)); y0=row*bh; lens=list(r.permutation(lens_opts))
        for L in lens:
            out.append((x0,y0,L,bh))
            ys=np.arange(y0,y0+bh)[:,None]; xs=np.arange(x0,x0+L)[None,:]
            M[(y0+bh-1)%S,xs%S]*=joint; M[ys%S,(x0+L-1)%S]*=joint
            M[y0%S,xs[:,:-1]%S]*=1.08; M[ys[1:-1]%S,x0%S]*=1.05
            x0+=L
    return out

def balate():
    r=R(83); M=new(); M*=np.array((0.98,0.995,1.02))
    sl=slabs(r,M,4,[40,56,32],0.55)
    for (x0,y0,L,bh) in sl:
        sh=0.90+0.2*r.random(); t=[(1,1,1),(0.97,0.99,1.03),(1.02,1.01,0.98)][r.integers(0,3)]
        ys=np.arange(y0+1,y0+bh-1)[:,None]; xs=np.arange(x0+1,x0+L-1)[None,:]
        # polished by feet and tyres: brighter in the middle of the slab
        py=1-np.abs(np.linspace(-1,1,bh-2))[:,None]**3; px=1-np.abs(np.linspace(-1,1,L-2))[None,:]**4
        M[ys%S,xs%S]*=(np.array(t)*sh)*(0.95+0.09*py*px)[...,None]
        kind=r.random()
        if kind<0.35:    # chiselled anti-slip grooves, herringbone
            d=1 if r.random()<.5 else -1
            for yy in range(y0+3,y0+bh-3):
                for xx in range(x0+3,x0+L-3):
                    if (xx+d*yy)%5==0: mul(M,yy,xx,0.86); mul(M,yy,xx+1,1.04)
        # white calcite veins of the Billiemi stone
        for v in range(r.integers(1,4)):
            xx=x0+2+r.random()*(L-4); yy=y0+2.0; dx=(r.random()-.5)*2.4
            while yy<y0+bh-2 and x0+1<xx<x0+L-2:
                if r.random()<0.9: mul(M,int(yy),int(xx),1.22)
                xx+=dx+(r.random()-.5)*0.8; yy+=1
        for f in range(r.integers(2,7)):   # fossil flecks
            mul(M,y0+int(r.integers(3,bh-3)),x0+int(r.integers(3,L-3)),1.14)
        if r.random()<0.3:   # a broken corner filled with cement
            for a in range(6):
                for b in range(6-a): mul(M,y0+bh-2-a,x0+1+b,0.74)
    g=r.random((S,S)); M*=(1+0.045*(g-.5))[...,None]
    lo=fbm(r,[2,4],[.6,.4]); M*=(1+0.08*(lo-.5))[...,None]
    return M

def kerb():
    """the kerb stones, read along the kerb line (x: 2 m to the tile, two blocks) and across it (the upper half is the stone's top, from the pavement's side down to the
    road's edge; the lower half its face down to the gutter): long blocks of grey Billiemi, rough, their road edge worn and chipped, the face black with gutter grime and tyres"""
    r=R(197); M=new(); g=r.random((S,S)); g2=r.random((S,S))
    x0=0
    for L in (70,58):
        sh=0.94+0.12*r.random(); t=[(1,1,1),(0.98,0.99,1.02)][r.integers(0,2)]
        M[:,x0:x0+L]*=sh*np.array(t)
        M[:,x0+L-1]*=0.55; M[:,x0+L-2]*=0.85; M[:,x0]*=1.05                 # the joint between two stones
        for c in range(int(r.integers(2,5))):                                 # chips out of the road edge
            xa=x0+int(r.integers(3,L-8)); n=int(r.integers(2,6))
            for a in range(n):
                for b in range(n-a): M[63-a,(xa+b)%S]*=0.66; M[64+a,(xa+b)%S]*=0.72
        if r.random()<0.7:                                                    # a crack across a stone
            for (py,px) in walk(r,x0+int(r.integers(10,L-10)),0,S,(r.random()-.5)*0.4,1,0.9,0): M[py,px]*=0.68
        x0+=L
    M[0:2,:]*=0.70; M[2:5,:]*=np.where(g[2:5,:,None]<0.6,0.86,1.0)            # dirt packed against the pavement
    M[58:64,:]*=np.linspace(1.0,1.10,6)[:,None,None]                          # the arris rubbed pale
    M[64:,:]*=0.90                                                            # the face
    grime=np.clip((np.arange(64)[:,None]-14)/50+0.5*(tnoise(r,8)[64:]-.5),0,1)   # gutter grime climbing the face
    M[64:,:]*=(1-0.42*grime)[...,None]*np.array(WARM)**0.5
    for i in range(3):                                                        # tyres rubbed black along the edge
        xa=int(r.integers(0,S)); L=int(r.integers(14,40))
        for j in range(L):
            for k in range(int(r.integers(2,7))):
                if r.random()<0.75: M[60+k,(xa+j)%S]*=0.62
    M*=(1+0.12*(g-.5))[...,None]; M[g2<0.05]*=0.82; M[g2>0.95]*=1.12
    lo=fbm(r,[2,4,8],[.5,.3,.2]); M*=(1+0.12*(lo-.5))[...,None]
    M*=np.array((0.80,0.79,0.78))
    return M

def shutter():
    r=R(101); M=new()
    y,x=np.mgrid[0:S,0:S]
    prof=np.array([1.16,1.02,0.92,0.58]); M*=prof[y%4][...,None]      # louvres: lit lip, face, underside, the dark gap
    for leaf in (0,64):
        for (a,b) in [(leaf,leaf+5),(leaf+59,leaf+64)]:               # stiles
            M[:,a:b]=1.0; M[:,a]*=1.10; M[:,b-1]*=0.72
        M[:,leaf+63]*=0.6
    for (a,b) in [(0,6),(60,68),(122,128)]:                            # rails
        M[a:b,:]=1.0; M[a,:]*=1.10; M[b-1,:]*=0.70
        for leaf in (0,64): M[a:b,leaf]*=1.1; M[a:b,leaf+63]*=0.6
    # sun: the lower half bleached and chalky
    fade=np.clip((y-50)/70,0,1); g=r.random((S,S)); M*=(1+0.10*fade*(0.6+0.8*g))[...,None]
    # slats knocked askew
    for (yy,leaf) in [(28,0),(92,64),(100,64)]:
        M[yy:yy+4,leaf+5:leaf+59]=np.roll(M[yy:yy+4,leaf+5:leaf+59],2,0)
    # paint flaked off the slat ends: pale bare wood
    for i in range(26):
        leaf=(0,64)[r.integers(0,2)]; yy=int(r.integers(8,120)); xx=leaf+int(r.choice([6,7,8,54,55,56,int(r.integers(8,54))]))
        for j in range(r.integers(1,4)): mul(M,yy,xx+j,1.32,(1.05,1.0,0.86))
    # hinges, and the rust they weep
    for leaf in (0,64):
        for hy in (16,104):
            M[hy:hy+5,leaf+1:leaf+4]*=0.5
            for j in range(18):
                if r.random()<1-j/18: mul(M,hy+5+j,leaf+2,0.86,(1.08,0.93,0.8))
    M*=(1+0.035*(r.random((S,S))-.5))[...,None]
    return M

def paving():
    """the pavement of the photos: square cement slabs in straight rows, worn rough and matte, most of them whole; here and there one cracked across, one shattered,
    one with a corner gone, one replaced by a smear of cement. Stains and gum over the lot"""
    r=R(151); M=new(); T=32; y,x=np.mgrid[0:S,0:S]; g=r.random((S,S))
    kinds={(1,0):'crack',(3,1):'shatter',(0,2):'corner',(2,3):'cement',(3,3):'crack',(1,2):'dark'}
    for ty in range(4):
        for tx in range(4):
            y0,x0=ty*T,tx*T; k=kinds.get((tx,ty),''); sl=(slice(y0,y0+T),slice(x0,x0+T))
            sh=0.93+0.14*r.random(); t=[(1,1,1),(1.03,1.0,0.96),(0.97,0.99,1.01),(1.02,1.01,0.98)][r.integers(0,4)]
            if k=='dark': sh=0.84
            M[sl]*=sh*np.array(t)
            M[y0+1:y0+T-1,x0+1]*=0.95; M[y0+1,x0+1:x0+T-1]*=0.95                    # the worn arris
            if k=='crack':
                for (py,px) in walk(r,x0+int(r.integers(6,26)),y0+1,T-2,(r.random()-.5)*1.2,1,1.4,0):
                    if x0<px<x0+T-1: M[py,px]*=0.62
            if k=='shatter':
                pts=np.array([(x0+r.integers(3,T-3),y0+r.integers(3,T-3)) for _ in range(9)])
                d=np.sort(np.stack([np.hypot(x-px,y-py) for px,py in pts]),0); net=(d[1]-d[0])<0.8
                inside=(x>x0)&(x<x0+T-1)&(y>y0)&(y<y0+T-1); M[net&inside]*=0.62
                M[inside&(d[0]<3.2)&(g<0.5)]*=0.86
            if k=='corner':
                for a in range(11):
                    for b in range(11-a-int(r.integers(0,3))):
                        yy,xx=y0+T-2-a,x0+1+b; M[yy,xx]*=np.array((0.62,0.60,0.58))*(1.3 if g[yy,xx]>0.75 else 1.0)
            if k=='cement':
                M[sl]=1.10*np.array((1.0,0.99,0.97)); m=blob(r,x0+16,y0+16,19,0.25); 
            M[y0+T-1,x0:x0+T]*=0.68; M[y0:y0+T,x0+T-1]*=0.68                        # the joints
    M[127,32:96]*=0.85; M[40:100,63]*=0.85                                           # some joints packed with dirt, wider
    for cx,cy,rad,k in [(44,70,13,0.88),(112,20,9,0.86),(80,112,8,0.9)]:
        m=blob(r,cx,cy,rad,0.5); M[m]*=np.array(WARM)*k
    for i in range(12):
        cx,cy=r.integers(0,S,2); mul(M,cy,cx,0.6); mul(M,cy,cx+1,0.65)
    M*=(1+0.12*(g-.5))[...,None]; g2=r.random((S,S)); M[g2<0.05]*=0.82; M[g2>0.96]*=1.12   # rough: grit, pits, pale aggregate
    lo=fbm(r,[2,4,8],[.5,.3,.2]); M*=(1+0.12*(lo-.5))[...,None]
    M*=np.array((0.74,0.69,0.63))
    return M

def earth():
    """the empty lots of the outskirts: dry packed earth the colour of tufo, pebbles, straw of last spring's grass lying flat, clumps of weeds still green, a little litter.
    Unlike the others this is a COLOUR picture (the terrain shader lays it as it is): 128 is mid grey here too, so the tan is written at twice its value"""
    r=R(307); y,x=np.mgrid[0:S,0:S]; g=r.random((S,S))
    lo=fbm(r,[2,4,8],[.5,.3,.2]); mid=fbm(r,[8,16],[.6,.4])
    C=np.ones((S,S,3))*np.array((0.60,0.51,0.37))
    C*=(0.86+0.28*lo)[...,None]
    pale=mid>0.60; C[pale]=C[pale]*0.6+np.array((0.70,0.64,0.50))*0.4            # dusty pale patches
    dk=mid<0.36; C[dk]*=np.array((0.86,0.84,0.80))                               # damp darker earth
    C*=(1+0.16*(g-.5))[...,None]; C[g<0.035]*=0.72; C[g>0.955]=np.array((0.80,0.77,0.68))   # grit, pits, pebbles
    for i in range(7):                                                            # stones
        cx,cy=r.integers(0,S,2); m=blob(r,cx,cy,1.6+1.6*r.random(),0.3); C[m]=np.array((0.74,0.72,0.66))*(0.9+0.2*r.random()); C[np.roll(m,1,0)&~m]*=0.7
    for i in range(170):                                                          # straw: short pale strokes, mostly lying one way
        cx,cy=r.integers(0,S,2)
        if lo[cy,cx]<0.42: continue
        n=int(r.integers(3,8)); dx=0.5+0.5*r.random(); dy=-(0.4+0.6*r.random())*(1 if r.random()<0.8 else -1)
        col=np.array((0.80,0.71,0.42))*(0.8+0.3*r.random())
        for (py,px) in walk(r,cx,cy,n,dx,dy,0.3,0.3): C[py,px]=col
    for i in range(26):                                                           # weeds: green clumps with a shadow under them
        cx,cy=r.integers(0,S,2)
        if lo[cy,cx]<0.38 and r.random()<0.8: continue
        rad=1.6+5.2*r.random()**2; m=blob(R(400+i),cx,cy,rad,0.9)|blob(R(500+i),cx+int(rad*0.8),cy-int(rad*0.5),rad*0.7,0.9)
        for b in range(int(rad*3)):
            for (py,px) in walk(r,cx+(r.random()-.5)*rad*1.6,cy+(r.random()-.5)*rad*1.2,int(r.integers(2,5)),(r.random()-.5)*1.6,-1,0.3,0): m[py,px]=True
        sh=np.roll(np.roll(m,2,0),1,1)&~m
        C[sh]*=0.66
        gcol=np.array((0.30,0.40,0.16)) if r.random()<0.7 else np.array((0.42,0.44,0.18))
        C[m]=gcol*(0.8+0.5*g[m])[...,None]
        hi=m&(g>0.72); C[hi]=np.array((0.50,0.58,0.24)); lo2=m&(g<0.2); C[lo2]=np.array((0.18,0.26,0.11))
    for i in range(60):                                                           # single blades away from the clumps
        cx,cy=r.integers(0,S,2); col=np.array((0.36,0.45,0.18))
        for (py,px) in walk(r,cx,cy,int(r.integers(2,4)),(r.random()-.5),-1,0.4,0): C[py,px]=col
    for (cx,cy,col) in [(22,90,(0.92,0.92,0.90)),(97,31,(0.30,0.45,0.75)),(70,118,(0.90,0.88,0.80))]:   # litter
        C[cy%S,cx%S]=col; C[cy%S,(cx+1)%S]=col; C[(cy+1)%S,cx%S]=np.array(col)*0.8
    return C*2.0

BAYER=np.array([[0,8,2,10],[12,4,14,6],[3,11,1,9],[15,7,13,5]])/16-0.47
def quant(M,n=16,dith=0.045):
    """16 colours a texture, as a PS1 CLUT, with an ordered dither between them"""
    y,x=np.mgrid[0:S,0:S]; d=BAYER[y%4,x%4][...,None]
    A=np.clip((M+d*dith)*128,0,255).astype(np.uint8)
    im=Image.fromarray(A).quantize(n,method=Image.Quantize.MEDIANCUT,dither=Image.Dither.NONE).convert('RGB')
    return im
TEX={'plaster':plaster,'stone':stone,'paint':paint,'roof':roof,'wood':wood,'plastic':plastic,'asphalt':asphalt,'balate':balate,'kerb':kerb,'shutter':shutter,'paving':paving,'asphalt2':asphalt2,'earth':earth}
if __name__=='__main__':
    out=sys.argv[1]; os.makedirs(out,exist_ok=True)
    for k,f in TEX.items(): quant(f(),16,0.0 if k in ('paint','plastic') else 0.03).save(f'{out}/{k}.png'); print(k)
