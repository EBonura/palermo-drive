"""Reconstruct local curb bay geometry from published AMAT parking allocations.

Report totals cover known side quotas. Unplaced means not verifiably attributed,
not necessarily physically absent: legacy bays may already fill part of a quota.
Candidate rejections count attempted positions, not unplaced places.
"""
import argparse
from collections import Counter, defaultdict
from functools import lru_cache
import heapq
import json
import math
from pathlib import Path
import unicodedata

from signage import ROOT, enclosing, tile_id

SOURCE_KIND = "amat-curb"
DEFAULT_ROWS = ROOT / "tools" / "signage_amat_rows.json"
ALIASES = {"piazza mordini": "piazza antonio mordini", "via petrarca": "via francesco petrarca",
           "via turati": "via filippo turati", "via xx settembre": "via venti settembre",
           "via xii gennaio": "via dodici gennaio", "via daniele manin": "via manin",
           "via turrisi colonna": "via giuseppina turrisi colonna",
           "via cantieri finocchiaro": "via cantiere finocchiaro"}
ROAD_CLASSES = {"primary", "secondary", "tertiary", "unclassified", "residential", "living_street",
                "service", "primary_link", "secondary_link", "tertiary_link"}
OBSTACLE_CLEARANCE = {"tree": 0.8, "lamp": 0.58, "bollard": 0.65, "monument": 1.4, "hydrant": 0.8,
                      "signal": 4.2, "crossing": 5.2, "busstop": 6.0}
SIDE_LENGTH = {"parallel": 5.20, "diagonal": 4.8, "perpendicular": 4.8}
SIDE_WIDTH = {"parallel": 2.12, "diagonal": 2.35, "perpendicular": 2.35}


def name(value):
    text = " ".join("".join(c for c in unicodedata.normalize("NFKD", value or "")
                            if not unicodedata.combining(c)).lower().split())
    return ALIASES.get(text, text)


def points(flat):
    return list(zip(flat[::2], flat[1::2]))


def heading(a, b):
    dx, dz = b[0] - a[0], b[1] - a[1]
    length = math.hypot(dx, dz)
    return dx / length, dz / length, length


def distance_to_segment(point, a, b):
    dx, dz, length = heading(a, b)
    u = max(0, min(length, (point[0] - a[0]) * dx + (point[1] - a[1]) * dz))
    return math.hypot(point[0] - a[0] - u * dx, point[1] - a[1] - u * dz)


def shape_bounds(flat):
    return min(flat[::2]), min(flat[1::2]), max(flat[::2]), max(flat[1::2])


def within(bounds, x, z):
    return bounds[0] <= x <= bounds[2] and bounds[1] <= z <= bounds[3]


class TileArea:
    def __init__(self, world):
        self.world = world
        self.manifest = json.loads((world / "manifest.json").read_bytes())
        self.size = self.manifest["T"]
        self.keys = self.manifest["tiles"]

    @lru_cache(maxsize=32)
    def tile(self, key):
        path = self.world / "tiles" / f"{key}.json"
        return json.loads(path.read_bytes()) if key in self.keys else {}

    @lru_cache(maxsize=32)
    def surface_rings(self, key):
        tile = self.tile(key)
        roads = tile.get("streets", {})
        asphalt = roads.get("asphalt", []) + tile.get("signage", {}).get("asphalt", [])
        raised = roads.get("raised", []) + roads.get("median", []) + roads.get("water", [])
        structures = [[b["p"], *b.get("holes", [])] for b in tile.get("buildings", ()) if b.get("p")]
        return tuple([(shape_bounds(poly[0]), poly) for poly in group if poly and len(poly[0]) >= 6]
                     for group in (asphalt, raised, structures))

    def asphalt(self, x, z):
        asphalt, raised, _ = self.surface_rings(tile_id((x, z), self.size))
        return self.contains(asphalt, x, z) and not self.contains(raised, x, z)

    @staticmethod
    def contains(polygons, x, z):
        return any(within(bounds, x, z) and enclosing(poly[0], x, z)
                   and not any(enclosing(h, x, z) for h in poly[1:]) for bounds, poly in polygons)

    def building(self, x, z):
        i, j = math.floor(x / self.size), math.floor(z / self.size)
        dx, dz = x - i * self.size, z - j * self.size
        near_x = (0, -1) if dx <= 16 else (0, 1) if dx >= self.size - 16 else (0,)
        near_z = (0, -1) if dz <= 16 else (0, 1) if dz >= self.size - 16 else (0,)
        return any(self.contains(self.surface_rings(f"{i + di}_{j + dj}")[2], x, z)
                   for di in near_x for dj in near_z)


