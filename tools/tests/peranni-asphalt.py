"""tools/.venv/bin/python tools/tests/peranni-asphalt.py [--write]
Verify the unmarked asphalt between the two rows of market stalls, never
the parallel traffic street. Keep every existing tiled surface and tree.
"""
import json
from pathlib import Path
import sys
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import substring, unary_union
from shapely import set_precision, get_parts


def points(a):
    return list(zip(a[::2], a[1::2]))


def polygon(rings):
    return Polygon(points(rings[0]), [points(h) for h in rings[1:] if len(h) >= 6]).buffer(0)


def flat(ring):
    return [round(c, 2) for xy in list(ring.coords)[:-1] for c in xy]


def tile(i, j):
    return json.loads(Path(f'world/tiles/{i}_{j}.json').read_text())


centre = tile(-2, 0)
road, = [r for r in centre['roads'] if r['k'] == 'pedestrian' and r.get('n') == 'Piazza Domenico Peranni']
route = LineString(points(road['p']))
# In the 2013 ATA sheets the open central strip occupies roughly 20
# pixels at 20cm per sample. Leave the stall frontages untouched.
corridor = route.buffer(2, cap_style='flat')
tile_bounds = box(*centre['streets']['aoi'])
assert tile_bounds.contains(corridor)
fixed = []
trees = []
for i in range(-3, 0):
    for j in range(-1, 2):
        t = tile(i, j)
        for layer in ['asphalt','raised','paving','verge','green','water','sand','median']:
            fixed.extend(polygon(p) for p in t['streets'].get(layer, []) if len(p[0]) >= 6)
        fixed.extend(polygon([b['p']]) for b in t['buildings'] if len(b['p']) >= 6)
        trees.extend(Point(q['x'], q['z']) for q in t['props']['items'] if q['k'] == 'tree')
nearby = [g for g in fixed if g.intersects(corridor)]
existing = unary_union(nearby)
roots = [p.buffer(1.05, quad_segs=3) for p in trees if p.distance(corridor)<1.1]
assert len(roots) == 1
gap = corridor.difference(existing).difference(unary_union(roots))
# Limit the length of each section before the renderer triangulates it.
# A single long, thin polygon made Earcut fan out from the tree hole,
# then recursively bisect the lane hundreds of times. Keep joins shared.
parts = []
for i in range(10):
    strip = substring(route, i / 10, (i+1) / 10, normalized=True).buffer(3, cap_style='flat')
    pieces = get_parts(set_precision(gap.intersection(strip), .01))
    parts.extend(p.normalize() for p in pieces if p.geom_type == 'Polygon' and p.area > 1)
surface = unary_union(parts)
assert tile_bounds.contains(surface)
assert surface.intersection(existing).area < .1
assert abs(sum(p.area for p in parts) - surface.area) < .01
assert surface.symmetric_difference(gap).area < 2
assert min(p.distance(surface) for p in trees) >= 1
assert 125 < surface.intersection(route).length < 129
print('area',round(surface.area,2),'covered lane',round(surface.intersection(route).length,2),'nearest tree',round(min(p.distance(surface) for p in trees),2))
code = '''// tools/tests/peranni-asphalt.py --write. Piazza Domenico Peranni,
// pedestrian way https://www.openstreetmap.org/way/40631060 (asphalt).
// Regione Siciliana SITR ATA 2012-13, EPSG:25833, 355516,4219750 to
// 355688,4219922. https://www.sitr.regione.sicilia.it/geoportale/it/metadata/details/608
// Market stalls and trees: https://carapalermo.com/2022/06/08/il-mercato-delle-pulci/
// Only the strip between the stalls. The hole around the tree remains open.
const PERANNI = [
'''
for p in parts:
    rings = [flat(r) for r in [p.exterior, *p.interiors]]
    code += '  '+json.dumps(rings,separators=(',',':'))+',\n'
code += '''];
export const marketAsphalt = (x0, z0) => x0 === -1000 && z0 === 0 ? PERANNI : null;
'''
path = Path('src/roads/peranni-asphalt.js')
if '--write' in sys.argv:
    path.write_text(code)
assert path.read_text() == code
