import assert from 'node:assert/strict';
import * as THREE from '../build/node_modules/three/build/three.module.js';
import { entries } from '../../src/engine/assets/compiled.js';
import { AssetRegistry } from '../../src/engine/assets/registry.js';
import { assetValidators } from '../../src/engine/assets/validators.js';
import { emitArchitecture } from '../../src/architecture/generators.js';
import { CompositionModelBuilder } from '../../src/geometry/composition-model.js';
import { modelParameters, resolveModel } from '../../src/geometry/composition-schema.js';
import { createMeshBuilder } from '../../src/geometry/mesh-builder.js';

const registry = new AssetRegistry(entries, assetValidators);
const composer = new CompositionModelBuilder(createMeshBuilder(THREE), hex => new THREE.Color(hex), registry);
const column = registry.get('column-cuto-doric');
const row = registry.get('cuto-front-colonnade');
const doric = composer.build(column, { diagnostics: true });
assert.equal(doric.tree.children.length, 7);
assert.equal(doric.batches.length, 3);
assert.deepEqual(doric.tree.worldAnchors.capital, [0, 7.3, 0.72]);
assert.equal(doric.stats.primitiveCount, 7);
assert.deepEqual(doric.tree.collisionFootprint, [[-0.6, 0], [0.6, 0], [0.6, 1.44], [-0.6, 1.44]]);
const colonnade = composer.build(row, { diagnostics: true });
assert.equal(colonnade.tree.children.length, 3);
assert.equal(colonnade.stats.primitiveCount, 42);
assert.equal(colonnade.stats.componentCount, 9);
assert.equal(colonnade.batches.length, 3, 'all static columns share three material batches');
for (const batch of colonnade.batches) {
  const single = doric.batches.find(part => part.material === batch.material);
  for (const name of ['position', 'normal', 'uv', 'color']) {
    assert.equal(batch.geometry.getAttribute(name).count, 6 * single.geometry.getAttribute(name).count);
  }
}
assert.equal(composer.build(row), composer.build(row), 'static composition is cached');
assert.notEqual(doric.batches[0].geometry, composer.build(column, { diagnostics: true }).batches[0].geometry);
assert.notEqual(doric.tree.children[0].geometry, composer.build(column, { diagnostics: true }).tree.children[0].geometry);

const record = (name, commands) => (...args) => commands.push([name, ...args]);
const fail = (field, message) => assert.fail(field + ': ' + message);
const resolvedColumn = resolveModel(column, modelParameters(column, {}, fail), fail);
for (const x of row.components.flatMap(group => group.components.map(item => item.transform.translation[0]))) {
  const commands = [];
  emitArchitecture(resolvedColumn, { box: record('box', commands), cylinder: record('cylinder', commands) }, x);
  const legacy = [
    ['box', 'architecture-stone', x - 0.6, x + 0.6, 0, 1, 0, 1.44, { c: '#bdb08f' }],
    ['box', 'architecture-flat', x - 0.52, x + 0.52, 1, 1.14, 0.06, 1.38, { c: '#cdbf9a' }],
    ['cylinder', 'architecture-stone', 0.5, 0.46, 0.2, 12, { p: [x, 1.14, 0.72], c: '#b9b4a8', noao: true }],
    ['cylinder', 'architecture-cuto-marble', 0.36, 0.385, 4.95, 14, { p: [x, 1.34, 0.72], ry: Math.PI, noao: true }],
    ['cylinder', 'architecture-stone', 0.52, 0.37, 0.22, 12, { p: [x, 6.29, 0.72], c: '#b9b4a8', noao: true }],
    ['box', 'architecture-flat', x - 0.52, x + 0.52, 6.51, 6.76, 0.72 - 0.52, 0.72 + 0.52, { c: '#cbbf9f' }],
    ['box', 'architecture-flat', x - 0.8, x + 0.8, 6.76, 7.3, 0, 1.5, { c: '#c9bb97' }],
  ];
  assert.deepEqual(commands, legacy);
}

const fixture = (id, fields) => ({ source: 'architecture-fixture.json',
  definition: { schemaVersion: 1, id, category: 'component', ...fields } });
const edited = fixture('adjustable-column', {
  ...column, id: 'adjustable-column', parameters: { width: 1.2 }, profile: {
    ...column.profile, base: [{ ...column.profile.base[0], width: { param: 'width' } }, ...column.profile.base.slice(1)],
  },
});
const transformed = fixture('transformed-columns', {
  generator: 'composition', dependencies: ['adjustable-column'], components: [{
    asset: 'adjustable-column', parameters: { width: 2 },
    transform: { translation: [3, 0, 0], scale: [2, 1, 1] }, mirror: 'x',
  }],
});
const custom = new AssetRegistry([...entries, edited, transformed], assetValidators);
const transformedPreview = new CompositionModelBuilder(createMeshBuilder(THREE), hex => new THREE.Color(hex), custom)
  .build(custom.get(transformed.definition.id), { diagnostics: true });
