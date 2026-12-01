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
# Keep OSM spelling corrections separate from allocation identities already in tiles.
MAP_NAMES = {"via bonanno marta": "via marta bonanno",
             "viale principe di scalea": "via principe di scalea",
             "via margherita di savoia": "viale margherita di savoia",
             "via giasone": "viale giasone", "via saturno": "viale saturno"}
ROAD_CLASSES = {"primary", "secondary", "tertiary", "unclassified", "residential", "living_street",
                "service", "primary_link", "secondary_link", "tertiary_link"}
OBSTACLE_CLEARANCE = {"tree": 0.8, "lamp": 0.58, "bollard": 0.65, "monument": 1.4, "hydrant": 0.8,
                      "signal": 4.2, "crossing": 5.2, "busstop": 6.0, "meter": 0.6,
                      "bench": 1.2, "bin_big": 1.4, "bin_small": 0.6, "fountain": 1.4,
                      "water": 0.7, "bikepark": 1.2, "postbox": 0.7, "phone": 0.85,
                      "flagpole": 0.6, "street_cabinet": 0.8, "utility_pole": 0.7, "pole": 0.7}
SIDE_LENGTH = {"parallel": 5.20, "diagonal": 4.8, "perpendicular": 4.8}
SIDE_WIDTH = {"parallel": 2.12, "diagonal": 2.35, "perpendicular": 2.35}
PLACEMENT_CELL = 12
SURFACE_CELL = 16


def name(value):
    text = " ".join("".join(c for c in unicodedata.normalize("NFKD", value or "")
                            if not unicodedata.combining(c)).lower().split())
    return ALIASES.get(text, text)


def map_name(row, field):
    override = row.get("map" + field.title())
    if isinstance(override, str) and override.strip():
        return name(override)
    if not isinstance(row.get(field), str):
        return ""
    key = name(row[field])
    return MAP_NAMES.get(key, key)


def valid_point(point):
    return (isinstance(point, list) and len(point) == 2
            and all(type(value) in (float, int) and math.isfinite(value) for value in point))


def points(flat):
    return list(zip(flat[::2], flat[1::2]))


def heading(a, b):
    dx, dz = b[0] - a[0], b[1] - a[1]
    length = math.hypot(dx, dz)
    return dx / length, dz / length, length


def distance_to_segment(point, a, b):
    if a == b:
        return math.dist(point, a)
    dx, dz, length = heading(a, b)
    u = max(0, min(length, (point[0] - a[0]) * dx + (point[1] - a[1]) * dz))
    return math.hypot(point[0] - a[0] - u * dx, point[1] - a[1] - u * dz)


def shape_bounds(flat):
    return min(flat[::2]), min(flat[1::2]), max(flat[::2]), max(flat[1::2])


def within(bounds, x, z):
    return bounds[0] <= x <= bounds[2] and bounds[1] <= z <= bounds[3]


def bounds_overlap(a, b):
    return max(a[0], b[0]) <= min(a[2], b[2]) and max(a[1], b[1]) <= min(a[3], b[3])


def segment_intersects(a, b, c, d):
    if not bounds_overlap(shape_bounds((*a, *b)), shape_bounds((*c, *d))):
        return False

    def cross(a, b, point):
        return (b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0])

    return cross(a, b, c) * cross(a, b, d) <= 0 and cross(c, d, a) * cross(c, d, b) <= 0


class SurfaceRing:
    def __init__(self, flat):
        self.bounds = shape_bounds(flat)
        vertices = points(flat)
        self.vertices = tuple(vertices)
        self.edges = defaultdict(list)
        for (x, z), (last_x, last_z) in zip(vertices, vertices[-1:] + vertices[:-1]):
            if z == last_z:
                continue
            lower, upper = sorted((z, last_z))
            edge = (lower, upper, x, z, last_x - x, last_z - z)
            for strip in range(math.floor(lower / SURFACE_CELL), math.floor(upper / SURFACE_CELL) + 1):
                self.edges[strip].append(edge)

    def contains(self, x, z):
        if not within(self.bounds, x, z):
            return False
        inside = False
        for lower, upper, px, pz, dx, dz in self.edges.get(math.floor(z / SURFACE_CELL), ()):
            if lower <= z < upper and x < dx * (z - pz) / dz + px:
                inside = not inside
        return inside

    def crosses(self, polygon, bounds):
        # A bay is small enough that edges outside its bounding box can be
        # discarded before the intersection test, even on a large tile ring.
        return any(bounds_overlap(bounds, shape_bounds((*a, *b)))
                   and any(segment_intersects(a, b, c, d)
                           for c, d in zip(polygon, polygon[1:] + polygon[:1]))
                   for a, b in zip(self.vertices, self.vertices[-1:] + self.vertices[:-1]))


