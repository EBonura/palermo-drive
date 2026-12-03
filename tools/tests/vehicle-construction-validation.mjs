import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const threeRoot = fileURLToPath(new URL('../build/node_modules/three/', import.meta.url));
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return { url: new URL('build/three.module.js', pathToFileURL(threeRoot)).href, shortCircuit: true };
    if (specifier.startsWith('three/addons/')) {
      return { url: new URL('examples/jsm/' + specifier.slice('three/addons/'.length), pathToFileURL(threeRoot)).href, shortCircuit: true };
    }
    return next(specifier, context);
  },
});

const THREE = await import('three');
const { mergeGeometries } = await import('three/addons/utils/BufferGeometryUtils.js');
const {
  listVehicleFamilies,
  buildParametricCar,
  buildParametricTrafficGeometry,
} = await import('../../src/vehicles/parametric-vehicles.js');
const {
  validateVehicleAssembly,
  verifyPdgRoundTrip,
} = await import('../../src/baking/geometry-validator.js');

const families = listVehicleFamilies();
assert.equal(families.length, 6, 'Expected all 6 parametric vehicle families');

const summary = {};

// 1. Positive verification across all 6 parametric car families + PDG1 round-trip
for (const familyId of families) {
  const car = buildParametricCar(familyId);
  const report = validateVehicleAssembly(THREE, car);
  assert.equal(
    report.ok,
    true,
    `${familyId} failed validateVehicleAssembly: ${JSON.stringify(report.errors, null, 2)}`,
  );
  assert.equal(report.metrics.duplicateCoplanarCount, 0, `${familyId} must have zero Z-fighting coplanar faces`);
  assert.ok(report.metrics.maxWindshieldApertureGapMm <= 1.0, `${familyId} windshield gap ${report.metrics.maxWindshieldApertureGapMm}mm > 1.0mm`);
  assert.ok(report.metrics.maxDoorFrameGapMm <= 1.0, `${familyId} door frame gap ${report.metrics.maxDoorFrameGapMm}mm > 1.0mm`);
  assert.ok(report.metrics.maxPillarOverhangMm <= 1.0, `${familyId} pillar overhang ${report.metrics.maxPillarOverhangMm}mm > 1.0mm`);

  // PDG1 round-trip verification on merged non-indexed car shell + baked traffic geometry
  const trafficGeo = buildParametricTrafficGeometry(familyId);
  for (const attr of ['position', 'normal', 'color', 'tint', 'panelSlot', 'wheelPivot']) {
    assert.ok(trafficGeo.attributes[attr], `${familyId} traffic geometry missing ${attr}`);
  }
  const pdg = verifyPdgRoundTrip(THREE, trafficGeo);
  assert.equal(pdg.ok, true, `${familyId} PDG1 round-trip mismatch`);

  summary[familyId] = {
    ...report.metrics,
    pdgBytes: pdg.byteLength,
  };

  trafficGeo.dispose();
  car.dispose();
}

// 2. Negative fault-injection tests on pilot 'modern-hatch'
const injectAndExpect = (label, expectedCode, mutator) => {
  const car = buildParametricCar('modern-hatch');
  try {
    mutator(car);
    const res = validateVehicleAssembly(THREE, car);
    assert.equal(res.ok, false, `Negative test "${label}" unexpectedly passed`);
    assert.ok(
      res.errors.some((e) => e.code === expectedCode),
      `Negative test "${label}" expected error "${expectedCode}", got: ${res.errors.map((e) => e.code).join(', ')}`,
    );
  } finally {
    car.dispose();
  }
};

injectAndExpect('misaligned windshield', 'aperture-glazing-gap', (car) => {
  const ws = car.groups.body.getObjectByName('windshield');
  ws.position.y += 0.025;
});

injectAndExpect('detached gasket', 'gasket-detached', (car) => {
  const g = car.groups.body.getObjectByName('windshieldGasket');
  g.position.z += 0.85;
});

injectAndExpect('pillar overhang above roof', 'pillar-overhang', (car) => {
  const p = car.groups.body.getObjectByName('frontPillar_L');
  p.position.y += 0.12;
});

injectAndExpect('door hinge panel overlap', 'door-hinge-misplaced', (car) => {
  const panel = car.groups.frontLeftDoor.getObjectByName('doorPanel');
  panel.position.z += 0.6;
});

injectAndExpect('door hinge wrong side', 'door-hinge-side-invalid', (car) => {
  car.groups.frontLeftDoor.position.x = -0.85;
});

injectAndExpect('wheel ground drift', 'wheel-ground-drift', (car) => {
  const w = car.groups.wheels.getObjectByName('wheelFL');
  w.position.y += 0.14;
});

injectAndExpect('mirror asymmetry', 'symmetry-mismatch', (car) => {
  const m = car.groups.mirrors.getObjectByName('mirror_L');
  m.position.x += 0.05;
});

injectAndExpect('misaligned compound collider', 'collider-misaligned', (car) => {
  car.collider.shapes[0].center[2] += 2.5;
});

injectAndExpect('mid-edge deformed glazing (corners intact)', 'aperture-glazing-gap', (car) => {
  const ws = car.groups.body.getObjectByName('windshield');
  const oldPos = ws.geometry.attributes.position.array;
  const extended = new Float32Array(oldPos.length + 3);
  extended.set(oldPos);
  // Inject a mid-edge bulge vertex between corners 0 and 1
  extended[oldPos.length] = 0;
  extended[oldPos.length + 1] = oldPos[1] + 0.04;
  extended[oldPos.length + 2] = oldPos[2] + 0.04;
  ws.geometry.setAttribute('position', new THREE.BufferAttribute(extended, 3));
});

injectAndExpect('rear windshield edge warp', 'rear-glazing-gap', (car) => {
  const rws = car.groups.body.getObjectByName('rearWindshield');
  rws.position.z -= 0.03;
});

injectAndExpect('open-door hinge sweep collision', 'door-hinge-sweep-collision', (car) => {
  const panel = car.groups.frontLeftDoor.getObjectByName('doorPanel');
  // Swing panel forward horizontally right across windshield plane
  panel.position.x -= 0.35;
  panel.position.y += 0.45;
  panel.position.z -= 0.1;
});

console.log('vehicle-construction-validation: ALL 6 families + 11 negative fault tests passed.');
console.log(JSON.stringify(summary, null, 2));
