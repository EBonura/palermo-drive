import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
const {
  VEHICLE_FAMILIES,
  buildParametricTrafficGeometry,
} = await import('../../src/vehicles/parametric-vehicles.js');

const EXPECTED_FAMILIES = [
  'city-micro',
  'modern-hatch',
  'compact-suv',
  'station-wagon',
  'urban-coupe',
  'delivery-minivan',
];

// 1. Verify buildParametricTrafficGeometry for all 6 new civilian families
assert.throws(() => buildParametricTrafficGeometry('nonexistent'), RangeError);

for (const familyId of EXPECTED_FAMILIES) {
  const family = VEHICLE_FAMILIES[familyId];
  assert.ok(family, `expected family ${familyId} in VEHICLE_FAMILIES`);

  const geo = buildParametricTrafficGeometry(familyId);
  assert.ok(geo instanceof THREE.BufferGeometry, `${familyId} should return BufferGeometry`);
  assert.equal(geo.index, null, `${familyId} traffic geometry must be non-indexed`);

  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const col = geo.attributes.color;
  const tint = geo.attributes.tint;
  const pivot = geo.attributes.wheelPivot;

  assert.ok(pos && pos.itemSize === 3, `${familyId} missing position (vec3)`);
  assert.ok(norm && norm.itemSize === 3, `${familyId} missing normal (vec3)`);
  assert.ok(col && col.itemSize === 3, `${familyId} missing color (vec3)`);
  assert.ok(tint && tint.itemSize === 1, `${familyId} missing tint (float)`);
  assert.ok(pivot && pivot.itemSize === 4, `${familyId} missing wheelPivot (vec4)`);

  const count = pos.count;
  assert.ok(count > 1000 && count % 3 === 0, `${familyId} vertex count should be >1000 and multiple of 3 (got ${count})`);
  assert.equal(norm.count, count);
  assert.equal(col.count, count);
  assert.equal(tint.count, count);
  assert.equal(pivot.count, count);

  let paintableVerts = 0;
  let fixedVerts = 0;
  let nonWheelVerts = 0;
  let frontWheelVerts = 0;
  let rearWheelVerts = 0;
  const wheelKeys = new Set();

  const expectedR = family.wheelRadius;
  const expectedHalfWB = family.wheelbase * 0.5;
  const expectedHalfTrack = family.trackWidth * 0.5;

  for (let i = 0; i < count; i++) {
    assert.ok(Number.isFinite(pos.getX(i)) && Number.isFinite(pos.getY(i)) && Number.isFinite(pos.getZ(i)), `${familyId} finite pos`);
    assert.ok(Number.isFinite(norm.getX(i)) && Number.isFinite(norm.getY(i)) && Number.isFinite(norm.getZ(i)), `${familyId} finite normal`);

    const t = tint.getX(i);
    assert.ok(t === 0 || t === 1, `${familyId} tint must be 0 or 1 (got ${t})`);
    if (t === 1) {
      paintableVerts++;
      assert.ok(
        Math.abs(col.getX(i) - 1) < 1e-5 && Math.abs(col.getY(i) - 1) < 1e-5 && Math.abs(col.getZ(i) - 1) < 1e-5,
        `${familyId} paintable vertices must have white base color for instanceColor tinting`,
      );
    } else {
      fixedVerts++;
    }

    const px = pivot.getX(i);
    const py = pivot.getY(i);
    const pz = pivot.getZ(i);
    const pw = pivot.getW(i);

    if (px < 0) {
      assert.equal(px, -1);
      assert.equal(py, -1);
      assert.equal(pz, 0);
      assert.equal(pw, 0);
      nonWheelVerts++;
    } else {
      assert.ok(Math.abs(px - expectedR) < 1e-4, `${familyId} wheelPivot.x should equal wheelRadius`);
      assert.ok(Math.abs(Math.abs(py) - expectedHalfWB) < 1e-4, `${familyId} |wheelPivot.y| should equal wheelbase/2`);
      assert.ok(Math.abs(Math.abs(pw) - expectedHalfTrack) < 1e-4, `${familyId} |wheelPivot.w| should equal trackWidth/2`);
      assert.equal(t, 0, `${familyId} wheel vertices must have tint === 0`);
      if (py > 0) {
        assert.equal(pz, 1, `${familyId} front wheel must have isFront === 1`);
        frontWheelVerts++;
      } else {
        assert.equal(pz, 0, `${familyId} rear wheel must have isFront === 0`);
        rearWheelVerts++;
      }
      wheelKeys.add(`${Math.sign(pw)}:${Math.sign(py)}`);
    }
  }

  assert.ok(paintableVerts > 0, `${familyId} must have paintable (tint === 1) vertices`);
  assert.ok(fixedVerts > 0, `${familyId} must have fixed (tint === 0) vertices`);
  assert.ok(nonWheelVerts > 0, `${familyId} must have non-wheel vertices`);
  assert.ok(frontWheelVerts > 0, `${familyId} must have front wheel vertices`);
  assert.ok(rearWheelVerts > 0, `${familyId} must have rear wheel vertices`);
  assert.equal(wheelKeys.size, 4, `${familyId} must encode all 4 wheel pivots (FL, FR, RL, RR)`);

  assert.ok(geo.boundingBox && Math.abs(geo.boundingBox.min.y) < 0.03, `${familyId} traffic geometry should sit on y=0`);

  geo.dispose();
}

