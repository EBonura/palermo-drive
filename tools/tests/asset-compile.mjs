import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { compileAssets, syncAssetModule } from '../build/assets.mjs';
import { createHash } from 'node:crypto';
import { assetDefinition, entries, manifest } from '../../src/engine/assets/compiled.js';
import { assetDefinition as garageDefinition, entries as garageEntries } from '../../src/engine/assets/compiled-garage.js';

for (const { definition } of entries) assert.equal(assetDefinition(definition.id), definition);
for (const id of ['', 'missing-asset', 'zzzzzzz']) assert.equal(assetDefinition(id), undefined);
assert.equal(createHash('sha256').update(JSON.stringify(entries)).digest('hex'), manifest.hash);
const garageIds = new Set(garageEntries.map(({ definition }) => definition.id));
for (const id of ['garage-catalog', 'officina-furnishings', 'driver-profile', 'player-rig-vespa', 'player-rig-ape-front']) {
  assert.ok(garageIds.has(id));
}
assert.ok(!garageIds.has('traffic-presets'));
assert.equal(garageDefinition('traffic-presets'), undefined);
for (const entry of garageEntries) {
  const { definition } = entry;
  assert.equal(garageDefinition(definition.id), definition);
  assert.equal(assetDefinition(definition.id), definition);
  assert.ok(entries.includes(entry), 'the full catalog reuses the Garage entry');
  for (const dependency of definition.dependencies ?? []) assert.ok(garageIds.has(dependency));
}

const root = mkdtempSync(path.join(tmpdir(), 'pd-assets-'));
try {
  const dir = path.join(root, 'assets', 'definitions');
  mkdirSync(dir, { recursive: true });
  const materialFile = path.join(dir, 'material.json');
  const propFile = path.join(dir, 'prop.json');
  const [material] = JSON.parse(readFileSync('assets/definitions/materials.json', 'utf8'));
  const [prop] = JSON.parse(readFileSync('tools/tests/fixtures/asset-planter.json', 'utf8'));
  writeFileSync(materialFile, JSON.stringify([material]));
  writeFileSync(propFile, JSON.stringify([prop]));
  assert.throws(() => syncAssetModule(root, { check: true }), /stale/);
  const a = syncAssetModule(root);
  assert.equal(a.changed, true);
  const target = path.join(root, 'src', 'engine', 'assets', 'compiled.js');
  const garageTarget = path.join(root, 'src', 'engine', 'assets', 'compiled-garage.js');
  const written = statSync(target).mtimeMs;
  writeFileSync(materialFile, JSON.stringify([Object.fromEntries(Object.entries(material).reverse())], null, 2));
  assert.equal(syncAssetModule(root).changed, false);
  assert.equal(statSync(target).mtimeMs, written);
  assert.equal(syncAssetModule(root, { check: true }).code, a.code);
  writeFileSync(garageTarget, '');
  assert.throws(() => syncAssetModule(root, { check: true }), /stale/);
  assert.equal(syncAssetModule(root).changed, true);
  assert.equal(statSync(target).mtimeMs, written, 'refreshing one group leaves the other output intact');
  material.doubleSided = true;
  writeFileSync(materialFile, JSON.stringify([material]));
  const b = compileAssets(root);
  assert.notEqual(a.manifest.hash, b.manifest.hash);
  assert.notEqual(a.manifest.assets[prop.id], b.manifest.assets[prop.id], 'dependency changes invalidate the prop');
  assert.equal(a.sources['assets/definitions/prop.json'], b.sources['assets/definitions/prop.json']);
  const buildingRuntime = path.join(root, 'src', 'building-profile.js');
  writeFileSync(buildingRuntime, '');
  assert.throws(() => compileAssets(root), /missing required building profile building-facade-profile/);
  rmSync(buildingRuntime);
  const companion = structuredClone(prop);
  companion.placement.companion = { asset: material.id, distance: 0.9 };
  writeFileSync(propFile, JSON.stringify([companion]));
  assert.throws(() => compileAssets(root), /placement\.companion\.asset: expected a prop definition/);
  companion.placement.companion.asset = 'missing';
  writeFileSync(propFile, JSON.stringify([companion]));
  assert.throws(() => compileAssets(root), /placement\.companion\.asset: expected a declared prop dependency/);
  const airborne = structuredClone(prop);
  airborne.collider = { kind: 'bend', c: [[0, 0, 0.24]], thr: 3, tilt: 1.57, H: 0.9, fly: 5.5 };
  writeFileSync(propFile, JSON.stringify([airborne]));
  assert.throws(() => compileAssets(root), /collider\.m: invalid parameter for bend/);
  prop.geometry = [['invalid']];
  writeFileSync(propFile, JSON.stringify([prop]));
  assert.throws(() => compileAssets(root), /prop.json: asset test-planter, geometry: Unknown primitive/);
  const malformed = '{';
  writeFileSync(propFile, malformed);
  assert.throws(() => compileAssets(root), /prop.json:/);
} finally {
  rmSync(root, { recursive: true, force: true });
}
assert.equal(syncAssetModule(path.resolve('.'), { check: true }).changed, false);
console.log('Asset compilation, deterministic output, dependency hashes and stale diagnostics passed.');
