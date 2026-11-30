"""Select conservative one-way junction boards for the focus areas from an OSM PBF."""

import argparse
from collections import Counter, defaultdict
from functools import lru_cache
import json
import math
from pathlib import Path

from props import proj
from signage import ROOT, contains, emits_road, enclosing, tile_id, unit


FOCUS = {
    "Politeama": (-462, -1007, 235),
    "Via della Libertà": (-1074, -2242, 235),
    "Via Roma": (253, 33, 235),
    "Noce": (-2440, -670, 175),
    "Zisa": (-1759, -44, 175),
}
ROAD_CLASSES = {"primary", "secondary", "tertiary", "unclassified", "residential", "living_street"}
ONEWAY = {"yes", "1", "true", "-1"}
RULE = "oneway-junction"
FURNITURE_CLEARANCE = {"crossing": 3.5, "tree": 1.0, "lamp": .8, "signal": 1.5, "bollard": .75, "busstop": 2.0}


def focus_at(point, buffer=0):
    x, z = point
    for zone, (cx, cz, radius) in FOCUS.items():
        if (x - cx) ** 2 + (z - cz) ** 2 <= (radius + buffer) ** 2:
            return zone
    return None


def project_distance(x, z, ax, az, bx, bz):
    dx, dz = bx - ax, bz - az
    span = dx * dx + dz * dz
    u = min(1, max(0, ((x - ax) * dx + (z - az) * dz) / span)) if span else 0
    return math.hypot(x - ax - u * dx, z - az - u * dz)


def public_surface_road(tags):
    if tags.get("highway") not in ROAD_CLASSES or not emits_road(tags) or tags.get("junction"):
        return False
    if tags.get("oneway") not in ONEWAY | {None, "no", "0", "false"}:
        return False
    if any(tags.get(key) not in (None, "yes", "public", "permissive")
           for key in ("access", "vehicle", "motor_vehicle", "motorcar")):
        return False
    return not any(":conditional" in key for key in tags if key.startswith(("oneway", "access", "vehicle", "motor")))


def allows_counterflow(tags):
    return any(key.startswith("oneway:") and value in ("no", "0", "false") or
               key.startswith("cycleway") and value.startswith("opposite")
               for key, value in tags.items())


def measure_source(source):
    import osmium

    nodes, roads, blocked = {}, {}, set()

    class Source(osmium.SimpleHandler):
        def node(self, node):
            if not node.location.valid():
                return
            lat, lon = node.location.lat, node.location.lon
            if 38.108 <= lat <= 38.148 and 13.324 <= lon <= 13.370:
                point = proj(lat, lon)
                if focus_at(point, 100):
                    nodes[node.id] = point

        def way(self, way):
            if way.tags.get("highway") not in ROAD_CLASSES:
                return
            refs = [node.ref for node in way.nodes]
            if not any(node in nodes for node in refs):
                return
            tags = dict(way.tags)
            if public_surface_road(tags):
                roads[way.id] = (tags, refs)

        def relation(self, relation):
            if relation.tags.get("type") == "restriction":
                blocked.update(m.ref for m in relation.members
                               if m.type == "n" and m.role == "via" and m.ref in nodes)

    Source().apply_file(str(source))
    return nodes, roads, blocked


def find_junctions(nodes, roads, blocked):
    incidence = defaultdict(list)
    for way, (tags, refs) in roads.items():
        direction = tags.get("oneway")
        for index, node in enumerate(refs):
            if node not in nodes:
                continue
            for step in (-1, 1):
                other = index + step
                if not 0 <= other < len(refs) or refs[other] not in nodes:
                    continue
                outward = unit(nodes[node], nodes[refs[other]])
                if outward is None:
                    continue
                permits_arrival = direction != "-1" if step < 0 else direction not in ONEWAY - {"-1"}
                incidence[node].append((way, tags.get("name"), outward, permits_arrival))

    counts = defaultdict(Counter)
    junctions = []
    for way, (tags, source_refs) in roads.items():
        direction = tags.get("oneway")
        name = tags.get("name")
        if not name or direction not in ONEWAY or allows_counterflow(tags) or len(source_refs) < 2:
            continue
        refs = source_refs[::-1] if direction == "-1" else source_refs
        for at_start in (True, False):
            index, adjacent = (0, 1) if at_start else (-1, -2)
            node, next_node = refs[index], refs[adjacent]
            point, next_point = nodes.get(node), nodes.get(next_node)
            if point is None or next_point is None or not (zone := focus_at(point)):
                continue
            counts[zone]["eligible endpoints"] += 1
            if node in blocked:
                counts[zone]["mapped turning restriction"] += 1
                continue
            inward = unit(point, next_point)
            if inward is None or math.dist(point, next_point) < 5:
                counts[zone]["short approach"] += 1
                continue
            others = [(n, tx * inward[0] + tz * inward[1], arrival)
                      for other, n, (tx, tz), arrival in incidence[node] if other != way]
            if any(n == name or dot < -.86 for n, dot, _ in others):
                counts[zone]["street continues through endpoint"] += 1
                continue
            if not any(abs(dot) <= .86 and arrival for _, dot, arrival in others):
                counts[zone]["no intersecting vehicle approach"] += 1
                continue
            junctions.append((zone, way, node, name, direction, at_start, point, next_point, inward))
    return junctions, counts


