# Chains the named ways of world/tiles into long drivable polylines (one carriageway, walked straight on at each junction): bench/routes.json
import json,glob,math,sys,os
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../world/tiles/')
def ways(pred):
    out=[]
    for f in glob.glob(R+'*.json'):
        d=json.load(open(f))
        for r in d['roads']:
            n=r.get('n') or ''
            if pred(n,r):
                p=r['p']; out.append([(p[i],p[i+1]) for i in range(0,len(p),2)])
    # dedupe (ways clipped at tile edges repeat)
    return out
def chain(ws, start_pt=None, heading=None, maxlen=1e9):
    # join segments end to end by proximity (<4 m); at a fork keep the straightest
    segs=[w for w in ws if len(w)>=2]
    used=[False]*len(segs)
    def near(a,b): return math.hypot(a[0]-b[0],a[1]-b[1])<4
    # start: the segment end farthest along -heading from the centroid
    if start_pt is None:
        pts=[p for s in segs for p in (s[0],s[-1])]
        start_pt=min(pts,key=lambda p:(p[0] if heading is None else p[0]*heading[0]+p[1]*heading[1]))
    cur=None; path=[start_pt]
    pos=start_pt; ph=None
    total=0
    while total<maxlen:
        best=None
        for i,s in enumerate(segs):
            if used[i]: continue
            for rev in (False,True):
                t=s[::-1] if rev else s
                if near(t[0],pos):
                    h=(t[-1][0]-t[0][0],t[-1][1]-t[0][1]); L=math.hypot(*h) or 1
                    score=0 if ph is None else (h[0]*ph[0]+h[1]*ph[1])/L/(math.hypot(*ph) or 1)
                    if best is None or score>best[0]: best=(score,i,t)
        if best is None or (ph is not None and best[0]<0.5): break
        _,i,t=best; used[i]=True
        for p in t[1:]:
            total+=math.hypot(p[0]-path[-1][0],p[1]-path[-1][1]); path.append(p)
        pos=t[-1]; ph=(t[-1][0]-t[-2][0],t[-1][1]-t[-2][1])
    return path,total
if __name__ == '__main__':
    routes={}
    for name,pred,hd in [
      ('regione_sud_est',lambda n,r:n=='Viale Regione Siciliana Sud Est' and r['k']=='primary',(1,0)),
      ('liberta',lambda n,r:n=='Via della Libertà',(1,0)),
      ('regione_nord_ovest',lambda n,r:n=='Viale Regione Siciliana Nord Ovest',(0,-1)),
      ('a29',lambda n,r:n=='Autostrada Palermo-Mazara del Vallo',(1,0)),
    ]:
        ws=ways(pred,);
        best=None
        for hh in (hd,(-hd[0],-hd[1])):
            p,L=chain(ws,heading=hh)
            if best is None or L>best[1]: best=(p,L)
        routes[name]={'len':best[1],'pts':[[round(a,1),round(b,1)] for a,b in best[0]]}
        print(name,len(ws),'ways -> chain',round(best[1]),'m',best[0][0],best[0][-1])
    json.dump(routes,open(os.path.dirname(os.path.abspath(__file__))+'/routes.json','w'))
