"""Export a self-contained, offline diagnostic map from a baked world and AMAT report."""

import argparse
import json
from pathlib import Path
import re


TEMPLATE = Path(__file__).with_name("signage_map.html")


def load(path):
    return json.loads(path.read_bytes())


def layer_records(world, street_names):
    features, roads = [], []
    for tile in sorted((world / "tiles").glob("*.json")):
        data = load(tile)
        roads.extend(road["p"] for road in data.get("roads", ()) if
                     road.get("n", "").casefold() in street_names or
                     road.get("k") in {"primary", "secondary", "tertiary", "trunk", "motorway"})
        layers = data.get("signage", {})
        for layer in ("signs", "bays", "lots", "controls", "crossings", "laneMarks", "busCorridors", "cycleCorridors"):
            for record in layers.get(layer, ()):
                geometry = record.get("p", [record.get("x"), record.get("z")])
                if geometry and isinstance(geometry[0], list):
                    geometry = geometry[0]
                if not geometry or any(type(value) not in (int, float) for value in geometry):
                    continue
                status = {"mapped": "mapped", "inferred": "inferred"}.get(record.get("prov"), "unknown")
                name = record.get("street") or record.get("sid") or record.get("kind") or record.get("oid")
                features.append([status, layer, geometry, str(name or ""), record.get("source", ""), tile.stem])
        for item in data.get("props", {}).get("items", ()):
            if item.get("k") == "meter" and item.get("sourceKind") == "signage-osm-meter":
                status = item.get("prov", "mapped")
                features.append([status, "meters", [item["x"], item["z"]], str(item.get("oid", "")), "", tile.stem])
    return features, roads


def coverage(kerb):
    rows = []
    for allocation in kerb["allocations"]:
        source = allocation.get("source", "")
        zone_match = re.search(r"Zona-([A-Z])\b", source)
        location = {"source": source, "zone": allocation.get("zone") or (zone_match[1] if zone_match else ""),
                    "street": allocation["street"], "from": allocation["from"], "to": allocation["to"],
                    "id": allocation.get("id"), "carriageway": allocation.get("carriageway"),
                    "source_segment": allocation.get("sourceSegment"),
                    "source_disposition": allocation.get("sourceDisposition")}
        sides = allocation["sides"]
        for side, details in sides.items():
            if details["documented"] is None and allocation.get("officialCount"):
                continue
            rows.append({**location, **details, "side": side})
        side_total = sum(placement["documented"] or 0 for placement in sides.values())
        remainder = (allocation.get("officialCount") or 0) - side_total
        if remainder > 0:
            rows.append({**location, "side": None, "documented": remainder, "accepted": 0, "added": 0,
                         "unplaced": remainder, "route_reason": allocation.get("holdReason") or
                         "L’allegato non attribuisce la quota a un lato della carreggiata."})
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--world", type=Path, required=True)
    parser.add_argument("--kerb-report", type=Path, required=True)
    parser.add_argument("--osm-report", type=Path)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    output = args.output.resolve()
    inputs = {path.resolve() for path in (args.kerb_report, args.osm_report, TEMPLATE) if path}
    if output == args.world.resolve() or args.world.resolve() in output.parents or output in inputs:
        parser.error("Output must be outside the world and must not overwrite a report or the template")
    rows = coverage(load(args.kerb_report))
    features, roads = layer_records(args.world, {row["street"].casefold() for row in rows if row["street"]})
    if args.osm_report:
        for item in load(args.osm_report).get("meter_unresolved", ()):
            features.append(["unresolved", "meters", [item["x"], item["z"]],
                             f"OSM {item['oid']} · posizione irrisolta", "", item["tile"]])
    data = {"features": features, "roads": roads, "rows": rows}
    payload = json.dumps(data, ensure_ascii=True, separators=(",", ":")).replace("<", "\\u003c")
    output.write_text(TEMPLATE.read_text(encoding="utf-8").replace("__SIGNAGE_DATA__", payload, 1), encoding="utf-8")


if __name__ == "__main__":
    main()
