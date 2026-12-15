"""Roads keep their asphalt where a pavement or a stone strip cuts across them (a patch over the baked world tiles, like tools/pave_to_wall.py).

    tools/.venv/bin/python -I tools/road_cross.py                 patch world/tiles in place
    tools/.venv/bin/python -I tools/road_cross.py --out DIR       write the changed tiles into DIR instead
    tools/.venv/bin/python -I tools/road_cross.py --tiles 0_0,0_-1 --report

Why. Measured over the whole city (dist/paving-scan, 7 Dec): 211 places where a raised pavement covered the whole width of a road
with traffic, with asphalt on at least one side, and 32 where the stone paving did. The road ended at a kerb, ran 3 to 18 m over
the slabs and went on as asphalt beyond. Three causes in the bake: tools/road_surfaces.py draws each Comune class's pavement band
along the seam where two classes meet (a 3 + 2 m band across the mouth of the side street, most of them); a side street the Comune
never surveyed is crossed by the main road's band; a stone zone cut a road with traffic (see DRIVE_THROUGH in tools/tiles.py).

The rule. A piece of a road with traffic (the classes src/traffic/traffic-graph.js drives, not service, not the market lanes) that lies in
the raised layer or in the paving, is at most MAX_RUN m long, has asphalt under its line END m beyond both ends, and leaves less than
MID_ASPH of the road's width as asphalt at its middle (so a line that only grazes a kerb is left alone), gets the road's width of
asphalt round it (cw / 2, round caps), taken out of that layer. On the paving, a piece inside an OSM pedestrian area, or one that
runs along a pedestrian street (within PED_ALONG degrees of its direction) stays stone, and so does a mapped footway crossing
(tools/tiles.py draws every footway as a 2.5 m stone strip, crossings included: that look is not changed here). The kerbs are drawn again as the bake does.
A patched tile carries streets.xr = 1 and is left alone on a second run.
Needs shapely (tools/.venv).
"""
import argparse
import json
import math
import multiprocessing as mp
import os
import re
import sys

import shapely
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import substring

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from pave_to_wall import (DENSIFY, LAYERS, SIMPLIFY, T, I, D, U, chunked, layer, polys_of, poly_only, to_poly, ROOT, WORLD)  # noqa: E402

WIN = 60.0           # metres of the neighbouring tiles read round a tile (a piece and the checks beyond its ends fit in it)
MAX_RUN = 20.0       # the longest piece put back
MIN_RUN = 1.0
END = 3.0            # asphalt must lie under the line this far beyond both ends
MID_ASPH = 0.3       # ... and less than this share of the road's width is asphalt at the piece's middle
FOOT_RUN = 6.0       # a paving piece at most this long that a footway line crosses (at more than FOOT_ANGLE degrees) is that footway's crossing: left as it is
FOOT_ANGLE = 45.0
PED_ALONG = 30.0     # degrees: a piece that runs along a pedestrian street line keeps its stone
# as src/traffic/traffic-graph.js CLASS (service left out: a driveway over a pavement is a dropped kerb, not a road)
CARRIAGEWAY = {"motorway": 8, "motorway_link": 4.5, "trunk": 9, "trunk_link": 4.5, "primary": 10, "primary_link": 4.5,
               "secondary": 9, "secondary_link": 4.5, "tertiary": 8, "tertiary_link": 4.5, "unclassified": 6,
               "residential": 5.5, "living_street": 4.5}
TRANSIT = re.compile(r"^(Via Maqueda|Via Vittorio Emanuele|Corso Vittorio Emanuele)$")   # pedestrian-tagged, buses and taxis run here
MARKET_ST = re.compile(r"^(Piazza Ballar.|Piazzetta Ballar.|Via Chiappara al Carmine|Via Casa Professa|Discesa Maccheronai|Via Argenteria (Nuova|Vecchia)|Via Cassari|Via Materassai|Via Coltellieri|Via Chiavettieri|Piazza Garraffello|Via Garraffello|Piazza Caracciolo|Via Sant'Agostino|Via Beati Paoli|Via Cappuccinelle|Via Porta Carini)$")


def load(src, i, j):
    try:
        with open(os.path.join(src, "%d_%d.json" % (i, j))) as f:
            return json.load(f)
    except FileNotFoundError:
        return None


def half_width(r):
    if r["k"] == "pedestrian":
        return max(r.get("w") or 6, 6.0) / 2
    return (r.get("cw") or CARRIAGEWAY[r["k"]]) / 2


def drives(r):
    if r.get("tn") or r.get("br") or len(r.get("p", ())) < 4 or MARKET_ST.match(r.get("n") or ""):
        return False
    return r["k"] in CARRIAGEWAY or (r["k"] == "pedestrian" and bool(TRANSIT.match(r.get("n") or "")))


def heading(line, s):
    a, b = line.interpolate(max(0.0, s - 1)), line.interpolate(min(line.length, s + 1))
    return math.atan2(b.y - a.y, b.x - a.x)


