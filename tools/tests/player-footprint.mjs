// The player's footprint as the traffic meets it (src/player/player-footprint.js, read in src/traffic/traffic.js collidePlayer and circGap).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FOOT, footprintOf } from '../../src/player/player-footprint.js';

// Calessino and missing dimensions use the standard footprint.
assert.deepEqual([FOOT.r, [...FOOT.a], FOOT.reach, FOOT.hl, FOOT.hw, FOOT.iy], [0.74, [0.72, -0.72], 2.6, 1.5, 0.75, 1.7]);
for (const p of [undefined, {}, {R:0}, {AXLE:.7}]) assert.equal(footprintOf(p), FOOT);

// Check all presets in the game, including narrow two-wheelers.
const src = readFileSync(new URL('../../src/player/vehicle.js', import.meta.url), 'utf8');
const a = src.indexOf('const PRESET = {'), b = src.indexOf('\n};', a) + 3;
assert.ok(a >= 0 && b > a, 'PRESET found');
const PRESET = new Function(src.slice(a, b).replace(/^const PRESET = /, 'return ').replace(/;\s*$/, ''))();
for (const [id,p] of Object.entries(PRESET)) {
  const f=footprintOf(p);
  if (!p.R || !p.AXLE) { assert.equal(f,FOOT,id); continue; }
  assert.equal(f.hw,p.R,id);
  assert.ok(Math.abs(f.hl-p.R-p.AXLE)<1e-8,id);
  for(let i=1;i<f.a.length;i++)assert.ok(f.a[i-1]-f.a[i]<=p.R*.9+1e-8,id);
}
for(const [length,width] of [[5.6,2.2],[3.25,1.56],[1.7,.62],[11.8,2.5]]) {
  const f=footprintOf(PRESET.tascia,{length,width});
  assert.equal(f.hw,width/2);
  assert.ok(Math.abs(f.hl-length/2)<1e-8);
  assert.ok(f.a.every(Number.isFinite));
}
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
