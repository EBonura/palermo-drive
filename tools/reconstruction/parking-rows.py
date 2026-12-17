"""Bake from the shipped city tiles. Run at repo root with Python 3, Shapely 2 and numpy."""
import json, math, subprocess
from pathlib import Path
from collections import defaultdict, Counter
import numpy as np
import shapely as g
from shapely.affinity import rotate

def xy(p):
    return list(zip(p[::2], p[1::2]))

def polygon(p):
    return g.Polygon(xy(p)).buffer(0)

def tile(x,z):
    return f'{math.floor(x/500)}_{math.floor(z/500)}'

lots, tariffs, tiles = {}, {}, defaultdict(list)
for f in sorted(Path('world/tiles').glob('*.json')):
    data = json.loads(f.read_text())
    for a in data.get('props',{}).get('areas',[]):
        if a['k']=='parking':
            key=tuple(a['p'])
            lots[key]=a
            tiles[key].append(f.stem)
    for a in data.get('signage',{}).get('lots',[]):
        tariffs[tuple(a['p'])]=a
print('Mapped',len(lots),'tariffs',len(tariffs),'matching',sum(p[:-2] in tariffs or p in tariffs for p in lots))
extra = json.loads(subprocess.check_output(['node','--input-type=module','-e',
    'import {CAR_PARKS} from "./src/city/roof-fix-aerial.js";console.log(JSON.stringify(CAR_PARKS))']))
for p in extra:
    lots.setdefault(tuple(p),{})
# Restrict obstacle queries to the tiles touched by the site.
cache={}
aisles=defaultdict(list)
def obstacles(k):
    if k in cache: return cache[k]
    f=Path(f'world/tiles/{k}.json')
    if not f.exists(): return []
    d=json.loads(f.read_text())
    obs=[]
    for r in d.get('roads',[]):
        if not r.get('tn') and not r.get('br') and len(r['p'])>=4:
            if r['k']=='service':
                points=xy(r['p'])
                for a,b in zip(points,points[1:]):
                    if math.dist(a,b)>9: aisles[k].append((a,b,max(2.75,r.get('w',4)/2+.25)))
            obs.append(g.LineString(xy(r['p'])).buffer(max(1,r.get('w',4)/2)+.15,quad_segs=2))
    for a in d.get('buildings',[])+d.get('signage',{}).get('bays',[]):
        if len(a['p'])>=6: obs.append(polygon(a['p']))
    # The procedural verge fills spaces between service roads, including real parking rows.
    for kind in ('raised','water','green'):
        for p in d.get('streets',{}).get(kind,[]):
            if len(p[0])>=6: obs.append(g.Polygon(xy(p[0]),[xy(q) for q in p[1:] if len(q)>=6]).buffer(0))
    cache[k]=obs
    return obs

def axis(poly):
    p=list(poly.minimum_rotated_rectangle.exterior.coords)
    a,b=max(zip(p,p[1:]),key=lambda ab:math.dist(*ab))
    return math.atan2(b[1]-a[1],b[0]-a[0])%math.pi

def layout(poly,available,angle):
    # Rows face a 6 m aisle. Leave a cross aisle at each end of a large site.
    footprint=rotate(poly,-angle,(0,0),use_radians=True)
    free=rotate(available,-angle,(0,0),use_radians=True)
    g.prepare(free)
    x,y,X,Y=footprint.bounds
    margin=5 if X-x>35 else .3
    parallel=Y-y<5.5
    step,depth=(5.5,2.3) if parallel else (2.55,5.1)
    u=np.arange(x+margin+step/2,X-margin-step/2+.001,step)
    if not len(u): return []
    best=[]
    for offset in [0,1.5,3,4.5,6,8,10,12,14]:
        if parallel and offset: break
        v=[(Y+y)/2] if parallel else [w for start in np.arange(y+.2+depth/2-offset,Y+16,16.2)
              for w in (start,start+11.1) if y+depth/2<=w<=Y-depth/2]
        if not v: continue
        # Avoid rows without an approach in narrow lots.
        if not parallel and Y-y<10.5: v=v[:1]
        U,V=np.meshgrid(u,v)
        mask=g.contains(free,g.box(U-step/2,V-depth/2,U+step/2,V+depth/2))
        candidate=[]
        for row,w in zip(mask,v):
            for i in np.flatnonzero(row):
                candidate.append((float(u[i]),float(w),parallel))
        if len(candidate)>len(best): best=candidate
    return best

