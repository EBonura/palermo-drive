#!/usr/bin/env python3
"""Bridge and flyover profiles for the world tiles (a patch over the structs that tools/structures.py bakes; no shapely needed).

    python3 tools/bridge_profiles.py [world] [--report]

Why: src/roads/bridges.js used to lift every flyover RISE m between its own two ends, whatever its length: a 20 m bridge was a 5.4 m hump with 70 % slopes,
connected decks of one interchange each went down to the ground and up again, and a road that really passes under in a walled trench (the Viale Regione
Siciliana under Corso Calatafimi, Via Pitre, Piazza Einstein, Via Belgio) kept its level while the piazza above became a hill.

What it writes into every road bridge record that crosses over a road (k 'b', not a footway, no river):
  md   'T' trench: the deck keeps the ground's level and the road below sinks in a walled cutting; 'F' flyover: the deck climbs and its ramps run on
       along the roads at both ends as walled embankments
  oc   metres along the deck of every road that passes under it (all of them, also near the ends and where the lower way is split at the crossing)
  ud   per crossing {s, w, c, p, f, d}: the lower road's line round the crossing (a vertex every LOW_STEP m, c metres each side), the ground under it and,
       for a trench, d = the depth of its floor under that ground at every vertex
  pr   the deck's rise over the straight line between its baked ends (y0, y1), a value every PR_STEP m of its length and at its end
  ap   the road out of each end, outward, a vertex every AP_STEP m; ag the ground under it; ar the rise of the embankment at every vertex (0 = none)
Heights of the ground come from the tiles' own near grids (the same the game shows).
"""
import glob, json, math, os, sys

T = 500
H_CLEAR = 5.5                 # deck top over the road below (0.9 m of slab, 4.6 m clear)
G_RAMP, G_MAX = 0.085, 0.15   # the grade of a ramp, and the steepest one where a junction leaves no room
LOW_HALF, LOW_STEP = 136.0, 8.0
AP_LEN, AP_STEP = 132.0, 6.0
PR_STEP = 6.0
FLAT_PAD = 3.0                # the trench floor is level this far beyond the deck's edges
SURFACE = {"motorway", "trunk", "primary", "secondary", "tertiary", "unclassified", "residential", "living_street", "service", "motorway_link", "trunk_link",
           "primary_link", "secondary_link", "tertiary_link"}
SIDE = SURFACE - {"service"}  # a road that joins counts as a junction (driveways do not)
# Checked against photos / the real place. T: the road below is in a trench and the bridge is at street level; F: a real flyover on ramps.
MODE = {
    "b296768735": "T", "b41711923": "T",   # Piazza Einstein: the roundabout is at street level, the Viale runs under it in a walled trench
    "b666947948": "T", "b48746212": "T",   # Corso Calatafimi over the Viale's trench
    "b37229291": "T", "b380595709": "T",   # Via Notarbartolo: a level bridge (over the railway cutting)
}

hyp = math.hypot


def load(world):
    tiles = {}
    for f in glob.glob(os.path.join(world, "tiles", "*.json")):
        tiles[os.path.basename(f)[:-5]] = json.load(open(f))
    return tiles


class Ground:
    def __init__(self, tiles):
        self.t = tiles

    def __call__(self, x, z):
        d = self.t.get(f"{math.floor(x / T)}_{math.floor(z / T)}")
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


def pts_of(p):
    return [(p[i], p[i + 1]) for i in range(0, len(p), 2)]


def cum_of(pts):
    c = [0.0]
    for a, b in zip(pts, pts[1:]):
        c.append(c[-1] + hyp(b[0] - a[0], b[1] - a[1]))
    return c


def at(pts, cum, s):
    """point at arc length s, the line carried straight on past its ends"""
    L = cum[-1]
    if s <= 0 or s >= L:
        a, b = (pts[0], pts[1]) if s <= 0 else (pts[-1], pts[-2])
        d = hyp(a[0] - b[0], a[1] - b[1]) or 1.0
        e = -s if s <= 0 else s - L
        return (a[0] + (a[0] - b[0]) / d * e, a[1] + (a[1] - b[1]) / d * e)
    lo, hi = 0, len(cum) - 1
    while hi - lo > 1:
        m = (lo + hi) // 2
        if cum[m] <= s:
            lo = m
        else:
            hi = m
    t = (s - cum[lo]) / ((cum[hi] - cum[lo]) or 1.0)
    return (pts[lo][0] + (pts[hi][0] - pts[lo][0]) * t, pts[lo][1] + (pts[hi][1] - pts[lo][1]) * t)


def seg_x(a, b, c, d):
    """intersection of segments ab and cd: (t on ab, u on cd) or None"""
    rx, rz, sx, sz = b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]
    den = rx * sz - rz * sx
    if abs(den) < 1e-9:
        return None
    t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / den
    u = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / den
    return (t, u) if -1e-6 <= t <= 1 + 1e-6 and -1e-6 <= u <= 1 + 1e-6 else None


