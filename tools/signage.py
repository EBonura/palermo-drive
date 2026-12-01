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
from signage_lanes import way_bus_corridors, way_cycle_corridors, way_lane_marks

ROOT = Path(__file__).resolve().parents[1]
BBOX = (38.045, 13.235, 38.230, 13.455)  # Match tools/tiles.py.
NOCE_SURFACE_LOT = 404395440
UNGHERIA_PAID_LOT = 66422225
METER_SOURCE = "signage-osm-meter"
BUS_CORRIDOR_SOURCE = "signage-osm-bus-lane"
CYCLE_CORRIDOR_SOURCE = "signage-osm-cycleway"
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


def nearby_segments(lines, x, z, radius):
    """Project a site onto nearby segments and return the clamped foot and tangent."""
    for line in lines:
        for i in range(0, len(line) - 2, 2):
            ax, az, bx, bz = line[i:i + 4]
            if not (min(ax, bx) - radius <= x <= max(ax, bx) + radius and
                    min(az, bz) - radius <= z <= max(az, bz) + radius):
                continue
            length = math.hypot(bx - ax, bz - az)
            if length < 0.1:
                continue
            dx, dz = (bx - ax) / length, (bz - az) / length
            along = (x - ax) * dx + (z - az) * dz
            distance_along = max(0, min(length, along))
            px, pz = ax + dx * distance_along, az + dz * distance_along
            distance = math.hypot(x - px, z - pz)
            if distance <= radius:
                yield distance, px, pz, dx, dz, 0 < along < length


def has_furniture(tile, x, z, radius, kinds, exclude_oid=None):
    props = tile.get("props", {})
    items = props.get("items", []) if isinstance(props, dict) else []
    return isinstance(items, list) and any(
        isinstance(item, dict) and item.get("k") in kinds and
        not (exclude_oid is not None and item.get("oid") == exclude_oid) and
        (item.get("x", x + radius) - x) ** 2 + (item.get("z", z + radius) - z) ** 2 < radius ** 2
        for item in items
    )


def ground_level(tags):
    return (tags.get("layer") in (None, "0") and tags.get("level") in (None, "0") and
            tags.get("location") not in ("underground", "underwater", "roof") and
            tags.get("indoor") in (None, "no") and
            all(tags.get(k) in (None, "no") for k in ("bridge", "tunnel")))


def roadside_facing(tile, x, z):
    """Face approaching right-hand traffic only when the adjacent road is unambiguous."""
    streets = tile.get("streets", {})
    if not any(contains(streets.get(key, ()), x, z) for key in ("raised", "paving")):
        return None
    candidates = []
    for road in tile.get("roads", ()):
        if road.get("k") not in ROAD or road.get("br") or road.get("tn") or road.get("j"):
            continue
        one_way = road.get("o", 0)
        if one_way not in (-1, 0, 1):
            continue
        for distance, px, pz, dx, dz, interior in nearby_segments((road["p"],), x, z, 12):
            if not interior:
                continue
            width = road.get("cw", road.get("w", 6))
            if not max(1.2, width / 2 - 0.5) <= distance <= width / 2 + 3:
                continue
            side = (z - pz) * dx - (x - px) * dz
            travel = 1 if side > 0 else -1
            candidates.append((distance, dx * travel, dz * travel, one_way in (0, travel)))
    if not candidates:
        return None
    distance, dx, dz, legal = min(candidates)
    if not legal or any(other <= distance + 1.5 and (not ok or dx * tx + dz * tz < 0.93)
                        for other, tx, tz, ok in candidates):
        return None
    return round(math.degrees(math.atan2(-dx, dz)) % 360, 1) % 360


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


def driveway_tiles(points, size):
    """Include neighbouring tile kerbs when a driveway crosses a seam."""
    for (ax, az), (bx, bz) in zip(points, points[1:]):
        for i in range(math.floor((min(ax, bx) - 5) / size), math.floor((max(ax, bx) + 5) / size) + 1):
            for j in range(math.floor((min(az, bz) - 5) / size), math.floor((max(az, bz) + 5) / size) + 1):
                yield f"{i}_{j}"


