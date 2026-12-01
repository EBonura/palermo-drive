"""Compare two world directories without modifying them.

Example: python tools/signage_report.py --before old-world --after world
The report counts source records, not rendered objects. Unmatched records are
exact JSON values; an edited record is unmatched even if its source ID survives.
Non-signage unmatched values count missing keys, unmatched list entries, or a
container replaced by another type. Scalar edits are reported as changes.
"""
import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path


def canonical(value):
    return json.dumps(value, sort_keys=True, ensure_ascii=True, separators=(",", ":"))


def meter(item):
    return isinstance(item, dict) and item.get("k") == "meter" and item.get("sourceKind") == "signage-osm-meter"


def non_signage_pair(before, after):
    """Ignore only additional importer-owned meters, not removed or edited ones."""
    before, after = dict(before), dict(after)
    before.pop("signage", None)
    after.pop("signage", None)
    old_props, new_props = before.get("props"), after.get("props")
    if isinstance(new_props, dict) and isinstance(new_props.get("items"), list):
        old_items = old_props.get("items", []) if isinstance(old_props, dict) else []
        if isinstance(old_items, list):
            allowance = Counter(canonical(x) for x in old_items if meter(x))
            items = []
            for item in new_props["items"]:
                key = canonical(item) if meter(item) else None
                if key is not None:
                    if allowance[key] == 0:
                        continue
                    allowance[key] -= 1
                items.append(item)
            new_props = dict(new_props)
            if items or isinstance(old_props, dict) and "items" in old_props:
                new_props["items"] = items
            else:
                new_props.pop("items", None)
            if new_props or "props" in before:
                after["props"] = new_props
            else:
                after.pop("props", None)
    return before, after


def loss_count(old, new):
    """Count missing keys and unmatched list values; scalar edits are changes."""
    if isinstance(old, dict) and isinstance(new, dict):
        return sum(1 if key not in new else loss_count(value, new[key]) for key, value in old.items())
    if isinstance(old, list) and isinstance(new, list):
        return sum((Counter(map(canonical, old)) - Counter(map(canonical, new))).values())
    if isinstance(old, (dict, list)) and not isinstance(new, type(old)):
        return 1
    return 0


def read_world(path):
    manifest = json.loads((path / "manifest.json").read_bytes())
    if not isinstance(manifest, dict) or not isinstance(manifest.get("tiles"), dict):
        raise ValueError(f"Invalid manifest in {path}: expected a tiles object")
    tile_dir = path / "tiles"
    if not tile_dir.is_dir():
        raise ValueError(f"Missing tiles directory in {path}")
    tiles, sizes, raw = {}, {}, {}
    for file in sorted(tile_dir.glob("*.json")):
        payload = file.read_bytes()
        data = json.loads(payload)
        if not isinstance(data, dict):
            raise ValueError(f"Expected a tile object in {file}")
        tiles[file.stem], sizes[file.stem], raw[file.stem] = data, len(payload), payload
    return manifest, tiles, sizes, raw


def overlay_records(tiles):
    layers = defaultdict(list)
    for tile, data in tiles.items():
        overlay = data.get("signage", {})
        if not isinstance(overlay, dict):
            raise ValueError(f"Invalid signage object in tile {tile}")
        for layer, records in overlay.items():
            if isinstance(records, list) and not layer.startswith("_"):
                layers[layer].extend((tile, record) for record in records)
        props = data.get("props", {})
        if isinstance(props, dict) and isinstance(props.get("items"), list):
            layers["props.items:mapped_meters"].extend((tile, item) for item in props["items"] if meter(item))
    return layers


def overlay_summary(records):
    types, provenance, sources = Counter(), Counter(), Counter()
    for _, record in records:
        if isinstance(record, dict):
            kind = record.get("sid") or record.get("kind") or record.get("k") or record.get("fee") or "unknown"
            prov = record.get("prov") or "unspecified"
            source = record.get("sourceKind") or "unspecified"
        else:
            kind, prov, source = "unknown", "unspecified", "unspecified"
        types[str(kind)] += 1
        provenance[str(prov)] += 1
        sources[str(source)] += 1
    return {"total": len(records), "by_type": dict(types), "by_provenance": dict(provenance),
            "by_source_kind": dict(sources)}


def unmatched(before, after):
    remaining = Counter(canonical(record) for _, record in after)
    missing = []
    for tile, record in before:
        key = canonical(record)
        if remaining[key]:
            remaining[key] -= 1
        else:
            missing.append({"tile": tile, "record": record})
    return missing


