import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const threeUrl = new URL('../build/node_modules/three/build/three.module.js', import.meta.url);
registerHooks({ resolve(specifier, context, next) {
  return specifier === 'three' ? { url: threeUrl.href, shortCircuit: true } : next(specifier, context);
} });
const THREE = await import(threeUrl.href);
const { createTwoWheelRiderBatch } = await import('../../src/vehicles/two-wheel-riders.js');
const { getTwoWheelModel } = await import('../../src/vehicles/two-wheel-builder.js');
const scene = new THREE.Scene(), texture = new THREE.Texture();
let textureDisposals = 0; texture.addEventListener('dispose', () => textureDisposals++);
const batch = createTwoWheelRiderBatch(scene, texture, 2);
const { mesh } = batch;
assert.equal(scene.children.length, 1);
const riders = [
  { modelId: 'urban-scooter', x: 10, y: 1, z: 20, heading: 0 },
  { modelId: 'sport-moto', x: 12, y: 1, z: 20, heading: 0 },
  { modelId: 'classic-moto', x: 14, y: 1, z: 20, heading: 0 },
];
assert.equal(batch.update(riders, { x: 10, z: 30 }), 2, 'Capacity is a hard bound');
const frame = mesh.geometry.getAttribute('riderFrame');
assert.equal(frame.getX(0), 0, 'Camera in front uses the front cell');
const matrix = new THREE.Matrix4(); mesh.getMatrixAt(0, matrix);
const origin = new THREE.Vector3().setFromMatrixPosition(matrix);
const seat = getTwoWheelModel('urban-scooter').riderAnchors.seat;
assert.ok(origin.distanceTo(new THREE.Vector3(10 + seat[0], 1 + seat[1], 20 + seat[2])) < 1e-5);
batch.update([riders[0]], { x: 10, z: 0 });
assert.equal(mesh.count, 1); assert.equal(frame.getX(0), 2, 'Camera behind uses the back cell');
batch.update([riders[0]], { x: 30, z: 20 });
assert.equal(frame.getX(0), 1, 'Side view uses the side cell');
batch.update([{ modelId: 'city-bike', x: 0, y: 0, z: 0, heading: 0 }], { x: 0, z: 1 });
assert.equal(mesh.count, 1, 'Bicycles use the shared rider batch');
const bikeMatrix = new THREE.Matrix4(); mesh.getMatrixAt(0, bikeMatrix);
const bikeOrigin = new THREE.Vector3().setFromMatrixPosition(bikeMatrix), bikeSeat = getTwoWheelModel('city-bike').riderAnchors.seat;
assert.ok(bikeOrigin.distanceTo(new THREE.Vector3(...bikeSeat)) < 1e-5, 'Bicycle rider remains anchored to the seat while the bike is pedaling');
const shader = { vertexShader: '#include <common>\n#include <uv_vertex>' };
mesh.material.onBeforeCompile(shader);
assert.match(shader.vertexShader, /riderFrame/); assert.match(shader.vertexShader, /vMapUv\.x/);
let geometryDisposals = 0, materialDisposals = 0;
mesh.geometry.addEventListener('dispose', () => geometryDisposals++);
mesh.material.addEventListener('dispose', () => materialDisposals++);
batch.dispose(); batch.dispose();
assert.equal(scene.children.length, 0); assert.equal(geometryDisposals, 1); assert.equal(materialDisposals, 1);
assert.equal(textureDisposals, 0, 'The caller retains ownership of the borrowed texture');
assert.throws(() => batch.update([], { x: 0, z: 0 }), /disposed/);
for (let i = 0; i < 10; i++) {
  const next = createTwoWheelRiderBatch(scene, texture, 1);
  assert.equal(next.update([riders[1]], { x: 25, z: 20 }), 1);
  next.dispose();
  assert.equal(scene.children.length, 0);
}
assert.equal(textureDisposals, 0);
texture.dispose(); assert.equal(textureDisposals, 1);
console.log('Two-wheel rider batch anchors, atlas direction, capacity and ownership checks passed.');
