# Step 2 of tools/schools_bake.py.
# Group the OSM education features into school sites and tie them to the game's buildings, streets and fences (world/tiles).
import json, glob, os, sys, math, collections
from shapely.geometry import Polygon, Point, LineString, MultiLineString
from shapely.strtree import STRtree
from shapely.ops import unary_union
W = sys.argv[1]; raw = json.load(open(sys.argv[2]))
pairs = lambda f: [(f[i], f[i + 1]) for i in range(0, len(f) - 1, 2)]
B, R, F, FT, AS = [], [], [], [], []
for fn in glob.glob(W + '/world/tiles/*.json'):
    d = json.load(open(fn)); tk = os.path.basename(fn)[:-5]
    for b in d.get('buildings', []):
        try:
            pg = Polygon(pairs(b['p'])).buffer(0)
            if pg.area > 4: B.append((pg, b, tk))
        except Exception: pass
    for r in d.get('roads', []) + d.get('er', []):
        if len(r['p']) >= 4: R.append((LineString(pairs(r['p'])), r))
    # the asphalt (roads, driveways) and the car parks: a railing never crosses them (it would cut a driveway and stand where cars park)
    for poly in (d.get('streets') or {}).get('asphalt', []):
        try:
            q = poly[0] if poly and isinstance(poly[0], list) else poly
            if len(q) >= 6: AS.append(Polygon(pairs(q)).buffer(0.4))
        except Exception: pass
    for a in (d.get('props') or {}).get('areas', []):
        if a.get('k') == 'parking' and len(a['p']) >= 6:
            try: AS.append(Polygon(pairs(a['p'])).buffer(0))
            except Exception: pass
    for f in d.get('fences', []):
        if len(f['p']) >= 4: F.append(LineString(pairs(f['p']))); FT.append((tk, f))
seen = {}; Bu = []
for pg, b, tk in B:
    if b['id'] in seen: continue
    seen[b['id']] = 1; Bu.append((pg, b, tk))
B = Bu
AS = [a for a in AS if not a.is_empty]; ast = STRtree(AS)
bt = STRtree([x[0] for x in B]); rt = STRtree([x[0] for x in R]); ft = STRtree(F)
print('buildings', len(B), 'roads', len(R), 'fences', len(F))
KIND = lambda t: ('uni' if t.get('amenity') == 'university' or t.get('building') == 'university' else
                  'asilo' if t.get('amenity') in ('kindergarten', 'childcare') or t.get('building') == 'kindergarten' or t.get('isced:level') == '0' else
                  'music' if t.get('amenity') == 'music_school' else 'school')
grounds, blds, nodes = [], [], []
for o in raw:
    t = o['tags']
    if o['ring'] is None: nodes.append(o); continue
    try: o['pg'] = Polygon(o['ring']).buffer(0)
    except Exception: continue
    (blds if t.get('building') else grounds).append(o)
# a ground inside another ground (a plesso's yard inside the campus) joins the bigger one
grounds.sort(key=lambda o: -o['pg'].area)
sites = []
for g in grounds:
    host = next((s for s in sites if s['pg'].contains(g['pg'].representative_point()) and s['pg'].intersection(g['pg']).area > 0.6 * g['pg'].area), None)
    if host: host['members'].append(g); continue
    sites.append({'pg': g['pg'], 'members': [g], 'ground': True})
def host_of(pt, area=None):
    for s in sites:
        if s['ground'] and s['pg'].buffer(3).contains(pt): return s
for o in blds:
    s = host_of(o['pg'].representative_point())
    if s: s['members'].append(o)
    else: sites.append({'pg': o['pg'], 'members': [o], 'ground': False})
# untied buildings of one school: same name (or both unnamed) and within 25 m
merged = True
while merged:
    merged = False
    for i, a in enumerate(sites):
        if a['ground']: continue
        for b in sites[i + 1:]:
            if b['ground']: continue
            na = {m['tags'].get('name') for m in a['members']}; nb = {m['tags'].get('name') for m in b['members']}
            if a['pg'].distance(b['pg']) < 25 and (na & nb):
                a['pg'] = unary_union([a['pg'], b['pg']]); a['members'] += b['members']; sites.remove(b); merged = True; break
        if merged: break