def cross_share(line, s, hw, g):
    p, th = line.interpolate(s), heading(line, s)
    nx, nz = -math.sin(th), math.cos(th)
    seg = LineString([(p.x - nx * hw, p.y - nz * hw), (p.x + nx * hw, p.y + nz * hw)])
    return seg.intersection(g).length / seg.length if not g.is_empty else 0.0


def crosses_foot(foot, q, th):
    """A footway line crosses the piece q at more than FOOT_ANGLE degrees to the road."""
    if foot.is_empty or not foot.intersects(q.buffer(0.5)):
        return False
    for f in getattr(foot, "geoms", [foot]):
        x = f.intersection(q.buffer(0.5))
        if x.is_empty:
            continue
        p = x.representative_point()
        fh = heading(f, f.project(p))
        d = abs((th - fh + math.pi / 2) % math.pi - math.pi / 2)
        if math.degrees(d) > FOOT_ANGLE:
            return True
    return False


def safe_cut(line, X):
    try:
        return line.intersection(X)
    except shapely.errors.GEOSException:
        return line.intersection(shapely.make_valid(shapely.set_precision(X, 0.01)))


def patch(src, i, j):
    """(tile dict or None when nothing changes, stats)."""
    t0 = load(src, i, j)
    st = (t0 or {}).get("streets")
    if not st or st.get("xr") or not st.get("asphalt") or not (st.get("raised") or st.get("paving")):
        return None, None
    tx0, tz0 = i * T, j * T
    tile = box(tx0, tz0, tx0 + T, tz0 + T)
    R = tile.buffer(WIN, join_style=2)
    L = {n: [] for n in LAYERS}
    groups, ped_lines, plazas, foot_lines = {}, [], [], []
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            t = t0 if a == 0 and b == 0 else load(src, i + a, j + b)
            if not t:
                continue
            for n in LAYERS:
                g = layer(t.get("streets"), n, R)
                if not g.is_empty:
                    L[n].append(g)
            for r in t.get("roads", []):
                p = r.get("p") or []
                if len(p) < 4:
                    continue
                ln = LineString(list(zip(p[0::2], p[1::2])))
                if not ln.intersects(R):
                    continue
                if drives(r):
                    groups.setdefault((r["k"], r.get("n") or "", half_width(r)), []).append(ln)
                elif r["k"] == "pedestrian" and not r.get("tn"):
                    ped_lines.append(ln)
                elif r["k"] == "footway":
                    foot_lines.append(ln)
            for ar in t.get("areas", []):
                if ar.get("k") == "plaza":
                    pg = to_poly(ar["p"])
                    if pg is not None and pg.intersects(R):
                        plazas.append(pg)
    L = {n: U(v) for n, v in L.items()}
    A = L["asphalt"]
    if A.is_empty:
        return None, None
    shapely.prepare(A)
    ped = U([ln for ln in ped_lines])
    plaza = U(plazas)
    foot = U(foot_lines)
    stats = {"raised": [], "paving": [], "skipped": [], "crossings": 0}
    cuts = {"raised": [], "paving": []}
    for (k, name, hw), lines in groups.items():
        merged = shapely.line_merge(shapely.unary_union(lines))
        for line in ([merged] if merged.geom_type == "LineString" else list(getattr(merged, "geoms", []))):
            if line.length < MIN_RUN:
                continue
            for lay in ("raised", "paving"):
                X = L[lay]
                if X.is_empty:
                    continue
                x = safe_cut(line, X)
                parts = [x] if x.geom_type == "LineString" else [q for q in getattr(x, "geoms", []) if q.geom_type == "LineString"]
                for q in parts:
                    if not (MIN_RUN <= q.length <= MAX_RUN):
                        continue
                    s0, s1 = sorted((line.project(Point(q.coords[0])), line.project(Point(q.coords[-1]))))
                    if s0 - END < 0 or s1 + END > line.length:
                        continue
                    if not (A.contains(line.interpolate(s0 - END)) and A.contains(line.interpolate(s1 + END))):
                        continue
                    sm = (s0 + s1) / 2
                    if cross_share(line, sm, max(hw, 2.5), A) >= MID_ASPH:
                        continue
                    mid = line.interpolate(sm)
                    if not tile.buffer(MAX_RUN, join_style=2).contains(mid):
                        continue
                    rec = {"x": round(mid.x, 1), "z": round(mid.y, 1), "len": round(q.length, 1), "k": k, "n": name}
                    if lay == "paving":
                        why = None
                        if q.length <= FOOT_RUN and crosses_foot(foot, q, heading(line, sm)):
                            stats["crossings"] += tile.contains(mid)   # a mapped footway crossing: its stone strip is drawn on purpose (tiles.py PEDESTRIAN)
                            continue
                        if not plaza.is_empty and plaza.contains(mid):
                            why = "in a pedestrian area"
                        elif not ped.is_empty and ped.distance(mid) < hw + 1:
                            near = [p for p in getattr(ped, "geoms", [ped]) if p.distance(mid) < hw + 1]
                            th = heading(line, sm)
                            for p in near:
                                ph = heading(p, p.project(mid))
                                d = abs((th - ph + math.pi / 2) % math.pi - math.pi / 2)
                                if math.degrees(d) < PED_ALONG:
                                    why = "along a pedestrian street"
                                    break
                        if why:
                            if tile.contains(mid):
                                stats["skipped"].append(dict(rec, why=why))
                            continue
                    piece = substring(line, max(0.0, s0 - 1.0), min(line.length, s1 + 1.0))
                    cuts[lay].append(I(piece.buffer(hw, quad_segs=6), X))
                    if tile.contains(mid):
                        stats[lay].append(rec)
    if not cuts["raised"] and not cuts["paving"]:
        return None, stats
    cut_r, cut_p = U(cuts["raised"]), U(cuts["paving"])
    if I(U([cut_r, cut_p]), tile).area < 0.5:
        return None, stats
    Rz2 = poly_only(D(L["raised"], cut_r)) if not cut_r.is_empty else L["raised"]
    P2 = poly_only(D(L["paving"], cut_p)) if not cut_p.is_empty else L["paving"]
    # A crossing only adds asphalt. As in road_edge, mitred buffer cleanup
    # can collapse a whole connected polygon (Via Pitrè, tile -8_1).
    # Compare inside this tile so the neighbouring margin cannot mask it.
    merged = poly_only(shapely.make_valid(U([A, cut_r, cut_p])))
    cleaned = poly_only(shapely.make_valid(merged.buffer(0.02, join_style=2).buffer(-0.02, join_style=2)))
    A2 = cleaned if I(cleaned, tile).area >= 0.98 * I(merged, tile).area else merged
    A2, Rz2, P2 = (poly_only(shapely.make_valid(I(g, R).simplify(SIMPLIFY))) for g in (A2, Rz2, P2))
    if I(A2, tile).area < 0.98 * I(A, tile).area:
        return None, dict(stats, refused="lost asphalt after simplification")
    Rz2, P2 = poly_only(D(Rz2, A2)), poly_only(D(P2, A2))

    # kerbs, as tools/tiles.py: the asphalt's outline where a pavement, a green or a median touches it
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

    for n, g in (("asphalt", A2), ("raised", Rz2), ("paving", P2)):
        if n == "raised" and cut_r.is_empty or n == "paving" and cut_p.is_empty:
            continue
        g = I(g, tile)
        cells = chunked(g, tx0, tz0) if not g.is_empty else []
        if cells or n in st:
            st[n] = cells
    st["curbs"] = curbs
    st["xr"] = 1
    stats["m2"] = round(I(U([cut_r, cut_p]), tile).area)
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
    ap.add_argument("--report", action="store_true", help="write report.json (every piece put back and every one skipped) in the staging folder")
    ap.add_argument("--jobs", type=int, default=max(1, (os.cpu_count() or 2) - 1))
    a = ap.parse_args()
    names = a.tiles.split(",") if a.tiles else [f[:-5] for f in sorted(os.listdir(a.src)) if f.endswith(".json")]
    ij = [tuple(int(v) for v in n.split("_")) for n in names]
    # every tile reads its neighbours as they were baked, so the changed tiles go to a staging folder first
    stage = a.out or os.path.join(ROOT, "data", "xr_stage")
    os.makedirs(stage, exist_ok=True)
    with mp.Pool(a.jobs) as pool:
        res = pool.map(_one, [(a.src, stage, i, j) for i, j in ij], chunksize=4)
    ok = [(i, j, c, s) for i, j, c, s in res if isinstance(s, dict)]
    changed = [(i, j) for i, j, c, s in ok if c]
    errs = [(i, j, s) for i, j, c, s in res if isinstance(s, str)]
    n = lambda key: sum(len(s[key]) for _, _, _, s in ok)   # noqa: E731
    print("tiles %d, changed %d, raised pieces %d, paving pieces %d, skipped (stone kept) %d, footway crossings left %d, asphalt put back %d m2, errors %d"
          % (len(ij), len(changed), n("raised"), n("paving"), n("skipped"), sum(s["crossings"] for _, _, _, s in ok), sum(s.get("m2", 0) for _, _, c, s in ok if c), len(errs)))
    for e in errs[:20]:
        print("  ", e)
    if a.report:
        with open(os.path.join(stage, "report.json"), "w") as f:
            json.dump({"%d_%d" % (i, j): s for i, j, c, s in ok if s["raised"] or s["paving"] or s["skipped"]}, f, indent=0, ensure_ascii=False)
    if not a.out:
        for i, j in changed:
            os.replace(os.path.join(stage, "%d_%d.json" % (i, j)), os.path.join(a.src, "%d_%d.json" % (i, j)))
        print("installed into", a.src)
    return 1 if errs else 0


if __name__ == "__main__":
    sys.exit(main())