class SurfaceLayer:
    def __init__(self, polygons):
        self.polygons = []
        self.cells = defaultdict(list)
        for polygon in polygons:
            if not polygon or len(polygon[0]) < 6:
                continue
            rings = tuple(SurfaceRing(ring) for ring in polygon if len(ring) >= 6)
            self.polygons.append(rings)
            x1, z1, x2, z2 = rings[0].bounds
            for i in range(math.floor(x1 / SURFACE_CELL), math.floor(x2 / SURFACE_CELL) + 1):
                for j in range(math.floor(z1 / SURFACE_CELL), math.floor(z2 / SURFACE_CELL) + 1):
                    self.cells[i, j].append(rings)

    def contains(self, x, z):
        cell = (math.floor(x / SURFACE_CELL), math.floor(z / SURFACE_CELL))
        return any(rings[0].contains(x, z) and not any(hole.contains(x, z) for hole in rings[1:])
                   for rings in self.cells.get(cell, ()))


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
        return tuple(SurfaceLayer(group) for group in (asphalt, raised, structures))

    def asphalt(self, x, z):
        asphalt, raised, _ = self.surface_rings(tile_id((x, z), self.size))
        return asphalt.contains(x, z) and not raised.contains(x, z)

    def building(self, x, z):
        i, j = math.floor(x / self.size), math.floor(z / self.size)
        dx, dz = x - i * self.size, z - j * self.size
        near_x = (0, -1) if dx <= 16 else (0, 1) if dx >= self.size - 16 else (0,)
        near_z = (0, -1) if dz <= 16 else (0, 1) if dz >= self.size - 16 else (0,)
        return any(self.surface_rings(f"{i + di}_{j + dj}")[2].contains(x, z)
                   for di in near_x for dj in near_z)

    def footprint_conflict(self, polygon):
        outline = [v for point in polygon for v in point]
        bounds = shape_bounds(outline)
        expanded = ((bounds[0] - 16, bounds[1] - 16), (bounds[2] + 16, bounds[3] + 16))
        for key in polygon_tiles(expanded, self.size):
            _, raised, structures = self.surface_rings(key)
            for layer, reason in ((raised, "footprint intersects non-parking surface"),
                                  (structures, "footprint intersects building")):
                for outer, *holes in layer.polygons:
                    if not bounds_overlap(bounds, outer.bounds):
                        continue
                    if any(all(hole.contains(*p) for p in polygon) and not hole.crosses(polygon, bounds)
                           for hole in holes):
                        continue
                    if (outer.crosses(polygon, bounds) or outer.contains(*polygon[0])
                            or enclosing(outline, *outer.vertices[0])):
                        return reason
        return None


