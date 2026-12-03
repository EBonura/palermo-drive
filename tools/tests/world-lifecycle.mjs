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
assert.match(registerPhysics, /const roofs = t\.roofs = new Map\(\)/,
  'physics registration allocates its partial-state marker before yielding');
assert.ok(registerPhysics.indexOf('const roofs = t.roofs = new Map()') < registerPhysics.indexOf('yield'),
  'partial-state marker exists before the first registration yield');
assert.match(registerPhysics, /t\.phys = true;/, 'physics becomes complete only after registration finishes');
assert.match(unregisterPhysics, /if \(!t\.phys && t\.roofs == null && !hasPendingSegs\) return;[\s\S]*t\.roofs = null;/,
  'physics teardown recognizes and clears partial roof state');
assert.match(unregisterPhysics, /wallGrid\.removeTile\(t\.k\); nameGrid\.removeTile\(t\.k\);[\s\S]*roadVerts\.length = w/,
  'physics teardown removes partial grid segments and road vertices');
assert.doesNotMatch(source, /physicsBuilding/, 'tile lifecycle does not duplicate partial state in a boolean');

console.log('world tile lifecycle guards passed');
