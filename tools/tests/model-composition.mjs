import assert from 'node:assert/strict';
import * as THREE from '../build/node_modules/three/build/three.module.js';
import { AssetRegistry } from '../../src/engine/assets/registry.js';
import { assetValidators } from '../../src/engine/assets/validators.js';
import { CompositionModelBuilder } from '../../src/geometry/composition-model.js';
import { createMeshBuilder } from '../../src/geometry/mesh-builder.js';

const source = 'composition-fixture.json';
const entry = definition => ({ source, definition: { schemaVersion: 1, ...definition } });
const material = id => entry({ id, category: 'material', generator: 'prop-material', doubleSided: false, tint: false });
const primitive = (id, fields) => entry({ id, category: 'component', generator: 'primitive', ...fields });
const composition = (id, fields) => entry({ id, category: 'component', generator: 'composition', ...fields });
const triangle = [['face', '#ffffff', [[0, 0, 0], [1, 0, 0], [0, 1, 1]]]];
const support = primitive('support', {
  parameters: { height: 1, color: '#ffffff' },
  anchors: { tip: [0, { param: 'height' }, 1] },
  geometry: [['face', { param: 'color' }, [[0, 0, 0], [1, 0, 0], [0, { param: 'height' }, 1]]]],
  variants: { red: { parameters: { height: 1, color: '#ff0000' } } },
});
const root = composition('root', {
  material: 'plain',
  dependencies: ['plain', 'accent', 'support'],
  parameters: { canopy: true, height: 2 },
  components: [
    { name: 'frame', transform: { translation: [5, 6, 8], rotation: [0.2, 0.3, -0.5], scale: [2, 3, 4], pivot: [1, 0, 2] },
      anchors: { rail: [1, 3, 2] },
      components: [
        { name: 'rail', asset: 'support', variant: 'red', parameters: { height: { param: 'height' } }, material: 'accent',
          attach: { parent: 'rail', self: 'tip' }, transform: { rotation: [0, Math.PI / 2, 0], translation: [0, 1, 0] },
          repeat: { count: 2, step: [3, 0, 0] }, mirror: 'x' },
        { name: 'canopy', geometry: triangle, when: { parameter: 'canopy', equals: true }, transform: { scale: [-1, 2, 0.5] } },
        { name: 'hinge', components: [
          { name: 'door', geometry: triangle },
          { name: 'handle', geometry: triangle, movable: true, transform: { translation: [0, 1, 0] } },
        ], movable: true, transform: { translation: [0, 0, 4], pivot: [1, 0, 0] } },
      ] },
  ],
});

const registry = new AssetRegistry([material('plain'), material('accent'), support, root], assetValidators);
const compose = new CompositionModelBuilder(createMeshBuilder(THREE), hex => new THREE.Color(hex), registry);
const asset = registry.get('root');
const diagnostic = compose.build(asset, { diagnostics: true });
assert.deepEqual(diagnostic.batches.map(batch => [batch.material, batch.geometry.attributes.position.count]), [
  ['accent', 12], ['plain', 3],
]);
assert.equal(diagnostic.stats.cacheMisses, 2);
assert.equal(diagnostic.stats.cacheHits, 5);
assert.equal(diagnostic.movable.length, 2);
assert.deepEqual(diagnostic.movable.map(part => [part.name, part.parent, part.batches[0].geometry.attributes.position.count]),
  [['hinge', null, 3], ['handle', 0, 3]]);
assert.deepEqual(diagnostic.movable[1].matrix.slice(12, 15), [0, 1, 0]);

const close = (actual, expected, message) => {
  assert.equal(actual.length, expected.length, message);
  for (const [index, value] of actual.entries()) {
    assert.ok(Math.abs(value - expected[index]) < 0.00001, `${message} at ${index}: ${value} != ${expected[index]}`);
  }
};
const matrix = data => new THREE.Matrix4().fromArray(data);
const frame = diagnostic.tree.children[0];
const expectedFrame = new THREE.Matrix4().makeTranslation(5, 6, 8)
  .multiply(new THREE.Matrix4().makeTranslation(1, 0, 2))
  .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.2, 0.3, -0.5, 'XYZ')))
  .multiply(new THREE.Matrix4().makeScale(2, 3, 4))
  .multiply(new THREE.Matrix4().makeTranslation(-1, 0, -2));
