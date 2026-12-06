#!/usr/bin/env python3
"""Pin the ground of the whole city to the surveyed foot elevations of its buildings (a patch over the baked tiles).

    python3 tools/ground_pin_city.py world [--dry]

Why: outside the lidar rasters the ground comes from a coarser model that stands 3 to 8 m above the surveyed feet of the buildings (`g` in the tile
data) over most of the outskirts; where the lidar starts the two meet in a step (the false slope of Piazza Don Bosco, tools/ground_pin.py).
What it does, on one 10 m grid over the whole map:
  * under each measured building, its foot against the ground there; those differences smoothed (Gaussian, SIGMA m, outliers dropped). Where a few
    buildings agree that the ground stands more than E0 m too high it is lowered by that much, in full from E1 m, keeping its own detail. Where
    they agree with it (the lidar) nothing moves. The coarse model is a surface model: it is too high where there are buildings, not in the fields.
  * between built patches close to each other (a wide road, a yard) the lowering is carried across (WIDE m) and fades out beyond, so a street does
    not roll from block to block.
  * only ever down: the pits and cuttings of the lidar are real.
Then the baked heights that sit on that ground move with it: the ends of bridges and tunnels, river floors, tunnel approaches (structs), and the
far terrain grid of the manifest. Run tools/bridge_profiles.py afterwards (it reads the ground).
"""
import json, math, os, sys
import numpy as np

T, CELL = 500, 10.0
SIGMA, WIDE, E0, E1, DEEPEST = 40.0, 90.0, 1.0, 2.5, 12.0


def gk(sig):
    r = int(3 * sig / CELL)
    k = np.exp(-0.5 * (np.arange(-r, r + 1) * CELL / sig) ** 2)
    return k


def blur(A, k):
    f = lambda v: np.convolve(v, k, mode="same")
    return np.apply_along_axis(f, 1, np.apply_along_axis(f, 0, A))


