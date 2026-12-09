# Step 4b of tools/schools_bake.py: hospital sites -> entries (k hosp) with the pronto soccorso front.
# hospital sites -> entries for src/landmarks/schools-data.js (k 'hosp'): the PS (pronto soccorso) spot from OSM's emergency building, or the main front of the hospitals known to have one
import json, math, sys, glob
from shapely.geometry import Polygon, Point, LineString
from shapely.strtree import STRtree
from shapely.ops import nearest_points
pairs = lambda f: [(f[i], f[i + 1]) for i in range(0, len(f) - 1, 2)]
W = sys.argv[1]; S = json.load(open(sys.argv[2])); raw = {o['osm']: o for o in json.load(open(sys.argv[3]))}
R = []
for fn in glob.glob(W + '/world/tiles/*.json'):
    d = json.load(open(fn))
    for r in d.get('roads', []) + d.get('er', []):
        if len(r['p']) >= 4 and r['k'] not in ('footway', 'steps', 'path', 'track', 'cycleway'): R.append(LineString(pairs(r['p'])))
rt = STRtree(R)
PS_KNOWN = ('Civico', 'Policlinico', 'Cervello', 'Villa Sofia', 'Buccheri', 'Ingrassia', 'bambini')
def front(poly):
    """the wall of poly facing its nearest road: [x, z, nx, nz, len]"""
    c = poly.centroid; best = None
    for i in rt.query(poly.buffer(80)):
        d = R[i].distance(poly)
        if best is None or d < best[0]: best = (d, R[i])
    if not best: return None
    rp = nearest_points(poly.exterior, best[1])[1]
    pts = list(poly.exterior.coords); res = None
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]; L = math.hypot(b[0] - a[0], b[1] - a[1])
        if L < 4: continue
        mx, mz = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2; ux, uz = (b[0] - a[0]) / L, (b[1] - a[1]) / L; nx, nz = uz, -ux
        if poly.contains(Point(mx + nx * 0.5, mz + nz * 0.5)): nx, nz = -nx, -nz
        if (rp.x - mx) * nx + (rp.y - mz) * nz <= 0: continue
        dd = Point(mx, mz).distance(rp) - 0.3 * min(L, 30)
        if res is None or dd < res[0]: res = (dd, [round(mx, 2), round(mz, 2), round(nx, 3), round(nz, 3), round(min(L, 60), 1)])
    return res and res[1]
out = []
for x in S:
    if not x['names']: continue
    o = {'k': 'hosp', 'n': x['names'], 'x': x['x'], 'z': x['z'], 'osm': x['osm'][0]}
    if x['ground']: o['gr'] = 1
    for k in ('gate', 'road', 'rdir', 'rw', 'wall', 'bh', 'street', 'rail', 'rk', 'wb', 'dropF'):
        if k in x: o[k] = x[k]
    em = [raw[m] for m in x['osm'] if raw[m]['tags'].get('emergency') == 'yes' or any(w in (raw[m]['tags'].get('name') or '').lower() for w in ('soccorso', 'emergenz'))]
    em = [m for m in em if m['ring'] and m['osm'] != x['osm'][0] or (m['ring'] and not x['ground'])]
    if em:
        f = front(Polygon(em[0]['ring']).buffer(0))
        if f: o['ps'] = f
    noem = any(raw[m]['tags'].get('emergency') == 'no' for m in x['osm']) or 'aule' in ' '.join(x['names']).lower()
    if noem: o.pop('ps', None)
    if 'ps' not in o and not noem and any(k.lower() in ' '.join(x['names']).lower() for k in PS_KNOWN) and o.get('wall'):
        w = o['wall']; sh = min(9, w[4] / 2 - 2.5) if w[4] > 9 else 0
        o['ps'] = [round(w[0] - w[3] * sh, 2), round(w[1] + w[2] * sh, 2), w[2], w[3], w[4]]   # along the main front, beside the board
    if 'ps' in o and o.get('gate'):
        x0, z0, nx, nz, L = o['ps']; ux, uz = -nz, nx
        if math.hypot(x0 - o['gate'][0], z0 - o['gate'][1]) < 14:   # too near the gate: slide along the front away from it, or give it up
            sgn = 1 if (x0 - o['gate'][0]) * ux + (z0 - o['gate'][1]) * uz >= 0 else -1; moved = False
            for d in (6, 9, 12, 15):
                if d > L / 2 - 4.6: break   # the canopy stays on the front
                qx, qz = x0 + ux * sgn * d, z0 + uz * sgn * d
                if math.hypot(qx - o['gate'][0], qz - o['gate'][1]) >= 14: o['ps'] = [round(qx, 2), round(qz, 2), nx, nz, L]; moved = True; break
            if not moved: o.pop('ps')
    if 'ps' in o and o.get('rail'):
        # the bay and its way out to the street: no railing across it (the canopy is 9.2 m wide and 6 m deep; the way runs on 30 m)
        x0, z0, nx, nz, L = o['ps']; ux, uz = -nz, nx
        zone = Polygon([(x0 + ux * a + nx * b, z0 + uz * a + nz * b) for a, b in ((-6.5, -1), (6.5, -1), (6.5, 30), (-6.5, 30))])
        runs = []
        for r in o['rail']:
            cur = []
            for i in range(0, len(r), 2):
                if zone.contains(Point(r[i], r[i + 1])):
                    if len(cur) >= 4: runs.append(cur)
                    cur = []
                else: cur += [r[i], r[i + 1]]
            if len(cur) >= 4: runs.append(cur)
        o['rail'] = runs
    out.append(o)
json.dump(out, open(sys.argv[4], 'w'), ensure_ascii=False)
for o in out: print(o['n'][:1], 'ps' in o, 'gate' in o, 'wall' in o)
