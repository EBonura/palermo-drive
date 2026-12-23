// node tools/tests/traffic-lists.mjs
// The triangle list made again from a welded model (src/core/core.js unweld) is the one it came from, number for number, for every kind of attribute the traffic models have.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const url = new URL('../build/node_modules/three/build/three.module.js', import.meta.url).href;
registerHooks({ resolve: (name, context, next) => name === 'three' ? { url, shortCircuit: true } : next(name, context) });
globalThis.window ??= { PALERMO_DATA: { bounds: [-1000, -1000, 1000, 1000] } }; globalThis.location ??= { search: '' }; globalThis.document ??= { getElementById: () => null };
const THREE = await import('three'), { weldModel, unweld } = await import('../../src/core/core.js');
const list = new THREE.TorusKnotGeometry(1, .3, 60, 8).toNonIndexed(), n = list.attributes.position.count;
list.deleteAttribute('uv');
list.setAttribute('surf', new THREE.BufferAttribute(Float32Array.from({ length: n * 2 }, (_, i) => i % 5), 2));
list.setAttribute('tint', new THREE.BufferAttribute(Uint8Array.from({ length: n }, (_, i) => (i / 9 | 0) & 1), 1));
list.setAttribute('wheelPivot', new THREE.BufferAttribute(new Float32Array(n * 4).fill(-1), 4));
const before = list.clone(), welded = weldModel(list);
welded.setAttribute('wheelMotion', new THREE.InstancedBufferAttribute(new Float32Array(8), 2));   // what the street's pool adds
const after = unweld(welded);
welded.deleteAttribute('wheelMotion');
assert(welded.index && welded.attributes.position.count < n); assert.equal(after.index, null);
assert.deepEqual(Object.keys(after.attributes), Object.keys(before.attributes));
for (const [k, a] of Object.entries(before.attributes)) {
  const b = after.attributes[k]; assert.equal(b.array.constructor, a.array.constructor); assert.equal(b.itemSize, a.itemSize); assert.equal(b.array.length, a.array.length);
  for (let i = 0; i < a.array.length; i++) assert(a.array[i] === b.array[i], k + ' ' + i);
}

// A distance mesh whose numbers went after the upload gets the same ones back (src/vehicles/detail.js).
const { distanceMesh, drawnOnly, refillLevels } = await import('../../src/vehicles/detail.js');
const low = distanceMesh(welded, 200), all = [...Object.values(low.attributes), low.index], kept = all.map(a => a.array.slice());
assert.notEqual(low, welded); drawnOnly(welded, low);
for (let round = 0; round < 2; round++) {
  for (const a of all) a.onUploadCallback();
  assert(all.every(a => a.array === null)); assert(welded.attributes.position.array);
  refillLevels();
  all.forEach((a, i) => assert.deepEqual(a.array, kept[i]));
}
console.log('unweld gives back the same triangle list, and a freed distance mesh the same numbers');
