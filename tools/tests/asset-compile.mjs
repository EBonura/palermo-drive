import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { compileAssets, syncAssetModule } from '../build/assets.mjs';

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
  const written = statSync(target).mtimeMs;
  writeFileSync(materialFile, JSON.stringify([Object.fromEntries(Object.entries(material).reverse())], null, 2));
  assert.equal(syncAssetModule(root).changed, false);
  assert.equal(statSync(target).mtimeMs, written);
  assert.equal(syncAssetModule(root, { check: true }).code, a.code);
  material.doubleSided = true;
  writeFileSync(materialFile, JSON.stringify([material]));
  const b = compileAssets(root);
  assert.notEqual(a.manifest.hash, b.manifest.hash);
  assert.notEqual(a.manifest.assets[prop.id], b.manifest.assets[prop.id], 'dependency changes invalidate the prop');
  assert.equal(a.sources['assets/definitions/prop.json'], b.sources['assets/definitions/prop.json']);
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
