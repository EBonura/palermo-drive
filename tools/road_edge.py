"""One clean edge for every road: no steps in the asphalt, rounded pavement corners, one kerb (a patch over the baked world tiles,
run after tools/pave_to_wall.py and tools/road_cross.py).

    tools/.venv/bin/python -I tools/road_edge.py                 patch world/tiles in place
    tools/.venv/bin/python -I tools/road_edge.py --out DIR       write the changed tiles into DIR instead
    tools/.venv/bin/python -I tools/road_edge.py --tiles 0_0,-1_-2 --report

Why. The asphalt of a tile is pieced together from several sources: the Comune's carriageway per class, the bands of
tools/road_surfaces.py, the roads put back through stone zones (tools/tiles.py DRIVE_THROUGH) and across slabs
(tools/road_cross.py). Where two pieces meet, the road edge steps in and out by a metre or two, the pavement corners stick into
the road as square teeth, and where a road crosses a stone square the stone runs flush against the asphalt with no pavement and
no kerb, so the road looks cut on its sides (owner's review of Via Roma at Corso Vittorio Emanuele and Piazza Verdi, 7 Dec).

The rule, over the asphalt of a road with traffic (the classes src/traffic/traffic-graph.js drives, service included, not the market lanes):
  1. close  the asphalt is closed with a disc of CLOSE m (buffer out, buffer in, round joins). What that adds where the asphalt had
            a step, a notch or a square pavement corner becomes asphalt, if it was raised pavement or paving, lies within the road's
            corridor (cw / 2 + CLOSE of a road line) and is a piece of a larger pavement (an island or a median that the closing would
            swallow whole is left);
  2. edge   where a road that is not a pedestrian street crosses stone at least WIDE m wide (a square, a pedestrian street; not the
            2.5 m strip of a footway drawn along the road), a pavement EDGE m wide is laid along both sides of its asphalt, so the
            pavements of the street before and after join up and the road keeps one kerb; a small stone wedge left in the road
            becomes a kerbed island; mapped squares and market lanes where no traffic runs keep their stone;
  3. the kerb lines are drawn again along the whole outline of the asphalt where a pavement, a green or a median touches it.
A patched tile carries streets.ed = 1 and is left alone on a second run.
Needs shapely (tools/.venv).
"""
import argparse
import json
import multiprocessing as mp
import os
import sys

import shapely
from shapely.geometry import LineString, Polygon, box

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from pave_to_wall import (DENSIFY, LAYERS, SIMPLIFY, T, I, D, U, chunked, layer, polys_of, poly_only, to_poly, ROOT, WORLD)  # noqa: E402
from road_cross import CARRIAGEWAY, MARKET_ST, TRANSIT, load, safe_cut  # noqa: E402,F401

WIN = 40.0           # metres of the neighbouring tiles read round a tile
CLOSE = 3.0          # radius of the closing: steps and notches narrower than 2 x CLOSE go, pavement corners get this radius
MAX_FILL = 60.0      # m2: a larger piece the closing would add is not a notch
EDGE = 2.0           # the pavement laid along a road where it crosses stone
SERVICE_HW = 2.5
WIDE = 5.0          # stone narrower than this (a footway drawn along the road) gets no pavement laid on it
ISLAND = 60.0        # m2: a stone piece up to this size, bordered by asphalt along ISLAND_SHARE of its outline and with no footway through it, is a traffic island
ISLAND_SHARE = 0.5


def road_lines(tiles_, R):
    """[(line, hw, edge?)] of the roads with traffic round the tile."""
    out = []
    for t in tiles_:
        for r in t.get("roads", []):
            p = r.get("p") or []
            if len(p) < 4 or r.get("tn") or r.get("br") or MARKET_ST.match(r.get("n") or ""):
                continue
            k, n = r["k"], r.get("n") or ""
            if k in CARRIAGEWAY:
                hw, edge = (r.get("cw") or CARRIAGEWAY[k]) / 2, True
            elif k == "service":
                hw, edge = SERVICE_HW, False
            elif k == "pedestrian" and TRANSIT.match(n):
                hw, edge = max(r.get("w") or 6, 6.0) / 2, False   # a pedestrian street the buses use stays flush with its stone
            else:
                continue
            ln = LineString(list(zip(p[0::2], p[1::2])))
            if ln.intersects(R):
                out.append((ln, hw, edge))
    return out


def wall_share(p, walls):
    try:
        return p.exterior.intersection(walls).length / p.exterior.length
    except shapely.errors.GEOSException:
        return 0.0


