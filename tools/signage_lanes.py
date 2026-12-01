"""Reconstruct marking centres from explicit OSM lane tags and way geometry."""
import math


TURN = {"through": "straight", "left": "left", "right": "right"}
BUS = {"designated", "only"}
DRIVABLE = {"primary", "secondary", "tertiary", "unclassified", "residential", "service",
            "primary_link", "secondary_link", "tertiary_link", "trunk", "trunk_link"}


def way_lane_marks(tags, points):
    """Return labels with inferred paint positions on explicitly tagged layouts.

    Only complete, supported configurations participate. Dimensions are inferred
    from the lane count when OSM has no measured width. The renderer projects
    the triangles onto the existing carriageway mask.
    """
    return _way_lanes(tags, points)


def way_bus_corridors(tags, points):
    """Return inferred convex BUS lane pieces, including joins at bends."""
    return _way_lanes(tags, points, "bus")


def way_cycle_corridors(tags, points):
    """Cover dedicated cycle lanes and separately mapped cycleways."""
    if tags.get("highway") == "cycleway":
        if tags.get("bicycle") in ("no", "dismount") or any(
            tags.get(key) not in (None, "no") for key in ("bridge", "tunnel")
        ) or tags.get("layer") not in (None, "0"):
            return []
        width = measured_width(tags.get("width"), 2, 0.8, 6)
        route = [point for i, point in enumerate(points) if not i or point != points[i - 1]]
        return corridor_pieces(route, "cycle", 0, width) if width else []
    return _way_lanes(tags, points, "cycle")


def measured_width(value, default, minimum, maximum):
    try:
        width = float(value) if value else default
    except ValueError:
        return None
    return width if minimum <= width <= maximum else None


def corridor_pieces(points, kind, side, width):
    def half_hull(vertices):
        half = []
        for px, pz in vertices:
            while len(half) >= 2:
                ax, az = half[-2]
                bx, bz = half[-1]
                if (bx - ax) * (pz - az) - (bz - az) * (px - ax) > 0:
                    break
                half.pop()
            half.append((px, pz))
        return half[:-1]

    def record(polygon):
        return {"k": kind, "p": [round(v, 6) for point in polygon for v in point], "prov": "inferred"}

    result, previous = [], None
    lo, hi = side - width / 2, side + width / 2
    for (ax, az), (bx, bz) in zip(points, points[1:]):
        length = math.hypot(bx - ax, bz - az)
        if length < 1e-9:
            continue
        nx, nz = (bz - az) / length, -(bx - ax) / length
        start = [(ax + nx * offset, az + nz * offset) for offset in (lo, hi)]
        end = [(bx + nx * offset, bz + nz * offset) for offset in (lo, hi)]
        result.append(record([start[0], end[0], end[1], start[1]]))
        if previous:
            vertices = sorted(set(previous + start))
            join = half_hull(vertices) + half_hull(vertices[::-1])
            if len(join) >= 3:
                result.append(record(join))
        previous = end
    return result


