# Big venues bake (src/landmarks/lmc-venues.js): part 1 extracts the OSM around each venue from the PBF into venues.json (needs osmium, shapely);
# part 2 fits the Stadio delle Palme's 400 m track and finds its stands column by column (writes palme.json, pasted into src/landmarks/lmc-venues.js as PALME).
# Run: python3 tools/venues_bake.py extract | palme
import sys
if sys.argv[1:] == ['extract']:
  import osmium, json, math
  from shapely.geometry import Polygon, Point, LineString
  LAT0,LON0=38.11572,13.36126; KX=math.cos(math.radians(LAT0))*111320; KZ=110540
  P=lambda lon,lat:(round((lon-LON0)*KX,2),round(-(lat-LAT0)*KZ,2))
  C={'palme':(-1809,-4349,260),'patti':(-3886,-8364,200),'oreto':(952,2420,120),'eco':(1690,735,140),'fav':(-1736,-4759,1700)}
  out={k:[] for k in C}
  class H(osmium.SimpleHandler):
    def way(s,w):
      try: pts=[P(n.lon,n.lat) for n in w.nodes]
      except Exception: return
      t=dict(w.tags)
      if not t: return
      cx=sum(p[0] for p in pts)/len(pts); cz=sum(p[1] for p in pts)/len(pts)
      for k,(x,z,r) in C.items():
        if k=='fav': continue
        if math.hypot(cx-x,cz-z)<r: out[k].append({'id':'w%d'%w.id,'t':t,'p':pts})
    def node(s,n):
      t=dict(n.tags)
      if not t: return
      x,z=P(n.location.lon,n.location.lat)
      for k,(cx,cz,r) in C.items():
        if math.hypot(cx-x,cz-z)<r and (k!='fav' or 'barrier' in t or 'entrance' in t or 'name' in t):
          out[k].append({'id':'n%d'%n.id,'t':t,'p':[(x,z)]})
  H().apply_file('/mnt/user-data/uploads/palermo-drive/data/city/isole-latest.osm.pbf',locations=True)
  json.dump(out,open('venues.json','w'))
  for k,v in out.items(): print(k,len(v))
else:
  # Stadio delle Palme: fits the 400 m track to OSM (inner field w1364063405, stand ring w634816567) and finds, along the track, where the OSM stands are.
  import json,math
  from shapely.geometry import Polygon,LineString,Point
  d=json.load(open('venues.json')); G={e['id']:e for e in d['palme']}
  CX,CZ,TH=-1807.5,-4332.0,math.radians(60.25); S=84.39; R0=36.5
  a=(math.cos(TH),math.sin(TH)); n=(-a[1],a[0])
  NS,NC=12,24
  def col(j):  # position on the centre frame: returns (s-centre, outward dir) for column j (0..2NS+2NC)
    N=2*NS+2*NC; j%=N
    if j<NS: s=-S/2+S*j/NS; return (s,0),(n[0],n[1])  # +n side straight going +a
    j-=NS
    if j<NC: ang=math.pi*j/NC; dx=math.sin(ang); dn=math.cos(ang); return (S/2,0),(a[0]*dx+n[0]*dn,a[1]*dx+n[1]*dn)
    j-=NC
    if j<NS: s=S/2-S*j/NS; return (s,0),(-n[0],-n[1])
    j-=NS; ang=math.pi*j/NC; dx=-math.sin(ang); dn=-math.cos(ang); return (-S/2,0),(a[0]*dx+n[0]*dn,a[1]*dx+n[1]*dn)
  ring=Polygon(G['w634816567']['p']).buffer(0); gs=Polygon(G['w634816565']['p']).buffer(0)
  out=[]
  N=2*NS+2*NC
  for j in range(N):
    (s,_),u=col(j+0.5) if False else col(j)
    # use column centre between j and j+1
    (s1,_),u1=col(j+1) if j+1<N else col(0)
    c=(CX+a[0]*s,CZ+a[1]*s)
    hit=None
    for P,k in ((ring,'t'),(gs,'g')):
      ray=LineString([(c[0]+u[0]*(R0+10),c[1]+u[1]*(R0+10)),(c[0]+u[0]*(R0+45),c[1]+u[1]*(R0+45))])
      I=ray.intersection(P)
      if not I.is_empty:
        ds=[math.hypot(x-c[0],z-c[1]) for x,z in (I.coords if I.geom_type=='LineString' else [q for g in I.geoms for q in g.coords])]
        hit=[k,round(min(ds),1),round(max(ds),1)]; break
    out.append(hit)
  print(''.join('.' if h is None else h[0] for h in out))
  print([h for h in out if h])
  json.dump({'c':[CX,CZ],'th':round(TH,4),'S':S,'R0':R0,'NS':NS,'NC':NC,'stands':out},open('palme.json','w'))