class StreetNetwork:
    def __init__(self, area, wanted):
        self.named = defaultdict(list)
        self.junction = defaultdict(list)
        self.obstacle = defaultdict(list)
        self.cell = 12
        self.original_bays = []
        self.amat_bays = []
        self.invalid_bay_footprints = 0
        self.reviewed_lots = []
        for key in area.keys:
            data = area.tile(key)
            for r in data.get("roads", ()):
                road_name = name(r.get("n"))
                path = points(r["p"])
                for a, b in zip(path, path[1:]):
                    if a == b:
                        continue
                    if road_name in wanted and not r.get("br") and not r.get("tn"):
                        self.named[road_name].append((a, b, r))
                    if r.get("k") in ROAD_CLASSES and not r.get("br") and not r.get("tn"):
                        self.index(self.junction, (a, b, road_name), (a, b))
            props = list(data.get("props", {}).get("items", ())) + list(data.get("signage", {}).get("crossings", ()))
            props.extend(data.get("signage", {}).get("signs", ()))
            for item in props:
                kind = item.get("k")
                radius = OBSTACLE_CLEARANCE.get(kind, 0.65 if "sid" in item else 0)
                if radius and "x" in item and "z" in item:
                    point = (item["x"], item["z"])
                    self.index(self.obstacle, (point, radius), (point,))
            signage = data.get("signage", {})
            for lot in signage.get("lots", ()):
                if len(lot.get("p", ())) >= 8:
                    self.reviewed_lots.append((shape_bounds(lot["p"]), lot["p"]))
            for record in signage.get("bays", ()):
                if record.get("sourceKind") == SOURCE_KIND:
                    self.amat_bays.append(record)
                flat = record.get("p")
                if (not isinstance(flat, list) or len(flat) < 8 or len(flat) % 2
                        or any(type(c) not in (int, float) or not math.isfinite(c) for c in flat)
                        or abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in
                                   zip(points(flat), points(flat)[1:] + points(flat)[:1]))) < 1e-8):
                    self.invalid_bay_footprints += 1
                else:
                    self.original_bays.append(points(flat))

    def index(self, index, item, samples):
        xx, zz = zip(*samples)
        for i in range(math.floor(min(xx) / self.cell), math.floor(max(xx) / self.cell) + 1):
            for j in range(math.floor(min(zz) / self.cell), math.floor(max(zz) / self.cell) + 1):
                index[i, j].append(item)

    def nearby(self, index, x, z):
        i, j = math.floor(x / self.cell), math.floor(z / self.cell)
        for dx in (-1, 0, 1):
            for dz in (-1, 0, 1):
                yield from index.get((i + dx, j + dz), ())

    def at_junction(self, point, tx, tz, street):
        for a, b, other in self.nearby(self.junction, *point):
            if other == street:
                continue
            dx, dz, _ = heading(a, b)
            if abs(tx * dx + tz * dz) < 0.79 and distance_to_segment(point, a, b) < 5.2:
                return True
        return False

    def obstructed(self, point):
        return any(math.dist(point, obj) <= radius for obj, radius in self.nearby(self.obstacle, *point))

    def curb_search_limit(self, point, tx, tz, nx, nz, limit):
        x, z = point
        for a, b, _ in self.nearby(self.junction, x, z):
            dx, dz, length = heading(a, b)
            if abs(tx * dx + tz * dz) < 0.88:
                continue
            u = max(0, min(length, (x - a[0]) * dx + (z - a[1]) * dz))
            rx, rz = a[0] + u * dx - x, a[1] + u * dz - z
            lateral = nx * rx + nz * rz
            if 2.4 < lateral < limit and abs(tx * rx + tz * rz) < 1.5:
                limit = lateral - 0.9
        return limit

    def route(self, row, detail):
        street = name(row["street"])
        start, end = self.named[name(row["start"])], self.named[name(row["end"])]
        if not start or not end:
            return None, "missing named endpoint"
        links = self.named[street]
        if detail in ("monte", "valle"):
            axis = [(a, b) for a, b, road in links if road.get("k") == "tertiary"]
            if not axis:
                return None, "missing central carriageway reference"
            chosen = []
            for a, b, road in links:
                if road.get("k") not in ("residential", "service"):
                    continue
                middle = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
                c, d = min(axis, key=lambda pair: distance_to_segment(middle, *pair))
                if c[1] < d[1]:
                    c, d = d, c
                tx, tz, _ = heading(c, d)
                cross = -(middle[0] - c[0]) * tz + (middle[1] - c[1]) * tx
                # This northward boulevard has the sea to its east and hills to its west.
                if 4 < cross * (1 if detail == "valle" else -1) < 27:
                    chosen.append((a, b, road))
            links = chosen
        else:
            links = [link for link in links if link[2].get("k") in ROAD_CLASSES]
        if not links:
            return None, "no eligible named carriageway"
        graph = defaultdict(list)
        for a, b, road in links:
            tx, tz, length = heading(a, b)
            divisions = max(1, math.ceil(length / 3))
            nodes = [a, *((round(a[0] + tx * length * f / divisions, 2),
                           round(a[1] + tz * length * f / divisions, 2)) for f in range(1, divisions)), b]
            for first, last in zip(nodes, nodes[1:]):
                span = math.dist(first, last)
                graph[first].append((last, span, road))
                graph[last].append((first, span, road))

        def contacts(others):
            hits = [(min(distance_to_segment(node, a, b) for a, b, _ in others), node) for node in graph]
            nearest = min(hits)[0]
            if nearest > (33 if detail else 14):
                return {}
            return {node: distance for distance, node in hits if distance <= nearest + 3.0}

        starts, ends = contacts(start), contacts(end)
        if not starts or not ends:
            return None, "endpoint too far from selected carriageway"
        heap = [(gap * 6, node) for node, gap in starts.items()]
        heapq.heapify(heap)
        best = {node: cost for cost, node in heap}
        trail = {}
        destination = None
        target_score = math.inf
        while heap:
            cost, node = heapq.heappop(heap)
            if cost != best[node]:
                continue
            if cost > target_score:
                break
            if node in ends:
                score = cost + ends[node] * 6
                if score < target_score:
                    destination, target_score = node, score
            for neighbour, distance, road in graph[node]:
                if cost + distance < best.get(neighbour, math.inf):
                    best[neighbour] = cost + distance
                    trail[neighbour] = (node, road)
                    heapq.heappush(heap, (cost + distance, neighbour))
        if destination is None:
            return None, "named endpoints not connected"
        route = []
        while destination in trail:
            previous, road = trail[destination]
            route.append((previous, destination, road))
            destination = previous
        return (list(reversed(route)), None) if route else (None, "no stretch between endpoints")


