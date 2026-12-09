// The player's footprint as the traffic meets it (src/player/player-footprint.js, read in src/traffic/traffic.js collidePlayer and circGap).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FOOT, footprintOf } from '../../src/player/player-footprint.js';

// every vehicle with two circles keeps the values the traffic always used, as one shared object
assert.deepEqual([FOOT.r, [...FOOT.a], FOOT.reach, FOOT.hl, FOOT.hw, FOOT.iy], [0.74, [0.72, -0.72], 2.6, 1.5, 0.75, 1.7]);
for (const p of [undefined, {}, { R: 0.8, AXLE: 0.95 }, { R: 0.64, AXLE: 0.58, probes: [1, -1] }]) assert.equal(footprintOf(p), FOOT);

// the presets of src/player/vehicle.js itself: only the lorry and the city bus have their own
const src = readFileSync(new URL('../../src/player/vehicle.js', import.meta.url), 'utf8');
const a = src.indexOf('const PRESET = {'), b = src.indexOf('\n};', a) + 3;
assert.ok(a >= 0 && b > a, 'PRESET found');
const PRESET = new Function(src.slice(a, b).replace(/^const PRESET = /, 'return ').replace(/;\s*$/, ''))();
for (const [id, p] of Object.entries(PRESET)) assert.equal(footprintOf(p) === FOOT, id !== 'camion' && id !== 'autobus', id);
const L = footprintOf(PRESET.camion);
assert.equal(L.r, 1.2); assert.equal(L.a.length, 7); assert.ok(Math.abs(L.a[0] - 3.1) < 1e-9 && Math.abs(L.a[6] + 3.1) < 1e-9);
assert.ok(Math.abs(L.hl - 4.3) < 1e-9 && L.hw === 1.2 && Math.abs(L.reach - 5.44) < 1e-9);
assert.ok(Math.abs(L.iy - 1.7 * (3.1 / 0.72) ** 2) < 1e-9);
assert.ok(Object.isFrozen(L) && Object.isFrozen(L.a));

// a car (a circle of 0.85 m) 0.15 m into the lorry's flank, or a monopattino (0.4 m) 0.3 m into it, touches a circle of the footprint all along the bed:
// nothing sinks into it. The old two car-sized circles left all of the bed open.
const touches = (F, z, x, r) => F.a.some(c => Math.hypot(z - c, x) < F.r + r);
for (let z = -3.6; z <= 3.6; z += 0.05) {
  assert.ok(touches(L, z, 1.25 + 0.85 - 0.15, 0.85), 'a car at ' + z.toFixed(2));
  assert.ok(touches(L, z, 1.25 + 0.4 - 0.3, 0.4), 'a monopattino at ' + z.toFixed(2));
}
for (const z of [-4.25, 4.25]) assert.ok(touches(L, z, 0, 0.4), 'the ends');
assert.equal(touches(FOOT, -3.5, 0.6, 0.85), false);
assert.equal(touches(L, 0, 1.2 + 0.85 + 0.3, 0.85), false, 'a car a lane away is not touched');
// the city bus: ten circles of 1.25 m from 4.65 m ahead of its middle to 4.65 m behind, its whole 11.8 m; nothing sinks into its flank either
const B = footprintOf(PRESET.autobus);
assert.equal(B.r, 1.25); assert.equal(B.a.length, 10); assert.ok(Math.abs(B.a[0] - 4.65) < 1e-9 && Math.abs(B.a[9] + 4.65) < 1e-9);
assert.ok(Math.abs(B.hl - 5.9) < 1e-9 && B.hw === 1.25);
for (let z = -5.2; z <= 5.2; z += 0.05) { assert.ok(touches(B, z, 1.25 + 0.85 - 0.15, 0.85), 'a car at the bus, ' + z.toFixed(2)); assert.ok(touches(B, z, 1.25 + 0.4 - 0.3, 0.4), 'a monopattino at the bus, ' + z.toFixed(2)); }
for (const z of [-5.85, 5.85]) assert.ok(touches(B, z, 0, 0.4), 'the ends of the bus');
// its own circles against the walls (probes, in AXLE): seven, close enough that a pole cannot pass 0.3 m into the flank between two
{ const P = PRESET.autobus, c = P.probes.map(k => k * P.AXLE); assert.equal(c.length, 7); for (let z = -4.65; z <= 4.65; z += 0.05) assert.ok(c.some(q => Math.hypot(z - q, P.R - 0.3) < P.R), 'a pole at ' + z.toFixed(2)); }
console.log('player-footprint: ok');