def main():
    world = sys.argv[1]
    dry = "--dry" in sys.argv
    tdir = os.path.join(world, "tiles")
    names = sorted(f[:-5] for f in os.listdir(tdir) if f.endswith(".json"))
    ij = [tuple(map(int, n.split("_"))) for n in names]
    i0, i1 = min(a for a, _ in ij), max(a for a, _ in ij) + 1
    j0, j1 = min(b for _, b in ij), max(b for _, b in ij) + 1
    x0, z0 = i0 * T, j0 * T
    nx, nz = int((i1 - i0) * T / CELL) + 1, int((j1 - j0) * T / CELL) + 1
    O = np.full((nz, nx), np.nan)
    pts = []

    def bil(n, x, z):
        fx = np.clip((x - n["x0"]) / n["s"], 0, n["nx"] - 1.001)
        fz = np.clip((z - n["z0"]) / n["s"], 0, n["nz"] - 1.001)
        a, b = fx.astype(int), fz.astype(int)
        tx, tz = fx - a, fz - b
        h = n["H"]
        return (h[b, a] * (1 - tx) + h[b, a + 1] * tx) * (1 - tz) + (h[b + 1, a] * (1 - tx) + h[b + 1, a + 1] * tx) * tz

    for name, (i, j) in zip(names, ij):
        d = json.load(open(os.path.join(tdir, name + ".json")))
        n = d.get("near")
        if not n:
            continue
        n["H"] = np.array(n["h"], dtype=float).reshape(n["nz"], n["nx"])
        a, b = int((i * T - x0) / CELL), int((j * T - z0) / CELL)
        m = int(T / CELL) + 1
        gx, gz = np.meshgrid(i * T + np.arange(m) * CELL, j * T + np.arange(m) * CELL)
        O[b:b + m, a:a + m] = bil(n, gx.ravel(), gz.ravel()).reshape(m, m)
        for bd in d.get("buildings", []):
            if "g" not in bd:
                continue
            p = bd["p"]
            cx, cz = sum(p[0::2]) / (len(p) / 2), sum(p[1::2]) / (len(p) / 2)
            if not (i * T <= cx < i * T + T and j * T <= cz < j * T + T):
                continue
            g = float(bil(n, np.array([cx]), np.array([cz]))[0])
            if abs(bd["g"] - g) < 25:
                pts.append((cx, cz, bd["g"] - g))
    pts = np.array(pts)
    print(len(pts), "measured buildings on a grid of", nx, "x", nz)
    ks, kw = gk(SIGMA), gk(WIDE)

    def surface(P):
        S, W = np.zeros((nz, nx)), np.zeros((nz, nx))
        ix, iz = np.rint((P[:, 0] - x0) / CELL).astype(int), np.rint((P[:, 1] - z0) / CELL).astype(int)
        np.add.at(S, (iz, ix), P[:, 2])
        np.add.at(W, (iz, ix), 1.0)
        S, W = blur(S, ks), blur(W, ks)
        return S / np.maximum(W, 1e-9), W

    def sample(F, x, z):
        fx, fz = np.clip((x - x0) / CELL, 0, nx - 1.001), np.clip((z - z0) / CELL, 0, nz - 1.001)
        a, b = fx.astype(int), fz.astype(int)
        tx, tz = fx - a, fz - b
        return (F[b, a] * (1 - tx) + F[b, a + 1] * tx) * (1 - tz) + (F[b + 1, a] * (1 - tx) + F[b + 1, a + 1] * tx) * tz

    # the feet against the ground under each building, smoothed (a difference: it does not mind a hillside)
    D, W = surface(pts)
    keep = np.abs(pts[:, 2] - sample(D, pts[:, 0], pts[:, 1])) < 4.0
    D, W = surface(pts[keep])
    D = np.maximum(D, -DEEPEST)
    have = ~np.isnan(O)
    full = blur(have.astype(float), ks) / ks.sum() ** 2 > 0.98
    t = np.clip((-D - E0) / (E1 - E0), 0, 1)
    t = t * t * (3 - 2 * t)
    supp = np.clip((W - 1.0) / 1.5, 0, 1) * full   # a few buildings within SIGMA
    M = blur(t * supp, ks) / ks.sum() ** 2         # where the ground takes the lowering of its own buildings
    # between the patches: the lowering of the patches around, weighted by their support, fading out with distance
    sw = blur(supp, kw)
    Cw = blur(np.minimum(D, 0.0) * t * supp, kw) / np.maximum(sw, 1e-9)
    fade = np.clip(sw / kw.sum() ** 2 / 0.15, 0, 1)
    Cw = Cw * fade
    # the correction on the 10 m grid (for the far grid and the structures; the near grids take the surface itself where M says)
    C = M * np.minimum(D, 0.0) + (1 - M) * Cw
    C = np.minimum(C, 0.0)
    C[np.abs(C) < 0.05] = 0.0
    print(f"ground lowered over {(C < -0.5).mean() * nx * nz * CELL * CELL / 1e6:.1f} km2 (of {have.mean() * nx * nz * CELL * CELL / 1e6:.1f} with near ground); more than 3 m over {(C < -3).sum() * CELL * CELL / 1e6:.1f} km2; deepest {C.min():.1f} m")

    def shift_structs(d):
        n = 0
        for r in d.get("structs", []):
            p = np.array(r["p"])
            px, pz = p[0::2], p[1::2]
            c = sample(C, px, pz)
            if np.abs(c).max() < 0.05 and not r.get("rv") and not r.get("ap"):
                continue
            n += 1
            if "y0" in r:
                r["y0"] = round(r["y0"] + float(c[0]), 2)
                r["y1"] = round(r["y1"] + float(c[-1]), 2)
            if "pg" in r and len(r["pg"]) == len(px):
                r["pg"] = [round(v + float(k), 2) for v, k in zip(r["pg"], c)]
            elif "pg" in r:
                cum = np.concatenate([[0], np.cumsum(np.hypot(np.diff(px), np.diff(pz)))])
                ss = np.linspace(0, cum[-1], len(r["pg"]))
                cc = sample(C, np.interp(ss, cum, px), np.interp(ss, cum, pz))
                r["pg"] = [round(v + float(k), 2) for v, k in zip(r["pg"], cc)]
            if "xc" in r and "xg" in r:
                cum = np.concatenate([[0], np.cumsum(np.hypot(np.diff(px), np.diff(pz)))])
                ss = np.array([x[0] for x in r["xc"]], dtype=float)
                cc = sample(C, np.interp(ss, cum, px), np.interp(ss, cum, pz)) if len(ss) else []
                r["xg"] = [round(v + float(k), 2) for v, k in zip(r["xg"], cc)]
            for line, hs in (("ap", "ag"), ("rv", "rf")):
                if line in r and hs in r:
                    for q, hh in zip(r[line], r[hs]):
                        q = np.array(q)
                        cc = sample(C, q[0::2], q[1::2])
                        if len(hh) == len(cc):
                            hh[:] = [round(v + float(k), 2) for v, k in zip(hh, cc)]
            for u in r.get("ud", []) + r.get("uc", []) + r.get("fl", []):   # (rebaked by tools/bridge_profiles.py; moved so a run without it still stands on the ground)
                q = np.array(u["p"])
                cc = sample(C, q[0::2], q[1::2])
                for key in ("f", "g"):
                    if key in u and len(u[key]) == len(cc):
                        u[key] = [round(v + float(k), 2) for v, k in zip(u[key], cc)]
        return n

    changed = ns = 0
    for name, (i, j) in zip(names, ij):
        p = os.path.join(tdir, name + ".json")
        d = json.load(open(p))
        hit = False
        nr = d.get("near")
        if nr:
            gx, gz = np.meshgrid(nr["x0"] + np.arange(nr["nx"]) * nr["s"], nr["z0"] + np.arange(nr["nz"]) * nr["s"])
            gx, gz = gx.ravel(), gz.ravel()
            h = np.array(nr["h"], dtype=float)
            c = sample(C, gx, gz)
            if np.abs(c).max() >= 0.05:
                nr["h"] = [round(float(v), 1) for v in h + c]
                hit = True
                changed += 1
        k = shift_structs(d)
        ns += k
        if (hit or k) and not dry:
            with open(p + ".part", "w") as fh:
                json.dump(d, fh, separators=(",", ":"), ensure_ascii=False)
            os.replace(p + ".part", p)
    print(changed, "tiles changed;", ns, "structure records moved")
    mp = os.path.join(world, "manifest.json")
    m = json.load(open(mp))
    F = m["far"]
    gx, gz = np.meshgrid(F["x0"] + np.arange(F["nx"]) * F["s"], F["z0"] + np.arange(F["nz"]) * F["s"])
    inside = (gx >= x0) & (gx <= x0 + (nx - 1) * CELL) & (gz >= z0) & (gz <= z0 + (nz - 1) * CELL)
    kf = gk(50.0)
    cf = sample(blur(C, kf) / kf.sum() ** 2, gx.ravel(), gz.ravel()) * inside.ravel()
    F["h"] = [round(float(v + c), 1) if abs(c) >= 0.05 else v for v, c in zip(F["h"], cf)]
    print("far grid:", int((np.abs(cf) >= 0.05).sum()), "of", len(cf), "nodes moved")
    if not dry:
        with open(mp + ".part", "w") as fh:
            json.dump(m, fh, separators=(",", ":"), ensure_ascii=False)
        os.replace(mp + ".part", mp)


if __name__ == "__main__":
    main()
