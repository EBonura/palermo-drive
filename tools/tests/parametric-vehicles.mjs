import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import vehicleData from '../../assets/vehicles/vehicle-families.json' with { type: 'json' };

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
const { createMaterialRegistry } = await import('../../src/texture-engine.js');
const {
  VEHICLE_FAMILIES,
  RIM_PROFILES,
  listVehicleFamilies,
  listRimProfiles,
  getVehicleFamily,
  getRimProfile,
  buildParametricWheel,
  buildParametricCar,
} = await import('../../src/vehicles/parametric-vehicles.js');

const EXPECTED_FAMILIES = [
  'city-micro',
  'modern-hatch',
  'compact-suv',
  'station-wagon',
  'urban-coupe',
  'delivery-minivan',
];

const EXPECTED_RIMS = [
  'steel-standard',
  'classic-hubcap',
  'alloy-3-spoke',
  'alloy-5-spoke',
  'alloy-multi-spoke',
  'sport-mesh',
  'commercial-heavy',
  'bus-heavy',
  'moto-spoked',
  'bicycle-spoked',
  'kick-scooter',
];

const EXPECTED_GROUPS = [
  'body',
  'frontLeftDoor',
  'frontRightDoor',
  'hood',
  'trunk',
  'frontBumper',
  'rearBumper',
  'roof',
  'mirrors',
  'wheels',
];
const wheelTreadCounts = new Set();

// 1. Verify catalogs & immutability
assert.deepEqual(listVehicleFamilies().sort(), [...EXPECTED_FAMILIES].sort());
assert.deepEqual(listRimProfiles().sort(), [...EXPECTED_RIMS].sort());
assert.equal(getVehicleFamily('nonexistent'), null);
assert.equal(getRimProfile('nonexistent'), null);
assert.ok(Object.isFrozen(VEHICLE_FAMILIES));
assert.ok(Object.isFrozen(RIM_PROFILES));
assert.ok(Object.isFrozen(VEHICLE_FAMILIES['city-micro'].capabilities));
assert.ok(Object.isFrozen(VEHICLE_FAMILIES['city-micro'].defaultPalette));
assert.ok(Object.isFrozen(RIM_PROFILES['alloy-5-spoke']));
assert.throws(() => buildParametricCar('nonexistent'), RangeError);
assert.throws(() => buildParametricWheel('nonexistent', 0.3, 0.2), RangeError);

// 2. Verify all 6 car families build cleanly with distinct bounds, silhouettes, stats & capabilities
const boundsByFamily = new Map();
const silhouetteKeys = new Set();
let carVerticesTotal = 0, carTrianglesTotal = 0, wheelVerticesTotal = 0, wheelTrianglesTotal = 0;

