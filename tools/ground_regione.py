#!/usr/bin/env python3
"""Check or rebake the three roads at the Via Regione Siciliana fork (--apply needs NumPy).

Check triangulated ground against a packed build with:
tools/release/withbrowser.sh node tools/check-terrain-over-road.mjs --tile -14_6
--names 'Regione Siciliana|^$' --kinds . --step .5
--offset 0,-1,1,-2,2,-3,3,-4,4 --cover 0 --circle -6870,3409,100 --root BUILD
"""

import argparse
import json
import math
from pathlib import Path

from ground_monreale import weights, height
from ground_morvillo import segments


def zone(x, z):
    return min(
        math.hypot((x + 6880) / 31, (z - 3424) / 55),
        math.hypot((x + 6919) / 51, (z - 3362) / 46),
        math.hypot((x + 6844) / 27, (z - 3426) / 27),
        math.hypot((x + 6942) / 22, (z - 3354) / 21),
    )


def profile(grid, h, road):
    # Peak centre and lane rise per 2 m, then height difference 2 m each side.
    peak = [0, 0, 0]
    for a, b, dx, dz, length in segments(road):
        for j in range(int(2 * (length - 2)) + 1):
            x, z = a + j * dx / 2, b + j * dz / 2
            if zone(x, z) > 1.3:
                continue
            left = height(h, weights(grid, x - 2 * dz, z + 2 * dx))
            right = height(h, weights(grid, x + 2 * dz, z - 2 * dx))
            peak[2] = max(peak[2], abs(left - right))
            for off in range(-3, 4):
                u, v = x + off * dz, z - off * dx
                rise = height(h, weights(grid, u + 2 * dx, v + 2 * dz)) - height(h, weights(grid, u, v))
                k = int(off != 0)
                peak[k] = max(peak[k], abs(rise))
    print(road.get('n', 'Branch'), road['p'][:2], ' '.join(f'{n:.3f}' for n in peak))
    return peak


