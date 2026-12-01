"""Merge an ODbL PBF signage layer into the existing Palermo Drive world tiles.

Run from the repository root with the usual bake environment:
    python tools/signage.py data/city/isole-latest.osm.pbf --write --report <path>
Without --write this performs the same classification and reports a dry run.
"""
import argparse
from collections import Counter, defaultdict
from functools import lru_cache
import hashlib
import json
import math
from pathlib import Path
import re

from props import node_item, proj, sign_data
from signage_lanes import way_bus_corridors, way_lane_marks

ROOT = Path(__file__).resolve().parents[1]
BBOX = (38.045, 13.235, 38.230, 13.455)  # Match tools/tiles.py.
NOCE_SURFACE_LOT = 404395440
UNGHERIA_PAID_LOT = 66422225
METER_SOURCE = "signage-osm-meter"
BUS_CORRIDOR_SOURCE = "signage-osm-bus-lane"
# Roadside car candidates can be up to 9 m from their owner-tile centreline;
# add room for the largest car footprint and seam rounding.
BUS_CORRIDOR_TILE_PADDING = 16
ROAD = {"motorway", "trunk", "primary", "secondary", "tertiary", "unclassified",
        "residential", "living_street", "service", "road"}
ROAD.update(f"{kind}_link" for kind in tuple(ROAD))
DIRECTIONS = {name: index * 45 for index, name in enumerate(("n", "ne", "e", "se", "s", "sw", "w", "nw"))}
DIRECTIONS.update({name: index * 45 for index, name in enumerate(
    ("north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"))})
EXTRA_SIGNS = {"2": "warning.speed-bump", "17": "warning.narrowing", "18": "warning.narrowing-left",
               "19": "warning.narrowing-right", "35": "warning.general-danger", "42": "priority.end-road",
               "44": "priority.road", "76": "information.parking", "79a": "information.accessible-parking",
               "80a": "mandatory.straight", "80b": "mandatory.left", "80c": "mandatory.right",
               "82a": "mandatory.keep-left", "82b": "mandatory.keep-right",
               "84": "mandatory.roundabout", "90": "mandatory.cycleway", "303": "information.crossing",
               "309": "information.dead-end", "349": "information.one-way-front", "358": "information.bus-stop",
               "375": "information.taxi", "383": "warning.roadworks", "a7b": "warning.speed-bump"}


def categories(t):
    highway, amenity = t.get("highway"), t.get("amenity")
    keys = t.keys()
    checks = {
        "traffic signs": any(k == "traffic_sign" or k in ("traffic_sign:forward", "traffic_sign:backward") for k in keys),
        "stop": highway == "stop" or "stop" in t.get("traffic_sign", "").split(";"),
        "give way": highway == "give_way" or "give_way" in t.get("traffic_sign", "").split(";"),
        "signals": highway == "traffic_signals",
        "crossings": highway == "crossing" or t.get("footway") == "crossing" or t.get("cycleway") == "crossing",
        "speed limits": any(k in keys for k in ("maxspeed", "maxspeed:forward", "maxspeed:backward", "maxspeed:conditional")),
        "one-way": t.get("oneway") in ("yes", "1", "true", "-1") or t.get("junction") == "roundabout",
        "access restrictions": t.get("type") == "restriction" or any(
            t.get(k) in ("no", "private", "destination", "delivery", "customers", "permit")
            for k in ("access", "vehicle", "motor_vehicle", "motorcar", "bicycle", "hgv", "bus")),
        "parking facilities": amenity == "parking",
        "individual bays": amenity == "parking_space",
        "accessible parking": amenity in ("parking", "parking_space") and (
            t.get("parking_space") == "disabled" or t.get("disabled") not in (None, "no", "0") or
            t.get("capacity:disabled") not in (None, "no", "0")),
        "parking lanes": any(k in keys for k in ("parking:lane", "parking:lane:left", "parking:lane:right",
            "parking:lane:both", "parking:left", "parking:right", "parking:both")),
        "paid parking": amenity in ("parking", "parking_space") and t.get("fee") == "yes" or any(
            t.get(f"parking:{side}:fee") == "yes" or t.get(f"parking:condition:{side}") == "ticket"
            for side in ("left", "right", "both")),
        "bus lanes": any(k == "busway" or k.startswith("busway:") or k.startswith("bus:lanes") or
                         k.startswith("lanes:bus") or k.startswith("psv:lanes") for k in keys),
        "cycleways": highway == "cycleway" or any((k == "cycleway" or k.startswith("cycleway:")) and
                      t[k] in ("lane", "track", "shared_lane", "opposite_lane", "opposite_track", "share_busway")
                      for k in keys),
        "speed bumps": t.get("traffic_calming") in ("bump", "hump", "cushion", "table"),
        "speed cameras": highway == "speed_camera" or t.get("enforcement") == "maxspeed",
        "parking meters": amenity == "parking_meter" or t.get("vending") == "parking_tickets",
        "lane and turn tags": any(k == "lanes" or k.startswith(("lanes:", "turn:lanes")) for k in keys),
    }
    return [key for key, yes in checks.items() if yes]