class Roads:
    """every road piece of every tile (the tiles clip roads at their borders: pieces meet end to end there)"""

    def __init__(self, tiles):
        self.pieces = []
        seen = set()
        for d in tiles.values():
            for r in d.get("roads", []):
                key = (r["k"], tuple(r["p"]))
                if key in seen:
                    continue
                seen.add(key)
                pts = pts_of(r["p"])
                if len(pts) >= 2:
                    self.pieces.append((pts, r, cum_of(pts)))
        self.ends, self.segs = {}, {}
        for i, (pts, r, _c) in enumerate(self.pieces):
            for e in (0, -1):
                self.ends.setdefault((round(pts[e][0] / 2), round(pts[e][1] / 2)), []).append((i, e))
            for k in range(len(pts) - 1):
                a, b = pts[k], pts[k + 1]
                for cx in range(math.floor(min(a[0], b[0]) / 50), math.floor(max(a[0], b[0]) / 50) + 1):
                    for cz in range(math.floor(min(a[1], b[1]) / 50), math.floor(max(a[1], b[1]) / 50) + 1):
                        self.segs.setdefault((cx, cz), []).append((i, k))

    def at_end(self, p, tol=1.5):
        out = []
        kx, kz = round(p[0] / 2), round(p[1] / 2)
        for dx in (-1, 0, 1):
            for dz in (-1, 0, 1):
                for i, e in self.ends.get((kx + dx, kz + dz), []):
                    q = self.pieces[i][0][e]
                    if hyp(q[0] - p[0], q[1] - p[1]) < tol:
                        out.append((i, e))
        return out

    def near_segs(self, a, b):
        out = set()
        for cx in range(math.floor(min(a[0], b[0]) / 50), math.floor(max(a[0], b[0]) / 50) + 1):
            for cz in range(math.floor(min(a[1], b[1]) / 50), math.floor(max(a[1], b[1]) / 50) + 1):
                out.update(self.segs.get((cx, cz), ()))
        return out

    def follow(self, p, d, length, used, ok=lambda r: True):
        """from point p heading d: the pieces that carry on straightest (within 45 degrees), then straight on. Returns (points after p, [(metres, piece)] of the
        roads that join from the side, metres at which a bridge or tunnel piece starts or None)."""
        out, junc, hit, done = [], [], None, 0.0
        while done < length:
            best = None
            cands = self.at_end(p)
            for i, e in cands:
                if i in used:
                    continue
                pts, r, _c = self.pieces[i]
                seq = pts if e == 0 else pts[::-1]
                v = next((x for x in seq[1:] if hyp(x[0] - seq[0][0], x[1] - seq[0][1]) > 3.0), seq[-1])
                l = hyp(v[0] - seq[0][0], v[1] - seq[0][1]) or 1.0
                dot = ((v[0] - seq[0][0]) * d[0] + (v[1] - seq[0][1]) * d[1]) / l
                if ok(r) and (best is None or dot > best[0]):
                    best = (dot, i, seq, r)
            for i, e in cands:   # the others are side roads (a one-way pair that splits counts too)
                if i in used or (best and i == best[1]):
                    continue
                r = self.pieces[i][1]
                if r["k"] in SIDE and done > 1.0:
                    junc.append((done, i))
            if best is None or best[0] < 0.7:
                break
            _dot, i, seq, r = best
            used.add(i)
            if (r.get("br") or r.get("tn")) and hit is None:
                hit = done
            for x in seq[1:]:
                done += hyp(x[0] - p[0], x[1] - p[1]) if not out else hyp(x[0] - out[-1][0], x[1] - out[-1][1])
                out.append(x)
            q = seq[-2]
            l = hyp(seq[-1][0] - q[0], seq[-1][1] - q[1]) or 1.0
            p, d = seq[-1], ((seq[-1][0] - q[0]) / l, (seq[-1][1] - q[1]) / l)
        # roads that join along the way, not at a piece's end (a T junction on an unsplit way)
        line = [None] + out
        return out, junc, hit, d



def side_ends(R, pts, used, step=2.0, tol=2.2):
    """[(metres along pts, piece)] of the drivable roads whose end touches the line away from its own piece ends (T junctions on an unsplit way)"""
    cum = cum_of(pts)
    out, s = [], 0.0
    while s <= cum[-1]:
        p = at(pts, cum, s)
        for i, _e in R.at_end(p, tol):
            if i not in used and R.pieces[i][1]["k"] in SIDE and not any(j == i for _s, j in out):
                out.append((s, i))
        s += step
    return out


