"""Reclaim excess asphalt along façades after road_edge.py.
tools/.venv/bin/python -I tools/frontage_walks.py [--write]

Widths are estimates, not municipal measurements. At the Via Roma / Cassaro
crossing (Mapillary 1020085515473390) a pavement with a tree, bin and room
to pass had been baked as just 0.8 m. Only use the surplus outside the mapped
traffic corridor, including side roads. Work in the existing polygon layers.
"""

import argparse
import json
from multiprocessing import Pool
from pathlib import Path
import sys

import shapely as sh
from shapely.geometry import LineString, box

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pave_to_wall import (
    WORLD,
    T,
    CHUNK,
    DENSIFY,
    D,
    I,
    U,
    chunked,
    layer,
    polys_of,
    to_poly,
)
from road_edge import road_lines
from road_cross import load, half_width

SRC = Path(WORLD) / "tiles"
MAIN = {"primary", "secondary", "tertiary", "unclassified"}
WIDTH = 2.65
MARGIN = 0.5  # extra beyond carriageway for rounding and marking clearance


def main_road(r):
    return r["k"] in MAIN and not (r.get("tn") or r.get("br")) and len(r["p"]) >= 4


def restore(asphalt, raised, walls, frontage, protected):
    # Require continuity with existing sidewalks and enough run for a usable path.
    candidate = D(
        I(
            asphalt,
            frontage,
            walls.buffer(WIDTH, quad_segs=3),
            raised.buffer(3, quad_segs=2),
        ),
        protected,
    )
    bands = []
    for p in polys_of(candidate):
        if p.area < 6 or p.length < 14 or p.distance(raised) > 0.16:
            continue
        smooth = p.buffer(-0.29, quad_segs=2).buffer(0.29, quad_segs=2)
        if smooth.area >= 5:
            bands.append(smooth.simplify(0.11))
    return I(U(bands), asphalt)


def patch(name):
    i, j = map(int, name.split("_"))
    obj = load(SRC, i, j)
    st = obj.get("streets") or {}
    if st.get("walks") or not st.get("asphalt") or not st.get("raised"):
        return
    x, z = i * T, j * T
    tile = box(x, z, x + T, z + T)
    zone = tile.buffer(14, join_style=2)
    near = [
        a
        for h in (-1, 0, 1)
        for k in (-1, 0, 1)
        if (a := obj if not h and not k else load(SRC, i + h, j + k))
    ]
    paths = []
    for t in near:
        for r in t.get("roads", []):
            if not main_road(r):
                continue
            ln = LineString(list(zip(r["p"][::2], r["p"][1::2])))
            if ln.intersects(zone):
                paths.append(ln.buffer(half_width(r) + 4, quad_segs=3))
    if not paths:
        return
    frontage = I(U(paths), zone)
    search = frontage.buffer(WIDTH)
    sh.prepare(search)
    walls = [
        p
        for t in near
        for b in t.get("buildings", [])
        if not b.get("yb")
        and (p := to_poly(b["p"], b.get("holes", ()))) is not None
        and search.intersects(p)
    ]
    if not walls:
        return
    protected = U(
        [ln.buffer(hw + MARGIN, quad_segs=6) for ln, hw, _ in road_lines(near, zone)]
    )

    def read(n):
        return U([layer(t.get("streets"), n, zone) for t in near])

    a, r = read("asphalt"), read("raised")
    band = restore(a, r, U(walls), frontage, protected)
    change = I(tile, band)
    if change.area < 0.1:
        return
    # Repack only the cells touched, then trace kerbs across cell boundaries.
    updated = D(a, band)
    sidewalk = U([r, band.buffer(0.09, quad_segs=2)])
    sidewalk = D(sidewalk, updated)

    def key(pg):
        p = pg[0]
        return (
            int(((min(p[::2]) + max(p[::2])) * 0.5 - x) // CHUNK),
            int(((min(p[1::2]) + max(p[1::2])) * 0.5 - z) // CHUNK),
        )

    touched = {
        (h, k)
        for h in range(8)
        for k in range(8)
        if change.intersects(
            box(x + h * CHUNK, z + k * CHUNK, x + (h + 1) * CHUNK, z + (k + 1) * CHUNK)
        )
    }
    for n, g in [("asphalt", updated), ("raised", sidewalk)]:
        source = st[n]
        fresh = chunked(
            sh.set_precision(sh.make_valid(I(g.simplify(0.095), tile)), 0.01), x, z
        )
        st[n] = [p for p in source if key(p) not in touched] + [
            p for p in fresh if key(p) in touched
        ]
    kerbs = []
    touch = U([sidewalk, read("green"), read("median")]).buffer(0.3)
    for p in polys_of(sh.orient_polygons(updated.simplify(0.095))):
        for ring in [p.exterior, *p.interiors]:
            for seg in sh.get_parts(I(LineString(ring.coords), touch, tile)):
                if seg.geom_type == "LineString" and seg.length > 0.5:
                    kerbs.append(
                        [
                            round(c, 1)
                            for pt in sh.segmentize(seg, DENSIFY).coords
                            for c in pt
                        ]
                    )
    st["curbs"] = kerbs
    st["walks"] = 1
    before, after = I(a, tile), layer(st, "asphalt")
    if after.area < before.area * 0.90 or abs(
        before.area - change.area - after.area
    ) > max(12, change.area * 0.15):
        raise ValueError((name, before.area, change.area, after.area))
    return name, change.area, st


def checked(name):
    try:
        return patch(name)
    except (ValueError, sh.errors.GEOSException) as e:
        print("Skipped for geometry review", name, e, flush=True)


if __name__ == "__main__":
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--write", action="store_true")
    ap.add_argument("--jobs", type=int, default=5)
    ap.add_argument("tiles", nargs="*")
    args = ap.parse_args()
    names = args.tiles or sorted(p.stem for p in SRC.glob("*.json"))
    with Pool(args.jobs) as pool:
        results = [r for r in pool.imap_unordered(checked, names, chunksize=4) if r]
    print(len(results), "tiles,", round(sum(r[1] for r in results)), "m2")
    if args.write:
        for name, _, st in results:
            path = SRC / (name + ".json")
            obj = json.loads(path.read_text())
            obj["streets"] = st
            path.write_text(json.dumps(obj, separators=(",", ":")))
