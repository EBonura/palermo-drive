// node tools/bench/traffic-shadow-view.mjs
import assert from 'node:assert/strict';
import { PerspectiveCamera, Frustum, Matrix4, Sphere, Vector3, MathUtils } from '../build/node_modules/three/build/three.module.js';
import { shadowReach, trafficView } from '../../src/traffic/shadow-view.js';

const camera = new PerspectiveCamera(60, 844 / 390, 0.2, 40000);
const frustum = new Frustum(), sweep = new Float64Array(6);
const sphere = new Sphere(), light = new Vector3(), start = new Vector3();
const random = () => MathUtils.seededRandom();
MathUtils.seededRandom(29);
let checked = 0, shadowOnly = 0, removed = 0;
for (let k = 0; k < 40; k++) {
  camera.rotation.set(-0.6 * random(), random() * 6.28, 0, 'YXZ');
  camera.position.set(100, 4, 500);
  camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  const elevation = k % 2 ? 0.07 : random() * 1.5;
  light.setFromSphericalCoords(1, Math.PI / 2 - elevation, random() * 6.28);
  shadowReach(frustum.planes, light, sweep);
  for (let i = 0; i < 2000; i++) {
    const flying = i % 10 === 0;
    const length = Math.min(80, (flying ? 60 : 4.5) / light.y);
    start.set(200 * random(), flying ? 60 * random() : 2, 400 + 200 * random());
    const radius = 2 + random() * 6;
    const view = trafficView(frustum.planes, sweep, start.x, start.y, start.z, radius, length);
    sphere.center.copy(start);
    sphere.radius = radius;
    assert.equal(view === 2, frustum.intersectsSphere(sphere));
    sphere.center.addScaledVector(light, -length / 2);
    sphere.radius += length / 2;
    const old = frustum.intersectsSphere(sphere);
    if (view) assert.ok(old);
    if (view === 1) shadowOnly++;
    if (!view && old) {
      removed++;
      sphere.radius = radius;
      for (let j = 0; j <= 64; j++) {
        sphere.center.copy(start).addScaledVector(light, -length * j / 64);
        assert.ok(!frustum.intersectsSphere(sphere));
      }
    }
    checked++;
  }
}
assert.ok(removed && shadowOnly);
console.log({ checked, shadowOnly, removed });
