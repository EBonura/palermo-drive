"""tools/.venv/bin/python -I tools/test_frontage_walks.py"""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from frontage_walks import SRC, I, U, LineString, box, layer, load, restore


class Frontages(unittest.TestCase):
    def test_no_cut_into_junction(self):
        asphalt = box(1, 0, 13, 60)
        walls = box(-5, 0, 0, 60)
        raised = box(0, 0, 1, 60)
        lanes = U([box(2.3, 0, 10, 60), box(-10, 24, 15, 32)])
        result = restore(asphalt, raised, walls, asphalt, lanes)
        self.assertTrue(result.area > 55)
        self.assertEqual(I(result, lanes).area, 0)
        self.assertTrue(restore(asphalt, raised, walls, asphalt, asphalt).is_empty)

    def test_via_roma_at_cassaro(self):
        st = load(SRC, 0, -1)["streets"]
        crop = box(211, -56, 229, -44)
        raised = layer(st, "raised", crop)
        asphalt = layer(st, "asphalt", crop)
        for z in (-54, -50, -47, -45):
            centre = 215.3 + (z + 62.2) * 5.1 / 12.9
            self.assertGreater(
                I(raised, LineString([(211, z), (centre, z)])).length, 2.4
            )
            self.assertTrue(
                asphalt.covers(LineString([(centre - 3.2, z), (centre, z)]))
            )


if __name__ == "__main__":
    unittest.main()
