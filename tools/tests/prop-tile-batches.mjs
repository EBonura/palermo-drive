import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const three = new URL('../build/node_modules/three/build/three.module.js', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    return next(specifier === 'three' ? three.href : specifier, context);
  },
});
const THREE = await import('three');
const { buildPropBatches, disposePropBatches } = await import('../../src/props/tile-batches.js');
const shared = new THREE.BoxGeometry(1, 1, 1);
const material = new THREE.MeshStandardMaterial({ vertexColors: true });
const resources = { models: { bench: { geo: shared, mat: 'std' } }, materials: { std: material } };
const trackDisposals = objects => {
  const counts = objects.map(() => 0);
  objects.forEach((object, index) => object.addEventListener('dispose', () => counts[index]++));
  return counts;
};
const sharedCounts = trackDisposals([shared, material]);
for (const cancelled of [false, true]) {
  const parent = new THREE.Group();
  const decals = [new THREE.PlaneGeometry(1, 1), new THREE.PlaneGeometry(2, 1)];
  const result = {
    buckets: { bench: new Map([[42, { m: [0, 0, 0, 0, 1], c: [] }]]) },
    decals,
  };
  const ownedCounts = trackDisposals(decals);
  const build = buildPropBatches(result, parent, { over: () => cancelled }, resources);
  const next = build.next();
  const [instance] = parent.children;
  assert.equal(instance.name, 'prop_bench');
  assert.equal(instance.geometry, shared);
  assert.equal(instance.material, material);
  assert.deepEqual([...instance.instanceColor.array], [1, 1, 1]);
  const instanceCounts = trackDisposals([instance]);
  if (cancelled) {
    assert.equal(next.done, false);
    assert.equal(parent.children.length, 1);
    build.return();
    disposePropBatches(parent, null, result);
  } else {
    assert.equal(next.done, true);
    assert.deepEqual(next.value.geos, decals);
    assert.equal(next.value.meshOf['bench|42'], instance);
    assert.deepEqual(parent.children.map(mesh => mesh.name), ['prop_bench', 'road_zebras', 'road_zebras']);
    disposePropBatches(parent, next.value, null);
  }
  assert.deepEqual(instanceCounts, [1]);
  assert.deepEqual(ownedCounts, [1, 1]);
  assert.deepEqual(sharedCounts, [0, 0]);
}
console.log('Completed and cancelled prop batches release tile resources and keep shared models.');