const children = transformedPreview.tree.children;
assert.equal(children.length, 2);
assert.equal(children[0].worldBounds.max[0], 5);
assert.equal(children[1].worldBounds.min[0], -5);
assert.deepEqual(children[0].collisionFootprint, [[-1, 0], [1, 0], [1, 1.44], [-1, 1.44]]);
const mesh = children[1].children[0].geometry;
const positions = mesh.getAttribute('position'), normals = mesh.getAttribute('normal');
const vertex = (attribute, i) => new THREE.Vector3().fromBufferAttribute(attribute, i);
const a = vertex(positions, 0), b = vertex(positions, 1), c = vertex(positions, 2);
assert.ok(b.sub(a).cross(c.sub(a)).dot(vertex(normals, 0)) > 0, 'reflection keeps the triangle front facing');

const rejects = (definition, pattern) => assert.throws(() => new AssetRegistry([...entries,
  { source: 'invalid-architecture.json', definition }], assetValidators), pattern);
rejects({ ...column, id: 'invalid-column', profile: {
  ...column.profile, shaft: { ...column.profile.shaft, segments: 2 },
} }, /profile\.shaft\.segments/);
rejects({ ...column, id: 'invalid-material', dependencies: ['meter'], profile: {
  ...column.profile, base: [], capital: [], collision: undefined, shaft: { ...column.profile.shaft, material: 'meter' },
} }, /expected an architectural material/);
rejects({ ...column, id: 'invalid-plinth', profile: {
  ...column.profile, collision: { baseSection: 2 },
} }, /expected a rectangular plinth/);
rejects({ ...row, id: 'unsupported-landmark-pose', components: [{ name: 'row', components: [{
  asset: column.id, transform: { translation: [1, 2, 3] },
}] }] }, /X-only translation/);

const cornice = registry.get('moulding-ziino-cornice');
rejects({ ...cornice, id: 'invalid-cornice-spacing', profile: {
  ...cornice.profile, brackets: { ...cornice.profile.brackets, spacing: 0 },
} }, /profile.brackets.spacing/);
const trim = [];
emitArchitecture(cornice, { box: record('box', trim), bracket: record('bracket', trim) }, 0,
  { left: 0, right: 2, frontOffset: 0.16 });
assert.deepEqual(trim.map(([kind]) => kind), ['box', 'box', 'bracket', 'bracket']);
assert.deepEqual(trim[2], ['bracket', 'architecture-flat', 0.3, 19.8, 0.24, 0.46, 0.5,
  { c: '#d9c18a', noao: true, z: 0.16 }]);
const stairs = registry.get('stairs-poste-front');
const layers = [];
emitArchitecture(stairs, { box: record('box', layers) }, 0, { base: -2 });
assert.equal(layers.length, 14);
assert.ok(layers.every(([, , , , base]) => base === -2));
assert.equal(layers.at(-1)[7], 0.62 * 14);
assert.ok(layers[0][5] > layers.at(-1)[5], 'the outer slab is below the first one');

for (const family of ['arch', 'balcony', 'stairs', 'moulding', 'arched-infill', 'gable-roof']) {
  const definitions = registry.byCategory('component').filter(definition => definition.generator === family);
  assert.ok(definitions.length, family + ' has a production definition');
  for (const definition of definitions) {
    const preview = composer.build(definition, { diagnostics: true });
    assert.ok(preview.batches.length > 0, definition.id);
    assert.ok(preview.tree.worldBounds.max.every(Number.isFinite), definition.id);
    assert.ok(preview.tree.children.every(piece => piece.geometry.getAttribute('normal')?.count > 0), definition.id);
  }
}
const arch = registry.get('arch-cuto-facade');
const pointed = { ...arch, profile: { ...arch.profile, pointed: true, depth: 1.5 } };
const extruded = composer.build(pointed, { diagnostics: true });
assert.equal(extruded.tree.worldBounds.max[2], 1.5);
assert.ok(extruded.batches[0].geometry.getAttribute('position').count > composer.build(arch).batches[0]
  .geometry.getAttribute('position').count, 'extrusion includes thickness and rear face');
console.log('Architectural components, material batches, reusable parameters, reflections and diagnostics passed.');
