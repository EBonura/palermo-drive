"""Synthetic BUS corridor bake tests; never reads or writes the real world."""
import json
import sys
import tempfile
import types
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import signage
from signage_lanes import way_bus_corridors, way_lane_marks


BASE = {"highway": "secondary", "oneway": "yes", "lanes": "2"}


def bounds(piece):
    p = piece["p"]
    return min(p[::2]), min(p[1::2]), max(p[::2]), max(p[1::2])


class BusCorridors(unittest.TestCase):
    def test_sides_directions_and_tags(self):
        for tags, expected in (
            ({"busway:right": "lane"}, (0, 0, 50, 3.2)),
            ({"bus:lanes": "designated|yes"}, (0, -3.2, 50, 0)),
            ({"oneway": "-1", "bus:lanes:backward": "designated|yes"}, (0, 0, 50, 3.2)),
            ({"busway": "opposite_lane"}, (0, -3.2, 50, 0)),
            ({"psv:lanes": "yes|only"}, (0, 0, 50, 3.2)),
            ({"cycleway:right": "share_busway"}, (0, 0, 50, 3.2)),
        ):
            with self.subTest(tags=tags):
                pieces = way_bus_corridors({**BASE, **tags}, [(0, 0), (50, 0)])
                self.assertEqual([bounds(p) for p in pieces], [expected])
                self.assertEqual(pieces[0]["prov"], "inferred")
        for extra in ({"bus": "yes"}, {"lanes:bus": "1"}, {"bus:lanes": "yes|yes"},
                      {"busway": "lane"}, {"bus:lanes": "designated"}):
            self.assertEqual(way_bus_corridors({**BASE, **extra}, [(0, 0), (50, 0)]), [])

    def test_short_segments_bends_and_marks_unchanged(self):
        tags = {**BASE, "busway:right": "lane"}
        points = [(0, 0), (0.05, 0), (5, 0), (5, 5)]
        pieces = way_bus_corridors(tags, points)
        self.assertEqual(bounds(pieces[0]), (0, 0, 0.05, 3.2))
        self.assertIn((0.05, 0, 5, 3.2), [bounds(p) for p in pieces])
        self.assertIn((1.8, 0, 5, 5), [bounds(p) for p in pieces])
        self.assertTrue(any(bounds(p) == (1.8, 0, 5, 3.2) for p in pieces))
        self.assertEqual(way_lane_marks(tags, points), [])
        self.assertEqual(way_bus_corridors(tags, [(1, 1), (1, 1)]), [])
        self.assertEqual(way_bus_corridors({**tags, "bridge": "yes"}, points), [])

    def test_two_way_and_reversed_way_preserve_physical_lanes(self):
        two_way = {"highway": "secondary", "lanes": "2", "bus:lanes:forward": "designated",
                   "bus:lanes:backward": "designated"}
        pieces = way_bus_corridors(two_way, [(0, 0), (0, 50)])
        self.assertEqual({bounds(p) for p in pieces}, {(-3.2, 0, 0, 50), (0, 0, 3.2, 50)})
        forward = {**BASE, "busway:left": "opposite_lane"}
        reverse = {**BASE, "oneway": "-1", "busway:right": "opposite_lane"}
        self.assertEqual(bounds(way_bus_corridors(forward, [(0, 0), (0, 50)])[0]),
                         bounds(way_bus_corridors(reverse, [(0, 50), (0, 0)])[0]))

    def test_outer_bend_has_join_without_extending_the_whole_street(self):
        pieces = way_bus_corridors({**BASE, "busway:right": "lane"}, [(0, 0), (10, 0), (10, -10)])
        self.assertEqual({bounds(p) for p in pieces}, {(0, 0, 10, 3.2), (10, -10, 13.2, 0),
                                                       (10, 0, 13.2, 3.2)})

    def test_tiles_cover_length_seams_and_padding(self):
        tags = {**BASE, "busway:right": "lane"}
        piece = way_bus_corridors(tags, [(20, 50), (280, 50)])[0]
        self.assertEqual(set(signage.bus_corridor_tiles(piece, 100)), {"0_0", "1_0", "2_0"})
        near_seam = way_bus_corridors(tags, [(20, 102), (80, 102)])[0]
        self.assertEqual(set(signage.bus_corridor_tiles(near_seam, 100)), {"0_0", "0_1"})
        diagonal = way_bus_corridors(tags, [(10, 10), (290, 290)])[0]
        tiles = set(signage.bus_corridor_tiles(diagonal, 100, padding=0))
        self.assertTrue({"0_0", "1_1", "2_2"} <= tiles)
        self.assertNotIn("0_2", tiles)

    def test_merge_provenance_and_idempotence(self):
        owned = {"k": "bus", "p": [0, 0, 10, 0, 10, 3, 0, 3], "oid": 1,
                 "prov": "inferred", "sourceKind": signage.BUS_CORRIDOR_SOURCE}
        custom = {**owned, "sourceKind": "other"}
        annotated = {**owned, "note": "keep"}
        existing = {"busCorridors": [custom, owned, annotated], "other": [1]}
        incoming = {"busCorridors": [{**owned, "oid": 2}]}
        merged = signage.merge_signage(existing, incoming)
        self.assertEqual(merged["busCorridors"], [custom, annotated, incoming["busCorridors"][0]])
        self.assertEqual(signage.merge_signage(merged, incoming), merged)
        self.assertEqual(signage.merge_signage(merged, {})["busCorridors"], [custom, annotated])
        self.assertEqual(signage.merge_signage(merged, {}, lot_oid=99), merged)

    def test_dry_run_emits_all_installed_tiles(self):
        nodes = [types.SimpleNamespace(id=i, location=types.SimpleNamespace(
            lat=38.1, lon=13.3 + i * .0001, valid=lambda: True), tags={}) for i in (1, 2)]
        refs = [types.SimpleNamespace(ref=i) for i in (1, 2)]
        # Both reviewed lot IDs are required by the full import; their geometry is stubbed.
        ways = [types.SimpleNamespace(id=7, nodes=refs, tags={**BASE, "busway:right": "lane"})] + [
            types.SimpleNamespace(id=oid, nodes=refs, tags={"amenity": "parking"})
            for oid in (signage.NOCE_SURFACE_LOT, signage.UNGHERIA_PAID_LOT)]
        def scan(_, sink):
            points = {node.id: signage.projected_location(node.location) for node in nodes}
            for node in nodes:
                sink.node(node)
            for way in ways:
                sink.way(way, points.get, False)

        with tempfile.TemporaryDirectory() as folder:
            world = Path(folder)
            (world / "tiles").mkdir()
            manifest = {"T": 100, "tiles": {f"{i}_0": {"bytes": 2} for i in range(3)}}
            (world / "manifest.json").write_text(json.dumps(manifest))
            for key in manifest["tiles"]:
                (world / "tiles" / f"{key}.json").write_text("{}")
            source = world / "source.pbf"
            source.write_bytes(b"synthetic")
            with patch.object(signage, "scan_source", side_effect=scan), \
                 patch.object(signage, "proj", side_effect=lambda lat, lon: (20 if lon < 13.30015 else 280, 50)), \
                 patch.object(signage, "reviewed_lot", return_value={"0_0": {}}), \
                 patch.object(signage, "ungheria_lot", return_value={"0_0": {}}), \
                 patch.object(signage, "merge_signage", wraps=signage.merge_signage) as merge:
                report = signage.census_and_bake(source, world, False)
            self.assertEqual(set(report["imports_by_tile"]), set(manifest["tiles"]))
            for call in merge.call_args_list:
                record = call.args[1]["busCorridors"][0]
                self.assertEqual((record["oid"], record["sourceKind"]), (7, signage.BUS_CORRIDOR_SOURCE))
            self.assertTrue(all((world / "tiles" / f"{key}.json").read_text() == "{}" for key in manifest["tiles"]))


if __name__ == "__main__":
    unittest.main()