def overlap(a, b):
    for outline in (a, b):
        for first, last in zip(outline, outline[1:] + outline[:1]):
            dx, dz = first[0] - last[0], first[1] - last[1]
            if dx == 0 and dz == 0:
                continue
            av = [-dz * x + dx * z for x, z in a]
            bv = [-dz * x + dx * z for x, z in b]
            if min(max(av), max(bv)) - max(min(av), min(bv)) <= 0:
                return False
    return True


def route_bays(row, side, route, area, network, occupied, rejects, limit=None):
    mode = row[f"{side}Orientation"]
    limit = row[side] if limit is None else limit
    if not isinstance(mode, str) or mode not in SIDE_LENGTH:
        return []
    length, width = SIDE_LENGTH[mode], SIDE_WIDTH[mode]
    sign = 1 if side == "right" else -1
    angle = sign * {"parallel": 0, "diagonal": math.pi / 4, "perpendicular": math.pi / 2}[mode]
    cos, sin = math.cos(angle), math.sin(angle)
    across = (abs(sin) * length + abs(cos) * width) / 2
    along = (abs(cos) * length + abs(sin) * width) / 2
    spacing = length + 0.14 if mode == "parallel" else width / abs(sin) + 0.15
    segments, total = [], 0
    for a, b, road in route:
        tx, tz, distance = heading(a, b)
        segments.append((total, a, tx, tz, road))
        total += distance
    street = name(row["street"])
    dual_on_same_road = row["left"] and row["right"] and (row.get("carriageway") or street != "via della liberta")
    result = []
    index = 0
    distance = 6.0 + along
    while distance <= total - 6 - along and len(result) < limit:
        while index + 1 < len(segments) and distance >= segments[index + 1][0]:
            index += 1
        start, a, tx, tz, road = segments[index]
        x, z = a[0] + tx * (distance - start), a[1] + tz * (distance - start)
        distance += spacing
        if network.at_junction((x, z), tx, tz, street):
            rejects["junction clearance"] += 1
            continue
        nx, nz = -tz * sign, tx * sign
        max_half = min(9.0, max(road.get("cw") or 0, road.get("w") or 6) / 2 + 3.2)
        max_half = network.curb_search_limit((x, z), tx, tz, nx, nz, max_half)
        if not area.asphalt(x, z):
            rejects["centerline off asphalt"] += 1
            continue
        edge = 0.25
        while edge <= max_half and area.asphalt(x + nx * edge, z + nz * edge):
            edge += 0.25
        if edge > max_half:
            rejects["outer asphalt edge not resolved"] += 1
            continue
        road_side = edge - 0.25
        if road_side < across * 2 + 0.12:
            rejects["insufficient curb depth"] += 1
            continue
        other_side = 0.25
        while other_side <= max_half and area.asphalt(x - nx * other_side, z - nz * other_side):
            other_side += 0.25
        if road_side + other_side - 0.25 - across * 2 < 3.2 or (dual_on_same_road and road_side - across * 2 < 1.6):
            rejects["insufficient travel space"] += 1
            continue
        hx, hz = tx * cos - tz * sin, tz * cos + tx * sin
        ox, oz = x + nx * (road_side - across - 0.13), z + nz * (road_side - across - 0.13)
        key = tile_id((ox, oz), area.size)
        if key not in area.keys:
            rejects["missing tile"] += 1
            continue
        if network.obstructed((ox, oz)):
            rejects["street obstacle"] += 1
            continue
        if any(within(bounds, ox, oz) and enclosing(outline, ox, oz) for bounds, outline in network.reviewed_lots):
            rejects["mapped parking lot already owns footprint"] += 1
            continue

        def point(u, v):
            return ox + hx * u - hz * v, oz + hz * u + hx * v

        reason = None
        for u in (-length / 2 - 0.06, -length / 4, 0, length / 4, length / 2 + 0.06):
            for v in (-width / 2 - 0.06, 0, width / 2 + 0.06):
                place = point(u, v)
                if not area.asphalt(*place):
                    reason = "footprint off asphalt"
                elif area.building(*place):
                    reason = "footprint intersects building"
                elif network.obstructed(place):
                    reason = "footprint intersects obstacle"
                if reason:
                    break
            if reason:
                break
        if reason:
            rejects[reason] += 1
            continue
        polygon = [point(u, v) for u, v in ((-length / 2, -width / 2), (length / 2, -width / 2),
                                             (length / 2, width / 2), (-length / 2, width / 2))]
        flat = [round(c, 2) for pt in polygon for c in pt]
        polygon = tuple(points(flat))
        candidates = set()
        for tile_key in polygon_tiles(polygon, area.size):
            candidates.update(occupied[tile_key])
        if any(overlap(polygon, prior) for prior in candidates):
            rejects["overlap with another bay"] += 1
            continue
        for tile_key in polygon_tiles(polygon, area.size):
            occupied[tile_key].append(polygon)
        result.append((key, {"k": "bay", "p": flat,
                             "fee": row["fee"], "feeProv": "documented", "kind": "general", "prov": "inferred",
                             "parallel": mode == "parallel", "sourceKind": SOURCE_KIND, "source": row["source"],
                             "street": row["street"], "side": side, "orientation": mode,
                             **({"carriageway": row["carriageway"]} if row.get("carriageway") else {})}))
    return result


