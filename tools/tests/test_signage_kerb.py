"""Curb allocations remain bounded by documented quotas and safe geometry."""
from collections import Counter, defaultdict
from copy import deepcopy
import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import signage_kerb as kerb


def row(**changes):
    return {**{"street": "Far Road", "start": "Start", "end": "End",
               "left": 0, "right": 3, "leftOrientation": None,
               "rightOrientation": "parallel", "carriageway": None,
               "fee": "yes", "source": "order"}, **changes}


class Area:
    size = 100

    def __init__(self, _world=None):
        self.keys = {"10_10": {}, "10_9": {}, "20_20": {}}
        self.manifest = {"tiles": self.keys}
        self.data = {
            "10_10": {"roads": [
                {"n": "Far Road", "k": "residential", "w": 12, "p": [1000, 1000, 1090, 1000]},
                {"n": "Start", "k": "residential", "p": [1000, 990, 1000, 1010]},
                {"n": "End", "k": "residential", "p": [1090, 990, 1090, 1010]},
            ], "props": {"items": [{"k": "tree", "x": 1050, "z": 1004}]},
                "signage": {"lots": [{"p": [1010, 1010, 1012, 1010, 1012, 1012, 1010, 1012]}],
                            "bays": [{"p": [1020, 1010, 1022, 1010, 1022, 1012, 1020, 1012]}]}},
            "20_20": {"signage": {"bays": [{"sourceKind": kerb.SOURCE_KIND, "street": "Other Road",
                                            "side": "right", "p": [2001, 2001, 2003, 2001,
                                                                    2003, 2003, 2001, 2003]}]}},
        }

    def tile(self, key):
        return self.data.get(key, {})

    def asphalt(self, x, z):
        return abs(z - 1000) <= 6

    def building(self, x, z):
        return False

    def footprint_conflict(self, polygon):
        return None


class Network:
    reviewed_lots = []

    def at_junction(self, *args):
        return False

    def curb_search_limit(self, point, tx, tz, nx, nz, limit):
        return limit

    def obstructed(self, point):
        return False

    def footprint_conflict(self, polygon):
        return None


class MemoryPath:
    def __init__(self, path="", files=None):
        self.path = path
        self.files = {} if files is None else files

    def __truediv__(self, part):
        return MemoryPath(self.path + "/" + part, self.files)

    def with_suffix(self, suffix):
        return MemoryPath(self.path + suffix, self.files)

    def write_bytes(self, payload):
        self.files[self.path] = payload

    def write_text(self, payload, encoding):
        self.files[self.path] = payload.encode(encoding)

    def replace(self, target):
        self.files[target.path] = self.files.pop(self.path)


