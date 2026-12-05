"""Run every pavement to its wall (a patch over the baked world tiles, like tools/zen_portals.py).

    tools/.venv/bin/python -I tools/pave_to_wall.py                 patch world/tiles in place
    tools/.venv/bin/python -I tools/pave_to_wall.py --out DIR       write the changed tiles into DIR instead
    tools/.venv/bin/python -I tools/pave_to_wall.py --tiles 0_0,0_-1 --report

Why. The pavements of a tile are an edge band of the Comune's street polygons (tools/road_surfaces.py), clipped by the OSM
buildings (tools/tiles.py streets_for_tile). The two sources disagree by a metre or two: measured over the central city, 41 %
of the street-facing wall samples had a strip of bare ground 0.3 to 3.5 m wide between the wall and the street (74 % of the
walls facing east, 18 % of those facing west), and on the other side of the same streets the band was swallowed by the
footprints, so 14 % of the walls stood straight in the asphalt. Moving the whole survey would pull the asphalt off the OSM
road lines the traffic and the markings follow, so the street is mended where it stands:

  1. gap   the ground between a wall and the street narrower than GAP m, in none of the street layers, joins the layer it
           touches: the pavement first, then a pavement of its own beside the asphalt (flush asphalt when it is a sliver),
           then the paving of a square or pedestrian street, then the verge;
  2. band  where the asphalt of a street that has pavements reaches a wall and the carriageway is wide enough to spare it,
           a pavement BAND m wide is cut out of the asphalt along that wall;
  3. the kerb lines are drawn again along the new edge of the asphalt, with the bake's own rule.

Nothing else in a tile changes. A patched tile carries streets.ptw = 1 and is left alone on a second run.
Needs shapely (tools/.venv).
"""
import argparse
import json
import multiprocessing as mp
import os
import sys

import shapely
from shapely.geometry import LineString, Polygon, box
from shapely.ops import unary_union

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, ".."))
WORLD = os.path.join(ROOT, "world")
T = 500
CHUNK = T / 8        # as tools/tiles.py: street polygons in 62.5 m cells
DENSIFY = 8
MARGIN = 20.0        # metres of the neighbouring tiles read round a tile, so the result lines up across borders
GAP = 3.5            # a strip narrower than this between a wall and the street belongs to the street
SLIVER = 0.6         # a gap beside bare asphalt thinner than this (mean width) is more asphalt, not a pavement nobody could stand on
BAND = 1.5           # the pavement cut along a wall the asphalt reaches
WIDE = 7.5           # ... only where the carriageway is at least this wide (6 m of asphalt stay)
NEAR_PAVE = 25.0     # ... and only on a street that has a pavement within this distance (a country road keeps none)
SIMPLIFY = 0.2
LAYERS = ("asphalt", "paving", "raised", "verge", "median", "green", "water", "sand")


def ring(f):
    return [(f[i], f[i + 1]) for i in range(0, len(f) - 1, 2)]


def polys_of(g):
    if g is None or g.is_empty:
        return []
    if g.geom_type == "Polygon":
        return [g]
    return [p for p in getattr(g, "geoms", []) if p.geom_type == "Polygon"]


def U(gs):
    gs = [g for g in gs if g is not None and not g.is_empty]
    if not gs:
        return Polygon()
    try:
        return unary_union(gs)
    except shapely.errors.GEOSException:
        return unary_union([shapely.make_valid(shapely.set_precision(g, 0.01)) for g in gs])


def _ov(op, a, b):
    """An overlay that survives GEOS's robustness failures: again on cleaned inputs, then on a coarser grid."""
    fixes = (lambda g: g,
             lambda g: shapely.make_valid(g).buffer(0),
             lambda g: shapely.set_precision(shapely.make_valid(g).buffer(0), 0.01),
             lambda g: shapely.make_valid(g).buffer(0.02).buffer(-0.02))
    for k, fix in enumerate(fixes):
        try:
            return op(fix(a), fix(b))
        except shapely.errors.GEOSException:
            if k == len(fixes) - 1:
                raise


def D(a, *bs):
    for b in bs:
        if a.is_empty:
            break
        if not b.is_empty:
            a = _ov(shapely.difference, a, b)
    return a


def I(a, *bs):  # noqa: E743
    for b in bs:
        a = _ov(shapely.intersection, a, b)
    return a


def poly_only(g):
    return U(polys_of(g))


def to_poly(outer, holes=()):
    if len(outer) < 6:
        return None
    try:
        p = Polygon(ring(outer), [ring(h) for h in holes if len(h) >= 6])
        if not p.is_valid:
            p = p.buffer(0)
        return None if p.is_empty else p
    except Exception:
        return None


