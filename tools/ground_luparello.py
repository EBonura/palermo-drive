#!/usr/bin/env python3
"""Check or rebake the fork below Via Al Convento di Baida (--apply needs NumPy).

Check triangulated ground against a packed build with:
tools/release/withbrowser.sh node tools/check-terrain-over-road.mjs --tile -11_0
--names 'Luparello|Convento di Baida|^$' --kinds . --step .5
--offset 0,-1,1,-2,2,-3,3 --cover 0 --circle -5405,438,96 --root BUILD
"""

import argparse
import json
import math
from pathlib import Path

from ground_monreale import weights, height
from ground_morvillo import segments


def zone(x, z):
    u = min(1, max(0, ((x + 5420) + (z - 415)) / 140))
    return math.hypot(x + 5420 - 70 * u, z - 415 - 70 * u) / 23


def profile(grid, h, road, zone=zone):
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


def fit_grade(t, zone, side_weight=0.5):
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

    # Pin the perimeter and reduce curvature and cell twist. The ground is
    # triangulated while pavement follows bilinear heights.
    for i, f in nodes.items():
        add(1.5 + 15 * f**4, (1, {i: 1}), target=h[i], limit=2.15)
        for k in (1, 101):
            add(0.85, (2, {i: 1}), (-1, {i - k: 1, i + k: 1}), limit=0.67 if f < 0.57 else math.inf)
        add(1.8, (1, {i: 1, i + 102: 1}), (-1, {i + 1: 1, i + 101: 1}), limit=0.38 if f < 0.55 else math.inf)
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
                add(3, (1, c), target=height(h, c), limit=1.7)
                for d in range(n // 2 + 1):
                    p = weights(grid, x + v * d, z - u * d)
                    q = weights(grid, x - v * d, z + u * d)
                    if d:
                        add(
                            1.5 if n == 8 else side_weight,
                            (1, p),
                            (-1, q),
                            limit=d * (0.36 if n == 8 else 0.62 if n == 6 else 0.9),
                        )
                        add(1, (1, p), (1, q), (-2, c), limit=0.43)
                    for k in (d, -d) if d else (0,):

                        def at(s):
                            return weights(grid, x + v * k + s * u, z - u * k + s * v)

                        add(
                            3 if not k else 1.2,
                            (1, at(1)),
                            (-1, at(-1)),
                            limit=0.26 if n == 8 else 0.39 if n == 6 else 0.59,
                        )
                        add(1, (1, at(3)), (1, at(-3)), (-2, at(0)), limit=0.38)
    # Iteratively penalise violations, allowing some camber where the
    # narrower branches descend on either side of the main road.
    A = np.array(rows)
    B = np.array(targets)
    P = np.ones(len(rows))
    for _ in range(6):
        D = np.linalg.solve(A.T @ (A * P[:, None]), A.T @ (B * P))
        P = np.maximum(P, np.minimum(300, P * (abs(A @ D - B) / limits) ** 3))
    o = h[:]
    for i, k in idx.items():
        o[i] = h[i] + D[k]

    return o, idx


def solve(t):
    grid, roads = t['near'], t['roads']
    o, idx = fit_grade(t, zone)
    # Project the centre of the steep spur and its crossfalls onto safe bounds.
    for _ in range(18):
        for road in roads:
            if road['p'][:2] != [-5393.5, 440.1]:
                continue
            for a, b, u, v, length in segments(road):
                for j in range(int(length * 2) - 3):
                    x, z = a + j * u * 0.5, b + j * v * 0.5
                    if zone(x, z) > 1.35:
                        continue
                    for p, q, L in [
                        (weights(grid, x, z), weights(grid, x + 2 * u, z + 2 * v), 0.60),
                        (weights(grid, x + 2 * v, z - 2 * u), weights(grid, x - 2 * v, z + 2 * u), 0.59),
                    ]:
                        r = {i: p.get(i, 0) - q.get(i, 0) for i in set(p) | set(q) if i in idx}
                        f = height(o, p) - height(o, q)
                        d = sum(k * k for k in r.values())
                        if d > 0 and abs(f) > L:
                            for i, k in r.items():
                                o[i] -= k * (f - math.copysign(L, f)) / d
    for i in idx:
        o[i] = round(o[i], 1)
    # Correct three quantised cells where the diagonal still protrudes by 1–3 cm.
    for x, z in [(-5385, 455), (-5345, 470), (-5380, 420)]:
        i = (z // 5) * 101 + (x + 5500) // 5
        for di, cm in [(0, 0.1), (102, 0.1), (1, -0.1), (101, -0.1)]:
            o[i + di] = round(o[i + di] + cm, 1)
    return o


def process(root, apply):
    path = root / '-11_0.json'
    raw = path.read_text()
    tile = json.loads(raw)
    grid = tile['near']
    h = grid['h']
    assert (grid['x0'], grid['z0'], grid['s'], grid['nx'], grid['nz']) == (-5500, 0, 5, 101, 101)

    # Key by first point, including the two unnamed service roads.
    limits = {
        (-5393.5, 440.1): (0.64, 0.81, 0.50),
        (-5351, 484.8): (0.37, 0.48, 0.98),
        (-5330.1, 500): (0.41, 0.52, 1.68),
        (-5420.6, 412.5): (0.40, 0.56, 1.66),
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
        raise SystemExit('Check Via Luparello grades before applying.')
    fixed = solve(tile)
    after = metrics(fixed)
    if not acceptable(after) or any(b > a for key in roads for a, b in zip(before[key], after[key])):
        raise SystemExit('Unsafe road correction. No tile written.')
    for i, (old, new) in enumerate(zip(h, fixed)):
        if old == new:
            continue
        assert 0 < i // 101 < 100 and 0 < i % 101 < 100 and abs(old - new) < 3.2
        x, z = -5500 + 5 * (i % 101), 5 * (i // 101)
        # The outer service lane crosses one cell beyond the fit.
        if zone(x, z) >= 1:
            assert x in (-5380, -5375) and z in (420, 425) and abs(old - new) < 0.101
    for b in tile['buildings']:
        for x, z in zip(b['p'][::2], b['p'][1::2]):
            w = weights(grid, x, z)
            assert abs(height(h, w) - height(fixed, w)) < 0.20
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
