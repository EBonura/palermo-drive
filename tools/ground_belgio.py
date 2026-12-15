#!/usr/bin/env python3
"""Check the Raccordo per Via Belgio after baking. Use --apply on an uncorrected tile.

Four parallel roads share a 5 m lattice here. Choosing the nearest road per node
puts the 6 m retaining wall in the opposite carriageway every second row.
Keep the motorway profiles and ease the service roads onto the same shelf where
the gap is narrower than a cell. No new grid, vertices or per-frame correction.
"""
import argparse
import json
import math
from pathlib import Path


def ease(t):
    t = max(0, min(1, t))
    return t * t * (3 - 2 * t)


def height(h, x, z):
    # Bilinear surface used by gridSampler in src/city/world.js.
    a = max(0, min(99.999, (x + 6500) / 5))
    b = max(0, min(99.999, (z + 8000) / 5))
    i = int(b) * 101 + int(a)
    u, v = a - int(a), b - int(b)
    return ((h[i] * (1-u) + h[i+1] * u) * (1-v)
            + (h[i+101] * (1-u) + h[i+102] * u) * v)


def closest(x, z, path):
    best = math.inf
    for i in range(0, len(path)-2, 2):
        a, b, c, d = path[i:i+4]
        dx, dz = c-a, d-b
        t = max(0, min(1, ((x-a)*dx + (z-b)*dz) / (dx*dx + dz*dz)))
        px, pz = a + dx*t, b + dz*t
        distance = math.hypot(px-x, pz-z)
        if distance < best:
            best, point = distance, (px, pz)
    return best, point


def correct(h, roads, sides):
    out = h.copy()
    for i, original in enumerate(h):
        x, z = -6500 + i % 101 * 5, -8000 + i // 101 * 5
        # End before the overpass and the tile boundary.
        weight = ease((-7500-z)/31) * ease((z+7760)/35)
        if not weight:
            continue
        (a, p, k), (b, q, _) = sorted((*closest(x, z, r), k) for k, r in enumerate(roads))
        if a > 40:
            continue
        y = height(h, *p)
        if a+b < 20:  # between the carriageways, interpolate across the median
            target = y + (height(h, *q)-y) * ease(a/(a+b))
        else:
            _, side = closest(x, z, sides[k])
            gap, _ = closest(*side, roads[k])
            rise = height(h, *side)-y
            # At the pinch keep the shoulder level for 6 m, then allow 3 m
            # of rise. Restore the original service road where it diverges.
            shelf = min(1, max(-1, rise/2)) * 3.0 * ease((a-6)/10)
            bank = rise * ease((a-10)/max(5, gap-17))
            target = y + shelf + (bank-shelf) * ease((gap-17)/11)
            # Fade on the outside of the service lane. A longer shelf
            # rises through the low outbuilding at the foot of the bank.
            weight *= ease((min(40, gap+8)-a)/7) * ease((-6175-x)/12)
        out[i] = round(original + (target-original)*weight, 1)
    return out


def grade(h, paths, offsets):
    """Largest rise over a 2 m run. Sample each lane every metre."""
    peak = 0
    for path in paths:
        count = 0
        for i in range(0, len(path)-2, 2):
            a, b, c, d = path[i:i+4]
            length = math.hypot(c-a, d-b)
            dx, dz = (c-a)/length, (d-b)/length
            for j in range(int(length)+1):
                if not -7725 < b+j*dz < -7525:
                    continue
                count += 1
                for offset in offsets:
                    x, z = a+j*dx-offset*dz, b+j*dz+offset*dx
                    peak = max(peak, abs(height(h, x+2*dx, z+2*dz)-height(h, x, z)))
        assert count > 100
    return peak


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--tile', type=Path, default=Path(__file__).resolve().parents[1] / 'world/tiles/-13_-16.json')
    args = parser.parse_args()
    raw = args.tile.read_text()
    tile = json.loads(raw)
    grid = tile['near']
    assert (grid['x0'], grid['z0'], grid['s'], grid['nx'], grid['nz']) == (-6500, -8000, 5, 101, 101)
    roads = [r['p'] for r in tile['roads'] if r.get('n') == 'Raccordo per Via Belgio']
    sides = [r['p'] for r in tile['roads'] if r.get('n') == 'Viale Regione Siciliana Nord Ovest' and -7500 in r['p'][1::2]]
    walls = [r['p'] for r in tile['fences'] if r['k'] == 'r' and -7500 in r['p'][1::2] and min(r['p'][1::2]) < -7700]
    assert len(roads) == len(sides) == len(walls) == 2
    for group in (roads, sides):
        group.sort(key=lambda p: p[p.index(-7500)-1])

    footprint = next(b for b in tile['buildings'] if b['id'] == 'w285440983')

    def check(h):
        main = grade(h, roads, (-7, -3, 0, 3, 7))
        side = grade(h, sides, (0,))
        wall = grade(h, walls, (0,))
        print(f'Peak rise over 2 m: motorway {main:.2f}, service roads {side:.2f}, retaining walls {wall:.2f}')
        shoulder = grade(h, sides, (-3, 3))
        p = footprint['p']
        clearance = footprint['r'] - max(height(h, x, z) for x, z in zip(p[::2], p[1::2]))
        print(f'Service lane edges {shoulder:.2f}, minimum corner roof clearance {clearance:.2f}')
        return main < 0.4 and side < 0.32 and wall < 0.45 and shoulder < 0.46 and clearance > 0.8

    h = grid['h']
    if check(h):
        return
    if not args.apply:
        raise SystemExit('Excessive road or wall steps. Inspect before applying the correction.')
    fixed = correct(h, roads, sides)
    assert check(fixed)
    assert all(h[i] == fixed[i] for i in range(len(h)) if i % 101 in (0, 100) or i // 101 in (0, 100))
    grid['h'] = fixed
    result = raw.replace(json.dumps(h, separators=(',', ':')), json.dumps(fixed, separators=(',', ':')), 1)
    assert json.loads(result) == tile
    args.tile.write_text(result)


if __name__ == '__main__':
    main()