def layer(streets, name, clip=None):
    ps = []
    for pg in (streets or {}).get(name, []) or []:
        p = to_poly(pg[0], pg[1:])
        if p is not None and (clip is None or p.intersects(clip)):
            ps.append(p)
    g = U(ps)
    return I(g, clip) if clip is not None and not g.is_empty else g


def ring_flat(coords):
    return [round(c, 1) for p in list(coords)[:-1] for c in p[:2]]


def chunked(geom, tx0, tz0):
    """The cells of tools/tiles.py chunked(): [[outer, hole, ...], ...]."""
    out = []
    pg = polys_of(geom.buffer(0)) if not geom.is_empty else []
    if not pg:
        return out
    tree = shapely.STRtree(pg)
    n = int(round(T / CHUNK))
    for a in range(n):
        for b in range(n):
            cell = box(tx0 + a * CHUNK, tz0 + b * CHUNK, tx0 + (a + 1) * CHUNK, tz0 + (b + 1) * CHUNK)
            hits = [pg[i] for i in tree.query(cell)]
            if not hits:
                continue
            piece = poly_only(U([I(h, cell) for h in hits]))
            for p in polys_of(piece):
                if p.area < 0.5:
                    continue
                p = shapely.segmentize(shapely.set_precision(p, 0.1), DENSIFY)
                for q in polys_of(p):
                    if q.area < 0.3:
                        continue
                    out.append([ring_flat(q.exterior.coords)] + [ring_flat(r.coords) for r in q.interiors])
    return out


def load(src, i, j):
    try:
        with open(os.path.join(src, "%d_%d.json" % (i, j))) as f:
            return json.load(f)
    except FileNotFoundError:
        return None


def patch(src, i, j):
    """(tile dict or None when nothing changes, stats)."""
    t0 = load(src, i, j)
    st = (t0 or {}).get("streets")
    if not st or st.get("ptw") or not (st.get("asphalt") or st.get("raised") or st.get("paving")):
        return None, None
    tx0, tz0 = i * T, j * T
    tile = box(tx0, tz0, tx0 + T, tz0 + T)
    R = tile.buffer(MARGIN, join_style=2)
    bl, L = [], {n: [] for n in LAYERS}
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            t = t0 if a == 0 and b == 0 else load(src, i + a, j + b)
            if not t:
                continue
            for bd in t.get("buildings", []):
                if bd.get("yb"):     # a volume over a passage: the street runs under it
                    continue
                p = to_poly(bd["p"], bd.get("holes", ()))
                if p is not None and p.intersects(R):
                    bl.append(p)
            for n in LAYERS:
                g = layer(t.get("streets"), n, R)
                if not g.is_empty:
                    L[n].append(g)
    if not bl:
        return None, None
    B = I(U(bl), R)
    L = {n: U(v) for n, v in L.items()}
    A, P, Rz, V = L["asphalt"], L["paving"], L["raised"], L["verge"]
    fixed = U([L["median"], L["green"], L["water"], L["sand"]])
    stats = {"walls_m": 0.0}

    # 1. the gaps
    allg = U([B, A, P, Rz, V, fixed])
    r = GAP / 2
    gap = I(D(allg.buffer(r, join_style=2).buffer(-r, join_style=2), allg), B.buffer(GAP + 0.1))
    add = {"raised": [], "asphalt": [], "paving": [], "verge": []}
    for g in polys_of(gap):
        if g.area < 0.4 or not g.intersects(R):
            continue
        if g.distance(Rz) < 0.15:
            add["raised"].append(g)
        elif g.distance(A) < 0.15:
            add["asphalt" if 2 * g.area / g.length < SLIVER else "raised"].append(g)
        elif g.distance(P) < 0.15:
            add["paving"].append(g)
        elif g.distance(V) < 0.15:
            add["verge"].append(g)
    grow = lambda base, more: D(U([base] + [m.buffer(0.06, join_style=2) for m in more]), B) if more else base   # noqa: E731
    stats["gap_m2"] = round(sum(I(g, tile).area for v in add.values() for g in v))
    Rz2 = grow(Rz, add["raised"])
    A2 = D(grow(A, add["asphalt"]), Rz2)
    P2 = D(grow(P, add["paving"]), Rz2, A2)
    V2 = D(grow(V, add["verge"]), Rz2, A2, P2)

    # 2. the band along a wall the asphalt reaches
    band = Polygon()
    if not A2.is_empty and not Rz2.is_empty:
        wide = A2.buffer(-WIDE / 2).buffer(WIDE / 2 + 0.05)
        if not wide.is_empty:
            band = I(B.buffer(BAND, quad_segs=3), wide, A2, Rz2.buffer(NEAR_PAVE))
            band = U([g for g in polys_of(band) if g.area > 3 and g.distance(B) < 0.1])
            if not band.is_empty:
                band = I(band.buffer(-0.3).buffer(0.3), A2)   # no whiskers
    stats["band_m2"] = round(I(band, tile).area) if not band.is_empty else 0
    if not band.is_empty:
        Rz2 = U([Rz2, band])
        A2 = D(A2, band)
    if stats["gap_m2"] + stats["band_m2"] < 1:
        return None, stats

    A2, Rz2, P2, V2 = (poly_only(I(g, R).simplify(SIMPLIFY)) for g in (A2, Rz2, P2, V2))
    Rz2 = poly_only(D(Rz2, B))
    A2 = poly_only(D(A2, Rz2))

    # 3. kerbs, as tools/tiles.py: the asphalt's outline where a pavement, a green or a median touches it
    curbs = []
    touch = U([Rz2, L["green"], L["median"]]).buffer(0.3)
    if not A2.is_empty and not touch.is_empty:
        for p in polys_of(shapely.orient_polygons(A2)):
            for rg in [p.exterior] + list(p.interiors):
                seg = I(LineString(rg.coords), touch, tile)
                for g in ([seg] if seg.geom_type == "LineString" else getattr(seg, "geoms", [])):
                    if g.geom_type == "LineString" and g.length > 0.5:
                        g = shapely.segmentize(g, DENSIFY)
                        curbs.append([round(c, 1) for pt in g.coords for c in pt[:2]])

    new = {"asphalt": A2, "raised": Rz2, "paving": P2, "verge": V2}
    for n, g in new.items():
        if n == "asphalt" and not (add["asphalt"] or stats["band_m2"] or add["raised"]):
            continue
        if n == "paving" and not add["paving"]:
            continue
        if n == "verge" and not add["verge"]:
            continue
        g = I(g, tile)
        cells = chunked(g, tx0, tz0) if not g.is_empty else []
        if cells or n in st:
            st[n] = cells
    st["curbs"] = curbs
    st["ptw"] = 1
    stats["raised_m2"] = [round(I(Rz, tile).area), round(I(Rz2, tile).area)]
    stats["asphalt_m2"] = [round(I(A, tile).area), round(I(A2, tile).area)]
    return t0, stats


