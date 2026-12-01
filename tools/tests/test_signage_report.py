import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


SCRIPT = Path(__file__).resolve().parents[1] / "signage_report.py"
spec = importlib.util.spec_from_file_location("signage_report", SCRIPT)
report = importlib.util.module_from_spec(spec)
spec.loader.exec_module(report)


def world(root, name, tiles, metadata=None, extra_manifest=None):
    path = root / name
    (path / "tiles").mkdir(parents=True)
    manifest = {"T": 500, "tiles": {}}
    manifest.update(extra_manifest or {})
    for tile, data in tiles.items():
        payload = json.dumps(data, separators=(",", ":")).encode()
        (path / "tiles" / f"{tile}.json").write_bytes(payload)
        manifest["tiles"][tile] = {"bytes": len(payload), "b": 1}
    if metadata:
        manifest["tiles"].update(metadata)
    (path / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")
    return path


class SignageReportTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)

    def test_overlay_layers_unmatched_duplicates_and_moves(self):
        shared = {"oid": 7, "k": "sign", "sid": "stop", "prov": "mapped"}
        different = {"oid": 7, "k": "sign", "sid": "yield", "prov": "inferred"}
        layers = {
            "signs": [shared, shared, different],
            "controls": [{"oid": 7, "k": "stop", "prov": "inferred"}],
            "crossings": [{"oid": 7, "k": "crossing", "prov": "mapped"}],
            "laneMarks": [{"oid": 7, "k": "arrow", "prov": "inferred"}],
            "bays": [{"sourceKind": "amat-curb", "k": "bay", "prov": "inferred", "p": [1, 2]}],
            "lots": [{"oid": 7, "fee": "yes", "prov": "mapped"}],
            "asphalt": [[[1, 2, 3, 4]]],
            "futureLayer": [{"custom": "a"}],
        }
        before = world(self.root, "before", {"0_0": {"signage": layers}, "1_0": {}})
        after = world(self.root, "after", {"0_0": {"signage": {"signs": [shared], "newLayer": [{"k": "new"}]}},
                                           "1_0": {"signage": {"signs": [different]}}})
        result = report.compare(before, after)
        signs = result["overlay_records"]["signs"]
        self.assertEqual(signs["before"]["total"], 3)
        self.assertEqual(signs["after"]["by_provenance"], {"mapped": 1, "inferred": 1})
        self.assertEqual(signs["unmatched_before_count"], 1)
        self.assertEqual(signs["unmatched_before"][0]["record"], shared)
        for layer in set(layers) - {"signs"}:
            self.assertEqual(result["overlay_records"][layer]["unmatched_before_count"], 1, layer)
        self.assertEqual(result["overlay_records"]["newLayer"]["unmatched_after_count"], 1)
        self.assertEqual(result["overlay_records"]["bays"]["before"]["by_source_kind"], {"amat-curb": 1})
        self.assertFalse(result["render_counts"]["available"])

    def test_meters_only_allow_additions_and_preserve_other_fields(self):
        meter = {"k": "meter", "oid": 1, "sourceKind": "signage-osm-meter"}
        new_meter = {"k": "meter", "oid": 2, "sourceKind": "signage-osm-meter"}
        old = {"roads": [{"id": 1}, {"id": 2}], "terrain": {"grid": [1, 2]},
               "props": {"items": [{"k": "tree"}, meter], "areas": [1]}}
        new = {"roads": [{"id": 1}], "terrain": {"grid": [1, 2]},
               "props": {"items": [{"k": "tree"}, meter, new_meter], "areas": [1]}}
        before = world(self.root, "before", {"0_0": old, "1_0": {}})
        after = world(self.root, "after", {"0_0": new, "1_0": {"props": {"items": [new_meter]}}})
        result = report.compare(before, after)
        self.assertEqual(result["non_signage_fields"]["props"]["changed_tiles"], [])
        self.assertEqual(result["non_signage_fields"]["roads"]["unmatched_before_values"], 1)
        self.assertEqual(result["non_signage_fields"]["terrain"]["unchanged_tiles"], 1)
        self.assertEqual(result["overlay_records"]["props.items:mapped_meters"]["after"]["total"], 3)
        self.assertEqual(result["overlay_records"]["props.items:mapped_meters"]["unmatched_before_count"], 0)
        removed = report.non_signage_pair(old, {"props": {"items": [{"k": "tree"}, new_meter], "areas": [1]}})
        self.assertNotEqual(removed[0]["props"], removed[1]["props"])
        self.assertEqual(report.loss_count(removed[0]["props"], removed[1]["props"]), 1)
        self.assertNotEqual(*report.non_signage_pair({}, {"props": {"items": [{"k": "meter"}]}}))

    def test_manifest_and_missing_tile_detection(self):
        before = world(self.root, "before", {"0_0": {"roads": [1]}, "1_0": {"buildings": [1]}},
                       metadata={"missing": {"bytes": 8}})
        after = world(self.root, "after", {"0_0": {"roads": [1]}, "2_0": {}},
                      extra_manifest={"T": 600})
        manifest = json.loads((after / "manifest.json").read_text())
        manifest["tiles"]["0_0"]["bytes"] = 0
        del manifest["tiles"]["2_0"]
        (after / "manifest.json").write_text(json.dumps(manifest))
        result = report.compare(before, after)
        self.assertEqual(result["tiles"]["removed"], ["1_0"])
        self.assertEqual(result["tiles"]["added"], ["2_0"])
        self.assertEqual(result["manifest"]["before"]["missing_tile_files"], ["missing"])
        self.assertEqual(result["manifest"]["after"]["unlisted_tile_files"], ["2_0"])
        self.assertIn("0_0", result["manifest"]["after"]["byte_mismatches"])
        self.assertEqual(result["manifest"]["non_tile_fields_changed"], ["T"])
        self.assertEqual(result["non_signage_fields"]["buildings"]["unmatched_before_values"], 1)
        self.assertEqual(result["tile_bytes"]["delta"], result["tile_bytes"]["after"] - result["tile_bytes"]["before"])

    def test_cli_input_reports_and_output_safety(self):
        before = world(self.root, "before", {"0_0": {}})
        after = world(self.root, "after", {"0_0": {}})
        osm = self.root / "osm.json"
        kerb = self.root / "kerb.json"
        osm.write_text(json.dumps({"counts": {"parking meters": 12}, "exclusions": {"direction": 2},
                                   "meter_exclusions": {"water": 1}}))
        kerb.write_text(json.dumps({"documented": 12, "accepted": 5, "unplaced": 7,
                                    "allocations": [{"candidate_rejections": {"obstacle": 9}}]}))
        output = self.root / "result.json"
        command = [sys.executable, "-B", str(SCRIPT), "--before", str(before), "--after", str(after),
                   "--osm-report", str(osm), "--kerb-report", str(kerb)]
        run = subprocess.run(command + ["--output", str(output)], capture_output=True, text=True)
        self.assertEqual(run.returncode, 0, run.stderr)
        result = json.loads(output.read_text())
        self.assertEqual(json.loads(run.stdout), result)
        self.assertEqual(result["osm_report"]["counts"]["parking meters"], 12)
        self.assertEqual(result["osm_report"]["meter_exclusions"], {"water": 1})
        self.assertEqual([result["kerb_report"][k] for k in ("documented", "accepted", "unplaced")], [12, 5, 7])
        self.assertEqual(result["kerb_report"]["allocations"][0]["candidate_rejections"]["obstacle"], 9)
        for forbidden in (before / "manifest.json", after / "new.json", osm):
            run = subprocess.run(command + ["--output", str(forbidden)], capture_output=True, text=True)
            self.assertEqual(run.returncode, 2)
        self.assertFalse((after / "new.json").exists())
        run = subprocess.run(command, capture_output=True, text=True)
        self.assertEqual(run.returncode, 0, run.stderr)
        self.assertEqual(json.loads(run.stdout), result)


if __name__ == "__main__":
    unittest.main()