class StreetNetwork:
    def __init__(self, area, wanted, driveways=()):
        self.named = defaultdict(list)
        self.junction = defaultdict(list)
        self.obstacle = defaultdict(list)
        self.reserved = defaultdict(list)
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
                    if r.get("k") == "cycleway" and not r.get("br") and not r.get("tn"):
                        self.index_corridor(a, b, "cycle corridor", (r.get("w") or 2) / 2)
            signage = data.get("signage", {})
            props = list(data.get("props", {}).get("items", ()))
            for layer in ("crossings", "signs", "meters"):
                props.extend(signage.get(layer, ()))
            for item in props:
                kind = item.get("k")
                radius = OBSTACLE_CLEARANCE.get(kind, 0.65 if "sid" in item else 0)
                if radius and "x" in item and "z" in item:
                    point = (item["x"], item["z"])
                    self.index(self.obstacle, (point, radius), (point,))
            for field, kind in (("busCorridors", "bus corridor"), ("cycleCorridors", "cycle corridor")):
                for record in signage.get(field, ()):
                    flat = record.get("p", ())
                    if len(flat) >= 6 and len(flat) % 2 == 0:
                        polygon = tuple(points(flat))
                        self.index(self.reserved, (kind, polygon), polygon)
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
        for driveway in driveways:
            path = points(driveway["p"])
            for a, b in zip(path, path[1:]):
                if a != b:
                    self.index_corridor(a, b, "driveway access", 1.5, 1.5)

    def index_corridor(self, a, b, kind, half_width, end_padding=0):
        tx, tz, _ = heading(a, b)
        first = (a[0] - tx * end_padding, a[1] - tz * end_padding)
        last = (b[0] + tx * end_padding, b[1] + tz * end_padding)
        dx, dz = -tz * half_width, tx * half_width
        polygon = tuple((x + dx * sign, z + dz * sign)
                        for (x, z), sign in ((first, 1), (last, 1), (last, -1), (first, -1)))
        self.index(self.reserved, (kind, polygon), polygon)

    def index(self, index, item, samples):
        xx, zz = zip(*samples)
        for i in range(math.floor(min(xx) / self.cell), math.floor(max(xx) / self.cell) + 1):
            for j in range(math.floor(min(zz) / self.cell), math.floor(max(zz) / self.cell) + 1):
                index[i, j].append(item)

    def nearby(self, index, x, z, radius=1):
        i, j = math.floor(x / self.cell), math.floor(z / self.cell)
        for dx in range(-radius, radius + 1):
            for dz in range(-radius, radius + 1):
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

    def footprint_conflict(self, polygon):
        x, z = (sum(axis) / len(polygon) for axis in zip(*polygon))
        bounds = shape_bounds([v for p in polygon for v in p])
        outline = [v for p in polygon for v in p]
        for kind, other in self.nearby(self.reserved, x, z):
            if overlap(polygon, other):
                return f"footprint intersects {kind}"
        for obj, radius in self.nearby(self.obstacle, x, z):
            if enclosing(outline, *obj) or any(
                distance_to_segment(obj, a, b) <= radius for a, b in zip(polygon, polygon[1:] + polygon[:1])
            ):
                return "footprint intersects obstacle"
        for other_bounds, other in self.reviewed_lots:
            if bounds_overlap(bounds, other_bounds) and overlap(polygon, points(other)):
                return "mapped parking lot already owns footprint"
        return None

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

    def route(self, row, detail, historic=False):
        street = map_name(row, "street")
        start, end = (self.named[map_name(row, k)] for k in ("start", "end"))
        start_point, end_point = row.get("startPoint"), row.get("endPoint")
        if (not start and not valid_point(start_point)) or (not end and not valid_point(end_point)):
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
                graph[first].append((last, span, road, 1))
                graph[last].append((first, span, road, -1))

        def contacts(others, point):
            if valid_point(point):
                hits = [(math.dist(node, point), node) for node in graph]
                limit = 10
                nearest_axis = min(distance_to_segment(point, a, b) for a, b, _ in links)
                if 10 < nearest_axis <= 16 and not any(
                    other != street and distance_to_segment(point, a, b) < nearest_axis + 2.5
                    for a, b, other in self.nearby(self.junction, *point, radius=2)
                ):
                    # A published civic point may sit inside a setback. Allow
                    # a wider projection only if its named street is unambiguous.
                    limit = 17
            else:
                limit = 33 if detail else 14
                bounds = [(shape_bounds((*a, *b)), a, b) for a, b, _ in others]
                hits = []
                for x, z in graph:
                    near = (distance_to_segment((x, z), a, b) for (x1, z1, x2, z2), a, b in bounds
                            if x1 - limit <= x <= x2 + limit and z1 - limit <= z <= z2 + limit)
                    distance = min(near, default=math.inf)
                    hits.append((distance, (x, z)))
            nearest = min(hits)[0]
            if nearest > limit:
                return {}
            return {node: distance for distance, node in hits if distance <= nearest + 3.0}

        starts, ends = contacts(start, start_point), contacts(end, end_point)
        if not starts or not ends:
            return None, "endpoint too far from selected carriageway"
        if not historic and detail is None:
            seen, viable = set(), 0
            for origin in starts:
                if origin in seen:
                    continue
                reached = False
                seen.add(origin)
                pending = [origin]
                while pending:
                    node = pending.pop()
                    reached |= node in ends
                    for neighbour, *_ in graph[node]:
                        if neighbour not in seen:
                            seen.add(neighbour)
                            pending.append(neighbour)
                viable += reached
                if viable > 1:
                    return None, "more than one carriageway matches endpoints"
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
            for neighbour, distance, road, direction in graph[node]:
                if cost + distance < best.get(neighbour, math.inf):
                    best[neighbour] = cost + distance
                    trail[neighbour] = (node, road, direction)
                    heapq.heappush(heap, (cost + distance, neighbour))
        if destination is None:
            return None, "named endpoints not connected"
        route = []
        while destination in trail:
            previous, road, direction = trail[destination]
            route.append((previous, destination, {**road, "_routeDirection": direction * road.get("o", 0)}))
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


