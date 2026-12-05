# Step 4 of tools/schools_bake.py: the hospitals out of the PBF (amenity/building/healthcare = hospital).
# Extract every education site (schools, kindergartens, licei, istituti, university, conservatorio) from the OSM PBF, in game metres.
import osmium, json, sys, math
LAT0, LON0 = 38.11572, 13.36126
KX = math.cos(math.radians(LAT0)) * 111320.0; KZ = 110540.0
X0, Z0, X1, Z1 = -11058.2, -12632.5, 8210, 7817.4
proj = lambda lat, lon: (round((lon - LON0) * KX, 1), round(-(lat - LAT0) * KZ, 1))
AM = {'hospital'}
BL = {'hospital'}
KEYS = ('name', 'amenity', 'building', 'isced:level', 'school:type', 'operator', 'operator:type', 'short_name', 'official_name', 'alt_name', 'addr:street', 'addr:housenumber', 'school', 'landuse', 'leisure', 'grades', 'ref', 'ref:miur', 'wikidata', 'emergency', 'healthcare', 'healthcare:speciality')
class H(osmium.SimpleHandler):
    def __init__(s): super().__init__(); s.out = []
    def keep(s, t): return t.get('amenity') in AM or t.get('building') in BL or t.get('healthcare') == 'hospital'
    def add(s, typ, id_, t, pts):
        xs = [p[0] for p in pts]; zs = [p[1] for p in pts]
        cx, cz = sum(xs) / len(xs), sum(zs) / len(zs)
        if not (X0 <= cx <= X1 and Z0 <= cz <= Z1): return
        s.out.append({'osm': typ + str(id_), 'x': round(cx, 1), 'z': round(cz, 1), 'ring': pts if len(pts) > 2 else None, 'tags': {k: t[k] for k in KEYS if k in t}})
    def node(s, n):
        t = dict(n.tags)
        if t and s.keep(t) and n.location.valid(): s.add('n', n.id, t, [proj(n.location.lat, n.location.lon)])
    def area(s, a):
        t = dict(a.tags)
        if not s.keep(t): return
        try:
            best = None
            for outer in a.outer_rings():
                pts = [proj(nd.lat, nd.lon) for nd in outer if nd.location.valid()]
                if len(pts) >= 3 and (best is None or len(pts) > len(best)): best = pts
            if best: s.add('w' if a.from_way() else 'r', a.orig_id(), t, best[:-1] if best[0] == best[-1] else best)
        except Exception: pass
h = H(); h.apply_file(sys.argv[1], locations=True, idx='flex_mem')
json.dump(h.out, open(sys.argv[2], 'w'))
import collections
print(len(h.out), collections.Counter((o['tags'].get('amenity') or 'bld:' + str(o['tags'].get('building')) , o['osm'][0]) for o in h.out).most_common())
