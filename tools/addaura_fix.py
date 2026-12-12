#!/usr/bin/env python3
"""Addaura shore (12 Dec 2026, outskirts lane nord): between the Valdesi end of Mondello and Punta Priola the baked tiles carry OSM sand areas (area k=sand and the street layer
streets.sand) along a shore that the Esri aerial shows as a pale limestone shelf with lidos and bathing platforms: the game drew a sand beach with bathers (Valdesi) and sandy
ground round the marina. The sand areas whose centre lies in X0..X1, Z0..Z1 are taken out of tiles -4_-18, -3_-17 and -1_-17, and the rock mesh of
src/landmarks/lmc-out-nord-addaura.js goes over the bare ground. Mondello's beach (x below -2200) and Vergine Maria's beach are outside the box.
THIS PATCHES BAKED TILES: world/tiles/-4_-18.json, -3_-17.json, -1_-17.json (and rewrites their byte sizes in world/manifest.json). A tile bake overwrites them, so re-run
`python3 tools/addaura_fix.py` after any bake that touches those tiles, then `node tools/bake/parking.mjs`. Running it twice changes nothing."""
import json, os
X0, X1, Z0, Z1 = -2200, -250, -9000, -8250
TILES = ['-4_-18', '-3_-17', '-1_-17']
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'world', 'tiles')
def cen(p):
    xs, zs = p[0::2], p[1::2]
    return sum(xs) / len(xs), sum(zs) / len(zs)
def inside(p):
    x, z = cen(p)
    return X0 <= x <= X1 and Z0 <= z <= Z1
tot = 0
for t in TILES:
    f = os.path.join(root, t + '.json'); d = json.load(open(f)); n0 = len(d['areas']) + len(d['streets']['sand'])
    d['areas'] = [a for a in d['areas'] if not (a['k'] == 'sand' and inside(a['p']))]
    d['streets']['sand'] = [r for r in d['streets']['sand'] if not inside(r[0])]
    n1 = len(d['areas']) + len(d['streets']['sand'])
    if n1 != n0: open(f, 'w').write(json.dumps(d, separators=(',', ':'))); tot += n0 - n1
    print(t, n0 - n1, 'removed')
mf = os.path.join(root, '..', 'manifest.json'); m = json.load(open(mf))
for t in TILES: m['tiles'][t]['bytes'] = os.path.getsize(os.path.join(root, t + '.json'))
open(mf, 'w').write(json.dumps(m, separators=(',', ':')))
print('total', tot)