for o in nodes:
    p = Point(o['x'], o['z'])
    s = next((s for s in sites if s['pg'].buffer(12).contains(p)), None)
    if s: s['members'].append(o); continue
    # the game building under the node, or the nearest within 20 m
    idx = bt.query(p.buffer(20)); best = None
    for i in idx:
        d = B[i][0].distance(p)
        if d < 20 and (best is None or d < best[0]): best = (d, i)
    pg = B[best[1]][0] if best else p.buffer(9)
    sites.append({'pg': pg, 'members': [o], 'ground': False, 'node': True})
out = []
def clean(n): return ' '.join(n.split()) if n else n
for s in sites:
    pg = s['pg']
    names = []
    for m in sorted(s['members'], key=lambda m: (m['ring'] is None, -(m.get('pg').area if m.get('pg') else 0))):
        n = clean(m['tags'].get('name') or m['tags'].get('official_name'))
        if n and n not in names: names.append(n)
    kinds = collections.Counter(KIND(m['tags']) for m in s['members'])
    kind = 'uni' if kinds.get('uni') else kinds.most_common(1)[0][0]
    # the game's buildings of the site
    ids, main = [], None
    for i in bt.query(pg.buffer(2)):
        g, b, tk = B[i]
        if pg.buffer(2).contains(g.representative_point()) or g.intersection(pg).area > 0.5 * g.area:
            ids.append(b['id'])
            if main is None or g.area > main[0].area: main = (g, b, tk)
    if not ids and not s['ground']: continue
    # the street for the gate: the nearest named road, preferring bigger ones
    c = pg.centroid; best = None
    for i in rt.query(pg.buffer(60)):
        ln, r = R[i]
        if r['k'] in ('footway', 'steps', 'path', 'track', 'service', 'cycleway', 'motorway', 'trunk'): continue
        d = ln.distance(pg) - (4 if r.get('n') else 0) - {'primary': 6, 'secondary': 5, 'tertiary': 4, 'residential': 2}.get(r['k'], 0)
        if best is None or d < best[0]: best = (d, ln, r)
    rec = {'id': len(out), 'kind': kind, 'names': names[:4], 'ground': s['ground'], 'x': round(c.x, 1), 'z': round(c.y, 1),
           'osm': [m['osm'] for m in s['members']], 'bids': ids, 'main': main[1]['id'] if main else None,
           'tags': {k: v for m in s['members'] for k, v in m['tags'].items() if k in ('isced:level', 'operator:type', 'school:type', 'operator', 'addr:street', 'short_name')}}
    shape = pg if s['ground'] else (main[0] if main else pg)
    ring = list(shape.exterior.coords)[:-1] if shape.geom_type == 'Polygon' else list(max(shape.geoms, key=lambda g: g.area).exterior.coords)[:-1]
    rec['ring'] = [round(v, 1) for p in ring for v in p]
    rec['area'] = round(shape.area)
    if best:
        ln, r = best[1], best[2]
        # gate: the point of the site's outline nearest the street, and the street's direction there
        from shapely.ops import nearest_points
        pa, pb = nearest_points(shape.exterior if shape.geom_type == 'Polygon' else shape.convex_hull.exterior, ln)
        rec['gate'] = [round(pa.x, 1), round(pa.y, 1)]; rec['road'] = [round(pb.x, 1), round(pb.y, 1)]
        rec['street'] = r.get('n'); rec['rk'] = r['k']; rec['rw'] = r['w']
        dd = ln.project(pb); p0 = ln.interpolate(max(0, dd - 3)); p1 = ln.interpolate(min(ln.length, dd + 3))
        L = math.hypot(p1.x - p0.x, p1.y - p0.y) or 1; rec['rdir'] = [round((p1.x - p0.x) / L, 3), round((p1.y - p0.y) / L, 3)]
    if s['ground']:
        # the outline runs that need a railing: not along a building wall, not along an OSM fence/wall already drawn
        ext = LineString(list(pg.exterior.coords)); runs = []
        n = max(2, int(ext.length / 2.5))
        near = [B[i][0] for i in bt.query(pg.buffer(3))]
        home = f"{math.floor(c.x / 500)}_{math.floor(c.y / 500)}"
        # an OSM fence or wall along the outline is taken out (in whichever tile holds it) and the school railing drawn in its place: the railing is what the photos show
        fl = [i for i in ft.query(pg.buffer(3))]
        own, other = [], []
        for i in fl:
            f = F[i]; tk, fr = FT[i]
            hug = sum(1 for q in f.coords if ext.distance(Point(q)) < 1.8) >= 0.8 * len(f.coords)
            (own if hug else other).append(i)
        dropF = collections.defaultdict(list)
        for i in own: dropF[FT[i][0]].append([FT[i][1]['p'][0], FT[i][1]['p'][1]])
        rec['dropF'] = dict(dropF)
        fences = [F[i] for i in other]
        cur = []
        for k in range(n + 1):
            p = ext.interpolate(k * ext.length / n)
            blocked = any(g.buffer(1.2).contains(p) for g in near) or any(f.distance(p) < 1.6 for f in fences) or any(AS[j].contains(p) for j in ast.query(p))
            if blocked:
                if len(cur) >= 2: runs.append(cur)
                cur = []
            else: cur.append((round(p.x, 1), round(p.y, 1)))
        if len(cur) >= 2: runs.append(cur)
        rec['rail'] = [[v for p in r for v in p] for r in runs]
    out.append(rec)