def direction(value):
    if value is None:
        return None
    numeric = re.fullmatch(r"\d+(?:\.\d+)?", value.strip())
    if numeric:
        angle = float(value)
        return angle % 360 if angle <= 360 else None
    return DIRECTIONS.get(value.strip().lower())


def speed_value(value):
    match = re.fullmatch(r"(\d{1,3})(?:\s*km/h)?", value or "")
    if match:
        number = int(match[1])
        if 5 <= number <= 150 and number % 5 == 0:
            return number
    return None


def physical_sign(tags):
    for token in tags.get("traffic_sign", "").split(";"):
        token = token.strip()
        semantic = {"stop": "priority.stop", "give_way": "priority.give-way",
                    "no_entry": "prohibition.no-entry", "roundabout": "mandatory.roundabout"}
        if token in semantic:
            return {"sid": semantic[token], "tag": f"traffic_sign={token}"}
        match = re.fullmatch(r"IT:(?:II[.:])?([A-Z]?\d+[A-Z]?)(?:\[(\d+)\])?", token, re.I)
        if token == "maxspeed" or match and match[1] == "50":
            speed = speed_value(match[2] if match and match[2] else tags.get("maxspeed"))
            if speed is not None:
                return {"sid": "prohibition.speed-limit", "tag": f"traffic_sign={token}", "v": speed}
            continue
        if match and match[1] == "71":
            speed = speed_value(match[2])
            if speed is not None:
                return {"sid": "prohibition.end-speed-limit", "tag": f"traffic_sign={token}", "v": speed}
            continue
        if match and match[1].lower() in EXTRA_SIGNS:
            return {"sid": EXTRA_SIGNS[match[1].lower()], "tag": f"traffic_sign={token}"}
        sign = sign_data({"traffic_sign": token})
        if sign and sign["sid"] != "prohibition.end-speed-limit":
            return sign
    return None


def emits_road(t):
    return t.get("highway") in ROAD and all(t.get(k) in (None, "no") for k in ("bridge", "tunnel", "covered")) and (
        t.get("layer") in (None, "0"))


def unit(a, b):
    dx, dz = b[0] - a[0], b[1] - a[1]
    length = math.hypot(dx, dz)
    return (dx / length, dz / length) if length > .5 else None


def enclosing(ring, x, z):
    inside = False
    last_x, last_z = ring[-2:]
    for i in range(0, len(ring), 2):
        px, pz = ring[i:i + 2]
        if (pz > z) != (last_z > z) and x < (last_x - px) * (z - pz) / (last_z - pz) + px:
            inside = not inside
        last_x, last_z = px, pz
    return inside


def contains(polygons, x, z):
    return any(poly and enclosing(poly[0], x, z) and not any(enclosing(h, x, z) for h in poly[1:])
               for poly in polygons)


def tile_id(pt, size):
    return f"{math.floor(pt[0] / size)}_{math.floor(pt[1] / size)}"


def bus_corridor_tiles(record, size, padding=BUS_CORRIDOR_TILE_PADDING):
    """Tiles whose padded bounds intersect this convex corridor piece."""
    p = record["p"]
    points = list(zip(p[::2], p[1::2]))
    minx, maxx = min(p[::2]), max(p[::2])
    minz, maxz = min(p[1::2]), max(p[1::2])
    for i in range(math.floor((minx - padding - 1e-9) / size), math.floor((maxx + padding) / size) + 1):
        for j in range(math.floor((minz - padding - 1e-9) / size), math.floor((maxz + padding) / size) + 1):
            x0, z0 = i * size - padding, j * size - padding
            x1, z1 = (i + 1) * size + padding, (j + 1) * size + padding
            corners = ((x0, z0), (x1, z0), (x1, z1), (x0, z1))
            axes = [(1, 0), (0, 1)] + [(b[1] - a[1], a[0] - b[0])
                                        for a, b in zip(points, points[1:] + points[:1])]
            if all(max(x * nx + z * nz for x, z in points) >= min(x * nx + z * nz for x, z in corners)
                   and max(x * nx + z * nz for x, z in corners) >= min(x * nx + z * nz for x, z in points)
                   for nx, nz in axes):
                yield f"{i}_{j}"


