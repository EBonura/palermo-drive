#!/usr/bin/env python3
"""Via Francesca Morvillo. Check grades after baking or regenerate with --apply.
Recheck rendered coverage using tools/check-terrain-over-road.mjs --names
'Francesca Morvillo' --step 1 through tools/release/withbrowser.sh.
"""
import argparse
import json
import math
from pathlib import Path

from ground_monreale import height, weights

NAME = 'Via Francesca Morvillo'


def segments(road):
    p = road['p']
    for a, b, c, d in zip(p[::2], p[1::2], p[2::2], p[3::2]):
        length = math.hypot(c - a, d - b)
        if length:
            yield a, b, (c-a)/length, (d-b)/length, length


def grade(grid, h, road):
    peak = [0, 0]
    for a, b, dx, dz, length in segments(road):
        for j in range(int(length)+1):
            x, z = a+j*dx, b+j*dz
            if math.hypot(x-2210, z-7325) >= 185:
                continue
            w = 3 if road['w'] in (6, 8) else 2
            for off in range(-w, w+1):
                xx, zz = x-dz*off, z+dx*off
                y = height(h, weights(grid, xx, zz))
                y2 = height(h, weights(grid, xx+dx*2, zz+dz*2))
                i = int(off != 0)
                peak[i] = max(peak[i], abs(y2-y))
    return peak


def crossfall(grid, h, road):
    differences = []
    for a, b, dx, dz, length in segments(road):
        for j in range(int(length)+1):
            x, z = a+j*dx, b+j*dz
            if 7240 < z < 7404:
                left = height(h, weights(grid, x+2*dz, z-2*dx))
                right = height(h, weights(grid, x-2*dz, z+2*dx))
                differences.append(abs(left-right))
    return max(differences), sum(differences)/len(differences)


def acceptable(peaks, cross):
    return peaks[0] < .56 and peaks[1] < .65 and cross[0] < .55 and cross[1] < .25


def solve(grid, h, road, corners, roads):
    import numpy as np
    # Suppress the alternating road shelf heights that put the 5 m terrain
    # triangles above the finer asphalt. Stop before Via Paolo Borsellino.
    nodes = {}
    for i in range(len(h)):
        x, z = 2000+5*(i % 101), 7000+5*(i // 101)
        if not (2145 < x < 2285 and 7230 < z < 7410):
            continue
        distance = math.inf
        for a, b, dx, dz, length in segments(road):
            u = min(length, max(0, (x-a)*dx+(z-b)*dz))
            distance = min(distance, math.hypot(x-a-u*dx, z-b-u*dz))
        if distance < 10:
            nodes[i] = distance
    index = {i: k for k, i in enumerate(nodes)}
    rows, targets, limits = [], [], []

    def add(stencil, scale, preserve=False, limit=math.inf):
        row = np.zeros(len(nodes))
        for i, v in stencil.items():
            if i in nodes:
                row[index[i]] = v*scale
        if row.any():
            rows.append(row)
            limits.append(limit*scale)
            targets.append(0 if preserve else -scale*height(h, stencil))

    for i, d in nodes.items():
        for step in (1, 101, 100, 102):
            scale = (1 if step in (1, 101) else .4)*(1-d/11)
            add({i: 2, i-step: -1, i+step: -1}, scale)
    def difference(x, z, xx, zz, scale, limit):
        p = weights(grid, x, z)
        for k, v in weights(grid, xx, zz).items():
            p[k] = p.get(k, 0) - v
        add(p, scale, limit=limit)

    # Limit crossfall across both wheel tracks. Protect intersecting
    # streets so the fit cannot move a sharp step onto a side road.
    for r in roads:
        main = r is road
        peaks = grade(grid, h, r)
        for a, b, dx, dz, length in segments(r):
            for j in range(int(length)+1):
                x, z = a+j*dx, b+j*dz
                if not (2130 < x < 2300 and 7215 < z < 7425):
                    continue
                if main and 7240 < z < 7404:
                    difference(x+2*dz, z-2*dx, x-2*dz, z+2*dx, 1.5, .5)
                w = 3 if r['w'] in (6, 8) else 2
                for off in range(-w, w+1):
                    xx, zz = x-dz*off, z+dx*off
                    limit = .48 if main else max(.05, peaks[int(off != 0)]-.1)
                    difference(xx, zz, xx+2*dx, zz+2*dz, .4, limit)

    for point in corners:
        add(point, 5, preserve=True, limit=.14)
    a = np.array(rows)
    penalty = np.ones(len(rows))
    for _ in range(6):
        delta = np.linalg.solve(a.T @ (a*penalty[:, None]) + np.eye(len(nodes))*.1,
                                a.T @ (penalty*targets))
        ratio = abs(a @ delta - targets) / limits
        penalty = np.maximum(penalty, np.minimum(500, penalty*ratio**2))
    out = h.copy()
    for i, change in zip(nodes, delta):
        out[i] = round(float(h[i]+change), 1)
    return out


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--tile', type=Path, default=Path(__file__).resolve().parents[1]/'world/tiles/4_14.json')
    args = parser.parse_args()
    raw = args.tile.read_text()
    tile = json.loads(raw)
    grid = tile['near']
    assert [grid[k] for k in ('x0','z0','s','nx','nz')] == [2000,7000,5,101,101]
    h = grid['h']
    road, = [r for r in tile['roads'] if r.get('n') == NAME]
    before = grade(grid, h, road)
    print('Peak rise over 2 m at centre and across lanes', before)
    cross = crossfall(grid, h, road)
    print('Crossfall over 4 m, peak and mean', cross)
    if acceptable(before, cross):
        return
    if not args.apply:
        raise SystemExit('Inspect terrain over road before applying the correction')
    corners = [weights(grid, x, z) for b in tile['buildings']
               for x, z in zip(b['p'][::2], b['p'][1::2])]
    out = solve(grid, h, road, corners, tile["roads"])
    assert all(h[i] == out[i] for i in range(len(h)) if i%101 in (0,100) or i//101 in (0,100))
    assert max(abs(height(h, p)-height(out, p)) for p in corners) < .2
    for r in tile['roads']:
        for old, new in zip(grade(grid, h, r), grade(grid, out, r)):
            if new > old + .001:
                raise ValueError((r.get('n'), old, new))
    after = grade(grid, out, road)
    assert acceptable(after, crossfall(grid, out, road))
    print('Corrected', after)
    grid['h'] = out
    text = raw.replace(json.dumps(h, separators=(',', ':')), json.dumps(out, separators=(',', ':')), 1)
    assert json.loads(text) == tile
    args.tile.write_text(text)


if __name__ == '__main__':
    main()
