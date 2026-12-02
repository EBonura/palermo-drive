"""Validated, in-memory manual corrections for tile signage arrays.

apply_overrides(tile, tile_id, tile_size, overrides, *, id_field="id") returns
a deep copy; it never reads or writes files or modifies its arguments. Coordinates
are projected world metres (x east, z south), not latitude/longitude. Tile IDs
are floor(x / size)_floor(z / size), as in signage.py.

Each override is a JSON-shaped object with exactly these fields:
    tile, layer, action, id, prov, and optionally source
    add:     record
    remove:  before
    replace: before, record

``layer`` is one of signs, crossings, controls, laneMarks, bays, lots. ``id``
is a nonempty string or integer, matched against ``id_field`` on the records;
use id_field="oid" for an unambiguous existing OSM ID. ``before`` is the full
expected old record, not a partial match. ``record`` is the full new record
and must carry the same ID and the override's explicit ``prov``. ``source``,
if supplied, is a nonempty reference or explanation retained in the override
data (not copied into the tile). Remove provenance likewise lives only there.

Records need either x and z, or a flat polygon p of at least three vertices.
For polygons ownership is the mean of vertices, excluding a repeated closing
vertex, matching the lot baker. Geometry may cross tile boundaries. This helper
does not validate renderer-specific fields, prove source claims, detect spatial
overlap or polygon topology, move records between tiles, or support raw asphalt
arrays. IDs must be stable and unique within a targeted layer; many baked
records do not have one, or share an oid.

Identical adds and replacements, and already-absent removals, are no-ops.
Absent removals cannot distinguish a previous application from a missing or
wrong target; callers needing that distinction must track application state.
All overrides are validated, including those for other tiles, before applying
the current tile's operations. Conflicts raise ValueError without side effects.
"""

from copy import deepcopy
import json
import math
import re


PROVENANCE = frozenset({"mapped", "documented", "inferred", "procedural", "surveyed", "unknown"})
LAYERS = frozenset({"signs", "crossings", "controls", "laneMarks", "bays", "lots"})
_TILE = re.compile(r"(?:0|-?[1-9][0-9]*)_(?:0|-?[1-9][0-9]*)\Z")


def _number(value):
    if type(value) not in (int, float):
        return False
    try:
        return math.isfinite(value)
    except OverflowError:
        return False


def _identity(value):
    return type(value) is int or type(value) is str and bool(value.strip())


def _json_value(value):
    if value is None or type(value) in (str, bool):
        return True
    if type(value) in (int, float):
        return _number(value)
    if type(value) is list:
        return all(_json_value(item) for item in value)
    if type(value) is dict:
        return all(type(key) is str and _json_value(item) for key, item in value.items())
    return False


def _record(record, identity, id_field, owner, size, provenance=None):
    if type(record) is not dict or not _json_value(record):
        raise ValueError("record must be a JSON object with finite numbers")
    if type(record.get(id_field)) is not type(identity) or record.get(id_field) != identity:
        raise ValueError("record ID does not match override ID")
    if "prov" in record and (type(record["prov"]) is not str or record["prov"] not in PROVENANCE):
        raise ValueError("invalid record provenance")
    if provenance is not None and record.get("prov") != provenance:
        raise ValueError("new record provenance must match override provenance")
    if "p" in record:
        p = record["p"]
        if "x" in record or "z" in record or type(p) is not list or len(p) < 6 or len(p) % 2 or not all(map(_number, p)):
            raise ValueError("invalid or ambiguous polygon geometry")
        points = list(zip(p[::2], p[1::2]))
        if points[0] == points[-1]:
            points.pop()
        if len(set(points)) < 3:
            raise ValueError("polygon needs at least three distinct vertices")
        try:
            x = sum(point[0] for point in points) / len(points)
            z = sum(point[1] for point in points) / len(points)
            area = sum((a[0] - points[0][0]) * (b[1] - points[0][1]) -
                       (b[0] - points[0][0]) * (a[1] - points[0][1])
                       for a, b in zip(points, points[1:] + points[:1]))
        except OverflowError:
            raise ValueError("polygon geometry is not finite") from None
        if not _number(x) or not _number(z) or not _number(area) or area == 0:
            raise ValueError("polygon geometry is degenerate or not finite")
    else:
        x, z = record.get("x"), record.get("z")
        if not _number(x) or not _number(z):
            raise ValueError("record needs finite x and z")
    try:
        actual = f"{math.floor(x / size)}_{math.floor(z / size)}"
    except (OverflowError, ValueError):
        raise ValueError("record coordinates cannot be assigned to a tile") from None
    if actual != owner:
        raise ValueError(f"record belongs to tile {actual}, not {owner}")