class KerbTests(unittest.TestCase):
    def test_network_indexes_all_tiles_and_dry_run_detects_far_changes(self):
        area = Area()
        network = kerb.StreetNetwork(area, {"far road", "start", "end"})
        self.assertTrue(network.named["far road"])
        self.assertTrue(network.obstructed((1050, 1004)))
        self.assertEqual(len(network.reviewed_lots), 1)
        self.assertEqual(len(network.original_bays), 2)
        with patch.object(kerb, "TileArea", return_value=area):
            report = kerb.bake([row()], None)
        self.assertEqual(report["accepted"], 3)
        self.assertIn("10_10", report["changed_tiles"])
        self.assertNotIn("20_20", report["changed_tiles"])
        self.assertEqual(area.tile("20_20")["signage"]["bays"][0]["sourceKind"], kerb.SOURCE_KIND)

    def test_quotas_routes_and_incomplete_rows_are_separate(self):
        rows = [row(right=3), row(street="Missing", right=4),
                row(street="Via della Libertà", right=5),
                row(right=6, rightOrientation=None, end="Alternate"), row(right=7, fee=None, end="Else"),
                row(right=None, left=2, leftOrientation="parallel"),
                row(right=8, start=None)]
        reports = []
        for item in rows:
            with patch.object(kerb, "TileArea", return_value=Area()):
                reports.append(kerb.bake([item], None))
        self.assertEqual(tuple(sum(report[key] for report in reports) for key in
                               ("documented", "accepted", "unplaced", "unknown_quotas")), (35, 3, 32, 1))
        sides = [report["allocations"][0]["sides"] for report in reports]
        self.assertEqual(sides[0]["right"]["route_status"], "resolved")
        self.assertEqual(sides[1]["right"]["route_status"], "unresolved")
        self.assertEqual(sides[1]["right"]["route_reason"], "no eligible named carriageway")
        self.assertEqual(sides[2]["right"]["route_reason"], "ambiguous carriageway")
        self.assertEqual(sides[3]["right"]["route_status"], "not_attempted")
        self.assertEqual(sides[4]["right"]["candidate_rejections"], {})
        self.assertIsNone(sides[5]["right"]["documented"])
        self.assertIsNone(sides[5]["right"]["unplaced"])
        self.assertEqual(sides[5]["left"]["unplaced"], 2)
        self.assertEqual(sides[6]["right"]["route_reason"], "missing or invalid start")

    def test_geometry_provenance_and_overlap(self):
        route = [((1000, 1000), (1090, 1000), {"w": 12})]
        occupied, rejects = defaultdict(list), Counter()
        bays = kerb.route_bays(row(), "right", route, Area(), Network(), occupied, rejects)
        self.assertEqual(len(bays), 3)
        for key, bay in bays:
            self.assertEqual((bay["fee"], bay["feeProv"], bay["prov"]), ("yes", "documented", "inferred"))
            self.assertEqual(key, "10_10")
            polygon = kerb.points(bay["p"])
            self.assertTrue(all(Area().asphalt(*p) for p in polygon))
        self.assertFalse(kerb.overlap(kerb.points(bays[0][1]["p"]), kerb.points(bays[1][1]["p"])))
        rejects = Counter()
        kerb.route_bays(row(), "right", route, Area(), Network(), occupied, rejects)
        self.assertGreater(rejects["overlap with another bay"], 0)

    def test_geometry_rejections_are_events_not_unplaced_quota(self):
        route = [((1000, 1000), (1030, 1000), {"w": 12})]
        for kind in ("missing tile", "street obstacle", "footprint off asphalt",
                     "footprint intersects building", "footprint intersects obstacle"):
            area, network = Area(), Network()
            if kind == "missing tile":
                area.keys = {}
            elif kind == "street obstacle":
                network.obstructed = lambda point: True
            elif kind == "footprint off asphalt":
                original = area.asphalt
                area.asphalt = lambda x, z: original(x, z) and not (x < 1007 and z > 1003.5)
            elif kind == "footprint intersects building":
                area.building = lambda x, z: True
            else:
                network.obstructed = lambda point: point[0] < 1007
            rejects = Counter()
            kerb.route_bays(row(right=1), "right", route, area, network, defaultdict(list), rejects)
            self.assertGreater(rejects[kind], 0, kind)

    def test_junction_clearance_and_road_depth_prevent_placement(self):
        route = [((1000, 1000), (1030, 1000), {"w": 12})]
        network = Network()
        network.at_junction = lambda *args: True
        rejects = Counter()
        self.assertEqual(kerb.route_bays(row(right=1), "right", route, Area(), network,
                                         defaultdict(list), rejects), [])
        self.assertGreater(rejects["junction clearance"], 0)
        network.at_junction = lambda *args: False
        network.curb_search_limit = lambda *args: 2
        rejects = Counter()
        self.assertEqual(kerb.route_bays(row(right=1), "right", route, Area(), network,
                                         defaultdict(list), rejects), [])
        self.assertGreater(rejects["outer asphalt edge not resolved"], 0)

    def test_reserved_corridor_and_lot_clearance_use_entire_bay(self):
        area = Area()
        tile = area.data["10_10"]
        polygon = [(1010, 1002), (1015, 1002), (1015, 1004), (1010, 1004)]
        corner = [1014, 1003.8, 1020, 1003.8, 1020, 1006, 1014, 1006]
        for field, kind in (("busCorridors", "bus"), ("cycleCorridors", "cycle"), ("lots", "lot")):
            with self.subTest(field=field):
                tile["signage"][field] = [{"p": corner}]
                network = kerb.StreetNetwork(area, set())
                reason = "mapped parking lot already owns footprint" if kind == "lot" else (
                    f"footprint intersects {kind} corridor")
                self.assertEqual(network.footprint_conflict(polygon), reason)
                tile["signage"].pop(field)
        tile["roads"].append({"k": "cycleway", "w": 2, "p": [1010, 1004.5, 1015, 1004.5]})
        self.assertEqual(kerb.StreetNetwork(area, set()).footprint_conflict(polygon),
                         "footprint intersects cycle corridor")
        tile["roads"].pop()
        network = kerb.StreetNetwork(area, set(), [{"id": 123, "p": [1014, 1005, 1014, 1009]}])
        self.assertEqual(network.footprint_conflict(polygon), "footprint intersects driveway access")

    def test_equal_parallel_carriageways_require_geometry_to_disambiguate(self):
        area = Area()
        roads = area.data["10_10"]["roads"]
        roads.append({**roads[0], "p": [1000, 1005, 1090, 1005]})
        network = kerb.StreetNetwork(area, {"far road", "start", "end"})
        self.assertEqual(network.route(row(), None), (None, "more than one carriageway matches endpoints"))
        item = row(startPoint=[1000, 1000], endPoint=[1090, 1000])
        route, error = network.route(item, None)
        self.assertIsNone(error)
        self.assertEqual(route[0][0], (1000, 1000))

    def test_two_way_travel_clearance_and_source_side(self):
        area, network = Area(), Network()
        area.asphalt = lambda x, z: abs(z - 1000) <= 3.2
        route = [((1000, 1000), (1030, 1000), {"w": 6})]
        rejects = Counter()
        self.assertEqual(kerb.route_bays(row(), "right", route, area, network, defaultdict(list), rejects), [])
        self.assertGreater(rejects["insufficient travel space"], 0)
        route[0][2]["o"] = -1
        bays = kerb.route_bays(row(), "right", route, area, network, defaultdict(list), Counter())
        self.assertTrue(bays)
        # A reversed OSM way direction affects width requirements, not the
        # right-hand side of the allocation as read from its ordered endpoints.
        self.assertTrue(all(z > 1000 for _, bay in bays for z in bay["p"][1::2]))

    def test_resolved_civic_anchor_and_explicit_hold_reason(self):
        area = Area()
        item = row(start="Civic 11", startPoint=[1015, 1001], end="Spelling", mapEnd="End")
        with patch.object(kerb, "TileArea", return_value=area):
            report = kerb.bake([item], None)
            held = kerb.bake([{**item, "holdReason": "Uncertain frontage", "officialCount": 3}], None)
            invalid = kerb.bake([{**item, "startPoint": [1015, True]}], None)
        side = report["allocations"][0]["sides"]["right"]
        self.assertEqual(side["accepted"], 3)
        self.assertAlmostEqual(side["route_midpoint"][0], 1052.5, delta=2)
        self.assertEqual(held["allocations"][0]["official_unplaced"], 3)
        self.assertEqual(held["allocations"][0]["sides"]["right"]["route_reason"], "Uncertain frontage")
        self.assertEqual(invalid["allocations"][0]["sides"]["right"]["route_reason"],
                         "missing or invalid startPoint")

    def test_explicit_traffic_side_requires_consistent_one_way(self):
        area = Area()
        item = row(sideReference="traffic")
        with patch.object(kerb, "TileArea", return_value=area):
            unknown = kerb.bake([item], None)
            self.assertEqual(unknown["added"], 0)
            road = area.data["10_10"]["roads"][0]
            road["o"] = -1
            selected = kerb.StreetNetwork(area, {"far road", "start", "end"})
            route, _ = selected.route(item, None)
            oriented = kerb.orient_traffic_route(route)
            self.assertGreater(oriented[0][0][0], oriented[-1][1][0])
            output = kerb.route_bays(item, "right", oriented, area, selected, defaultdict(list), Counter())
            self.assertTrue(output)
            self.assertTrue(all(z < 1000 for _, bay in output for z in bay["p"][1::2]))

    def test_surface_index_preserves_ray_boundary_rules(self):
        flat = [-20, -45, 80, -45, 17, 15, 54, 60, -20, 50]
        ring = kerb.SurfaceRing(flat)
        for x in range(-30, 85):
            for z in range(-50, 70):
                self.assertEqual(ring.contains(x, z), kerb.enclosing(flat, x, z), (x, z))

    def test_legacy_replay_attributes_unique_bay_without_rewriting(self):
        area, world = Area(), MemoryPath()
        item = row(right=2)
        network = kerb.StreetNetwork(area, {"far road", "start", "end"})
        route, _ = network.route(item, None)
        [_, old_bay], *_ = kerb.route_bays(item, "right", route, area, network, defaultdict(list), Counter())
        old_bay.pop("feeProv")
        area.data["10_10"]["signage"]["bays"].append(old_bay)
        with patch.object(kerb, "TileArea", return_value=area):
            report = kerb.bake([item], world, write=True)
            repeated = kerb.bake([item], world, write=True)
        self.assertEqual(report["attributed_legacy"], 1)
        self.assertEqual(report["allocations"][0]["sides"]["right"]["matched_legacy"], 1)
        self.assertEqual(report["added"], 1)
        self.assertEqual(repeated["changed_tiles"], [])
        self.assertIn(old_bay, area.data["10_10"]["signage"]["bays"])
        self.assertNotIn("allocation", old_bay)

    def test_surface_excludes_raised_areas_and_buildings(self):
        area = kerb.TileArea.__new__(kerb.TileArea)
        area.size, area.keys = 100, {"0_0": {}}
        area.tile = lambda key: {"streets": {
            "asphalt": [[[0, 0, 20, 0, 20, 20, 0, 20]]],
            "raised": [[[5, 5, 10, 5, 10, 10, 5, 10]]]},
            "buildings": [{"p": [12, 12, 16, 12, 16, 16, 12, 16]}]} if key == "0_0" else {}
        self.assertTrue(area.asphalt(2, 2))
        self.assertFalse(area.asphalt(7, 7))
        self.assertFalse(area.asphalt(25, 25))
        self.assertTrue(area.building(14, 14))
        self.assertFalse(area.building(2, 2))
        self.assertEqual(area.footprint_conflict(((11, 11), (17, 11), (17, 17), (11, 17))),
                         "footprint intersects building")
        self.assertEqual(area.footprint_conflict(((4, 4), (11, 4), (11, 11), (4, 11))),
                         "footprint intersects non-parking surface")
        self.assertIsNone(area.footprint_conflict(((1, 1), (4, 1), (4, 3), (1, 3))))

    def test_invalid_counts_and_orientation_do_not_guess(self):
        with patch.object(kerb, "TileArea", return_value=Area()):
            report = kerb.bake([row(right=-1), row(right=True), row(right=2, rightOrientation=[]),
                                row(street=[], right=1)], None)
        self.assertEqual((report["documented"], report["accepted"], report["unplaced"],
                          report["unknown_quotas"]), (3, 0, 3, 2))
        side = report["allocations"][2]["sides"]["right"]
        self.assertEqual(side["route_status"], "not_attempted")
        self.assertEqual(side["candidate_rejections"], {})
        self.assertEqual(report["allocations"][3]["sides"]["right"]["route_reason"],
                         "missing or invalid street")

    def test_subset_merge_and_repeat_preserve_existing_bays(self):
        area, world = Area(), MemoryPath()
        original = deepcopy(area.data)
        with patch.object(kerb, "TileArea", return_value=area):
            first = kerb.bake([row()], world, write=True)
            second = kerb.bake([row()], world, write=True)
        self.assertEqual((first["preserved_existing"], first["added"]), (1, 3))
        self.assertEqual((second["preserved_existing"], second["added"]), (4, 0))
        self.assertEqual(second["changed_tiles"], [])
        self.assertEqual(second["accepted"], 3)
        self.assertEqual(second["allocations"][0]["sides"]["right"]["matched_existing"], 3)
        self.assertEqual(area.data["20_20"], original["20_20"])
        stored = json.loads(world.files["/tiles/10_10.json"])
        self.assertEqual(stored["signage"]["bays"][:1], original["10_10"]["signage"]["bays"])
        self.assertEqual(stored["signage"]["bays"][-1]["allocation"], kerb.allocation_id(row(), "right"))

    def test_legacy_ambiguous_and_invalid_records_are_preserved(self):
        area = Area()
        old = {"sourceKind": kerb.SOURCE_KIND, "street": "Far Road", "side": "right",
               "p": [1020, 1002, 1025, 1002, 1025, 1004, 1020, 1004]}
        area.data["10_10"]["signage"]["bays"].append(old)
        original = deepcopy(area.data)
        with patch.object(kerb, "TileArea", return_value=area):
            report = kerb.bake([row(), row(street="Via della Libertà")], MemoryPath(), write=True)
        self.assertEqual(area.data, original)
        self.assertEqual((report["preserved_existing"], report["preserved_legacy"], report["added"]), (2, 2, 0))
        self.assertEqual(report["changed_tiles"], [])
        self.assertEqual(report["allocations"][0]["sides"]["right"]["route_reason"],
                         "legacy bays cannot be attributed to an allocation")
        self.assertEqual(report["allocations"][1]["sides"]["right"]["route_reason"], "ambiguous carriageway")
        old["p"] = []
        with patch.object(kerb, "TileArea", return_value=area):
            report = kerb.bake([row()], MemoryPath())
        self.assertEqual(report["invalid_bay_footprints"], 1)
        self.assertEqual(report["allocations"][0]["sides"]["right"]["route_reason"],
                         "existing bay has invalid footprint")

    def test_identified_non_regression_and_conflicts(self):
        area, world = Area(), MemoryPath()
        with patch.object(kerb, "TileArea", return_value=area):
            kerb.bake([row()], world, write=True)
            before = deepcopy(area.data)
            reduced = kerb.bake([row(right=1)], world, write=True)
            conflict = kerb.bake([row(fee="no")], world, write=True)
            duplicate = kerb.bake([row(), row()], world, write=True)
        self.assertEqual(area.data, before)
        side = reduced["allocations"][0]["sides"]["right"]
        self.assertEqual((side["matched_existing"], side["accepted"], side["unplaced"]), (3, 1, 0))
        self.assertEqual(conflict["allocations"][0]["sides"]["right"]["route_reason"],
                         "existing allocation metadata conflicts")
        self.assertTrue(all(a["sides"]["right"]["route_reason"] == "duplicate allocation identity"
                            for a in duplicate["allocations"]))

    def test_partial_allocation_is_idempotent_and_can_fill_increased_quota(self):
        area, world = Area(), MemoryPath()
        with patch.object(kerb, "TileArea", return_value=area):
            first = kerb.bake([row(right=2)], world, write=True)
            expanded = kerb.bake([row(right=4)], world, write=True)
            full = kerb.bake([row(right=100)], world, write=True)
            repeated = kerb.bake([row(right=100)], world, write=True)
        self.assertEqual((first["added"], expanded["added"]), (2, 2))
        self.assertGreater(full["unplaced"], 0)
        self.assertEqual(repeated["added"], 0)
        self.assertEqual(repeated["accepted"], full["accepted"])
        self.assertEqual(repeated["changed_tiles"], [])

    def test_invalid_allocation_identity_is_never_used_to_guess(self):
        area = Area()
        bay = area.data["20_20"]["signage"]["bays"][0]
        bay["allocation"] = {"street": "far road", "side": "right"}
        with patch.object(kerb, "TileArea", return_value=area):
            report = kerb.bake([row()], MemoryPath())
        self.assertEqual(report["added"], 0)
        self.assertEqual(report["allocations"][0]["sides"]["right"]["route_reason"],
                         "legacy bays cannot be attributed to an allocation")

    def test_incomplete_neighboring_row_blocks_speculative_additions(self):
        rows = [row(), row(start=None, right=2)]
        with patch.object(kerb, "TileArea", return_value=Area()):
            report = kerb.bake(rows, MemoryPath())
        self.assertEqual(report["added"], 0)
        self.assertEqual(report["allocations"][0]["sides"]["right"]["route_reason"],
                         "another row has ambiguous allocation identity")

    def test_thin_overlap_is_not_accepted(self):
        first = [(0, 0), (5, 0), (5, 2), (0, 2)]
        self.assertTrue(kerb.overlap(first, [(4.99, 0), (10, 0), (10, 2), (4.99, 2)]))
        self.assertFalse(kerb.overlap(first, [(5, 0), (10, 0), (10, 2), (5, 2)]))

    def test_existing_large_polygon_blocks_overlaps(self):
        area, world = Area(), MemoryPath()
        polygon = [980, 999, 1017, 999, 1017, 1010, 980, 1010]
        area.data["10_10"]["signage"]["bays"].append(
            {"sourceKind": kerb.SOURCE_KIND, "street": "Other Road", "side": "right", "p": polygon})
        with patch.object(kerb, "TileArea", return_value=area):
            report = kerb.bake([row()], world, write=True)
        self.assertEqual(report["added"], 3)
        self.assertGreater(report["allocations"][0]["sides"]["right"]["candidate_rejections"]
                           ["overlap with another bay"], 0)
        new = [bay for bay in area.data["10_10"]["signage"]["bays"] if "allocation" in bay]
        self.assertTrue(all(not kerb.overlap(kerb.points(polygon), kerb.points(bay["p"])) for bay in new))


if __name__ == "__main__":
    unittest.main()
