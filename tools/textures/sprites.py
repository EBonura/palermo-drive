# The wild plants of Palermo's empty lots as 2D sprites (billboards, src/props.js): six cells of 128 x 128 in one strip.
# Drawn the way the people of the game are: built shape by shape (every leaf, pad and stalk placed, back to front), three or four flat tones a plant with the
# light from the upper left, a dark line round each shape. From photographs: the cane brakes (Arundo donax) of the roadsides, prickly pear with its fruit on the
# rims of the pads, bramble mounds, last year's wild fennel, mallow, a tuft of dry oat grass.
# python3 sprites.py out.png
import math, sys, random
from PIL import Image, ImageDraw
C=128
OUT=(24,32,20)
def new(): im=Image.new('RGBA',(C,C),(0,0,0,0)); return im, ImageDraw.Draw(im)
def curve(x,y,ang,L,bend=0.0,n=14):
    """a centre line: ang from straight up (radians, + to the right), bend added along it"""
    pts=[(x,y)]
    for i in range(n):
        a=ang+bend*((i+0.5)/n); x+=math.sin(a)*L/n; y-=math.cos(a)*L/n; pts.append((x,y))
    return pts
def ribbon(pts,w):
    """polygon round a centre line; w(t) is the half width at t in 0..1"""
    Lp=[];Rp=[];n=len(pts)-1
    for i,(x,y) in enumerate(pts):
        x0,y0=pts[max(0,i-1)]; x1,y1=pts[min(n,i+1)]; dx,dy=x1-x0,y1-y0; l=math.hypot(dx,dy) or 1; nx,ny=-dy/l,dx/l; h=w(i/n)
        Lp.append((x+nx*h,y+ny*h)); Rp.append((x-nx*h,y-ny*h))
    return Lp,Rp
def stroke(d,pts,w0,w1,col,outline=None):
    Lp,Rp=ribbon(pts,lambda t:(w0+(w1-w0)*t)/2); d.polygon(Lp+Rp[::-1],fill=col,outline=outline)
def leaf(d,x,y,ang,L,W,ramp,bend=0.0,rib=True,line=None):
    """a lance leaf: ramp = (dark, mid, light). The half that faces down and right is in the dark tone"""
    pts=curve(x,y,ang,L,bend); prof=lambda t:W/2*math.sin(math.pi*min(1,t*0.9+0.08))**0.8*(1-t*0.25)
    Lp,Rp=ribbon(pts,prof); d.polygon(Lp+Rp[::-1],fill=ramp[1])
    sa=sum(p[1]+0.4*p[0] for p in Lp); sb=sum(p[1]+0.4*p[0] for p in Rp)
    d.polygon((Lp if sa>sb else Rp)+pts[::-1],fill=ramp[0])
    d.polygon(Lp+Rp[::-1],outline=line or OUT)
    if rib: d.line(pts[1:-2],fill=ramp[2],width=1)
    return pts[-1]
def blob(d,cx,cy,rx,ry,rot,col,outline=None,taper=0.0,n=28):
    """an oval turned by rot degrees; taper narrows its foot (a cactus pad)"""
    a=math.radians(rot); P=[]
    for i in range(n):
        t=i/n*2*math.pi; u=math.cos(t)*rx; v=math.sin(t)*ry; u*=1-taper*max(0,v/ry)   # v>0 is the foot
        P.append((cx+u*math.cos(a)-v*math.sin(a),cy+u*math.sin(a)+v*math.cos(a)))
    d.polygon(P,fill=col,outline=outline); return P
def finish(im):
    """the dark line round the whole plant"""
    px=im.load(); edge=[]
    for y in range(C):
        for x in range(C):
            if px[x,y][3]==0 and any(0<=x+dx<C and 0<=y+dy<C and px[x+dx,y+dy][3]>0 for dx,dy in ((1,0),(-1,0),(0,1),(0,-1))): edge.append((x,y))
    for x,y in edge: px[x,y]=OUT+(255,)
    for y in range(C):
        for x in range(C):
            if 0<px[x,y][3]<255: px[x,y]=px[x,y][:3]+(255,)
    return im
R=math.radians

