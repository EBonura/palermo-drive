#!/usr/bin/env python3
"""Check or rebake the A29 median southeast of Galleria Sferracavallo.

At the -9000 seam each deck is smooth along its centre, but the two benches
are almost four metres apart vertically. The 5 m grid used to snap to one
deck or the other across a roughly 1 m median. This made the guardrails
zigzag and exposed terrain triangles through the inner lanes.

Use --apply on the original pair of tiles. Only near.h changes. No runtime
adjustment or extra road geometry is required.
"""
import argparse
import json
import math
from pathlib import Path

NORTH, SOUTH = '-16_-19', '-16_-18'
NAME = 'Autostrada Palermo-Mazara del Vallo'
# Local coordinates along and across the straight portion, in metres.
TX, TZ = .582, .813
NORM = TX*TX + TZ*TZ


def along(x, z):
    return TX*(x+7911) + TZ*(z+9000)


def across(x, z):
    return TZ*(x+7911) - TX*(z+9000)


def edges(p):
    return zip(p[::2], p[1::2], p[2::2], p[3::2])


def section(paths, station):
    # An OSM way can end at a tile boundary or change ID within a tile.
    xs = set()
    for p in paths:
        for x, z, u, v in edges(p):
            a, b = along(x, z), along(u, v)
            if min(a, b) <= station <= max(a, b):
                t = (station-a)/(b-a)
                xs.add(round(across(x+t*(u-x), z+t*(v-z)), 5))
    low, high = sorted(xs)
    assert 13 < high-low < 17
    return low, high


def stencil(x, z):
    # Bilinear lookup on the joined 101 x 201 grid.
    fx, fz = (x+8000)/5, (z+9500)/5
    assert 0 <= fx < 100 and 0 <= fz < 200
    i, u, v = int(fz)*101 + int(fx), fx % 1, fz % 1
    return ((i, (1-u)*(1-v)), (i+1, u*(1-v)), (i+101, (1-u)*v), (i+102, u*v))


def height(h, x, z):
    return sum(h[i]*w for i, w in stencil(x, z))


def protected(tiles):
    # Any node contributing to a bilinear lookup is within 5 m on each
    # world axis. In these rotated coordinates its reach is < 7 m.
    def box(p, pad):
        s = list(map(along, p[::2], p[1::2]))
        d = list(map(across, p[::2], p[1::2]))
        r = 7 + pad
        return min(s)-r, max(s)+r, min(d)-r, max(d)+r

    for tile in tiles:
        for b in tile['buildings']:
            yield box(b['p'], 0)
        for r in tile['roads'] + tile['er'] + tile['structs']:
            if r.get('n') == NAME and r['k'] == 'motorway':
                continue
            for p in [r['p']] + r.get('ap', []):
                for seg in edges(p):
                    yield box(seg, r['w']/2)


def ease(t):
    t = max(0, min(1, t))
    return t*t*(3-2*t)


def ramp(t):
    # Almost constant grade through the long transition, easing at both ends.
    t = max(0, min(1, t))
    if t < .15:
        return .5*t*t/(.15*.85)
    if t > .85:
        return 1-ramp(1-t)
    return (t-.075)/.85


def correct(h, paths, keep):
    out = h.copy()
    for i, y in enumerate(h):
        x, z = -8000+i%101*5, -9500+i//101*5
        s, u = along(x, z), across(x, z)
        if not -66 < s < 167 or abs(u) > 35:
            continue
        a, b = section(paths, s)
        d = u - (a+b)*.5
        if abs(d) >= 21 or any(j <= s <= k and l <= u <= r for j, k, l, r in keep):
            continue
        # Preserve the tunnel mouth elevations. First interpolate the two
        # benches, then transition to a common shelf with a gentle crossfall.
        left, right = [height(h, -7911+(TX*s+TZ*t)/NORM, -9000+(TZ*s-TX*t)/NORM)
                       for t in (a, b)]
        median = left+(right-left)*ease((u-a)/(b-a))
        shelf = (left+right)*.5 - d*.052
        mix = ramp((s+62)/71)*ramp((164-s)/86)
        fade = ease((s+66)/10)*ease((167-s)/18)*ease((21-abs(d))/4)
        out[i] = round(y+(median + (shelf-median)*mix - y)*fade, 1)
    return out