for (const familyId of EXPECTED_FAMILIES) {
  const family = getVehicleFamily(familyId);
  assert.ok(family, `family ${familyId} should exist`);
  assert.equal(family.id, familyId);
  assert.equal(family.dimensions.length, 3);
  assert.ok(family.wheelbase > 0 && family.trackWidth > 0 && family.groundClearance > 0);
  assert.ok(family.hoodLength > 0 && family.roofHeight > 0 && family.windshieldSlope > 0);
  assert.ok(family.bodyRoundness >= 0.08 && family.bodyRoundness <= 0.15);
  assert.ok(family.paintFinish.roughness >= 0.38 && family.paintFinish.metalness <= 0.2);
  assert.ok(family.doorCount >= 2);
  assert.ok(family.exhaust && typeof family.exhaust.style === 'string' && family.exhaust.position.length === 3);
  assert.ok(typeof family.headlightShape === 'string' && typeof family.rearLightShape === 'string');
  assert.ok(getRimProfile(family.defaultRim), `defaultRim ${family.defaultRim} must exist`);

  const car = buildParametricCar(familyId);
  assert.ok(car.root instanceof THREE.Group);
  assert.equal(car.groups.body.getObjectByName('lowerHull').material.roughness, family.paintFinish.roughness);
  assert.equal(car.groups.body.getObjectByName('lowerHull').material.metalness, family.paintFinish.metalness);
  assert.ok(car.groups.hood.getObjectByName('hoodPanel').geometry.attributes.position.count > 60,
    `${familyId} sculpted panels should retain enough facets for the rounded profile`);
  const seamCount = car.groups.body.children.filter(child => child.name.startsWith('doorSeam_')).length;
  assert.equal(seamCount, family.doorCount >= 4 ? 6 : 4, `${familyId} door jamb seams`);
  const windshield = car.groups.body.getObjectByName('windshield');
  const rearWindshield = car.groups.body.getObjectByName('rearWindshield');
  assert.ok(windshield?.isMesh && rearWindshield?.isMesh, `${familyId} needs separate front and rear glazing`);
  assert.equal(windshield.material.transparent, true);
  assert.equal(windshield.material.side, THREE.DoubleSide);
  assert.ok(car.groups.body.getObjectByName('windshieldGasket'), `${familyId} windshield perimeter gasket`);
  const windshieldPositions = windshield.geometry.attributes.position;
  assert.ok(windshieldPositions.getY(2) > windshieldPositions.getY(0), `${familyId} windshield should rise to the roof`);
  assert.ok(windshieldPositions.getZ(2) < windshieldPositions.getZ(0), `${familyId} windshield should rake rearward`);
  assert.equal(car.groups.body.getObjectByName('greenhouse'), undefined, `${familyId} should not use a solid glass cabin box`);
  if (family.doorCount >= 4) {
    assert.ok(car.groups.body.getObjectByName('rearDoorWindow_L'), `${familyId} needs a left rear side window`);
    assert.ok(car.groups.body.getObjectByName('rearDoorWindow_R'), `${familyId} needs a right rear side window`);
    assert.ok(car.groups.body.getObjectByName('rearDoorWindow_LGasket'), `${familyId} rear side glass has a gasket`);
  }

  for (const groupName of EXPECTED_GROUPS) {
    assert.ok(car.groups[groupName] instanceof THREE.Group, `${familyId} missing group ${groupName}`);
    assert.ok(car.groups[groupName].children.length > 0, `${familyId} group ${groupName} should not be empty`);
  }
  assert.equal(car.groups.wheels.children.length, 4, `${familyId} must have 4 wheels`);

  // Validate capabilities
  assert.deepEqual(car.capabilities, {
    hasDoors: true,
    hasHood: true,
    hasTrunk: true,
    hasEngine: true,
    supportsHorn: true,
    supportsHeadlights: true,
    hasCockpit: true,
    supportsPedaling: false,
    supportsStanding: false,
  });

  // Validate stats
  assert.ok(Number.isInteger(car.stats.triangles) && car.stats.triangles > 500, `${familyId} triangles`);
  assert.ok(Number.isInteger(car.stats.vertices) && car.stats.vertices > 300, `${familyId} vertices`);
  carVerticesTotal += car.stats.vertices;
  carTrianglesTotal += car.stats.triangles;

  // Validate bounding box
  car.root.updateMatrixWorld(true);
  const roofBounds = new THREE.Box3().setFromObject(car.groups.roof.getObjectByName('roofPanel')).expandByScalar(0.06);
  for (const end of ['front', 'rear']) for (const side of ['L', 'R']) {
    const pillar = car.groups.body.getObjectByName(`${end}Pillar_${side}`);
    assert.ok(pillar, `${familyId} missing ${end} ${side} pillar`);
    const top = pillar.localToWorld(new THREE.Vector3(0, 0.5, 0));
    assert.ok(roofBounds.containsPoint(top), `${familyId} ${end} ${side} pillar must meet the roof`);
  }
  for (const group of [car.groups.frontLeftDoor, car.groups.frontRightDoor]) {
    const pane = group.getObjectByName('doorWindow');
    assert.ok(group.getObjectByName('doorWindowGasket'), `${familyId} door glass gasket should follow the hinged door`);
    const pos = pane.geometry.attributes.position;
    const topScaleX = familyId === 'delivery-minivan' ? 0.92 : familyId === 'urban-coupe' ? 0.78 : 0.84;
    const topScaleZ = familyId === 'delivery-minivan' ? 0.96 : familyId === 'station-wagon' ? 0.9 : 0.8;
    const cabinH = family.roofHeight - family.beltlineHeight;
    const lean = Math.min(0.45, family.windshieldSlope * cabinH * 0.85);
    for (let i = 0; i < pos.count; i++) {
      const point = pane.localToWorld(new THREE.Vector3().fromBufferAttribute(pos, i));
      const ny = ((point.y - family.beltlineHeight) / cabinH + 0.02) / 0.92;
      const halfLength = family.cabinLength * 0.5 * (1 + (topScaleZ - 1) * ny);
      const rear = family.cabinOffsetZ - halfLength;
      const front = family.cabinOffsetZ + halfLength - lean * ny;
      const side = family.dimensions[0] * 0.44 * (1 + (topScaleX - 1) * ny) + 0.008;
      assert.ok(Math.abs(Math.abs(point.x) - side) < 1e-5 && point.z >= rear - 1e-5 && point.z <= front + 1e-5,
        `${familyId} door glass must stay on the greenhouse surface`);
    }
  }
  const hull = car.groups.body.getObjectByName('lowerHull');
  const sideRay = new THREE.Raycaster();
  for (const z of [-family.wheelbase / 2, family.wheelbase / 2]) {
    sideRay.set(new THREE.Vector3(3, family.wheelRadius, z), new THREE.Vector3(-1, 0, 0));
    assert.equal(sideRay.intersectObject(hull).length, 0, `${familyId} wheel well intersects tire center`);
  }
  sideRay.set(new THREE.Vector3(3, family.wheelRadius, 0), new THREE.Vector3(-1, 0, 0));
  assert.ok(sideRay.intersectObject(hull).length > 0, `${familyId} lower shell must remain closed between wheel wells`);
  const box = new THREE.Box3().setFromObject(car.root);
  const size = new THREE.Vector3();
  box.getSize(size);

  assert.ok(Math.abs(box.min.y) < 0.03, `${familyId} should sit on ground y=0 (got minY=${box.min.y.toFixed(4)})`);
  assert.ok(size.x > 1.4 && size.x < 2.3, `${familyId} width out of range: ${size.x}`);
  assert.ok(size.y > 1.2 && size.y < 2.2, `${familyId} height out of range: ${size.y}`);
  assert.ok(size.z > 3.0 && size.z < 5.0, `${familyId} length out of range: ${size.z}`);

  boundsByFamily.set(familyId, size);
  const sig = `${size.x.toFixed(2)}x${size.y.toFixed(2)}x${size.z.toFixed(2)}`;
  assert.ok(!silhouetteKeys.has(sig), `duplicate bounding box signature ${sig} for ${familyId}`);
  silhouetteKeys.add(sig);

  car.door('front-left').open();
  assert.ok(Math.abs(car.groups.frontLeftDoor.rotation.y) > 0.5, `${familyId} door('front-left').open()`);
  car.door('front-left').close();
  assert.equal(car.groups.frontLeftDoor.rotation.y, 0, `${familyId} door('front-left').close()`);

  car.dispose();
}

