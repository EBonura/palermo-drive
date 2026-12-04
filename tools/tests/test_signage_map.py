import importlib.util
from pathlib import Path
import unittest


SCRIPT = Path(__file__).resolve().parents[1] / "signage_map.py"
spec = importlib.util.spec_from_file_location("signage_map", SCRIPT)
signage_map = importlib.util.module_from_spec(spec)
spec.loader.exec_module(signage_map)


class SignageMapTests(unittest.TestCase):
    def test_map_rows_include_official_capacity_without_inventing_a_side(self):
        source = "https://www.amat.pa.it/Zona-C.pdf"
        fixtures = [{
            "street": "Piazzale Ungheria", "from": None, "to": None, "source": source, "officialCount": 185,
            "holdReason": "No verified layout", "sides": {"right": {"documented": None}, "left": {"documented": None}},
        }, {
            "street": "Via Roma", "from": "First street", "to": "Second street", "source": source,
            "officialCount": 10, "sides": {"right": {"documented": 10, "accepted": 8, "added": 3,
                                                     "unplaced": 2, "route_midpoint": [10, 20]}},
        }]
        lot, curb = signage_map.coverage({"allocations": fixtures})
        self.assertEqual((lot["side"], lot["documented"], lot["unplaced"]), (None, 185, 185))
        self.assertEqual(lot["route_reason"], "No verified layout")
        self.assertEqual((curb["zone"], curb["side"], curb["route_midpoint"]), ("C", "right", [10, 20]))


if __name__ == "__main__":
    unittest.main()