def select_boards(source, world):
    nodes, ways, blocked = measure_source(source)
    junctions, counts = find_junctions(nodes, ways, blocked)
    manifest = json.loads((world / "manifest.json").read_bytes())
    size = manifest["T"]
    installed = manifest["tiles"]

    @lru_cache(maxsize=32)
    def tile(key):
        return json.loads((world / "tiles" / f"{key}.json").read_bytes()) if key in installed else {}

    def width_at(point, name, legal):
        data = tile(tile_id(point, size))
        best = None
        for road in data.get("roads", ()):
            if road.get("n") != name or road.get("o") not in (1, -1):
                continue
            p = road["p"]
            for i in range(0, len(p) - 2, 2):
                a, b = p[i:i + 2], p[i + 2:i + 4]
                tangent = unit(a, b)
                if tangent is None or (tangent[0] * legal[0] + tangent[1] * legal[1]) * road["o"] < .94:
                    continue
                distance = project_distance(*point, *a, *b)
                if distance <= 1.5 and (best is None or distance < best[0]):
                    best = (distance, road.get("cw", road.get("w", 0)))
        return best[1] if best and 2.4 <= best[1] <= 9 else None

    selected, report = defaultdict(list), []

    def safe(x, z):
        key = tile_id((x, z), size)
        data = tile(key)
        if not data:
            return False
        streets = data.get("streets", {})
        for dx, dz in ((0, 0), (-.35, 0), (.35, 0), (0, -.35), (0, .35)):
            sx, sz = x + dx, z + dz
            if tile_id((sx, sz), size) != key:
                return False
            if not contains(streets.get("raised", ()), sx, sz):
                return False
            if any(contains(streets.get(kind, ()), sx, sz) for kind in ("asphalt", "water")):
                return False
            if any(b.get("p") and enclosing(b["p"], sx, sz) for b in data.get("buildings", ())):
                return False
        for fence in data.get("fences", ()):
            p = fence.get("p", ())
            if any(project_distance(x, z, *p[i:i + 4]) < .55 for i in range(0, len(p) - 2, 2)):
                return False
        nearby_tiles = {tile_id((x + dx, z + dz), size) for dx in (-5, 5) for dz in (-5, 5)}
        for neighbour in nearby_tiles:
            part = tile(neighbour)
            for item in part.get("props", {}).get("items", ()):
                clearance = FURNITURE_CLEARANCE.get(item.get("k"))
                if clearance and math.hypot(x - item["x"], z - item["z"]) < clearance:
                    return False
            signage = part.get("signage", {})
            existing = (item for item in signage.get("signs", ()) if item.get("rule") != RULE)
            for item in [*existing, *selected.get(neighbour, ())]:
                if math.hypot(x - item["x"], z - item["z"]) < 5:
                    return False
            if any(enclosing(b["p"], x, z) for b in signage.get("bays", ()) if b.get("p")):
                return False
        return True

    for zone, way, node, name, direction, at_start, point, next_point, (dx, dz) in sorted(junctions):
        # Inside the marked segment is the approach direction for the board's reader in both cases.
        # At an exit it represents the disallowed movement into the one-way segment.
        legal = (dx, dz) if at_start else (-dx, -dz)
        candidate = None
        for setback in (4.5, 6, 8, 10):
            if setback + .5 >= math.dist(point, next_point):
                break
            center = (point[0] + dx * setback, point[1] + dz * setback)
            width = width_at(center, name, legal)
            if width is None:
                continue
            for extra in (.7, 1.0, 1.35, 1.7):
                shoulder = width / 2 + extra
                x, z = round(center[0] - dz * shoulder, 1), round(center[1] + dx * shoulder, 1)
                if safe(x, z):
                    candidate = (x, z)
                    break
            if candidate:
                break
        if not candidate:
            counts[zone]["no clear sidewalk with matching baked width"] += 1
            continue
        record = {"k": "sign", "sid": "information.one-way-front" if at_start else "prohibition.no-entry",
                  "x": candidate[0], "z": candidate[1], "dir": round(math.degrees(math.atan2(-dx, dz)) % 360, 1),
                  "prov": "inferred", "tag": f"oneway={direction}", "way": way, "junction": node, "rule": RULE}
        key = tile_id(candidate, size)
        selected[key].append(record)
        counts[zone][record["sid"]] += 1
        report.append({"zone": zone, "road": name, "tile": key, **record})

    return selected, {"areas": counts, "selected": report}, manifest


def write_boards(world, selected, manifest):
    pending = {}
    for key, meta in manifest["tiles"].items():
        path = world / "tiles" / f"{key}.json"
        original = path.read_bytes()
        if not selected.get(key) and b'"rule":"oneway-junction"' not in original:
            continue
        data = json.loads(original)
        layer = data.setdefault("signage", {})
        boards = [record for record in layer.get("signs", ()) if record.get("rule") != RULE]
        boards.extend(selected.get(key, ()))
        if boards:
            layer["signs"] = boards
        else:
            layer.pop("signs", None)
            if not layer:
                data.pop("signage", None)
        payload = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        if payload != original:
            pending[path] = payload
            meta["bytes"] = len(payload)
    if not pending:
        return 0
    pending[world / "manifest.json"] = json.dumps(
        manifest, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    for path, payload in pending.items():
        temporary = path.with_suffix(".oneway.tmp")
        temporary.write_bytes(payload)
        temporary.replace(path)
    return len(pending) - 1


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--world", type=Path, default=ROOT / "world")
    parser.add_argument("--report", type=Path)
    parser.add_argument("--write", action="store_true")
    args = parser.parse_args()
    selected, report, manifest = select_boards(args.source, args.world)
    if args.write:
        report["updated_tiles"] = write_boards(args.world, selected, manifest)
    result = json.dumps(report, ensure_ascii=False, indent=2)
    if args.report:
        args.report.write_text(result, encoding="utf-8")
    else:
        print(result)


if __name__ == "__main__":
    main()
