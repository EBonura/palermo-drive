# The wild plants of Palermo's empty lots as 2D sprites (billboards, src/props/props.js): six cells of 256 x 256 in one strip.
# Painted like the leaf cards of the trees (src/props/tree-detail.js leafAtlas): plain pointed leaves and strokes with soft edges, no outlines, the leaves behind darker than the
# ones in front so a single card has depth, a lighter midrib, the muted greens of the trees. Every leaf, pad and stalk is placed (back to front), from photographs:
# the cane brakes (Arundo donax) of the roadsides, prickly pear with its fruit on the rims of the pads, bramble mounds, last year's wild fennel, mallow, a tuft of dry oat grass.
# python3 sprites.py out.png
import math, sys, random
from PIL import Image, ImageDraw, ImageFilter
import numpy as np
C=128; K=4; OUTPX=256           # drawn in 128 units on a 512 canvas, kept at 256
class D:
    def __init__(s,im): s.d=ImageDraw.Draw(im)
    def _p(s,P): return [(x*K,y*K) for x,y in P]
    def polygon(s,P,fill=None): s.d.polygon(s._p(P),fill=fill)
    def line(s,P,fill=None,width=1):
        if P and not isinstance(P[0],(tuple,list)): P=list(zip(P[0::2],P[1::2]))
        s.d.line(s._p(P),fill=fill,width=max(1,int(round(width*K))),joint='curve')
    def ellipse(s,b,fill=None): s.d.ellipse([v*K for v in b],fill=fill)
    def dot(s,x,y,r,fill): s.d.ellipse([(x-r)*K,(y-r)*K,(x+r)*K,(y+r)*K],fill=fill)
def new(): im=Image.new('RGBA',(C*K,C*K),(0,0,0,0)); return im, D(im)
def tone(c,k): return tuple(max(0,min(255,int(v*k))) for v in c)
def mix(a,b,t): return tuple(int(a[i]+(b[i]-a[i])*t) for i in range(3))
DEPTH=(0.56,0.76,0.96)          # back, middle, front: as the trees' leaf cards
def curve(x,y,ang,L,bend=0.0,n=14):
    pts=[(x,y)]
    for i in range(n):
        a=ang+bend*((i+0.5)/n); x+=math.sin(a)*L/n; y-=math.cos(a)*L/n; pts.append((x,y))
    return pts
def ribbon(pts,w):
    Lp=[];Rp=[];n=len(pts)-1
    for i,(x,y) in enumerate(pts):
        x0,y0=pts[max(0,i-1)]; x1,y1=pts[min(n,i+1)]; dx,dy=x1-x0,y1-y0; l=math.hypot(dx,dy) or 1; nx,ny=-dy/l,dx/l; h=w(i/n)
        Lp.append((x+nx*h,y+ny*h)); Rp.append((x-nx*h,y-ny*h))
    return Lp,Rp
def stroke(d,pts,w0,w1,col):
    Lp,Rp=ribbon(pts,lambda t:(w0+(w1-w0)*t)/2); d.polygon(Lp+Rp[::-1],fill=col)
def leaf(d,x,y,ang,L,W,col,bend=0.0,rib=True,shade=0.86):
    """a pointed leaf in one colour, its under half a little darker, the midrib catching the light"""
    pts=curve(x,y,ang,L,bend); prof=lambda t:W/2*math.sin(math.pi*min(1,t*0.9+0.08))**0.8*(1-t*0.25)
    Lp,Rp=ribbon(pts,prof); d.polygon(Lp+Rp[::-1],fill=col)
    sa=sum(p[1]+0.4*p[0] for p in Lp); sb=sum(p[1]+0.4*p[0] for p in Rp)
    d.polygon((Lp if sa>sb else Rp)+pts[::-1],fill=tone(col,shade))
    if rib: d.line(pts[1:-2],fill=tone(col,1.16),width=0.35)
    return pts[-1]
def blob(d,cx,cy,rx,ry,rot,col,taper=0.0,n=40):
    a=math.radians(rot); P=[]
    for i in range(n):
        t=i/n*2*math.pi; u=math.cos(t)*rx; v=math.sin(t)*ry; u*=1-taper*max(0,v/ry)
        P.append((cx+u*math.cos(a)-v*math.sin(a),cy+u*math.sin(a)+v*math.cos(a)))
    d.polygon(P,fill=col); return P
