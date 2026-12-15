#!/usr/bin/env python3
"""Regrade Via Linea Ferrata's closely spaced junctions on a fresh tile with --apply."""
import argparse
import json
import math
from pathlib import Path

from ground_monreale import height, weights
from ground_morvillo import segments


def radius(x, z):
    return math.hypot(x + 8439, z - 7618)


def grade(grid, h, road):
    peak = [0, 0, 0]
    for a, b, u, v, length in segments(road):
        for j in range(int(length * 2) + 1):
            x, z = a + j*u/2, b + j*v/2
            if radius(x, z) > 57:
                continue

            def at(offset, s):
                return height(h, weights(grid, x + offset*v + s*u, z - offset*u + s*v))

            peak[2] = max(peak[2], abs(at(2, 0) - at(-2, 0)))
            for off in range(-3, 4):
                i = int(off != 0)
                peak[i] = max(peak[i], abs(at(off, 1) - at(off, -1)))
    return peak


def profile(tile, h):
    rows = [grade(tile['near'], h, road) for road in tile['roads']]
    return [max(column) for column in zip(*rows)]


def smooth(h):
    # Blend the conflicting road heights over a seven-cell kernel, fading
    # back to the survey before the edge of the junction neighbourhood.
    kernel = [(dy*101 + dx, math.exp(-(dx*dx + dy*dy)/4))
              for dy in range(-3, 4) for dx in range(-3, 4)]
    total = sum(t for _, t in kernel)
    out = h.copy()
    for j in range(3, 98):
        for i in range(3, 98):
            r = radius(i*5 - 8500, j*5 + 7500)
            if r >= 48:
                continue
            p = j*101 + i
            w = min(1, (48-r)/22)
            out[p] = round(h[p]*(1-w) + w*sum(h[p+d]*t for d, t in kernel)/total, 1)
    return out


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--tile', type=Path, default=Path(__file__).resolve().parents[1]/'world/tiles/-17_15.json')
    args = parser.parse_args()
    raw = args.tile.read_text()
    tile = json.loads(raw)
    grid = tile['near']
    h = grid['h']
    assert grid['s'] == 5 and len(h) == 101**2
    assert any(r.get('n') == 'Via Linea Ferrata' for r in tile['roads'])

    def acceptable(peaks):
        print('2 m centre and lane rises, then 4 m crossfall', peaks)
        return 0 < peaks[0] < .26 and peaks[1] < .27 and peaks[2] < .49

    if acceptable(profile(tile, h)):
        return
    if not args.apply:
        raise SystemExit('Check the crossing before rebaking')
    out = smooth(h)
    assert acceptable(profile(tile, out))
    assert max(abs(a-b) for a,b in zip(h,out)) <= .71
    for b in tile['buildings']:
        for x,z in zip(b['p'][::2], b['p'][1::2]):
            w = weights(grid,x,z)
            assert height(h,w) == height(out,w)
    grid['h'] = out
    text = raw.replace(json.dumps(h,separators=(',',':')), json.dumps(out,separators=(',',':')), 1)
    assert json.loads(text) == tile
    args.tile.write_text(text)


if __name__ == '__main__':
    main()