def cane():
    im,d=new(); rnd=random.Random(3)
    LEAF=[((62,92,58),(94,126,72),(134,162,96)),((84,116,70),(122,152,88),(166,190,120))]      # back, front (grey green)
    STALK=[((104,108,50),(140,142,66)),((132,134,60),(178,176,90))]
    DRY=((128,108,60),(176,152,90),(214,196,134)); PLUME=((160,142,112),(204,190,158),(234,224,198))
    #        x0   deg   L  plume
    back=[(-9,-24,92,0),(-3,-11,106,1),(3,4,112,0),(9,19,98,1),(14,31,78,0),(-14,-33,74,0)]
    front=[(-6,-17,100,1),(-1,-4,88,0),(4,11,104,1),(8,22,84,0),(-11,-27,70,0),(11,30,66,0),(1,2,60,0)]
    for layer,stalks in enumerate((back,front)):
        for k,(x0,deg,L,pl) in enumerate(stalks):
            a=R(deg*0.8); pts=curve(64+x0,126,a,L,a*0.35,20)
            stroke(d,pts,3.4,1.8,STALK[layer][1],OUT)
            for i in range(3,len(pts)-1,3): d.line([pts[i][0]-1.5,pts[i][1],pts[i][0]+1.5,pts[i][1]],fill=STALK[layer][0])     # the knots
            side=1 if k%2 else -1
            for j,i in enumerate(range(5,len(pts)-1,2)):                     # a leaf at every other knot, left and right in turn, long, thrown out and hanging
                t=i/(len(pts)-1); side=-side; lx,ly=pts[i]
                ramp=DRY if (t<0.36 and layer==1) else LEAF[layer]
                leaf(d,lx,ly,a+side*R(48+rnd.uniform(-8,8)),(26-10*t)+rnd.uniform(-3,3),5.6,ramp,bend=side*R(70+rnd.uniform(-10,20)),line=(40,62,40))
            if pl:                                                          # last year's plume, leaning
                tx,ty=pts[-1]; pp=curve(tx,ty,a+R(8),17,R(25)); Lp,Rp=ribbon(pp,lambda t:3.4*math.sin(math.pi*min(1,t+0.12))**0.6)
                d.polygon(Lp+Rp[::-1],fill=PLUME[1],outline=OUT); d.line(pp[2:-2],fill=PLUME[2]); d.line([(p[0]+1.5,p[1]+1) for p in pp[3:-3]],fill=PLUME[0])
            else: leaf(d,pts[-1][0],pts[-1][1],a,16,4.4,LEAF[layer],bend=R(deg)*0.8,line=(40,62,40))
    return finish(im)

def pear():
    im,d=new()
    PAD=((48,88,62),(78,124,78),(112,156,98),(150,186,126)); OLD=((86,88,54),(118,116,70),(146,144,92))
    RED=((140,36,44),(204,62,52),(240,128,84)); YEL=((176,104,30),(226,160,48),(246,206,104)); MAG=((120,36,84),(178,60,120),(220,120,170))
    def pad(cx,cy,rx,ry,rot,ramp=PAD,fruit=()):
        blob(d,cx,cy,rx,ry,rot,ramp[0],None,0.35)
        a=R(rot); ox,oy=-1.6,-1.8
        blob(d,cx+ox,cy+oy,rx-1.6,ry-1.8,rot,ramp[1],None,0.35)
        blob(d,cx+ox*2.4,cy+oy*2.6,rx*0.55,ry*0.6,rot,ramp[2],None,0.3)
        if len(ramp)>3: blob(d,cx+ox*3.2-rx*0.12,cy+oy*3.4-ry*0.15,rx*0.22,ry*0.3,rot,ramp[3])
        for iu in range(-2,3):                                              # the areoles, in slanting rows
            for iv in range(-3,4):
                u=iu*rx*0.42+(iv%2)*rx*0.21; v=iv*ry*0.27
                if (u/(rx-3))**2+(v/(ry-3))**2<1:
                    x=cx+u*math.cos(a)-v*math.sin(a); y=cy+u*math.sin(a)+v*math.cos(a); d.point((x,y),fill=ramp[0])
        blob(d,cx,cy,rx,ry,rot,None,OUT,0.35)
        for (ang,ramp_f) in fruit:                                          # fruit stand on the rim like fingers
            t=R(ang)+a; fx=cx+math.sin(t)*(rx+2.2)*(1 if abs(ang)<50 else 0.95); fy=cy-math.cos(t)*(ry+2.6)
            blob(d,fx,fy,2.9,4.2,math.degrees(t),ramp_f[1],OUT); d.point((fx-1,fy-1),fill=ramp_f[2]); d.point((fx+1,fy+1.5),fill=ramp_f[0])
    pad(64,110,12,15,0,OLD)                                                 # the old woody foot
    pad(44,92,13,17,-32,OLD+(OLD[2],)); pad(84,92,13,17,30)
    pad(64,84,13,17,-2)
    pad(27,70,12,16,-30,fruit=[(-30,RED),(5,YEL)]); pad(48,60,12,16,-8)
    pad(101,70,12,16,32,fruit=[(28,RED),(-8,MAG)]); pad(80,60,12,16,10)
    pad(18,46,10,13,-20,fruit=[(-40,MAG),(-8,RED),(28,RED)])
    pad(40,36,11,14,-10,fruit=[(-34,YEL),(-2,RED),(30,MAG)])
    pad(62,40,10,13,4,fruit=[(-20,RED),(18,YEL)])
    pad(86,36,11,14,12,fruit=[(-30,RED),(0,RED),(32,YEL)])
    pad(108,46,10,13,24,fruit=[(-10,YEL),(24,RED),(52,MAG)])
    return finish(im)