// Verify relative silhouette distinctions across families
assert.ok(boundsByFamily.get('city-micro').z < boundsByFamily.get('modern-hatch').z, 'city-micro shorter than modern-hatch');
assert.ok(boundsByFamily.get('station-wagon').z > boundsByFamily.get('modern-hatch').z, 'station-wagon longer than modern-hatch');
assert.ok(boundsByFamily.get('urban-coupe').y < boundsByFamily.get('modern-hatch').y, 'urban-coupe lower than modern-hatch');
assert.ok(boundsByFamily.get('compact-suv').y > boundsByFamily.get('modern-hatch').y, 'compact-suv taller than modern-hatch');
assert.ok(boundsByFamily.get('delivery-minivan').y > boundsByFamily.get('compact-suv').y, 'delivery-minivan tallest');

// 3. Verify all 11 rim profiles build cleanly with valid geometry & radius bounds
for (const rimId of EXPECTED_RIMS) {
  const profile = getRimProfile(rimId);
  assert.ok(profile, `rim profile ${rimId} should exist`);
  assert.equal(typeof profile.spokes, 'number');
  assert.equal(typeof profile.spokeWidth, 'number');
  assert.equal(typeof profile.rimDepth, 'number');
  assert.equal(typeof profile.hubRadius, 'number');
  assert.equal(typeof profile.hasBrakeDisc, 'boolean');
  assert.equal(typeof profile.color, 'string');
  assert.equal(typeof profile.tireProfile, 'string');

  const testRadius = rimId === 'kick-scooter' ? 0.1 : rimId === 'bus-heavy' ? 0.5 : 0.32;
  const testWidth = rimId === 'bicycle-spoked' ? 0.04 : rimId === 'kick-scooter' ? 0.035 : 0.2;
  const wheel = buildParametricWheel(rimId, testRadius, testWidth);
  assert.ok(wheel instanceof THREE.Group);
  const treadProfile = vehicleData.tireContours[profile.tireProfile];
  const tirePositions = wheel.getObjectByName('tire').geometry.attributes.position;
  const treadRadii = [];
  for (let i = 0; i < tirePositions.count; i++) {
    if (Math.abs(tirePositions.getX(i)) < 1e-6) {
      treadRadii.push(Math.hypot(tirePositions.getY(i), tirePositions.getZ(i)));
    }
  }
  assert.ok(treadRadii.length >= Math.max(24, treadProfile.treadCount * 2 + 1),
    `${rimId} tread ring has enough low-poly samples`);
  assert.ok(Math.max(...treadRadii) - Math.min(...treadRadii) >= testRadius * treadProfile.treadDepth * 0.9,
    `${rimId} has molded groove relief in the tire surface`);
  wheelTreadCounts.add(treadProfile.treadCount);

  let meshCount = 0;
  let vertexCount = 0;
  let triangleCount = 0;
  wheel.traverse((obj) => {
    if (obj.isMesh && obj.geometry?.attributes?.position) {
      meshCount += 1;
      vertexCount += obj.geometry.attributes.position.count;
      triangleCount += obj.geometry.index ? obj.geometry.index.count / 3 : obj.geometry.attributes.position.count / 3;
    }
  });
  assert.ok(meshCount >= 4, `${rimId} should have multiple meshes (got ${meshCount})`);
  assert.ok(vertexCount > 100, `${rimId} should have contoured geometry (got ${vertexCount} verts)`);

  wheel.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(wheel);
  const size = new THREE.Vector3();
  box.getSize(size);
  const expectedDiam = testRadius * 2;
  assert.ok(Math.abs(size.y - expectedDiam) < testRadius * 0.08, `${rimId} Y diameter mismatch: ${size.y} vs ${expectedDiam}`);
  assert.ok(Math.abs(size.z - expectedDiam) < testRadius * 0.08, `${rimId} Z diameter mismatch: ${size.z} vs ${expectedDiam}`);
  assert.ok(size.x >= testWidth * 0.85 && size.x <= testWidth * 1.25, `${rimId} X width out of bounds: ${size.x} vs ${testWidth}`);

  const caliper = wheel.getObjectByName('brakeCaliper');
  const disc = wheel.getObjectByName('brakeDisc');
  if (profile.hasBrakeDisc) {
    assert.ok(disc, `${rimId} should have brakeDisc`);
    assert.ok(caliper && caliper.userData.stationary === true, `${rimId} should have stationary brakeCaliper`);
  } else {
    assert.equal(disc, undefined, `${rimId} should not have brakeDisc`);
    assert.equal(caliper, undefined, `${rimId} should not have brakeCaliper`);
  }

  wheelVerticesTotal += vertexCount;
  wheelTrianglesTotal += triangleCount;
  wheel.dispose();
}
assert.ok(wheelTreadCounts.size >= 6, 'tire categories keep distinct tread pitches');

