import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  INTERACTION_DEFINITIONS,
  createInteractionEngine,
  resolveVehiclePartTarget,
} from '../../src/interaction-engine.js';
import {
  MOVING_PART_PROFILES,
  createMovingPartsController,
} from '../../src/vehicles/moving-parts.js';

// 1. Verify all required static interaction definitions exist with complete metadata
const REQUIRED_IDS = [
  'vehicle-enter',
  'vehicle-exit',
  'vehicle-steal',
  'vehicle-door-fl',
  'vehicle-door-fr',
  'vehicle-hood',
  'vehicle-trunk',
  'character-talk',
  'collectible-pickup',
  'mission-start',
  'garage-enter',
];

for (const id of REQUIRED_IDS) {
  const def = INTERACTION_DEFINITIONS[id];
  assert.ok(def, `missing interaction definition: ${id}`);
  assert.equal(def.id, id);
  assert.equal(typeof def.targetType, 'string');
  assert.equal(typeof def.labelIt, 'string');
  assert.equal(typeof def.labelEn, 'string');
  assert.equal(typeof def.distance, 'number');
  assert.equal(typeof def.priority, 'number');
  assert.ok(Array.isArray(def.requiredState), `${id}.requiredState must be an array`);
  assert.ok(Array.isArray(def.forbiddenState), `${id}.forbiddenState must be an array`);
  assert.equal(typeof def.actionId, 'string');
  assert.equal(typeof def.promptStyle, 'string');
}

for (const partDefId of ['vehicle-door-fl', 'vehicle-door-fr', 'vehicle-hood', 'vehicle-trunk']) {
  const anchor = INTERACTION_DEFINITIONS[partDefId].anchor;
  assert.ok(Array.isArray(anchor) && anchor.length === 3, `${partDefId} must define [x, y, z] anchor`);
}

// 2. Target registration, unregistration, position updates, active flags, and clearTargets
const engine = createInteractionEngine();
assert.equal(engine.registerTarget({ id: 'bad', interactionId: 'non-existent', x: 0, y: 0, z: 0 }), false);
assert.equal(engine.registerTarget({ id: 'npc-1', interactionId: 'character-talk', x: 1, y: 0, z: 0 }), true);
assert.equal(engine.registerTarget({ id: 'npc-inactive', interactionId: 'character-talk', x: 0.1, y: 0, z: 0, active: false }), true);

let nearest = engine.findNearest({ x: 0, y: 0, z: 0 }, { onFoot: true });
assert.equal(nearest?.targetId, 'npc-1', 'inactive target must be ignored');
assert.equal(nearest?.interactionId, 'character-talk');

// Move npc-1 out of range (> 2.8m)
assert.equal(engine.updateTargetPosition('npc-1', 10, 0, 0), true);
assert.equal(engine.findNearest({ x: 0, y: 0, z: 0 }, { onFoot: true }), null);

// Move npc-1 back in range and unregister it
assert.equal(engine.updateTargetPosition('npc-1', 1.2, 0, 0), true);
assert.equal(engine.findNearest({ x: 0, y: 0, z: 0 }, { onFoot: true })?.targetId, 'npc-1');
assert.equal(engine.unregisterTarget('npc-1'), true);
assert.equal(engine.unregisterTarget('npc-1'), false);
assert.equal(engine.findNearest({ x: 0, y: 0, z: 0 }, { onFoot: true }), null);

engine.clearTargets();

// 3. Priority ordering & distance tie-breaking
engine.registerTarget({ id: 'talk-close', interactionId: 'character-talk', x: 0.4, y: 0, z: 0 }); // priority 60
engine.registerTarget({ id: 'mission-farther', interactionId: 'mission-start', x: 2.0, y: 0, z: 0 }); // priority 90
engine.registerTarget({ id: 'pickup-mid', interactionId: 'collectible-pickup', x: 1.0, y: 0, z: 0 }); // priority 85

nearest = engine.findNearest({ x: 0, y: 0, z: 0 }, { onFoot: true });
assert.equal(nearest?.targetId, 'mission-farther', 'higher priority interaction wins within range');

// When mission is forbidden (inMission: true), collectible-pickup (priority 85) should win next
nearest = engine.findNearest({ x: 0, y: 0, z: 0 }, { onFoot: true, inMission: true });
assert.equal(nearest?.targetId, 'pickup-mid', 'forbiddenState filters out mission-start');

