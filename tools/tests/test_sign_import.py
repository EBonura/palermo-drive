"""Synthetic parser checks for OSM road-sign import; no real OSM data or network access."""
import json
import os
import sys
import tempfile
import types
import unittest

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