// 4. Verify independent componentColors override without mutating immutable profiles
const originalPaletteSnapshot = JSON.stringify(VEHICLE_FAMILIES['modern-hatch'].defaultPalette);
const customCar = buildParametricCar('modern-hatch', {
  bodyColor: '#ffffff',
  componentColors: {
    frontLeftDoor: '#d62828',
    hood: '#1d4ed8',
    frontBumper: '#f59e0b',
  },
});

const getMeshHex = (group, meshName) => {
  const mesh = group.getObjectByName(meshName);
  assert.ok(mesh && mesh.isMesh, `expected mesh ${meshName}`);
  return `#${mesh.material.color.getHexString()}`;
};

assert.equal(getMeshHex(customCar.groups.body, 'lowerHull'), '#ffffff');
assert.equal(getMeshHex(customCar.groups.frontRightDoor, 'doorPanel'), '#ffffff');
assert.equal(getMeshHex(customCar.groups.frontLeftDoor, 'doorPanel'), '#d62828');
assert.equal(getMeshHex(customCar.groups.hood, 'hoodPanel'), '#1d4ed8');
assert.equal(getMeshHex(customCar.groups.frontBumper, 'frontBumperMain'), '#f59e0b');
assert.equal(JSON.stringify(VEHICLE_FAMILIES['modern-hatch'].defaultPalette), originalPaletteSnapshot);
customCar.dispose();