// Equal priority tie-break by distance
engine.registerTarget({ id: 'pickup-closer', interactionId: 'collectible-pickup', x: 0.3, y: 0, z: 0 });
nearest = engine.findNearest({ x: 0, y: 0, z: 0 }, { onFoot: true, inMission: true });
assert.equal(nearest?.targetId, 'pickup-closer', 'closer target wins equal-priority tie-break');

// 4. State guards (requiredState, forbiddenState, and dynamic target.getState)
assert.equal(
  engine.findNearest({ x: 0, y: 0, z: 0 }, { onFoot: true, inMenu: true }),
  null,
  'inMenu is forbidden for all registered targets',
);

assert.equal(
  engine.findNearest({ x: 0, y: 0, z: 0 }, { inVehicle: true, inMission: true }),
  null,
  'onFoot is required for talk and pickup targets',
);

let dynamicEnabled = true;
engine.registerTarget({
  id: 'veh-enter-1',
  interactionId: 'vehicle-enter',
  x: 0.5,
  y: 0,
  z: 0,
  getState: () => ({ active: dynamicEnabled }),
});
engine.clearTargets();
engine.registerTarget({
  id: 'veh-enter-1',
  interactionId: 'vehicle-enter',
  x: 0.5,
  y: 0,
  z: 0,
  getState: () => ({ active: dynamicEnabled }),
});
assert.equal(engine.findNearest({ x: 0, y: 0, z: 0 }, new Set(['onFoot']))?.targetId, 'veh-enter-1');
dynamicEnabled = false;
assert.equal(engine.findNearest({ x: 0, y: 0, z: 0 }, new Set(['onFoot'])), null);
dynamicEnabled = true;

// 5. Action registration & dispatch re-validation
const calls = [];
assert.equal(engine.registerAction('vehicle.enter', payload => {
  calls.push(payload.targetId);
  return 'entered';
}), true);

const okRes = engine.dispatch('veh-enter-1', {
  playerPos: { x: 0.5, y: 0, z: 0 },
  playerState: { onFoot: true },
});
assert.equal(okRes.ok, true);
assert.equal(okRes.actionId, 'vehicle.enter');
assert.equal(okRes.result, 'entered');
assert.deepEqual(calls, ['veh-enter-1']);

// Re-validation rejects state mismatch
const badStateRes = engine.dispatch('veh-enter-1', {
  playerPos: { x: 0.5, y: 0, z: 0 },
  playerState: { inVehicle: true },
});
assert.equal(badStateRes.ok, false);
assert.equal(badStateRes.reason, 'state-mismatch');

// Re-validation rejects out-of-range
const farRes = engine.dispatch('veh-enter-1', {
  playerPos: { x: 20, y: 0, z: 0 },
  playerState: { onFoot: true },
});
assert.equal(farRes.ok, false);
assert.equal(farRes.reason, 'out-of-range');

// Re-validation rejects after target removal
assert.equal(engine.unregisterTarget('veh-enter-1'), true);
const removedRes = engine.dispatch('veh-enter-1', {
  playerPos: { x: 0.5, y: 0, z: 0 },
  playerState: { onFoot: true },
});
assert.equal(removedRes.ok, false);
assert.equal(removedRes.reason, 'not-found');
assert.equal(calls.length, 1, 'action handler must not be called when re-validation fails');

// 6. Independent vehicle part targeting via resolveVehiclePartTarget (yaw = 0 and yaw = PI/2)
const parts = createMovingPartsController(MOVING_PART_PROFILES.car);
const vehiclePos = { x: 10, y: 0, z: 20 };

// Facing +Z (yaw = 0): +X is left, -X is right, +Z is hood, -Z is trunk
const flTarget = resolveVehiclePartTarget({ x: 11.4, y: 0.7, z: 20.16 }, vehiclePos, 0, parts);
assert.equal(flTarget?.partId, 'frontLeftDoor');
assert.equal(flTarget?.interactionId, 'vehicle-door-fl');
assert.equal(flTarget?.isOpen, false);

const frTarget = resolveVehiclePartTarget({ x: 8.6, y: 0.7, z: 20.16 }, vehiclePos, 0, parts);
assert.equal(frTarget?.partId, 'frontRightDoor');
assert.equal(frTarget?.interactionId, 'vehicle-door-fr');

