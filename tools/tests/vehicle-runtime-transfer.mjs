import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

const threeUrl = new URL('../build/node_modules/three/build/three.module.js', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return { url: threeUrl.href, shortCircuit: true };
    return next(specifier, context);
  },
});

const THREE = await import(threeUrl.href);
const {
  TWO_WHEEL_MODELS,
  listTwoWheelModels,
  getTwoWheelerDrivingProfile,
  buildTwoWheeler,
} = await import('../../src/vehicles/two-wheel-builder.js');
const {
  generateVehicleAppearance,
  attachDecalToTarget,
  disposeDecalCache,
} = await import('../../src/vehicles/appearance-engine.js');

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const vehiclePath = fileURLToPath(new URL('../../src/vehicles/vehicle.js', import.meta.url));
const twoWheelBuilderPath = fileURLToPath(new URL('../../src/vehicles/two-wheel-builder.js', import.meta.url));

// 1. Syntax check both owned runtime modules
execFileSync(process.execPath, ['--check', twoWheelBuilderPath], { cwd: repoRoot, stdio: 'pipe' });
execFileSync(process.execPath, ['--check', vehiclePath], { cwd: repoRoot, stdio: 'pipe' });

// 2. Verify getTwoWheelerDrivingProfile for scooters, motorcycles, bicycles, and e-scooters
assert.equal(getTwoWheelerDrivingProfile('unknown-model'), null, 'Unknown model should return null');

const expectedPostureByCategory = {
  scooter: 'seated-scooter',
  motorcycle: 'seated-moto',
  bicycle: 'pedaling-bike',
  'e-scooter': 'standing-escooter',
};

const sampleByCategory = {
  scooter: 'urban-scooter',
  motorcycle: 'sport-moto',
  bicycle: 'city-bike',
  'e-scooter': 'urban-e-scooter',
};

for (const [category, modelId] of Object.entries(sampleByCategory)) {
  const profile = getTwoWheelerDrivingProfile(modelId);
  assert.ok(profile, `Expected profile for ${modelId}`);
  const model = TWO_WHEEL_MODELS[modelId];
  assert.equal(profile.maxSpeed, model.movement.maxSpeed);
  assert.equal(profile.accel, model.movement.accel);
  assert.equal(profile.brake, model.movement.brake);
  assert.equal(profile.maxLean, model.movement.maxLean);
  assert.equal(profile.maxSteer, model.movement.maxSteer);
  assert.equal(profile.wheelRadius, model.wheelRadius);
  assert.equal(profile.posture, expectedPostureByCategory[category]);
  assert.deepEqual(profile.capabilities, model.capabilities);
  assert.equal(profile.capabilities.hasDoors, false);
  assert.equal(profile.capabilities.hasCockpit, false);
  assert.equal(profile.capabilities.supportsPedaling, category === 'bicycle');
  assert.equal(profile.capabilities.supportsStanding, category === 'e-scooter');
}

// Validate every model in the catalog has a well-formed driving profile
for (const model of listTwoWheelModels()) {
  const profile = getTwoWheelerDrivingProfile(model.id);
  assert.ok(profile, `Profile missing for ${model.id}`);
  for (const field of ['maxSpeed', 'accel', 'brake', 'maxLean', 'maxSteer', 'wheelRadius']) {
    assert.ok(Number.isFinite(profile[field]) && profile[field] > 0, `${model.id}.${field} must be > 0`);
  }
  assert.equal(profile.posture, expectedPostureByCategory[model.category]);
  assert.equal(profile.capabilities.hasDoors, false);
  assert.equal(profile.capabilities.hasCockpit, false);
}

// Sanity check relative performance across categories
assert.ok(
  getTwoWheelerDrivingProfile('sport-moto').maxSpeed > getTwoWheelerDrivingProfile('urban-scooter').maxSpeed,
  'Motorcycle should be faster than urban scooter',
);
assert.ok(
  getTwoWheelerDrivingProfile('urban-scooter').maxSpeed > getTwoWheelerDrivingProfile('city-bike').maxSpeed,
  'Urban scooter should be faster than city bicycle',
);
assert.ok(
  getTwoWheelerDrivingProfile('city-bike').maxSpeed > getTwoWheelerDrivingProfile('urban-e-scooter').maxSpeed,
  'City bicycle should be faster than urban e-scooter',
);

// 3. Verify src/vehicles/vehicle.js imports, runtime mounting, capability gating, and appearance transfer
const vehicleSource = readFileSync(vehiclePath, 'utf8');

