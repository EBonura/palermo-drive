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
assert.match(downgrade, /hooks\.occ\?\.drop\(t\)/, 'downgrade drops the tile occlusion grid');
assert.match(release, /hooks\.occ\?\.drop\(t\)/, 'release drops the tile occlusion grid');
assert.ok(release.indexOf('hooks.occ?.drop(t)') < release.indexOf('onTileDrop(t.k)'),
  'release drops occlusion before other tile teardown');

console.log('world tile lifecycle guards passed');