def chain(R, i, gs, half):
    """the road through piece i, `half` m each side of arc gs on it: (points, arc of gs on them, [junction metres from gs, signed], [structure metres, signed])"""
    pts, r, cum = R.pieces[i]
    X = at(pts, cum, gs)
    k = max(j for j in range(len(cum)) if cum[j] <= gs + 1e-9)
    k = min(k, len(pts) - 2)
    fwd, back = [X] + pts[k + 1:], [X] + pts[:k + 1][::-1]
    used = {i}
    junc, hits = [], []
    out = []
    for sgn, part in ((1, fwd), (-1, back)):
        part = [p for n, p in enumerate(part) if n == 0 or hyp(p[0] - part[n - 1][0], p[1] - part[n - 1][1]) > 1e-6]
        ln = cum_of(part)[-1]
        if ln < half and len(part) >= 2:
            a, b = part[-2], part[-1]
            l = hyp(b[0] - a[0], b[1] - a[1]) or 1.0
            more, jn, hit, _d = R.follow(b, ((b[0] - a[0]) / l, (b[1] - a[1]) / l), half - ln, used)
            junc += [(sgn * (ln + d), j) for d, j in jn]
            # the junction at the end of the first piece itself
            for j, _e in R.at_end(b):
                if j not in used and R.pieces[j][1]["k"] in SIDE:
                    junc.append((sgn * ln, j))
            if hit is not None:
                hits.append(sgn * (ln + hit))
            part = part + more
        junc += [(sgn * d, j) for d, j in side_ends(R, part, used) if d > 1.0]
        out.append(part)
    line = out[1][::-1] + out[0][1:]
    seen, jn = set(), []
    for d, j in sorted(junc, key=lambda q: abs(q[0])):
        if j not in seen:
            seen.add(j)
            jn.append((d, j))
    return line, cum_of(out[1])[-1], jn, hits


def side_line(R, j, near, length):
    """the side road j outward from where it touches `near` (a point of the main road), `length` m, a vertex every AP_STEP m: or None"""
    pts, r, _c = R.pieces[j]
    if r.get("br") or r.get("tn") or len(pts) < 2:
        return None
    d0, d1 = hyp(pts[0][0] - near[0], pts[0][1] - near[1]), hyp(pts[-1][0] - near[0], pts[-1][1] - near[1])
    if min(d0, d1) > 3.0:
        return None
    seq = pts if d0 <= d1 else pts[::-1]
    ln = cum_of(seq)[-1]
    if ln < length:
        a, b = seq[-2], seq[-1]
        l = hyp(b[0] - a[0], b[1] - a[1]) or 1.0
        more, _jn, hit, _d = R.follow(b, ((b[0] - a[0]) / l, (b[1] - a[1]) / l), length - ln, {j}, ok=lambda q: not q.get("br") and not q.get("tn"))
        seq = seq + more
    c = cum_of(seq)
    n = max(1, int(math.ceil(length / AP_STEP - 1e-6)))
    return [at(seq, c, min(length, k * AP_STEP)) for k in range(n + 1)]


def interp(xs, ys, x):
    if x <= xs[0]:
        return ys[0]
    if x >= xs[-1]:
        return ys[-1]
    for k in range(1, len(xs)):
        if xs[k] >= x:
            return ys[k - 1] + (ys[k] - ys[k - 1]) * (x - xs[k - 1]) / ((xs[k] - xs[k - 1]) or 1.0)


def smooth(v, keep=None, n=2):
    v = list(v)
    for _ in range(n):
        w = v[:]
        for k in range(1, len(v) - 1):
            w[k] = (v[k - 1] + 2 * v[k] + v[k + 1]) / 4
        v = w
    return [max(a, b) for a, b in zip(v, keep)] if keep else v


TN_ADDED = []


