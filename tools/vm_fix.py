#!/usr/bin/env python3
"""Vergine Maria coast road (12 Dec 2026, outskirts lane est): Via Cristoforo Colombo between Addaura and the Vergine Maria beach has, in the Mapillary street photos (330142125156829,
1208747896235531, 511524526698443, 768307383888039), a continuous low parapet wall (about 0.7 m, plain concrete or stone) on the sea side, a few metres beyond the carriageway edge. The
baked tiles carry walls there only in patches, so between about z -7330 and z -5850 the sea side was open scrub. This adds wall pieces (kind w, 0.8 m) along the road's sea side (7 m east of the
centre line) wherever no mapped wall or retaining wall stands within 14 m east of it; src/walls/fence-walls.js then reads them as the sea parapet (open water within 70 m). Pieces are cut at tile borders.
THIS PATCHES BAKED TILES: world/tiles/0_-15, 0_-14, 0_-13, 0_-12 .json and their byte sizes in world/manifest.json. A tile bake overwrites them: re-run this after any bake, then `node tools/bake/parking.mjs`.
Running it twice changes nothing (pieces it added are marked 'vm': 1 and replaced)."""
import json, math, os
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'world', 'tiles')
TILES = ['0_-15', '0_-14', '0_-13', '0_-12']
Z0, Z1, OFF, STEP = -7330, -5850, 7.0, 5.0
data = {t: json.load(open(os.path.join(root, t + '.json'))) for t in TILES}
for d in data.values(): d['fences'] = [f for f in d.get('fences', []) if not f.get('vm')]
pts = sorted({(r['p'][i], r['p'][i + 1]) for d in data.values() for r in d['roads'] if r['k'] == 'secondary' and r['w'] >= 10 for i in range(0, len(r['p']), 2) if Z0 - 40 < r['p'][i + 1] < Z1 + 40}, key=lambda q: q[1])
allf = [f for d in data.values() for f in d['fences']]
def covered(x, z):
    for f in allf:
        p = f['p']
        for i in range(0, len(p) - 2, 2):
            ax, az, bx, bz = p[i], p[i + 1], p[i + 2], p[i + 3]; dx, dz = bx - ax, bz - az; L2 = dx * dx + dz * dz or 1
            t = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / L2)); qx, qz = ax + dx * t, az + dz * t
            if math.hypot(qx - x, qz - z) < 14 and qx > x + 0.5: return True
    return False
samples = []   # (x, z) of the wall line, every STEP m along the centre line
for (ax, az), (bx, bz) in zip(pts, pts[1:]):
    L = math.hypot(bx - ax, bz - az); n = max(1, int(L // STEP)); tx, tz = (bx - ax) / L, (bz - az) / L
    nx, nz = (tz, -tx) if tz > 0 else (-tz, tx)   # the sea is east: pick the normal with nx > 0
    if nx < 0: nx, nz = -nx, -nz
    for k in range(n):
        cx, cz = ax + tx * k * L / n, az + tz * k * L / n
        if Z0 <= cz <= Z1: samples.append((cx + nx * OFF, cz + nz * OFF, covered(cx, cz)))
runs, cur = [], []
for x, z, c in samples:
    if c:
        if len(cur) >= 4: runs.append(cur)
        cur = []
    else: cur.append((x, z))
if len(cur) >= 4: runs.append(cur)
added = {t: 0 for t in TILES}
for run in runs:
    # cut at tile borders (z multiples of 500) and at 60 m
    piece = [run[0]]
    for q in run[1:]:
        j0, j1 = math.floor(piece[-1][1] / 500), math.floor(q[1] / 500)
        piece.append(q)
        if j0 != j1 or len(piece) >= 12:
            tj = math.floor(piece[0][1] / 500); t = f'0_{tj}'
            if t in data and len(piece) > 1:
                data[t]['fences'].append({'k': 'w', 'h': 0.8, 's': 0, 'vm': 1, 'p': [round(v, 1) for pt in piece for v in pt]}); added[t] += 1
            piece = [q]
    if len(piece) > 1:
        t = f'0_{math.floor(piece[0][1] / 500)}'
        if t in data: data[t]['fences'].append({'k': 'w', 'h': 0.8, 's': 0, 'vm': 1, 'p': [round(v, 1) for pt in piece for v in pt]}); added[t] += 1
print('runs', len(runs), 'pieces', added)
mf = os.path.join(root, '..', 'manifest.json'); m = json.load(open(mf))
for t, d in data.items():
    f = os.path.join(root, t + '.json'); open(f, 'w').write(json.dumps(d, separators=(',', ':'))); m['tiles'][t]['bytes'] = os.path.getsize(f)
open(mf, 'w').write(json.dumps(m, separators=(',', ':')))