const hoodTarget = resolveVehiclePartTarget({ x: 10, y: 0.8, z: 22.1 }, vehiclePos, 0, parts);
assert.equal(hoodTarget?.partId, 'hood');
assert.equal(hoodTarget?.interactionId, 'vehicle-hood');

const trunkTarget = resolveVehiclePartTarget({ x: 10, y: 0.8, z: 17.8 }, vehiclePos, 0, parts);
assert.equal(trunkTarget?.partId, 'trunk');
assert.equal(trunkTarget?.interactionId, 'vehicle-trunk');

// Toggle ONLY frontLeftDoor and verify independence
parts.toggle(flTarget.partId);
assert.equal(parts.getState('frontLeftDoor'), 'opening');
assert.equal(parts.getState('frontRightDoor'), 'closed');
assert.equal(parts.getState('hood'), 'closed');
assert.equal(parts.getState('trunk'), 'closed');

const flAfterToggle = resolveVehiclePartTarget({ x: 11.4, y: 0.7, z: 20.16 }, vehiclePos, 0, parts);
assert.equal(flAfterToggle?.isOpen, true);

// Facing +X (yaw = PI / 2): local +Z (hood) -> world +X, local +X (left) -> world -Z
const yaw90 = Math.PI / 2;
const hoodRotated = resolveVehiclePartTarget({ x: 12.1, y: 0.8, z: 20 }, vehiclePos, yaw90, parts);
assert.equal(hoodRotated?.partId, 'hood');

const trunkRotated = resolveVehiclePartTarget({ x: 7.8, y: 0.8, z: 20 }, vehiclePos, yaw90, parts);
assert.equal(trunkRotated?.partId, 'trunk');

const flRotated = resolveVehiclePartTarget({ x: 10.16, y: 0.7, z: 18.6 }, vehiclePos, yaw90, parts);
assert.equal(flRotated?.partId, 'frontLeftDoor');

const frRotated = resolveVehiclePartTarget({ x: 10.16, y: 0.7, z: 21.4 }, vehiclePos, yaw90, parts);
assert.equal(frRotated?.partId, 'frontRightDoor');

// Out of range returns null
assert.equal(resolveVehiclePartTarget({ x: 25, y: 0, z: 25 }, vehiclePos, 0, parts), null);

// 7. dispose() clears everything and prevents further use
engine.dispose();
assert.equal(engine.registerTarget({ id: 'after-dispose', interactionId: 'character-talk', x: 0, y: 0, z: 0 }), false);
assert.equal(engine.findNearest({ x: 0, y: 0, z: 0 }, { onFoot: true }), null);
assert.equal(engine.dispatch('after-dispose', { playerState: { onFoot: true } }).reason, 'disposed');

// 8. Verify vehicle.js integrates resolveVehiclePartTarget & exterior part helpers
const vehiclePath = fileURLToPath(new URL('../../src/vehicles/vehicle.js', import.meta.url));
const vehicleSource = readFileSync(vehiclePath, 'utf8');
for (const token of ['resolveVehiclePartTarget', 'getNearestPartPrompt', 'interactNearestPart']) {
  assert.ok(vehicleSource.includes(token), `vehicle.js must include ${token}`);
}

// 9. Verify main.js wires createInteractionEngine and vehicle exterior part prompts/interactions
const mainPath = fileURLToPath(new URL('../../src/main.js', import.meta.url));
const mainSource = readFileSync(mainPath, 'utf8');
for (const token of [
  'createInteractionEngine',
  'getNearestPartPrompt',
  'interactNearestPart',
  "input.on('vehiclePart'",
  'Apri portiera',
  'Chiudi portiera',
  'Apri cofano',
  'Chiudi cofano',
  'Apri bagagliaio',
  'Chiudi bagagliaio',
]) {
  assert.ok(mainSource.includes(token), `main.js must include ${token}`);
}
const inputProfiles = JSON.parse(readFileSync(fileURLToPath(new URL('../../assets/input/input-profiles.json', import.meta.url)), 'utf8'));
assert.ok(inputProfiles.actions.vehiclePart.keys.includes('KeyO'), 'vehiclePart must retain the KeyO binding');

console.log('Interaction engine tests passed: definitions, registration, priority, state guards, dispatch re-validation, independent vehicle parts, main.js wiring, dispose.');