def meter_placement(item, tags, tile, size, owner, imported_asphalt=()):
    """Return an exclusion reason unless the mapped point is safe in its owner tile."""
    if tile_id((item["x"], item["z"]), size) != owner or not tile:
        return "no owner tile"
    if not ground_level(tags):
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


def relocate_meter(item, tags, tile, size, owner, imported_asphalt=()):
    """Resolve asphalt conflicts only where a nearby baked kerb supports the footprint."""
    streets = tile.get("streets", {})
    x, z = item["x"], item["z"]
    limit = 3.5
    candidates = []
    fences = [fence["p"] for fence in tile.get("fences", ()) if fence.get("p")]
    crossing_items = tile.get("signage", {}).get("crossings", ())
    for _, px, pz, dx, dz, _ in nearby_segments(streets.get("curbs", ()), x, z, limit):
        for side in (-1, 1):
            nx, nz = -dz * side, dx * side
            # The source point must be on the opposite side of the kerb.
            if (x - px) * nx + (z - pz) * nz > 0:
                continue
            qx, qz = round(px + nx * 0.54, 2), round(pz + nz * 0.54, 2)
            distance = math.hypot(qx - x, qz - z)
            if distance > limit:
                continue
            footprint = [(qx, qz), (qx + 0.32, qz), (qx - 0.32, qz), (qx, qz + 0.32), (qx, qz - 0.32)]
            if not all(contains(streets.get("raised", ()), sx, sz) and
                       not contains(streets.get("median", ()), sx, sz) and
                       meter_placement({**item, "x": sx, "z": sz}, tags, tile, size, owner, imported_asphalt) is None
                       for sx, sz in footprint):
                continue
            if any(nearby_segments(fences, qx, qz, 0.4)) or has_furniture(
                    tile, qx, qz, 0.9, {"tree", "lamp", "sign", "bollard", "busstop", "bench", "meter"},
                    exclude_oid=item["oid"]):
                continue
            if has_furniture(tile, qx, qz, 3, {"crossing", "signal"}) or any(
                    math.hypot(crossing["x"] - qx, crossing["z"] - qz) < 3 for crossing in crossing_items):
                continue
            candidates.append((distance, qx, qz, round(math.degrees(math.atan2(-nx, nz)) % 360, 1) % 360))
    if not candidates:
        return None
    distance, qx, qz, angle = min(candidates)
    if any(other <= distance + 0.35 and math.hypot(cx - qx, cz - qz) > 0.85
           for other, cx, cz, _ in candidates):
        return None
    tagged_angle = direction(item.get("dir"))
    return {**item, "x": qx, "z": qz, "dir": angle if tagged_angle is None else tagged_angle,
            "prov": "inferred", "placementBasis": "baked-kerb", "osmPoint": [x, z]}


def merge_meter_props(existing, incoming, preserve_existing=False):
    """Replace only our meters; leave other props and their ordering untouched."""
    prior = existing.get("items", [])
    if not isinstance(prior, list):
        return existing
    def owned(item):
        return isinstance(item, dict) and item.get("k") == "meter" and item.get("sourceKind") == METER_SOURCE

    retained = prior if preserve_existing else [item for item in prior if not owned(item)]
    occupied = {item.get("oid") for item in retained if isinstance(item, dict) and item.get("oid") is not None}
    new = []
    for item in incoming:
        if item["oid"] not in occupied and not (preserve_existing and any(
                nearby_record("meters", prior_item, item) for prior_item in retained + new)):
            new.append(item)
            occupied.add(item["oid"])
    if (preserve_existing and not new) or (not preserve_existing and [item for item in prior if owned(item)] == new):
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


def layer_identity(key, record):
    if not isinstance(record, dict) or record.get("oid") is None:
        return None
    return (record["oid"], record.get("k")) if key == "laneMarks" else record["oid"]


