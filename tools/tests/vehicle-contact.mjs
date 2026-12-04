import assert from 'node:assert/strict';
import { resolveParkedContact } from '../../src/vehicles/vehicle-contact.js';

const parked = { pose: { x: 0, z: 0, th: 0, y: 10 }, length: 4, width: 2 };
const driving = (x, z, th, vx, vz) => ({ x, z, th, vx, vz });
const frontal = driving(0, -3.8, 0, 0, 6);
assert.equal(resolveParkedContact(frontal, 4, 2, parked, 10), true);
assert.ok(frontal.z < -4);
assert.equal(frontal.vz, 0);
assert.equal(resolveParkedContact(frontal, 4, 2, parked, 10), false);

const side = driving(2.4, 0, Math.PI / 2, -3, 2);
assert.equal(resolveParkedContact(side, 4, 2, parked, 10), true);
assert.ok(side.x > 3);
assert.equal(side.vx, 0);
assert.equal(side.vz, 2, 'preserve velocity along the obstacle');

const below = driving(0, -3.8, 0, 0, 6);
assert.equal(resolveParkedContact(below, 4, 2, parked, 4), false);
assert.deepEqual(below, driving(0, -3.8, 0, 0, 6));
assert.equal(resolveParkedContact(below, 4, 2, parked, NaN), false);
assert.equal(resolveParkedContact(driving(0, -4, 0, 0, 0), 4, 2, parked, 10), false);
assert.equal(resolveParkedContact(driving(2.5, 3.5, Math.PI / 4, 0, 0), 4, 2, parked, 10), false);
const bus = { pose: parked.pose, length: 11.8, width: 2.5 };
const bike = driving(0, -6.4, 0, 0, 2);
assert.equal(resolveParkedContact(bike, 1.8, 0.7, bus, 10), true);
assert.ok(bike.z < -6.8 && bike.vz === 0);
assert.deepEqual(parked.pose, { x: 0, z: 0, th: 0, y: 10 });
console.log('Vehicle contacts passed: frontal, rotated side, separation, different level.');
