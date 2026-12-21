import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const threeUrl = new URL('../build/node_modules/three/build/three.module.js', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') {
      return { url: threeUrl.href, shortCircuit: true };
    }
    return next(specifier, context);
  },
});

const THREE = await import(threeUrl.href);
const { mergeParts, copyLandmarkGeometry } = await import('../../src/landmarks/parts.js');
const original = mergeParts([{
  count: 3, position: [0,0,0,1,0,0,0,1,0], normal: [0,0,1,0,0,1,0,0,1],
  color: [1,0,0,0,1,0,0,0,1], uv: [0,0,1,0,0,1],
}]);
original.setIndex([0,1,2]);
const cached = copyLandmarkGeometry(original);
original.index.array.reverse();
original.dispose();
const rebuilt = copyLandmarkGeometry(cached);
assert.deepEqual([...rebuilt.index.array], [0,1,2]);
assert.notEqual(cached.index.array.buffer, rebuilt.index.array.buffer);
for (const key of Object.keys(original.attributes)) {
  const a = original.attributes[key], b = rebuilt.attributes[key];
  assert.notEqual(a, b);
  assert.equal(a.array, b.array);
  assert.equal(a.itemSize, b.itemSize);
  assert.equal(a.normalized, b.normalized);
}
rebuilt.dispose();
assert.equal(cached.attributes.position.count, 3);
assert.equal(copyLandmarkGeometry(new THREE.BufferGeometry()).index, null);
console.log('Landmark vertex arrays shared, render state and triangle order isolated.');
