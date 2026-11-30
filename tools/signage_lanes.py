"""Reconstruct marking centres from explicit OSM lane tags and way geometry."""
import math


TURN = {"through": "straight", "left": "left", "right": "right"}
BUS = {"designated", "yes", "only"}
DRIVABLE = {"primary", "secondary", "tertiary", "unclassified", "residential", "service",
            "primary_link", "secondary_link", "tertiary_link", "trunk", "trunk_link"}


def way_lane_marks(tags, points):
    """Return labels with inferred paint positions on explicitly tagged layouts.

    Only complete, supported configurations participate. Dimensions are inferred
    from the lane count when OSM has no measured width. The renderer projects
    the triangles onto the existing carriageway mask.
    """
    if len(points) < 2 or tags.get("highway") not in DRIVABLE or any(
        tags.get(key, "no") != "no" for key in ("bridge", "tunnel")
    ):
        return []
    one_way = tags.get("oneway")
    if one_way == "-1":
        # Side-qualified tags are relative to the OSM way, not the reversed
        # traffic direction. Handle them only with the original point order.
        return []
    one_way = one_way in ("yes", "1", "true")
    try:
        lanes = int(tags.get("lanes") or 0)
        width = float(tags.get("width") or lanes * 3.2)
    except ValueError:
        return []
    if not 1 <= lanes <= 8 or not 2.4 <= width / lanes <= 4.8:
        return []
    route = [(0.0, *points[0])]
    for x, z in points[1:]:
        previous, px, pz = route[-1]
        distance = math.hypot(x - px, z - pz)
        if distance >= 0.1:
            route.append((previous + distance, x, z))
    length = route[-1][0]
    if length < 20:
        return []

    result = []

    def emit(kind, distance, side, reverse=False, **fields):
        for (start, ax, az), (end, bx, bz) in zip(route, route[1:]):
            if not start <= distance <= end:
                continue
            u = (distance - start) / (end - start)
            dx, dz = (bx - ax) / (end - start), (bz - az) / (end - start)
            x, z = ax + (bx - ax) * u - dz * side, az + (bz - az) * u + dx * side
            if reverse:
                dx, dz = -dx, -dz
            if any(math.hypot(previous["x"] - x, previous["z"] - z) < 3 for previous in result):
                return
            result.append(dict(k=kind, x=round(x, 2), z=round(z, 2), dx=round(dx, 6), dz=round(dz, 6),
                               prov="inferred", **fields))
            return

    lane_width = width / lanes
    for key, reverse in (("turn:lanes" if one_way else "turn:lanes:forward", False),
                         ("turn:lanes:backward", True)):
        if key not in tags or (one_way and reverse):
            continue
        values = tags[key].split("|")
        directional_count = tags.get("lanes:backward" if reverse else "lanes:forward", "")
        lane_count = lanes if one_way else int(directional_count) if directional_count.isdecimal() else 0
        if not lane_count or lane_count != len(values) or lane_count > lanes:
            continue
        for index, value in enumerate(values):
            turns = [TURN[token] for token in value.split(";") if token in TURN]
            if not turns:
                continue
            if one_way:
                side = (index + 0.5 - lanes / 2) * lane_width
            else:
                side = (index + 0.5) * lane_width * (-1 if reverse else 1)
            emit("arrow", 10 if reverse else length - 10, side, reverse, turns=turns)

    bus_lanes = (tags.get("bus:lanes") or tags.get("psv:lanes") or "").split("|")
    if one_way and len(bus_lanes) == lanes:
        for index, value in enumerate(bus_lanes):
            if value not in BUS:
                continue
            side = (index + 0.5 - lanes / 2) * lane_width
            emit("bus", length / 2, side)

    for side, sign in (("left", -1), ("right", 1)):
        both = tags.get("cycleway:both") or (None if one_way else tags.get("cycleway"))
        value = tags.get(f"cycleway:{side}", both)
        if value == "lane":
            emit("cycle", length * 0.35, sign * (width / 2 - 0.75), reverse=not one_way and sign < 0)
    return result
