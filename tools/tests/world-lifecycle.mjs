import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../../src/world.js', import.meta.url), 'utf8');
const functionBody = (signature) => {
  const start = source.indexOf(signature);
  assert.notEqual(start, -1, signature + ' exists');
  const next = source.indexOf('\n  function', start + signature.length);
  return source.slice(start, next === -1 ? source.length : next);
};

const downgrade = functionBody('function* downgrade(t) {');
const release = functionBody('function release(t) {');
const registerPhysics = functionBody('function* registerPhysics(t) {');
const unregisterPhysics = functionBody('function unregisterPhysics(t) {');
assert.match(downgrade, /hooks\.occ\?\.drop\(t\)/, 'downgrade drops the tile occlusion grid');
assert.match(release, /hooks\.occ\?\.drop\(t\)/, 'release drops the tile occlusion grid');
assert.ok(release.indexOf('hooks.occ?.drop(t)') < release.indexOf('onTileDrop(t.k)'),
  'release drops occlusion before other tile teardown');
assert.match(registerPhysics, /t\.physicsBuilding = true/, 'physics registration marks its in-progress state');
assert.match(registerPhysics, /t\.phys = true; t\.physicsBuilding = false/,
  'physics registration clears its in-progress state on completion');
assert.match(unregisterPhysics, /t\.roofs = null;[\s\S]*if \(!t\.phys && !t\.physicsBuilding && !hasPendingSegs\) return;/,
  'physics teardown clears partial roofs and checks the in-progress state');
assert.match(unregisterPhysics, /t\.physicsBuilding = false;[\s\S]*roadVerts\.length = w/,
  'physics teardown clears partial road vertices');

console.log('world tile lifecycle guards passed');
