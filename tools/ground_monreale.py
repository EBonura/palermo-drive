#!/usr/bin/env python3
"""Check the SS186 near its uphill switchback and Via Pensabene. Run with
--apply after a fresh terrain bake to repair the two sites (requires NumPy).

At these pinches the branch runs just 8–11 m from the through road, up to 7 m
above or below it. Nearest-road assignment on the 5 m lattice leaves spikes
inside the lanes. Fit both roads together on the existing grid. No runtime LOD
or road geometry changes.
"""
import argparse
import json
import math
from pathlib import Path

SITES = {'-18_12': (-8886, 6258), '-19_13': (-9458, 6679)}
RADIUS = 55


def weights(grid, x, z):
    # Same bilinear sampling as gridSampler in src/city/world.js.
    a = max(0, min(99.999, (x-grid['x0'])/5))
    b = max(0, min(99.999, (z-grid['z0'])/5))
    i = int(b)*101 + int(a)
    u, v = a-int(a), b-int(b)
    return {i: (1-u)*(1-v), i+1: u*(1-v), i+101: (1-u)*v, i+102: u*v}


def height(h, point):
    return sum(h[i]*w for i, w in point.items())


def lanes(tile, cx, cz):
    grid = tile['near']
    for road in tile['roads']:
        p = road['p']
        main = road.get('n') == 'Strada statale di Monreale'
        offsets = (-4.2, -3, -1.5, 0, 1.5, 3, 4.2) if main else (
            (-3, -2, 0, 2, 3) if road['w'] == 6 else (-2, 0, 2))
        for a, b, c, d in zip(p[::2], p[1::2], p[2::2], p[3::2]):
            length = math.hypot(c-a, d-b)
            if not length:
                continue
            dx, dz = (c-a)/length, (d-b)/length
            for j in range(int(length)+1):
                x, z = a + j*dx, b + j*dz
                if math.hypot(x-cx, z-cz) >= RADIUS + 15:
                    continue
                center = weights(grid, x, z)
                for offset in offsets:
                    xx, zz = x-dz*offset, z+dx*offset
                    yield main, offset, center, weights(grid, xx, zz), weights(grid, xx+2*dx, zz+2*dz)


def movable(tile, cx, cz):
    # Hold every node that could contribute to any point under a footprint,
    # including interiors, plus the entire shared tile boundary.
    boxes = []
    for building in tile['buildings']:
        xs, zs = building['p'][::2], building['p'][1::2]
        boxes.append((min(xs)-5, max(xs)+5, min(zs)-5, max(zs)+5))
    grid = tile['near']
    for i in range(len(grid['h'])):
        x = grid['x0'] + i%101*5
        z = grid['z0'] + i//101*5
        distance = math.hypot(x-cx, z-cz)
        if distance >= RADIUS or i%101 in (0, 100) or i//101 in (0, 100):
            continue
        if not any(a < x < b and c < z < d for a, b, c, d in boxes):
            yield i, distance


def fit(h, nodes, samples):
    import numpy as np
    index = {i: k for k, i in enumerate(nodes)}
    rows, targets, limits = [], [], []

    # Weighted linear constraints on corrections, not on absolute elevations.
    def add(point, weight, other=None, target=0, limit=math.inf):
        row = np.zeros(len(index))
        for stencil, sign in ((point, 1), (other or {}, -1)):
            for i, coeff in stencil.items():
                target -= h[i]*coeff*sign
                if i in index:
                    row[index[i]] += sign*coeff
        if row.any():
            rows.append(row*weight)
            targets.append(target*weight)
            limits.append(limit*weight)

    for i, distance in nodes.items():
        # Keep the existing surface, especially around the perimeter. Smooth
        # second differences to avoid kinks just outside the road itself.
        add({i: 1}, .4 + 4*(distance/RADIUS)**6, target=h[i])
        for step in (1, 101):
            add({i: 2}, .25, {i+step: 1, i-step: 1})
    for main, offset, center, point, ahead in samples:
        if not offset:
            add(center, 3 if main else .8, target=height(h, center))
        add(point, 6 if main else 5, ahead, limit=.22 if main else .32 if not offset else .48)
        if offset:
            add(point, 4 if main else 2, center, limit=.45 if main and abs(offset) <= 3 else .85)

    # Increase the penalty for sections that still exceed the target rise
    # over a 2 m run. Independent elevation anchors keep the system full rank.
    matrix = np.array(rows)
    penalty = np.ones(len(rows))
    for _ in range(6):
        delta = np.linalg.solve(matrix.T @ (matrix*penalty[:, None]), matrix.T @ (penalty*targets))
        ratio = abs(matrix @ delta - targets) / limits
        penalty = np.maximum(penalty, np.minimum(100, penalty*ratio**2))
    out = np.array(h, dtype=float)
    out[list(index)] += delta
    return out.round(1).tolist()


def check(h, samples):
    main, side, shoulder = [], [], []
    for through, offset, _, point, ahead in samples:
        rise = abs(height(h, point)-height(h, ahead))
        (main if through else shoulder if offset else side).append(rise)
    print(f'Peak rise over 2 m: SS186 {max(main):.2f}, branches {max(side):.2f}, branch edges {max(shoulder):.2f}')
    return max(main) < .35 and max(side) < .55 and max(shoulder) < .7


def protect_neighbors(tile, center, h, fixed, nodes):
    # Non-movable nodes include the tile seam and every cell under each
    # footprint. Bilinear interpolation stays identical throughout those cells.
    if any(v != fixed[i] for i, v in enumerate(h) if i not in nodes):
        return False
    for road in tile['roads']:
        samples = list(lanes(dict(tile, roads=[road]), *center))
        for edge in (False, True):
            points = [(point, ahead) for _, offset, _, point, ahead in samples if bool(offset) == edge]
            if not points:
                continue

            def peak(values):
                return max(abs(height(values, p)-height(values, q)) for p, q in points)

            if peak(fixed) > peak(h):
                return False
    return True


def process(path, center, apply):
    raw = path.read_text()
    tile = json.loads(raw)
    grid = tile['near']
    h = grid['h']
    assert (grid['nx'], grid['nz'], grid['s'], len(h)) == (101, 101, 5, 10201)
    samples = list(lanes(tile, *center))
    print(path.stem)
    if check(h, samples):
        return
    if not apply:
        raise SystemExit('Excessive steps on the Monreale road. Review the tile before running --apply.')
    nodes = dict(movable(tile, *center))
    fixed = fit(h, nodes, samples)
    if not check(fixed, samples) or not protect_neighbors(tile, center, h, fixed, nodes):
        raise SystemExit('Unsafe correction. Leaving the tile unchanged.')
    grid['h'] = fixed
    result = raw.replace(json.dumps(h, separators=(',', ':')), json.dumps(fixed, separators=(',', ':')), 1)
    if json.loads(result) != tile:
        raise SystemExit('Unexpected tile format.')
    path.write_text(result)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--tiles', type=Path, default=Path(__file__).resolve().parents[1] / 'world/tiles')
    args = parser.parse_args()
    for name, center in SITES.items():
        process(args.tiles / (name + '.json'), center, args.apply)
