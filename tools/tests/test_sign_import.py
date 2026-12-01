"""Synthetic parser checks for OSM road-sign import; no real OSM data or network access."""
import json
import importlib.util
import os
import sys
import tempfile
import types
import unittest
from copy import deepcopy
from pathlib import Path
from unittest.mock import patch

TOOLS = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, TOOLS)

# tiles imports the terrain helper for its bake pipeline. These parser tests do not use terrain.
if "despike" not in sys.modules:
    despike = types.ModuleType("despike")
    despike.despike_grid = lambda values, step: values
    sys.modules["despike"] = despike

import props as props_parser
import signage as signage_bake
import tiles as tile_parser


def node(oid, tags, lat=0.0, lon=0.0):
    return {"type": "node", "id": oid, "lat": lat, "lon": lon, "tags": tags}


class SignImportTests(unittest.TestCase):
    def test_meter_prop_merge_deduplicates_and_preserves_other_props(self):
        owned = {"k": "meter", "oid": 10, "x": 1, "z": 2, "prov": "mapped",
                 "sourceKind": signage_bake.METER_SOURCE}
        changed = {**owned, "x": 3}
        manual = {"k": "meter", "oid": 20, "x": 4, "z": 5, "prov": "mapped", "note": "keep"}
        tree = {"k": "tree", "x": 1, "z": 1}
        existing = {"items": [tree, owned, manual, owned], "areas": [{"k": "parking"}], "user": {"a": 1}}
        snapshot = deepcopy(existing)
        incoming = [changed, changed, {**owned, "oid": 20}, {**owned, "oid": 30}]
        merged = signage_bake.merge_meter_props(existing, incoming)
        self.assertEqual(existing, snapshot)
        self.assertEqual(merged, {"items": [tree, manual, changed, {**owned, "oid": 30}],
                                  "areas": existing["areas"], "user": existing["user"]})
        self.assertEqual(signage_bake.merge_meter_props(merged, incoming), merged)
        self.assertEqual(signage_bake.merge_meter_props(merged, {}),
                         {"items": [tree, manual], "areas": existing["areas"], "user": existing["user"]})
        self.assertEqual(signage_bake.merge_meter_props({"items": "custom"}, [changed]), {"items": "custom"})
        self.assertEqual(signage_bake.merge_meter_props({}, []), {})

    def test_meter_placement_requires_ground_and_owner(self):
        meter = {"k": "meter", "x": 10, "z": 10, "oid": 1, "prov": "mapped"}
        poly = [[0, 0, 20, 0, 20, 20, 0, 20]]
        tile = {"streets": {"asphalt": [], "water": []}, "props": {"items": []}}
        check = signage_bake.meter_placement
        self.assertIsNone(check(meter, {}, tile, 500, "0_0"))
        self.assertEqual(check(meter, {}, tile, 500, "1_0"), "no owner tile")
        self.assertEqual(check(meter, {}, {}, 500, "0_0"), "no owner tile")
        self.assertEqual(check(meter, {"level": "1"}, tile, 500, "0_0"), "non-ground-level meter")
        self.assertEqual(check(meter, {}, {"props": {}}, 500, "0_0"), "missing surface data")
        self.assertEqual(check(meter, {}, {**tile, "props": {"items": "custom"}}, 500, "0_0"), "invalid props items")
        self.assertEqual(check(meter, {}, {**tile, "streets": {"water": [poly]}}, 500, "0_0"), "water")
        self.assertEqual(check(meter, {}, {**tile, "streets": {"asphalt": [poly]}}, 500, "0_0"), "asphalt")
        self.assertEqual(check(meter, {}, {**tile, "signage": {"asphalt": [poly]}}, 500, "0_0"), "asphalt")
        self.assertEqual(check(meter, {}, tile, 500, "0_0", [poly]), "asphalt")
        self.assertEqual(check(meter, {}, {**tile, "buildings": [{"p": poly[0]}]}, 500, "0_0"), "building")

    def test_meter_moves_only_onto_a_clear_mapped_kerb_and_retains_osm_point(self):
        def rectangle(x0, z0, x1, z1):
            return [[x0, z0, x1, z0, x1, z1, x0, z1]]

        streets = {"asphalt": [rectangle(4, 5, 25, 10)], "raised": [rectangle(4, 10, 25, 13)],
                   "curbs": [[4, 10, 25, 10]]}
        meter = {"k": "meter", "oid": 1, "x": 10, "z": 9, "prov": "mapped"}
        tile = {"streets": streets, "props": {"items": []}}
        recovered = signage_bake.relocate_meter(meter, {}, tile, 500, "0_0")
        self.assertEqual(recovered, {**meter, "z": 10.54, "dir": 0, "prov": "inferred",
                                    "placementBasis": "baked-kerb", "osmPoint": [10, 9]})
        tile["props"]["items"].append(recovered)
        self.assertEqual(signage_bake.relocate_meter(meter, {}, tile, 500, "0_0"), recovered)
        self.assertIsNone(signage_bake.relocate_meter({**meter, "z": 6}, {}, tile, 500, "0_0"))
        self.assertIsNone(signage_bake.relocate_meter(meter, {"layer": "1"}, tile, 500, "0_0"))
        tile["props"]["items"].append({"k": "bench", "x": 10, "z": 10.54})
        self.assertIsNone(signage_bake.relocate_meter(meter, {}, tile, 500, "0_0"))
        tile["props"]["items"].clear()
        tile["fences"] = [{"p": [4, 10.6, 25, 10.6]}]
        self.assertIsNone(signage_bake.relocate_meter(meter, {}, tile, 500, "0_0"))

    def test_roadside_facing_uses_the_right_side_and_rejects_ambiguous_streets(self):
        road = {"k": "secondary", "p": [0, 10, 20, 10], "cw": 8}
        tile = {"roads": [road], "streets": {"paving": [[[0, 0, 20, 0, 20, 20, 0, 20]]]}}
        facing = signage_bake.roadside_facing
        self.assertEqual(facing(tile, 10, 14), 270)
        self.assertEqual(facing(tile, 10, 6), 90)
        self.assertIsNone(facing(tile, 10, 16.9 + 1))
        self.assertIsNone(facing(tile, 0, 14))
        self.assertIsNone(facing({**tile, "streets": {}}, 10, 14))
        self.assertIsNone(facing({**tile, "roads": [{**road, "o": -1}]}, 10, 14))
        crossing_road = {**road, "p": [14, 0, 14, 30]}
        self.assertIsNone(facing({**tile, "roads": [road, crossing_road]}, 10, 14))

    def test_parking_space_explicit_charging_and_unknown_use(self):
        self.assertEqual(signage_bake.parking_kind({"parking_space": "charging"}), "charging")
        self.assertEqual(signage_bake.parking_kind({"parking_space": "other"}), "unknown")

    def test_main_import_selects_meter_nodes_and_preserves_existing_ids(self):
        lat, lon = props_parser.LAT0, props_parser.LON0
        def make_node(oid, dlat, dlon, tags=None):
            location = types.SimpleNamespace(lat=lat - dlat, lon=lon + dlon, valid=lambda: True)
            return types.SimpleNamespace(id=oid, location=location, tags=tags or {})

        nodes = [make_node(1, .0001, .0001), make_node(2, .0001, .0002),
                 make_node(3, .0002, .0002), make_node(4, .0002, .0001),
                 make_node(10, .0003, .0003, {"amenity": "parking_meter", "direction": "90"}),
                 make_node(11, .0004, .0004, {"vending": "parking_tickets"})]
        refs = [types.SimpleNamespace(ref=i) for i in (1, 2, 3, 4, 1)]
        ways = [types.SimpleNamespace(id=signage_bake.NOCE_SURFACE_LOT, nodes=refs,
                                     tags={"amenity": "parking", "access": "permissive", "surface": "asphalt", "fee": "yes"}),
                types.SimpleNamespace(id=signage_bake.UNGHERIA_PAID_LOT, nodes=refs,
                                     tags={"amenity": "parking", "parking": "surface", "fee": "yes"}),
                types.SimpleNamespace(id=121, nodes=refs[:2],
                                     tags={"highway": "service", "service": "driveway"}),
                types.SimpleNamespace(id=122, nodes=refs[:2],
                                     tags={"highway": "service", "service": "driveway", "tunnel": "yes"})]
        def scan(_, sink):
            points = {item.id: signage_bake.projected_location(item.location) for item in nodes}
            for item in nodes:
                sink.node(item)
            for item in ways:
                sink.way(item, points.get, False)

        with tempfile.TemporaryDirectory() as folder:
            world = Path(folder)
            (world / "tiles").mkdir()
            manifest = {"T": 500, "tiles": {"0_0": {"bytes": 0}, "1_0": {"bytes": 0}}}
            (world / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
            tile = {"streets": {"asphalt": [], "water": []}, "props": {"items": [{"k": "tree", "x": 1, "z": 1}]}}
            other = {"streets": {}, "props": {"items": [{"k": "meter", "oid": 11, "prov": "mapped"}]}}
            (world / "tiles" / "0_0.json").write_text(json.dumps(tile), encoding="utf-8")
            (world / "tiles" / "1_0.json").write_text(json.dumps(other), encoding="utf-8")
            source = world / "source.pbf"
            source.write_bytes(b"synthetic")
            with patch.object(signage_bake, "scan_source", side_effect=scan), patch.object(
                    signage_bake, "merge_meter_props", wraps=signage_bake.merge_meter_props) as merge:
                report = signage_bake.census_and_bake(source, world, False)
            self.assertEqual(report["counts"]["parking meters"], 2)
            self.assertEqual(report["imports"]["meters"]["mapped"], 1)
            self.assertEqual(report["meters_by_tile"], {"0_0": 1})
            self.assertEqual(report["meter_exclusions"], {"existing prop with same oid": 1})
            driveways = report["driveways_by_tile"]["0_0"]
            self.assertEqual([entry["id"] for entry in driveways], [121])
            self.assertEqual(len(driveways[0]["p"]), 4)
            selected = [item for call in merge.call_args_list for item in call.args[1]]
            self.assertEqual(len(selected), 1)
            self.assertEqual({key: selected[0][key] for key in ("k", "oid", "prov", "dir", "sourceKind")},
                             {"k": "meter", "oid": 10, "prov": "mapped", "dir": "90",
                              "sourceKind": signage_bake.METER_SOURCE})
            self.assertEqual(json.loads((world / "tiles" / "0_0.json").read_text()), tile)
            self.assertEqual(json.loads((world / "tiles" / "1_0.json").read_text()), other)

    def test_merge_replaces_only_recognizable_import_records_and_is_idempotent(self):
        old_sign = {"k": "sign", "sid": "priority.stop", "x": 1, "z": 2,
                    "dir": 90, "oid": 10, "prov": "inferred", "tag": "highway=stop"}
        new_sign = {**old_sign, "x": 3}
        focus = {"k": "sign", "sid": "prohibition.no-entry", "x": 4, "z": 5,
                 "dir": 0, "prov": "inferred", "way": 20, "junction": 30, "rule": "oneway-junction"}
        custom_sign = {**old_sign, "note": "user edit"}
        old_bay = {"k": "bay", "kind": "general", "p": [1, 2], "oid": 11, "prov": "mapped"}
        amat = {**old_bay, "sourceKind": "amat-curb", "source": "AMAT"}
        manual = {"k": "bay", "p": [9, 8], "prov": "manual"}
        old_control = {"k": "stop", "x": 1, "z": 2, "width": 3, "dx": 1, "dz": 0,
                       "oid": 12, "prov": "inferred"}
        old_crossing = {"k": "crossing", "x": 1, "z": 2, "cr": "marked", "oid": 13, "prov": "mapped"}
        old_lane = {"k": "arrow", "x": 1, "z": 2, "dx": 1, "dz": 0,
                    "turns": ["left"], "oid": 14, "prov": "inferred"}
        custom_lane = {**old_lane, "rule": "other"}
        old_lot = {"p": [1, 2], "oid": 15, "prov": "mapped", "fee": "no"}
        existing = {"signs": [old_sign, focus, custom_sign], "bays": [amat, old_bay, manual],
                    "controls": [old_control], "crossings": [old_crossing],
                    "laneMarks": [old_lane, custom_lane], "lots": [old_lot],
                    "custom": {"nested": [1, {"a": "b"}]}, "empty": [], "flag": False}
        incoming = {"signs": [new_sign], "bays": [{**old_bay, "fee": "yes"}],
                    "crossings": [{**old_crossing, "x": 9}], "laneMarks": [{**old_lane, "x": 9}],
                    "lots": [{**old_lot, "fee": "yes"}]}
        snapshot = deepcopy(existing)
        merged = signage_bake.merge_signage(existing, incoming)
        self.assertEqual(existing, snapshot)
        self.assertEqual(merged["signs"], [focus, custom_sign, new_sign])
        self.assertEqual(merged["bays"], [amat, manual, incoming["bays"][0]])
        self.assertNotIn("controls", merged)
        self.assertEqual(merged["crossings"], incoming["crossings"])
        self.assertEqual(merged["laneMarks"], [custom_lane, incoming["laneMarks"][0]])
        self.assertEqual(merged["lots"], incoming["lots"])
        for key in ("custom", "empty", "flag"):
            self.assertEqual(merged[key], existing[key])
        self.assertEqual(signage_bake.merge_signage(merged, incoming), merged)
        cleared = signage_bake.merge_signage(merged, {})
        self.assertEqual(cleared, {"signs": [focus, custom_sign], "bays": [amat, manual],
                                   "laneMarks": [custom_lane], "custom": existing["custom"],
                                   "empty": [], "flag": False})
        self.assertEqual(signage_bake.merge_signage(cleared, {}), cleared)

    def test_merge_preserves_legacy_asphalt_and_replaces_tracked_footprints(self):
        legacy = [[[0, 0, 1, 0, 1, 1]]]
        custom = [[[7, 7, 8, 7, 8, 8]]]
        newer = [[[2, 2, 3, 2, 3, 3]]]
        latest = [[[4, 4, 5, 4, 5, 5]]]
        existing = {"asphalt": [legacy, custom], "other": {"keep": True}}
        # An identical legacy polygon is not claimed, because its owner is unknown.
        self.assertEqual(signage_bake.merge_signage(existing, {"asphalt": [legacy]}), existing)
        merged = signage_bake.merge_signage(existing, {"asphalt": [newer]})
        self.assertEqual(merged["asphalt"], [legacy, custom, newer])
        self.assertEqual(merged["_osmNoceAsphalt"], [newer])
        self.assertEqual(signage_bake.merge_signage(merged, {"asphalt": [newer]}), merged)
        replaced = signage_bake.merge_signage(merged, {"asphalt": [latest]})
        self.assertEqual(replaced["asphalt"], [legacy, custom, latest])
        self.assertEqual(replaced["_osmNoceAsphalt"], [latest])
        cleared = signage_bake.merge_signage(replaced, {})
        self.assertEqual(cleared, existing)
        self.assertEqual(signage_bake.merge_signage(cleared, {}), cleared)

    def test_additive_import_preserves_prior_locations_and_deduplicates_new_pieces(self):
        board = {"k": "sign", "sid": "priority.stop", "x": 1, "z": 2, "dir": 0, "oid": 7, "prov": "inferred"}
        cycle = {"k": "cycle", "p": [0, 0, 10, 0, 10, 2, 0, 2], "oid": 22, "prov": "inferred",
                 "sourceKind": signage_bake.CYCLE_CORRIDOR_SOURCE}
        second = {**cycle, "p": [10, 0, 25, 0, 25, 2, 10, 2]}
        asphalt = [[[0, 0, 10, 0, 10, 10]]]
        existing = {"signs": [board], "asphalt": asphalt, "_osmNoceAsphalt": asphalt}
        incoming = {"signs": [{**board, "x": 15}, {**board, "oid": 9, "z": 2.2},
                              {**board, "oid": 10, "x": 20}],
                    "cycleCorridors": [cycle, second, {**cycle, "oid": 23}],
                    "asphalt": [[[0, 0, 5, 0, 5, 5]]]}
        result = signage_bake.merge_signage(existing, incoming, preserve_existing=True)
        self.assertEqual(result["signs"], [board, incoming["signs"][-1]])
        self.assertEqual(result["cycleCorridors"], [cycle, second])
        self.assertEqual(result["asphalt"], asphalt)
        self.assertEqual(result["_osmNoceAsphalt"], asphalt)
        self.assertEqual(signage_bake.merge_signage(result, incoming, preserve_existing=True), result)
        self.assertEqual(signage_bake.merge_signage(result, {}, preserve_existing=True), result)
        old_meter = {"k": "meter", "oid": 1, "x": 10, "z": 10, "sourceKind": signage_bake.METER_SOURCE}
        new_meter = {**old_meter, "oid": 3, "x": 12}
        self.assertEqual(signage_bake.merge_meter_props(
            {"items": [old_meter]}, [{**old_meter, "x": 20}, {**old_meter, "oid": 2}, new_meter],
            preserve_existing=True), {"items": [old_meter, new_meter]})

    def test_reviewed_lots_and_scoped_updates_preserve_other_owners(self):
        noce = {"p": [1, 2], "oid": signage_bake.NOCE_SURFACE_LOT, "prov": "mapped",
                "fee": "yes", "access": "permissive"}
        ungheria = {"p": [3, 4], "oid": signage_bake.UNGHERIA_PAID_LOT, "prov": "mapped",
                    "fee": "yes", "access": "public", "basis": "comune-1463-2026"}
        custom = {**noce, "note": "keep"}
        part = [[[1, 2, 3, 4, 5, 6]]]
        existing = {"lots": [noce, custom, ungheria], "asphalt": [part], "_osmNoceAsphalt": [part]}
        changed = {**ungheria, "p": [5, 6]}
        result = signage_bake.merge_signage(existing, {"lots": [changed]}, lot_oid=signage_bake.UNGHERIA_PAID_LOT)
        self.assertEqual(result, {"lots": [noce, custom, changed], "asphalt": [part], "_osmNoceAsphalt": [part]})
        self.assertEqual(signage_bake.merge_signage(result, {"lots": [changed]},
                                                   lot_oid=signage_bake.UNGHERIA_PAID_LOT), result)
        updated = signage_bake.merge_signage(result, {"lots": [{**noce, "p": [9, 9]}], "asphalt": [part]},
                                             lot_oid=signage_bake.NOCE_SURFACE_LOT)
        self.assertEqual(updated["lots"], [custom, changed, {**noce, "p": [9, 9]}])
        self.assertEqual(updated["asphalt"], [part])

    def test_main_import_refuses_missing_reviewed_lots_before_writing(self):
        with tempfile.TemporaryDirectory() as folder:
            world = Path(folder)
            manifest = world / "manifest.json"
            original = '{"T":500,"tiles":{}}'
            manifest.write_text(original, encoding="utf-8")
            with patch.object(signage_bake, "scan_source"):
                with self.assertRaisesRegex(ValueError, "Reviewed OSM ways not found"):
                    signage_bake.census_and_bake(world / "missing.pbf", world, True)
            self.assertEqual(manifest.read_text(encoding="utf-8"), original)

    @unittest.skipUnless(importlib.util.find_spec("osmium"), "native OSM parser unavailable")
    def test_native_scan_keeps_untagged_relation_members(self):
        xml = """<?xml version="1.0"?>
<osm version="0.6">
  <node id="1" lat="38.1" lon="13.3"/>
  <node id="2" lat="38.101" lon="13.301"><tag k="highway" v="stop"/></node>
  <way id="3"><nd ref="1"/><nd ref="2"/></way>
  <relation id="4">
    <member type="way" ref="3" role="from"/>
    <member type="node" ref="1" role="via"/>
    <tag k="type" v="restriction"/>
  </relation>
</osm>"""
        captured = []
        sink = types.SimpleNamespace(
            node=lambda node: captured.append(("node", node.id)),
            way=lambda way, locate, referenced: captured.append(
                ("way", way.id, referenced, [locate(node.ref) for node in way.nodes])),
            relation=lambda oid, tags, members, locate: captured.append(
                ("relation", oid, members, locate(1))),
        )
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "fixture.osm"
            path.write_text(xml, encoding="utf-8")
            signage_bake.scan_source(path, sink)
        self.assertEqual(captured, [
            ("node", 2),
            ("way", 3, True, [props_parser.proj(38.1, 13.3), props_parser.proj(38.101, 13.301)]),
            ("relation", 4, [("w", 3), ("n", 1)], props_parser.proj(38.1, 13.3)),
        ])

    def test_scoped_bake_parses_real_speed_tags_without_guessing_values(self):
        mapped = signage_bake.physical_sign({"traffic_sign": "maxspeed;overtaking", "maxspeed": "30"})
        self.assertEqual((mapped["sid"], mapped["v"]), ("prohibition.speed-limit", 30))
        end = signage_bake.physical_sign({"traffic_sign": "IT:II.71[50]"})
        self.assertEqual((end["sid"], end["v"]), ("prohibition.end-speed-limit", 50))
        self.assertIsNone(signage_bake.physical_sign({"traffic_sign": "IT:II.71"}))
        self.assertEqual(signage_bake.direction("NW"), 315)
        self.assertIsNone(signage_bake.direction("forward"))
        self.assertEqual(signage_bake.tile_id((-0.1, 500), 500), "-1_1")

    def test_reviewed_lot_keeps_full_outline_and_clips_asphalt_to_tile(self):
        tags = {"amenity": "parking", "access": "permissive", "surface": "asphalt", "fee": "yes"}
        points = [(-8, -15), (10, -15), (10, 5), (-8, 5), (-8, -15)]
        records = signage_bake.reviewed_lot(tags, points, 500)
        self.assertEqual(len(records), 4)
        self.assertEqual(sum(len(tile.get("lots", ())) for tile in records.values()), 1)
        self.assertEqual(records["0_-1"]["lots"][0]["access"], "permissive")
        for key, value in records.items():
            ix, iz = map(int, key.split("_"))
            ring = value["asphalt"][0][0]
            self.assertTrue(all(ix * 500 <= x <= (ix + 1) * 500 for x in ring[::2]))
            self.assertTrue(all(iz * 500 <= z <= (iz + 1) * 500 for z in ring[1::2]))
        self.assertEqual(signage_bake.reviewed_lot({**tags, "fee": "no"}, points, 500), {})

    def test_priority_nodes_keep_osm_id_direction_and_mapped_provenance(self):
        stop = node(101, {"highway": "stop", "direction": "90"})
        give_way = node(102, {"highway": "give_way", "direction": "forward"})
        explicit_stop = node(103, {"highway": "stop", "traffic_sign": "IT:II.37", "direction": "90"})

        stop_item = props_parser.node_item(stop)
        give_way_item = props_parser.node_item(give_way)
        explicit_stop_item = props_parser.node_item(explicit_stop)
        self.assertEqual((stop_item["k"], stop_item["sid"]), ("sign", "priority.stop"))
        self.assertEqual((give_way_item["k"], give_way_item["sid"]), ("sign", "priority.give-way"))
        self.assertEqual(stop_item["oid"], 101)
        self.assertEqual(stop_item["dir"], "90")
        self.assertEqual(stop_item["prov"], "mapped")
        self.assertEqual(stop_item["tag"], "highway=stop")
        self.assertEqual(explicit_stop_item["tag"], "traffic_sign=IT:II.37", "an explicit board tag takes precedence over its control-node tag")
        self.assertNotIn("road", stop_item, "a sign's road association must not be inferred")

    def test_common_italian_traffic_sign_values(self):
        cases = [
            ("IT:II.37", "priority.stop", None),
            ("IT:II.36", "priority.give-way", None),
            ("IT:47", "prohibition.no-entry", None),
            ("IT:II.46", "prohibition.no-vehicles", None),
            ("IT:II.48", "prohibition.no-overtaking", None),
            ("IT:II.71", "prohibition.end-speed-limit", None),
            ("IT:limit_30", "prohibition.speed-limit", 30),
            ("IT:50", "prohibition.speed-limit", 50),
            ("IT:no_stopping", "prohibition.no-stopping", None),
            ("IT:no_parking", "prohibition.no-parking", None),
            ("IT:turn_left", "mandatory.left", None),
            ("IT:pedestrian_crossing", "warning.pedestrian-crossing", None),
            ("IT:parking", "information.parking", None),
            ("IT:bus_stop", "information.bus-stop", None),
        ]
        for value, sid, speed in cases:
            with self.subTest(value=value):
                result = props_parser.node_item(node(200, {"traffic_sign": value, "direction": "180"}))
                self.assertEqual(result["sid"], sid)
                self.assertEqual(result["prov"], "mapped")
                self.assertEqual(result["tag"], f"traffic_sign={value}")
                if speed is not None:
                    self.assertEqual(result["v"], speed)
                else:
                    self.assertNotIn("v", result)

    def test_incomplete_or_unrecognized_tags_are_ignored(self):
        self.assertIsNone(props_parser.sign_data({}))
        self.assertIsNone(props_parser.sign_data({"traffic_sign": "IT:unknown"}))
        self.assertIsNone(props_parser.node_item(node(301, {"traffic_sign": "IT:unknown"})))
        self.assertIsNone(props_parser.node_item(node(302, {"highway": "stop"}, lat=None)))
        self.assertIsNone(props_parser.node_item(node(304, {"traffic_sign": "IT:II.51"})), "figure II.51 is not an end-speed-limit sign")
        self.assertIsNone(props_parser.node_item({"type": "node", "lat": 0, "lon": 0, "tags": {"highway": "stop"}}))
        self.assertEqual(props_parser.node_item(node(303, {"highway": "stop", "traffic_sign": "IT:unknown"}))["sid"], "priority.stop")

    def test_tile_and_props_data_parsers_share_schema_and_deduplicate_ids(self):
        stop = node(401, {"highway": "stop", "direction": "90"})
        duplicate = dict(stop)
        duplicate["tags"] = dict(stop["tags"])
        sign = node(402, {"traffic_sign": "IT:limit_50", "direction": "270"})
        other = node(403, {"highway": "traffic_signals"})
        with tempfile.TemporaryDirectory() as folder:
            first = os.path.join(folder, "props-a.json")
            second = os.path.join(folder, "props-b.json")
            with open(first, "w", encoding="utf-8") as handle:
                json.dump({"elements": [stop, sign]}, handle)
            with open(second, "w", encoding="utf-8") as handle:
                json.dump({"elements": [duplicate, other]}, handle)
            tile_items, _ = tile_parser.parse_props([first, second])

        expected = [props_parser.node_item(stop), props_parser.node_item(sign), props_parser.node_item(other)]
        self.assertEqual(tile_items, expected)
        self.assertEqual(list(props_parser.node_items([stop, duplicate, sign, other])), expected)
        self.assertEqual([item["oid"] for item in tile_items if item["k"] == "sign"], [401, 402])
        self.assertEqual([item["sid"] for item in tile_items if item["k"] == "sign"], ["priority.stop", "prohibition.speed-limit"])
        self.assertEqual(tile_items[1]["v"], 50)

    def test_queries_and_pbf_filter_include_physical_sign_nodes(self):
        query = tile_parser.query_for("props", (38.1, 13.3, 38.2, 13.4))
        self.assertIn('traffic_signals|stop|give_way', query)
        self.assertIn('node["traffic_sign"~"^IT:"]', query)
        self.assertTrue(tile_parser._node_is_prop({"highway": "stop"}))
        self.assertTrue(tile_parser._node_is_prop({"highway": "give_way"}))
        self.assertTrue(tile_parser._node_is_prop({"traffic_sign": "IT:50"}))
        self.assertFalse(tile_parser._node_is_prop({"traffic_sign": "IT:unknown"}))


if __name__ == "__main__":
    unittest.main()
