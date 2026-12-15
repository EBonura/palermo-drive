"""tools/.venv/bin/python tools/tests/san-martino-asphalt.py [--write]

Restore the pinched east edge on Via San Martino. The centre line went
off the asphalt for 45 m and the carriageway narrowed to 1.4 m between
buildings. Esri World Imagery z18, near 38.1052, 13.2982.
"""
import json
from pathlib import Path
import sys
from shapely.geometry import LineString, Polygon, box
from shapely.ops import unary_union


def points(p):
    return list(zip(p[::2], p[1::2]))


def layer(polygons):
    return unary_union([Polygon(points(p[0]), [points(h) for h in p[1:]]).buffer(0) for p in polygons])


path = Path('world/tiles/-12_2.json')
tile = json.loads(path.read_text())
streets = tile['streets']
road, = [r for r in tile['roads'] if r.get('n') == 'Via San Martino']
lane = LineString(points(road['p'])).intersection(box(-5528, 1127, -5505, 1186))
asphalt = streets['asphalt']
old = layer(asphalt)
if '--write' in sys.argv and not old.covers(lane):
    # Replace only the recessed edge. Absorb the detached triangle and
    # narrow verge spur at the bend. Follow the existing kerb at both ends.
    ring, = asphalt[14]
    assert ring[58:62] == [-5511.1, 1186.3, -5512.5, 1180.9]
    assert asphalt[13] == [[-5521.1, 1135.2, -5521.5, 1137.4, -5520.8, 1137.2]]
    assert streets['verge'][4][0][:4] == [-5521.1, 1135.2, -5521.7, 1131.2]
    ring[60:ring.index(-5524.6)] = [
        -5511.9, 1183.3, -5509.5, 1182.7, -5510.8, 1176.5, -5512.2, 1170.1,
        -5513.5, 1163.2, -5514.9, 1156.2, -5516.1, 1149.9, -5517.6, 1143.7,
        -5519, 1137.4, -5520.3, 1131.6, -5522.4, 1127.1, -5522.9, 1125.7, -5523.4, 1125,
    ]
    del asphalt[13]
    del streets['verge'][4]
    new = layer(asphalt)
    added = new.difference(old)
    assert box(-5525, 1124, -5509, 1184).contains(added)
    assert 45 < lane.intersection(added).length < 46
    assert added.distance(layer([[b['p']] for b in tile['buildings']])) > .4
    for kind in ('paving', 'raised', 'green', 'verge', 'water', 'sand'):
        assert added.intersection(layer(streets[kind])).area < .001
    assert all(added.intersection(LineString(points(c))).length == 0 for c in streets['curbs'])
    assert old.difference(new).area < .04

assert Polygon(points(asphalt[13][0])).is_valid
assert layer(asphalt).covers(lane)
if '--write' in sys.argv:
    path.write_text(json.dumps(tile, ensure_ascii=False, separators=(',', ':')))
print('Via San Martino: continuous asphalt through the hairpin')