def aisle_layout(segments, free):
    # In a marked car park the service ways give the real row directions.
    # Reserve the lane itself, plus room at both ends for the turns.
    result=[]
    g.prepare(free)
    for a,b,half in sorted(set(segments),key=lambda r:-math.dist(*r[:2])):
        if not g.intersects(free, g.LineString([a,b]).buffer(half+5.2)): continue
        theta=math.atan2(b[1]-a[1],b[0]-a[0])%math.pi
        c,s=math.cos(theta),math.sin(theta)
        lo,hi=sorted(x*c+z*s for x,z in (a,b))
        for sign in (-1,1):
            v=a[1]*c-a[0]*s+sign*(half+2.55)
            batch=[]
            for u in np.arange(lo+4.1,hi-4,2.55):
                box=g.Polygon([((u+du)*c-(v+dv)*s,(u+du)*s+(v+dv)*c)
                    for du,dv in [(-1.275,-2.55),(1.275,-2.55),(1.275,2.55),(-1.275,2.55)]])
                if g.contains(free,box): batch.append((float(u),v,False,theta,sign,box))
            if batch:
                result.extend(b[:5] for b in batch)
                free=free.difference(g.union_all([b[5] for b in batch]))
                g.prepare(free)
    return result

counts=Counter()
rows=defaultdict(list)
pave=defaultdict(list)
sites=[]
occupied=[]
for key,a in lots.items():
    poly=polygon(key)
    if a.get('ptype') in ('multi-storey','underground','garage_boxes') or a.get('access')=='no':
        counts['excluded']+=1;continue
    if poly.area<15:
        counts['small']+=1;continue
    tariff=tariffs.get(key[:-2] if key[:2]==key[-2:] else key,{})
    angle=axis(poly)
    x,y,X,Y=rotate(poly,-angle,(0,0),use_radians=True).bounds
    if tariff.get('oid')==683133537 or poly.distance(g.Point(-1667,-4099))<168:
        counts['bespoke']+=1;continue
    # Existing signed lots use the longest edge for their bounding box.
    edge=max(zip(xy(key),xy(key)[1:]),key=lambda pair:math.dist(*pair))
    along=math.atan2(edge[1][1]-edge[0][1],edge[1][0]-edge[0][0])
    x,y,X,Y=rotate(poly,-along,(0,0),use_radians=True).bounds
    if tariff and (X-x)*(Y-y)<=8000 and ((Y-y>=11.5 and X-x>=12) or (2.1<=Y-y<=4.5 and X-x>=max(10,3.5*(Y-y)))):
        counts['signage']+=1;continue
    x,y,X,Y=poly.bounds
    near=[o for i in range(math.floor(x/500),math.floor(X/500)+1)
          for j in range(math.floor(y/500),math.floor(Y/500)+1)
          for o in obstacles(f'{i}_{j}') if g.intersects(poly,o)]
    near.extend(o for o in occupied if poly.intersects(o))
    free=poly.difference(g.union_all(near))
    if free.is_empty: counts['blocked']+=1;continue
    stalls=layout(poly,free,angle)
    if not stalls and abs(angle-along)>.03: stalls=layout(poly,free,along);angle=along
    stalls=[(*b,angle,-1) for b in stalls]
    along_road=aisle_layout([seg for k in tiles[key] for seg in aisles[k]],free)
    if along_road and len(along_road)>=len(stalls)*.5:
        stalls=along_road
        counts['aisle aligned']+=1
    if not stalls:
        # A narrow remnant beside a driveway may only take parallel parking.
        for part in g.get_parts(free):
            if part.geom_type!='Polygon' or part.area<15: continue
            theta=axis(part)
            stalls.extend((*b,theta,-1) for b in layout(part,part,theta))
    if not stalls: counts['no fit']+=1;continue
    occupied.append(poly)
    counts['planned']+=1
    sites.append((len(stalls),round(poly.centroid.x),round(poly.centroid.y),round(angle,3)))
    for k in tiles[key]:
        pave[k].append([*key[:2],len(key)])
    last=None
    for u,v,parallel,angle,back in stalls:
        c,s=math.cos(angle),math.sin(angle)
        x,z=u*c-v*s,u*s+v*c
        k=tile(x,z)
        if last and last[0]==k and back==last[4] and angle==last[3] and v==last[1] and 0<u-last[2]< (5.51 if parallel else 2.56):
            rows[k][-1][3]+=1
        else:
            rows[k].append([round(x,2),round(z,2),round(angle,5),1,int(parallel)+2*(tariff.get('fee')=='yes')+4*(back>0)])
        last=(k,v,u,angle,back)
print(counts,'stalls',sum(s[0] for s in sites),'runs',sum(map(len,rows.values())))
print(sorted(sites,reverse=True)[:15])
output=Path('src/city/parking-rows.js')
with output.open('w') as f:
    f.write('// Generated by tools/reconstruction/parking-rows.py from OSM tile polygons.\n')
    for name,values in [('lotRows',rows),('lotSurfaces',pave)]:
        f.write('export const '+name+' = {\n')
        for k,v in sorted(values.items()): f.write('  '+json.dumps(k)+':'+json.dumps(v,separators=(',',':'))+',\n')
        f.write('};\n')
