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
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { createHash } = require('node:crypto');
const { createRequire } = require('node:module');
(async () => {
const src = fs.readFileSync(process.argv[1], 'utf8');
const THREE = { ...createRequire(path.resolve(path.dirname(process.argv[1]), '../tools/build/package.json'))('three') };
const { createMeshBuilder } = await import(pathToFileURL(path.resolve(path.dirname(process.argv[1]), 'geometry/mesh-builder.js')));
const MeshBuilder = createMeshBuilder(THREE);
const { createFurnitureCatalog } = await import(pathToFileURL(path.resolve(path.dirname(process.argv[1]), 'props/street-furniture.js')));
const { PrimitiveModelBuilder } = await import(pathToFileURL(path.resolve(path.dirname(process.argv[1]), 'geometry/primitive-model.js')));
const { entries } = await import(pathToFileURL(path.resolve(path.dirname(process.argv[1]), 'engine/assets/compiled.js')));
const furniture = createFurnitureCatalog(entries);
const compiler = new PrimitiveModelBuilder(MeshBuilder, hex => new THREE.Color(hex));
assert.throws(() => compiler.build('invalid', [['constructor']]), /Unknown primitive/);
assert.throws(() => compiler.build('invalid', [['box', 0, '0', 0, 1, 1, 1, '#fff']]), /Invalid arguments/);
assert.throws(() => compiler.build('invalid', [['front', 2, 0, 1, 1, 0, '#fff']]), /Invalid front face/);
assert.throws(() => compiler.build('invalid', [['box', 0, 0, 0, -1, 1, 1, '#fff']]), /Invalid dimensions/);
assert.throws(() => compiler.build('invalid', [['prism', 0, 0, 0, 1, -1, 0, 6, '#fff']]), /Invalid arguments/);
assert.throws(() => compiler.build('invalid', [['face', '#fff', [[0, 0, 0], [1, 0, 0], [2, 0, 0]]]]), /Invalid arguments/);
const triangle = [['face', '#fff', [[0, 0, 0], [1, 0, 0], [0, 1, 0]]]];
assert.equal(compiler.build('triangle', triangle).geo().attributes.position.count, 3);
assert.equal(triangle[0][1], '#fff', 'compilation preserves the recipe');
const models = {};
furniture.register(MeshBuilder, hex => new THREE.Color(hex), (name, geo) => { models[name] = geo; });
// Position, color and normal snapshots from the production model definitions at 72ff61f.
const baseline = {
  meter: '170de4a48810877379a36dce5d4a3173bffd78e9515a25dde599468a097be885',
  bollard: '07b13167aeb3385a13d61ba3c2e7ee9819466a23dfcdfe8188310d7eff1753e7',
  bench: 'd8e321d07a9cfd2d06a6ab39c056dffb15f7cd2204a959d600c68cdb685a5210',
  fontanella: '939fde7a7c7c5ebab0e0ebafee2377b7f228a9dd05e190e7284e744b6fae927c',
  hydrant: '2c936bf7de970d410f2ff514dfbd1b633ba2622c5393c3b8443fee0cbd566a11',
  phone: '98a84d86c3fcf4cb9be52b782e12fc1303a206bc230e64a274791142b91410a0',
  postbox: 'a907c92f135d1dfac79c31a8b75fe593b2a6a15a15b3819a3abcab4c13200c82',
  cabinet: 'a3d3cef26c16f672bbe4ae1310fdbaafef76bd80c8818d6f9efe1ba2e721f9e5',
};
for (const [name, expected] of Object.entries(baseline)) {
  const model = models[name];
  const attributes = Object.values(model.attributes).map(attribute => [...Float32Array.from(attribute.array)]);
  assert.equal(createHash('sha256').update(JSON.stringify(attributes)).digest('hex'), expected, name);
}
const geometry = models.meter;
assert.ok(geometry.attributes.normal);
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

assert.deepEqual(furniture.colliders.meter, { kind: 'solid', c: [[0, 0, 0.28]] });
const calls = [];
const run = (item, snapOff, inBounds, nearRoad, raised = false, asphalt = false) => furniture.place(item, {
  snapOff, inBounds, nearRoad, gy: (x, z) => x + z + 4, put: (...a) => calls.push(a),
  occAdd: (...a) => calls.push(a), raisedMask: () => raised, road: () => asphalt, wallClear: () => true,
});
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

const fixture = path.resolve(path.dirname(process.argv[1]), '../tools/tests/fixtures/asset-planter.json');
const fixtureEntries = JSON.parse(fs.readFileSync(fixture, 'utf8')).map(definition => ({ source: fixture, definition }));
const fixtureIds = new Set(fixtureEntries.map(entry => entry.definition.id));
const expanded = createFurnitureCatalog([...entries.filter(entry => !fixtureIds.has(entry.definition.id)), ...fixtureEntries]);
const testModels = new Map();
expanded.register(MeshBuilder, hex => new THREE.Color(hex), (key, geo, mat) => testModels.set(key, { geo, mat }));
const base = testModels.get('test-planter'), variant = testModels.get('test-planter:wall-facing');
assert.equal(base.geo, variant.geo, 'identical recipes share one actual buffer geometry');
assert.deepEqual(variant.mat, { dbl: false, tint: false });
const places = [];
const context = { snapOff: (x, z) => [x + 1, z], gy: () => 8, nearWall: () => ({ nx: 1, nz: 0 }),
  put: (...args) => places.push(args), occAdd: (...args) => places.push(args) };
assert.equal(expanded.place({ k: 'test_planter', x: 2, z: 3, assetVariant: 'wall-facing' }, context), true);
assert.deepEqual(places, [['test-planter:wall-facing', 3, 8, 3, Math.PI / 2], [3, 3, 0.5]]);
assert.deepEqual(expanded.colliders[places[0][0]].c, [[0, 0, 0.45]]);
assert.deepEqual(expanded.colliders['test-planter'].c, [[0, 0, 0.35]]);
places.length = 0;
assert.equal(expanded.place({ k: 'street_cabinet', x: 2, z: 3, assetVariant: 'wide-footprint' }, context), true);
assert.deepEqual(places, [['cabinet:wide-footprint', 3, 8, 3, Math.PI / 2]]);
assert.equal(testModels.get('cabinet').geo, testModels.get('cabinet:wide-footprint').geo);
assert.deepEqual(expanded.colliders[places[0][0]].c, [[-0.35, 0, 0.4], [0.35, 0, 0.4]]);
assert.deepEqual(furniture.colliders.cabinet.c, [[-0.3, 0, 0.3], [0.3, 0, 0.3]]);

const legacyColliders = {
  bollard: { kind: 'bend', c: [[0, 0, 0.13]], thr: 5.5, tilt: 1.5, H: 0.8 },
  bench: { kind: 'object', c: [[-0.7, 0, 0.32], [0.7, 0, 0.32]], thr: 3.5, m: 1,
    he: [0.9, 0.45, 0.25], hc: 0.45, ghost: true },
  fontanella: { kind: 'bend', c: [[0, 0, 0.26]], thr: 5, tilt: 1.3, H: 1.1 },
  hydrant: { kind: 'solid', c: [[0, 0, 0.18]] },
  phone: { kind: 'solid', c: [[0, 0, 0.5]] },
  postbox: { kind: 'solid', c: [[0, 0, 0.28]] },
  meter: { kind: 'solid', c: [[0, 0, 0.28]] },
  cabinet: { kind: 'solid', c: [[-0.3, 0, 0.3], [0.3, 0, 0.3]] },
};
for (const [name, collider] of Object.entries(legacyColliders)) {
  assert.deepEqual(furniture.colliders[name], collider, name);
}

const placementContext = { ...context, inB: () => false, randomYaw: () => 1.2, occHit: () => false };
for (const [kind, model, x, yaw, occupancy] of [
  ['bollard', 'bollard', 2, 0, 0.2], ['bench', 'bench', 3, Math.PI / 2, 0.8],
  ['water', 'fontanella', 3, 1.2, 0.4], ['hydrant', 'hydrant', 3, 0, 0],
  ['phone', 'phone', 3, Math.PI / 2, 0], ['postbox', 'postbox', 3, 1.2, 0],
  ['street_cabinet', 'cabinet', 3, Math.PI / 2, 0],
]) {
  places.length = 0;
  assert.equal(furniture.place({ k: kind, x: 2, z: 3 }, placementContext), true);
  assert.deepEqual(places, [[model, x, 8, 3, yaw], ...(occupancy ? [[x, 3, occupancy]] : [])]);
}
places.length = 0;
furniture.place({ k: 'water', x: 2, z: 3 }, { ...placementContext, occHit: () => true });
furniture.place({ k: 'bollard', x: 2, z: 3 }, { ...placementContext, inB: () => true });
assert.deepEqual(places, []);

assert.equal(expanded.place({ k: 'tree' }, context), false);
assert.throws(() => expanded.place({ k: 'test_planter', assetVariant: 'missing' }, context), /Unknown prop placement variant/);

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
  `${instantiateSource} return instantiate;`)(THREE, {
    meter: { geo: geometry, mat: 'std', tint: false },
    'test-planter:wall-facing': { geo: variant.geo, mat: 'std', tint: false, base: 'test-planter' },
  }, { std: {} }, new Set(), {}, { 'test-planter': 200 }, 0.85, {});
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
const variantParent = { children: [], add(mesh) { this.children.push(mesh); } };
const variantResult = {
  buckets: { 'test-planter:wall-facing': new Map([[0, { m: [3, 8, 3, Math.PI / 2, 1], c: [] }]]) },
  decals: [],
};
const variantBuilt = instantiate(variantResult, variantParent, { over: () => false }).next();
assert.equal(variantBuilt.value.total, 1);
assert.equal(variantParent.children[0].geometry, base.geo);
assert.equal(variantParent.children[0].material, parent.children[0].material);
assert.equal(variantParent.children[0].userData.maxd, 170);
assert.deepEqual(variantParent.children[0].matrices, [[3, 8, 3]]);
})().catch(error => { console.error(error); process.exitCode = 1; });
"""
        result = subprocess.run([shutil.which("node"), "-e", script,
                                 os.path.join(TOOLS, "..", "src", "props.js")],
                                capture_output=True, text=True)
        self.assertEqual(result.returncode, 0, result.stderr)


if __name__ == "__main__":
    unittest.main()
