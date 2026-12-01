import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as THREE from '../build/node_modules/three/build/three.module.js';
import { entries } from '../../src/engine/assets/compiled.js';
import { createMeshBuilder } from '../../src/geometry/mesh-builder.js';
import { createFurnitureCatalog } from '../../src/props/street-furniture.js';
import { footBox, FOOT_RADIUS, FOOT_MAX_PUSH } from '../../src/foot-collisions.js';

const catalog = createFurnitureCatalog(entries);
const models = {};
catalog.register(createMeshBuilder(THREE), hex => new THREE.Color(hex), (name, geo, material) => {
  models[name] = { geo, ...material };
});

// Position, color and normal fingerprints from the model blocks at 4469e3b.
const legacy = {
  bin_small: { vertices: 114, dbl: false, sha: 'f7a0e7442d6ecc8120b43d284d8079f1aa1805407a6c5d1f8dfc29c9019bd417',
    collider: { kind: 'bend', c: [[0, 0, 0.24]], thr: 3, fly: 5.5, m: 0.3, he: [0.2, 0.45, 0.2], hc: 0.45, ghost: true, tilt: 1.57, H: 0.9 } },
  bin_big: { vertices: 90, dbl: true, sha: 'f340b34cf54eb9fa901d8e080151df9f8cafc08e0985c3178fcbd7dd0efca1af',
    collider: { kind: 'bin', c: [[0, 0, 0.78]], m: 0.9, thr: 2.6, fly: 6, bags: 4, he: [0.45, 0.55, 0.45], hc: 0.55, ghost: true } },
  bin_over: { vertices: 1074, dbl: true, sha: 'fd540fc6c2517723eec53a7f545c1ec2584f4760925a62f349980ad246e8f70a',
    collider: { kind: 'bin', c: [[0, 0, 0.78]], m: 0.9, thr: 2.2, fly: 6, bags: 9, he: [0.5, 0.55, 0.5], hc: 0.55, ghost: true } },
  bags: { vertices: 120, dbl: false, sha: '27cddc65a4b28c0efd7656a3268f7a0a145945441c049d8d9a619019c81a1b8d',
    collider: { kind: 'bags', c: [[0, 0, 0.55]], thr: 0.9, n: 3, slow: 0.03 } },
};

for (const [name, expected] of Object.entries(legacy)) {
  const { geo, dbl, tint } = models[name];
  assert.deepEqual({ dbl, tint }, { dbl: expected.dbl, tint: false }, name);
  assert.equal(geo.attributes.position.count, expected.vertices, name);
  assert.equal(geo.index, null, name);
  const attributes = Object.values(geo.attributes).map(attribute => [...Float32Array.from(attribute.array)]);
  assert.equal(createHash('sha256').update(JSON.stringify(attributes)).digest('hex'), expected.sha, name);
  assert.deepEqual(catalog.colliders[name], expected.collider, name);
}

function placementFixture() {
  const calls = [];
  const yaw = [0.7, 1.8];
  const ctx = {
    snapOff: () => [11, 12],
    inB: () => false,
    gy: (x, z) => { calls.push(['ground', x, z]); return x - z + 4; },
    randomYaw: () => { const angle = yaw.shift(); calls.push(['yaw', angle]); return angle; },
    put: (...args) => calls.push(['put', ...args]),
    occAdd: (...args) => calls.push(['occupy', ...args]),
  };
  return { calls, ctx };
}

{
  const { calls, ctx } = placementFixture();
  assert.equal(catalog.place({ k: 'bin_small', x: 2, z: 3 }, ctx), true);
  assert.deepEqual(calls, [['ground', 11, 12], ['put', 'bin_small', 11, 3, 12, 0]]);
  calls.length = 0;
  assert.equal(catalog.place({ k: 'bin_small', x: 2, z: 3 }, { ...ctx, snapOff: () => null }), true);
  assert.deepEqual(calls, []);
}

{
  const { calls, ctx } = placementFixture();
  assert.equal(catalog.place({ k: 'bin_big', x: 2, z: 3 }, ctx), true);
  assert.deepEqual(calls, [
    ['ground', 2, 3], ['yaw', 0.7], ['put', 'bin_big', 2, 3, 3, 0.7],
    ['yaw', 1.8], ['put', 'bags', 2 + Math.cos(0.7) * 0.9, 3, 3 - Math.sin(0.7) * 0.9, 1.8],
    ['occupy', 2, 3, 1],
  ]);
  calls.length = 0;
  assert.equal(catalog.place({ k: 'bin_big', x: 2, z: 3 }, { ...ctx, inB: () => true }), true);
  for (const k of ['bin_over', 'bags']) assert.equal(catalog.place({ k, x: 2, z: 3 }, ctx), false);
  assert.deepEqual(calls, []);
}

