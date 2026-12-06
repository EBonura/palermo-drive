import json,math,glob
from shapely.geometry import Polygon,LineString,Point
pr=lambda f:[(f[i],f[i+1]) for i in range(0,len(f)-1,2)]
W=[('w86870875','Cappella della Madonna della Soledad'),('w279887479','Chiesa dei Tre Re Orientali'),('w279884822',"Santa Maria dell'Itria dei Cocchieri"),('w279885526','Santi Cosma e Damiano'),('w566758781',"Sant'Angelo Custode"),('w49865185','San Giuseppe Cafasso'),('w279887553','San Ranieri e Santi Quaranta Martiri'),('w557493834',"Sant'Agata alla Guilla"),('w279885355',"Sant'Euno e San Giuliano"),('w279886104','Santa Maria di Gesù al Capo'),('w279885755','Oratorio del Carminello'),('w233501070','Oratorio del Rosario di San Domenico'),('w279885280','Oratorio di Santo Stefano Protomartire'),('w86870899','Santa Maria Maddalena'),('w279888312','ex Chiesa dei Diecimila Martiri'),('w203887204',"Sant'Alessandro dei Carbonai")]
idx={}
for f in glob.glob('world/tiles/*.json'):
  t=json.load(open(f))
  for b in t['buildings']:
    for i,n in W:
      if b['id']==i: idx[i]=(b,t)
rows=[]
for i,n in W:
  if i not in idx: print('MISSING',i,n); continue
  b,t=idx[i]; P=pr(b['p']); poly=Polygon(P).buffer(0); c=poly.centroid
  roads=[LineString(pr(r['p'])) for r in t['roads'] if len(r['p'])>=4]
  others=[Polygon(pr(o['p'])).buffer(0) for o in t['buildings'] if o['id']!=i and len(o['p'])>=6]
  best=None
  for k in range(len(P)):
    a,bb=P[k],P[(k+1)%len(P)]; L=math.dist(a,bb)
    if L<4: continue
    m=((a[0]+bb[0])/2,(a[1]+bb[1])/2); nx,nz=(bb[1]-a[1])/L,-(bb[0]-a[0])/L
    if poly.contains(Point(m[0]+nx*0.5,m[1]+nz*0.5)): nx,nz=-nx,-nz
    q=Point(m[0]+nx*2,m[1]+nz*2)
    if any(o.contains(q) for o in others): continue
    d=min(l.distance(q) for l in roads) if roads else 99
    sc=d-0.15*L
    if best is None or sc<best[0]: best=(sc,[round(m[0],1),round(m[1],1),round(nx,3),round(nz,3),round(L,1)],round(d,1))
  if not best: print('NOFRONT',i,n); continue
  rows.append([i,n,[round(v,1) for v in b['p']],best[1],b.get('h',10),abs(hash(i))%1000])
  print(i,n,'h',b.get('h'),'area',round(poly.area),'front',best[1],'road',best[2])
json.dump(rows,open('/home/user/v/churchrows.json','w'),ensure_ascii=False)
