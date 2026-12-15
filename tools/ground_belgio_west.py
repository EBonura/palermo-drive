#!/usr/bin/env python3
"""Check the western Via Belgio approach. Use --apply on fresh, uncorrected tiles.

Two carriageways and a service road share a narrow bench. At the tile seam
the old nearest-road heights stepped up and down across individual lanes.
Relax the heights on both sides together. Stop before the bridge approaches.
"""
import argparse
import json
import math
from pathlib import Path

from ground_belgio import closest, ease

KEYS = ('-14_-17', '-14_-16')
NAME = 'Raccordo per Via Belgio'
SIDE = 'Viale Regione Siciliana Nord Ovest'


def relax(h, paths):
    import numpy as np
    grid = np.array(h, dtype=float).reshape(201, 101)
    mask = np.zeros_like(grid)
    for j in range(81, 144):
        for i in range(12, 94):
            x, z = i*5-7000, j*5-8500
            distance = min(closest(x, z, p)[0] for p in paths)
            mask[j, i] = ease((14-distance)/6)*ease((z+8090)/35)*ease((-6535-x)/26)
    for _ in range(5):
        p = np.pad(grid, 1, mode='edge')
        mean = (p[1:-1, :-2]+p[1:-1, 2:]+p[:-2, 1:-1]+p[2:, 1:-1])*.25
        grid += mask*(mean-grid)*.85
    return np.round(grid, 1).ravel().tolist()


def height(h, x, z):
    a, b = (x+7000)/5, (z+8500)/5
    i = int(b)*101+int(a)
    u, v = a-int(a), b-int(b)
    return (h[i]*(1-u)+h[i+1]*u)*(1-v)+(h[i+101]*(1-u)+h[i+102]*u)*v


def samples(paths):
    for p in paths:
        for a, b, c, d in zip(p[::2], p[1::2], p[2::2], p[3::2]):
            length = math.hypot(c-a, d-b)
            if length < 1:
                continue
            dx, dz = (c-a)/length, (d-b)/length
            for j in range(int(length)):
                x, z = a+j*dx, b+j*dz
                if z > -8050 and x < -6560:
                    yield x, z, dx, dz


def check(h, main, side):
    def peak(points):
        return max(abs(height(h, x-dz*k, z+dx*k)-height(h, x-dz*k+2*dx, z+dx*k+2*dz))
                   for x, z, dx, dz in points for k in [0, -3.5, 3.5, -5, 5])
    m, s = peak(main), peak(side)
    print(f'Peak rise over 2 m, motorway {m:.3f} m, adjacent corridor {s:.3f} m')
    return m < .25 and s < .49


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--dir', type=Path, default=Path(__file__).resolve().parents[1]/'world/tiles')
    args = parser.parse_args()
    files = [args.dir/(key+'.json') for key in KEYS]
    raw = [f.read_text() for f in files]
    tiles = list(map(json.loads, raw))
    for t, z in zip(tiles, (-8500, -8000)):
        assert [t['near'][k] for k in ('x0','z0','nx','nz','s')] == [-7000,z,101,101,5]
    a, b = [t['near']['h'] for t in tiles]
    assert a[-101:] == b[:101]
    h = a[:-101]+b
    roads, sides = [[r['p'] for t in tiles for r in t['roads'] if r.get('n') == name] for name in (NAME,SIDE)]
    main, side = list(samples(roads)), list(samples(sides))
    assert len(main) >= 600 and len(side) >= 340
    if check(h, main, side):
        return
    if not args.apply:
        raise SystemExit('Inspect road heights before applying the correction')
    q = relax(h, roads)
    assert check(q, main, side)
    assert all(q[i] == v for i,v in enumerate(h) if i%101 in (0,100) or i//101 in (0,200))
    for points, limit in [(main,.35),(side,.14)]:
        assert max(abs(height(h,x,z)-height(q,x,z)) for x,z,_,_ in points) < limit
    output = []
    for t, original, values in zip(tiles,raw,(q[:10201],q[-10201:])):
        old = t['near']['h']
        new = [v if v==w else w for v,w in zip(old,values)]
        updated = original.replace(json.dumps(old,separators=(',',':')),json.dumps(new,separators=(',',':')),1)
        t['near']['h'] = new
        assert json.loads(updated) == t
        output.append(updated)
    for f, text in zip(files, output):
        f.write_text(text)


if __name__ == '__main__':
    main()
