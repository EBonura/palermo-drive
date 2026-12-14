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
const { VehicleRoot, distanceMesh } = await import('../../src/vehicles/detail.js');
const high = new THREE.SphereGeometry(0.5, 48, 32);
const low = distanceMesh(high);
assert.equal(distanceMesh(high), low);
assert.ok(low.index.count < high.index.count / 2);
assert.equal(low.attributes.uv.count, low.attributes.position.count);
assert.ok(low.attributes.position.array.every(Number.isFinite));
const root = new VehicleRoot(), camera = new THREE.PerspectiveCamera();
const body = new THREE.Mesh(high);
root.add(body);
root.track(body);
const { budgets } = await import('../../src/vehicles/detail.js');
camera.fov = 90;
for (const [distance, zoom, tier] of [[1.8,1,0],[3,1,0],[5,1,1],[10,1,2],[15,1,3],[12,1,3],[11,1,2],[32,1,4],[60,1,5],[16,4,1],[1.8,1,0]]) {
  camera.position.z = distance;
  camera.zoom = zoom;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  root.update(camera);
  assert.equal(root.tier,tier);
  assert.equal(body.geometry === distanceMesh(high,budgets[tier]),true);
}
root.inspect = true;
root.update(camera);
assert.equal(body.geometry === high,true);
// Inspection and extreme zoom must respect the same aggregate budget.
assert.equal(budgets[0],3000);
const tuned = new VehicleRoot();
for (let i=0; i<2; i++) {
  const m = new THREE.Mesh(high);
  tuned.add(m);
  tuned.track(m);
}
camera.position.z = .1;
camera.updateMatrixWorld();
for (const inspect of [false,true]) {
  tuned.inspect = inspect;
  tuned.update(camera);
  assert.equal(tuned.tier,0);
  assert.ok(tuned.children.reduce((n,m) => n + m.geometry.index.count/3,0) <= budgets[0]);
}
let disposals = 0;
low.addEventListener('dispose', () => disposals++);
high.dispose();
assert.equal(disposals, 1);
// A second lifetime must not dispose cached geometry from the first.
const rebuilt = distanceMesh(high);
assert.notEqual(rebuilt,low);
high.dispose();
assert.equal(disposals,1);
// Force growth of the scratch table and then revisit an unselected
// intermediate tier. It must use this geometry's keys, not another vehicle's.
const small = new THREE.SphereGeometry(.5,24,16).toNonIndexed();
distanceMesh(small,60);
distanceMesh(new THREE.SphereGeometry(1,80,64),130);
const again = distanceMesh(small,280);
const fresh = distanceMesh(small.clone(),280);
assert.deepEqual(again.index.array,fresh.index.array);
for (const key in fresh.attributes) assert.deepEqual(again.attributes[key].array,fresh.attributes[key].array);
const grouped=small.clone();
grouped.addGroup(0,grouped.attributes.position.count,0);
assert.equal(distanceMesh(grouped,60),grouped);
globalThis.location = { search: '?vehicleLOD=off' };
const disabled = await import('../../src/vehicles/detail.js?disabled');
assert.equal(disabled.distanceMesh(high), high);
console.log('Vehicle distance meshes OK');