def nearby_record(key, existing, incoming):
    """Recognize duplicate locations even when the new extract assigned a different OSM ID."""
    if not isinstance(existing, dict) or existing.get("k") != incoming.get("k"):
        return False
    if key == "signs" and existing.get("sid") != incoming.get("sid"):
        return False
    if key in ("signs", "controls", "crossings", "laneMarks", "meters"):
        values = [record.get(axis) for record in (existing, incoming) for axis in ("x", "z")]
        return all(isinstance(value, (int, float)) for value in values) and math.hypot(
            values[0] - values[2], values[1] - values[3]) < (1 if key == "crossings" else 0.35)
    if key not in ("bays", "lots", "busCorridors", "cycleCorridors"):
        return False
    a, b = existing.get("p"), incoming.get("p")
    if not (isinstance(a, list) and isinstance(b, list) and len(a) >= 6 and len(b) >= 6 and
            all(isinstance(value, (int, float)) for value in a + b)):
        return False
    for axis in (0, 1):
        aa, bb = a[axis::2], b[axis::2]
        if not (abs(min(aa) - min(bb)) < 0.2 and abs(max(aa) - max(bb)) < 0.2):
            return False
    return True


def merge_signage(existing, incoming, lot_oid=None, preserve_existing=False):
    """Replace recognizable OSM import records without claiming other overlays."""
    result = dict(existing)
    schemas = {
        "signs": ({"k", "sid", "x", "z", "dir", "oid", "prov", "tag"},
                  {"k", "sid", "x", "z", "dir", "oid", "prov", "tag", "v", "way", "facingBasis"}),
        "controls": ({"k", "x", "z", "width", "dx", "dz", "oid", "prov"},
                     {"k", "x", "z", "width", "dx", "dz", "oid", "prov"}),
        "crossings": ({"k", "x", "z", "cr", "oid", "prov"},
                      {"k", "x", "z", "cr", "oid", "prov"}),
        "laneMarks": ({"k", "x", "z", "dx", "dz", "oid", "prov"},
                      {"k", "x", "z", "dx", "dz", "oid", "prov", "turns"}),
        "busCorridors": ({"k", "p", "oid", "prov", "sourceKind"},
                         {"k", "p", "oid", "prov", "sourceKind"}),
        "cycleCorridors": ({"k", "p", "oid", "prov", "sourceKind"},
                           {"k", "p", "oid", "prov", "sourceKind"}),
        "bays": ({"p", "oid", "prov", "k", "kind"},
                 {"p", "oid", "prov", "k", "kind", "fee", "access"}),
        "lots": ({"p", "oid", "prov"}, {"p", "oid", "prov", "fee", "access", "basis"}),
    }
    kinds = {"signs": {"sign"}, "controls": {"stop", "give_way"},
             "crossings": {"crossing"}, "laneMarks": {"arrow", "bus", "cycle"},
             "busCorridors": {"bus"}, "cycleCorridors": {"cycle"}, "bays": {"bay"}}
    provenance = {"signs": {"mapped", "inferred"}, "controls": {"inferred"},
                  "crossings": {"mapped"}, "laneMarks": {"inferred"}, "busCorridors": {"inferred"},
                  "cycleCorridors": {"inferred"}, "bays": {"mapped"}, "lots": {"mapped"}}
    sources = {"busCorridors": BUS_CORRIDOR_SOURCE, "cycleCorridors": CYCLE_CORRIDOR_SOURCE}
    for key, (required, allowed) in schemas.items():
        if lot_oid is not None and key != "lots":
            continue
        prior = existing.get(key, [])
        if not isinstance(prior, list):
            continue
        if preserve_existing:
            retained_ids = {layer_identity(key, record) for record in prior} - {None}
            new = []
            incoming_ids = set()
            for record in incoming.get(key, ()):
                oid = layer_identity(key, record)
                if oid is not None and (oid in retained_ids or (key not in (
                        "laneMarks", "busCorridors", "cycleCorridors") and oid in incoming_ids)):
                    continue
                if any(nearby_record(key, previous, record) for previous in prior + new):
                    continue
                new.append(record)
                incoming_ids.add(oid)
            if new:
                result[key] = prior + new
            continue

        def owned(record):
            return (isinstance(record, dict) and required <= record.keys() <= allowed
                    and record.get("prov") in provenance[key]
                    and (key not in kinds or record.get("k") in kinds[key])
                    and (key not in sources or record.get("sourceKind") == sources[key])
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
    if preserve_existing and asphalt:
        return result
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
             "loading": "loading", "loading_zone": "loading", "charging": "charging"}
    if value in known:
        return known[value]
    if tags.get("disabled") in ("designated", "only") or tags.get("capacity:disabled") == "1":
        return "disabled"
    if tags.get("motorcycle") in ("designated", "only"):
        return "motorcycle"
    if value and value not in ("yes", "marked", "parallel", "diagonal", "perpendicular", "normal"):
        return "unknown"
    return "general"