def main():
    world = next((a for a in sys.argv[1:] if not a.startswith("--")), "world")
    dry = "--dry" in sys.argv
    tiles = load(world)
    ground = Ground(tiles)
    R = Roads(tiles)
    S = {}
    for d in tiles.values():
        for r in d.get("structs", []):
            S.setdefault(r["id"], r)
    gnd = lambda p, fb=0.0: (lambda v: fb if v is None else v)(ground(p[0], p[1]))
    recs = sorted((r for r in S.values() if r["k"] == "b" and not r.get("f") and not r.get("rv") and r.get("y0") is not None), key=lambda r: r["id"])
    info = {}
    for r in recs:
        pts = pts_of(r["p"])
        cum = cum_of(pts)
        L = cum[-1]
        xs, xt = [], []
        for k in range(len(pts) - 1):
            a, b = pts[k], pts[k + 1]
            for i, j in R.near_segs(a, b):
                qp, q, qc = R.pieces[i]
                if q.get("br") or q["k"] not in SURFACE:
                    continue
                if q.get("tn"):
                    # the other carriageway of the road below, mapped as a short tunnel under the same deck (Via Crispi under Piazza Tredici Vittime): it goes in the
                    # trench with its twin, or it climbed to the street under the bridge and walled the trench off
                    x = seg_x(a, b, qp[j], qp[j + 1]) if qc[-1] < 60 else None
                    if x:
                        s = cum[k] + (cum[k + 1] - cum[k]) * x[0]
                        if 2.0 < s < L - 2.0:
                            xt.append((s, i, qc[j] + (qc[j + 1] - qc[j]) * x[1], 1.0))
                    continue
                x = seg_x(a, b, qp[j], qp[j + 1])
                if not x:
                    continue
                s = cum[k] + (cum[k + 1] - cum[k]) * x[0]
                if 2.0 < s < L - 2.0:
                    # the angle of the crossing
                    ux, uz, vx, vz = b[0] - a[0], b[1] - a[1], qp[j + 1][0] - qp[j][0], qp[j + 1][1] - qp[j][1]
                    sin = abs(ux * vz - uz * vx) / ((hyp(ux, uz) * hyp(vx, vz)) or 1.0)
                    xs.append((s, i, qc[j] + (qc[j + 1] - qc[j]) * x[1], sin))
        if xs and xt:
            xs += xt
            TN_ADDED.append(r["id"])
        xs.sort()
        cross = []
        for c in xs:
            if any(abs(c[0] - d[0]) < 4.0 for d in cross):
                continue
            cross.append(c)
        base = lambda s, r=r, L=L: r["y0"] + (r["y1"] - r["y0"]) * s / L
        info[r["id"]] = {"r": r, "pts": pts, "cum": cum, "L": L, "cross": cross, "base": base}

    # ---- the lower roads ----
    for v in info.values():
        r, L = v["r"], v["L"]
        v["low"] = []
        for s, i, gs, sin in v["cross"]:
            lr = R.pieces[i][1]
            line, c0, junc, hits = chain(R, i, gs, LOW_HALF + 4)
            lc = cum_of(line)
            n = int(round(2 * LOW_HALF / LOW_STEP))
            P = [at(line, lc, c0 - LOW_HALF + 2 * LOW_HALF * k / n) for k in range(n + 1)]
            X = at(line, lc, c0)
            gX = gnd(X, v["base"](s))
            f = [round(gnd(p, gX), 2) for p in P]
            need = max(0.0, gX + H_CLEAR - v["base"](s))
            flat = (r["w"] / 2 + FLAT_PAD) / max(sin, 0.45)
            lim = [min([LOW_HALF] + [-d for d in hits if d < -flat]), min([LOW_HALF] + [d for d in hits if d > flat])]
            v["low"].append({"s": s, "w": lr["w"], "k": lr["k"], "n": lr.get("n", ""), "P": P, "f": f, "need": need, "flat": flat, "lim": lim, "sin": sin, "X": X, "junc": junc, "line": line, "c0": c0})

    # ---- trench or flyover ----
    for id_, v in info.items():
        r, L = v["r"], v["L"]
        if not v["low"]:
            v["md"] = MODE.get(id_, "F")
            continue
        room = all(min(u["lim"]) - u["flat"] - 2 >= u["need"] / G_MAX for u in v["low"])
        motor = any(u["k"] in ("motorway", "motorway_link") for u in v["low"])
        auto = "T" if (L <= 62 and room and not motor) else "F"
        v["md"] = MODE.get(id_, auto)
        v["room"] = room

    # ---- trenches: the depth of the lower road's floor ----
    for v in info.values():
        for u in v["low"]:
            n = len(u["P"])
            if v["md"] != "T" or u["need"] <= 0.05:
                u["d"] = [0.0] * n
                continue
            D = u["need"]
            d = []
            for k in range(n):
                t = -LOW_HALF + 2 * LOW_HALF * k / (n - 1)
                side = 0 if t < 0 else 1
                avail = max(4.0, u["lim"][side] - u["flat"] - 2)
                Lr = D / G_RAMP if D / G_RAMP <= avail else max(avail, D / G_MAX)
                d.append(D * max(0.0, min(1.0, 1 - (abs(t) - u["flat"]) / Lr)))
            u["d"] = d
            u["tight"] = any(max(4.0, u["lim"][s2] - u["flat"] - 2) < D / G_MAX for s2 in (0, 1))
    # one road under two bridges close together: the deeper floor of the two where their cuttings share the road
    cuts = [u for v in info.values() for u in v["low"] if max(u["d"]) > 0]
    for u in cuts:
        for o in cuts:
            if o is u:
                continue
            for k, p in enumerate(u["P"]):
                best = None
                for j, q in enumerate(o["P"]):
                    dd = hyp(p[0] - q[0], p[1] - q[1])
                    if dd < 5.0 and (best is None or dd < best[0]):
                        best = (dd, j)
                if best:
                    # same floor height, not the same depth: the ground may differ a little
                    fl = o["f"][best[1]] - o["d"][best[1]]
                    u.setdefault("d2", {})[k] = max(u["d"][k], u["f"][k] - fl)
    for u in cuts:
        for k, dv in u.get("d2", {}).items():
            u["d"][k] = max(u["d"][k], dv)
        u["d"] = [round(x, 2) for x in u["d"]]
        u["k0"], u["k1"], u["open"] = 0, len(u["P"]) - 1, [0, 0]
    # ... and each stretch of it is cut once: two cuttings along one road meet half way between the two bridges, open to each other
    cuts.sort(key=lambda u: (u["X"][0], u["X"][1]))
    for a_i, u in enumerate(cuts):
        for o in cuts[a_i + 1:]:
            n = len(u["P"])
            mid_u = n // 2
            near = lambda P, q: min(range(len(P)), key=lambda j: hyp(P[j][0] - q[0], P[j][1] - q[1]))
            ko = near(u["P"], o["X"])
            if hyp(u["P"][ko][0] - o["X"][0], u["P"][ko][1] - o["X"][1]) > 5.0 or not (u["k0"] <= ko <= u["k1"]):
                continue
            ku = near(o["P"], u["X"])
            if hyp(o["P"][ku][0] - u["X"][0], o["P"][ku][1] - u["X"][1]) > 5.0 or not (o["k0"] <= ku <= o["k1"]):
                continue
            if max(o["d"]) <= 0 or max(u["d"]) <= 0:
                continue
            if hyp(u["X"][0] - o["X"][0], u["X"][1] - o["X"][1]) < 26.0:   # the two carriageways of one street over the same road: one cutting (the first's) serves both
                o["d"] = [0.0] * len(o["d"])
                continue
            m = (mid_u + ko) // 2
            j = near(o["P"], u["P"][m])
            mid_o = len(o["P"]) // 2
            if j == mid_o or j == ku:
                continue
            if ko > mid_u:
                u["k1"], u["open"][1] = min(u["k1"], m), 1
            else:
                u["k0"], u["open"][0] = max(u["k0"], m), 1
            o["P"][j], o["f"][j] = u["P"][m], u["f"][m]
            o["d"][j] = u["d"][m] = max(o["d"][j], u["d"][m])
            DX = hyp(u["X"][0] - o["X"][0], u["X"][1] - o["X"][1])
            if DX < 130.0:   # two bridges of one piazza over the same underpass (Via Crispi, Piazza Tredici Vittime): the floor runs straight from one to the other, no hump between them
                fu, fo = u["f"][mid_u] - u["d"][mid_u], o["f"][mid_o] - o["d"][mid_o]
                for k in range(min(mid_u, m), max(mid_u, m) + 1):
                    t = min(1.0, hyp(u["P"][k][0] - u["X"][0], u["P"][k][1] - u["X"][1]) / DX)
                    u["d"][k] = round(max(u["d"][k], u["f"][k] - (fu + (fo - fu) * t)), 2)
                for k in range(min(mid_o, j), max(mid_o, j) + 1):
                    t = 1.0 - min(1.0, hyp(o["P"][k][0] - o["X"][0], o["P"][k][1] - o["X"][1]) / DX)
                    o["d"][k] = round(max(o["d"][k], o["f"][k] - (fu + (fo - fu) * t)), 2)
            if j < mid_o:
                o["k0"], o["open"][0] = max(o["k0"], j), 1
            else:
                o["k1"], o["open"][1] = min(o["k1"], j), 1
    # the roads that join a trench: each goes down to the floor of the main road where it meets it and climbs out at G_MAX
    for v in info.values():
        v["uc"] = []
        for u in v["low"]:
            if max(u["d"]) <= 0:
                continue
            n = len(u["P"])
            ts = [-LOW_HALF + 2 * LOW_HALF * k / (n - 1) for k in range(n)]
            lc = cum_of(u["line"])
            for d, j in u["junc"]:
                dj = interp(ts, u["d"], d)
                if not (ts[u["k0"]] <= d <= ts[u["k1"]]) or dj < 0.4:
                    continue
                near = at(u["line"], lc, u["c0"] + d)
                half = u["w"] / 2
                P = side_line(R, j, near, half + dj / G_MAX + AP_STEP)
                if not P:
                    continue
                c = cum_of(P)
                dd = [round(max(0.0, dj - G_MAX * max(0.0, x - half)), 2) for x in c]
                dd[-1] = 0.0
                v["uc"].append({"w": R.pieces[j][1]["w"], "p": [round(q, 1) for pt in P for q in pt], "f": [round(gnd(pt, u["f"][n // 2]), 2) for pt in P], "d": dd})

    # ---- flyovers: the rise of every deck, joined decks share the rise at the joint ----
    ends = {}
    for id_, v in info.items():
        for e in (0, 1):
            p = v["pts"][0] if e == 0 else v["pts"][-1]
            ends.setdefault((round(p[0] / 3), round(p[1] / 3)), []).append((id_, e))
    node = {}

    def node_of(id_, e):
        p = info[id_]["pts"][0] if e == 0 else info[id_]["pts"][-1]
        mates = []
        kx, kz = round(p[0] / 3), round(p[1] / 3)
        for dx in (-1, 0, 1):
            for dz in (-1, 0, 1):
                for j, f in ends.get((kx + dx, kz + dz), []):
                    q = info[j]["pts"][0] if f == 0 else info[j]["pts"][-1]
                    if hyp(p[0] - q[0], p[1] - q[1]) < 1.5:
                        mates.append((j, f))
        return min(mates)
    for id_ in info:
        for e in (0, 1):
            node[(id_, e)] = node_of(id_, e)
    joint = {}
    for k, nd in node.items():
        joint.setdefault(nd, []).append(k)
    # approaches of free ends
    for id_, v in info.items():
        v["ap"] = [None, None]
        own = set(i for i, (pts, rr, _c) in enumerate(R.pieces) if rr.get("br") and hyp(pts[0][0] - v["pts"][0][0], pts[0][1] - v["pts"][0][1]) < 0.2 and hyp(pts[-1][0] - v["pts"][-1][0], pts[-1][1] - v["pts"][-1][1]) < 0.2)
        v["own"] = own
    for id_, v in info.items():
        for e in (0, 1):
            if len(joint[node[(id_, e)]]) > 1:
                continue   # joined to another deck
            pts = v["pts"]
            p, q = (pts[0], pts[1]) if e == 0 else (pts[-1], pts[-2])
            l = hyp(p[0] - q[0], p[1] - q[1]) or 1.0
            used = set(v["own"])
            more, junc, hit, _d = R.follow(p, ((p[0] - q[0]) / l, (p[1] - q[1]) / l), AP_LEN + 6, used)
            line = [p] + more
            if len(line) < 2:
                line = [p, (p[0] + (p[0] - q[0]) / l * AP_LEN, p[1] + (p[1] - q[1]) / l * AP_LEN)]
            jn = [(d, j) for d, j in junc] + [(d, j) for d, j in side_ends(R, line, used) if d > 1.0]
            # the junction at the deck's own end: another road leaves from there
            j0 = [j for j, _e in R.at_end(p) if j not in used and R.pieces[j][1]["k"] in SIDE]
            v["ap"][e] = {"line": line, "junc": jn, "hit": hit, "fork": len(j0)}
    G = G_RAMP
    rise = {k: 0.0 for k in node}       # per struct end
    span = lambda u: u["w"] / 2 / max(u["sin"], 0.45) + 2.0
    def need_at(v, s):   # the rise the crossings ask for at metres s of the deck
        y = 0.0
        if v["md"] == "F":
            for u in v["low"]:
                y = max(y, u["need"] - G * max(0.0, abs(s - u["s"]) - span(u)))
        return y
    # links between free ends through a short stretch of road on the ground (bridge, 40 m of road, bridge)
    link = {}
    for id_, v in info.items():
        for e in (0, 1):
            a = v["ap"][e]
            if not a or a["hit"] is None:
                continue
            lc = cum_of(a["line"])
            q = at(a["line"], lc, a["hit"])
            for (j, f), nd in node.items():
                pj = info[j]["pts"][0] if f == 0 else info[j]["pts"][-1]
                if j != id_ and hyp(pj[0] - q[0], pj[1] - q[1]) < 2.0:
                    link[(id_, e)] = ((j, f), a["hit"])
                    break
    for _ in range(40):
        ch = 0.0
        for id_, v in info.items():
            L = v["L"]
            for e in (0, 1):
                s = 0.0 if e == 0 else L
                y = max(need_at(v, s), rise[(id_, 1 - e)] - G * L)
                for k in joint[node[(id_, e)]]:
                    y = max(y, rise[k])
                if (id_, e) in link:
                    (j, f), h = link[(id_, e)]
                    y = max(y, rise[(j, f)] - G * h)
                if y > rise[(id_, e)] + 1e-4:
                    ch = max(ch, y - rise[(id_, e)])
                    rise[(id_, e)] = y
        if ch < 1e-3:
            break
    for id_, v in info.items():
        L = v["L"]
        n = max(1, int(math.ceil(L / PR_STEP - 1e-6)))
        ss = [min(L, k * PR_STEP) for k in range(n + 1)]
        hard = [need_at(v, s) if any(abs(s - u["s"]) <= span(u) for u in v["low"]) else 0.0 for s in ss]
        raw = [max(need_at(v, s), rise[(id_, 0)] - G * s, rise[(id_, 1)] - G * (L - s)) for s in ss]
        pr = smooth(raw, None, 2)
        pr[0], pr[-1] = raw[0], raw[-1]
        pr = [max(a, b) for a, b in zip(pr, hard)]
        v["pr"] = [round(x, 2) for x in pr]
        # the embankments out of its free ends
        v["fl"], v["flag"] = [], []
        for e in (0, 1):
            a = v["ap"][e]
            E = rise[(id_, e)]
            if not a or E < 0.15:
                continue
            other = link.get((id_, e))
            if other and other[0] < (id_, e) and rise[other[0]] > 0.15:
                continue   # the stretch between two decks is built once, by the lower id
            ln = other[1] if other else AP_LEN
            g = G
            far = rise[other[0]] if other else 0.0
            length = min(ln, E / g + AP_STEP) if not other else ln
            lc = cum_of(a["line"])
            m = max(1, int(math.ceil(length / AP_STEP - 1e-6)))
            P = [at(a["line"], lc, min(length, k * AP_STEP)) for k in range(m + 1)]
            ar = [max(0.0, E - g * min(length, k * AP_STEP), (far - g * (ln - min(length, k * AP_STEP))) if other else 0.0) for k in range(m + 1)]
            if not other:
                ar = smooth(ar, None, 1)
                ar[0] = E
                ar[-1] = 0.0
            ye = v["r"]["y0"] if e == 0 else v["r"]["y1"]
            v["fl"].append({"e": e, "w": v["r"]["w"], "p": [round(c, 1) for p in P for c in p], "g": [round(gnd(p, ye), 2) for p in P], "r": [round(x, 2) for x in ar]})
            xs = [min(length, k * AP_STEP) for k in range(m + 1)]
            seen = set()
            for d, j in a["junc"]:
                rj = interp(xs, ar, d) if d <= length else 0.0
                if rj < 0.4 or j in seen:
                    continue
                seen.add(j)
                half = v["r"]["w"] / 2
                SP = side_line(R, j, at(a["line"], lc, d), half + rj / G_MAX + AP_STEP)
                if not SP:
                    v["flag"].append(f"end {e}: a road joins the ramp {rj:.1f} m up at {d:.0f} m and gets no ramp")
                    continue
                c = cum_of(SP)
                rr = [round(max(0.0, rj - G_MAX * max(0.0, x - half)), 2) for x in c]
                rr[-1] = 0.0
                v["fl"].append({"w": R.pieces[j][1]["w"] + 2.4, "p": [round(q, 1) for pt in SP for q in pt], "g": [round(gnd(pt, ye), 2) for pt in SP], "r": rr})

    # a joint of two decks that is still up in the air, where roads on the ground leave too: each gets its own ramp down (the two bridges of Via Chiaravelli met 3 m up,
    # and the two streets out of that corner ended in a 3 m drop)
    for nd, ks in joint.items():
        if len(ks) < 2 or rise[min(ks)] < 0.4:
            continue
        id_, e = min(ks)
        v = info[id_]
        E = rise[(id_, e)]
        p = v["pts"][0] if e == 0 else v["pts"][-1]
        used = set()
        for k in ks:
            used |= info[k[0]]["own"]
        ye = v["r"]["y0"] if e == 0 else v["r"]["y1"]
        for j, _e in R.at_end(p):
            if j in used or R.pieces[j][1].get("br") or R.pieces[j][1].get("tn"):
                continue
            used.add(j)
            SP = side_line(R, j, p, E / G_RAMP + AP_STEP)
            if not SP:
                v["flag"].append(f"end {e}: a road leaves the joint {E:.1f} m up and gets no ramp")
                continue
            c = cum_of(SP)
            rr = [round(max(0.0, E - G_RAMP * x), 2) for x in c]
            rr[-1] = 0.0
            v["fl"].append({"e": e, "w": R.pieces[j][1]["w"] + 2.4, "p": [round(q, 1) for pt in SP for q in pt], "g": [round(gnd(pt, ye), 2) for pt in SP], "r": rr})

    # ---- report ----
    rows = []
    for id_, v in sorted(info.items(), key=lambda kv: kv[1]["pts"][0]):
        r = v["r"]
        g = max([abs(v["pr"][k + 1] - v["pr"][k]) / PR_STEP for k in range(len(v["pr"]) - 1)] or [0])
        gl = max([abs(u["d"][k + 1] - u["d"][k]) / LOW_STEP for u in v["low"] for k in range(len(u["d"]) - 1)] or [0])
        rows.append(f"{id_}|{r.get('n', '')[:26]}|{r['hw'][:9]}|L {v['L']:.0f}|{v['pts'][0][0]:.0f},{v['pts'][0][1]:.0f}|{v['md']}|x{len(v['low'])}|rise {max(v['pr']):.1f} ends {rise[(id_, 0)]:.1f}/{rise[(id_, 1)]:.1f}|deck {g * 100:.0f}%|"
                    f"trench {max([max(u['d']) for u in v['low']] or [0]):.1f} {gl * 100:.0f}% side {len(v['uc'])}|fills {len(v['fl'])}|"
                    + ";".join(v["flag"] + [f"tight trench at {u['s']:.0f} lim {u['lim'][0]:.0f}/{u['lim'][1]:.0f}" for u in v["low"] if u.get("tight")]))
    open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "bridge_profiles_report.txt"), "w").write("\n".join(rows) + "\n")
    print(len(recs), "road bridges:", sum(1 for v in info.values() if v["md"] == "T"), "trench,", sum(1 for v in info.values() if v["md"] == "F" and max(v["pr"]) > 0.1), "flyover,",
          sum(1 for v in info.values() if max(v["pr"]) <= 0.1 and v["md"] == "F"), "level")
    if dry:
        return
    # ---- footbridges: level over a trench, else a deck H_FOOT m over the road on stairs F_END m long (they humped 5.4 m over roads that are now in trenches) ----
    H_FOOT, F_END = 5.0, 12.0
    cuts = []
    for v in info.values():
        for u in v["low"]:
            if max(u["d"]) > 0:
                cuts.append((u["P"], u["d"], u["w"] / 2 + 1.5))
        for c in v["uc"]:
            cuts.append((pts_of(c["p"]), c["d"], c["w"] / 2 + 1.5))
    def cut_depth(x, z):
        best = 0.0
        for P, D, hw in cuts:
            for k in range(len(P) - 1):
                (ax, az), (bx, bz) = P[k], P[k + 1]
                dx, dz = bx - ax, bz - az
                l2 = dx * dx + dz * dz or 1.0
                t = max(0.0, min(1.0, ((x - ax) * dx + (z - az) * dz) / l2))
                if math.hypot(x - ax - dx * t, z - az - dz * t) < hw:
                    best = max(best, D[k] + (D[k + 1] - D[k]) * t)
        return best
    foot = {}
    for r in S.values():
        if r["k"] != "b" or not r.get("f") or r.get("rv") or not r.get("oc"):
            continue
        pts = pts_of(r["p"]); cum = cum_of(pts); L = cum[-1]
        if L < 4:
            continue
        need = 0.0
        for c in r["oc"]:
            x, z = at(pts, cum, c)[:2]
            need = max(need, H_FOOT - cut_depth(x, z))
        if need < 0.5:
            need = 0.0
        end = min(F_END, L / 3)
        m = max(1, math.ceil(L / PR_STEP))
        foot[r["id"]] = [round(need * min(1.0, min(k * PR_STEP, L) / end, (L - min(k * PR_STEP, L)) / end), 2) for k in range(m + 1)]
    print(len(foot), "footbridges over roads:", sum(1 for v in foot.values() if not max(v)), "level over a trench")
    for d in tiles.values():
        for r in d.get("structs", []):
            if r["id"] in foot:
                r["pr"] = foot[r["id"]]
    foot_keys = {key for key, d in tiles.items() if any(r["id"] in foot for r in d.get("structs", []))}

    # ---- write ----
    def touched(v):
        r = v["r"]
        boxes = []
        for u in v["low"]:
            if max(u["d"]) > 0:
                boxes.append((u["P"][u["k0"]:u["k1"] + 1], u["w"] / 2 + 14))
        for c in v["uc"]:
            boxes.append((pts_of(c["p"]), c["w"] / 2 + 14))
        for f in v["fl"]:
            boxes.append((pts_of(f["p"]), f["w"] / 2 + 14))
        out = set()
        for P, m in boxes:
            for (ax, az), (bx, bz) in zip(P, P[1:]):
                for i in range(math.floor((min(ax, bx) - m) / T), math.floor((max(ax, bx) + m) / T) + 1):
                    for j in range(math.floor((min(az, bz) - m) / T), math.floor((max(az, bz) + m) / T) + 1):
                        out.add(f"{i}_{j}")
        return out
    extra = {}
    for id_, v in info.items():
        for key in touched(v):
            d = tiles.get(key)
            if d is not None and not any(r["id"] == id_ for r in d.get("structs", [])):
                extra.setdefault(key, []).append(id_)
    for key, ids in extra.items():
        for id_ in ids:
            tiles[key].setdefault("structs", []).append(dict(info[id_]["r"]))
    print("records added to", len(extra), "more tiles")
    n = 0
    for key, d in tiles.items():
        hit = False
        for r in d.get("structs", []):
            v = info.get(r["id"])
            if not v:
                continue
            hit = True
            r["md"] = v["md"]
            r["ov"] = 1
            r["oc"] = [round(u["s"], 1) for u in v["low"]]
            r["ud"] = [{"s": round(u["s"], 1), "w": u["w"], "c": LOW_HALF, "p": [round(c, 1) for p in u["P"] for c in p], "f": u["f"]} if max(u["d"]) <= 0 else
                       {"s": round(u["s"], 1), "w": u["w"], "c": LOW_HALF - u["k0"] * LOW_STEP, "p": [round(c, 1) for p in u["P"][u["k0"]:u["k1"] + 1] for c in p], "f": u["f"][u["k0"]:u["k1"] + 1],
                        "d": u["d"][u["k0"]:u["k1"] + 1], **({"o": u["open"]} if any(u["open"]) else {})} for u in v["low"]]
            r["pr"] = v["pr"]
            for k in ("ap", "ag", "ar", "uc", "fl"):
                r.pop(k, None)
            if v["uc"]:
                r["uc"] = v["uc"]
            if v["fl"]:
                r["fl"] = v["fl"]
        if hit or key in foot_keys:
            p = os.path.join(world, "tiles", key + ".json")
            tmp = p + ".part"
            with open(tmp, "w") as fh:
                json.dump(d, fh, separators=(",", ":"), ensure_ascii=False)
            os.replace(tmp, p)
            n += 1
    print("written into", n, "tiles")


if __name__ == "__main__":
    main()