def bay_sections(route, along, spacing, phases):
    segments, total = [], 0.0
    for a, b, road in route:
        tx, tz, distance = heading(a, b)
        segments.append((total, a, tx, tz, road))
        total += distance
    for phase in phases:
        index = 0
        distance = 6.0 + along + spacing * phase
        while distance <= total - 6 - along:
            while index + 1 < len(segments) and distance >= segments[index + 1][0]:
                index += 1
            start, a, tx, tz, road = segments[index]
            yield a[0] + tx * (distance - start), a[1] + tz * (distance - start), tx, tz, road
            distance += spacing


def route_bays(row, side, route, area, network, occupied, rejects, limit=None, historic=False):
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
    street = map_name(row, "street")
    dual_on_same_road = row["left"] and row["right"] and (row.get("carriageway") or street != "via della liberta")
    result = []
    # Repeat the original cadence first, then test fixed substeps around curb
    # gaps and obstacles. Fixed offsets also make a partially filled bake repeatable.
    phases = (0,) if historic else (0, 0.5, 0.25, 0.75, 0.125, 0.375, 0.625, 0.875)
    for x, z, tx, tz, road in bay_sections(route, along, spacing, phases):
        if len(result) >= limit:
            break
        if not historic and any(network.at_junction((x + tx * offset, z + tz * offset), tx, tz, street)
                                for offset in (-along, 0, along)):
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
        if not historic:
            other_max = min(9.0, max(road.get("cw") or 0, road.get("w") or 6) / 2 + 3.2)
            other_max = network.curb_search_limit((x, z), tx, tz, -nx, -nz, other_max)
            other_side = 0.25
            while other_side <= other_max and area.asphalt(x - nx * other_side, z - nz * other_side):
                other_side += 0.25
            clear_width = 3.2 if road.get("o") in (-1, 1) else 4.8
            opposite_mode = row.get("leftOrientation" if side == "right" else "rightOrientation")
            opposite_depth = 0
            if dual_on_same_road and isinstance(opposite_mode, str) and opposite_mode in SIDE_LENGTH:
                alpha = {"parallel": 0, "perpendicular": math.pi / 2, "diagonal": math.pi / 4}[opposite_mode]
                opposite_depth = SIDE_LENGTH[opposite_mode] * math.sin(alpha) + SIDE_WIDTH[opposite_mode] * math.cos(alpha)
                # If both sides have spaces, retain usable clearance outside
                # each bank of bays in the corresponding direction of travel.
                if min(road_side - across * 2, other_side - 0.25 - opposite_depth) < clear_width / 2:
                    rejects["insufficient travel space"] += 1
                    continue
            if road_side + other_side - 0.25 - across * 2 - opposite_depth < clear_width:
                rejects["insufficient travel space"] += 1
                continue
        hx, hz = tx * cos - tz * sin, tz * cos + tx * sin
        ox, oz = x + nx * (road_side - across - 0.13), z + nz * (road_side - across - 0.13)
        key = tile_id((ox, oz), area.size)
        if key not in area.keys:
            rejects["missing tile"] += 1
            continue
        if not historic and network.obstructed((ox, oz)):
            rejects["street obstacle"] += 1
            continue
        def point(u, v):
            return ox + hx * u - hz * v, oz + hz * u + hx * v

        polygon = [point(u, v) for u, v in ((-length / 2, -width / 2), (length / 2, -width / 2),
                                             (length / 2, width / 2), (-length / 2, width / 2))]
        flat = [round(c, 2) for pt in polygon for c in pt]
        if historic:
            result.append(tuple(flat))
            continue
        polygon = tuple(points(flat))
        reason = network.footprint_conflict(polygon)
        if reason:
            rejects[reason] += 1
            continue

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
        reason = area.footprint_conflict(polygon)
        if reason:
            rejects[reason] += 1
            continue
        candidates = set()
        for tile_key in polygon_tiles(polygon, PLACEMENT_CELL):
            candidates.update(occupied[tile_key])
        if any(overlap(polygon, prior) for prior in candidates):
            rejects["overlap with another bay"] += 1
            continue
        for tile_key in polygon_tiles(polygon, PLACEMENT_CELL):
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