close(frame.localMatrix, expectedFrame.elements, 'XYZ order and pivot');
close(frame.worldPivot, [6, 6, 10], 'pivot stays in place under rotation and scaling');
const [rail, mirrored, second, secondMirror, canopy] = frame.children;
close(rail.worldAnchors.tip, new THREE.Vector3(1, 4, 2).applyMatrix4(expectedFrame).toArray(), 'rotated anchor and authored offset');
close(mirrored.worldAnchors.tip, new THREE.Vector3(-1, 4, 2).applyMatrix4(expectedFrame).toArray(), 'reflection in parent frame');
close(second.worldAnchors.tip, new THREE.Vector3(4, 4, 2).applyMatrix4(expectedFrame).toArray(), 'repeat offset');
close(secondMirror.worldAnchors.tip, new THREE.Vector3(-4, 4, 2).applyMatrix4(expectedFrame).toArray(), 'mirrored repeat');
close(rail.worldMatrix, expectedFrame.clone().multiply(matrix(rail.localMatrix)).elements, 'nested local transform');
assert.equal(rail.asset, 'support');
assert.equal(rail.variant, 'red');
assert.equal(rail.material, 'accent');
assert.deepEqual(rail.geometry.attributes.color.array.slice(0, 3), new Float32Array([1, 0, 0]));
const mirroredNormal = new THREE.Vector3(0, -1, 2).applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(matrix(mirrored.worldMatrix)));
close(mirrored.geometry.attributes.normal.array.slice(0, 3), mirroredNormal.toArray(), 'reflection preserves winding');
const canopyNormal = new THREE.Vector3(0, -1, 1).applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(matrix(canopy.worldMatrix)));
close(canopy.geometry.attributes.normal.array.slice(0, 3), canopyNormal.toArray(), 'negative nonuniform scale transforms normals');
close(diagnostic.movable[1].worldMatrix,
  matrix(diagnostic.movable[0].worldMatrix).multiply(matrix(diagnostic.movable[1].matrix)).elements, 'movable parent matrix');
const geometry = new THREE.Box3();
const includeLeaf = node => {
  if (node.geometry) geometry.union(node.geometry.boundingBox);
  for (const child of node.children) includeLeaf(child);
};
includeLeaf(diagnostic.tree);
assert.deepEqual(diagnostic.tree.worldBounds, { min: geometry.min.toArray(), max: geometry.max.toArray() });
assert.deepEqual(diagnostic.batches[0].geometry.boundingBox.min.toArray(),
  [0, 1, 2].map(axis => Math.min(...[rail, mirrored, second, secondMirror].map(v => v.worldBounds.min[axis]))));

const cached = compose.build(asset);
assert.equal(compose.build(asset), cached);
assert.notEqual(cached.batches[0].geometry, diagnostic.batches[0].geometry);
const edited = compose.build(asset, { diagnostics: true, parameters: { canopy: false, height: 3 } });
assert.notEqual(edited.batches[0].geometry, diagnostic.batches[0].geometry);
assert.equal(edited.batches.length, 1);
assert.equal(edited.tree.children[0].children.length, 5);
assert.equal(edited.stats.cacheMisses, 1);
assert.equal(edited.stats.cacheHits, 5);
assert.equal(compose.build(registry.get('support'), { diagnostics: true }).tree.geometry.attributes.position.count, 3);

const validEntries = [material('plain'), material('accent'), support];
const invalidNode = (node, pattern, dependencies = ['plain', 'support']) => {
  const invalid = composition('invalid', { material: 'plain', dependencies, components: [node] });
  assert.throws(() => new AssetRegistry([...validEntries, invalid], assetValidators), pattern);
};
invalidNode({ asset: 'missing' }, /components.0.asset: expected a declared asset dependency/);
invalidNode({ asset: 'missing' }, /unknown asset missing/, ['plain', 'missing']);
invalidNode({ asset: 'support', variant: 'missing' }, /Unknown variant missing/);
invalidNode({ asset: 'plain' }, /expected a model asset/);
invalidNode({ asset: 'support', parameters: { height: 'tall' } }, /parameters.height: expected a declared parameter and matching scalar type/);
invalidNode({ asset: 'support', transform: { scale: [1, 0, 2] } }, /nonzero scale factors/);
invalidNode({ asset: 'support', attach: { parent: 'missing', self: 'tip' } }, /unknown parent anchor/);
invalidNode({ geometry: triangle, repeat: { count: 0, step: [1, 0, 0] } }, /repeat.count/);
invalidNode({ geometry: triangle, when: { parameter: 'missing', equals: true } }, /matching scalar/);
const cycle = (a, b) => composition(a, { dependencies: [b], components: [{ asset: b }] });
assert.throws(() => new AssetRegistry([cycle('one', 'two'), cycle('two', 'one')], assetValidators), /cycle through/);
const deep = Array.from({ length: 33 }, (_, level) => cycle('stage-' + level, 'stage-' + (level + 1)));
deep.push(primitive('stage-33', { geometry: triangle }));
assert.throws(() => new AssetRegistry(deep, assetValidators), /depth limit/);
const broad = composition('broad', { parameters: { count: 1 },
  components: [{ repeat: { count: { param: 'count' }, step: [0, 1, 0] },
  components: [{ repeat: { count: 64, step: [0, 0, 1] }, geometry: triangle }] }] });
const broadRegistry = new AssetRegistry([broad], assetValidators);
const broadComposer = new CompositionModelBuilder(createMeshBuilder(THREE), hex => new THREE.Color(hex), broadRegistry);
assert.throws(() => broadComposer.build(broadRegistry.get('broad'), { parameters: { count: 256 } }), /node limit/);
assert.throws(() => new AssetRegistry([composition('wide', { ...broad.definition, parameters: { count: 256 } })],
  assetValidators), /node limit/);

console.log('Model composition transforms, normals, anchors, movable parts, caching and validation passed.');