def solve(t):
    import numpy as np

    grid = t['near']
    h = grid['h']
    roads = t['roads']

    def pos(i):
        return grid['x0'] + 5 * (i % 101), grid['z0'] + 5 * (i // 101)

    nodes = {i: zone(*pos(i)) for i in range(len(h)) if zone(*pos(i)) < 1 and 0 < i // 101 < 100}
    idx = {i: k for k, i in enumerate(nodes)}
    rows = []
    targets = []
    limits = []

    def add(w, *terms, target=0, limit=math.inf):
        row = np.zeros(len(idx))
        for s, p in terms:
            target -= s * height(h, p)
            for i, v in p.items():
                if i in idx:
                    row[idx[i]] += s * v
        if row.any():
            rows.append(row * w)
            targets.append(target * w)
            limits.append(limit * w)

    # Taper into the surrounding hillside and limit curvature and diagonal
    # twist. Terrain triangles and bilinear street heights diverge on twists.
    for i, f in nodes.items():
        add(0.45 + 10 * f**6, (1, {i: 1}), target=h[i], limit=4.9)
        for k in (1, 101):
            add(2.3, (2, {i: 1}), (-1, {i - k: 1, i + k: 1}), limit=0.30 if f < 0.84 else math.inf)
        add(5, (1, {i: 1, i + 102: 1}), (-1, {i + 1: 1, i + 101: 1}), limit=0.14 if f < 0.84 else math.inf)
    for b in t['buildings']:
        for x, z in zip(b['p'][::2], b['p'][1::2]):
            p = weights(grid, x, z)
            add(20, (1, p), target=height(h, p), limit=0.095)
    for road in roads:
        n = road['w']
        for a, b, u, v, length in segments(road):
            for j in range(int(length) + 1):
                x, z = a + u * j, b + v * j
                if zone(x, z) > 1.32:
                    continue
                c = weights(grid, x, z)
                add(1, (1, c), target=height(h, c), limit=2.8)
                for d in range(n // 2 + 1):
                    p = weights(grid, x + v * d, z - u * d)
                    q = weights(grid, x - v * d, z + u * d)
                    if d:
                        add(
                            4 if n == 8 else 2.6,
                            (1, p),
                            (-1, q),
                            limit=d * (0.19 if n == 8 else 0.39 if n == 6 else 0.9),
                        )
                        add(1, (1, p), (1, q), (-2, c), limit=0.43)
                    for k in (d, -d) if d else (0,):

                        def at(s):
                            return weights(grid, x + v * k + s * u, z - u * k + s * v)

                        add(
                            (6 if n == 6 else 9) if not k else 1.2,
                            (1, at(1)),
                            (-1, at(-1)),
                            limit=0.16 if n == 8 else 0.39 if n == 6 else 0.59,
                        )
                        add(1, (1, at(3)), (1, at(-3)), (-2, at(0)), limit=0.38)
    # Penalise excessive camber and grades in successive least-squares fits.
    A = np.array(rows)
    B = np.array(targets)
    P = np.ones(len(rows))
    for _ in range(6):
        D = np.linalg.solve(A.T @ (A * P[:, None]), A.T @ (B * P))
        P = np.maximum(P, np.minimum(300, P * (abs(A @ D - B) / limits) ** 3))
    o = h[:]
    for i, k in idx.items():
        o[i] = h[i] + D[k]

    # Project steep centreline samples back inside the grade limits.
    for _ in range(8):
        for road in roads:
            limit = 0.41 if road['w'] == 8 else 0.70
            for a, b, u, v, length in segments(road):
                for j in range(int(length * 2) - 3):
                    x, z = a + j * u * 0.5, b + j * v * 0.5
                    if zone(x, z) > 1.2:
                        continue
                    p, q = weights(grid, x, z), weights(grid, x + 2 * u, z + 2 * v)
                    r = {i: p.get(i, 0) - q.get(i, 0) for i in set(p) | set(q) if i in idx}
                    f = height(o, p) - height(o, q)
                    d = sum(k * k for k in r.values())
                    if d > 0 and abs(f) > limit:
                        for i, k in r.items():
                            o[i] -= k * (f - math.copysign(limit, f)) / d
    for _ in range(6):
        # Soften the hairpins without extending to nearby building lots.
        smooth = o[:]
        for i in idx:
            x, z = pos(i)
            weight = max(
                0,
                max(
                    min(1, 2 - math.hypot(x - a, z - b) / r)
                    for a, b, r in [
                        (-6935, 3353, 10),
                        (-6920, 3341, 9),
                        (-6892, 3372, 7),
                        (-6907, 3382, 10),
                        (-6850, 3431, 6),
                    ]
                ),
            )
            smooth[i] += (
                weight
                * ((o[i - 1] + o[i + 1] + o[i - 101] + o[i + 101]) / 4 - o[i])
                * (0.05 if x > -6860 else 0.6)
            )
        o = smooth
    for i in idx:
        o[i] = round(o[i], 1)
    # Decimetre corrections on the south lane edge and the east hairpin
    # after checking the packed mesh against the final quantised grid.
    o[95 * 101 + 21] = round(o[95 * 101 + 21] - 0.1, 1)
    o[86 * 101 + 30] = round(o[86 * 101 + 30] - 0.4, 1)
    o[87 * 101 + 29] = round(o[87 * 101 + 29] - 0.1, 1)
    o[85 * 101 + 31] = round(o[85 * 101 + 31] - 0.1, 1)
    for i in [86 * 101 + 29, 85 * 101 + 30, 86 * 101 + 28]:
        o[i] = round(o[i] - 0.2, 1)
    return o


def process(root, apply):
    path = root / '-14_6.json'
    raw = path.read_text()
    tile = json.loads(raw)
    grid = tile['near']
    h = grid['h']
    assert (grid['x0'], grid['z0'], grid['s'], grid['nx'], grid['nz']) == (-7000, 3000, 5, 101, 101)

    limits = {
        (-7000, 3275.4): (0.85, 1.06, 1.88),
        (-6906.7, 3500): (0.41, 0.56, 0.41),
        (-6871.7, 3400.8): (0.77, 1.13, 1.20),
    }
    roads = {tuple(r['p'][:2]): r for r in tile['roads'] if tuple(r['p'][:2]) in limits}
    assert roads.keys() == limits.keys()

    def metrics(heights):
        return {key: profile(grid, heights, road) for key, road in roads.items()}

    def acceptable(measured):
        return all(a <= b for key, row in measured.items() for a, b in zip(row, limits[key]))

    before = metrics(h)
    if acceptable(before):
        return
    if not apply:
        raise SystemExit('Check Via Regione Siciliana grades before applying.')
    fixed = solve(tile)
    after = metrics(fixed)
    # Allow a centimetre of sampling variance after rounding heights to 0.1 m.
    if not acceptable(after) or any(b > a + 0.01 for key in roads for a, b in zip(before[key], after[key])):
        raise SystemExit('Unsafe road correction. No tile written.')
    for i, (old, new) in enumerate(zip(h, fixed)):
        if old == new:
            continue
        assert 0 < i // 101 < 100 and 0 < i % 101 < 100 and abs(old - new) < 7.2
        assert zone(-7000 + 5 * (i % 101), 3000 + 5 * (i // 101)) < 1 or (
            i == 95 * 101 + 21 and abs(old - new) < 0.101
        )
    for b in tile['buildings']:
        for x, z in zip(b['p'][::2], b['p'][1::2]):
            w = weights(grid, x, z)
            assert abs(height(h, w) - height(fixed, w)) < 0.05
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