def meter_placement(item, tags, tile, size, owner, imported_asphalt=()):
    """Return an exclusion reason unless the mapped point is safe in its owner tile."""
    if tile_id((item["x"], item["z"]), size) != owner or not tile:
        return "no owner tile"
    if (tags.get("layer") not in (None, "0") or tags.get("level") not in (None, "0") or
            tags.get("location") in ("underground", "underwater", "roof") or
            tags.get("indoor") not in (None, "no") or
            any(tags.get(k) not in (None, "no") for k in ("bridge", "tunnel"))):
        return "non-ground-level meter"
    props = tile.get("props", {})
    if not isinstance(props, dict) or not isinstance(props.get("items", []), list):
        return "invalid props items"
    streets = tile.get("streets")
    if not isinstance(streets, dict):
        return "missing surface data"
    x, z = item["x"], item["z"]
    if contains(streets.get("water", ()), x, z):
        return "water"
    if (contains(streets.get("asphalt", ()), x, z) or
            contains(tile.get("signage", {}).get("asphalt", ()), x, z) or contains(imported_asphalt, x, z)):
        return "asphalt"
    if any(enclosing(b["p"], x, z) for b in tile.get("buildings", ()) if b.get("p")):
        return "building"
    return None


def merge_meter_props(existing, incoming):
    """Replace only our meters; leave other props and their ordering untouched."""
    prior = existing.get("items", [])
    if not isinstance(prior, list):
        return existing
    def owned(item):
        return isinstance(item, dict) and item.get("k") == "meter" and item.get("sourceKind") == METER_SOURCE

    retained = [item for item in prior if not owned(item)]
    occupied = {item.get("oid") for item in retained if isinstance(item, dict) and item.get("oid") is not None}
    new = []
    for item in incoming:
        if item["oid"] not in occupied:
            new.append(item)
            occupied.add(item["oid"])
    if [item for item in prior if owned(item)] == new:
        return existing
    result = dict(existing)
    items = retained + new
    if items:
        result["items"] = items
    else:
        result.pop("items", None)
    return result


def clip_ring(points, bounds):
    """Clip the reviewed, hole-free asphalt footprint to one tile boundary."""
    for axis, edge, sign in ((0, bounds[0], 1), (0, bounds[2], -1),
                             (1, bounds[1], 1), (1, bounds[3], -1)):
        if not points:
            break
        clipped = []
        a = points[-1]
        for b in points:
            above_a = sign * (a[axis] - edge) >= 0
            above_b = sign * (b[axis] - edge) >= 0
            if above_a != above_b:
                ratio = (edge - a[axis]) / (b[axis] - a[axis])
                clipped.append(tuple(round(a[i] + ratio * (b[i] - a[i]), 1) for i in range(2)))
            if above_b:
                clipped.append(b)
            a = b
        points = clipped
    return points


def reviewed_lot(tags, points, size):
    """Return the explicitly asphalt, permissive-access Noce lot and clipped asphalt."""
    if any(tags.get(key) != value for key, value in {
        "amenity": "parking", "access": "permissive", "surface": "asphalt", "fee": "yes"
    }.items()) or len(points) < 4 or points[0] != points[-1] or None in points:
        return {}
    ring = points[:-1]
    center = tuple(sum(p[axis] for p in ring) / len(ring) for axis in (0, 1))
    result = defaultdict(dict)
    owner = tile_id(center, size)
    result[owner]["lots"] = [{"p": [value for p in ring for value in p], "oid": NOCE_SURFACE_LOT,
                              "prov": "mapped", "fee": "yes", "access": "permissive"}]
    xs, zs = zip(*ring)
    for i in range(math.floor(min(xs) / size), math.floor(max(xs) / size) + 1):
        for j in range(math.floor(min(zs) / size), math.floor(max(zs) / size) + 1):
            part = clip_ring(ring, (i * size, j * size, (i + 1) * size, (j + 1) * size))
            if len(part) >= 3:
                result[f"{i}_{j}"]["asphalt"] = [[[value for p in part for value in p]]]
    return result


def ungheria_lot(tags, points, size):
    """Use the mapped outline and the municipality's explicit public paid classification."""
    if any(tags.get(key) != value for key, value in {
        "amenity": "parking", "parking": "surface", "fee": "yes"
    }.items()) or len(points) < 4 or points[0] != points[-1] or None in points:
        return {}
    ring = points[:-1]
    center = tuple(sum(p[axis] for p in ring) / len(ring) for axis in (0, 1))
    return {tile_id(center, size): {"lots": [{
        "p": [value for p in ring for value in p], "oid": UNGHERIA_PAID_LOT,
        "prov": "mapped", "fee": "yes", "access": "public", "basis": "comune-1463-2026"
    }]}}


