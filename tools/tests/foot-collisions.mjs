// Run with: node tools/tests/foot-collisions.mjs
import assert from 'node:assert/strict';
import { footBox, collideFootTraffic, footBlocksVehicleStep } from '../../src/foot-collisions.js';

let p = { x: 1.1, z: 0 };
assert.equal(footBox(p, 0, 0, 0, 4, 2, 0.3, true), true);
assert.deepEqual(p, { x: 1.1, z: 0 }, 'query must never move the character');
assert.equal(footBox(p, 0, 0, 0, 4, 2, 0.3), true);
assert.ok(p.x > 1.1 && p.z === 0, 'depenetration follows the closest face');
assert.equal(footBox({ x: 2, z: 0 }, 0, 0, 0, 4, 2), false);
assert.equal(footBox({ x: 1.9, z: 0 }, 0, 0, Math.PI / 2, 4, 2, 0.3, true), true, 'rotation changes the footprint');
assert.equal(footBox({ x: 1.25, z: 2.25 }, 0, 0, 0, 4, 2, 0.3, true), false, 'rounded capsule does not collide with a distant corner');
p = { x: 0, z: 0 };
assert.equal(footBox(p, 0, 0, 0, 4, 2), true);
assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z) && Math.hypot(p.x, p.z) <= 0.181, 'deep overlap correction is bounded');
const npc = { x: 0, z: 0, h: 0, stopT: 0, ty: { L: 4, W: 2 } };
p = { x: 1.1, z: 0 };
assert.equal(collideFootTraffic(p, [npc], 0.3, true), true);
assert.equal(npc.stopT, 0, 'exit queries have no side effects');
assert.equal(collideFootTraffic(p, [npc]), true);
assert.ok(npc.stopT > 0, 'NPC brakes when touching the pedestrian');
assert.equal(collideFootTraffic({ x: 1.1, z: 0 }, [{ ...npc, dead: true }]), false);
assert.equal(collideFootTraffic({ x: 1.1, z: 0, footY: 10 }, [npc], 0.3, true, () => 0), false, 'traffic on a different bridge level is excluded');
assert.equal(collideFootTraffic({ x: 1.1, z: 0, footY: 10 }, [npc], 0.3, true, () => 10), true, 'traffic on the same level remains solid');
assert.equal(footBlocksVehicleStep({ x: 0, z: 3 }, npc, 0, 6, 0), true, 'swept checks catch a vehicle passing completely over the pedestrian');
assert.equal(footBlocksVehicleStep({ x: 2, z: 3 }, npc, 0, 6, 0), false, 'a vehicle passing alongside can continue');
assert.equal(footBlocksVehicleStep({ x: 0, z: -1.9 }, npc, 0, 1, 0), false, 'a vehicle can move away from an existing overlap');
console.log('foot collision geometry and traffic checks passed');
