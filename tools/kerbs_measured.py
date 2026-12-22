"""Streets measured on the aerial photo: kerbs from tools/street_kerbs.json, pavement from the kerb to the building wall
(a patch over the baked world tiles, run after tools/road_edge.py).

    tools/.venv/bin/python -I tools/kerbs_measured.py --tiles 0_0,0_-1            patch world/tiles in place
    tools/.venv/bin/python -I tools/kerbs_measured.py --tiles 0_0 --out DIR       write the changed tiles into DIR instead

Why. The bake draws a street's pavement as a fixed band per road class, cut from the Comune's 2011 street outline, with the road
width from OSM tags that leave out the parking lanes. Laid over the aerial photo the kerbs are 1 to 3 m off and some pavements
do not exist (owner's review, 7 Dec). No open dataset has measured kerbs for the centre (Comune datasets 280 and 281, the
regional 1:2000 map, OSM: checked 7 Dec), so the kerbs are read by hand from the Regione Siciliana orthophoto ATA 2012-13, 15 cm
(SITR, CC BY 4.0), on a 1 m grid in game coordinates, and written into tools/street_kerbs.json.

The table. Each entry is one stretch of street:
  kerbs  {"n", "kl": [x, z, ...], "kr": [x, z, ...]}   the two kerb lines, both drawn the same way along the street
         the carriageway is the polygon between them; the pavement runs from each kerb to the building wall, at most PAV_MAX m,
         or "pl" / "pr" m on the kl / kr side where open ground (a car park, a garden) lies beyond the pavement
  wall   {"n", "p": [x, z, ...], "r": m}               a lane with no pavement: asphalt from wall to wall within r m of the line
         (stone paving in it is kept)
  square {"n", "p": [x, z, ...], "square": 1}         a paved square: inside the polygon everything but the measured carriageways,
         the walls and the green beds becomes one stone surface (no raised slabs, no leftover asphalt)
  "isl" [[x, z, ...], ...]                             on any entry or alone: islands and medians in the carriageway, raised pavement
  "bed" [[x, z, ...], ...]                             the same, planted: they go to the green layer with a kerb round them
  "asph" [[x, z, ...], ...]                            plain tarmac: a car park's mouth, the gap between two measured stretches
Lawns, medians and land cover polygons of the map that lie in a measured carriageway or its pavement are dropped.
The asphalt of the streets that meet a measured one is kept where it joins it, and the joins get round corners of FILLET m.
A patched tile carries streets.km = 1 and is left alone on a second run.
"""
import argparse
import json
import os
import sys

import shapely
from shapely.geometry import LineString, Polygon, box

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from pave_to_wall import (DENSIFY, LAYERS, SIMPLIFY, T, I, D, U, chunked, layer, polys_of, poly_only, ROOT, WORLD)  # noqa: E402
from road_cross import load  # noqa: E402

TABLE = os.path.join(HERE, "street_kerbs.json")
PAV_MAX = 7.0      # the widest pavement a kerb gets towards the wall
FILLET = 3.5       # radius of the corners where a side street joins a measured one
WIN = 40.0
SLIVER = 25.0     # m2: a raised piece this small against stone is a strip of the wrong grey


def pts(flat):
    return list(zip(flat[0::2], flat[1::2]))


def shapes(entries, walls, stone):
    """(asphalt, area the table decides) of the measured streets."""
    asph, area = [], []
    for e in entries:
        if e.get("square") or not ("kl" in e or "p" in e):
            continue
        if "kl" in e:
            kl, kr = pts(e["kl"]), pts(e["kr"])
            cw = Polygon(kl + kr[::-1]).buffer(0)
            pl, pr = e.get("pl", PAV_MAX), e.get("pr", PAV_MAX)
            l_out = LineString(kl).offset_curve(pl, join_style=2)
            r_out = LineString(kr).offset_curve(-pr, join_style=2)
            if l_out.distance(cw) < pl - 0.3:        # offset_curve's side follows the line's direction: take the other one
                l_out, r_out = LineString(kl).offset_curve(-pl, join_style=2), LineString(kr).offset_curve(pr, join_style=2)
            band = Polygon(list(l_out.coords) + list(r_out.coords)[::-1]).buffer(0)
            asph.append(cw)
            area.append(D(U([band, cw]), walls))
        else:
            ln = LineString(pts(e["p"]))
            a = D(ln.buffer(e["r"], cap_style=2, join_style=2), walls, stone)   # a lane paved in stone keeps it
            asph.append(a)
            area.append(a)
    return U(asph), U(area)