// 5. Verify dispose() releases owned geometries & materials cleanly (and is idempotent)
const trackedCar = buildParametricCar('urban-coupe');
const geometries = new Set();
const materials = new Set();
const disposedGeometries = new Set();
const disposedMaterials = new Set();

trackedCar.root.traverse((obj) => {
  if (obj.isMesh) {
    if (obj.geometry && !geometries.has(obj.geometry)) {
      geometries.add(obj.geometry);
      obj.geometry.addEventListener('dispose', () => disposedGeometries.add(obj.geometry));
    }
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (mat && !materials.has(mat)) {
        materials.add(mat);
        mat.addEventListener('dispose', () => disposedMaterials.add(mat));
      }
    }
  }
});

trackedCar.dispose();
assert.equal(disposedGeometries.size, geometries.size, 'all owned geometries should be disposed');
assert.equal(disposedMaterials.size, materials.size, 'all owned materials should be disposed');
// Idempotent second dispose
trackedCar.dispose();

// Verify shared external material registry refCount lifecycle
const sharedRegistry = createMaterialRegistry({ maxEntries: 64 });
const sharedCarA = buildParametricCar('city-micro', { materialRegistry: sharedRegistry });
const sharedCarB = buildParametricCar('city-micro', { materialRegistry: sharedRegistry });
assert.ok(sharedRegistry.size() > 0);
const cityPaintFinish = VEHICLE_FAMILIES['city-micro'].paintFinish;
const paintKey = `car:paint:${VEHICLE_FAMILIES['city-micro'].defaultPalette.body}:${cityPaintFinish.roughness}:${cityPaintFinish.metalness}`;
assert.ok(sharedRegistry.refCount(paintKey) > 0, 'shared registry should track paint refCount');
sharedCarA.dispose();
assert.ok(sharedRegistry.refCount(paintKey) > 0, 'shared material stays referenced while car B is alive');
sharedCarB.dispose();
assert.equal(sharedRegistry.refCount(paintKey), 0, 'shared material refCount returns to 0 after all cars dispose');
sharedRegistry.dispose();

console.log(`Parametric totals: cars ${carVerticesTotal} vertices / ${carTrianglesTotal} triangles; wheels ${wheelVerticesTotal} vertices / ${Math.round(wheelTrianglesTotal)} triangles.`);
console.log(`Parametric vehicles verified: ${EXPECTED_FAMILIES.length} car families, ${EXPECTED_RIMS.length} rim profiles, componentColors overrides, and dispose() lifecycle.`);