def bush():
    im,d=new(); rnd=random.Random(11)
    G=((24,52,30),(38,78,38),(60,108,48),(96,140,62)); CANE=((70,52,44),(112,84,62))
    def clump(cx,cy,r):
        P=[]
        for i in range(40):                                                 # a scalloped ball: leaves break the edge
            t=i/40*2*math.pi; rr=r*(1+0.09*math.sin(t*9+cx)+0.05*math.sin(t*17+cy)); P.append((cx+math.cos(t)*rr,cy+math.sin(t)*rr))
        d.polygon(P,fill=G[0],outline=OUT)
        d.ellipse([cx-r*0.95,cy-r*0.98,cx+r*0.72,cy+r*0.68],fill=G[1])
        d.ellipse([cx-r*0.80,cy-r*0.84,cx+r*0.22,cy+r*0.12],fill=G[2])
        for i in range(int(r*r/5)):                                         # the leaves: small strokes of the next tone, lit on the lit side, dark on the dark
            t=rnd.uniform(0,2*math.pi); q=rnd.uniform(0,1)**0.5*r*0.92; x=cx+math.cos(t)*q; y=cy+math.sin(t)*q
            k=((x-cx)+(y-cy))/r                                             # -1.4 lit .. 1.4 shade
            base=im.getpixel((int(max(0,min(C-1,x))),int(max(0,min(C-1,y)))))[:3]
            if base not in G: continue
            idx=G.index(base); tone=G[min(3,idx+1)] if rnd.random()<(0.7 if k<0.2 else 0.3) else G[max(0,idx-1)]
            ang=rnd.uniform(0,math.pi); d.line([x,y,x+math.cos(ang)*2.2,y+math.sin(ang)*1.4],fill=tone,width=1)
    def arch(x,y,deg,L,bend):                                               # a bramble cane thrown out of the mound, leaves in threes along it
        pts=curve(x,y,R(deg),L,R(bend),12); stroke(d,pts,2.2,1.2,CANE[1],OUT)
        for i in range(3,len(pts),3):
            px,py=pts[i]
            for s in (-1,1): leaf(d,px,py,R(deg)+R(bend)*i/12+s*R(70),7,4.2,G[1:],rib=False)
        leaf(d,pts[-1][0],pts[-1][1],R(deg+bend),8,4.6,G[1:],rib=False)
    arch(46,62,-38,34,-70); arch(84,60,35,36,75); arch(66,52,6,26,50)
    for (cx,cy,r) in [(64,58,15),(48,70,16),(80,70,16),(34,90,17),(64,86,20),(94,90,17),(22,108,13),(46,108,18),(72,110,19),(98,108,16),(112,112,10)]: clump(cx,cy,r)
    for (x,y) in [(40,66),(74,80),(96,96),(30,100),(58,104),(84,64)]:        # flowers, white going pink
        d.rectangle([x,y,x+1,y+1],fill=(236,222,226)); d.point((x+2,y),fill=(214,170,190)); d.point((x,y+2),fill=(214,170,190))
    for (x,y) in [(52,92),(88,104),(66,70)]: d.rectangle([x,y,x+1,y+1],fill=(40,22,48)); d.point((x,y),fill=(96,60,110))   # blackberries
    return finish(im)

