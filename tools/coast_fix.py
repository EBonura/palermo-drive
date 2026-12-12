#!/usr/bin/env python3
"""Sferracavallo to Punta di Barcarello (12 Dec 2026, outskirts lane nord): the baked tiles carry the OSM beach polygons of this shore as sand (area k=sand and the street layer
streets.sand), so the game drew a sand beach with bathers along Via Barcarello. The street photos (Mapillary) and the Esri aerial show a pale limestone shelf with grey rubble and no sand
from the harbour mouth to the Punta: the sand areas whose centre lies in X0..X1, Z0..Z1 are taken out of tiles -15_-19, -15_-20, -14_-20 and -14_-21, and the rock mesh of
src/landmarks/lmc-out-nord-coast.js (the Corallo shore code) goes over the bare ground. The old low walls and fences between Via Barcarello and the sea (3 to 14 m off the
road's centre line, on the sea side) go too, and the two 2.3 m walls on the sea side of the harbour road at Sferracavallo (they hid the sea; the photos show a sea wall of about 1 m) come down to 1 m: the photos show a corten railing there, which the same file draws. 
THIS PATCHES BAKED TILES: world/tiles/-15_-19.json, -15_-20.json, -14_-20.json and -14_-21.json (and rewrites their byte sizes in world/manifest.json). A tile bake overwrites them, so
re-run `python3 tools/coast_fix.py` after any bake that touches those four tiles (and after tools/pave_to_wall.py, tools/road_cross.py and tools/road_edge.py if those are re-run). There is
no list of post-bake steps in tools/ to hook it into (those patch scripts are each run by hand), so this is a manual step. Running it twice changes nothing."""
import json, os, sys
X0, X1, Z0, Z1 = -7450, -6890, -10345, -9420
TILES = ['-15_-19', '-15_-20', '-14_-20', '-14_-21']
LOW_WALLS = [(-7441.2, -9357.1), (-7424.3, -9335.0)]   # first points of the two walls, tile -15_-19
ROAD = [-7397,-9496,-7397,-9507,-7391,-9528,-7386,-9545,-7381,-9556,-7371,-9568,-7331,-9604,-7290,-9641,-7239,-9688,-7209,-9715,-7162,-9759,-7120,-9788,-7065,-9819,-7022,-9849,-6989,-9877,-6948,-9920,-6925,-9948,-6912,-9974,-6907,-10007,-6901,-10055,-6901,-10101,-6909,-10169,-6913,-10207,-6910,-10240,-6908,-10256,-6898,-10299,-6893,-10323]   # Via Barcarello (OSM w1565079016, w286088650), thinned
RP = list(zip(ROAD[0::2], ROAD[1::2]))
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'world', 'tiles')
def cen(p):
    xs, zs = p[0::2], p[1::2]
    return sum(xs) / len(xs), sum(zs) / len(zs)
def inside(p):
    x, z = cen(p)
    return X0 <= x <= X1 and Z0 <= z <= Z1
def seaside(p):
    # (distance, on the sea side?) of the point list p from the road: the sea lies to the west and north of the road here
    best = None
    for q in zip(p[0::2], p[1::2]):
        for (ax, az), (bx, bz) in zip(RP, RP[1:]):
            dx, dz = bx - ax, bz - az; L2 = dx * dx + dz * dz; t = max(0, min(1, ((q[0] - ax) * dx + (q[1] - az) * dz) / L2)); ex, ez = q[0] - ax - dx * t, q[1] - az - dz * t; d = (ex * ex + ez * ez) ** 0.5
            if best is None or d < best[0]: best = (d, ex * -1 + ez * -0.3)
    return best
tot = 0
for t in TILES:
    f = os.path.join(root, t + '.json'); d = json.load(open(f)); n0 = len(d['areas']) + len(d['streets']['sand'])
    d['areas'] = [a for a in d['areas'] if not (a['k'] == 'sand' and inside(a['p']))]
    d['streets']['sand'] = [r for r in d['streets']['sand'] if not inside(r[0])]
    for w in d['fences']:
        if w['k'] == 'w' and any(abs(w['p'][0] - a) < 0.05 and abs(w['p'][1] - b) < 0.05 for a, b in LOW_WALLS) and w['h'] > 1.0: w['h'] = 1.0; n0 += 1   # (counted as a change)
    fe = len(d['fences'])
    d['fences'] = [f for f in d['fences'] if not (3 <= (b := seaside(f['p']))[0] <= 14 and b[1] > 0)]
    n0 += fe; n1 = len(d['areas']) + len(d['streets']['sand']) + len(d['fences'])
    if n1 != n0:
        open(f, 'w').write(json.dumps(d, separators=(',', ':'))); tot += n0 - n1
    print(t, n0 - n1, 'removed')
mf = os.path.join(root, '..', 'manifest.json'); m = json.load(open(mf))   # the manifest carries each tile's byte size (the loading bar)
for t in TILES: m['tiles'][t]['bytes'] = os.path.getsize(os.path.join(root, t + '.json'))
open(mf, 'w').write(json.dumps(m, separators=(',', ':')))
print('total', tot)
