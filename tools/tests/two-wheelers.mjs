import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const threeUrl = new URL('../build/node_modules/three/build/three.module.js', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return { url: threeUrl.href, shortCircuit: true };
    return next(specifier, context);
  },
});

const THREE = await import(threeUrl.href);
const { advanceWheelSpin } = await import('../../src/vehicles/moving-parts.js');
const { getWheelieProfile } = await import('../../src/vehicles/two-wheel-dynamics.js');
const {
  TWO_WHEEL_MODELS,
  listTwoWheelModels,
  getTwoWheelModel,
  getRiderPose,
  buildTwoWheeler,
} = await import('../../src/vehicles/two-wheel-builder.js');

const close = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} != ${b}`);

// 1. Catalog structure, deep-freeze, and category counts
assert.ok(Object.isFrozen(TWO_WHEEL_MODELS), 'TWO_WHEEL_MODELS should be frozen');
const allModels = listTwoWheelModels();
assert.equal(allModels.length, 11, 'Expected 11 two-wheel models');
assert.equal(listTwoWheelModels('scooter').length, 3);
assert.equal(listTwoWheelModels('motorcycle').length, 3);
assert.equal(listTwoWheelModels('bicycle').length, 3);
assert.equal(listTwoWheelModels('e-scooter').length, 2);

assert.equal(getTwoWheelModel('nonexistent'), null);
assert.equal(getRiderPose('nonexistent'), null);
assert.throws(() => buildTwoWheeler('nonexistent'), /Unknown two-wheel model/);

const expectedPosture = {
  scooter: 'seated-scooter',
  motorcycle: 'seated-moto',
  bicycle: 'pedaling-bike',
  'e-scooter': 'standing-escooter',
};

const seenBounds = new Set();

// 2. Build and validate all 11 models
for (const model of allModels) {
  assert.ok(Object.isFrozen(model), `${model.id} should be frozen`);
  assert.ok(Object.isFrozen(model.capabilities), `${model.id}.capabilities should be frozen`);
  assert.ok(Object.isFrozen(model.riderAnchors), `${model.id}.riderAnchors should be frozen`);
  assert.equal(getTwoWheelModel(model.id), model);

  const riderPose = getRiderPose(model.id);
  assert.equal(riderPose.id, model.id);
  assert.equal(riderPose.posture, expectedPosture[model.category]);

  const rig = buildTwoWheeler(model.id);
  assert.equal(rig.root.name, model.id);
  assert.ok(rig.lean.isObject3D);
  assert.ok(rig.fork.isObject3D);
  assert.ok(rig.handlebar.isObject3D);
  assert.ok(rig.frontWheel.isObject3D);
  assert.ok(rig.rearWheel.isObject3D);
  assert.equal(rig.posture, expectedPosture[model.category]);

  if (getWheelieProfile(model.id).enabled) {
    const rear = new THREE.Vector3(), front = new THREE.Vector3();
    rig.root.updateMatrixWorld(true);
    rig.rearWheel.getWorldPosition(rear); rig.frontWheel.getWorldPosition(front);
    const rearY = rear.y, frontY = front.y;
    rig.pose({ wheelieAngle: getWheelieProfile(model.id).maxAngle * 0.75 });
    rig.root.updateMatrixWorld(true);
    rig.rearWheel.getWorldPosition(rear); rig.frontWheel.getWorldPosition(front);
    close(rear.y, rearY, 1e-5);
    assert.ok(front.y > frontY + 0.05, `${model.id} raises the front wheel around rear contact`);
  }

  if (model.category === 'bicycle') {
    assert.ok(rig.crankset && rig.crankset.isObject3D, `${model.id} should have a crankset`);
  } else {
    assert.equal(rig.crankset, null, `${model.id} should not have a crankset`);
  }
  if (model.category === 'scooter') {
    for (const name of ['frontIndicatorL', 'frontIndicatorR', 'rearIndicatorL', 'rearIndicatorR']) {
      const indicator = rig.root.getObjectByName(name);
      assert.ok(indicator?.isMesh, `${model.id} missing ${name}`);
      assert.equal(indicator.material.emissive.getHexString(), 'ff8a16');
    }
    if (model.id === 'delivery-scooter') {
      assert.ok(rig.root.getObjectByName('rearIndicatorL').position.z < -model.wheelbase / 2 - 0.27,
        'Delivery scooter rear indicators should clear the cargo box');
    }
  }

  // Capabilities
  const caps = rig.capabilities;
  assert.equal(caps.hasDoors, false);
  assert.equal(caps.hasHood, false);
  assert.equal(caps.hasTrunk, false);
  assert.equal(caps.hasCockpit, false);
  assert.equal(caps.supportsLeaning, true);
  assert.equal(caps.supportsPedaling, model.category === 'bicycle');
  assert.equal(caps.supportsStanding, model.category === 'e-scooter');
  assert.equal(caps.hasEngine, model.category === 'scooter' || model.category === 'motorcycle');

  // Rider anchors
  const anchors = rig.riderAnchors;
  const baseKey = model.category === 'e-scooter' ? 'deck' : 'seat';
  for (const key of [baseKey, 'leftHand', 'rightHand', 'leftFoot', 'rightFoot']) {
    assert.ok(Array.isArray(anchors[key]) && anchors[key].length === 3, `${model.id} missing anchor ${key}`);
    for (const n of anchors[key]) assert.ok(Number.isFinite(n), `${model.id} non-finite anchor ${key}`);
  }

  // Geometry stats & distinct world bounds
  assert.ok(rig.stats.triangles > 100, `${model.id} too few triangles: ${rig.stats.triangles}`);
  assert.ok(rig.stats.vertices > 100, `${model.id} too few vertices: ${rig.stats.vertices}`);

  rig.root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(rig.root);
  const size = new THREE.Vector3();
  box.getSize(size);
  assert.ok(size.x > 0.2 && size.y > 0.8 && size.z > 0.8, `${model.id} invalid bounds: ${size.toArray()}`);
  const boundKey = size.toArray().map(v => v.toFixed(3)).join(',');
  assert.ok(!seenBounds.has(boundKey), `Duplicate bounds for ${model.id}: ${boundKey}`);
  seenBounds.add(boundKey);

  rig.dispose();
}

// 3. Pose behavior: wheel spin (signed distance / radius), fork steer, lean, and bicycle crankset
{
  const moto = getTwoWheelModel('sport-moto');
  const rig = buildTwoWheeler('sport-moto');

  const d1 = 0.64;
  rig.pose({ distance: d1, speed: 12, dt: 0.05, steer: 0.25, leanAngle: -0.3 });
  const expected1 = advanceWheelSpin(0, d1, moto.wheelRadius);
  close(rig.frontWheel.rotation.x, expected1);
  close(rig.rearWheel.rotation.x, expected1);
  close(rig.fork.rotation.y, 0.25);
  close(rig.lean.rotation.z, -0.3);

  // Reverse motion decreases wheel angle by signed distance / radius
  const d2 = -0.32;
  rig.pose({ distance: d2, speed: -4, dt: 0.08, steer: 10, leanAngle: 10 });
  const expected2 = advanceWheelSpin(expected1, d2, moto.wheelRadius);
  close(rig.frontWheel.rotation.x, expected2);
  close(rig.rearWheel.rotation.x, expected2);
  // Steer & lean clamp to model limits
  close(rig.fork.rotation.y, moto.movement.maxSteer);
  close(rig.lean.rotation.z, moto.movement.maxLean);

  rig.dispose();
}

// 4. Bicycle crankset: rotates only when pedaling && speed > 0.1; stays stationary when coasting
{
  const bike = buildTwoWheeler('city-bike');
  assert.equal(bike.crankset.rotation.x, 0);

  // Pedaling while moving rotates crankset
  bike.pose({ distance: 0.5, dt: 0.1, speed: 5.0, steer: 0.1, leanAngle: 0.05, pedaling: true });
  const afterPedal = bike.crankset.rotation.x;
  assert.ok(bike.pedals.left && bike.pedals.right, 'Both pedals must be available to rider animation');
  close(bike.pedals.left.rotation.x, -afterPedal);
  close(bike.pedals.right.rotation.x, -afterPedal);
  close(bike.pedals.left.position.y, -bike.pedals.right.position.y);
  assert.ok(bike.frontWheel.getObjectByName('spokes').isInstancedMesh, 'Spokes should share a draw call');
  assert.ok(Math.abs(afterPedal) > 0.1, 'Crankset should rotate when pedaling at speed > 0.1');

  // Coasting while moving: wheels spin, crankset holds steady!
  const wheelBeforeCoast = bike.rearWheel.rotation.x;
  bike.pose({ distance: 0.5, dt: 0.1, speed: 5.0, steer: 0, leanAngle: 0, pedaling: false });
  assert.notEqual(bike.rearWheel.rotation.x, wheelBeforeCoast, 'Wheels should still spin while coasting');
  assert.equal(bike.crankset.rotation.x, afterPedal, 'Crankset must stay stationary when coasting');

  // Pedaling flag set but speed <= 0.1: crankset holds steady
  bike.pose({ distance: 0.005, dt: 0.1, speed: 0.05, steer: 0, leanAngle: 0, pedaling: true });
  assert.equal(bike.crankset.rotation.x, afterPedal, 'Crankset must stay stationary when speed <= 0.1');

  bike.dispose();
}

// Brake rotors spin with their wheel, but calipers belong to the steering fork or frame.
{
  const bike = buildTwoWheeler('sport-moto');
  const frontCaliper = bike.fork.getObjectByName('frontBrakeCaliper');
  const rearCaliper = bike.lean.getObjectByName('rearBrakeCaliper');
  assert.equal(frontCaliper.parent, bike.fork);
  assert.equal(rearCaliper.parent, bike.lean);
  bike.pose({ distance: 1, speed: 5, steer: 0.2 });
  assert.notEqual(bike.frontWheel.rotation.x, 0);
  assert.equal(frontCaliper.rotation.x, 0);
  assert.equal(rearCaliper.rotation.x, 0);
  bike.dispose();
}

// 5. Dispose cleans up all owned geometries and materials and detaches from parent
{
  const scene = new THREE.Scene();
  const rig = buildTwoWheeler('commuter-e-scooter');
  scene.add(rig.root);

  const geos = new Set();
  const mats = new Set();
  rig.root.traverse(node => {
    if (!node.isMesh) return;
    if (node.geometry) geos.add(node.geometry);
    if (Array.isArray(node.material)) node.material.forEach(m => mats.add(m));
    else if (node.material) mats.add(node.material);
  });

  assert.ok(geos.size > 0 && mats.size > 0);
  let disposedGeos = 0;
  let disposedMats = 0;
  for (const g of geos) {
    const orig = g.dispose.bind(g);
    g.dispose = () => { disposedGeos++; orig(); };
  }
  for (const m of mats) {
    const orig = m.dispose.bind(m);
    m.dispose = () => { disposedMats++; orig(); };
  }

  rig.dispose();
  assert.equal(disposedGeos, geos.size, 'All owned geometries should be disposed');
  assert.equal(disposedMats, mats.size, 'All owned materials should be disposed');
  assert.equal(rig.root.parent, null, 'Root should be detached from scene on dispose');

  // Idempotent second dispose
  rig.dispose();
  assert.equal(disposedGeos, geos.size);
  assert.equal(disposedMats, mats.size);
}

console.log('All 11 two-wheel models passed bounds, capabilities, pose, crankset coasting, and dispose checks.');