def finish(im):
    """down to 256 with soft edges; the colour is spread under the transparent part so no dark or pale fringe shows where the edge is filtered"""
    a=np.asarray(im).astype(float)/255; pm=a.copy(); pm[...,:3]*=a[...,3:]
    small=np.asarray(Image.fromarray((pm*255).astype(np.uint8),'RGBA').resize((OUTPX,OUTPX),Image.BOX)).astype(float)/255
    al=small[...,3:]; rgb=np.where(al>0.004,small[...,:3]/np.maximum(al,0.004),0)
    cov=(al>0.5).astype(float); acc=rgb*cov; w=cov.copy()
    for r in (2,4,8,16,32):
        A=np.asarray(Image.fromarray((np.clip(acc,0,1)*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(float)/255
        Wt=np.asarray(Image.fromarray((np.clip(w[...,0],0,1)*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(r))).astype(float)/255
        fill=A/np.maximum(Wt[...,None],1e-3); m=(w[...,0]<0.01)&(Wt>0.02); acc[m]=fill[m]; w[m]=1
    out=np.dstack([np.where(al>0.5,rgb,acc),al[...,0]])
    return Image.fromarray((np.clip(out,0,1)*255).astype(np.uint8),'RGBA')
R=math.radians

def cane(v=0):
    im,d=new(); rnd=random.Random(3+v*7)
    LEAF=(128,156,96); STALK=(176,174,96); DRY=(196,176,116); PLUME=(222,210,182)
    back=[(-9,-24,92,0),(-3,-11,106,1),(3,4,112,0),(9,19,98,1),(14,31,78,0),(-14,-33,74,0)]
    mid=[(-6,-17,100,1),(4,11,104,1),(-11,-27,70,0),(11,30,66,0)]
    front=[(-1,-4,88,0),(8,22,84,0),(1,2,60,0),(-5,-14,64,0)]
    if v==1:   # a young stand: fewer canes, all green, leaning one way, no plumes yet
        LEAF=(116,160,90); DRY=LEAF
        back=[(-6,-8,96,0),(2,10,108,0),(8,24,90,0)]; mid=[(-3,2,100,0),(5,18,82,0),(-9,-16,70,0)]; front=[(0,8,76,0),(6,30,58,0),(-4,-6,56,0)]
    if v==2:   # an old dry stand, mostly straw, many plumes
        LEAF=(170,166,104); STALK=(190,176,110)
        back=[(-10,-20,100,1),(-2,-6,114,1),(6,10,108,1),(12,26,92,0)]; mid=[(-7,-14,96,1),(3,6,100,0),(10,20,84,1)]; front=[(-3,-9,80,0),(5,14,74,0),(0,0,64,0)]
    for layer,stalks in enumerate((back,mid,front)):
        dk=DEPTH[layer]
        for k,(x0,deg,L,pl) in enumerate(stalks):
            a=R(deg*0.8); pts=curve(64+x0,126,a,L,a*0.35,20)
            stroke(d,pts,3.0,1.6,tone(STALK,dk))
            for i in range(3,len(pts)-1,3): d.line([pts[i][0]-1.4,pts[i][1],pts[i][0]+1.4,pts[i][1]],fill=tone(STALK,dk*0.78),width=0.5)
            side=1 if k%2 else -1
            for i in range(5,len(pts)-1,2):
                t=i/(len(pts)-1); side=-side; lx,ly=pts[i]
                col=tone(DRY if (t<0.36 and layer>0) else LEAF,dk*rnd.uniform(0.92,1.08))
                leaf(d,lx,ly,a+side*R(48+rnd.uniform(-8,8)),(26-10*t)+rnd.uniform(-3,3),5.0,col,bend=side*R(70+rnd.uniform(-10,20)))
            if pl:
                tx,ty=pts[-1]; pp=curve(tx,ty,a+R(8),17,R(25)); Lp,Rp=ribbon(pp,lambda t:3.2*math.sin(math.pi*min(1,t+0.12))**0.6)
                d.polygon(Lp+Rp[::-1],fill=tone(PLUME,dk+0.06)); d.line([(p[0]+1.2,p[1]+0.8) for p in pp[3:-3]],fill=tone(PLUME,dk*0.86),width=0.8)
            else: leaf(d,pts[-1][0],pts[-1][1],a,16,4.2,tone(LEAF,dk),bend=R(deg)*0.8)
    return finish(im)

def pear(v=0):
    im,d=new()
    PAD=(118,150,104); OLD=(138,132,90); FR=[(186,70,58),(206,150,60),(160,70,116)]
    def pad(cx,cy,rx,ry,rot,dk,base=PAD,fruit=()):
        col=tone(base,dk); a=R(rot)
        blob(d,cx,cy,rx,ry,rot,tone(col,0.72),0.35)                          # the shaded rim (lower right)
        blob(d,cx-1.3,cy-1.5,rx-1.3,ry-1.5,rot,col,0.35)
        blob(d,cx-3.2,cy-3.8,rx*0.52,ry*0.56,rot,tone(col,1.12),0.3)         # where the light lies
        for iu in range(-2,3):
            for iv in range(-3,4):
                u=iu*rx*0.42+(iv%2)*rx*0.21; v=iv*ry*0.27
                if (u/(rx-3))**2+(v/(ry-3))**2<1: d.dot(cx+u*math.cos(a)-v*math.sin(a),cy+u*math.sin(a)+v*math.cos(a),0.45,tone(col,0.74))
        for (ang,fi) in fruit:
            t=R(ang)+a; fx=cx+math.sin(t)*(rx+1.6); fy=cy-math.cos(t)*(ry+2.0); fc=tone(FR[fi],dk+0.04)
            blob(d,fx,fy,2.5,3.8,math.degrees(t),tone(fc,0.74)); blob(d,fx-0.5,fy-0.5,1.9,3.1,math.degrees(t),fc); d.dot(fx-0.9,fy-1.1,0.6,tone(fc,1.25))
    if v==1:   # a younger plant, lopsided, in flower (yellow) instead of fruit
        FR[0]=FR[1]=FR[2]=(226,196,70)
        pad(60,110,12,15,-6,0.7,mix(OLD,PAD,0.4)); pad(42,90,12,16,-34,0.72); pad(74,88,13,17,16,0.8)
        pad(26,68,11,15,-26,0.84,fruit=[(-20,0),(14,0)]); pad(52,66,11,15,2,0.9); pad(92,64,12,16,34,0.86,fruit=[(10,0)])
        pad(70,58,11,15,-10,0.96); pad(60,36,10,13,-4,1.0,fruit=[(-24,0),(4,0),(30,0)]); pad(108,42,9,12,30,0.94,fruit=[(0,0)]); pad(86,30,9,12,12,1.0,fruit=[(-14,0),(20,0)])
        return finish(im)
    pad(64,110,12,15,0,0.7,OLD)
    pad(44,92,13,17,-32,0.66,mix(OLD,PAD,0.5)); pad(84,92,13,17,30,0.66); pad(64,84,13,17,-2,0.8)
    pad(27,70,12,16,-30,0.8,fruit=[(-30,0),(5,1)]); pad(101,70,12,16,32,0.8,fruit=[(28,0),(-8,2)])
    pad(48,60,12,16,-8,0.9); pad(80,60,12,16,10,0.9)
    pad(18,46,10,13,-20,0.9,fruit=[(-40,2),(-8,0),(28,0)]); pad(108,46,10,13,24,0.9,fruit=[(-10,1),(24,0),(52,2)])
    pad(40,36,11,14,-10,0.98,fruit=[(-34,1),(-2,0),(30,2)]); pad(86,36,11,14,12,0.98,fruit=[(-30,0),(0,0),(32,1)])
    pad(62,40,10,13,4,1.0,fruit=[(-20,0),(18,1)])
    return finish(im)

def bush(v=0):
    im,d=new(); rnd=random.Random(11+v)
    G=(92,124,62); CANE=(120,96,70)
    clumps=[(64,58,15),(48,70,16),(80,70,16),(34,90,17),(64,86,20),(94,90,17),(22,108,13),(46,108,18),(72,110,19),(98,108,16),(112,112,10)]
    if v==1: G=(84,112,66); clumps=[(40,84,15),(66,78,17),(92,86,15),(20,104,13),(44,104,17),(70,102,19),(96,106,16),(114,112,10)]   # lentisk: a low wide dark mound
    for (cx,cy,r) in clumps: d.dot(cx,cy,r*0.93,tone(G,0.36))                # the dark inside of the mound
    def arch(x,y,deg,L,bend,dk):
        pts=curve(x,y,R(deg),L,R(bend),12); stroke(d,pts,1.8,1.0,tone(CANE,dk))
        for i in range(2,len(pts),2):
            px,py=pts[i]
            for s in (-1,1): leaf(d,px,py,R(deg)+R(bend)*i/12+s*R(65),7.5,4.0,tone(G,dk*rnd.uniform(0.9,1.1)))
        leaf(d,pts[-1][0],pts[-1][1],R(deg+bend),8,4.2,tone(G,dk))
    if v==0: arch(46,62,-38,34,-70,0.7); arch(84,60,35,36,75,0.7); arch(66,52,6,26,50,0.8)
    for layer in range(3):                                                  # small oval leaves in sprays, three depths, lighter towards the upper left of each clump
        for (cx,cy,r) in clumps:
            for i in range(int(r*r/(9,7,8)[layer])):
                t=rnd.uniform(0,2*math.pi); q=rnd.uniform(0,1)**0.5*r*1.02; x=cx+math.cos(t)*q; y=cy+math.sin(t)*q
                lit=-((x-cx)*0.7+(y-cy))/r                                  # +1 top left .. -1 bottom right
                if layer==2 and lit<-0.15: continue                         # the front, sunlit leaves only on the lit side
                if layer==0 and lit>0.6: continue
                k=DEPTH[layer]*(1+0.10*lit)*rnd.uniform(0.92,1.08)
                leaf(d,x,y,rnd.uniform(-math.pi,math.pi),rnd.uniform(5.5,8),3.6,tone(G,k),shade=0.9)
    if v==1:
        for (x,y) in [(36,82),(60,74),(74,92),(96,84),(48,100),(88,104),(24,104),(66,84)]:
            for k in range(4): d.dot(x+(k%2)*1.6,y+(k//2)*1.6,0.9,(150,48,44) if k else (196,84,66))   # its red berries
        return finish(im)
    for (x,y) in [(40,66),(74,80),(96,96),(30,100),(58,104),(84,64)]:        # bramble flowers, small and pale
        for k in range(5): t=k/5*2*math.pi; d.dot(x+math.cos(t)*1.1,y+math.sin(t)*1.1,0.8,(226,212,214))
        d.dot(x,y,0.5,(196,170,120))
    return finish(im)

def fennel(v=0):
    im,d=new()
    ST=(176,156,100); UM=(170,138,66); GR=(104,138,72)
    if v==1: ST=(128,158,84); UM=(222,200,70)   # in flower: green stalks, yellow umbels
    def umbel(x,y,ang,r,dk):
        for k in range(-4,5):
            t=ang+R(k*17); ex=x+math.sin(t)*r*(1-abs(k)*0.035); ey=y-math.cos(t)*r*(1-abs(k)*0.035); d.line([x,y,ex,ey],fill=tone(ST,dk*0.9),width=0.4)
            for j in range(5):                                              # each ray ends in its own little umbel: a few seeds
                tt=t+R((j-2)*24); d.dot(ex+math.sin(tt)*1.9,ey-math.cos(tt)*1.9,0.75,tone(UM,dk*(1.08 if j<2 else 0.9)))
    def stalk(x0,deg,L,branches,dk):
        a=R(deg); pts=curve(64+x0,126,a,L,a*0.25,20); stroke(d,pts,2.6,1.2,tone(ST,dk))
        d.line([(p[0]-0.5,p[1]) for p in pts[1:-1]],fill=tone(ST,dk*1.14),width=0.4)
        for i in range(4,len(pts)-1,4): d.line([pts[i][0]-1.3,pts[i][1],pts[i][0]+1.3,pts[i][1]],fill=tone(ST,dk*0.76),width=0.45)
        for (t,side,bl) in branches:
            i=int(t*(len(pts)-1)); bx,by=pts[i]; ba=a+side*R(34); bp=curve(bx,by,ba,bl,-side*R(14),8); stroke(d,bp,1.6,0.9,tone(ST,dk)); umbel(bp[-1][0],bp[-1][1],ba-side*R(14),8.5,dk)
        umbel(pts[-1][0],pts[-1][1],a*1.25,10.5,dk)
    for li,(x,deg,L) in enumerate([(-16,-62,26),(18,66,24),(-10,-40,34),(12,48,30),(-4,-18,30),(6,24,32),(0,2,38)]):   # this year's green at the foot, in threads
        dk=DEPTH[min(2,li//3)]; p=curve(64+x*0.5,126,R(deg),L,R(deg)*0.5,10); stroke(d,p,1.3,0.7,tone(GR,dk))
        for i in range(2,len(p),1):
            for s in (-1,1): d.line([p[i][0],p[i][1],p[i][0]+math.sin(R(deg)+s*1.0)*6,p[i][1]-math.cos(R(deg)+s*1.0)*6],fill=tone(GR,dk*(1.08 if s<0 else 0.9)),width=0.4)
    if v==1:
        stalk(-10,-28,64,[(0.6,-1,16)],DEPTH[0]); stalk(8,22,80,[(0.55,1,20),(0.78,-1,14)],DEPTH[1]); stalk(-2,-8,96,[(0.5,-1,22),(0.7,1,20)],DEPTH[2]); stalk(3,6,58,[(0.6,1,14)],DEPTH[2])
        return finish(im)
    stalk(10,30,70,[(0.6,1,18)],DEPTH[0])
    stalk(-6,-20,86,[(0.55,-1,22),(0.75,1,18)],DEPTH[1])
    stalk(5,15,94,[(0.5,1,24),(0.7,-1,18)],DEPTH[1]+0.08)
    stalk(-1,-4,112,[(0.52,-1,26),(0.66,1,24),(0.82,-1,16)],DEPTH[2])
    return finish(im)

def mallow(v=0):
    im,d=new(); rnd=random.Random(5+v)
    G=(104,140,72); FL=(196,128,178)
    def lf(cx,cy,r,rot,dk):
        col=tone(G,dk*rnd.uniform(0.95,1.05)); P=[]
        for i in range(56):
            t=i/56*2*math.pi; rr=r*(1+0.09*math.cos(7*(t-R(rot))))
            if abs(((t-R(rot)-math.pi/2+math.pi)%(2*math.pi))-math.pi)<0.22: rr*=0.55
            P.append((cx+math.cos(t)*rr,cy+math.sin(t)*rr))
        d.polygon(P,fill=tone(col,0.78))
        d.polygon([(cx+(x-cx)*0.88-0.9,cy+(y-cy)*0.88-1.1) for x,y in P],fill=col)
        nx,ny=cx+math.cos(R(rot)+math.pi/2)*r*0.45,cy+math.sin(R(rot)+math.pi/2)*r*0.45
        for k in range(-3,4):
            t=R(rot)-math.pi/2+k*R(38); d.line([nx,ny,cx+math.cos(t)*r*0.8,cy+math.sin(t)*r*0.8],fill=tone(col,1.15),width=0.35)
    def flower(x,y,dk):
        c=tone(FL,dk)
        for k in range(5): t=k/5*2*math.pi-math.pi/2; d.dot(x+math.cos(t)*2.2,y+math.sin(t)*2.2,1.7,c if k not in (1,2) else tone(c,0.82))
        for k in range(5): t=k/5*2*math.pi-math.pi/2; d.line([x,y,x+math.cos(t)*2.8,y+math.sin(t)*2.8],fill=tone(c,0.72),width=0.3)
        d.dot(x,y,0.7,(236,222,190))
    if v==1:   # a taller, leaning plant with pale flowers up the stems
        G=(112,146,80); FL=(226,196,214)
        for (x0,deg,L) in [(-6,-22,78),(2,4,92),(8,26,70)]: stroke(d,curve(64+x0,126,R(deg),L,R(deg)*0.3),2.2,1.2,tone((112,130,74),0.62))
        for (cx,cy,r,rot) in [(40,58,10,-25),(70,40,10,5),(92,66,10,28)]: lf(cx,cy,r,rot,DEPTH[0])
        for (cx,cy,r,rot) in [(50,76,12,-14),(74,62,12,8),(88,86,11,24),(34,84,10,-30)]: lf(cx,cy,r,rot,DEPTH[1])
        for (x,y) in [(44,48),(68,30),(62,52),(84,54)]: flower(x,y,0.9)
        for (cx,cy,r,rot) in [(44,104,13,-16),(68,96,13,2),(90,108,12,20),(24,112,9,-34)]: lf(cx,cy,r,rot,DEPTH[2])
        for (x,y) in [(58,84),(78,78),(36,96)]: flower(x,y,1.0)
        return finish(im)
    for (x0,deg,L) in [(-8,-30,58),(0,-6,66),(8,22,60),(-14,-52,44),(14,48,46)]: stroke(d,curve(64+x0,126,R(deg),L,R(deg)*0.3),2.0,1.2,tone((112,130,74),0.6))
    for (cx,cy,r,rot) in [(64,62,12,0),(44,72,12,-20),(84,72,12,20)]: lf(cx,cy,r,rot,DEPTH[0])
    for (cx,cy,r,rot) in [(26,90,12,-30),(50,88,13,-8),(76,88,13,10),(100,92,12,30)]: lf(cx,cy,r,rot,DEPTH[1])
    for (x,y) in [(56,74),(92,82),(60,54)]: flower(x,y,0.84)
    for (cx,cy,r,rot) in [(14,110,10,-35),(38,108,13,-12),(64,108,14,0),(90,108,13,14),(112,112,10,35)]: lf(cx,cy,r,rot,DEPTH[2])
    for (x,y) in [(34,98),(72,98),(104,104)]: flower(x,y,1.0)
    return finish(im)

def grass(v=0):
    im,d=new()
    S=(206,184,116); GR=(112,140,72)
    def blade(x0,deg,L,dk,w=3.4,head=False):
        a=R(deg); pts=curve(64+x0,126,a,L,a*0.9,16); n=len(pts); col=tone(S,dk)
        stroke(d,pts,w,0.8,col); Lp,Rp=ribbon(pts,lambda t:(w+(0.8-w)*t)/2*0.8)
        d.line((Rp if deg<0 else Lp)[:-2],fill=tone(col,0.8),width=0.5)
        if head:
            s=1 if deg>=0 else -1
            for i in (n-2,n-4,n-6,n-8):
                x,y=pts[i]; d.line([x,y,x+s*3,y+3],fill=tone(col,0.9),width=0.35); d.polygon([(x+s*3,y+2),(x+s*5.4,y+5),(x+s*3.4,y+9.5),(x+s*1.4,y+5)],fill=tone(col,1.1))
    if v==1:   # still half green, shorter, blown to one side, no seed yet
        S=(150,160,92)
        for (x0,deg,L) in [(-9,-34,40),(-6,-20,56),(-3,-6,66),(0,8,72),(3,22,70),(6,36,60),(9,50,46),(11,62,34)]: blade(x0,deg,L,DEPTH[0]+0.06)
        for (x0,deg,L) in [(-7,-26,34),(-4,-10,48),(-1,4,58),(2,18,60),(5,32,52),(8,46,40)]: blade(x0,deg,L,DEPTH[1]+0.06)
        for (x0,deg,L) in [(-3,-4,36),(1,14,42),(5,30,34)]: blade(x0,deg,L,1.04,w=2.8)
        return finish(im)
    if v==2:   # a tall thin stand of oats gone to seed
        for (x0,deg,L) in [(-6,-16,96),(-2,-5,110),(2,7,104),(6,18,90)]: blade(x0,deg,L,DEPTH[0]+0.08,head=True)
        for (x0,deg,L) in [(-8,-30,60),(-4,-11,84),(0,1,92),(4,13,80),(8,28,62)]: blade(x0,deg,L,DEPTH[1]+0.08,head=abs(deg)<14)
        for (x0,deg,L) in [(-3,-8,50),(2,9,56)]: blade(x0,deg,L,1.04,w=2.8)
        return finish(im)
    for (x0,deg,L) in [(-12,-50,50),(-10,-40,66),(-7,-29,80),(-4,-18,92),(-1,-7,100),(2,5,98),(5,16,90),(8,27,78),(10,38,64),(12,49,48)]: blade(x0,deg,L,DEPTH[0]+0.06,head=abs(deg)<20)
    for (x0,deg,L) in [(-10,-56,34),(-8,-45,46),(-6,-34,60),(-3,-23,72),(-1,-12,70),(1,0,80),(3,11,76),(5,22,66),(7,33,56),(9,44,42),(11,55,32)]: blade(x0,deg,L,DEPTH[1]+0.06,head=deg in (-23,22,0))
    for (x0,deg,L) in [(-5,-26,40),(-2,-8,50),(2,9,46),(6,28,38)]: blade(x0,deg,L,1.04,w=2.8)
    for (x0,deg,L) in [(-7,-40,22),(-3,-14,30),(3,12,28),(8,38,20)]: leaf(d,64+x0,126,R(deg),L,3.2,tone(GR,0.9),bend=R(deg)*0.8)
    return finish(im)

def thistle():   # cardoon (carduni): grey spiny leaves arching from the foot, stiff stalks with purple heads
    im,d=new(); rnd=random.Random(21)
    G=(140,156,128); ST=(150,150,112); HEAD=(150,96,170)
    def spiny(x,y,deg,L,dk,bend):
        a=R(deg); pts=curve(x,y,a,L,R(bend),14); col=tone(G,dk); stroke(d,pts,2.2,0.6,tone(col,1.1))
        for i in range(2,len(pts)-1):                                        # the lobes: short pointed leaflets both sides, smaller to the tip
            t=i/len(pts); l=(7.5-4*t)
            for sgn in (-1,1): leaf(d,pts[i][0],pts[i][1],a+R(bend)*t+sgn*R(62),l,2.6,tone(col,1.0 if sgn<0 else 0.86),rib=False)
    def head(x,y,dk):
        d.dot(x,y+1.5,3.4,tone((120,132,96),dk))                             # the scaly cup
        for k in range(-4,5): d.line([x,y,x+math.sin(R(k*16))*5.2,y-math.cos(R(k*16))*5.2],fill=tone(HEAD,dk*(1.1 if k<0 else 0.9)),width=0.9)
    for (deg,L,bend,dk) in [(-70,44,-50,DEPTH[0]),(68,42,52,DEPTH[0]),(-44,50,-40,DEPTH[1]),(40,52,44,DEPTH[1]),(-16,40,-20,DEPTH[1])]: spiny(64,124,deg,L,dk,bend)
    for (x0,deg,L,dk) in [(-4,-12,84,DEPTH[1]),(4,10,96,DEPTH[2]),(1,26,66,DEPTH[1])]:
        pts=curve(64+x0,124,R(deg),L,R(deg)*0.2,12); stroke(d,pts,2.4,1.4,tone(ST,dk))
        for i in (4,7,10): leaf(d,pts[i][0],pts[i][1],R(deg)+(1 if i%2 else -1)*R(60),9,3,tone(G,dk),rib=False)
        head(pts[-1][0],pts[-1][1],dk+0.06)
    for (deg,L,bend) in [(-56,34,-46),(54,36,48),(-26,38,-30),(22,36,30)]: spiny(64,126,deg,L,DEPTH[2],bend)
    return finish(im)

def agave():     # a century plant: a rosette of thick grey-blue blades with a spine at the tip, some bent over
    im,d=new()
    G=(128,156,144); EDGE=(206,208,170)
    def blade(deg,L,dk,bend=0.0,w=11):
        a=R(deg); pts=curve(64,122,a,L,R(bend),14); col=tone(G,dk); prof=lambda t:w/2*(0.75+0.25*math.sin(math.pi*t))*(1-t)**0.6+0.2
        Lp,Rp=ribbon(pts,prof); d.polygon(Lp+Rp[::-1],fill=col)
        sa=sum(p[1]+0.4*p[0] for p in Lp); sb=sum(p[1]+0.4*p[0] for p in Rp); d.polygon((Lp if sa>sb else Rp)+pts[::-1],fill=tone(col,0.8))
        d.line((Rp if sa>sb else Lp)[1:-1],fill=tone(EDGE,dk),width=0.4)       # the pale toothed edge
        d.dot(pts[-1][0],pts[-1][1],0.7,tone((90,60,40),dk+0.1))
    for (deg,L,bend) in [(-78,50,-20),(78,52,22),(-58,60,-12),(60,58,10),(-36,68,-6),(38,66,8),(0,70,0)]: blade(deg,L,DEPTH[0])
    for (deg,L,bend) in [(-68,44,-34),(66,46,36),(-46,56,-8),(48,54,10),(-22,62,-4),(20,64,4)]: blade(deg,L,DEPTH[1])
    for (deg,L,bend) in [(-54,36,-60),(52,38,64),(-30,46,-10),(28,48,12),(-8,52,-2),(8,50,2)]: blade(deg,L,DEPTH[2],w=12)
    return finish(im)

def daisies():   # the yellow of the lots in spring: crown daisy and wood sorrel in a low drift
    im,d=new(); rnd=random.Random(31)
    G=(112,148,74); Y=(232,204,60); W=(238,232,212)
    stems=[]
    for layer in range(3):
        for i in range((9,10,8)[layer]):
            x0=rnd.uniform(-22,22); deg=x0*1.6+rnd.uniform(-10,10); L=rnd.uniform(30,62)-layer*6; dk=DEPTH[layer]
            pts=curve(64+x0,126,R(deg),L,R(deg)*0.3,10); stroke(d,pts,1.2,0.7,tone(G,dk*0.9))
            for j in range(2,9,2): leaf(d,pts[j][0],pts[j][1],R(deg)+(1 if (i+j)%4<2 else -1)*R(55),rnd.uniform(7,11),3.2,tone(G,dk*rnd.uniform(0.92,1.08)))
            stems.append((pts[-1],dk,i))
        for (p,dk,i) in stems[-(9,10,8)[layer]:]:
            c=W if i%4==0 else Y; x,y=p
            for k in range(9): t=k/9*2*math.pi; d.dot(x+math.cos(t)*2.6,y+math.sin(t)*2.0,1.25,tone(c,dk+0.04 if math.sin(t)<0.3 else dk*0.86))
            d.dot(x,y,1.3,tone((214,150,40),dk+0.04))
    return finish(im)

def ailanthus(): # tree of heaven: the sapling that comes up through every crack, a thin stem and long feathered leaves
    im,d=new(); rnd=random.Random(41)
    G=(110,150,78); ST=(132,112,86); RED=(170,110,90)
    def frond(x,y,deg,L,dk,bend):
        a=R(deg); pts=curve(x,y,a,L,R(bend),12); stroke(d,pts,1.0,0.5,tone(RED,dk))
        for i in range(2,len(pts)):
            t=i/len(pts)
            for sgn in (-1,1): leaf(d,pts[i][0],pts[i][1],a+R(bend)*t+sgn*R(58),8.5-2.5*t,3.0,tone(G,dk*(1.04 if sgn<0 else 0.9)),bend=sgn*0.3)
        leaf(d,pts[-1][0],pts[-1][1],a+R(bend),7,3,tone(G,dk))
    for (x0,deg,L,dk,fr) in [(-10,-10,70,DEPTH[0],[(0.5,-60,30,-40),(0.75,50,28,40),(1,-20,26,-30)]),(8,8,96,DEPTH[1],[(0.4,62,32,40),(0.58,-64,34,-44),(0.76,54,30,36),(0.9,-48,28,-34),(1,10,26,20)]),(-2,-4,54,DEPTH[2],[(0.55,-58,26,-40),(0.8,56,26,42),(1,-6,22,-10)])]:
        pts=curve(64+x0,126,R(deg),L,R(deg)*0.2,20); stroke(d,pts,2.6,1.2,tone(ST,dk))
        for (t,fd,fl,fb) in fr: i=min(len(pts)-1,int(t*(len(pts)-1))); frond(pts[i][0],pts[i][1],fd,fl,dk,fb)
    return finish(im)

ROWS=[[grass,lambda:grass(1),lambda:grass(2),mallow,lambda:mallow(1),cane,lambda:cane(1),lambda:cane(2)],
      [bush,lambda:bush(1),pear,lambda:pear(1),fennel,lambda:fennel(1),thistle,agave],
      [daisies,ailanthus]]
if __name__=='__main__':
    n=8; W=Image.new('RGBA',(OUTPX*n,OUTPX*len(ROWS)),(0,0,0,0))
    for j,row in enumerate(ROWS):
        for i,f in enumerate(row): W.paste(f(),(i*OUTPX,j*OUTPX))
    # the file was 2 MB of colour nobody sees: finish() spreads each plant's colour right across its cell. Keep that spread for 8 px round the ink (what the
    # filtering reads) and make the rest of the cell one flat colour, the plant's average, so it packs to nothing and the far mips still do not fringe
    a=np.asarray(W).copy(); near=np.asarray(Image.fromarray(((a[...,3]>0)*255).astype(np.uint8)).filter(ImageFilter.MaxFilter(17)))>0
    for j in range(len(ROWS)):
        for i in range(n):
            cell=a[j*OUTPX:(j+1)*OUTPX,i*OUTPX:(i+1)*OUTPX]; m=cell[...,3]>128
            cell[~near[j*OUTPX:(j+1)*OUTPX,i*OUTPX:(i+1)*OUTPX],:3]=cell[...,:3][m].mean(0).astype(np.uint8) if m.any() else 0
    Image.fromarray(a,'RGBA').save(sys.argv[1],optimize=True)