def merge_signage(existing, incoming, lot_oid=None):
    """Replace recognizable OSM import records without claiming other overlays."""
    result = dict(existing)
    schemas = {
        "signs": ({"k", "sid", "x", "z", "dir", "oid", "prov", "tag"},
                  {"k", "sid", "x", "z", "dir", "oid", "prov", "tag", "v", "way"}),
        "controls": ({"k", "x", "z", "width", "dx", "dz", "oid", "prov"},
                     {"k", "x", "z", "width", "dx", "dz", "oid", "prov"}),
        "crossings": ({"k", "x", "z", "cr", "oid", "prov"},
                      {"k", "x", "z", "cr", "oid", "prov"}),
        "laneMarks": ({"k", "x", "z", "dx", "dz", "oid", "prov"},
                      {"k", "x", "z", "dx", "dz", "oid", "prov", "turns"}),
        "busCorridors": ({"k", "p", "oid", "prov", "sourceKind"},
                         {"k", "p", "oid", "prov", "sourceKind"}),
        "bays": ({"p", "oid", "prov", "k", "kind"},
                 {"p", "oid", "prov", "k", "kind", "fee", "access"}),
        "lots": ({"p", "oid", "prov"}, {"p", "oid", "prov", "fee", "access", "basis"}),
    }
    kinds = {"signs": {"sign"}, "controls": {"stop", "give_way"},
             "crossings": {"crossing"}, "laneMarks": {"arrow", "bus", "cycle"},
             "busCorridors": {"bus"}, "bays": {"bay"}}
    provenance = {"signs": {"mapped", "inferred"}, "controls": {"inferred"},
                  "crossings": {"mapped"}, "laneMarks": {"inferred"}, "busCorridors": {"inferred"},
                  "bays": {"mapped"}, "lots": {"mapped"}}
    for key, (required, allowed) in schemas.items():
        if lot_oid is not None and key != "lots":
            continue
        prior = existing.get(key, [])
        if not isinstance(prior, list):
            continue

        def owned(record):
            return (isinstance(record, dict) and required <= record.keys() <= allowed
                    and record.get("prov") in provenance[key]
                    and (key not in kinds or record.get("k") in kinds[key])
                    and (key != "busCorridors" or record.get("sourceKind") == BUS_CORRIDOR_SOURCE)
                    and (lot_oid is None or record.get("oid") == lot_oid))

        old = [record for record in prior if owned(record)]
        new = incoming.get(key, [])
        if old == new:
            continue
        combined = [record for record in prior if not owned(record)] + list(new)
        if combined:
            result[key] = combined
        else:
            result.pop(key, None)

    # Legacy asphalt has no provenance. Only footprints inserted by this merge
    # can safely be removed on a later run; matching pre-existing ones stay unclaimed.
    marker = "_osmNoceAsphalt"
    asphalt = existing.get("asphalt", [])
    tracked = existing.get(marker, [])
    if (lot_oid is None or lot_oid == NOCE_SURFACE_LOT and "asphalt" in incoming) and (
        isinstance(asphalt, list) and isinstance(tracked, list)
    ):
        desired = incoming.get("asphalt", [])
        if (any(part not in desired for part in tracked) or
                any(part not in asphalt for part in desired)):
            remaining = list(asphalt)
            for part in tracked:
                if part in remaining:
                    remaining.remove(part)
            added = []
            for part in desired:
                if part not in remaining:
                    remaining.append(part)
                    added.append(part)
            if remaining:
                result["asphalt"] = remaining
            elif tracked:
                result.pop("asphalt", None)
            if added:
                result[marker] = added
            else:
                result.pop(marker, None)
    return result