assert.match(
  vehicleSource,
  /import\s*\{[^}]*\bbuildTwoWheeler\b[^}]*\bgetTwoWheelerDrivingProfile\b[^}]*\}\s*from\s*['"]\.\/two-wheel-builder\.js['"]/,
  'vehicle.js must import buildTwoWheeler and getTwoWheelerDrivingProfile from ./two-wheel-builder.js',
);
assert.match(
  vehicleSource,
  /import\s*\{[^}]*\battachDecalToTarget\b[^}]*\bgenerateVehicleAppearance\b[^}]*\}\s*from\s*['"]\.\/appearance-engine\.js['"]/,
  'vehicle.js must import attachDecalToTarget and generateVehicleAppearance from ./appearance-engine.js',
);

for (const token of [
  'mountTwoWheeler',
  'dismountTwoWheeler',
  'twoWheelerRig.pose',
  'car.capabilities',
  'car.riderPosture',
  'hasDoors === false',
  'hasCockpit === false',
  'street?.appearance',
  'car.appearance',
  'appearance.plateText',
  'appearance.decals',
  'attachDecalToTarget',
  'clearAttachedDecals',
]) {
  assert.ok(vehicleSource.includes(token), `vehicle.js must contain ${token}`);
}

// Verify capability gating appears in all four door/hood/trunk interaction functions and cockpitAnchor
const toggleDoorsSection = vehicleSource.slice(
  vehicleSource.indexOf('function toggleDoors()'),
  vehicleSource.indexOf('function toggleHoodTrunk()'),
);
assert.ok(toggleDoorsSection.includes('hasDoors === false'), 'toggleDoors must gate on hasDoors');

const toggleHoodSection = vehicleSource.slice(
  vehicleSource.indexOf('function toggleHoodTrunk()'),
  vehicleSource.indexOf('function getVehiclePartPose()'),
);
assert.ok(toggleHoodSection.includes('hasHood === false'), 'toggleHoodTrunk must gate on hasHood');
assert.ok(toggleHoodSection.includes('hasTrunk === false'), 'toggleHoodTrunk must gate on hasTrunk');
assert.ok(!toggleHoodSection.includes('hasDoors === false'), 'hood and trunk must not depend on doors');

const nearestPromptSection = vehicleSource.slice(
  vehicleSource.indexOf('function getNearestPartPrompt('),
  vehicleSource.indexOf('function interactNearestPart('),
);
assert.ok(nearestPromptSection.includes('hasDoors === false'), 'getNearestPartPrompt must gate on hasDoors');

const interactSection = vehicleSource.slice(
  vehicleSource.indexOf('function interactNearestPart('),
  vehicleSource.indexOf('addEventListener(\'keydown\''),
);
assert.ok(interactSection.includes('hasDoors === false'), 'interactNearestPart must gate on hasDoors');

const cockpitSection = vehicleSource.slice(
  vehicleSource.indexOf('function cockpitAnchor()'),
  vehicleSource.indexOf('const camClear ='),
);
assert.ok(cockpitSection.includes('hasCockpit === false'), 'cockpitAnchor must gate on hasCockpit');

// 4. Verify appearance + decal transfer pipeline & clean disposal with real THREE objects
{
  const appearance = generateVehicleAppearance({
    vehicleId: 'delivery-van-test',
    seed: 'transfer-seed-42',
    overrides: {
      livery: 'arancine-express',
      plateText: '800A',
    },
  });
  assert.equal(appearance.plateText, '800A');
  assert.ok(Array.isArray(appearance.decals) && appearance.decals.length > 0, 'Commercial livery should provide decals');

  const target = new THREE.Group();
  const attached = [];
  for (const spec of appearance.decals) {
    const mesh = attachDecalToTarget(target, spec);
    assert.ok(mesh && mesh.isMesh, 'attachDecalToTarget should return a mesh');
    attached.push(mesh);
  }
  assert.equal(target.children.length, attached.length);

  // Clean disposal pattern matching vehicle.js
  for (const mesh of attached) {
    if (mesh.parent) mesh.parent.remove(mesh);
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
  assert.equal(target.children.length, 0);
  disposeDecalCache();
}

// 5. Verify mounted two-wheeler bicycle pedaling stops when coasting
{
  const bike = buildTwoWheeler('trekking-bike');
  assert.equal(bike.posture, 'pedaling-bike');
  assert.equal(bike.capabilities.hasDoors, false);
  assert.equal(bike.capabilities.hasCockpit, false);
  bike.pose({ distance: 0.4, dt: 0.05, speed: 8, steer: 0.1, leanAngle: 0.1, pedaling: true });
  const crankAfterPedal = bike.crankset.rotation.x;
  assert.ok(Math.abs(crankAfterPedal) > 0, 'Crankset should advance while pedaling');
  bike.pose({ distance: 0.4, dt: 0.05, speed: 8, steer: 0.1, leanAngle: 0.1, pedaling: false });
  assert.equal(bike.crankset.rotation.x, crankAfterPedal, 'Crankset must stop when coasting');
  bike.dispose();
}

console.log('Vehicle runtime transfer checks passed: driving profiles, two-wheeler mounting, capability gating, and appearance/decal transfer.');
