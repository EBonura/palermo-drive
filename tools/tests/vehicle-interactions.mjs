import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  MOVING_PART_PROFILES,
  computeAckermannAngles,
  createMovingPartsController,
  createVehicleLightingController,
} from '../../src/vehicles/moving-parts.js';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const vehiclePath = fileURLToPath(new URL('../../src/vehicles/vehicle.js', import.meta.url));

// 1. Syntax check src/vehicles/vehicle.js
execFileSync(process.execPath, ['--check', vehiclePath], { cwd: repoRoot, stdio: 'pipe' });

// 2. Verify license plate text list & key wiring in src/vehicles/vehicle.js
const vehicleSource = readFileSync(vehiclePath, 'utf8');
const plateCatalog = JSON.parse(readFileSync(new URL('../../assets/vehicles/license-plates.json', import.meta.url), 'utf8'));
const EXPECTED_PLATES = ['pigghia stu nummari i targa', '800A', 'SUCA', 'Cuinnutu'];
const plateWordsLower = new Set(plateCatalog.words.map(w => w.toLowerCase()));
for (const text of EXPECTED_PLATES) {
  assert.ok(plateWordsLower.has(text.toLowerCase()), `plate-generator catalog must include license plate text: ${text}`);
}
const plateGenSource = readFileSync(new URL('../../src/vehicles/plate-generator.js', import.meta.url), 'utf8');
for (const token of ['KeyL', 'BracketLeft', 'BracketRight', 'KeyX', 'KeyO', 'KeyK', 'computeAckermannAngles', 'frontPlate', 'rearPlate']) {
  assert.ok(vehicleSource.includes(token), `vehicle.js must reference ${token}`);
}
for (const token of ['LinearFilter', 'generateMipmaps = false']) {
  assert.ok(plateGenSource.includes(token), `plate-generator.js must reference ${token}`);
}

// 3. Lighting controller transitions (KeyL, BracketLeft, BracketRight, KeyX, brake, reverse)
const lights = createVehicleLightingController();
assert.equal(lights.lightsMode, 0);
let st = lights.getState(0.0);
assert.equal(st.headlights, false);
assert.equal(st.lowBeam, false);
assert.equal(st.highBeam, false);

// KeyL: off -> low -> high -> off
assert.equal(lights.cycleLights(), 1);
st = lights.getState(0.0);
assert.equal(st.lightsMode, 1);
assert.equal(st.lowBeam, true);
assert.equal(st.highBeam, false);
assert.equal(st.tailLights, true);

assert.equal(lights.cycleLights(), 2);
st = lights.getState(0.0);
assert.equal(st.lightsMode, 2);
assert.equal(st.lowBeam, true);
assert.equal(st.highBeam, true);

assert.equal(lights.cycleLights(), 0);
st = lights.getState(0.0, { ambientNight: true, braking: true, reversing: true });
assert.equal(st.lightsMode, 0);
assert.equal(st.effectiveLightsMode, 1);
assert.equal(st.lowBeam, true);
assert.equal(st.highBeam, false);
assert.equal(st.brakeLights, true);
assert.equal(st.reverseLights, true);

// BracketLeft & BracketRight exclusivity + 1.6 Hz blink phase (period = 0.625 s)
assert.equal(lights.toggleIndicator('left'), true);
assert.equal(lights.leftIndicator, true);
assert.equal(lights.rightIndicator, false);
assert.equal(lights.getState(0.05).leftBlinker, true);
assert.equal(lights.getState(0.05).rightBlinker, false);
assert.equal(lights.getState(0.35).leftBlinker, false);

assert.equal(lights.toggleIndicator('right'), true);
assert.equal(lights.leftIndicator, false);
assert.equal(lights.rightIndicator, true);
assert.equal(lights.getState(0.05).leftBlinker, false);
assert.equal(lights.getState(0.05).rightBlinker, true);
assert.equal(lights.getState(0.35).rightBlinker, false);

assert.equal(lights.toggleIndicator('right'), false);
assert.equal(lights.rightIndicator, false);

// KeyX: hazard lights blink both sides together
assert.equal(lights.toggleHazard(), true);
assert.equal(lights.getState(0.05).leftBlinker, true);
assert.equal(lights.getState(0.05).rightBlinker, true);
assert.equal(lights.getState(0.35).leftBlinker, false);
assert.equal(lights.getState(0.35).rightBlinker, false);
assert.equal(lights.toggleHazard(), false);
assert.equal(lights.getState(0.05).leftBlinker, false);
assert.equal(lights.getState(0.05).rightBlinker, false);

