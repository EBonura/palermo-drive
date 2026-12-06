#!/usr/bin/env python3
"""Pin the ground of the near grids to the surveyed foot elevations of the buildings (a patch over the baked tiles).

    python3 tools/ground_pin.py world X Z R1 R2 [--down] [--dry]

Why: outside the lidar rasters the ground comes from a coarser model that is metres off in places (west of Piazza Don Bosco it stands 7 m above the
feet of the surveyed buildings, `g` in the tile data), and where the lidar starts the two meet in a step: a 20 % slope across a piazza that is flat.
Buildings with a measured roof are drawn at their absolute roof height, so there they were also 7 m too short.
What it does: a smooth surface through the measured building feet (Gaussian weights, SIGMA m, outliers dropped). Where the ground (smoothed the same
way) is more than E0 m off that surface it is replaced by it, in full from E1 m; where the two agree (the lidar) the ground stays as it is, with
its detail. In full within R1 m of (X, Z), fading to nothing at R2. Prints the structures whose baked heights
would need another look (none should be inside).
"""
import glob, json, math, os, sys
import numpy as np

T, CELL = 500, 10.0
SIGMA, E0, E1 = 40.0, 1.0, 2.5


def main():
    world, X, Z, R1, R2 = sys.argv[1], float(sys.argv[2]), float(sys.argv[3]), float(sys.argv[4]), float(sys.argv[5])
    dry = "--dry" in sys.argv
    pad = R2 + 4 * SIGMA
    keys = [(i, j) for i in range(math.floor((X - pad) / T), math.floor((X + pad) / T) + 1) for j in range(math.floor((Z - pad) / T), math.floor((Z + pad) / T) + 1)]
    tiles = {}
    for i, j in keys:
        p = os.path.join(world, "tiles", f"{i}_{j}.json")
        if os.path.exists(p):
            tiles[(i, j)] = json.load(open(p))

    def ground(x, z):
        d = tiles.get((math.floor(x / T), math.floor(z / T)))
        n = d and d.get("near")
        if not n:
            return None
        fx = max(0.0, min(n["nx"] - 1.001, (x - n["x0"]) / n["s"]))
        fz = max(0.0, min(n["nz"] - 1.001, (z - n["z0"]) / n["s"]))
        a, b = int(fx), int(fz)
        tx, tz = fx - a, fz - b
        h, nx = n["h"], n["nx"]
        k = b * nx + a
        return (h[k] * (1 - tx) + h[k + 1] * tx) * (1 - tz) + (h[k + nx] * (1 - tx) + h[k + nx + 1] * tx) * tz

    pts = []
    for (i, j), d in tiles.items():
        for b in d.get("buildings", []):
            if "g" not in b:
                continue
            p = b["p"]
            cx, cz = sum(p[0::2]) / (len(p) / 2), sum(p[1::2]) / (len(p) / 2)
            if not (i * T <= cx < i * T + T and j * T <= cz < j * T + T):
                continue
            g = ground(cx, cz)
            if g is not None and abs(b["g"] - g) < 25:
                pts.append((cx, cz, b["g"]))
    pts = np.array(pts)
    x0, z0 = X - pad, Z - pad
    n = int(2 * pad / CELL) + 1
    r = int(3 * SIGMA / CELL)
    kern = np.exp(-0.5 * (np.arange(-r, r + 1) * CELL / SIGMA) ** 2)
    blur = lambda A: np.apply_along_axis(lambda v: np.convolve(v, kern, mode="same"), 1, np.apply_along_axis(lambda v: np.convolve(v, kern, mode="same"), 0, A))

    def surface(P):
        S, W = np.zeros((n, n)), np.zeros((n, n))
        ix, iz = ((P[:, 0] - x0) / CELL).astype(int), ((P[:, 1] - z0) / CELL).astype(int)
        ok = (ix >= 0) & (ix < n) & (iz >= 0) & (iz < n)
        np.add.at(S, (iz[ok], ix[ok]), P[ok, 2])
        np.add.at(W, (iz[ok], ix[ok]), 1.0)
        S, W = blur(S), blur(W)
        return S / np.maximum(W, 1e-9), W

    def sample(F, x, z):
        fx, fz = np.clip((x - x0) / CELL - 0.5, 0, n - 1.001), np.clip((z - z0) / CELL - 0.5, 0, n - 1.001)
        a, b = fx.astype(int), fz.astype(int)
        tx, tz = fx - a, fz - b
        return (F[b, a] * (1 - tx) + F[b, a + 1] * tx) * (1 - tz) + (F[b + 1, a] * (1 - tx) + F[b + 1, a + 1] * tx) * tz

    G, W = surface(pts)
    keep = np.abs(pts[:, 2] - sample(G, pts[:, 0], pts[:, 1])) < 4.0
    G, W = surface(pts[keep])
    # the ground as it is, on the same grid, smoothed the same way
    cx = x0 + (np.arange(n) + 0.5) * CELL
    cz = z0 + (np.arange(n) + 0.5) * CELL
    O = np.array([[(lambda v: np.nan if v is None else v)(ground(x, z)) for x in cx] for z in cz])
    have = ~np.isnan(O)
    Ob = blur(np.where(have, O, 0.0)) / np.maximum(blur(have.astype(float)), 1e-9)
    E = np.abs(G - Ob)
    E[blur(have.astype(float)) / kern.sum() ** 2 < 0.98] = 0.0   # (no ground to compare with: leave it)
    t = np.clip((E - E0) / (E1 - E0), 0, 1)
    Mk = t * t * (3 - 2 * t) * np.clip((W - 0.3) / 1.2, 0, 1)   # (thin evidence: a park, the sea: the ground stays)
    Mk = blur(Mk) / kern.sum() ** 2
    print(f"{len(pts)} measured buildings, {int(keep.sum())} kept; at the centre the ground is {float(sample(Ob, np.array([X]), np.array([Z]))[0]):.1f}, the feet say {float(sample(G, np.array([X]), np.array([Z]))[0]):.1f}")

    def taper(x, z):
        d = np.hypot(x - X, z - Z)
        q = np.clip((R2 - d) / (R2 - R1), 0, 1)
        return q * q * (3 - 2 * q)

    changed = 0
    for (i, j), d in tiles.items():
        nr = d.get("near")
        if not nr:
            continue
        xs = nr["x0"] + np.arange(nr["nx"]) * nr["s"]
        zs = nr["z0"] + np.arange(nr["nz"]) * nr["s"]
        gx, gz = np.meshgrid(xs, zs)
        gx, gz = gx.ravel(), gz.ravel()
        h = np.array(nr["h"], dtype=float)
        c = (sample(G, gx, gz) - h) * sample(Mk, gx, gz) * taper(gx, gz)
        if "--down" in sys.argv:   # only where the ground is too high (the lidar's own pits and cuttings are real)
            c = np.minimum(c, 0.0)
        if np.abs(c).max() < 0.05:
            continue
        for rr in d.get("structs", []):
            p = rr["p"]
            px, pz = np.array(p[0::2]), np.array(p[1::2])
            cs = (sample(G, px, pz) - sample(Ob, px, pz)) * sample(Mk, px, pz) * taper(px, pz)
            if np.abs(cs).max() > 0.3:
                print("  structure", rr["id"], "stands on ground that moves by", round(float(cs.min()), 1), "to", round(float(cs.max()), 1))
        nr["h"] = [round(float(v), 1) for v in h + c]
        changed += 1
        print(f"  tile {i}_{j}: {c.min():+.1f} .. {c.max():+.1f} m")
        if not dry:
            p = os.path.join(world, "tiles", f"{i}_{j}.json")
            with open(p + ".part", "w") as fh:
                json.dump(d, fh, separators=(",", ":"), ensure_ascii=False)
            os.replace(p + ".part", p)
    print(changed, "tiles changed")


if __name__ == "__main__":
    main()