def fennel():
    im,d=new()
    ST=((108,92,54),(156,136,82),(200,180,120)); UM=((112,86,38),(166,130,52),(216,182,88)); GR=((54,92,48),(86,128,60),(124,160,82))
    def umbel(x,y,ang,r=10):
        tips=[]
        for k in range(-4,5):
            t=ang+R(k*17); ex=x+math.sin(t)*r*(1-abs(k)*0.035); ey=y-math.cos(t)*r*(1-abs(k)*0.035); d.line([x,y,ex,ey],fill=ST[1]); tips.append((ex,ey,k))
        for ex,ey,k in tips:
            d.ellipse([ex-2.2,ey-1.8,ex+2.2,ey+1.8],fill=UM[1],outline=OUT); d.point((ex-1,ey-1),fill=UM[2]); d.point((ex+1,ey+1),fill=UM[0])
    def stalk(x0,deg,L,branches):
        a=R(deg); pts=curve(64+x0,126,a,L,a*0.25,20); stroke(d,pts,3.2,1.6,ST[1],OUT)
        d.line([(p[0]-0.6,p[1]) for p in pts[1:-1]],fill=ST[2])
        for i in range(4,len(pts)-1,4): d.line([pts[i][0]-1.6,pts[i][1],pts[i][0]+1.6,pts[i][1]],fill=ST[0])
        for (t,side,bl) in branches:
            i=int(t*(len(pts)-1)); bx,by=pts[i]; ba=a+side*R(34); bp=curve(bx,by,ba,bl,-side*R(14),8); stroke(d,bp,2.0,1.2,ST[1],OUT); umbel(bp[-1][0],bp[-1][1],ba-side*R(14),8.5)
        umbel(pts[-1][0],pts[-1][1],a*1.25,10.5)
    for (x,deg,L) in [(-16,-62,26),(-10,-40,34),(-4,-18,30),(6,24,32),(12,48,30),(18,66,24),(0,2,38)]:     # this year's green at the foot: feathery, in threads
        p=curve(64+x*0.5,126,R(deg),L,R(deg)*0.5,10); stroke(d,p,1.6,1,GR[1])
        for i in range(2,len(p),2):
            for s in (-1,1): d.line([p[i][0],p[i][1],p[i][0]+math.sin(R(deg)+s*1.0)*6,p[i][1]-math.cos(R(deg)+s*1.0)*6],fill=GR[2 if s<0 else 0])
    stalk(-6,-20,86,[(0.55,-1,22),(0.75,1,18)])
    stalk(5,15,94,[(0.5,1,24),(0.7,-1,18)])
    stalk(-1,-4,112,[(0.52,-1,26),(0.66,1,24),(0.82,-1,16)])
    stalk(10,30,70,[(0.6,1,18)])
    return finish(im)