// 4. Moving parts transitions (KeyO doors, KeyK hood/trunk, stationary gate & auto-close when moving)
const movingParts = createMovingPartsController(MOVING_PART_PROFILES.car);
const CAR_PARTS = ['frontLeftDoor', 'frontRightDoor', 'hood', 'trunk'];
const pivots = Object.fromEntries(
  CAR_PARTS.map(id => [id, { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 } }]),
);
for (const id of CAR_PARTS) assert.equal(movingParts.bind(id, pivots[id]), true);

let vf = 0;
function triggerDoors() {
  if (Math.abs(vf) >= 1.2) return false;
  const l = movingParts.getState('frontLeftDoor'), r = movingParts.getState('frontRightDoor');
  const nextOpen = !(l === 'open' || l === 'opening' || r === 'open' || r === 'opening');
  movingParts.setTarget('frontLeftDoor', nextOpen);
  movingParts.setTarget('frontRightDoor', nextOpen);
  return nextOpen;
}
function triggerHoodTrunk() {
  if (Math.abs(vf) >= 1.2) return false;
  const h = movingParts.getState('hood'), t = movingParts.getState('trunk');
  const nextOpen = !(h === 'open' || h === 'opening' || t === 'open' || t === 'opening');
  movingParts.setTarget('hood', nextOpen);
  movingParts.setTarget('trunk', nextOpen);
  return nextOpen;
}
function tickAutoClose(dt) {
  if (Math.abs(vf) > 2.5) {
    for (const id of CAR_PARTS) {
      const s = movingParts.getState(id);
      if (s === 'open' || s === 'opening') movingParts.close(id);
    }
  }
  if (movingParts.isAnyAnimating()) movingParts.step(dt);
}

// Blocked when moving above stationary threshold
vf = 1.5;
assert.equal(triggerDoors(), false);
assert.equal(triggerHoodTrunk(), false);
assert.equal(movingParts.isAnyAnimating(), false);

// Open doors (KeyO) and hood/trunk (KeyK) while stationary
vf = 0;
assert.equal(triggerDoors(), true);
assert.equal(triggerHoodTrunk(), true);
assert.equal(movingParts.isAnyAnimating(), true);
for (let i = 0; i < 60; i++) tickAutoClose(1 / 60);
assert.equal(movingParts.isAnyAnimating(), false);
for (const id of CAR_PARTS) {
  assert.equal(movingParts.getState(id), 'open');
  assert.equal(movingParts.getProgress(id), 1);
}
assert.ok(pivots.frontLeftDoor.rotation.y < -1.0, 'left door swings outward (-y)');
assert.ok(pivots.frontRightDoor.rotation.y > 1.0, 'right door swings outward (+y)');
assert.ok(pivots.hood.rotation.x < -0.7, 'hood lifts upward (-x)');
assert.ok(pivots.trunk.rotation.x > 0.8, 'trunk lifts upward (+x)');

// Auto-close smoothly when driving (Math.abs(vf) > 2.5)
vf = 3.2;
tickAutoClose(1 / 60);
for (const id of CAR_PARTS) {
  assert.equal(movingParts.getState(id), 'closing');
}
for (let i = 0; i < 60; i++) tickAutoClose(1 / 60);
assert.equal(movingParts.isAnyAnimating(), false);
for (const id of CAR_PARTS) {
  assert.equal(movingParts.getState(id), 'closed');
  assert.equal(movingParts.getProgress(id), 0);
}
assert.equal(pivots.frontLeftDoor.rotation.y, 0);
assert.equal(pivots.frontRightDoor.rotation.y, 0);
assert.equal(pivots.hood.rotation.x, 0);
assert.equal(pivots.trunk.rotation.x, 0);

// 5. Ackermann front wheel steering geometry
const straight = computeAckermannAngles(0);
assert.deepEqual(straight, { left: 0, right: 0 });
const leftTurn = computeAckermannAngles(0.35);
assert.ok(leftTurn.left > leftTurn.right && leftTurn.right > 0, 'left turn makes inner left wheel sharper');
const rightTurn = computeAckermannAngles(-0.35);
assert.ok(rightTurn.right < rightTurn.left && rightTurn.left < 0, 'right turn makes inner right wheel sharper');

console.log('Vehicle interactions passed: syntax, plates, lighting, indicators, hazards, moving parts auto-close, Ackermann steering.');
