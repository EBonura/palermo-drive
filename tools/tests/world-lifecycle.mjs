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
const disposeObj = functionBody('function disposeObj(o) {');
const freeAfterUpload = functionBody('function freeAfterUpload(o, keepIndex) {');
const freeStep = functionBody('function freeStep() {');
const updateStart = source.indexOf('    update(dt, cam) {');
const updateEnd = source.indexOf('    stats() {', updateStart);
const update = source.slice(updateStart, updateEnd);
const placeStart = source.indexOf('  function* place(t, name, obj, tris) {');
const placeEnd = source.indexOf('  function setPart', placeStart);
const place = source.slice(placeStart, placeEnd);
const stopStart = source.indexOf('    stopStreaming() {');
const stopEnd = source.indexOf('    // Drop tile consumers', stopStart);
const stopStreaming = source.slice(stopStart, stopEnd);
assert.match(disposeObj, /worldReleased = true/, 'released meshes are invalidated before disposal');
assert.match(freeAfterUpload, /!m\.userData\.worldReleased/, 'late upload completion cannot enqueue a released mesh');
assert.match(freeStep, /if \(u\.worldReleased\)/, 'queued released meshes are removed before their buffers are accessed');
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
assert.ok(update.indexOf('if (streamingStopped) return;') < update.indexOf('drawTrams();'),
  'stopped streaming cannot schedule tile or tram work from later frames');
assert.match(stopStreaming, /tele = null;[\s\S]*closeEarlyDrive\(true\)[\s\S]*cancelPrefetch\(\)[\s\S]*abortAllFetches\(\)/,
  'permanent stop invalidates movement and cancels queued and active requests');
assert.match(place, /t\.pendingPart = obj;[\s\S]*setPart\(t, name, obj, tris\);\s*t\.pendingPart = null;/,
  'tile placement retains ownership across yields before a part is published');
assert.match(release, /const transient = new Set\(\[t\.pendingPart, t\.buildingGroup\]\);[\s\S]*for \(const obj of transient\) if \(obj\) disposeObj\(obj\);/,
  'tile release deduplicates and disposes all unpublished tile groups');
assert.match(source, /const bg = t\.buildingGroup = new THREE\.Group\(\)[\s\S]*yield\* buildBuildingsIter[\s\S]*yield\* place\(t, 'bldFull', bg\);\r?\n    t\.buildingGroup = null;/,
  'building ownership moves from task state to tile parts only after placement completes');
assert.match(source, /function resumeFromPageCache\(event\) \{[\s\S]*!event\.persisted/,
  'only a persisted bfcache page resumes suspended streaming');
assert.match(source, /if \(released\) return false;/,
  'completed release can be called again without disposing resources twice');
assert.match(source, /if \(hooks\.ground === worldGround\) hooks\.ground = previousHooks\.ground;[\s\S]*if \(hooks\.inCut === inCut\) hooks\.inCut = previousHooks\.inCut;/,
  'world release restores only hooks still owned by that world');

console.log('world tile lifecycle guards passed');
