"""Synthetic parking-meter parser and procedural-model checks, without OSM access."""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import types
import unittest

TOOLS = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
sys.path.insert(0, TOOLS)

import props

# tiles imports the terrain helper, which these parser tests do not use.
if "despike" not in sys.modules:
    despike = types.ModuleType("despike")
    despike.despike_grid = lambda values, step: values
    sys.modules["despike"] = despike
import tiles


def node(oid, tags, lat=props.LAT0, lon=props.LON0):
    return {"type": "node", "id": oid, "lat": lat, "lon": lon, "tags": tags}


class MeterParserTests(unittest.TestCase):
    def test_meter_tags_and_provenance(self):
        for tags in ({"amenity": "parking_meter"},
                     {"vending": "parking_tickets"},
                     {"amenity": "vending_machine", "vending": "parking_tickets"},
                     {"amenity": "parking_meter", "vending": "parking_tickets"}):
            with self.subTest(tags=tags):
                item = props.node_item(node(42, {**tags, "direction": "90"}))
                self.assertEqual((item["k"], item["x"], item["z"]), ("meter", 0, 0))
                self.assertEqual((item["oid"], item["prov"], item["dir"]), (42, "mapped", "90"))
                self.assertNotIn("sid", item)

    def test_rejects_unrelated_or_incomplete_nodes(self):
        for tags in ({"amenity": "vending_machine"}, {"vending": "tickets"},
                     {"amenity": "parking"}, {"vending": "parking_ticket"}):
            self.assertIsNone(props.node_item(node(1, tags)))
        self.assertIsNone(props.node_item(node(1, {"amenity": "parking_meter"}, lat=None)))
        self.assertIsNone(props.node_item({"type": "node", "lat": 0, "lon": 0,
                                           "tags": {"amenity": "parking_meter"}}))
        self.assertIsNone(props.node_item({"type": "way", "id": 1,
                                           "tags": {"amenity": "parking_meter"}}))

    def test_query_and_shared_tile_parser(self):
        self.assertIn("parking_meter", props.QUERY)
        self.assertIn('node["vending"="parking_tickets"]', props.QUERY)
        first = node(11, {"amenity": "parking_meter"})
        second = node(12, {"vending": "parking_tickets"}, lon=props.LON0 + 0.001)
        expected = [props.node_item(first), props.node_item(second)]
        self.assertEqual(list(props.node_items([first, first, second])), expected)
        with tempfile.TemporaryDirectory() as folder:
            path = os.path.join(folder, "props.json")
            with open(path, "w", encoding="utf-8") as handle:
                json.dump({"elements": [first, first, second]}, handle)
            items, areas = tiles.parse_props([path])
        self.assertEqual(items, expected)
        self.assertEqual(areas, [])

    @unittest.skipUnless(shutil.which("node"), "Node.js is needed for the model check")
    def test_model_and_placement(self):
        # Exercise the actual model builder and placement branch with small Three.js stubs.
        script = r"""
const assert = require('node:assert/strict');
const fs = require('node:fs');
const src = fs.readFileSync(process.argv[1], 'utf8');
class Color {
  constructor(hex = '#ffffff') { const n = parseInt(hex.slice(1), 16); this.r = (n >> 16) / 255; this.g = (n >> 8 & 255) / 255; this.b = (n & 255) / 255; }
}
class BufferGeometry {
  constructor() { this.attributes = {}; }
  setAttribute(k, v) { this.attributes[k] = v; }
  computeVertexNormals() { this.normalsComputed = true; }
}
class Float32BufferAttribute { constructor(a, size) { this.array = a; this.itemSize = size; this.count = a.length / size; } }
const THREE = { Color, BufferGeometry, Float32BufferAttribute };
const builder = src.slice(src.indexOf('class MB {'), src.indexOf('// ------------------------------------------------------------------ models'));
const model = src.slice(src.indexOf('// A parking ticket meter,'), src.indexOf('// Bollards, benches'));
const geometry = new Function('THREE', `const TAU = Math.PI * 2, C = h => new THREE.Color(h), MODELS = {}; ${builder}
const def = (name, mb) => { MODELS[name] = mb.geo(); }; ${model} return MODELS.meter;`)(THREE);
assert.ok(geometry && geometry.normalsComputed);
const p = geometry.attributes.position, c = geometry.attributes.color;
assert.equal(p.count, c.count);
assert.equal(p.count % 3, 0);
assert.ok(p.count > 0 && p.count <= 180, 'meter stays a lightweight model');
assert.equal(Math.min(...p.array.filter((_, i) => i % 3 === 1)), 0);
assert.ok(Math.abs(Math.max(...p.array.filter((_, i) => i % 3 === 1)) - 1.5) < 1e-6);
for (let i = 0; i < p.array.length; i += 3) {
  assert.ok(Math.hypot(p.array[i], p.array[i + 2]) < 0.28, 'meter fits its collision footprint');
}
assert.ok(new Set(c.array.map(v => v.toFixed(3))).size > 4, 'body and controls have distinct colours');

const branch = src.slice(src.indexOf("    if (k === 'meter') {"), src.indexOf("    if (k === 'hydrant')"));
assert.ok(branch.includes("put('meter'") && branch.includes('occAdd('));
assert.match(src, /meter: \{ kind: 'solid', c: \[\[0, 0, 0\.28\]\] \}/);
const place = new Function('it', 'snapOff', 'inBounds', 'nearRoad', 'gy', 'put', 'occAdd', 'raisedMask', 'road', 'wallClear',
  `const k = it.k; ${branch.replaceAll('continue;', 'return;')}`);
const calls = [];
const run = (item, snap, bounds, nearRoad, raised = false, asphalt = false) => place(item, snap, bounds, nearRoad,
  (x, z) => x + z + 4, (...a) => calls.push(a), (...a) => calls.push(a), () => raised, () => asphalt, () => true);
const snap = (x, z) => [x, z];
run({ k: 'meter', x: 2, z: 3, dir: '90' }, snap, () => true, () => null);
assert.deepEqual(calls[0].slice(0, 4), ['meter', 2, 9, 3]);
assert.ok(Math.abs(calls[0][4] - Math.PI / 2) < 1e-10);
assert.deepEqual(calls[1], [2, 3, 0.3]);
calls.length = 0;
run({ k: 'meter', x: 2, z: 3, dir: 'forward' }, snap, () => true, () => ({ px: 2, pz: 1 }));
assert.ok(Math.abs(calls[0][4] - Math.PI) < 1e-10);
calls.length = 0;
run({ k: 'meter', x: 2, z: 3 }, () => [501, 3], () => false, () => null);
assert.equal(calls.length, 0);
const inferred = { k: 'meter', x: 2, z: 3, dir: 0, placementBasis: 'baked-kerb' };
run(inferred, () => { throw Error('baked placement must stay on the selected kerb'); }, () => true, () => null, true);
assert.deepEqual(calls[0], ['meter', 2, 9, 3, Math.PI]);
calls.length = 0;
run(inferred, snap, () => true, () => null, false);
run(inferred, snap, () => true, () => null, true, true);
assert.equal(calls.length, 0);

THREE.Matrix4 = class { compose(p, q, s) { this.position = [...p.value]; return this; } };
THREE.Quaternion = class { setFromAxisAngle() { return this; } };
THREE.Vector3 = class {
  constructor(...v) { this.value = v; }
  set(...v) { this.value = v; return this; }
  setScalar(v) { this.value = [v, v, v]; return this; }
};
THREE.InstancedMesh = class {
  constructor(geo, mat, count) { this.geometry = geo; this.material = mat; this.count = count; this.instanceMatrix = {}; this.userData = {}; this.matrices = []; }
  setMatrixAt(i, matrix) { this.matrices[i] = [...matrix.position]; }
  setColorAt() { this.instanceColor = {}; }
  computeBoundingSphere() { this.bounded = true; }
};
const instantiateSource = src.slice(src.indexOf('function* instantiate('), src.indexOf('// ------------------------------------------------------------------ the module'));
const instantiate = new Function('THREE', 'MODELS', 'MATS', 'TREE_LIKE', 'WHITE_IC', 'FAR', 'PFAR', 'SHADOW_D',
  `${instantiateSource} return instantiate;`)(THREE, { meter: { geo: geometry, mat: 'std', tint: false } },
  { std: {} }, new Set(), {}, {}, 0.85, {});
const parent = { children: [], add(mesh) { this.children.push(mesh); } };
const result = { buckets: { meter: new Map([[0, { m: [2, 9, 3, 0, 1, 4, 10, 5, 0, 1], c: [] }]]) }, decals: [] };
const iter = instantiate(result, parent, { over: () => false });
const built = iter.next();
assert.equal(built.done, true);
assert.equal(parent.children.length, 1);
assert.equal(parent.children[0].name, 'prop_meter');
assert.equal(parent.children[0].count, 2);
assert.equal(parent.children[0].geometry, geometry);
assert.deepEqual(parent.children[0].matrices, [[2, 9, 3], [4, 10, 5]]);
assert.ok(parent.children[0].bounded);
assert.equal(built.value.total, 2);
"""
        result = subprocess.run([shutil.which("node"), "-e", script,
                                 os.path.join(TOOLS, "..", "src", "props", "props.js")],
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)


if __name__ == "__main__":
    unittest.main()