def _way_lanes(tags, points, corridors=None):
    if len(points) < 2 or tags.get("highway") not in DRIVABLE or any(
        tags.get(key, "no") != "no" for key in ("bridge", "tunnel")
    ):
        return []
    one_way = tags.get("oneway", "no")
    if one_way not in ("yes", "1", "true", "-1", "no", "0", "false") or tags.get("driving_side", "right") != "right":
        return []
    direction = -1 if one_way == "-1" else 1 if one_way in ("yes", "1", "true") else 0
    try:
        lanes = int(tags.get("lanes") or 0)
        width = float(tags.get("width") or lanes * 3.2)
    except ValueError:
        return []
    if not 1 <= lanes <= 8 or not 2.4 <= width / lanes <= 4.8:
        return []
    if tags.get("lanes:both_ways", "0") != "0":
        return []
    route = [(0.0, *points[0])]
    for x, z in points[1:]:
        previous, px, pz = route[-1]
        distance = math.hypot(x - px, z - pz)
        if distance >= (1e-9 if corridors else 0.1):
            route.append((previous + distance, x, z))
    length = route[-1][0]
    if length < (1e-9 if corridors else 20):
        return []

    result = []

    def emit(kind, distance, side, reverse=False, **fields):
        for (start, ax, az), (end, bx, bz) in zip(route, route[1:]):
            if not start <= distance <= end:
                continue
            u = (distance - start) / (end - start)
            dx, dz = (bx - ax) / (end - start), (bz - az) / (end - start)
            x, z = ax + (bx - ax) * u + dz * side, az + (bz - az) * u - dx * side
            if reverse:
                dx, dz = -dx, -dz
            if any(previous["k"] == kind and math.hypot(previous["x"] - x, previous["z"] - z) < 0.1
                   for previous in result):
                return
            result.append(dict(k=kind, x=round(x, 2), z=round(z, 2), dx=round(dx, 6), dz=round(dz, 6),
                               prov="inferred", **fields))
            return

    lane_width = width / lanes
    # Positive offsets are to the left of the OSM way; lane lists are ordered
    # left to right as seen by traffic in their respective direction.
    opposite = tags.get("busway") == "opposite_lane" or any(
        tags.get(f"busway:{side}") == "opposite_lane" for side in ("left", "right")
    )
    counts = []
    for name in ("forward", "backward"):
        value = tags.get(f"lanes:{name}")
        if value is not None and (not value.isascii() or not value.isdecimal()):
            return []
        counts.append(int(value) if value is not None else None)
    if direction and not opposite and counts == [None, None]:
        counts = [lanes, 0] if direction == 1 else [0, lanes]
    elif direction and opposite and counts == [None, None] and lanes >= 2:
        counts = [lanes - 1, 1] if direction == 1 else [1, lanes - 1]
    elif counts.count(None) == 1:
        missing = counts.index(None)
        counts[missing] = lanes - counts[1 - missing]
    elif not direction and counts == [None, None] and lanes % 2 == 0:
        counts = [lanes // 2, lanes // 2]
    if None in counts or min(counts) < 0 or sum(counts) != lanes:
        return []
    if not direction and 0 in counts:
        return []
    if direction:
        contra_count = counts[direction == 1]
        contra_name = "backward" if direction == 1 else "forward"
        explicit_contra = tags.get("oneway:bus") == "no" or any(
            any(value in BUS for value in tags.get(f"{mode}:lanes:{contra_name}", "").split("|"))
            for mode in ("bus", "psv")
        )
        if (opposite and (contra_count != 1 or counts[direction == -1] < 1)) or (
            not opposite and contra_count and not explicit_contra
        ):
            return []

    def lane_sides(reverse):
        count = counts[1 if reverse else 0]
        # Backward lanes occupy the way's left side, forward lanes its right.
        if not counts[1 if not reverse else 0]:
            offsets = [(lanes / 2 - i - 0.5) * lane_width for i in range(lanes)]
            return [round(side, 6) for side in (offsets[::-1] if reverse else offsets)]
        if reverse:
            return [round((lanes / 2 - count + i + 0.5) * lane_width, 6) for i in range(count)]
        return [round((count - lanes / 2 - i - 0.5) * lane_width, 6) for i in range(count)]

    for reverse, name in (() if corridors else ((False, "forward"), (True, "backward"))):
        sides = lane_sides(reverse)
        key = f"turn:lanes:{name}"
        if direction == (-1 if reverse else 1) and key not in tags:
            key = "turn:lanes"
        values = tags.get(key, "").split("|")
        if len(values) == len(sides):
            for side, value in zip(sides, values):
                tokens = value.split(";")
                if any(token not in TURN and token not in ("", "none") for token in tokens):
                    continue
                turns = [TURN[token] for token in tokens if token in TURN]
                if turns:
                    emit("arrow", 10 if reverse else length - 10, side, reverse, turns=turns)

    bus_sides = {}
    for reverse, name in ((False, "forward"), (True, "backward")):
        sides = lane_sides(reverse)
        for mode in ("bus", "psv"):
            key = f"{mode}:lanes:{name}"
            if direction == (-1 if reverse else 1) and key not in tags:
                key = f"{mode}:lanes"
            values = tags.get(key, "").split("|")
            if len(values) != len(sides):
                continue
            for side, value in zip(sides, values):
                if value in BUS:
                    bus_sides[side] = reverse

    for name, sign in (("left", 1), ("right", -1)):
        value = tags.get(f"busway:{name}", tags.get("busway:both"))
        if value is None and tags.get("busway") == "opposite_lane" and direction:
            if sign == direction:
                value = "opposite_lane"
        if value not in ("lane", "opposite_lane") or (value == "opposite_lane" and not direction):
            continue
        reverse = (direction == 1) if value == "opposite_lane" else (direction == -1 if direction else sign == 1)
        side = round(sign * (width - lane_width) / 2, 6)
        if side in lane_sides(reverse):
            bus_sides[side] = reverse

    # A shared busway itself identifies an edge bus lane, unless other bus
    # tags leave its relationship to the tagged bus lanes unclear.
    if not any(key == "busway" or key.startswith(("busway:", "bus:lanes", "psv:lanes",
                                                  "lanes:bus:", "lanes:psv"))
               for key in tags) and tags.get("oneway:bus") != "no":
        bus_count = tags.get("lanes:bus")
        shared = [name for name in ("left", "right")
                  if tags.get(f"cycleway:{name}") == "share_busway"]
        if bus_count is None or (bus_count.isascii() and bus_count.isdecimal() and int(bus_count) == len(shared)):
            for name, sign in (("left", 1), ("right", -1)):
                if name not in shared:
                    continue
                reverse = direction == -1 if direction else sign == 1
                side = round(sign * (width - lane_width) / 2, 6)
                if side in lane_sides(reverse):
                    bus_sides[side] = reverse

    if corridors == "bus":
        for side in bus_sides:
            result.extend(corridor_pieces([(x, z) for _, x, z in route], "bus", side, lane_width))
        return result

    if not corridors:
        for side, reverse in bus_sides.items():
            emit("bus", length / 2, side, reverse)

    for name, sign in (("left", 1), ("right", -1)):
        fallback = tags.get("cycleway:both")
        generic = tags.get("cycleway")
        if fallback is None:
            if generic == "lane" and (not direction or sign == -direction):
                fallback = "lane"
            elif generic == "opposite_lane" and direction and sign == direction:
                fallback = "opposite_lane"
        value = tags.get(f"cycleway:{name}", fallback)
        if value == "opposite_lane" and direction:
            value = "lane"
            legacy_contraflow = True
        else:
            legacy_contraflow = False
        if value not in ("lane", "share_busway"):
            continue
        bus_side = round(sign * (width - lane_width) / 2, 6)
        if value == "share_busway" and bus_side not in bus_sides:
            continue
        bike_width = measured_width(tags.get(f"cycleway:{name}:width", tags.get(
            "cycleway:both:width", tags.get("cycleway:width"))), 1.5, 0.8, min(4, width / 2))
        if value == "lane" and bike_width is None:
            continue
        side = bus_side if value == "share_busway" else sign * (width - bike_width) / 2
        if corridors == "cycle":
            # A dedicated lane excludes parked cars even when its cycling direction is ambiguous.
            if value == "lane":
                result.extend(corridor_pieces([(x, z) for _, x, z in route], "cycle", side, bike_width))
            continue
        bicycle_oneway = tags.get(f"cycleway:{name}:oneway", tags.get(
            "cycleway:both:oneway", tags.get("cycleway:oneway", tags.get("oneway:bicycle"))))
        if bicycle_oneway in ("yes", "1", "true"):
            reverse = False
        elif bicycle_oneway == "-1":
            reverse = True
        elif bicycle_oneway not in (None,):
            # A bidirectional permission does not say which way this lane runs.
            continue
        else:
            reverse = direction == 1 if legacy_contraflow else (direction == -1 if direction else sign == 1)
        if value == "share_busway" and bus_sides[bus_side] != reverse:
            continue
        emit("cycle", length * 0.35, side, reverse)
    return result
