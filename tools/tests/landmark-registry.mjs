import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const repo = fileURLToPath(new URL('../..', import.meta.url));
const args = new Map(process.argv.slice(2).map(argument => argument.split('=')));
const three = new URL('../build/node_modules/three/', import.meta.url);
registerHooks({ resolve(specifier, context, next) {
  if (specifier === 'three') return next(new URL('build/three.module.js', three).href, context);
  if (specifier.startsWith('three/addons/')) return next(new URL('examples/jsm/' + specifier.slice(13), three).href, context);
  return next(specifier, context);
} });
globalThis.location = { search: '' };
globalThis.requestAnimationFrame = () => {};
const context = new Proxy({}, { get: (_, key) => {
  if (key === 'measureText') return text => ({ width: text.length * 8 });
  if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => ({ addColorStop() {} });
  return () => {};
} });
globalThis.document = { createElement: () => ({ getContext: () => context }), getElementById: () => null };

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort()
      .filter(key => value[key] !== undefined && typeof value[key] !== 'function')
      .map(key => [key, canonical(value[key])]));
  }
  return value;
}

const identity = definition => canonical({
  skipIds: [], walls: [], dropWalls: [], pave: [], ...definition
});
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const historical = args.has('--coverage-baseline')
  ? new Map(JSON.parse(readFileSync(args.get('--coverage-baseline'), 'utf8'))
    .map(entry => [entry.registry + ':' + entry.index, entry])) : new Map();

async function load(root) {
  const loadFile = file => import(pathToFileURL(path.resolve(root, file)));
  globalThis.window = {};
  await loadFile('palermo-data.js');
  // The game loads the centre registry before the lazy city registry. Tree-clear registrations are ordered.
  const { CENTRO_LANDMARKS, prepareLandmarks } = await loadFile('src/landmarks.js');
  const { CITY_LANDMARKS } = await loadFile('src/landmarks-city.js');
  const { CHURCHES } = await loadFile('src/lmc-churches.js');
  const { TREE_CLEAR } = await loadFile('src/tree-clear.js');
  const { landmarkPackage } = await loadFile('src/landmarks/package-builder.js');
  const { entries, manifest } = await loadFile('src/engine/assets/compiled.js');
  const packageKeys = new Map();
  function recordPackage(descriptor, reference) {
    const signature = digest(identity(descriptor));
    const packages = packageKeys.get(signature) ?? [];
    packages.push(reference);
    packageKeys.set(signature, packages);
  }
  for (const { definition, source } of entries) {
    if (definition.category !== 'landmark' || definition.generator !== 'package') continue;
    for (const variant of [undefined, ...Object.keys(definition.variants ?? {})]) {
      const reference = { id: definition.id, variant: variant ?? null, source };
      if (definition.centro) {
        const { name, origin: [x, z], radius, walls, dropWalls } = definition.placement;
        recordPackage({ name, x, z, radius, walls: walls ?? [], dropWalls: dropWalls ?? [] }, { ...reference, role: 'centre' });
        if (!definition.centro.passage) continue;
      }
      const options = { variant, passage: Boolean(definition.centro) };
      const descriptor = landmarkPackage(definition.id, options);
      if (descriptor.walls?.length || descriptor.dropWalls?.length) {
        const independent = landmarkPackage(definition.id, options);
        assert.deepEqual(descriptor.walls, independent.walls);
        assert.deepEqual(descriptor.dropWalls, independent.dropWalls);
        for (const [index, segment] of (descriptor.walls ?? []).entries()) {
          segment.top = 25;
          assert.equal(segment.top, 25);
          assert.equal(independent.walls[index].top, undefined);
        }
        if (descriptor.dropWalls?.length) {
          const first = independent.dropWalls[0];
          descriptor.dropWalls[0] = 'w0';
          assert.equal(independent.dropWalls[0], first);
          descriptor.dropWalls[0] = first;
        }
      }
      recordPackage(descriptor, definition.centro ? { ...reference, role: 'passage' } : reference);
    }
  }

  const descriptors = [];
  for (const [registry, list] of [['city', CITY_LANDMARKS], ['centre', CENTRO_LANDMARKS]]) {
    for (const [index, descriptor] of list.entries()) {
      assert.equal(typeof descriptor.build, 'function', registry + ':' + index + ' builder');
      const key = registry + ':' + index;
      const metadata = identity(descriptor);
      const previous = historical.get(key) ?? historical.get(key.replace('centre:', 'central:'));
      if (previous) assert.deepEqual([metadata.name, metadata.x, metadata.z], [previous.name, previous.x, previous.z], key + ' historical identity');
      const matches = packageKeys.get(digest(metadata)) ?? [];
      const packages = matches.filter(({ role }) => role === 'centre' ? registry === 'centre'
        : role === 'passage' ? registry === 'city' : String(descriptor.build).includes('buildLandmarkPackage'));
      const category = packages?.length ? 'complete-package' : CHURCHES.includes(descriptor) ? 'compiled-shared-generator' :
        previous?.category ?? 'dedicated-render-path';
      descriptors.push({ key, registry, index, metadata, category, packages: packages ?? [], previousSource: previous?.source ?? [] });
    }
  }
  const skip = new Set();
  prepareLandmarks({ skip });
  return { descriptors, treeClear: canonical(TREE_CLEAR), centreSkip: [...skip], catalog: manifest.hash,
    catalogDefinitions: entries.length };
}

function identitySet(inventory) {
  const { descriptors, treeClear, centreSkip } = inventory;
  return { descriptors: descriptors.map(({ key, metadata }) => ({ key, metadata })), treeClear, centreSkip };
}

const current = await load(args.get('--source') ?? repo);
const currentIdentity = identitySet(current);
const fingerprint = digest(currentIdentity);
assert.equal(current.descriptors.filter(item => item.registry === 'city').length, 255);
assert.equal(current.descriptors.filter(item => item.registry === 'centre').length, 10);
assert.equal(new Set(current.descriptors.map(item => item.key)).size, 265);
if (args.has('--before')) {
  const before = await load(args.get('--before'));
  const previous = identitySet(before);
  const changes = currentIdentity.descriptors.flatMap((entry, index) =>
    digest(entry) === digest(previous.descriptors[index]) ? [] : [{ before: previous.descriptors[index], after: entry }]);
  if (args.has('--out')) {
    const coverage = inventory => Object.fromEntries([...new Set(inventory.descriptors.map(item => item.category))]
      .sort().map(category => [category, inventory.descriptors.filter(item => item.category === category).length]));
    writeFileSync(args.get('--out'), JSON.stringify({ before, after: current, beforeFingerprint: digest(previous),
      afterFingerprint: fingerprint, changes, coverage: { before: coverage(before), after: coverage(current) } }, null, 2) + '\n');
  }
  assert.deepEqual(changes.map(change => change.after.key), [], 'ordered descriptor metadata changes');
  assert.deepEqual(currentIdentity.treeClear, previous.treeClear, 'ordered tree clearing regions');
  assert.deepEqual(currentIdentity.centreSkip, previous.centreSkip, 'centre building suppression');
} else if (!args.has('--capture')) {
  assert.equal(fingerprint, 'aca1e2fb30ec194b8f986efce8240e667ef1b764948a364b911b7fcd47eada4c');
}
console.log('265 landmark descriptors and world filters match', fingerprint);