def route_key(row, detail):
    return tuple(map_name(row, field) for field in ("street", "start", "end")) + (
        detail, *(tuple(row[k]) if valid_point(row.get(k)) else None for k in ("startPoint", "endPoint")),
    )


def route_midpoint(route):
    lengths = [math.dist(a, b) for a, b, _ in route]
    middle = sum(lengths) / 2
    for (a, b, _), length in zip(route, lengths):
        if middle <= length:
            return [round(x + (y - x) * middle / length, 2) for x, y in zip(a, b)]
        middle -= length


def orient_traffic_route(route):
    directions = {road["_routeDirection"] for _, _, road in route}
    if directions == {1}:
        return route
    if directions == {-1}:
        return [(b, a, road) for a, b, road in reversed(route)]
    return None


def legacy_attribution(rows, legacy, area, network, routes):
    """Recognize pre-ID bays using their exact original geometry and metadata."""
    candidates = defaultdict(list)
    for index, bay in enumerate(legacy):
        if ("allocation" in bay or not isinstance(bay.get("street"), str)
                or not isinstance(bay.get("p"), list)):
            continue
        key = (name(bay["street"]), bay.get("side"), bay.get("source"), bay.get("orientation"),
               bay.get("fee"), bay.get("carriageway"))
        candidates[key].append((index, tuple(bay["p"])))
    matches = defaultdict(list)
    for row_index, row in enumerate(rows):
        if not all(isinstance(row.get(k), str) and row[k].strip() for k in ("street", "start", "end", "source")):
            continue
        street, detail = name(row["street"]), row.get("carriageway")
        for side in ("left", "right"):
            mode = row.get(f"{side}Orientation")
            if not isinstance(mode, str) or mode not in SIDE_LENGTH:
                continue
            metadata = (street, side, row["source"], mode, row.get("fee"), detail)
            if not candidates.get(metadata) or type(row.get(side)) is not int or row[side] <= 0:
                continue
            # The first Liberty row was historically baked separately on the
            # two lateral carriageways. This recovers its old footprints only.
            historical_detail = detail
            if street == "via della liberta" and detail is None:
                historical_detail = "monte" if side == "left" else "valle"
            key = (*route_key(row, historical_detail), "historic")
            if key not in routes:
                routes[key] = network.route(row, historical_detail, historic=True)
            route, _ = routes[key]
            if not route:
                continue
            signatures = set(route_bays(row, side, route, area, network, None, Counter(),
                                        limit=math.inf, historic=True))
            for index, polygon in candidates[metadata]:
                if polygon in signatures:
                    matches[index].append((row_index, side))
    assigned, unresolved = defaultdict(list), []
    for index, bay in enumerate(legacy):
        if len(matches[index]) == 1:
            assigned[matches[index][0]].append(bay)
        else:
            unresolved.append(bay)
    return assigned, unresolved