def refine(h, out, paths):
    # Quantisation to decimetres can introduce short steps in the tapers.
    # A change to one grid node affects only the grade samples touching it.
    # Try both adjacent quantised levels, favouring the original on ties.
    guide = {}
    for p in paths:
        for a, b, c, d in edges(p):
            length = math.hypot(c-a, d-b)
            dx, dz = (c-a)/length, (d-b)/length
            for j in range(int(4*length)+1):
                x, z = a+dx*j*.25, b+dz*j*.25
                if not -73 < along(x,z) < 178:
                    continue
                for off in ((0, -3, 3, -5.88, 5.88) if abs(along(x,z)) < 42 else (0,)):
                    coeff = {}
                    for xx, zz, sign in ((x, z, -1), (x+2*dx, z+2*dz, 1)):
                        for i, w in stencil(xx-dz*off, zz+dx*off):
                            coeff[i] = coeff.get(i, 0) + w*sign
                    for i, w in coeff.items():
                        if h[i] != out[i]:
                            guide.setdefault(i, []).append((coeff, w, .12 if off else .075))
    orig = out.copy()
    for _ in range(6):
        count = 0
        for i, rows in guide.items():
            points = [(sum(out[k]*v for k, v in c.items()), w, limit) for c, w, limit in rows]

            def loss(delta):
                penalty = .0015*(out[i]+delta-orig[i])**2
                return sum(max(0, abs(g+w*delta)-limit)**2 for g, w, limit in points) + penalty

            step = min((0, .1, -.1), key=loss)
            if step and abs(out[i]+step-orig[i]) < .21:
                out[i] = round(out[i]+step, 1)
                count += 1
        if not count:
            break


def check(h, paths):
    # Every half metre, check both lane centres, edges and guardrail bands.
    peak = [0., 0., 0.]
    seam = 0
    samples = 0
    for p in paths:
        for a, b, c, d in edges(p):
            length = math.hypot(c-a, d-b)
            dx, dz = (c-a)/length, (d-b)/length
            for j in range(int(2*length)+1):
                x, z = a+dx*j*.5, b+dz*j*.5
                s = along(x, z)
                if not -65 < s < 166:
                    continue
                for off in (0, -3, 3, -5.88, 5.88, -7, 7, -7.5, 7.5, -8):
                    u, v = x-dz*off, z+dx*off
                    rise = abs(height(h, u+2*dx, v+2*dz) - height(h, u, v))
                    k = 0 if not off else 1 if abs(off) <= 6 else 2
                    peak[k] = max(peak[k], rise)
                    if abs(s) < 35 and abs(off) <= 6:
                        seam = max(seam, rise)
                    samples += 1
    assert samples > 9000
    print(f'{samples} samples, peak rise over 2 m: centre {peak[0]:.3f}, lanes {peak[1]:.3f}, '
          f'edges {peak[2]:.3f}, lanes near seam {seam:.3f}')
    return peak[0] < .097 and max(peak) < .60 and seam < .16


def borders(root, grids):
    north, south = grids
    assert north[-101:] == south[:101]
    # All outer neighbours use 5 m spacing except the seaward 10 m tile.
    def edge(name):
        return json.loads((root / (name+'.json')).read_text())['near']['h']

    assert north[:101:2] == edge('-16_-20')[-51:]
    assert south[-101:] == edge('-16_-17')[:101]
    for j, h in zip((-19, -18), grids):
        assert h[0::101] == edge(f'-17_{j}')[100::101]
        assert h[100::101] == edge(f'-15_{j}')[0::101]


def main(root, apply):
    files = [root / (k+'.json') for k in (NORTH, SOUTH)]
    raw = [f.read_text() for f in files]
    tiles = list(map(json.loads, raw))
    for t, z in zip(tiles, (-9500, -9000)):
        g = t['near']
        assert (g['x0'],g['z0'],g['s'],g['nx'],g['nz'],len(g['h'])) == (-8000,z,5,101,101,10201)
    paths = [r['p'] for t in tiles for r in t['roads'] if r.get('n') == NAME and r['k'] == 'motorway']
    grids = [t['near']['h'] for t in tiles]
    borders(root, grids)
    h = grids[0] + grids[1][101:]
    if check(h, paths):
        return
    if not apply:
        raise SystemExit('Excessive A29 road steps. Review both tiles before applying.')
    keep = list(protected(tiles))
    out = correct(h, paths, keep)
    refine(h, out, paths)
    changed = [i for i in range(len(h)) if h[i] != out[i]]
    for i in changed:
        assert 1 < i%101 < 99 and 1 < i//101 < 199
        x, z = -8000+i%101*5, -9500+i//101*5
        assert not any(a <= along(x,z) <= b and c <= across(x,z) <= d for a,b,c,d in keep)
        assert abs(h[i]-out[i]) <= 2.1001
    fixed = [out[:10201], out[-10201:]]
    borders(root, fixed)
    if not check(out, paths):
        raise SystemExit('Unsafe correction. No files written.')
    results = []
    for text, tile, old, new in zip(raw, tiles, grids, fixed):
        tile['near']['h'] = new
        result = text.replace(json.dumps(old,separators=(',',':')), json.dumps(new,separators=(',',':')), 1)
        assert json.loads(result) == tile
        results.append(result)
    print(len(changed), 'unique grid nodes changed, including', sum(i//101 == 100 for i in changed), 'shared nodes')
    for file, text in zip(files, results):
        file.write_text(text)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--tiles', type=Path, default=Path(__file__).resolve().parents[1] / 'world/tiles')
    parser.add_argument('--apply', action='store_true')
    args = parser.parse_args()
    main(args.tiles, args.apply)
