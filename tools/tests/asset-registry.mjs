import assert from 'node:assert/strict';
import { AssetFactory, AssetRegistry, freezeCompiledEntries } from '../../src/engine/assets/registry.js';

const validators = { prop: (definition, fail) => {
  if (!Number.isFinite(definition.height) || definition.height <= 0) fail('height', 'expected a positive height');
} };
const entry = (id, fields = {}) => ({ source: 'props.json', definition: {
  id, schemaVersion: 1, category: 'prop', generator: 'primitive', height: 1, ...fields,
} });
const entries = [entry('meter', { dependencies: ['base'], variants: { tall: { height: 2 } } }), entry('base')];
const registry = new AssetRegistry(entries, validators);
assert.deepEqual(registry.byCategory('prop').map(asset => asset.id), ['meter', 'base']);
assert.equal(registry.get('meter', 'tall').height, 2);
assert.equal(registry.get('meter').height, 1);
entries[0].definition.dependencies.push('changed');
assert.deepEqual(registry.get('meter').dependencies, ['base']);
assert.ok(Object.isFrozen(registry.get('meter').dependencies));
const compiled = freezeCompiledEntries([entry('stand', {
  dimensions: [1, 2, 1], variants: { tall: { height: 3 } },
}), entry('base')]);
const shared = new AssetRegistry(compiled, validators);
const fast = new AssetRegistry(compiled);
assert.deepEqual(fast.byCategory('prop'), shared.byCategory('prop'));
assert.deepEqual(fast.get('stand', 'tall'), shared.get('stand', 'tall'));
assert.equal(fast.get('base'), shared.get('base'));
assert.throws(() => fast.get('base', 'missing'), /Unknown variant/);
assert.throws(() => new AssetRegistry([...compiled]), /require validators/);
assert.throws(() => new AssetRegistry([...compiled, entry('bad', { height: -1 })], validators), /bad, height/);
assert.equal(shared.get('base'), compiled[1].definition);
assert.equal(shared.get('stand', 'tall').dimensions, compiled[0].definition.dimensions);
assert.throws(() => shared.get('stand').dimensions.push(4), TypeError);
assert.throws(() => registry.get('meter', 'missing'), /Unknown variant/);
assert.throws(() => new AssetRegistry([entry('a'), entry('a')], validators), /props.json: asset a, id/);
assert.throws(() => new AssetRegistry([entry('a', { dependencies: ['b'] })], validators), /unknown asset b/);
assert.throws(() => new AssetRegistry([
  entry('a', { dependencies: ['b'] }), entry('b', { dependencies: ['a'] }),
], validators), /cycle through a -> b -> a/);
assert.throws(() => new AssetRegistry([entry('a', { variants: { bad: { height: -1 } } })], validators),
  /variants.bad.height/);
assert.throws(() => new AssetRegistry([entry('a', { variants: { bad: { id: 'b' } } })], validators),
  /variants.bad/);
assert.equal(new AssetFactory(registry, { primitive: asset => asset.height }).create('meter', 'tall'), 2);
assert.throws(() => new AssetFactory(registry, {}).create('meter'), /Unknown generator/);
console.log('Asset registration, dependency validation, variants and generator dispatch passed.');