def polygon_tiles(polygon, size):
    xs, zs = zip(*polygon)
    for i in range(math.floor(min(xs) / size), math.floor(max(xs) / size) + 1):
        for j in range(math.floor(min(zs) / size), math.floor(max(zs) / size) + 1):
            yield f"{i}_{j}"


def allocation_id(row, side):
    return {"street": name(row["street"]), "start": name(row["start"]), "end": name(row["end"]),
            "side": side, "carriageway": row.get("carriageway")}


def bake(rows, world, write=False):
    area = TileArea(world)
    wanted = {name(value) for row in rows for k in ("street", "start", "end")
              if isinstance(value := row.get(k), str) and value.strip()}
    network = StreetNetwork(area, wanted)
    occupied, output = defaultdict(list), defaultdict(list)
    for polygon in network.original_bays:
        polygon = tuple(polygon)
        for key in polygon_tiles(polygon, area.size):
            occupied[key].append(polygon)
    identified, legacy = defaultdict(list), []
    for bay in network.amat_bays:
        identity = bay.get("allocation")
        street = bay.get("street")
        side = bay.get("side")
        if (isinstance(identity, dict) and isinstance(street, str) and street.strip()
                and side in ("left", "right")
                and all(k in identity for k in ("street", "start", "end", "side", "carriageway"))
                and all(isinstance(identity.get(k), str) and identity[k].strip() for k in ("street", "start", "end"))
                and all(identity[k] == name(identity[k]) for k in ("street", "start", "end"))
                and identity["start"] != identity["end"]
                and identity.get("street") == name(street) and identity.get("side") == side
                and identity.get("carriageway") == bay.get("carriageway")
                and identity.get("carriageway") in (None, "monte", "valle")
                and (identity["carriageway"] is None or identity["street"] == "via della liberta")):
            key = (identity["street"], identity["start"], identity["end"], side, identity.get("carriageway"))
            identified[key].append(bay)
        else:
            legacy.append(bay)
    row_ids, ambiguous_rows = Counter(), []
    for index, row in enumerate(rows):
        street = name(row["street"]) if isinstance(row.get("street"), str) else ""
        detail = row.get("carriageway")
        identifiable = (all(isinstance(row.get(k), str) and row[k].strip() for k in ("street", "start", "end"))
                        and name(row["start"]) != name(row["end"])
                        and detail in (None, "monte", "valle")
                        and (detail is None or street == "via della liberta")
                        and not (street == "via della liberta" and detail is None))
        for side in ("left", "right"):
            if type(row.get(side)) is int and row[side] == 0:
                continue
            if identifiable:
                row_ids[tuple(allocation_id(row, side).values())] += 1
            else:
                ambiguous_rows.append((index, street, side))
    report, totals, routes = [], Counter(), {}
    documented, unplaced, unknown_quotas = 0, 0, 0
    added_total = 0
    for row_index, row in enumerate(rows):
        details = {"street": row.get("street"), "from": row.get("start"), "to": row.get("end"),
                   "carriageway": row.get("carriageway"), "sides": {}}
        issues = []
        for field in ("street", "start", "end", "source"):
            if not isinstance(row.get(field), str) or not row[field].strip():
                issues.append(f"missing or invalid {field}")
        if row.get("fee") not in ("yes", "no"):
            issues.append("missing or unknown fee")
        if (all(isinstance(row.get(k), str) and row[k].strip() for k in ("start", "end"))
                and name(row["start"]) == name(row["end"])):
            issues.append("identical endpoints")
        if any(type(row.get(side)) is not int or row[side] < 0 for side in ("left", "right")):
            issues.append("missing or invalid side quota")
        street = name(row["street"]) if isinstance(row.get("street"), str) else ""
        detail = row.get("carriageway")
        if detail not in (None, "monte", "valle") or (detail is not None and street != "via della liberta"):
            issues.append("unsupported carriageway")
        elif street == "via della liberta" and detail is None:
            issues.append("ambiguous carriageway")
        details["unresolved_reasons"] = issues
        for side in ("left", "right"):
            count = row.get(side)
            if type(count) is not int or count < 0:
                count = None
            if count == 0:
                continue
            if count is None:
                unknown_quotas += 1
            else:
                documented += count
            rejects = Counter()
            accepted = []
            reason = None
            existing = []
            if issues:
                status = "not_attempted"
                reason = "; ".join(issues)
            elif (not isinstance(row.get(f"{side}Orientation"), str)
                  or row[f"{side}Orientation"] not in SIDE_LENGTH):
                status, reason = "not_attempted", "unsupported or unknown bay orientation"
            else:
                identity = allocation_id(row, side)
                identity_key = tuple(identity.values())
                existing = identified[identity_key]
                uncertain = any(("allocation" in bay
                                 or not isinstance(bay.get("street"), str) or not bay["street"].strip()
                                 or name(bay["street"]) == street)
                                and ("allocation" in bay or bay.get("side") not in ("left", "right")
                                     or bay["side"] == side)
                                for bay in legacy)
                if row_ids[identity_key] > 1:
                    status, reason = "not_attempted", "duplicate allocation identity"
                    existing = []
                elif any(bay.get("source") != row["source"] or bay.get("fee") != row["fee"]
                         or bay.get("orientation") != row[f"{side}Orientation"] for bay in existing):
                    status, reason = "not_attempted", "existing allocation metadata conflicts"
                    existing = []
                elif any(index != row_index and (not other_street or other_street == street) and other_side == side
                         for index, other_street, other_side in ambiguous_rows):
                    status, reason = "not_attempted", "another row has ambiguous allocation identity"
                elif network.invalid_bay_footprints:
                    status, reason = "not_attempted", "existing bay has invalid footprint"
                elif uncertain:
                    status, reason = "not_attempted", "legacy bays cannot be attributed to an allocation"
                elif len(existing) >= count:
                    status, reason = "not_attempted", "existing allocation meets or exceeds quota"
                else:
                    route_key = (row["street"], row["start"], row["end"], detail)
                    if route_key not in routes:
                        routes[route_key] = network.route(row, detail)
                    route, reason = routes[route_key]
                    status = "resolved" if route else "unresolved"
                    if route:
                        accepted = route_bays(row, side, route, area, network, occupied, rejects,
                                              limit=count - len(existing))
                        for _, bay in accepted:
                            bay["allocation"] = identity
            for key, bay in accepted:
                output[key].append(bay)
            added_total += len(accepted)
            matched = min(count, len(existing)) if count is not None else 0
            placed = matched + len(accepted)
            remaining = count - placed if count is not None else None
            if remaining is not None:
                unplaced += remaining
            details["sides"][side] = {"documented": count, "accepted": placed,
                                      "matched_existing": len(existing), "added": len(accepted),
                                      "unplaced": remaining, "selected_carriageway": detail,
                                      "route_status": status, "route_reason": reason,
                                      "candidate_rejections": dict(rejects)}
            if isinstance(row.get("street"), str):
                totals[row["street"]] += placed
        report.append(details)

    changed = []
    for key in area.keys:
        data = area.tile(key)
        fields = data.get("signage", {})
        bays = fields.get("bays", [])
        if not output[key]:
            continue
        changed.append(key)
        if write:
            fields["bays"] = bays + output[key]
            data["signage"] = fields
            payload = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
            path = world / "tiles" / f"{key}.json"
            temp = path.with_suffix(".json.tmp")
            temp.write_bytes(payload)
            temp.replace(path)
            area.manifest["tiles"][key]["bytes"] = len(payload)
    if write and changed:
        path = world / "manifest.json"
        temp = path.with_suffix(".json.tmp")
        temp.write_text(json.dumps(area.manifest, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        temp.replace(path)
    return {"documented": documented, "accepted": sum(totals.values()), "unplaced": unplaced,
            "unknown_quotas": unknown_quotas, "accepted_by_street": dict(totals),
            "preserved_existing": len(network.amat_bays), "preserved_legacy": len(legacy),
            "added": added_total, "invalid_bay_footprints": network.invalid_bay_footprints,
            "changed_tiles": changed, "allocations": report}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rows", type=Path, default=DEFAULT_ROWS)
    parser.add_argument("--world", type=Path, default=ROOT / "world")
    parser.add_argument("--report", type=Path)
    parser.add_argument("--write", action="store_true", help="Update the actual tile JSON files")
    options = parser.parse_args()
    rows = json.loads(options.rows.read_text(encoding="utf-8-sig"))
    report = bake(rows, options.world, options.write)
    payload = json.dumps(report, ensure_ascii=True, indent=2)
    if options.report:
        options.report.write_text(payload, encoding="utf-8")
    print(payload)


if __name__ == "__main__":
    main()