def compare(before_path, after_path, osm=None, kerb=None):
    bm, bt, bs, br = read_world(before_path)
    am, at, ass, ar = read_world(after_path)
    before_ids, after_ids = set(bt), set(at)
    changed = sorted(key for key in before_ids | after_ids if br.get(key) != ar.get(key))
    fields = defaultdict(lambda: {"unchanged_tiles": 0, "changed_tiles": [], "unmatched_before_values": 0})
    for tile in sorted(before_ids | after_ids):
        old, new = non_signage_pair(bt.get(tile, {}), at.get(tile, {}))
        for key in old.keys() | new.keys():
            entry = fields[key]
            if key in old and key in new and old[key] == new[key]:
                entry["unchanged_tiles"] += 1
            else:
                entry["changed_tiles"].append(tile)
                if key in old:
                    entry["unmatched_before_values"] += loss_count(old[key], new[key]) if key in new else 1

    old_layers, new_layers = overlay_records(bt), overlay_records(at)
    overlays = {}
    for layer in sorted(old_layers.keys() | new_layers.keys()):
        old, new = old_layers[layer], new_layers[layer]
        lost = unmatched(old, new)
        added = unmatched(new, old)
        overlays[layer] = {"before": overlay_summary(old), "after": overlay_summary(new),
                           "unmatched_before_count": len(lost), "unmatched_before": lost,
                           "unmatched_after_count": len(added), "unmatched_after": added}

    overlay_metadata_changed = []
    for tile in sorted(before_ids | after_ids):
        old = bt.get(tile, {}).get("signage", {})
        new = at.get(tile, {}).get("signage", {})
        old = {k: v for k, v in old.items() if k.startswith("_") or not isinstance(v, list)}
        new = {k: v for k, v in new.items() if k.startswith("_") or not isinstance(v, list)}
        if old != new:
            overlay_metadata_changed.append(tile)

    def manifest_summary(manifest, tiles, sizes):
        declared = set(manifest["tiles"])
        mismatches = {}
        for key in sorted(declared & set(tiles)):
            meta = manifest["tiles"][key]
            expected = meta.get("bytes") if isinstance(meta, dict) else None
            if expected != sizes[key]:
                mismatches[key] = {"declared": expected, "actual": sizes[key]}
        return {"declared_tile_count": len(declared), "missing_tile_files": sorted(declared - set(tiles)),
                "unlisted_tile_files": sorted(set(tiles) - declared), "byte_mismatches": mismatches}

    def manifest_without_bytes(manifest):
        return {**manifest, "tiles": {key: ({k: v for k, v in meta.items() if k != "bytes"}
                                           if isinstance(meta, dict) else meta)
                                       for key, meta in manifest["tiles"].items()}}

    old_manifest = manifest_without_bytes(bm)
    new_manifest = manifest_without_bytes(am)
    result = {
        "tiles": {"before": len(bt), "after": len(at), "added": sorted(after_ids - before_ids),
                  "removed": sorted(before_ids - after_ids), "changed_count": len(changed), "changed": changed},
        "tile_bytes": {"before": sum(bs.values()), "after": sum(ass.values()),
                       "delta": sum(ass.values()) - sum(bs.values())},
        "manifest": {"before": manifest_summary(bm, bt, bs), "after": manifest_summary(am, at, ass),
                     "unchanged_except_tile_bytes": old_manifest == new_manifest,
                     "non_tile_fields_changed": sorted(k for k in (bm.keys() | am.keys()) - {"tiles"}
                                                       if k not in bm or k not in am or bm[k] != am[k]),
                     "tile_metadata_changed": sorted(k for k in set(bm["tiles"]) | set(am["tiles"])
                                                     if k not in old_manifest["tiles"] or k not in new_manifest["tiles"] or
                                                     old_manifest["tiles"][k] != new_manifest["tiles"][k])},
        "non_signage_fields": dict(fields),
        "overlay_records": overlays,
        "overlay_metadata_changed_tiles": overlay_metadata_changed,
        "render_counts": {"available": False, "reason": "Tile source records are not rendered-object counts."},
        "osm_report": None,
        "kerb_report": None,
    }
    if osm is not None:
        result["osm_report"] = {key: osm.get(key) for key in
                                ("counts", "source_details", "exclusions", "meter_exclusions", "imports")}
    if kerb is not None:
        result["kerb_report"] = {key: kerb.get(key) for key in
                                 ("documented", "accepted", "unplaced", "unknown_quotas", "added",
                                  "preserved_existing", "preserved_legacy", "accepted_by_street", "allocations")}
        result["kerb_report"]["note"] = ("Unplaced means not verifiably attributed; candidate rejections "
                                         "are attempts, not unplaced places.")
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--before", type=Path, required=True)
    parser.add_argument("--after", type=Path, required=True)
    parser.add_argument("--osm-report", type=Path)
    parser.add_argument("--kerb-report", type=Path)
    parser.add_argument("--output", type=Path)
    args = parser.parse_args()
    try:
        if args.output:
            output = args.output.resolve()
            for world in (args.before.resolve(), args.after.resolve()):
                if output == world or world in output.parents:
                    raise ValueError("Output must not be inside a world directory")
            if any(output == p.resolve() for p in (args.osm_report, args.kerb_report) if p):
                raise ValueError("Output must not overwrite an input report")
        osm = json.loads(args.osm_report.read_bytes()) if args.osm_report else None
        kerb = json.loads(args.kerb_report.read_bytes()) if args.kerb_report else None
        if any(value is not None and not isinstance(value, dict) for value in (osm, kerb)):
            raise ValueError("Input reports must be JSON objects")
        payload = json.dumps(compare(args.before, args.after, osm, kerb), indent=2, sort_keys=True, ensure_ascii=True)
        if args.output:
            args.output.write_text(payload + "\n", encoding="utf-8")
        print(payload)
    except (OSError, ValueError) as error:
        parser.exit(2, f"error: {error}\n")


if __name__ == "__main__":
    main()