def patch(src, i, j):
    """(tile dict or None when nothing changes, stats)."""
    t0 = load(src, i, j)
    st = (t0 or {}).get("streets")
    if not st or st.get("ed") or not st.get("asphalt") or not (st.get("raised") or st.get("paving")):
        return None, None
    tx0, tz0 = i * T, j * T
    tile = box(tx0, tz0, tx0 + T, tz0 + T)
    R = tile.buffer(WIN, join_style=2)
    near = [t for a in (-1, 0, 1) for b in (-1, 0, 1) for t in [t0 if a == 0 and b == 0 else load(src, i + a, j + b)] if t]
    L = {n: U([layer(t.get("streets"), n, R) for t in near]) for n in LAYERS}
    A, Rz, P = L["asphalt"], L["raised"], L["paving"]
    if A.is_empty:
        return None, None
    lines = road_lines(near, R)
    if not lines:
        return None, None
    corridor = U([ln.buffer(hw + CLOSE, quad_segs=4) for ln, hw, _ in lines])
    stats = {"fill_m2": 0.0, "fills": 0, "edge_m2": 0.0, "kept_islands": 0, "kept_strips": 0, "islands": 0}

    # 1. close the asphalt
    soft = U([Rz, P])
    walls = poly_only(shapely.make_valid(U([to_poly(b["p"]) for t in near for b in t.get("buildings", []) if b.get("p") and len(b["p"]) >= 6]))).buffer(0.5, quad_segs=2)
    walls = I(walls, R) if not walls.is_empty else walls
    add = I(A.buffer(CLOSE, quad_segs=6).buffer(-CLOSE, quad_segs=6), soft, corridor)
    feet = U([LineString(list(zip(r["p"][0::2], r["p"][1::2]))) for t in near for r in t.get("roads", [])
              if r["k"] in ("footway", "pedestrian", "path", "steps") and len(r.get("p") or []) >= 4])
    shapely.prepare(feet)
    fills = []
    A = poly_only(A)
    Ab = A.buffer(0.3, quad_segs=2)
    shapely.prepare(Ab)
    for c in polys_of(add):
        if c.area < 0.05:
            continue
        if c.area > MAX_FILL:
            continue
        host = [p for p in polys_of(soft) if p.intersects(c.representative_point().buffer(0.01))]
        if host and c.area > 0.8 * host[0].area and wall_share(host[0], walls) < 0.1:
            # the whole island or median: leave it (a pavement wedge against a wall is not an island: its tip is rounded off)
            stats["kept_islands"] += 1
            continue
        if c.intersects(feet) and feet.intersection(c).length > 0.5:   # a mapped footway crossing: its stone strip stays (tiles.py PEDESTRIAN)
            stats["kept_strips"] += 1
            continue
        rest = c.boundary.difference(Ab)
        rest = shapely.line_merge(rest) if rest.geom_type == "MultiLineString" else rest
        ends = [g for g in getattr(rest, "geoms", [rest]) if g.length > 1.0]
        if len(ends) > 1:   # held by the pavement at two ends, asphalt along both sides: a strip across the road (a footway crossing, a seam), not a notch
            stats["kept_strips"] += 1
            continue
        fills.append(c)
    fill = U(fills)
    A2 = U([A, fill]) if not fill.is_empty else A

    # 2. a pavement along a road that crosses stone
    band = []
    if not P.is_empty:
        road = A2.buffer(CLOSE, quad_segs=4).buffer(-CLOSE, quad_segs=4)   # the asphalt with the stone strips across it bridged: those stay flush
        ring_ = D(A2.buffer(EDGE, quad_segs=4), road)
        wide = P.buffer(-WIDE / 2, quad_segs=3).buffer(WIDE / 2 + EDGE, quad_segs=3)   # a square or a pedestrian street, not a mapped footway's 2.5 m strip
        ring_ = I(ring_, wide)
        for ln, hw, edge in lines:
            if edge and ln.intersects(P.buffer(hw + EDGE)):
                b = I(ln.buffer(hw + 2 * CLOSE + EDGE, cap_style="flat", quad_segs=4), P, ring_)
                if not b.is_empty:
                    band.append(b)
    band = D(poly_only(U(band)), A2) if band else Polygon()
    band = U([p for p in polys_of(band) if p.area > 0.5])
    # a small stone wedge left in the road (the gore between two roads), with no footway through it, becomes a kerbed island
    A2b = A2.boundary.buffer(0.3, quad_segs=2)
    for p in polys_of(D(P, band)):
        if p.area < 0.5 or p.area > ISLAND or not tile.buffer(WIN / 2).intersects(p):
            continue
        if p.exterior.intersection(A2b).length < ISLAND_SHARE * p.exterior.length:
            continue
        if not feet.is_empty and feet.intersection(p).length > 1.0:
            continue
        q = poly_only(p.buffer(-0.75, quad_segs=4).buffer(0.75, quad_segs=4))   # its teeth off, into the road
        if q.is_empty:
            continue
        band = U([band, q])
        A2 = U([A2, D(p, q)])
        stats["islands"] += 1

    if fill.is_empty and band.is_empty:
        return None, stats
    if I(U([fill, band]), tile).area < 0.5:
        return None, stats
    Rz2 = U([D(Rz, fill), band])
    P2 = D(P, fill, band)
    # the out-and-in buffer cleans slivers, but on a big or awkward asphalt it can collapse the whole geometry to nothing (the Viale Regione Siciliana tiles -8_-9 and -11_-16 came out
    # with no asphalt at all, 150 polygons gone, and their roads were not drawn): keep the unbuffered asphalt unless the cleaned one is about as large
    A2c = poly_only(shapely.make_valid(A2.buffer(0.02, join_style=2).buffer(-0.02, join_style=2)))
    A2 = A2c if A2c.area >= 0.98 * A2.area else poly_only(shapely.make_valid(A2))
    A2, Rz2, P2 = (poly_only(shapely.make_valid(I(g, R).simplify(SIMPLIFY))) for g in (A2, Rz2, P2))
    Rz2, P2 = poly_only(D(Rz2, A2)), poly_only(D(P2, A2, Rz2))

    # 3. kerbs, as tools/tiles.py: the asphalt's outline where a pavement, a green or a median touches it
    curbs = []
    touch = U([Rz2, L["green"], L["median"]]).buffer(0.3)
    for p in polys_of(shapely.orient_polygons(A2)):
        for rg in [p.exterior] + list(p.interiors):
            seg = I(LineString(rg.coords), touch, tile)
            for g in ([seg] if seg.geom_type == "LineString" else getattr(seg, "geoms", [])):
                if g.geom_type == "LineString" and g.length > 0.5:
                    g = shapely.segmentize(g, DENSIFY)
                    curbs.append([round(c, 1) for pt in g.coords for c in pt[:2]])

    if A.area > 100 and I(A2, tile).area < 0.8 * I(A, tile).area:   # never trade a tile's asphalt for less than 80 % of it: leave the tile as it was
        return None, dict(stats, refused="asphalt %d -> %d m2" % (I(A, tile).area, I(A2, tile).area))
    for n, g in (("asphalt", A2), ("raised", Rz2), ("paving", P2)):
        cells = chunked(I(g, tile), tx0, tz0) if not g.is_empty else []
        if cells or n in st:
            st[n] = cells
    st["curbs"] = curbs
    st["ed"] = 1
    stats["fills"] = len([c for c in fills if tile.intersects(c)])
    stats["fill_m2"] = round(I(fill, tile).area, 1)
    stats["edge_m2"] = round(I(band, tile).area, 1)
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
    return (i, j, t is not None, s or {})


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", default=os.path.join(WORLD, "tiles"))
    ap.add_argument("--out", default=None, help="write changed tiles here (default: a staging folder, then over --src)")
    ap.add_argument("--tiles", default=None, help="comma-separated i_j names (default: all)")
    ap.add_argument("--report", action="store_true", help="write report.json (per tile: notches filled, pavement laid) in the staging folder")
    ap.add_argument("--jobs", type=int, default=max(1, (os.cpu_count() or 2) - 1))
    a = ap.parse_args()
    names = a.tiles.split(",") if a.tiles else [f[:-5] for f in sorted(os.listdir(a.src)) if f.endswith(".json")]
    ij = [tuple(int(v) for v in n.split("_")) for n in names]
    stage = a.out or os.path.join(ROOT, "data", "ed_stage")   # every tile reads its neighbours as they were, so changed tiles are staged first
    os.makedirs(stage, exist_ok=True)
    with mp.Pool(a.jobs) as pool:
        res = pool.map(_one, [(a.src, stage, i, j) for i, j in ij], chunksize=4)
    ok = [(i, j, c, s) for i, j, c, s in res if isinstance(s, dict)]
    changed = [(i, j) for i, j, c, s in ok if c]
    errs = [(i, j, s) for i, j, c, s in res if isinstance(s, str)]
    tot = lambda key: sum(s.get(key, 0) for _, _, c, s in ok if c)   # noqa: E731
    print("tiles %d, changed %d, notches and corners filled %d (%d m2), pavement laid along roads over stone %d m2, islands left %d, strips across roads left %d, errors %d"
          % (len(ij), len(changed), tot("fills"), tot("fill_m2"), tot("edge_m2"), sum(s.get("kept_islands", 0) for _, _, _, s in ok),
             sum(s.get("kept_strips", 0) for _, _, _, s in ok), len(errs)))
    for e in errs[:20]:
        print("  ", e)
    if a.report:
        with open(os.path.join(stage, "report.json"), "w") as f:
            json.dump({"%d_%d" % (i, j): s for i, j, c, s in ok if c}, f, indent=0)
    if not a.out:
        for i, j in changed:
            os.replace(os.path.join(stage, "%d_%d.json" % (i, j)), os.path.join(a.src, "%d_%d.json" % (i, j)))
        print("installed into", a.src)
    return 1 if errs else 0


if __name__ == "__main__":
    sys.exit(main())