json.dump(out, open(sys.argv[3], 'w'))
c = collections.Counter(o['kind'] for o in out)
print('sites', len(out), c, 'named', sum(1 for o in out if o['names']), 'grounds', sum(o['ground'] for o in out), 'no gate', sum('gate' not in o for o in out))

# ---- facade anchor: the wall of the main building (the one nearest the gate) that faces the street ----
bmap = {b['id']: (g, b) for g, b, tk in B}
for rec in out:
    if not rec['bids'] or 'gate' not in rec: continue
    gp = Point(rec['gate']); rp = Point(rec['road'])
    cands = [bmap[i] for i in rec['bids'] if i in bmap]
    g, b = min(cands, key=lambda gb: gb[0].distance(gp) - 0.002 * gb[0].area)
    poly = g if g.geom_type == 'Polygon' else max(g.geoms, key=lambda q: q.area)
    pts = list(poly.exterior.coords)
    ccw = Polygon(pts).exterior.is_ccw
    best = None
    for i in range(len(pts) - 1):
        a, c = pts[i], pts[i + 1]; L = math.hypot(c[0] - a[0], c[1] - a[1])
        if L < 6: continue
        mx, mz = (a[0] + c[0]) / 2, (a[1] + c[1]) / 2
        ux, uz = (c[0] - a[0]) / L, (c[1] - a[1]) / L
        nx, nz = (uz, -ux) if ccw else (-uz, ux)   # outward (x/z with shapely's y = z)
        if (rp.x - mx) * nx + (rp.y - mz) * nz <= 0: continue   # must face the street side
        d = Point(mx, mz).distance(rp) - 0.3 * min(L, 30)
        if best is None or d < best[0]: best = (d, mx, mz, nx, nz, L, ux, uz)
    if not best: continue
    _, mx, mz, nx, nz, L, ux, uz = best
    # shapely's ccw is in x/y; our ring is x/z with z down, so check the normal points away from the inside
    if poly.contains(Point(mx + nx * 0.5, mz + nz * 0.5)): nx, nz = -nx, -nz
    rec['wall'] = [round(mx, 2), round(mz, 2), round(nx, 3), round(nz, 3), round(min(L, 60), 1)]
    # bh is the height of the street front, which the flags hang from: a building with height parts (the front block of Edificio 7 of the university is 6.3 m under a 16.8 m main body) has the part under the wall point
    # (a metre inside the wall) decide, not the main height, or the poles stood at the roofline of the low front instead of beside the door
    bh = b.get('h', 10)
    if b.get('parts') and b.get('g') is not None:
        wp = Point(mx - nx, mz - nz)
        for pp, ph in b['parts']:
            if Polygon(list(zip(pp[0::2], pp[1::2]))).buffer(0.3).contains(wp): bh = round(ph - b['g'], 1); break
    rec['bh'] = bh; rec['wb'] = b['id']
json.dump(out, open(sys.argv[3], 'w'))
print('with wall', sum('wall' in o for o in out), 'bytes', os.path.getsize(sys.argv[3]))