def projected_location(location):
    south, west, north, east = BBOX
    if location.valid():
        lat, lon = location.lat, location.lon
        if south <= lat <= north and west <= lon <= east:
            return proj(lat, lon)
    return None


def scan_source(source, sink):
    """Keep the PBF node index and untagged-object filtering in libosmium."""
    import osmium

    relations, referenced_ways = [], set()
    for relation in osmium.FileProcessor(source, osmium.osm.RELATION):
        tags = dict(relation.tags)
        if not categories(tags):
            continue
        members = [(member.type, member.ref) for member in relation.members]
        relations.append((relation.id, tags, members))
        referenced_ways.update(ref for kind, ref in members if kind == "w")

    objects = osmium.FileProcessor(source, osmium.osm.NODE | osmium.osm.WAY)
    objects.with_locations().with_filter(osmium.filter.EmptyTagFilter())
    node_index = objects.node_location_storage

    @lru_cache(maxsize=16384)
    def locate(oid):
        try:
            return projected_location(node_index.get(oid))
        except KeyError:
            return None

    seen_ways = set()
    for obj in objects:
        if obj.is_node():
            sink.node(obj)
        else:
            referenced = obj.id in referenced_ways
            sink.way(obj, locate, referenced)
            if referenced:
                seen_ways.add(obj.id)

    # A restriction may reference an untagged member. Keep the same first
    # usable member and representative point as the unfiltered census.
    remaining = referenced_ways - seen_ways
    if remaining:
        members = osmium.FileProcessor(source, osmium.osm.WAY).with_filter(osmium.filter.IdFilter(remaining))
        for way in members:
            sink.way(way, locate, True)
    for oid, tags, members in relations:
        sink.relation(oid, tags, members, locate)


