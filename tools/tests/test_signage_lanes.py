"""Directional lane labels preserve the tagged side and traffic direction."""
import sys
from pathlib import Path
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from signage_lanes import way_cycle_corridors, way_lane_marks


POINTS = [(0, 0), (0, 50)]


class LaneMarks(unittest.TestCase):
    def marks(self, **tags):
        return way_lane_marks({"highway": "secondary", **tags}, POINTS)

    def test_forward_oneway_lane_order_and_right_side(self):
        records = self.marks(oneway="yes", lanes="2", **{
            "turn:lanes": "left;through|right", "bus:lanes": "yes|designated",
            "cycleway:right": "lane"})
        arrows = [r for r in records if r["k"] == "arrow"]
        self.assertEqual([(r["x"], r["z"], r["dz"]) for r in arrows],
                         [(1.6, 40, 1), (-1.6, 40, 1)])
        self.assertEqual([r["turns"] for r in arrows], [["left", "straight"], ["right"]])
        bus, cycle = records[2:]
        self.assertEqual((bus["k"], bus["x"], bus["dz"]), ("bus", -1.6, 1))
        self.assertEqual((cycle["k"], cycle["x"], cycle["dz"]), ("cycle", -2.45, 1))
        self.assertTrue(all(r["prov"] == "inferred" for r in records))

    def test_reverse_oneway_lane_order_and_way_sides(self):
        records = self.marks(oneway="-1", lanes="2", **{
            "turn:lanes:backward": "left|right", "bus:lanes:backward": "designated|yes",
            "cycleway:right": "lane"})
        self.assertEqual([(r["k"], r["x"], r["z"], r["dz"]) for r in records],
                         [("arrow", -1.6, 10, -1), ("arrow", 1.6, 10, -1),
                          ("bus", -1.6, 25, -1), ("cycle", -2.45, 17.5, -1)])
        records = self.marks(oneway="-1", lanes="2", **{"turn:lanes": "left|right"})
        self.assertEqual([(r["x"], r["dz"]) for r in records], [(-1.6, -1), (1.6, -1)])

    def test_two_way_directional_lane_order_and_asymmetric_split(self):
        records = self.marks(lanes="5", **{
            "lanes:forward": "3", "lanes:backward": "2",
            "turn:lanes:forward": "left|through|right",
            "turn:lanes:backward": "left|right",
            "bus:lanes:forward": "yes|yes|designated",
            "bus:lanes:backward": "yes|designated"})
        arrows = [r for r in records if r["k"] == "arrow"]
        self.assertEqual([(r["x"], r["dz"]) for r in arrows],
                         [(0, 1), (-3.2, 1), (-6.4, 1), (3.2, -1), (6.4, -1)])
        self.assertEqual([(r["x"], r["dz"]) for r in records if r["k"] == "bus"],
                         [(-6.4, 1), (6.4, -1)])

    def test_two_way_inferred_even_split_and_psv(self):
        records = self.marks(lanes="4", **{"psv:lanes:backward": "yes|designated",
                                           "turn:lanes:forward": "through|right"})
        self.assertEqual([(r["k"], r["x"], r["dz"]) for r in records],
                         [("arrow", -1.6, 1), ("arrow", -4.8, 1), ("bus", 4.8, -1)])

    def test_right_lanes_in_both_directions(self):
        records = self.marks(lanes="2", **{
            "bus:lanes:forward": "designated", "bus:lanes:backward": "designated"})
        self.assertEqual([(r["x"], r["dz"]) for r in records], [(-1.6, 1), (1.6, -1)])

    def test_right_side_of_eastbound_way(self):
        tags = {"highway": "secondary", "oneway": "yes", "lanes": "2", "busway:right": "lane"}
        records = way_lane_marks(tags, [(0, 0), (50, 0)])
        self.assertEqual([(r["x"], r["z"], r["dx"], r["dz"]) for r in records],
                         [(25, 1.6, 1, 0)])

    def test_opposite_busway_forward_and_reverse(self):
        for oneway, x, dz in (("yes", 1.6, -1), ("-1", -1.6, 1)):
            with self.subTest(oneway=oneway):
                records = self.marks(oneway=oneway, lanes="2", busway="opposite_lane")
                self.assertEqual([(r["k"], r["x"], r["dz"]) for r in records], [("bus", x, dz)])

    def test_directional_bus_contraflow_with_explicit_lane_counts(self):
        records = self.marks(oneway="yes", lanes="3", **{
            "lanes:forward": "2", "lanes:backward": "1",
            "bus:lanes:backward": "designated", "bus:lanes:forward": "yes|designated"})
        self.assertEqual([(r["x"], r["dz"]) for r in records if r["k"] == "bus"],
                         [(-3.2, 1), (3.2, -1)])

    def test_way_reversal_preserves_physical_contraflow(self):
        forward = {"highway": "secondary", "lanes": "2", "oneway": "yes",
                   "busway:left": "opposite_lane"}
        reverse = {"highway": "secondary", "lanes": "2", "oneway": "-1",
                   "busway:right": "opposite_lane"}
        forward_marks = way_lane_marks(forward, POINTS)
        self.assertEqual([(r["x"], r["dz"]) for r in forward_marks], [(1.6, -1)])
        self.assertEqual(forward_marks, way_lane_marks(reverse, POINTS[::-1]))

    def test_side_busway_and_shared_bicycle(self):
        records = self.marks(lanes="2", **{"busway:left": "lane", "busway:right": "lane",
                                          "cycleway:right": "share_busway"})
        self.assertEqual([(r["k"], r["x"], r["dz"]) for r in records],
                         [("bus", 1.6, -1), ("bus", -1.6, 1), ("cycle", -1.6, 1)])
        records = self.marks(oneway="yes", lanes="2", **{
            "busway:left": "opposite_lane", "cycleway:left": "share_busway",
            "cycleway:left:oneway": "-1", "oneway:bicycle": "no"})
        self.assertEqual([(r["k"], r["x"], r["dz"]) for r in records],
                         [("bus", 1.6, -1), ("cycle", 1.6, -1)])

    def test_bicycle_direction_explicit_and_ambiguous(self):
        tags = {"oneway": "yes", "lanes": "2", "cycleway:right": "lane"}
        self.assertEqual(self.marks(**{**tags, "oneway:bicycle": "no"}), [])
        records = self.marks(**{**tags, "oneway:bicycle": "no", "cycleway:right:oneway": "-1"})
        self.assertEqual([(r["x"], r["dz"]) for r in records], [(-2.45, -1)])
        records = self.marks(oneway="yes", lanes="2", **{"cycleway:right": "share_busway"})
        self.assertEqual([(r["k"], r["x"], r["dz"]) for r in records],
                         [("bus", -1.6, 1), ("cycle", -1.6, 1)])
        records = self.marks(oneway="yes", lanes="2", **{
            "cycleway:right": "share_busway", "oneway:bicycle": "no"})
        self.assertEqual([(r["k"], r["x"]) for r in records], [("bus", -1.6)])
        self.assertEqual([r["k"] for r in self.marks(oneway="yes", lanes="2", **{
            "busway:left": "opposite_lane", "cycleway:left": "share_busway"})], ["bus"])

    def test_explicit_cycle_corridors_cover_entire_lanes_and_separate_ways(self):
        tags = {"highway": "secondary", "oneway": "yes", "lanes": "2",
                "cycleway:right": "lane", "cycleway:right:width": "1.25", "oneway:bicycle": "no"}
        self.assertEqual(way_lane_marks(tags, POINTS), [])
        self.assertEqual(way_cycle_corridors(tags, POINTS), [
            {"k": "cycle", "p": [-3.2, 0, -3.2, 50, -1.95, 50, -1.95, 0], "prov": "inferred"}
        ])
        self.assertEqual(way_cycle_corridors({**tags, "cycleway:right": "share_busway"}, POINTS), [])
        self.assertEqual(way_cycle_corridors({**tags, "cycleway:right": "track"}, POINTS), [])
        self.assertEqual(way_cycle_corridors({**tags, "cycleway:right:width": "30"}, POINTS), [])
        separate = {"highway": "cycleway", "width": "2.5"}
        self.assertEqual(way_cycle_corridors(separate, POINTS)[0]["p"],
                         [-1.25, 0, -1.25, 50, 1.25, 50, 1.25, 0])
        self.assertEqual(way_cycle_corridors({**separate, "layer": "1"}, POINTS), [])

    def test_generic_cycle_lane_and_contraflow_respect_way_direction(self):
        for oneway, x, dz in (("yes", -2.45, 1), ("-1", 2.45, -1)):
            self.assertEqual([(r["x"], r["dz"]) for r in self.marks(oneway=oneway, lanes="2", cycleway="lane")],
                             [(x, dz)])
            self.assertEqual([(r["x"], r["dz"]) for r in self.marks(
                oneway=oneway, lanes="2", cycleway="opposite_lane")], [(-x, -dz)])

    def test_count_only_and_access_yes_do_not_identify_bus_lane(self):
        for tags in ({"lanes:bus": "1"}, {"lanes:bus:forward": "1"},
                     {"bus:lanes": "yes|yes"}, {"psv:lanes": "yes|yes"},
                     {"busway": "lane"}):
            with self.subTest(tags=tags):
                self.assertEqual(self.marks(oneway="yes", lanes="2", **tags), [])
        self.assertEqual(self.marks(oneway="yes", lanes="2", **{
            "lanes:bus": "1", "bus:lanes": "yes|designated"})[0]["x"], -1.6)

    def test_ambiguous_or_unsupported_layouts(self):
        for tags in (
            {"lanes": "3", "turn:lanes:forward": "left|right"},
            {"lanes": "3", "lanes:forward": "2", "lanes:backward": "2", "busway:right": "lane"},
            {"lanes": "3", "lanes:both_ways": "1", "busway:right": "lane"},
            {"lanes": "2", "oneway": "reversible", "busway:right": "lane"},
            {"lanes": "2", "driving_side": "left", "busway:right": "lane"},
            {"lanes": "2", "busway": "opposite_lane"},
            {"lanes": "2", "lanes:backward": "2", "busway:left": "lane"},
            {"lanes": "2", "oneway": "yes", "busway:right": "opposite_lane"},
            {"lanes": "2", "oneway": "yes", "turn:lanes": "left|right|through"},
            {"lanes": "2", "oneway": "yes", "turn:lanes": "through;slight_right|none"},
            {"lanes": "2", "oneway": "yes", "bus:lanes": "designated"},
        ):
            with self.subTest(tags=tags):
                self.assertEqual(self.marks(**tags), [])

    def test_via_dante_tag_combination_without_positional_guess(self):
        # Representative explicit tags; the street name itself must not affect inference.
        tags = {"name": "Via Dante", "oneway": "yes", "lanes": "2",
                "busway": "opposite_lane", "lanes:bus": "1",
                "cycleway:right": "share_busway", "oneway:bicycle": "no"}
        records = self.marks(**tags)
        self.assertEqual([(r["k"], r["x"], r["dz"]) for r in records], [("bus", 1.6, -1)])
        self.assertEqual(records, self.marks(**{**tags, "name": "Another street"}))

    def test_exclusions_and_short_geometry(self):
        tags = {"highway": "primary", "lanes": "2", "turn:lanes:backward": "left",
                "lanes:backward": "1"}
        record = way_lane_marks(tags, POINTS)[0]
        self.assertEqual((record["x"], record["dz"], record["z"]), (1.6, -1, 10))
        self.assertEqual(way_lane_marks({**tags, "bridge": "yes"}, POINTS), [])
        self.assertEqual(way_lane_marks({**tags, "tunnel": "yes"}, POINTS), [])
        self.assertEqual(way_lane_marks(tags, [(0, 0), (0, 19)]), [])
        self.assertEqual(way_lane_marks({**tags, "lanes:backward": "2"}, POINTS), [])


if __name__ == "__main__":
    unittest.main()
