import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
const threeUrl = new URL('../build/node_modules/three/build/three.module.js', import.meta.url);
registerHooks({ resolve(specifier, context, next) {
  return specifier === 'three' ? { url: threeUrl.href, shortCircuit: true } : next(specifier, context);
} });
const THREE = await import(threeUrl.href);
globalThis.location = { search: '' };
const { buildTwoWheeler, getTwoWheelModel } = await import('../../src/vehicles/two-wheel-builder.js');
const { buildTwoWheelTrafficGeometry } = await import('../../src/vehicles/two-wheel-traffic.js');
const { createTwoWheelRiderBatch } = await import('../../src/vehicles/two-wheel-riders.js');
const { makeMaterial } = await import('../../assets/traffic/models.js');

const ids = ['urban-scooter', 'sport-scooter', 'delivery-scooter', 'naked-moto', 'sport-moto', 'classic-moto',
  'city-bike', 'mountain-bike', 'trekking-bike', 'urban-e-scooter', 'commuter-e-scooter'];
assert.throws(() => buildTwoWheelTrafficGeometry('invalid'), /Unsupported/);
for (const id of ids) {
  const model = getTwoWheelModel(id), rig = buildTwoWheeler(id), geometry = buildTwoWheelTrafficGeometry(id);
  let triangles = 0;
  rig.root.traverse(node => { if (node.isMesh) triangles += (node.geometry.index?.count ?? node.geometry.attributes.position.count) / 3 * (node.isInstancedMesh ? node.count : 1); });
  const count = geometry.attributes.position.count;
  assert.equal(count / 3, triangles, `${id} must retain all source triangles`);
  for (const key of ['normal', 'color', 'tint', 'panelSlot', 'wheelPivot']) assert.equal(geometry.attributes[key].count, count);
  const seen = new Set(), pivot = geometry.attributes.wheelPivot, tint = geometry.attributes.tint;
  for (let i = 0; i < count; i++) {
    const radius = pivot.getX(i), z = pivot.getY(i), flag = pivot.getZ(i);
    if (radius >= 0) {
      assert.equal(radius.toFixed(5), model.wheelRadius.toFixed(5));
      assert.equal(z.toFixed(5), (flag === 0 ? -model.wheelbase / 2 : model.wheelbase / 2).toFixed(5));
      seen.add(flag);
    }
  }
  assert.deepEqual([...seen].sort(), [0, 1, 2], `${id} needs rear spin, front spin and steering-only vertices`);
  rig.root.updateMatrixWorld(true);
  const brakeParts = ['scooter', 'motorcycle'].includes(model.category) || model.id === 'mountain-bike'
    ? [['frontBrakeCaliper', 2], ...(model.category === 'motorcycle' ? [['rearBrakeCaliper', -1]] : [])] : [];
  for (const [name, expected] of brakeParts) {
    const part = rig.root.getObjectByName(name);
    const vertex = new THREE.Vector3().fromBufferAttribute(part.geometry.getAttribute('position'), 0).applyMatrix4(part.matrixWorld);
    let matched = false;
    for (let i = 0; i < count; i++) {
      const p = geometry.attributes.position;
      if (Math.abs(p.getX(i) - vertex.x) < 1e-5 && Math.abs(p.getY(i) - vertex.y) < 1e-5 && Math.abs(p.getZ(i) - vertex.z) < 1e-5 && (expected < 0 ? pivot.getX(i) < 0 : pivot.getZ(i) === expected)) { matched = true; break; }
    }
    assert.ok(matched, `${id} ${name} must not spin with the wheel`);
  }
  assert.ok(tint.array.some(v => v === 1) && tint.array.some(v => v === 0));
  assert.ok(geometry.boundingBox && geometry.boundingSphere);
  const mesh = new THREE.InstancedMesh(geometry, makeMaterial(), 2);
  mesh.setMatrixAt(0, new THREE.Matrix4());
  let disposed = 0; geometry.addEventListener('dispose', () => disposed++);
  mesh.dispose(); geometry.dispose(); assert.equal(disposed, 1);
  rig.dispose();
}

const riderScene = new THREE.Scene(), riderTexture = new THREE.Texture();
const riders = createTwoWheelRiderBatch(riderScene, riderTexture, 4);
assert.equal(riders.update([
  { modelId: 'city-bike', x: 1, y: 2, z: 3, heading: 0, lean: 0.1, color: '#ff0000' },
  { modelId: 'urban-e-scooter', x: 4, y: 2, z: 6, heading: 1, lean: 0.05, color: '#00ff00' },
  { modelId: 'urban-scooter', x: 7, y: 2, z: 9, heading: 2, lean: 0.1 },
  { modelId: 'unknown', x: 0, y: 0, z: 0, heading: 0 },
], new THREE.Vector3(0, 0, 0)), 3, 'rider sprites should cover pedal, standing, and seated two-wheel categories');
const riderMatrix = new THREE.Matrix4();
riders.mesh.getMatrixAt(1, riderMatrix);
assert.ok(riderMatrix.elements[13] > 2.5, 'standing e-scooter rider should be positioned above its deck');
riders.dispose(); riderTexture.dispose();

// Test the shader contract itself as well as the geometry markers. Legacy
// flags 0 and 1 retain spin; flag 2 steers without applying wheel spin.
const shader = { vertexShader: '#include <common>\n#include <begin_vertex>\n#include <beginnormal_vertex>\n#include <color_vertex>' };
makeMaterial().onBeforeCompile(shader);
assert.equal((shader.vertexShader.match(/wheelPivot\.z < 1\.5/g) || []).length, 2);
assert.equal((shader.vertexShader.match(/wheelPivot\.z > 0\.5/g) || []).length, 2);
for (const [flag, spins, steers] of [[0, true, false], [1, true, true], [2, false, true]]) {
  assert.equal(flag < 1.5, spins);
  assert.equal(flag > 0.5, steers);
}
console.log('Two-wheel traffic geometry and wheel shader contract checks passed.');