// Run the production collision closure with a real Three.js scene and one prop.
// Isolating it here avoids loading the city's DOM, renderer and tile scheduler.
const propsSource = readFileSync(new URL('../../src/props.js', import.meta.url), 'utf8');
const start = propsSource.indexOf('function makePhysics(env)');
const end = propsSource.indexOf('// ------------------------------------------------------------------ district tables', start);
assert.ok(start !== -1 && end > start, 'production prop collision fixture');
const metalStart = propsSource.indexOf('const METAL = ');
const metalEnd = propsSource.indexOf('\n};', metalStart) + 3;
assert.ok(metalStart !== -1 && metalEnd > metalStart, 'production prop sound map');
const soundsByModel = new Function(propsSource.slice(metalStart, metalEnd) + '\nreturn METAL;')();
const makePhysics = new Function('Math', 'THREE', 'MODELS', 'SPECS', 'SCALE_R', 'METAL', 'parked',
  'hyp2', 'sfx', 'footBox', 'FOOT_RADIUS', 'FOOT_MAX_PUSH', propsSource.slice(start, end) + '\nreturn makePhysics;');

function collisionFixture(name) {
  const scene = new THREE.Scene();
  const sounds = [];
  const specs = catalog.colliders;
  const math = Object.create(Math);
  let seed = 43;
  math.random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 0x100000000; };
  const createPhysics = makePhysics(math, THREE, models, specs, new Set(), soundsByModel, {},
    Math.hypot, sound => sounds.push(sound), footBox, FOOT_RADIUS, FOOT_MAX_PUSH);
  const physics = createPhysics({ scene, inB: () => false, gy: () => 0 });
  const mesh = new THREE.InstancedMesh(models[name].geo, new THREE.MeshStandardMaterial(), 1);
  mesh.computeBoundingSphere();
  const collider = { model: name, key: 0, i: 0, x: 0, y: 0, z: 0, rot: 0, s: 1,
    sp: specs[name], st: 0, im: null, circ: specs[name].c, x0: 0, z0: 0, y0: 0, rot0: 0 };
  physics.add([collider], { [name + '|0']: mesh });
  const debris = scene.children.find(child => child.geometry?.type === 'IcosahedronGeometry');
  assert.ok(debris, 'bag debris pool');
  const footAt = (x, z) => physics.collideFoot({ x, z, footY: 0 }, FOOT_RADIUS, true);
  const footAtOrigin = () => footAt(0, 0);
  const hit = speed => {
    const z = -(0.72 + 0.74 + specs[name].c[0][2] - 0.05);
    const car = { x: 0, z, th: 0, vx: 0, vz: speed, vf: speed };
    physics.collidePlayer(car);
    return car;
  };
  return { hit, collider, physics, debris, sounds, footAt, footAtOrigin };
}

for (const name of ['bin_small', 'bin_big', 'bin_over']) {
  const { thr, fly, bags = 0 } = legacy[name].collider;
  const counter = name === 'bin_small' ? 'bent' : 'tipped';
  const low = collisionFixture(name);
  assert.equal(low.footAtOrigin(), true, name);
  assert.ok(low.hit(thr - 0.05).vz < 0, name + ' still solid below threshold');
  assert.equal(low.collider.st, 0, name);
  assert.equal(low.debris.count, 0, name);

  const medium = collisionFixture(name);
  medium.hit(thr);
  assert.equal(medium.collider.st, 'fall', name);
  assert.equal(medium.physics.stats[counter], 1, name);
  assert.equal(medium.physics.stats.yeeted, 0, name);
  assert.equal(medium.debris.count, bags, name);
  assert.deepEqual(medium.sounds, ['metal-bin'], name);
  assert.equal(medium.footAtOrigin(), false, name);
  const far = { x: 100, z: 100, th: 0, vx: 0, vz: 0, vf: 0 };
  medium.physics.flush(far);
  for (let i = 0; i < 32 * 120; i++) medium.physics.collidePlayer(far);
  assert.equal(medium.collider.st, 0, name + ' resets after time and distance');
  assert.equal(medium.footAtOrigin(), true, name);

  const fast = collisionFixture(name);
  fast.hit(fly);
  assert.equal(fast.collider.st, 'fly', name);
  assert.equal(fast.physics.stats[counter], 1, name);
  assert.equal(fast.physics.stats.yeeted, 1, name);
  assert.equal(fast.debris.count, bags, name);
  assert.deepEqual(fast.sounds, ['metal-bin'], name);
  assert.equal(fast.footAtOrigin(), false, name);
  fast.physics.remove([fast.collider]);
  assert.equal(fast.physics.count(), 0, name + ' tile drop');

  const settled = collisionFixture(name);
  settled.hit(fly);
  for (let i = 0; i < 15 * 120 && settled.collider.st !== 'rest'; i++) settled.physics.collidePlayer(far);
  assert.equal(settled.collider.st, 'rest', name);
  assert.equal(settled.footAt(settled.collider.x, settled.collider.z), false, name + ' ghost after settling');
}

{
  const loose = collisionFixture('bags');
  assert.equal(loose.footAtOrigin(), false);
  assert.equal(loose.hit(0.89).vz, 0.89);
  assert.equal(loose.collider.st, 0);
  loose.hit(0.9);
  assert.equal(loose.collider.st, 'gone');
  assert.equal(loose.debris.count, 3);
  assert.deepEqual(loose.sounds, ['rustle']);
}

console.log('Waste models, mapped placements and prop collision behavior match the legacy contract.');