def census_and_bake(source, world, write, preserve_existing=False):
    locations, node_data, way_data, relation_data, meter_nodes = {}, {}, {}, {}, {}
    driveway_ways = {}
    way_representatives = {}
    approaches = defaultdict(list)
    road_nodes = set()

    class Source:
        def node(self, node):
            point = projected_location(node.location)
            if point is None:
                return
            tags = dict(node.tags)
            if categories(tags):
                locations[node.id] = point
                node_data[node.id] = tags
            if tags.get("amenity") == "parking_meter" or tags.get("vending") == "parking_tickets":
                meter_nodes[node.id] = node_item({"type": "node", "id": node.id, "lat": node.location.lat,
                                                 "lon": node.location.lon, "tags": tags})

        def way(self, way, locate, referenced):
            tags = dict(way.tags)
            relevant = categories(tags)
            on_road = tags.get("highway") in ROAD
            driveway = tags.get("highway") == "service" and tags.get("service") == "driveway" and emits_road(tags)
            if not (relevant or on_road or referenced):
                return
            refs = [node.ref for node in way.nodes]
            sign_refs = {ref for ref in refs if ref in node_data and (
                node_data[ref].get("highway") in ("stop", "give_way") or node_data[ref].get("traffic_sign"))} if on_road else set()
            if not (relevant or driveway or referenced or sign_refs):
                return
            points = [locate(ref) for ref in refs]
            nearby = [point for point in points if point is not None]
            if not nearby:
                return
            point = nearby[len(nearby) // 2]
            if referenced:
                way_representatives[way.id] = point
            if relevant:
                way_data[way.id] = (tags, point, points, refs)
            if driveway and len(points) > 1 and None not in points:
                driveway_ways[way.id] = points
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

        def relation(self, oid, tags, members, locate):
            for kind, ref in members:
                point = locate(ref) if kind == "n" else way_representatives.get(ref) if kind == "w" else None
                if point:
                    relation_data[oid] = (tags, point)
                    return

    scan_source(source, Source())
    print(f"Extracted {len(node_data)} nodes, {len(way_data)} ways, and {len(relation_data)} relations", flush=True)
    manifest_path = world / "manifest.json"
    manifest = json.loads(manifest_path.read_bytes())
    size = manifest["T"]
    installed = manifest["tiles"]
    driveways = defaultdict(list)
    for oid, points in sorted(driveway_ways.items()):
        record = {"id": oid, "p": [value for point in points for value in point]}
        for tile in sorted(set(driveway_tiles(points, size))):
            if tile in installed:
                driveways[tile].append(record)
    output = defaultdict(lambda: defaultdict(list))
    meters = defaultdict(list)
    meter_exclusions = Counter()
    meter_unresolved = []
    exclusions = Counter()
    source_counts = Counter()
    game = Counter()
    distribution = defaultdict(Counter)
    zones = defaultdict(Counter)
    info = defaultdict(Counter)
    reviewed_found = set()
    existing_ids = defaultdict(set)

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
        if preserve_existing and layer_identity(key, record) in existing_ids[key]:
            return False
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
        data = baked(tile)
        props = data.get("props", {})
        if preserve_existing:
            for key, records in data.get("signage", {}).items():
                if isinstance(records, list):
                    existing_ids[key].update(oid for record in records if (oid := layer_identity(key, record)) is not None)
        items = props.get("items", ()) if isinstance(props, dict) else ()
        for item in items if isinstance(items, list) else ():
            if not isinstance(item, dict):
                continue
            if preserve_existing and item.get("k") == "meter" and item.get("oid") is not None:
                existing_ids["meters"].add(item["oid"])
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
            raw_angle = tags.get("direction", tags.get("traffic_sign:direction"))
            angle = direction(raw_angle)
            if angle is None:
                tile = baked(tile_id(point, size))
                inferred = (roadside_facing(tile, *point) if raw_angle is None and ground_level(tags)
                            and safe_board(*point) else None)
                if inferred is None:
                    exclusions["physical sign missing compass direction"] += 1
                else:
                    append("signs", point, {**mapped, "k": "sign", "x": point[0], "z": point[1],
                                           "dir": inferred, "oid": oid, "prov": "inferred",
                                           "facingBasis": "baked-roadside"})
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
                if preserve_existing:
                    continue
                raise ValueError(f"Reviewed lot {oid} tags, geometry, or baked tile coverage changed")
            reviewed_found.add(oid)
            for tile, fields in derived.items():
                for key, items in fields.items():
                    if preserve_existing and oid in existing_ids[key]:
                        continue
                    output[tile][key].extend(items)
            continue
        if None not in points:
            for marking in way_lane_marks(tags, points):
                append("laneMarks", (marking["x"], marking["z"]), {**marking, "oid": oid})
            for key, source_kind, generate in (
                ("busCorridors", BUS_CORRIDOR_SOURCE, way_bus_corridors),
                ("cycleCorridors", CYCLE_CORRIDOR_SOURCE, way_cycle_corridors),
            ):
                if preserve_existing and oid in existing_ids[key]:
                    continue
                for corridor in generate(tags, points):
                    record = {**corridor, "oid": oid, "sourceKind": source_kind}
                    for tile in bus_corridor_tiles(record, size):
                        if tile in installed:
                            output[tile][key].append(record)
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
    if missing and not preserve_existing:
        raise ValueError(f"Reviewed OSM ways not found in the extract: {sorted(missing)}")
    if missing:
        exclusions["reviewed lot missing or changed; previous overlay preserved"] += len(missing)

    for oid, item in meter_nodes.items():
        if preserve_existing and oid in existing_ids["meters"]:
            continue
        if not item or item.get("k") != "meter":
            meter_exclusions["conflicting prop type"] += 1
            continue
        if oid in occupied_ids:
            meter_exclusions["existing prop with same oid"] += 1
            continue
        tile = tile_id((item["x"], item["z"]), size)
        imported_asphalt = output.get(tile, {}).get("asphalt", ())
        reason = meter_placement(item, node_data[oid], baked(tile), size, tile, imported_asphalt)
        if reason == "asphalt":
            relocated = relocate_meter(item, node_data[oid], baked(tile), size, tile, imported_asphalt)
            if relocated is not None:
                meters[tile].append({**relocated, "sourceKind": METER_SOURCE})
                continue
        if reason:
            meter_exclusions[reason] += 1
            meter_unresolved.append({"oid": oid, "x": item["x"], "z": item["z"], "tile": tile, "reason": reason})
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
    import_counts["meters"].update(item["prov"] for items in meters.values() for item in items)
    byte_delta, changed = 0, []
    added_counts = Counter()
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
        merged = merge_signage(overlay, output.get(tile, {}), preserve_existing=preserve_existing)
        merged_props = (merge_meter_props(props, meters.get(tile, ()), preserve_existing=preserve_existing)
                        if isinstance(props, dict) else props)
        if merged == overlay and merged_props == props:
            if write and ("signage" in data or "props" in data) and meta["bytes"] != len(original):
                # Recover if a previous run stopped between the tile and manifest writes.
                meta["bytes"] = len(original)
                manifest_dirty = True
            continue
        if preserve_existing:
            for key, records in merged.items():
                if key != "_osmNoceAsphalt" and isinstance(records, list) and len(records) > len(overlay.get(key, ())):
                    added_counts[key] += len(records) - len(overlay.get(key, ()))
            if merged_props != props:
                added_counts["meters"] += len(merged_props.get("items", ())) - len(props.get("items", ()))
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
            "meter_unresolved": meter_unresolved,
            "driveways_by_tile": driveways,
            "meters_by_tile": {tile: len(items) for tile, items in meters.items()}, "bytes_delta": byte_delta,
            "added": added_counts,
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
    focus.add_argument("--preserve-existing", action="store_true", help="Add signage without removing or moving existing records")
    parser.add_argument("--report", type=Path, help="Optional detailed per-tile JSON report")
    options = parser.parse_args()
    if options.noce_surface or options.ungheria_lot:
        oid, derive = (NOCE_SURFACE_LOT, reviewed_lot) if options.noce_surface else (UNGHERIA_PAID_LOT, ungheria_lot)
        changed = add_reviewed_lot(options.source, options.world, options.write, oid, derive)
        print(f"Reviewed lot {oid} tile updates {'applied' if options.write else 'proposed'}: {', '.join(changed) or 'none'}")
        raise SystemExit(0)
    report = census_and_bake(options.source, options.world, options.write, preserve_existing=options.preserve_existing)
    if options.report:
        options.report.write_text(json.dumps(report, indent=2, sort_keys=True), encoding="utf-8")
    print(json.dumps({key: value for key, value in report.items()
                      if key not in ("source_by_tile", "imports_by_tile", "source_by_zone", "changed_tiles", "driveways_by_tile")}, indent=2, sort_keys=True))
    print(f"{len(report['changed_tiles'])} tile updates {'applied' if options.write else 'proposed'}")