// 2. Verify src/traffic.js runtime integration wiring
const trafficSource = readFileSync(new URL('../../src/traffic.js', import.meta.url), 'utf8');

assert.match(
  trafficSource,
  /import\s*\{[^}]*\bgenerateVehicleAppearance\b[^}]*\}\s*from\s*['"]\.\/vehicles\/appearance-engine\.js['"]/,
  'src/traffic.js must import generateVehicleAppearance',
);
assert.match(
  trafficSource,
  /import\s*\{[^}]*\bbuildParametricTrafficGeometry\b[^}]*\bVEHICLE_FAMILIES\b[^}]*\}\s*from\s*['"]\.\/vehicles\/parametric-vehicles\.js['"]/,
  'src/traffic.js must import buildParametricTrafficGeometry and VEHICLE_FAMILIES',
);

for (const familyId of EXPECTED_FAMILIES) {
  assert.ok(trafficSource.includes(`'${familyId}'`), `src/traffic.js must reference family '${familyId}'`);
}

assert.match(
  trafficSource,
  /MODELS\[familyId\]\s*=\s*buildParametricTrafficGeometry\(familyId\)/,
  'src/traffic.js must register parametric models in MODELS via buildParametricTrafficGeometry',
);
assert.match(
  trafficSource,
  /WHEEL_ANIM_MODELS\[familyId\]\s*=\s*\{\s*radius:\s*family\.wheelRadius,\s*wheelbase:\s*family\.wheelbase\s*\}/,
  'src/traffic.js must register parametric models in WHEEL_ANIM_MODELS for wheelSpin/wheelSteer',
);

for (const institutional of ['polizia', 'carab', 'taxi', 'bus', 'teamBus']) {
  assert.ok(
    trafficSource.includes(`'${institutional}'`),
    `src/traffic.js must preserve institutional model '${institutional}'`,
  );
}
assert.match(
  trafficSource,
  /INSTITUTIONAL_MODELS/,
  'src/traffic.js must guard institutional models against appearance override',
);
assert.match(
  trafficSource,
  /generateVehicleAppearance\(\{[\s\S]*?vehicleId:\s*v\.id[\s\S]*?seed:\s*v\.id[\s\S]*?family:\s*v\.ty\.model/,
  'src/traffic.js must call generateVehicleAppearance({ vehicleId: v.id, seed: v.id, family: v.ty.model })',
);
assert.match(
  trafficSource,
  /v\.appearance\s*=\s*appearance/,
  'src/traffic.js must store appearance on spawned vehicle agent',
);
assert.match(
  trafficSource,
  /const\s+stolen\s*=\s*\{[\s\S]*?\bappearance\b/,
  'src/traffic.js must pass appearance in stolen vehicle object',
);

const TWO_WHEEL_MODELS = [
  'urban-scooter', 'sport-scooter', 'delivery-scooter', 'naked-moto', 'sport-moto', 'classic-moto',
  'city-bike', 'mountain-bike', 'trekking-bike', 'urban-e-scooter', 'commuter-e-scooter',
];
for (const modelId of TWO_WHEEL_MODELS) {
  assert.ok(trafficSource.includes(`model: '${modelId}'`), `traffic spawn profile must configure '${modelId}'`);
}
assert.match(trafficSource, /spawnWeight:\s*[\d.]+/, 'two-wheel spawn probabilities must be profile weighted');
assert.match(trafficSource, /if\s*\(e\.cycleway\)\s*return\s+pickW\(twoWheelChoices\(/,
  'cycleways should spawn only the configured bicycle and e-scooter profiles');
assert.match(trafficSource, /MODELS\[profile\.model\]\s*=\s*buildTwoWheelTrafficGeometry\(profile\.model\)/,
  'each configured two-wheeler must be registered in the live traffic model pool');
assert.match(trafficSource, /WHEEL_ANIM_MODELS\[profile\.model\]\s*=\s*\{\s*radius:\s*model\.wheelRadius,\s*wheelbase:\s*model\.wheelbase\s*\}/,
  'two-wheel traffic must reuse wheel spin and steering animation');
assert.match(trafficSource, /riderBatch\.update\(riderInstances,\s*\(cam\s*\|\|\s*camera\)\.position,\s*riderCount\)/,
  'moving NPCs should reuse the shared rider sprite batch');
assert.match(trafficSource, /trafficId:\s*v\.id[\s\S]*?twoWheeler:\s*twoWheel/,
  'takeover records must retain traffic identity and two-wheel model metadata');

console.log(`Traffic runtime integration verified: ${EXPECTED_FAMILIES.length} parametric cars and ${TWO_WHEEL_MODELS.length} moving two-wheel profiles, rider batch, animation, and takeover metadata.`);
