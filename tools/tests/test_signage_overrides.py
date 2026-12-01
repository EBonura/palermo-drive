"""Synthetic in-memory checks for signage correction data."""
import copy
import os
import sys
import unittest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
from signage_overrides import PROVENANCE, apply_overrides


def sign(identity, x=12, z=25, prov="mapped", **extra):
    return {"id": identity, "k": "sign", "sid": "synthetic", "x": x, "z": z, "prov": prov, **extra}


def operation(action, identity, *, tile="0_0", layer="signs", prov="surveyed", **fields):
    return {"tile": tile, "layer": layer, "action": action, "id": identity, "prov": prov, **fields}


class SignageOverridesTests(unittest.TestCase):
    def test_add_replace_remove_are_idempotent_and_preserve_other_data(self):
        old = sign("old")
        removed = sign("removed", x=20)
        new = sign("old", x=13, prov="surveyed")
        added = sign("new", x=30, prov="documented")
        tile = {"roads": [{"name": "synthetic"}], "signage": {
            "signs": [old, removed], "asphalt": [[[1, 2, 3, 4, 5, 6]]], "bays": []}}
        ops = [operation("replace", "old", before=old, record=new, source="synthetic reference"),
               operation("remove", "removed", before=removed),
               operation("add", "new", prov="documented", record=added)]
        original, original_ops = copy.deepcopy(tile), copy.deepcopy(ops)
        result = apply_overrides(tile, "0_0", 500, ops)
        self.assertEqual(result["signage"]["signs"], [new, added])
        self.assertEqual(result["signage"]["asphalt"], tile["signage"]["asphalt"])
        self.assertEqual(apply_overrides(result, "0_0", 500, ops), result)
        self.assertEqual(tile, original)
        self.assertEqual(ops, original_ops)
        result["roads"][0]["name"] = "changed"
        result["signage"]["signs"][0]["sid"] = "changed"
        self.assertEqual(tile, original)
        self.assertEqual(ops, original_ops)

    def test_empty_and_other_tiles_do_not_create_layers(self):
        other = operation("add", "s", tile="-1_1", record=sign("s", x=-0.1, z=500, prov="surveyed"))
        tile = {"roads": []}
        self.assertEqual(apply_overrides(tile, "0_0", 500, [other]), tile)
        self.assertEqual(apply_overrides(tile, "0_0", 500, []), tile)
        self.assertEqual(apply_overrides(tile, "-1_1", 500, [other])["signage"]["signs"], [other["record"]])
        absent = operation("remove", "s", before=sign("s"))
        self.assertEqual(apply_overrides(tile, "0_0", 500, [absent]), tile)

    def test_all_explicit_provenance_values_and_optional_source(self):
        for prov in PROVENANCE:
            with self.subTest(prov=prov):
                op = operation("add", "s", prov=prov, record=sign("s", prov=prov), source="reference")
                self.assertEqual(apply_overrides({}, "0_0", 500, [op])["signage"]["signs"][0]["prov"], prov)

    def test_oid_and_array_identity_are_explicit(self):
        old = {"oid": 101, "x": 1, "z": 1, "k": "stop"}
        replacement = {**old, "k": "give_way", "prov": "inferred"}
        op = operation("replace", 101, layer="controls", prov="inferred", before=old, record=replacement)
        tile = {"signage": {"controls": [old], "signs": [{"oid": 101, "x": 2, "z": 3}]}}
        result = apply_overrides(tile, "0_0", 500, [op], id_field="oid")
        self.assertEqual(result["signage"]["controls"], [replacement])
        self.assertEqual(result["signage"]["signs"], tile["signage"]["signs"])
        with self.assertRaises(ValueError):
            apply_overrides(tile, "0_0", 500, [op])

    def test_owner_checks_points_and_polygon_centers(self):
        cases = [(-0.01, 500, "-1_1"), (0, 0, "0_0"), (500, -500, "1_-1"), (-500, -0.01, "-1_-1")]
        for x, z, owner in cases:
            with self.subTest(owner=owner):
                record = sign("s", x=x, z=z, prov="surveyed")
                op = operation("add", "s", tile=owner, record=record)
                self.assertEqual(apply_overrides({}, owner, 500, [op])["signage"]["signs"], [record])
                op["tile"] = "2_2"
                with self.assertRaises(ValueError):
                    apply_overrides({}, "0_0", 500, [op])
        polygon = {"id": "lot", "p": [-10, 10, 30, 10, 30, 30, -10, 30, -10, 10], "prov": "mapped"}
        op = operation("add", "lot", layer="lots", prov="mapped", record=polygon)
        self.assertEqual(apply_overrides({}, "0_0", 500, [op])["signage"]["lots"], [polygon])
        op["tile"] = "-1_0"
        with self.assertRaises(ValueError):
            apply_overrides({}, "-1_0", 500, [op])

    def test_malformed_overrides_are_rejected_even_for_other_tiles(self):
        base = operation("add", "s", record=sign("s", prov="surveyed"))
        invalid = [
            {**base, "action": "update"}, {**base, "layer": "asphalt"},
            {**base, "layer": []}, {**base, "prov": "guessed"},
            {**base, "tile": "00_0"}, {**base, "tile": "-0_0"},
            {**base, "id": True}, {**base, "id": " "},
            {**base, "source": " "}, {**base, "extra": 1},
            {**base, "before": sign("s")},
            {**base, "record": sign("different", prov="surveyed")},
            {**base, "record": sign("s", prov="mapped")},
            {**base, "record": sign("s", x=float("nan"), prov="surveyed")},
            {**base, "record": sign("s", x=True, prov="surveyed")},
            {**base, "record": sign("s", prov="surveyed", other=float("inf"))},
            {**base, "record": sign("s", prov="surveyed", extra=(1, 2))},
            {**base, "record": {"id": "s", "prov": "surveyed", "p": [0, 0, 1, 1, 0, 0]}},
            {**base, "record": {"id": "s", "prov": "surveyed", "p": [0, 0, 1, 1, 2, 2]}},
            {**base, "record": {"id": "s", "prov": "surveyed", "p": [0, 0, 1, 1, 2]}},
            {**base, "record": {"id": "s", "prov": "surveyed", "p": [0, 0, 1, 1, 2, 0], "x": 1, "z": 1}},
            {**base, "action": "remove", "before": sign("s")},
            {**base, "action": "replace", "tile": "1_0", "before": sign("s")},
        ]
        for op in invalid:
            with self.subTest(op=op), self.assertRaises(ValueError):
                apply_overrides({}, "9_9", 500, [op])

    def test_conflicts_and_transactional_failure(self):
        old = sign("s")
        tile = {"signage": {"signs": [old]}}
        snapshot = copy.deepcopy(tile)
        added = operation("add", "new", record=sign("new", prov="surveyed"))
        conflicts = [
            operation("add", "s", record=sign("s", prov="surveyed")),
            operation("remove", "s", before=sign("s", x=99)),
            operation("replace", "s", before=sign("s", x=99), record=sign("s", prov="surveyed")),
            operation("replace", "missing", before=sign("missing"), record=sign("missing", prov="surveyed")),
        ]
        for op in conflicts:
            with self.subTest(action=op["action"]), self.assertRaises(ValueError):
                apply_overrides(tile, "0_0", 500, [added, op])
            self.assertEqual(tile, snapshot)
        with self.assertRaises(ValueError):
            apply_overrides(tile, "0_0", 500, [added, added])
        with self.assertRaises(ValueError):
            apply_overrides({"signage": {"signs": [old, old]}}, "0_0", 500,
                            [operation("remove", "s", before=old)])
        with self.assertRaises(ValueError):
            apply_overrides({"signage": {"signs": [1]}}, "0_0", 500, [added])
        with self.assertRaises(ValueError):
            apply_overrides({"signage": {"signs": [sign("s", extra=float("nan"))]}}, "0_0", 500,
                            [operation("remove", "s", before=old)])

    def test_invalid_top_level_arguments(self):
        for tile, key, size, ops, field in [
            ([], "0_0", 500, [], "id"), ({}, "0_0", 0, [], "id"),
            ({}, "0_0", True, [], "id"), ({}, "0_0", float("inf"), [], "id"),
            ({}, "0_0", 500, {}, "id"), ({}, "0_0", 500, [], "other"),
            ({"signage": []}, "0_0", 500, [], "id"), ({}, "invalid", 500, [], "id"),
        ]:
            with self.subTest(tile=tile, key=key, size=size, ops=ops, field=field), self.assertRaises(ValueError):
                apply_overrides(tile, key, size, ops, id_field=field)


if __name__ == "__main__":
    unittest.main()
