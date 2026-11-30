"""Directional lane labels preserve the tagged side and traffic direction."""
import sys
from pathlib import Path
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from signage_lanes import way_lane_marks


class LaneMarks(unittest.TestCase):
    def test_one_way_marks(self):
        tags = {"highway": "secondary", "oneway": "yes", "lanes": "2",
                "turn:lanes": "left;through|right", "bus:lanes": "no|designated",
                "cycleway:right": "lane"}
        records = way_lane_marks(tags, [(0, 0), (0, 50)])
        arrows = [record for record in records if record["k"] == "arrow"]
        self.assertEqual(len(arrows), 2)
        self.assertGreater(arrows[0]["x"], 0)
        self.assertLess(arrows[1]["x"], 0)
        self.assertEqual(arrows[0]["turns"], ["left", "straight"])
        self.assertEqual(arrows[1]["z"], 40)
        self.assertEqual([record["k"] for record in records], ["arrow", "arrow", "bus", "cycle"])
        self.assertTrue(all(record["prov"] == "inferred" for record in records))

    def test_reverse_direction_and_exclusions(self):
        tags = {"highway": "primary", "lanes": "2", "turn:lanes:backward": "left", "lanes:backward": "1"}
        records = way_lane_marks(tags, [(0, 0), (0, 50)])
        self.assertEqual((records[0]["dx"], records[0]["dz"], records[0]["z"]), (0, -1, 10))
        self.assertGreater(records[0]["x"], 0)
        self.assertEqual(way_lane_marks({**tags, "bridge": "yes"}, [(0, 0), (0, 50)]), [])
        self.assertEqual(way_lane_marks({**tags, "lanes:backward": "2"}, [(0, 0), (0, 50)]), [])


if __name__ == "__main__":
    unittest.main()