def patch(src, i, j, entries):
    t0 = load(src, i, j)
    st = (t0 or {}).get("streets")
    if not st or st.get("km"):
        return None, None
    tx0, tz0 = i * T, j * T
    tile = box(tx0, tz0, tx0 + T, tz0 + T)
    R = tile.buffer(WIN, join_style=2)
    near = [t for a in (-1, 0, 1) for b in (-1, 0, 1) for t in [t0 if a == 0 and b == 0 else load(src, i + a, j + b)] if t]
    walls = U([Polygon(pts(b["p"])).buffer(0) for t in near for b in t.get("buildings", []) if len(b.get("p", ())) >= 6
               and Polygon(pts(b["p"])).intersects(R)])
    L = {n: U([layer(t.get("streets"), n, R) for t in near]) for n in LAYERS}
    A_m, area = shapes(entries, walls, L["paving"])
    sq = D(U([Polygon(pts(e["p"])).buffer(0) for e in entries if e.get("square")]), walls)
    isl = D(U([Polygon(pts(q)).buffer(0) for e in entries for q in e.get("isl", [])]), walls)
    bed = D(U([Polygon(pts(q)).buffer(0) for e in entries for q in e.get("bed", [])]), walls)
    ground = U([isl, bed])
    lot = D(U([Polygon(pts(q)).buffer(0) for e in entries for q in e.get("asph", [])]), walls)
    A_m, area = D(U([A_m, lot]), ground), U([area, lot])
    G2, M2 = U([D(L["green"], area, A_m, isl), bed]), D(L["median"], A_m, ground)
    if I(U([area, sq, ground]), tile).area < 0.5:
        return None, None
    A = L["asphalt"]
    # side streets: the old asphalt that touches the area from outside keeps its run into it, up to the measured carriageway
    side = [p for p in polys_of(D(A, area)) if p.buffer(0.3).intersects(area)]
    joins = []
    for p in side:
        reach = p.buffer(PAV_MAX + 1.0, cap_style=2, join_style=2)
        joins.append(I(A, area, reach, A_m.buffer(PAV_MAX + 1.0)))
    A2 = U([D(A, area), A_m] + joins)
    # round corners only inside the area (the outside was already shaped by tools/road_edge.py)
    closed = A2.buffer(FILLET, quad_segs=6).buffer(-FILLET, quad_segs=6)
    A2 = U([A2, I(D(closed, A2), area, D(area.buffer(0), walls))])
    A2 = poly_only(shapely.make_valid(I(A2, R)))
    A2 = D(A2, ground)
    P2 = D(L["paving"], A_m, ground, *joins)
    raised = D(area, A2, P2, G2, M2, walls)
    Rz2 = U([D(L["raised"], area, A2, bed), D(raised, bed), isl])
    V2 = D(L["verge"], area, A2, ground)
    if not sq.is_empty:   # a square: everything that is not a measured carriageway, a wall or a green bed is one stone surface
        sq = D(sq, A_m, L["green"], L["water"])
        A2, Rz2, V2 = D(A2, sq), D(Rz2, sq), D(V2, sq)
        P2 = U([P2, sq])
    out = {"asphalt": A2, "raised": Rz2, "paving": P2, "verge": V2, "green": G2, "median": M2}
    for k in out:
        out[k] = poly_only(shapely.make_valid(I(out[k], R).simplify(SIMPLIFY)))
    out["raised"] = poly_only(D(out["raised"], out["asphalt"]))
    # no two greys in strips: a small piece of raised pavement in the measured area that touches the stone becomes stone
    strip = [p for p in polys_of(I(out["raised"], area)) if p.area < SLIVER and p.buffer(0.3).intersects(out["paving"])]
    if strip:
        g = U(strip)
        out["raised"], out["paving"] = poly_only(D(out["raised"], g)), poly_only(U([out["paving"], g]))
    out["paving"] = poly_only(D(out["paving"], out["asphalt"], out["raised"]))
    out["verge"] = poly_only(D(out["verge"], out["asphalt"], out["raised"]))

    curbs = []
    touch = U([out["raised"], out["green"], out["median"]]).buffer(0.3)
    for p in polys_of(shapely.orient_polygons(out["asphalt"])):
        for rg in [p.exterior] + list(p.interiors):
            seg = I(LineString(rg.coords), touch, tile)
            for g in ([seg] if seg.geom_type == "LineString" else getattr(seg, "geoms", [])):
                if g.geom_type == "LineString" and g.length > 0.5:
                    g = shapely.segmentize(g, DENSIFY)
                    curbs.append([round(c, 1) for pt in g.coords for c in pt[:2]])
    for n, g in out.items():
        cells = chunked(I(g, tile), tx0, tz0) if not g.is_empty else []
        if cells or n in st:
            st[n] = cells
    st["curbs"] = curbs
    if t0.get("areas") and not A_m.is_empty:   # a lawn of the map that is mostly carriageway on the photo
        t0["areas"] = [a for a in t0["areas"] if a["k"] != "green" or len(a["p"]) < 6 or I(Polygon(pts(a["p"])).buffer(0), U([area, A_m])).area < 0.5 * Polygon(pts(a["p"])).area]
    st["km"] = 1
    return t0, {"area_m2": round(I(area, tile).area, 1), "asphalt_m2": round(I(A_m, tile).area, 1)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--src", default=os.path.join(WORLD, "tiles"))
    ap.add_argument("--out", default=None)
    ap.add_argument("--tiles", required=True, help="comma-separated i_j names")
    ap.add_argument("--table", default=TABLE)
    a = ap.parse_args()
    entries = json.load(open(a.table))["streets"]
    stage = a.out or os.path.join(ROOT, "data", "km_stage")
    os.makedirs(stage, exist_ok=True)
    changed = []
    for n in a.tiles.split(","):
        i, j = (int(v) for v in n.split("_"))
        t, s = patch(a.src, i, j, entries)
        print(n, s)
        if t is not None:
            with open(os.path.join(stage, n + ".json"), "w") as f:
                json.dump(t, f, separators=(",", ":"), ensure_ascii=False)
            changed.append(n)
    if not a.out:
        for n in changed:
            os.replace(os.path.join(stage, n + ".json"), os.path.join(a.src, n + ".json"))
        print("installed into", a.src)


if __name__ == "__main__":
    main()
