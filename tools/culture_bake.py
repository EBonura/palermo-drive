# the places of the street-culture batch: the front each model hangs on (the wall of the building at or beside the OSM node that faces its street) or the street spot
import json, glob, math, sys
from shapely.geometry import Polygon, Point, LineString
from shapely.strtree import STRtree
from shapely.ops import nearest_points
pairs = lambda f: [(f[i], f[i + 1]) for i in range(0, len(f) - 1, 2)]
W = sys.argv[1]
B, R = [], []
for fn in glob.glob(W + '/world/tiles/*.json'):
    d = json.load(open(fn))
    for b in d['buildings']:
        try:
            g = Polygon(pairs(b['p'])).buffer(0)
            if g.area > 4 and g.geom_type == 'Polygon': B.append((g, b))
        except Exception: pass
    for r in d['roads'] + d.get('er', []):
        if len(r['p']) >= 4: R.append((LineString(pairs(r['p'])), r))
bt = STRtree([b[0] for b in B]); rt = STRtree([r[0] for r in R])
def road_near(p, rad=60, foot=False):
    best = None
    for i in rt.query(p.buffer(rad)):
        ln, r = R[i]
        if not foot and r['k'] in ('footway', 'steps', 'path', 'track', 'cycleway', 'motorway', 'trunk', 'service'): continue
        d = ln.distance(p)
        if best is None or d < best[0]: best = (d, ln, r)
    return best
def front(x, z, osm_id=None):
    p = Point(x, z)
    cands = [B[i] for i in bt.query(p.buffer(25))]
    if osm_id: cands = [c for c in cands if c[1]['id'] == osm_id] or cands
    if not cands: return None
    g, b = min(cands, key=lambda c: c[0].distance(p))
    rn = road_near(g.centroid, 80, True); rp = nearest_points(g.exterior, rn[1])[1]
    pts = list(g.exterior.coords); res = None
    for i in range(len(pts) - 1):
        a, c = pts[i], pts[i + 1]; L = math.hypot(c[0] - a[0], c[1] - a[1])
        if L < 3.5: continue
        mx, mz = (a[0] + c[0]) / 2, (a[1] + c[1]) / 2; ux, uz = (c[0] - a[0]) / L, (c[1] - a[1]) / L; nx, nz = uz, -ux
        if g.contains(Point(mx + nx * 0.4, mz + nz * 0.4)): nx, nz = -nx, -nz
        if (rp.x - mx) * nx + (rp.y - mz) * nz <= 0: continue
        # the point of this wall nearest the node: the door goes there
        t = max(1.6, min(L - 1.6, (x - a[0]) * ux + (z - a[1]) * uz))
        qx, qz = a[0] + ux * t, a[1] + uz * t
        dd = Point(qx, qz).distance(p) + 0.5 * Point(mx, mz).distance(rp)
        if res is None or dd < res[0]: res = (dd, [round(qx, 2), round(qz, 2), round(nx, 3), round(nz, 3)], b)
    return res and {'f': res[1], 'bid': res[2]['id'], 'h': res[2].get('h'), 'street': rn[2].get('n')}
N = {o['osm']: o for o in json.load(open('notable.json'))}
out = {'pupi': [], 'stations': [], 'garraffello': None, 'moschea': None}
for oid, name in [('n6558498885', 'TEATRO DEI PUPI · FIGLI D\'ARTE CUTICCHIO'), ('n6860429485', 'TEATRO AGRAMANTE · OPERA DEI PUPI'), ('n9794864400', 'OPERA DEI PUPI · CARLO MAGNO'), ('n9794919193', 'TEATRO DEI PUPI KEMONIA')]:
    o = N[oid]; f = front(o['x'], o['z'])
    out['pupi'].append({'osm': oid, 'n': o['n'], 'sign': name, **f})
o = N['w245450088']; out['moschea'] = {'osm': 'w245450088', **front(o['x'], o['z'], 'w245450088')}
o = N['n2419100589']; out['garraffello'] = {'osm': o['osm'], 'x': o['x'], 'z': o['z']}
for oid, o in N.items():
    if not o['n'].startswith('Palermo ') or o['n'] in ('Palermo Centrale', 'Palermo Notarbartolo'): continue
    p = Point(o['x'], o['z']); rn = road_near(p, 120)
    if not rn: print('no road', o['n']); continue
    ln, r = rn[1], rn[2]; q = nearest_points(ln, p)[0]
    nx, nz = p.x - q.x, p.y - q.y; L = math.hypot(nx, nz) or 1; nx, nz = nx / L, nz / L
    dd = ln.project(q); a = ln.interpolate(max(0, dd - 3)); c = ln.interpolate(min(ln.length, dd + 3)); ux, uz = c.x - a.x, c.y - a.y; l2 = math.hypot(ux, uz) or 1
    if L < 0.5: nx, nz = -uz / l2, ux / l2
    off = r['w'] / 2 + 2.6   # on the pavement beside the street, on the station's side
    ex, ez = q.x + nx * off, q.y + nz * off
    # step back if a building is there
    for _ in range(6):
        if not any(B[i][0].buffer(0.8).contains(Point(ex, ez)) for i in bt.query(Point(ex, ez).buffer(2))): break
        ex -= nx * 0.8; ez -= nz * 0.8
    out['stations'].append({'osm': oid, 'n': o['n'], 'e': [round(ex, 2), round(ez, 2), round(-nx, 3), round(-nz, 3)], 'street': r.get('n'), 'node': [o['x'], o['z']], 'dist': round(L, 1)})
json.dump(out, open('culture.json', 'w'), ensure_ascii=False, indent=0)
for k, v in out.items(): print(k, json.dumps(v, ensure_ascii=False)[:600])
