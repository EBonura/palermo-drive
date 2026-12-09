#!/usr/bin/env python3
"""Buildings that stand on a road: every building outline against every drivable road centreline of the baked tiles.

  python3 tools/road_buildings.py world            report only (tools/road_buildings_report.txt)
  python3 tools/road_buildings.py world --fix      also rewrites the tiles

A hit is a road centreline (tunnels and building passages left out: the road really is under the building there) that runs more than MIN_IN metres
inside a building's outline, courtyards (holes) not counted. What --fix does with a hit:
  roof     a canopy (building=roof: a petrol station's, a station platform's) is open underneath (src/buildings/canopies.js): kept; cut only where a bridge runs through it
  cut      a corridor the width of the road is cut out of the outline (and of its height parts); pieces under MIN_PIECE m2 are dropped
  left     a service road or footway inside a big building (a car park, a mall, a courtyard drive): left alone and listed
  fence    a fence, wall or guard rail that crosses a road (not one a bridge passes over): a gap the width of the road is opened in it
  --paths  items.json of tools/traverse/items.mjs: every path of the traversal test is cleared of buildings and fences as well (run items.mjs first)
Needs shapely (pip install shapely): run it in the cloud. Run after tools/tiles.py; it is safe to run twice.
"""
import json, glob, os, sys
from shapely.geometry import Polygon, LineString, MultiPolygon
from shapely.ops import unary_union, substring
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
    # the paths of the traversal test (tools/traverse/items.mjs > items.json, --paths items.json): the way onto, over, under and through every bridge and tunnel must be clear whatever
    # the road is (a service drive in a big building, a passage through one, a footbridge's stairs)
    paths = []
    pf = next((sys.argv[i + 1] for i, a in enumerate(sys.argv[:-1]) if a == "--paths"), None)
    if pf:
        for it in json.load(open(pf)):
            q = it["p"]
            if len(q) >= 4 and not it.get("skip"):
                paths.append((it, LineString([(q[i], q[i + 1]) for i in range(0, len(q) - 1, 2)])))
    ptree = STRtree([l for _i, l in paths]) if paths else None

    def forced(g, b):
        res = []
        if ptree is None:
            return res
        for i in ptree.query(g):
            it, l = paths[int(i)]
            x = l.intersection(g)
            c = x.length
            wide = (it.get("w") or 6) / 2 + SIDE
            if c < 1.0 and (it["part"].startswith("foot") or l.buffer(wide, cap_style=3).intersection(g).area < 3.0):   # (the square end of the corridor counts: a car arrives with its nose past the path's end)
                continue
            if c < 1.0:
                x = l.buffer(wide, cap_style=3).intersection(g)
            bg, hk = b.get("g"), it.get("hk")
            if it["part"].startswith("foot"):   # only the bridge itself (the walk to it stops at a building's door, items.mjs): the footbridge of Notarbartolo station starts inside the station
                e0, e1 = it.get("e0") or 0, it.get("e1") or 0
                if l.length - e0 - e1 < 2:
                    continue
                l = substring(l, max(0, e0 - 1.5), min(l.length, l.length - e1 + 1.5))   # (and a step past each end: the wall the stairs start at)
                x = l.intersection(g)
                c = x.length
                if c < 1.0:
                    continue
            if it["lvl"] == "top":
                if (it.get("rise") or 0) >= 2:   # a raised deck: only the way on and off (the house in the middle is under the span)
                    e0, e1 = (it.get("e0") or 14) + 8, (it.get("e1") or 14) + 8
                    ends = unary_union([substring(l, 0, min(l.length, e0)), substring(l, max(0, l.length - e1), l.length)])
                    if ends.buffer(wide, cap_style=3).intersection(g).area < 3.0:
                        continue
                    l = unary_union([substring(l, 0, min(l.length, e0)), substring(l, max(0, l.length - e1), l.length)])
                elif bg is not None and hk is not None and bg + (b.get("h") or 3) < hk - 0.5:   # the house is under the deck
                    continue
            else:   # a tunnel or a road in a trench: a house whose foot is 3.5 m or more over the floor stands on the street above it (in a cutting it does not stop a car, src/player/vehicle-sphere.js)
                fy = it.get("fy")
                if b.get("t") == "roof":
                    continue
                if bg is None and it["part"].startswith("tunnel"):   # no surveyed foot: left to the game (the tunnel may be deep under it)
                    continue
                if bg is not None and fy:
                    fr = l.project(x.centroid) / (l.length or 1)
                    if bg - (fy[0] + (fy[1] - fy[0]) * fr) >= 3.5:
                        continue
            res.append((max(c, 1.0), {"w": it.get("w") or 6, "cap": 2 if it["part"].startswith("foot") else 3, "k": "path", "n": it.get("name") or it["id"], "br": 1 if it["lvl"] == "top" else 0}, l))
        return res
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
            must = forced(g, b)
            tot = sum(h[0] for h in hits)
            if tot < MIN_IN and not must:
                keep.append(b)
                continue
            if tot < MIN_IN:
                hits = []
            major = [h for h in hits if h[1]["k"] not in MINOR or h[1].get("br")]
            top = max(hits + must, key=lambda h: h[0])[1]
            if b.get("t") == "roof":   # an open canopy (src/buildings/canopies.js): a road may run under it, a bridge may not run through it
                over = [h for h in hits if h[1].get("br")]
                what, use = ("cut", over) if over else ("roof", None)
            elif major and sum(h[0] for h in major) >= MIN_IN:
                what, use = "cut", hits if g.area < BIG else major
            elif g.area < BIG:
                what, use = "cut", hits
            else:
                what, use = "left", None
            if must:
                what, use = "cut", (use or []) + must
            c = g.centroid
            out.append((what, tot, b["id"], b.get("n", ""), b.get("t", ""), round(g.area), b.get("h"), top.get("n") or top["k"], top["k"], "bridge" if top.get("br") else "", round(c.x), round(c.y)))
            if what in ("left", "roof") or not fix:
                keep.append(b)
                continue
            changed.add(f)
            lane = unary_union([l.buffer(r.get("w", 6) / 2 + (2.5 if b.get("t") == "roof" else SIDE), cap_style=r.get("cap", 2), join_style=2) for _c, r, l in use])   # (a test path gets a square end: room for the car that arrives)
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
    # ---- fences, walls and guard rails that cross a road: a gap the width of the road at each crossing (the tram's fences ran across Via Pitre) ----
    import math
    from shapely.geometry import Point
    ncross, fchanged = 0, set()
    for f, d in tiles.items():
        new = []
        for r in d.get("fences", []):
            q = r.get("p") or []
            if len(q) < 4:
                new.append(r)
                continue
            line = LineString([(q[i], q[i + 1]) for i in range(0, len(q) - 1, 2)])
            holes = []
            for i in tree.query(line):
                rd, l = roads[int(i)]
                if rd.get("br"):   # a bridge passes over the fence
                    continue
                x = line.intersection(l)
                for pt in ([x] if x.geom_type == "Point" else [g for g in getattr(x, "geoms", []) if g.geom_type == "Point"]):
                    sa, sb = line.project(pt), l.project(pt)
                    a0, a1 = line.interpolate(max(0, sa - 1)), line.interpolate(min(line.length, sa + 1))
                    b0, b1 = l.interpolate(max(0, sb - 1)), l.interpolate(min(l.length, sb + 1))
                    ux, uz, vx, vz = a1.x - a0.x, a1.y - a0.y, b1.x - b0.x, b1.y - b0.y
                    sin = abs(ux * vz - uz * vx) / ((math.hypot(ux, uz) * math.hypot(vx, vz)) or 1)
                    if sin < 0.25:   # running along the road, not across it
                        continue
                    holes.append(pt.buffer(min(14.0, (rd.get("w", 6) / 2 + 1.5) / max(sin, 0.4))))
                    out.append(("fence", 0.0, r.get("k", ""), "", "", 0, r.get("h"), rd.get("n") or rd["k"], rd["k"], "", round(pt.x), round(pt.y)))
            if ptree is not None:
                for i in ptree.query(line):
                    it, l = paths[int(i)]
                    w = (it.get("w") or 6) / 2 + 0.4
                    if (it["lvl"] == "top" and (it.get("rise") or 0) >= 2) or it["part"].startswith("tunnel"):   # only the way on and off: over the span the fence is on another level (src/player/vehicle-sphere.js)
                        e0, e1 = (it.get("e0") or 14) + 9, (it.get("e1") or 14) + 9
                        zone = unary_union([substring(l, 0, min(l.length, e0)).buffer(w, cap_style=2), substring(l, max(0, l.length - e1), l.length).buffer(w, cap_style=2)])
                    else:
                        zone = l.buffer(w, cap_style=2)
                    if line.intersects(zone):
                        holes.append(zone)
                        out.append(("fence", 0.0, r.get("k", ""), "", "", 0, r.get("h"), it.get("name") or it["id"], "path", "", round(line.centroid.x), round(line.centroid.y)))
            if not holes:
                new.append(r)
                continue
            ncross += len(holes)
            if not fix:
                new.append(r)
                continue
            fchanged.add(f)
            rest = line.difference(unary_union(holes))
            for g in (rest.geoms if hasattr(rest, "geoms") else [rest]):
                if g.geom_type == "LineString" and g.length > 1.5:
                    nr = dict(r)
                    nr["p"] = [round(v, 1) for c in g.coords for v in c]
                    new.append(nr)
        if f in fchanged:
            d["fences"] = new
    changed |= fchanged
    print("fence crossings", ncross)
    out.sort(key=lambda o: (o[0], -o[1]))
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "road_buildings_report.txt"), "w") as fh:
        for o in out:
            fh.write("%-5s %6.1f m  %-14s %-34s %-12s %6d m2 h %-5s on %-34s %-12s %-6s at %d,%d\n" % (o[0], o[1], o[2], o[3][:34], str(o[4])[:12], o[5], o[6], o[7][:34], o[8], o[9], o[10], o[11]))
    for w in ("roof", "cut", "left", "fence"):
        print(w, sum(1 for o in out if o[0] == w))
    if fix:
        for f in sorted(changed):
            json.dump(tiles[f], open(f, "w"), separators=(",", ":"))
        print("rewritten:", len(changed), "tiles")


if __name__ == "__main__":
    main()
