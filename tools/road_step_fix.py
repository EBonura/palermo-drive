#!/usr/bin/env python3
"""Lower the ground points that stand on the edge of a road.

usage: tools/road_step_fix.py "<road name>" <tile> [<tile> ...]

On a road cut into a hillside the bank starts at the first 5 m ground point beyond the carriageway. Where that point was
still inside the asphalt, the bank came up through the road (Lungomare Cristoforo Colombo at Punta Priola and below the
Addaura). Points within 4.6 m of the half width of the road that stand over the centre line are brought down to it. Run it again after a bake.
Only the heights change, and the file keeps its byte size (world/manifest.json lists it)."""
import json, math, re, sys

name, keys = sys.argv[1], sys.argv[2:]
for k in keys:
    f = f'world/tiles/{k}.json'
    text = open(f).read(); d = json.loads(text); n = d['near']; h = n['h']; x0, z0, s, nx = n['x0'], n['z0'], n['s'], n['nx']
    def ground(x, z):
        i, j = min(nx - 1.001, max(0, (x - x0) / s)), min(n['nz'] - 1.001, max(0, (z - z0) / s)); a, b = int(i), int(j); u, v = i - a, j - b
        return (h[b * nx + a] * (1 - u) + h[b * nx + a + 1] * u) * (1 - v) + (h[(b + 1) * nx + a] * (1 - u) + h[(b + 1) * nx + a + 1] * u) * v
    segs = [(p[i], p[i + 1], p[i + 2], p[i + 3], r.get('cw', r['w'])) for r in d['roads'] if r.get('n') == name for p in [r['p']] for i in range(0, len(p) - 2, 2)]
    new = h[:]
    for q, y in enumerate(h):
        x, z = x0 + q % nx * s, z0 + q // nx * s; best = None
        for ax, az, bx, bz, w in segs:
            dx, dz = bx - ax, bz - az; t = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz or 1))); c = math.hypot(x - ax - dx * t, z - az - dz * t)
            if best is None or c < best[0]: best = (c, ax + dx * t, az + dz * t, w)
        if best and best[0] < best[3] / 2 + 4.6:
            # the lowest of the centre line: at a point already lifted by the bank it would be too high
            _, cx, cz, w = best; road = min(ground(cx + a, cz + b) for a in (-2, 0, 2) for b in (-2, 0, 2))
            if y > road + 0.35: new[q] = round(road, 1)
    m = re.search(r'"near":\{[^{}]*?"h":\[([^\]]*)\]', text); parts = m.group(1).split(','); done = 0
    assert len(parts) == len(h)
    for q in range(len(h)):
        if new[q] != h[q]:
            t = f'{new[q]:g}'; w = len(parts[q])
            if len(t) < w: t = f'{new[q]:.{w - len(t) + (0 if "." in t else -1)}f}' if '.' not in t else t + '0' * (w - len(t))
            assert len(t) == w, (parts[q], t); parts[q] = t; done += 1
    out = text[:m.start(1)] + ','.join(parts) + text[m.end(1):]
    assert len(out) == len(text) and json.loads(out)['near']['h'] is not None
    open(f, 'w').write(out); print(k, done, 'points lowered')