def mallow():
    im,d=new()
    G=((36,82,42),(58,114,52),(90,146,64),(130,174,88)); FL=((146,64,128),(204,112,180),(236,176,218))
    def lf(cx,cy,r,rot=0):
        P=[]
        for i in range(42):                                                 # a round leaf with seven shallow lobes and the notch where the stem comes in
            t=i/42*2*math.pi; rr=r*(1+0.10*math.cos(7*(t-R(rot))))
            if abs(((t-R(rot)-math.pi/2+math.pi)%(2*math.pi))-math.pi)<0.22: rr*=0.55
            P.append((cx+math.cos(t)*rr,cy+math.sin(t)*rr))
        d.polygon(P,fill=G[0]); 
        Q=[(cx+(x-cx)*0.86-1.2,cy+(y-cy)*0.86-1.4) for x,y in P]; d.polygon(Q,fill=G[1])
        d.pieslice([cx-r*0.9,cy-r*0.9,cx+r*0.5,cy+r*0.5],160,300,fill=G[2])
        nx,ny=cx+math.cos(R(rot)+math.pi/2)*r*0.45,cy+math.sin(R(rot)+math.pi/2)*r*0.45
        for k in range(-3,4):                                               # veins fan from the notch
            t=R(rot)-math.pi/2+k*R(38); d.line([nx,ny,cx+math.cos(t)*r*0.82,cy+math.sin(t)*r*0.82],fill=G[0] if k>=0 else G[3])
        d.polygon(P,outline=OUT)
    def flower(x,y):
        for k in range(5):
            t=k/5*2*math.pi-math.pi/2; px,py=x+math.cos(t)*3.2,y+math.sin(t)*3.2; d.ellipse([px-2.2,py-2.2,px+2.2,py+2.2],fill=FL[1] if k not in (1,2) else FL[0],outline=OUT)
        for k in range(5):
            t=k/5*2*math.pi-math.pi/2; d.line([x,y,x+math.cos(t)*3.6,y+math.sin(t)*3.6],fill=FL[0])
        d.rectangle([x-1,y-1,x,y],fill=FL[2])
    for (x0,deg,L) in [(-8,-30,58),(0,-6,66),(8,22,60),(-14,-52,44),(14,48,46)]: stroke(d,curve(64+x0,126,R(deg),L,R(deg)*0.3),2.4,1.4,(70,104,52),OUT)   # stems
    for (cx,cy,r,rot) in [(64,62,12,0),(44,72,12,-20),(84,72,12,20),(26,90,12,-30),(50,88,13,-8),(76,88,13,10),(100,92,12,30),(14,110,10,-35),(38,108,13,-12),(64,108,14,0),(90,108,13,14),(112,112,10,35)]: lf(cx,cy,r,rot)
    for (x,y) in [(56,74),(92,82),(34,98),(72,98),(104,104),(60,54)]: flower(x,y)
    return finish(im)

def grass():
    im,d=new()
    S=((112,96,52),(154,132,72),(196,174,102),(230,214,150)); GR=((62,88,44),(96,124,58))
    def blade(x0,deg,L,tone,w=4.0,head=False):
        a=R(deg); pts=curve(64+x0,126,a,L,a*0.9,16); n=len(pts)
        stroke(d,pts,w,1.0,S[tone]); Lp,Rp=ribbon(pts,lambda t:(w+(1-w)*t)/2)
        d.line(Rp if deg<0 else Lp,fill=S[max(0,tone-1)])                    # the under side of the blade, darker
        if head:                                                            # oat: hanging spikelets near the tip
            s=1 if deg>=0 else -1
            for i in (n-2,n-4,n-6,n-8):
                x,y=pts[i]; d.line([x,y,x+s*3,y+3],fill=S[1]); d.polygon([(x+s*3,y+2),(x+s*6,y+5),(x+s*3.5,y+10),(x+s*1,y+5)],fill=S[3],outline=S[0])
    for (x0,deg,L) in [(-12,-50,50),(-10,-40,66),(-7,-29,80),(-4,-18,92),(-1,-7,100),(2,5,98),(5,16,90),(8,27,78),(10,38,64),(12,49,48)]: blade(x0,deg,L,1,head=abs(deg)<20)
    for (x0,deg,L) in [(-10,-56,34),(-8,-45,46),(-6,-34,60),(-3,-23,72),(-1,-12,70),(1,0,80),(3,11,76),(5,22,66),(7,33,56),(9,44,42),(11,55,32)]: blade(x0,deg,L,2,head=deg in (-23,22,0))
    for (x0,deg,L) in [(-5,-26,40),(-2,-8,50),(2,9,46),(6,28,38)]: blade(x0,deg,L,3,w=3.0)                                      # the sunlit front blades
    for (x0,deg,L) in [(-7,-40,22),(-3,-14,30),(3,12,28),(8,38,20)]:        # a little green coming up through it
        p=curve(64+x0,126,R(deg),L,R(deg)*0.8); stroke(d,p,3.0,1,GR[1]); d.line(p,fill=GR[0])
    return finish(im)

CELLS=[grass,mallow,cane,bush,pear,fennel]
if __name__=='__main__':
    W=Image.new('RGBA',(C*len(CELLS),C),(52,70,40,0))
    for i,f in enumerate(CELLS): W.alpha_composite(f(),(i*C,0))
    W.save(sys.argv[1])
