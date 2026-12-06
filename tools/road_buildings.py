#!/usr/bin/env python3
"""Buildings that stand on a road: every building outline against every drivable road centreline of the baked tiles.

  python3 tools/road_buildings.py world            report only (tools/road_buildings_report.txt)
  python3 tools/road_buildings.py world --fix      also rewrites the tiles

A hit is a road centreline (tunnels and building passages left out: the road really is under the building there) that runs more than MIN_IN metres
inside a building's outline, courtyards (holes) not counted. What --fix does with a hit:
  roof     a canopy (building=roof: a petrol station's, a station platform's) is drawn as a solid block: removed where a road runs under it
  cut      a corridor the width of the road is cut out of the outline (and of its height parts); pieces under MIN_PIECE m2 are dropped
  left     a service road or footway inside a big building (a car park, a mall, a courtyard drive): left alone and listed
Needs shapely (pip install shapely): run it in the cloud. Run after tools/tiles.py; it is safe to run twice.
"""
import json, glob, os, sys
from shapely.geometry import Polygon, LineString, MultiPolygon
from shapely.ops import unary_union
from shapely.strtree import STRtree

MIN_IN, MIN_PIECE, SIDE = 4.0, 30.0, 0.8
MINOR = {"service", "pedestrian"}
BIG = 700.0   # a minor road inside a building bigger than this is the building's own (parking, courtyard)
DRIVE = {"motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link", "secondary", "secondary_link", "tertiary", "tertiary_link",
         "residential", "unclassified", "living_street"} | MINOR


def poly(p, holes=()):
    ring = lambda q: [(q[i], q[i + 1]) for i in range(0, len(q) - 1, 2)]
    try:
        g = Polygon(ring(p), [ring(h) for h in holes if len(h) >= 6])
        if not g.is_valid:
            g = g.buffer(0)
        return g if g.area > 1 else None
    except Exception:
        return None


def flat(ring):
    c = list(ring.coords)[:-1]
    return [round(v, 1) for q in c for v in q]


def polys(g):
    return [x for x in (g.geoms if hasattr(g, "geoms") else [g]) if isinstance(x, Polygon) and x.area > 0.5]


def main():
    world = next((a for a in sys.argv[1:] if not a.startswith("--")), "world")
    fix = "--fix" in sys.argv
    tiles = {f: json.load(open(f)) for f in sorted(glob.glob(os.path.join(world, "tiles", "*.json")))}
    roads, seen = [], set()
    for d in tiles.values():
        for r in d.get("roads", []):
            key = (r["k"], tuple(r["p"]))
            if key in seen or r.get("tn") or r["k"] not in DRIVE or len(r["p"]) < 4:
                continue
            seen.add(key)
            roads.append((r, LineString([(r["p"][i], r["p"][i + 1]) for i in range(0, len(r["p"]) - 1, 2)])))
    tree = STRtree([l for _r, l in roads])
    out, changed = [], set()
    for f, d in tiles.items():
        keep = []
        for b in d.get("buildings", []):
            g = poly(b["p"], b.get("holes", ()))
            if g is None:
                keep.append(b)
                continue
            hits = []
            for i in tree.query(g):
                r, l = roads[int(i)]
                c = l.intersection(g).length
                if c > 0.5:
                    hits.append((c, r, l))
            tot = sum(h[0] for h in hits)
            if tot < MIN_IN:
                keep.append(b)
                continue
            major = [h for h in hits if h[1]["k"] not in MINOR or h[1].get("br")]
            top = max(hits, key=lambda h: h[0])[1]
            if b.get("t") == "roof":
                what, use = "roof", None
            elif major and sum(h[0] for h in major) >= MIN_IN:
                what, use = "cut", hits if g.area < BIG else major
            elif g.area < BIG:
                what, use = "cut", hits
            else:
                what, use = "left", None
            c = g.centroid
            out.append((what, tot, b["id"], b.get("n", ""), b.get("t", ""), round(g.area), b.get("h"), top.get("n") or top["k"], top["k"], "bridge" if top.get("br") else "", round(c.x), round(c.y)))
            if what == "left" or not fix:
                keep.append(b)
                continue
            changed.add(f)
            if what == "roof":
                continue
            lane = unary_union([l.buffer(r.get("w", 6) / 2 + SIDE, cap_style=2, join_style=2) for _c, r, l in use])
            rest = [x for x in polys(g.difference(lane)) if x.area >= MIN_PIECE]
            for n, x in enumerate(sorted(rest, key=lambda x: -x.area)):
                nb = dict(b)
                nb["id"] = b["id"] if n == 0 else "%s~%d" % (b["id"], n)
                nb["p"] = flat(x.exterior)
                hs = [flat(h) for h in x.interiors if Polygon(h).area > 2]
                nb.pop("holes", None)
                if hs:
                    nb["holes"] = hs
                if b.get("parts"):
                    ps = []
                    for pp, ph in b["parts"]:
                        pg = poly(pp)
                        if pg is not None:
                            ps += [[flat(y.exterior), ph] for y in polys(pg.intersection(x)) if y.area > 4]
                    if ps:
                        nb["parts"] = ps
                    else:
                        nb.pop("parts", None)
                        nb.pop("split", None)
                keep.append(nb)
        if f in changed:
            d["buildings"] = keep
    out.sort(key=lambda o: (o[0], -o[1]))
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "road_buildings_report.txt"), "w") as fh:
        for o in out:
            fh.write("%-5s %6.1f m  %-14s %-34s %-12s %6d m2 h %-5s on %-34s %-12s %-6s at %d,%d\n" % (o[0], o[1], o[2], o[3][:34], str(o[4])[:12], o[5], o[6], o[7][:34], o[8], o[9], o[10], o[11]))
    for w in ("roof", "cut", "left"):
        print(w, sum(1 for o in out if o[0] == w))
    if fix:
        for f in sorted(changed):
            json.dump(tiles[f], open(f, "w"), separators=(",", ":"))
        print("rewritten:", len(changed), "tiles")


if __name__ == "__main__":
    main()