def add_reviewed_lot(source, world, write, oid, derive):
    import osmium

    manifest_path = world / "manifest.json"
    manifest = json.loads(manifest_path.read_bytes())
    selector = osmium.filter.IdFilter([oid])
    processor = osmium.FileProcessor(str(source)).with_locations().with_filter(
        osmium.filter.EntityFilter(osmium.osm.WAY)
    ).with_filter(selector)
    for way in processor:
        points = [proj(n.lat, n.lon) if n.location.valid() else None for n in way.nodes]
        derived = derive(dict(way.tags), points, manifest["T"])
        break
    else:
        raise ValueError(f"Reviewed OSM way {oid} was not found in the extract")
    if not derived or not all(tile in manifest["tiles"] for tile in derived):
        raise ValueError(f"Reviewed lot {oid} tags, geometry, or baked tile coverage changed")
    changed = []
    for tile, fields in derived.items():
        file = world / "tiles" / f"{tile}.json"
        data = json.loads(file.read_bytes())
        overlay = data.get("signage", {})
        merged = merge_signage(overlay, fields, lot_oid=oid)
        if merged == overlay:
            continue
        data["signage"] = merged
        changed.append(tile)
        if write:
            payload = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
            temp = file.with_suffix(".json.tmp")
            temp.write_bytes(payload)
            temp.replace(file)
            manifest["tiles"][tile]["bytes"] = len(payload)
    if write and changed:
        temp = manifest_path.with_suffix(".json.tmp")
        temp.write_text(json.dumps(manifest, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        temp.replace(manifest_path)
    return changed


def parking_kind(tags):
    value = tags.get("parking_space", "")
    known = {"disabled": "disabled", "motorcycle": "motorcycle", "taxi": "taxi",
             "loading": "loading", "loading_zone": "loading"}
    if value in known:
        return known[value]
    if tags.get("disabled") in ("designated", "only") or tags.get("capacity:disabled") == "1":
        return "disabled"
    if tags.get("motorcycle") in ("designated", "only"):
        return "motorcycle"
    if value and value not in ("yes", "marked", "parallel", "diagonal", "perpendicular", "normal"):
        return "unknown"
    return "general"


def census_and_bake(source, world, write):
    import osmium

    south, west, north, east = BBOX
    locations, node_data, way_data, relation_data, meter_nodes = {}, {}, {}, {}, {}
    way_representatives = {}
    approaches = defaultdict(list)
    road_nodes = set()

    class Source(osmium.SimpleHandler):
        def node(self, node):
            if not node.location.valid():
                return
            lat, lon = node.location.lat, node.location.lon
            if south <= lat <= north and west <= lon <= east:
                locations[node.id] = proj(lat, lon)
                if len(node.tags):
                    tags = dict(node.tags)
                    if categories(tags):
                        node_data[node.id] = tags
                    if tags.get("amenity") == "parking_meter" or tags.get("vending") == "parking_tickets":
                        meter_nodes[node.id] = node_item({"type": "node", "id": node.id, "lat": lat, "lon": lon, "tags": tags})

        def way(self, way):
            refs = [node.ref for node in way.nodes]
            points = [locations.get(ref) for ref in refs]
            nearby = [point for point in points if point is not None]
            if not nearby:
                return
            tags = dict(way.tags)
            relevant = categories(tags)
            point = nearby[len(nearby) // 2]
            way_representatives[way.id] = point
            if relevant:
                way_data[way.id] = (tags, point, points, refs)
            if tags.get("highway") not in ROAD:
                return
            sign_refs = {ref for ref in refs if ref in node_data and (
                node_data[ref].get("highway") in ("stop", "give_way") or node_data[ref].get("traffic_sign"))}
            road_nodes.update(sign_refs)
            if not sign_refs or not emits_road(tags):
                return
            one_way = tags.get("oneway", "yes" if tags.get("junction") == "roundabout" else "")
            for i, ref in enumerate(refs):
                if ref not in sign_refs:
                    continue
                for direction_key, allowed, before, after in (
                    ("forward", one_way != "-1", i - 1, i + 1),
                    ("backward", one_way not in ("yes", "1", "true"), i + 1, i - 1),
                ):
                    if not allowed or not 0 <= before < len(points) or not points[before]:
                        continue
                    travel = unit(points[before], points[i])
                    if travel:
                        approaches[ref].append((direction_key, travel, one_way, tags, way.id,
                                                0 <= after < len(points) and points[after] is not None))

        def relation(self, relation):
            tags = dict(relation.tags)
            if not categories(tags):
                return
            for member in relation.members:
                point = (locations.get(member.ref) if member.type == "n" else
                         way_representatives.get(member.ref) if member.type == "w" else None)
                if point:
                    relation_data[relation.id] = (tags, point)
                    return

    Source().apply_file(str(source))
    print(f"Extracted {len(node_data)} nodes, {len(way_data)} ways, and {len(relation_data)} relations", flush=True)
    manifest_path = world / "manifest.json"
    manifest = json.loads(manifest_path.read_bytes())
    size = manifest["T"]
    installed = manifest["tiles"]
    output = defaultdict(lambda: defaultdict(list))
    meters = defaultdict(list)
    meter_exclusions = Counter()
    exclusions = Counter()
    source_counts = Counter()
    game = Counter()
    distribution = defaultdict(Counter)
    zones = defaultdict(Counter)
    info = defaultdict(Counter)
    reviewed_found = set()

    def audit(tags, point, kind):
        tile = tile_id(point, size)
        x, z = point
        # Fixed coarse geographic bands keep the census independent of district boundaries.
        zone = "north coast" if z < -6500 else "north Palermo" if z < -1800 else (
            "south Palermo" if z > 1800 else "western districts" if x < -1700 else (
            "eastern districts" if x > 1700 else "central Palermo"))
        for group in categories(tags):
            source_counts[group] += 1
            info[group][kind] += 1
            distribution[tile][group] += 1
            zones[zone][group] += 1
            if kind == "node" and direction(tags.get("direction", tags.get("traffic_sign:direction"))) is not None:
                info[group]["explicit orientation"] += 1
            if kind == "node" and tags.get("traffic_sign:direction", tags.get("direction")) in ("forward", "backward"):
                info[group]["relative orientation"] += 1

    @lru_cache(maxsize=32)
    def baked(tile):
        if tile not in installed:
            return {}
        return json.loads((world / "tiles" / f"{tile}.json").read_bytes())

    def safe_board(x, z):
        tile = baked(tile_id((x, z), size))
        if not tile:
            return False
        streets = tile.get("streets", {})
        if contains(streets.get("asphalt", ()), x, z) or contains(streets.get("water", ()), x, z):
            return False
        if any(enclosing(b["p"], x, z) for b in tile.get("buildings", ()) if b.get("p")):
            return False
        for fence in tile.get("fences", ()):
            polyline = fence.get("p", ())
            for i in range(0, len(polyline) - 2, 2):
                ax, az, bx, bz = polyline[i:i + 4]
                dx, dz = bx - ax, bz - az
                span = dx * dx + dz * dz
                if span:
                    u = max(0, min(1, ((x - ax) * dx + (z - az) * dz) / span))
                    if (x - ax - u * dx) ** 2 + (z - az - u * dz) ** 2 < 0.4 ** 2:
                        return False
        props = tile.get("props", {})
        items = props.get("items", ()) if isinstance(props, dict) else ()
        for item in items if isinstance(items, list) else ():
            if isinstance(item, dict) and item.get("k") in ("tree", "lamp", "signal", "bollard", "busstop") and (
                (item.get("x", x + 3) - x) ** 2 + (item.get("z", z + 3) - z) ** 2 < 0.75 ** 2
            ):
                return False
        return True

    def append(key, point, record):
        tile = tile_id(point, size)
        if tile in installed:
            output[tile][key].append(record)
            return True
        exclusions["no baked tile"] += 1
        return False

    def approach(oid, tags):
        option = tags.get("traffic_sign:direction", tags.get("direction"))
        candidates = approaches[oid]
        if option in ("forward", "backward"):
            candidates = [candidate for candidate in candidates if candidate[0] == option]
        elif option is None:
            candidates = [candidate for candidate in candidates if candidate[2] in ("yes", "1", "true", "-1")]
        else:
            return None
        return candidates[0] if len(candidates) == 1 else None

    baked_crossings = defaultdict(list)
    occupied_ids = set()
    for tile in installed:
        props = baked(tile).get("props", {})
        items = props.get("items", ()) if isinstance(props, dict) else ()
        for item in items if isinstance(items, list) else ():
            if not isinstance(item, dict):
                continue
            if item.get("oid") is not None and not (item.get("k") == "meter" and item.get("sourceKind") == METER_SOURCE):
                occupied_ids.add(item["oid"])
            if item.get("k") == "crossing":
                x, z = item["x"], item["z"]
                baked_crossings[math.floor(x / 2), math.floor(z / 2)].append((x, z))

    for oid, tags in node_data.items():
        point = locations[oid]
        audit(tags, point, "node")
        if tags.get("highway") == "crossing":
            markings = tags.get("crossing:markings")
            crossing = tags.get("crossing")
            marked = markings in ("yes", "zebra") or crossing in ("marked", "zebra", "traffic_signals")
            if marked and markings != "no" and crossing != "unmarked":
                x, z = point
                i, j = math.floor(x / 2), math.floor(z / 2)
                duplicate = any(
                    (px - x) ** 2 + (pz - z) ** 2 <= 4
                    for di in (-1, 0, 1) for dj in (-1, 0, 1)
                    for px, pz in baked_crossings.get((i + di, j + dj), ())
                )
                if not duplicate:
                    append("crossings", point, {"k": "crossing", "x": x, "z": z, "cr": crossing or "marked",
                                                 "oid": oid, "prov": "mapped"})
        control = tags.get("highway") in ("stop", "give_way")
        mapped = physical_sign(tags)
        if not mapped and not control:
            if tags.get("traffic_sign"):
                exclusions["unsupported sign tag"] += 1
            if tags.get("amenity") == "parking_space":
                exclusions["bay with no mapped outline"] += 1
            continue
        candidate = approach(oid, tags) if oid in approaches else None
        if oid not in road_nodes and mapped:
            angle = direction(tags.get("direction", tags.get("traffic_sign:direction")))
            if angle is None:
                exclusions["physical sign missing compass direction"] += 1
            elif safe_board(*point):
                append("signs", point, {**mapped, "k": "sign", "x": point[0], "z": point[1],
                                       "dir": angle, "oid": oid, "prov": "mapped"})
            else:
                exclusions["physical sign on carriageway or obstruction"] += 1
            continue
        if not candidate:
            exclusions["unresolved roadway sign or control approach"] += 1
            continue
        _, (dx, dz), one_way, road_tags, way_id, continues = candidate
        road_width = re.fullmatch(r"\d+(?:\.\d+)?", road_tags.get("width", ""))
        width = float(road_width[0]) if road_width else None
        if width is None:
            tile = baked(tile_id(point, size))
            nearby = []
            for road in tile.get("roads", ()):
                for index in range(0, len(road["p"]) - 2, 2):
                    a, b = road["p"][index:index + 2], road["p"][index + 2:index + 4]
                    tangent = unit(a, b)
                    if not tangent or abs(tangent[0] * dx + tangent[1] * dz) < .96:
                        continue
                    forward = (point[0] - a[0]) * tangent[0] + (point[1] - a[1]) * tangent[1]
                    limit = math.dist(a, b)
                    nearest = (a[0] + min(limit, max(0, forward)) * tangent[0],
                               a[1] + min(limit, max(0, forward)) * tangent[1])
                    distance = math.dist(point, nearest)
                    if distance <= 2:
                        nearby.append((distance, road.get("cw", road.get("w"))))
            if nearby:
                width = min(nearby)[1]
        if width is None or not 2.4 <= width <= 12:
            exclusions["no matched baked road width"] += 1
            continue
        if control:
            two_way = one_way not in ("yes", "1", "true", "-1")
            offset = width / 4 if two_way else 0
            x, z = round(point[0] - dz * offset, 1), round(point[1] + dx * offset, 1)
            tile = baked(tile_id((x, z), size))
            if contains(tile.get("streets", {}).get("asphalt", ()), x, z):
                append("controls", (x, z), {"k": tags["highway"], "x": x, "z": z, "width": round(min(6, width / 2 if two_way else width), 2),
                                           "dx": round(dx, 5), "dz": round(dz, 5), "oid": oid, "prov": "inferred"})
        setback = 3 if control else 0
        shoulder = width / 2 + .75
        x = round(point[0] - dx * setback - dz * shoulder, 1)
        z = round(point[1] - dz * setback + dx * shoulder, 1)
        if not safe_board(x, z):
            exclusions["inferred sign on carriageway or obstruction"] += 1
            continue
        face = round(math.degrees(math.atan2(-dx, dz)) % 360, 1)
        sign = mapped or sign_data(tags)
        append("signs", (x, z), {**sign, "k": "sign", "x": x, "z": z, "dir": face,
                                 "oid": oid, "way": way_id, "prov": "inferred"})

    for oid, (tags, point, points, refs) in way_data.items():
        audit(tags, point, "way")
        if oid in (NOCE_SURFACE_LOT, UNGHERIA_PAID_LOT):
            derive = reviewed_lot if oid == NOCE_SURFACE_LOT else ungheria_lot
            derived = derive(tags, points, size)
            if not derived or not all(tile in installed for tile in derived):
                raise ValueError(f"Reviewed lot {oid} tags, geometry, or baked tile coverage changed")
            reviewed_found.add(oid)
            for tile, fields in derived.items():
                for key, items in fields.items():
                    output[tile][key].extend(items)
            continue
        if None not in points:
            for marking in way_lane_marks(tags, points):
                append("laneMarks", (marking["x"], marking["z"]), {**marking, "oid": oid})
            for corridor in way_bus_corridors(tags, points):
                record = {**corridor, "oid": oid, "sourceKind": BUS_CORRIDOR_SOURCE}
                for tile in bus_corridor_tiles(record, size):
                    if tile in installed:
                        output[tile]["busCorridors"].append(record)
        amenity = tags.get("amenity")
        bay = amenity == "parking_space"
        lot = amenity == "parking" and tags.get("parking") in ("surface", "street_side")
        fee = tags.get("fee")
        if not bay and not (lot and fee in ("no", "yes")):
            continue
        if len(points) < 4 or points[0] != points[-1] or None in points:
            exclusions["open/incomplete parking outline"] += 1
            continue
        if tags.get("access") not in (None, "public", "yes") and not bay:
            exclusions["non-public surface lot"] += 1
            continue
        area_points = points[:-1]
        center = tuple(sum(p[axis] for p in area_points) / len(area_points) for axis in (0, 1))
        record = {"p": [value for p in area_points for value in p], "oid": oid, "prov": "mapped"}
        if fee in ("yes", "no"):
            record["fee"] = fee
        if tags.get("access"):
            record["access"] = tags["access"]
        if bay:
            record.update(k="bay", kind=parking_kind(tags))
        append("bays" if bay else "lots", center, record)

    missing = {NOCE_SURFACE_LOT, UNGHERIA_PAID_LOT} - reviewed_found
    if missing:
        raise ValueError(f"Reviewed OSM ways not found in the extract: {sorted(missing)}")

    for oid, item in meter_nodes.items():
        if not item or item.get("k") != "meter":
            meter_exclusions["conflicting prop type"] += 1
            continue
        if oid in occupied_ids:
            meter_exclusions["existing prop with same oid"] += 1
            continue
        tile = tile_id((item["x"], item["z"]), size)
        reason = meter_placement(item, node_data[oid], baked(tile), size, tile, output.get(tile, {}).get("asphalt", ()))
        if reason:
            meter_exclusions[reason] += 1
            continue
        meters[tile].append({**item, "sourceKind": METER_SOURCE})

    for tags, point in relation_data.values():
        audit(tags, point, "relation")

    import_counts = defaultdict(Counter)
    for records in output.values():
        for key, items in records.items():
            for record in items:
                if key == "asphalt":
                    import_counts[key]["mapped surface"] += 1
                    continue
                import_counts[key][record.get("sid") or record.get("kind") or record.get("k") or record.get("fee") or "unknown"] += 1
                if key == "signs":
                    import_counts["sign provenance"][record["prov"]] += 1
    import_counts["meters"]["mapped"] = sum(map(len, meters.values()))
    byte_delta, changed = 0, []
    manifest_dirty = False
    for tile, meta in installed.items():
        tile_path = world / "tiles" / f"{tile}.json"
        original = tile_path.read_bytes()
        data = json.loads(original)
        props = data.get("props", {})
        if isinstance(props, dict):
            for field, prefix in (("items", "prop"), ("areas", "area")):
                items = props.get(field, ())
                for item in items if isinstance(items, list) else ():
                    if isinstance(item, dict):
                        game[f"{prefix}:{item.get('k')}"] += 1
        for road in data.get("roads", ()):
            game["road:records"] += 1
            for field in ("o", "ms", "pk", "l"):
                if road.get(field):
                    game[f"road:{field}"] += 1
        for key, items in data.get("signage", {}).items():
            if isinstance(items, (list, dict)):
                game[f"signage:{key}"] += len(items)
        overlay = data.get("signage", {})
        merged = merge_signage(overlay, output.get(tile, {}))
        merged_props = merge_meter_props(props, meters.get(tile, ())) if isinstance(props, dict) else props
        if merged == overlay and merged_props == props:
            if write and ("signage" in data or "props" in data) and meta["bytes"] != len(original):
                # Recover if a previous run stopped between the tile and manifest writes.
                meta["bytes"] = len(original)
                manifest_dirty = True
            continue
        if merged != overlay:
            if merged:
                data["signage"] = merged
            else:
                data.pop("signage", None)
        if merged_props != props:
            if merged_props:
                data["props"] = merged_props
            else:
                data.pop("props", None)
        payload = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        byte_delta += len(payload) - len(original)
        changed.append(tile)
        if write:
            temp = tile_path.with_suffix(".json.tmp")
            temp.write_bytes(payload)
            temp.replace(tile_path)
            meta["bytes"] = len(payload)
            manifest_dirty = True
    if manifest_dirty:
        temp = manifest_path.with_suffix(".json.tmp")
        temp.write_text(json.dumps(manifest, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        temp.replace(manifest_path)
    with source.open("rb") as handle:
        digest = hashlib.file_digest(handle, "sha256").hexdigest()
    return {"bbox": BBOX, "source_sha256": digest, "counts": source_counts, "source_details": info,
            "game": game, "imports": import_counts, "exclusions": exclusions, "meter_exclusions": meter_exclusions,
            "meters_by_tile": {tile: len(items) for tile, items in meters.items()}, "bytes_delta": byte_delta,
            "changed_tiles": changed, "source_by_tile": distribution, "source_by_zone": zones,
            "imports_by_tile": {tile: {key: len(items) for key, items in value.items()} for tile, value in output.items()}}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--world", default=ROOT / "world", type=Path)
    parser.add_argument("--write", action="store_true")
    focus = parser.add_mutually_exclusive_group()
    focus.add_argument("--noce-surface", action="store_true", help="Update only the reviewed Noce asphalt lot")
    focus.add_argument("--ungheria-lot", action="store_true", help="Update only the reviewed public paid Piazza Ungheria lot")
    parser.add_argument("--report", type=Path, help="Optional detailed per-tile JSON report")
    options = parser.parse_args()
    if options.noce_surface or options.ungheria_lot:
        oid, derive = (NOCE_SURFACE_LOT, reviewed_lot) if options.noce_surface else (UNGHERIA_PAID_LOT, ungheria_lot)
        changed = add_reviewed_lot(options.source, options.world, options.write, oid, derive)
        print(f"Reviewed lot {oid} tile updates {'applied' if options.write else 'proposed'}: {', '.join(changed) or 'none'}")
        raise SystemExit(0)
    report = census_and_bake(options.source, options.world, options.write)
    if options.report:
        options.report.write_text(json.dumps(report, indent=2, sort_keys=True), encoding="utf-8")
    print(json.dumps({key: value for key, value in report.items()
                      if key not in ("source_by_tile", "imports_by_tile", "source_by_zone", "changed_tiles")}, indent=2, sort_keys=True))
    print(f"{len(report['changed_tiles'])} tile updates {'applied' if options.write else 'proposed'}")
