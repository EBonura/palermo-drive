#!/usr/bin/env python3
"""Check or rebake the two steep Via Pezzingoli junctions (--apply needs NumPy).

Use tools/release/withbrowser.sh node tools/check-terrain-over-road.mjs
--tile -15_12 --names Pezzingoli --step 1 --offset -2 --cover 0
to check the rendered inner lane. Repeat with 0 and 2.
"""
import argparse
import json
import math
from pathlib import Path

from ground_monreale import weights, height
from ground_morvillo import segments

MAIN = 'Via Pezzingoli'


def zone(x, z):
    return min(math.hypot(x+7148, z-6044)/35, math.hypot(x+7205, z-6080)/42)


def distance(roads, x, z):
    closest = math.inf
    for road in roads:
        for a, b, dx, dz, length in segments(road):
            s = min(length, max(0, (x-a)*dx + (z-b)*dz))
            closest = min(closest, math.hypot(x-a-dx*s, z-b-dz*s))
    return closest


def borders(root, h):
    def grid(key):
        return json.loads((root / (key+'.json')).read_text())['near']['h']

    assert h[:101] == grid('-15_11')[-101:] and h[-101:] == grid('-15_13')[:101]
    assert h[::101] == grid('-16_12')[100::101] and h[100::101] == grid('-14_12')[::101]


def profile(grid, h, road):
    # Peak centre and lane rise per 2 m, then height difference 2 m each side.
    peak = [0, 0, 0]
    for a, b, dx, dz, length in segments(road):
        for j in range(int(2*(length-2))+1):
            x, z = a+j*dx/2, b+j*dz/2
            if zone(x, z) > 1.3:
                continue
            left = height(h, weights(grid, x-2*dz, z+2*dx))
            right = height(h, weights(grid, x+2*dz, z-2*dx))
            peak[2] = max(peak[2], abs(left-right))
            for off in range(-3, 4):
                u, v = x+off*dz, z-off*dx
                rise = height(h, weights(grid, u+2*dx, v+2*dz)) - height(h, weights(grid, u, v))
                k = int(off != 0)
                peak[k] = max(peak[k], abs(rise))
    print(road.get('n', 'Branch'), road['p'][:2], ' '.join(f'{n:.3f}' for n in peak))
    return peak