def bake(rows, world, write=False, driveways=()):
    area = TileArea(world)
    wanted = {value for row in rows for k in ("street", "start", "end") if (value := map_name(row, k))}
    network = StreetNetwork(area, wanted, driveways)
    occupied, output = defaultdict(list), defaultdict(list)
    for polygon in network.original_bays:
        polygon = tuple(polygon)
        for key in polygon_tiles(polygon, PLACEMENT_CELL):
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
    legacy_assignments, unresolved_legacy = legacy_attribution(rows, legacy, area, network, routes)
    documented, unplaced, unknown_quotas = 0, 0, 0
    added_total = 0
    for row_index, row in enumerate(rows):
        details = {"street": row.get("street"), "from": row.get("start"), "to": row.get("end"),
                   "carriageway": row.get("carriageway"), "sides": {}}
        for field in ("id", "zone", "kind", "officialCount", "sourceSegment", "sourceDisposition", "source",
                      "holdReason", "sideReference", "startPoint", "startPointSource", "endPoint", "endPointSource"):
            if field in row:
                details[field] = row[field]
        issues = []
        for field in ("street", "start", "end", "source"):
            if not isinstance(row.get(field), str) or not row[field].strip():
                issues.append(f"missing or invalid {field}")
        if row.get("fee") not in ("yes", "no"):
            issues.append("missing or unknown fee")
        if row.get("holdReason"):
            issues.append(row["holdReason"])
        if row.get("sideReference") not in (None, "traffic"):
            issues.append("unsupported side reference")
        for field in ("startPoint", "endPoint"):
            if field in row and not valid_point(row[field]):
                issues.append(f"missing or invalid {field}")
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
            legacy_existing = legacy_assignments[row_index, side]
            midpoint = None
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
                                for bay in unresolved_legacy)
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
                elif len(existing) + len(legacy_existing) >= count:
                    status, reason = "not_attempted", "existing allocation meets or exceeds quota"
                else:
                    key = route_key(row, detail)
                    if key not in routes:
                        routes[key] = network.route(row, detail)
                    route, reason = routes[key]
                    if route and row.get("sideReference") == "traffic":
                        route = orient_traffic_route(route)
                        if not route:
                            reason = "one-way traffic direction not established for complete stretch"
                    status = "resolved" if route else "unresolved"
                    if route:
                        midpoint = route_midpoint(route)
                        accepted = route_bays(row, side, route, area, network, occupied, rejects,
                                              limit=count - len(existing) - len(legacy_existing))
                        for _, bay in accepted:
                            bay["allocation"] = identity
            for key, bay in accepted:
                output[key].append(bay)
            added_total += len(accepted)
            previous = len(existing) + len(legacy_existing)
            matched = min(count, previous) if count is not None else 0
            placed = matched + len(accepted)
            remaining = count - placed if count is not None else None
            if remaining is not None:
                unplaced += remaining
            details["sides"][side] = {"documented": count, "accepted": placed,
                                      "matched_existing": previous, "matched_legacy": len(legacy_existing),
                                      "added": len(accepted),
                                      "unplaced": remaining, "selected_carriageway": detail,
                                      "orientation": row.get(f"{side}Orientation"),
                                      "route_status": status, "route_reason": reason,
                                      "candidate_rejections": dict(rejects), "route_midpoint": midpoint}
            if isinstance(row.get("street"), str):
                totals[row["street"]] += placed
        official = row.get("officialCount")
        if type(official) is int:
            placed = sum(side["accepted"] for side in details["sides"].values())
            details["official_unplaced"] = max(0, official - placed)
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
            "attributed_legacy": len(legacy) - len(unresolved_legacy),
            "driveway_access_ways": len({way["id"] for way in driveways}),
            "added": added_total, "invalid_bay_footprints": network.invalid_bay_footprints,
            "changed_tiles": changed, "allocations": report}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rows", type=Path, action="append", help="Source table (repeat to combine tables)")
    parser.add_argument("--world", type=Path, default=ROOT / "world")
    parser.add_argument("--report", type=Path)
    parser.add_argument("--signage-report", type=Path, help="Use mapped driveway access from the OSM signage audit")
    parser.add_argument("--write", action="store_true", help="Update the actual tile JSON files")
    options = parser.parse_args()
    rows = [row for table in options.rows or (DEFAULT_ROWS,)
            for row in json.loads(table.read_text(encoding="utf-8-sig"))]
    driveways = []
    if options.signage_report:
        audit = json.loads(options.signage_report.read_bytes())
        unique = {(way["id"], tuple(way["p"])): way for ways in audit["driveways_by_tile"].values()
                  for way in ways}
        driveways = list(unique.values())
    report = bake(rows, options.world, options.write, driveways)
    payload = json.dumps(report, ensure_ascii=True, indent=2)
    if options.report:
        options.report.write_text(payload, encoding="utf-8")
    print(payload)


if __name__ == "__main__":
    main()