def _one(args):
    src, dst, i, j = args
    try:
        t, s = patch(src, i, j)
    except Exception as e:   # one bad tile must not stop the run
        return (i, j, None, "ERROR %r" % (e,))
    if t is not None:
        tmp = os.path.join(dst, "%d_%d.json.tmp" % (i, j))
        with open(tmp, "w") as f:
            json.dump(t, f, separators=(",", ":"))
        os.replace(tmp, os.path.join(dst, "%d_%d.json" % (i, j)))
    return (i, j, t is not None, s)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", default=os.path.join(WORLD, "tiles"))
    ap.add_argument("--out", default=None, help="write changed tiles here (default: a staging folder, then over --src)")
    ap.add_argument("--tiles", default=None, help="comma-separated i_j names (default: all)")
    ap.add_argument("--report", action="store_true")
    ap.add_argument("--jobs", type=int, default=max(1, (os.cpu_count() or 2) - 1))
    a = ap.parse_args()
    names = a.tiles.split(",") if a.tiles else [f[:-5] for f in sorted(os.listdir(a.src)) if f.endswith(".json")]
    ij = [tuple(int(v) for v in n.split("_")) for n in names]
    # every tile reads its neighbours as they were baked, so the changed tiles go to a staging folder first
    stage = a.out or os.path.join(ROOT, "data", "ptw_stage")
    os.makedirs(stage, exist_ok=True)
    with mp.Pool(a.jobs) as pool:
        res = pool.map(_one, [(a.src, stage, i, j) for i, j in ij], chunksize=4)
    changed = [(i, j) for i, j, c, s in res if c]
    gap = sum(s["gap_m2"] for _, _, c, s in res if c)
    band = sum(s["band_m2"] for _, _, c, s in res if c)
    errs = [(i, j, s) for i, j, c, s in res if isinstance(s, str)]
    print("tiles %d, changed %d, gap closed %d m2, bands cut %d m2, errors %d" % (len(ij), len(changed), gap, band, len(errs)))
    for e in errs[:20]:
        print("  ", e)
    if a.report:
        with open(os.path.join(stage, "report.json"), "w") as f:
            json.dump({"%d_%d" % (i, j): s for i, j, c, s in res if c}, f)
    if not a.out:
        for i, j in changed:
            os.replace(os.path.join(stage, "%d_%d.json" % (i, j)), os.path.join(a.src, "%d_%d.json" % (i, j)))
        print("installed into", a.src)
    return 1 if errs else 0


if __name__ == "__main__":
    sys.exit(main())