def solve(grid, roads, other):
    import numpy as np
    h = grid['h']
    nodes = {}
    for i in range(len(h)):
        x, z = -7500+5*(i%101), 6000+5*(i//101)
        f = zone(x, z)
        # Leave the straight approach beyond the west branch's bend in place.
        if f >= 1 or (x <= -7225 and z <= 6070):
            continue
        d = distance(roads, x, z)
        if d < 12.5:
            # A bilinear lookup can reach at most 5*sqrt(2) m from a node.
            assert distance(other, x, z) > 7.1 + max(r['w'] for r in other)/2
            nodes[i] = max(f, d/12.5)

    index = {i: k for k, i in enumerate(nodes)}
    rows, targets, limits = [], [], []

    def add(weight, *terms, target=0, limit=math.inf):
        row = np.zeros(len(nodes))
        for sign, stencil in terms:
            for i, c in stencil.items():
                target -= h[i]*c*sign
                if i in index:
                    row[index[i]] += c*sign
        if row.any():
            rows.append(row*weight)
            targets.append(target*weight)
            limits.append(limit*weight)

    for i, f in nodes.items():
        add(.55+7*f**6, (1, {i: 1}), target=h[i])
        x, z = -7500+5*(i%101), 6000+5*(i//101)
        w = 2 if distance(roads, x, z) < 6 else .6
        for k in (1, 101):
            add(w, (1, {i: 2}), (-1, {i-k: 1, i+k: 1}))
        # The terrain splits each cell diagonally, while streets and wheels
        # sample bilinear heights. Limit cell twist under the lanes.
        add(w, (1, {i: 1, i+102: 1}), (-1, {i+1: 1, i+101: 1}),
            limit=.24 if distance(roads, x+2.5, z+2.5) < 4 else math.inf)

    for road in roads:
        main = road.get('n') == MAIN
        for a, b, dx, dz, length in segments(road):
            # The east branch descends nearly 12 m in 48 m to the tile edge.
            grade_limit = .31 if main else .47 if a < -7180 else .59
            for j in range(int(length)+1):
                x, z = a+dx*j, b+dz*j
                if zone(x, z) > 1.3:
                    continue
                c = weights(grid, x, z)
                add(3, (1, c), target=height(h, c))
                for d in range(5 if main else 4):
                    if d:
                        p = weights(grid, x+dz*d, z-dx*d)
                        q = weights(grid, x-dz*d, z+dx*d)
                        add(1.5 if main else .7, (1, p), (-1, q), limit=(.155 if main else .31)*d)
                        add(2, (1, p), (1, q), (-2, c))
                    # Double weight along each centreline.
                    for sign in (-1, 1):
                        u, v = x+dz*d*sign, z-dx*d*sign
                        here = weights(grid, u, v)
                        add(1, (1, here), (-1, weights(grid, u+dx*2, v+dz*2)), limit=grade_limit)
                        add(2.5, (1, weights(grid, u+dx*3, v+dz*3)),
                            (1, weights(grid, u-dx*3, v-dz*3)), (-2, here))

    matrix, targets = np.array(rows), np.array(targets)
    penalty = np.ones(len(rows))
    for _ in range(7):
        delta = np.linalg.solve(matrix.T @ (matrix*penalty[:, None]), matrix.T @ (penalty*targets))
        ratio = abs(matrix @ delta - targets) / limits
        penalty = np.maximum(penalty, np.minimum(180, penalty*ratio**5))
    out = h.copy()
    for i, k in index.items():
        out[i] = round(h[i]+delta[k], 1)
        assert abs(h[i]-out[i]) < 1.21
    return out


def process(root, apply):
    path = root / '-15_12.json'
    raw = path.read_text()
    tile = json.loads(raw)
    grid = tile['near']
    h = grid['h']
    assert (grid['x0'], grid['z0'], grid['s'], grid['nx'], grid['nz']) == (-7500, 6000, 5, 101, 101)
    borders(root, h)
    roads = [r for r in tile['roads'] if r.get('n') == MAIN or r['p'][:2] in
             ([-7193.1, 6075.3], [-7148.2, 6043.9])]
    assert len(roads) == 3
    print('Peak rise per 2 m at centre and lanes, followed by height difference across 4 m')
    before = [profile(grid, h, r) for r in roads]

    def acceptable(metrics):
        for r, values in zip(roads, metrics):
            if r.get('n') == MAIN:
                limits = (.32, .36, .36)
            else:
                limits = (.51, .56, .65) if r['p'][0] < -7180 else (.65, .67, .36)
            if any(a > b for a, b in zip(values, limits)):
                return False
        return True

    if acceptable(before):
        return
    if not apply:
        raise SystemExit('Check Via Pezzingoli grades before applying.')
    # Revisit the fit if the source acquires buildings or structures.
    assert not tile['buildings'] and not tile.get('structs')
    fixed = solve(grid, roads, [r for r in tile['roads'] if r not in roads]+tile['er'])
    borders(root, fixed)
    after = [profile(grid, fixed, r) for r in roads]
    if not acceptable(after) or any(y > x for a, b in zip(before, after) for x, y in zip(a, b)):
        raise SystemExit('Unsafe road correction. No tile written.')
    grid['h'] = fixed
    text = raw.replace(json.dumps(h, separators=(',', ':')), json.dumps(fixed, separators=(',', ':')), 1)
    assert json.loads(text) == tile
    print(sum(a != b for a, b in zip(h, fixed)), 'grid nodes changed')
    path.write_text(text)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--tiles', type=Path, default=Path(__file__).resolve().parents[1] / 'world/tiles')
    parser.add_argument('--apply', action='store_true')
    args = parser.parse_args()
    process(args.tiles, args.apply)
