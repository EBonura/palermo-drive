import assert from 'node:assert/strict';
import { shadowRuns } from '../../src/render/shadow-runs.js';
import { Box3, DirectionalLight, Vector3 } from '../build/node_modules/three/build/three.module.js';

const light = new DirectionalLight();
Object.assign(light.shadow.camera, { left: -160, right: 160, top: 160, bottom: -160, near: 1, far: 700 });
light.shadow.camera.updateProjectionMatrix();
const runs = { start: [], count: [], firsts: [999], counts: [123], n: 1 };
const boxes = [], reference = [];
let size = 0;
for (let x = -300; x <= 300; x += 30) {
  for (let z = -300; z <= 300; z += 30) {
    boxes.push(x, z, x+32, z+32, 30, -2);
    reference.push(new Box3(new Vector3(x,-2,z), new Vector3(x+32,30,z+32)));
    runs.start.push(size);
    const count = z === 0 ? 90 : 1500;
    runs.count.push(count);
    size += count;
  }
}
const saved = structuredClone(runs);
for (let angle = 0; angle < 6.28; angle += .1) {
  light.position.set(Math.sin(angle)*230, 200, Math.cos(angle)*230);
  light.updateMatrixWorld();
  light.shadow.updateMatrices(light);
  const frustum = light.shadow.getFrustum();
  const { n, firsts, counts } = shadowRuns(boxes, runs, frustum.planes);
  let end = 0, submitted = 0;
  for (let i = 0; i < n; i++) {
    assert.ok(firsts[i] >= end && counts[i] > 0);
    end = firsts[i] + counts[i];
    assert.ok(end <= size);
    submitted += counts[i];
  }
  assert.ok(submitted < size);
  for (let i = 0; i < reference.length; i++) {
    if (!frustum.intersectsBox(reference[i])) continue;
    const start = runs.start[i];
    assert.ok(firsts.subarray(0,n).some((s,j) => s <= start && s + counts[j] >= start + runs.count[i]));
  }
}
assert.deepEqual(runs, saved);
console.log('All light-intersecting sections retained at 63 sun angles, camera ranges unchanged');
