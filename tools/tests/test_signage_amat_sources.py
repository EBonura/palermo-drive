"""Validate the normalized transcription of the six AMAT paid parking annexes."""

import json
import math
from collections import Counter, defaultdict
from pathlib import Path
import unittest


TOOLS = Path(__file__).resolve().parents[1]
EXPECTED = {
    'A': (1461, {8: 27, 9: 32, 10: 27, 11: 29, 12: 32, 13: 12}, 3935),
    'B': (1462, {8: 31, 9: 13}, 1469),
    'C': (1463, {8: 29, 9: 33, 10: 4}, 2072),
    'D': (1464, {8: 24}, 1018),
    'E': (1465, {8: 7}, 359),
    'G': (1466, {8: 26}, 2835),
}
ORIENTATIONS = {None, 'parallel', 'diagonal', 'perpendicular'}
CIVIC_SOURCE = 'https://opendata.comune.palermo.it/opendata-dataset.php?dataset=1782'


class AmatSourcesTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.rows = []
        for filename, zones in (('signage_amat_rows.json', 'ABCG'), ('signage_coastal_rows.json', 'DE')):
            data = json.loads((TOOLS / filename).read_bytes())
            if {r['zone'] for r in data} != set(zones):
                raise ValueError(f'Unexpected zone in {filename}')
            cls.rows.extend(data)

    def test_orders_pages_and_counts(self):
        totals = Counter()
        source_rows = defaultdict(set)
        for row in self.rows:
            zone = row['zone']
            order, pages, _ = EXPECTED[zone]
            prefix, box_order, page_text, index_text = row['id'].split('-')
            page, index = int(page_text), int(index_text)
            with self.subTest(row=row['id']):
                self.assertEqual(prefix, 'amat')
                self.assertEqual(int(box_order), order)
                self.assertIn(page, pages)
                self.assertNotIn(index, source_rows[zone, page])
                self.assertEqual(row['source'], 'https://www.amat.pa.it/wp-content/uploads/2026/08/'
                                 f'{order}-Sosta-tariffata-Zona-{zone}.pdf#page={page}')
                self.assertTrue(row['sourceSegment'] and row['sourceDisposition'])
                self.assertEqual(row['fee'], 'yes')
                self.assertGreater(row['officialCount'], 0)
                if row.get('kind') == 'lot':
                    self.assertIsNone(row['right'])
                    self.assertIsNone(row['left'])
                    self.assertTrue(row.get('holdReason'))
                else:
                    for side in ('left', 'right'):
                        self.assertGreaterEqual(row[side], 0)
                        self.assertIn(row[f'{side}Orientation'], ORIENTATIONS)
                    self.assertEqual(row['right'] + row['left'], row['officialCount'])
            source_rows[zone, page].add(index)
            totals[zone] += row['officialCount']
        for zone, (_, pages, total) in EXPECTED.items():
            self.assertEqual(totals[zone], total)
            for page, count in pages.items():
                self.assertEqual(source_rows[zone, page], set(range(1, count + 1)))

    def test_civic_endpoint_source_is_separate_from_parking_order(self):
        checked = {}
        for row in self.rows:
            for endpoint in ('start', 'end'):
                point = row.get(f'{endpoint}Point')
                if point is None:
                    continue
                with self.subTest(row=row['id'], endpoint=endpoint):
                    reference = row[f'{endpoint}PointSource']
                    self.assertEqual(reference['url'], CIVIC_SOURCE)
                    self.assertGreater(reference['addressId'], 0)
                    self.assertIn(str(reference['number']), row[endpoint])
                    self.assertEqual(len(point), 2)
                    self.assertTrue(all(math.isfinite(coord) for coord in point))
                    checked[row['id']] = reference['addressId']
        self.assertEqual(checked['amat-1465-08-01'], 1859579)
        self.assertGreaterEqual(len(checked), 8)

    def test_ambiguous_lolli_and_piazzi_preserve_quotas(self):
        for identity, quota in (('amat-1463-09-22', 12), ('amat-1463-08-04', 11), ('amat-1463-09-32', 11)):
            with self.subTest(row=identity):
                row = next(r for r in self.rows if r['id'] == identity)
                self.assertEqual(row['officialCount'], quota)
                self.assertTrue(row['holdReason'])
        self.assertFalse(any(r['street'] == 'Via Dante' for r in self.rows))


if __name__ == '__main__':
    unittest.main()
