import assert from 'node:assert/strict';
import {
  MOVING_PART_PROFILES,
  computeAckermannAngles,
  createMovingPartsController,
  createVehicleLightingController,
} from '../../src/vehicles/moving-parts.js';

const close = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b} (eps=${eps})`);

// 1. Declarative profile structure
assert.deepEqual(Object.keys(MOVING_PART_PROFILES.car).sort(), ['frontLeftDoor', 'frontRightDoor', 'hood', 'trunk']);
assert.deepEqual(Object.keys(MOVING_PART_PROFILES.bus).sort(), ['centerDoor', 'frontDoor', 'rearDoor']);
assert.equal(MOVING_PART_PROFILES.lighting.blinkHz, 1.6);
assert.deepEqual(MOVING_PART_PROFILES.lighting.modes, ['off', 'low', 'high']);

// 2. Ackermann steering angles
assert.deepEqual(computeAckermannAngles(0), { left: 0, right: 0 });
assert.deepEqual(computeAckermannAngles(5e-5), { left: 0, right: 0 });
assert.deepEqual(computeAckermannAngles(-5e-5), { left: 0, right: 0 });
assert.deepEqual(computeAckermannAngles(Number.NaN), { left: 0, right: 0 });

const leftTurn = computeAckermannAngles(0.35);
assert.ok(leftTurn.left > 0 && leftTurn.right > 0, 'left turn angles should be positive');
assert.ok(leftTurn.left > 0.35 && leftTurn.right < 0.35, 'left turn: inner (left) wheel sharper than outer (right)');

const rightTurn = computeAckermannAngles(-0.35);
assert.ok(rightTurn.left < 0 && rightTurn.right < 0, 'right turn angles should be negative');
assert.ok(Math.abs(rightTurn.right) > 0.35 && Math.abs(rightTurn.left) < 0.35, 'right turn: inner (right) wheel sharper than outer (left)');
close(leftTurn.left, -rightTurn.right);
close(leftTurn.right, -rightTurn.left);

// 3. Moving parts controller (hinged + sliding)
function makeObj() {
  return { position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 } };
}

const carCtrl = createMovingPartsController(MOVING_PART_PROFILES.car);
const doorObj = makeObj();
const hoodObj = makeObj();
doorObj.rotation.y = 0.1; // non-zero rest offset
carCtrl.bind('frontLeftDoor', doorObj);
carCtrl.bind('hood', hoodObj);

assert.equal(carCtrl.getState('frontLeftDoor'), 'closed');
assert.equal(carCtrl.getObject('frontLeftDoor'), doorObj, 'moving component target is available for attached decals');
assert.equal(carCtrl.getObject('missing'), null);
assert.equal(carCtrl.getProgress('frontLeftDoor'), 0);
assert.equal(carCtrl.isAnyAnimating(), false);
assert.equal(carCtrl.step(0.016), false);

// Open hinged door to completion
const doorDef = MOVING_PART_PROFILES.car.frontLeftDoor;
carCtrl.open('frontLeftDoor');
assert.equal(carCtrl.getState('frontLeftDoor'), 'opening');
assert.equal(carCtrl.isAnyAnimating(), true);

// Non-animating hood should not be touched during step
hoodObj.rotation.x = 1.23;
assert.equal(carCtrl.step(doorDef.openDuration * 0.5), true);
assert.equal(hoodObj.rotation.x, 1.23, 'resting part should not be mutated by step()');
close(carCtrl.getProgress('frontLeftDoor'), 0.5);
close(doorObj.rotation.y, 0.1 + doorDef.maxAngle * 0.5);

// Mid-animation reversal: opening -> closing without jump
const progressBeforeReverse = carCtrl.getProgress('frontLeftDoor');
carCtrl.close('frontLeftDoor');
assert.equal(carCtrl.getState('frontLeftDoor'), 'closing');
close(carCtrl.getProgress('frontLeftDoor'), progressBeforeReverse);

carCtrl.step(doorDef.closeDuration * 0.25);
assert.equal(carCtrl.getState('frontLeftDoor'), 'closing');
assert.ok(carCtrl.getProgress('frontLeftDoor') < progressBeforeReverse, 'progress decreases while closing');

// Reverse again: closing -> opening -> open
carCtrl.toggle('frontLeftDoor');
assert.equal(carCtrl.getState('frontLeftDoor'), 'opening');
carCtrl.step(doorDef.openDuration * 2);
assert.equal(carCtrl.getState('frontLeftDoor'), 'open');
close(carCtrl.getProgress('frontLeftDoor'), 1);
close(doorObj.rotation.y, 0.1 + doorDef.maxAngle);
assert.equal(carCtrl.isAnyAnimating(), false);

// Toggle from open -> closing -> closed
carCtrl.toggle('frontLeftDoor');
assert.equal(carCtrl.getState('frontLeftDoor'), 'closing');
carCtrl.step(doorDef.closeDuration * 2);
assert.equal(carCtrl.getState('frontLeftDoor'), 'closed');
close(carCtrl.getProgress('frontLeftDoor'), 0);
close(doorObj.rotation.y, 0.1);

// Frame-rate independence (single large step vs 60 small steps)
const ctrlCoarse = createMovingPartsController(MOVING_PART_PROFILES.car);
const ctrlFine = createMovingPartsController(MOVING_PART_PROFILES.car);
const objCoarse = makeObj();
const objFine = makeObj();
ctrlCoarse.bind('trunk', objCoarse);
ctrlFine.bind('trunk', objFine);
ctrlCoarse.open('trunk');
ctrlFine.open('trunk');

const sampleTime = MOVING_PART_PROFILES.car.trunk.openDuration * 0.37;
ctrlCoarse.step(sampleTime);
for (let i = 0; i < 60; i++) ctrlFine.step(sampleTime / 60);
close(ctrlCoarse.getProgress('trunk'), ctrlFine.getProgress('trunk'), 1e-9);
close(objCoarse.rotation.x, objFine.rotation.x, 1e-9);

// Sliding bus doors
const busCtrl = createMovingPartsController(MOVING_PART_PROFILES.bus);
const busDoorObj = makeObj();
busDoorObj.position.z = 2.0;
busCtrl.bind('frontDoor', busDoorObj);
busCtrl.setTarget('frontDoor', true);
busCtrl.step(MOVING_PART_PROFILES.bus.frontDoor.openDuration);
assert.equal(busCtrl.getState('frontDoor'), 'open');
close(busDoorObj.position.z, 2.0 + MOVING_PART_PROFILES.bus.frontDoor.maxOffset);

// Disposal
carCtrl.open('hood');
assert.equal(carCtrl.isAnyAnimating(), true);
carCtrl.dispose();
assert.equal(carCtrl.isAnyAnimating(), false);
const hoodRotAfterDispose = hoodObj.rotation.x;
assert.equal(carCtrl.step(0.2), false);
assert.equal(carCtrl.open('hood'), null);
assert.equal(hoodObj.rotation.x, hoodRotAfterDispose, 'disposed controller must not mutate objects');

// 4. Vehicle lighting controller
const lights = createVehicleLightingController();
assert.equal(lights.lightsMode, 0);
assert.equal(lights.leftIndicator, false);
assert.equal(lights.rightIndicator, false);
assert.equal(lights.hazard, false);

// Cycle modes: 0 -> 1 -> 2 -> 0
assert.equal(lights.cycleLights(), 1);
assert.equal(lights.lightsMode, 1);
assert.equal(lights.cycleLights(), 2);
assert.equal(lights.cycleLights(), 0);

// Explicit setLightsMode (numeric & string)
assert.equal(lights.setLightsMode('high'), 2);
assert.equal(lights.lightsMode, 2);
assert.equal(lights.setLightsMode(0), 0);

// Ambient night turns low beams on even when lightsMode is 0
const dayOff = lights.getState(0, { braking: false, reversing: false, ambientNight: false });
assert.equal(dayOff.headlights, false);
assert.equal(dayOff.lowBeam, false);
assert.equal(dayOff.highBeam, false);
assert.equal(dayOff.brakeLights, false);
assert.equal(dayOff.reverseLights, false);

const nightAuto = lights.getState(0, { braking: true, reversing: true, ambientNight: true });
assert.equal(nightAuto.headlights, true);
assert.equal(nightAuto.lowBeam, true);
assert.equal(nightAuto.highBeam, false);
assert.equal(nightAuto.tailLights, true);
assert.equal(nightAuto.brakeLights, true);
assert.equal(nightAuto.reverseLights, true);

// Blink phase at 1.6 Hz (period = 0.625 s)
assert.equal(lights.isBlinkOn(0), true);
assert.equal(lights.isBlinkOn(0.15), true);
assert.equal(lights.isBlinkOn(0.32), false);
assert.equal(lights.isBlinkOn(0.625 + 0.05), true);

// Indicators are mutually exclusive
lights.toggleIndicator('left');
assert.equal(lights.leftIndicator, true);
assert.equal(lights.rightIndicator, false);
assert.equal(lights.getState(0.1).leftBlinker, true);
assert.equal(lights.getState(0.1).rightBlinker, false);
assert.equal(lights.getState(0.4).leftBlinker, false);

lights.toggleIndicator('right');
assert.equal(lights.leftIndicator, false);
assert.equal(lights.rightIndicator, true);
assert.equal(lights.getState(0.1).leftBlinker, false);
assert.equal(lights.getState(0.1).rightBlinker, true);

lights.toggleIndicator('right');
assert.equal(lights.rightIndicator, false);

// Hazard flashes both sides in sync with blink phase
lights.toggleHazard();
assert.equal(lights.hazard, true);
assert.equal(lights.getState(0.1).leftBlinker, true);
assert.equal(lights.getState(0.1).rightBlinker, true);
assert.equal(lights.getState(0.4).leftBlinker, false);
assert.equal(lights.getState(0.4).rightBlinker, false);

lights.toggleHazard();
assert.equal(lights.hazard, false);
assert.equal(lights.getState(0.1).leftBlinker, false);
assert.equal(lights.getState(0.1).rightBlinker, false);

console.log('Vehicle moving parts, Ackermann steering and lighting controller tests passed.');