def _same(a, b):
    # Unlike Python equality, JSON distinguishes booleans from numbers.
    return json.dumps(a, sort_keys=True, separators=(",", ":")) == json.dumps(b, sort_keys=True, separators=(",", ":"))


def apply_overrides(tile, tile_id, tile_size, overrides, *, id_field="id"):
    """Apply a JSON-shaped override list to one tile; return an independent copy."""
    if type(tile) is not dict or type(tile_id) is not str or not _TILE.fullmatch(tile_id):
        raise ValueError("invalid tile or tile ID")
    if not _number(tile_size) or tile_size <= 0:
        raise ValueError("tile size must be positive and finite")
    if id_field not in ("id", "oid") or type(id_field) is not str:
        raise ValueError("id_field must be id or oid")
    if type(overrides) is not list:
        raise ValueError("overrides must be a list")
    signage = tile.get("signage", {})
    if type(signage) is not dict:
        raise ValueError("tile signage must be an object")

    seen = set()
    for op in overrides:
        if type(op) is not dict:
            raise ValueError("override must be an object")
        action = op.get("action")
        fields = {"add": {"record"}, "remove": {"before"}, "replace": {"before", "record"}}
        if type(action) is not str or action not in fields:
            raise ValueError("unknown override action")
        required = {"tile", "layer", "action", "id", "prov"} | fields[action]
        if not required <= op.keys() or op.keys() - required - {"source"}:
            raise ValueError("missing or unknown override fields")
        owner, layer, identity, prov = op["tile"], op["layer"], op["id"], op["prov"]
        if type(owner) is not str or not _TILE.fullmatch(owner):
            raise ValueError("invalid override tile ID")
        if type(layer) is not str or layer not in LAYERS:
            raise ValueError("unknown signage layer")
        if not _identity(identity):
            raise ValueError("override ID must be a nonempty string or integer")
        if type(prov) is not str or prov not in PROVENANCE:
            raise ValueError("invalid override provenance")
        if "source" in op and (type(op["source"]) is not str or not op["source"].strip()):
            raise ValueError("source must be a nonempty string")
        key = (owner, layer, type(identity), identity)
        if key in seen:
            raise ValueError("multiple overrides for the same tile, layer and ID")
        seen.add(key)
        if "before" in op:
            _record(op["before"], identity, id_field, owner, tile_size)
        if "record" in op:
            _record(op["record"], identity, id_field, owner, tile_size, prov)

    result = deepcopy(tile)
    for op in overrides:
        if op["tile"] != tile_id:
            continue
        layer, identity, action = op["layer"], op["id"], op["action"]
        arrays = result.get("signage", {})
        records = arrays.get(layer, [])
        if type(records) is not list or any(type(record) is not dict for record in records):
            raise ValueError(f"signage {layer} must be an array of objects")
        matches = [i for i, record in enumerate(records)
                   if type(record.get(id_field)) is type(identity) and record.get(id_field) == identity]
        if len(matches) > 1:
            raise ValueError(f"ambiguous ID in signage {layer}")
        if not matches:
            if action == "replace":
                raise ValueError("replacement target is absent")
            if action == "add":
                result.setdefault("signage", {}).setdefault(layer, []).append(deepcopy(op["record"]))
            continue
        index = matches[0]
        current = records[index]
        if not _json_value(current):
            raise ValueError("target record must be a JSON object with finite numbers")
        if action in ("add", "replace") and _same(current, op["record"]):
            continue
        if action == "add" or not _same(current, op["before"]):
            raise ValueError(f"conflicting {action} target")
        if action == "remove":
            del records[index]
        else:
            records[index] = deepcopy(op["record"])
    return result
