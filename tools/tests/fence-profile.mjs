import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import * as THREE from '../build/node_modules/three/build/three.module.js';
import { FENCE_PROFILE_ID, prepareFenceProfile, validateFenceProfile, buildFencePanels } from '../../src/fence-profile.js';
import { assetDefinition, entries } from '../../src/engine/assets/compiled.js';
import { AssetRegistry } from '../../src/engine/assets/registry.js';
import { assetValidators } from '../../src/engine/assets/validators.js';
import { LAYER } from '../../src/wall-paint.js';

const source = 'assets/definitions/infrastructure/fence-profile.json';
const read = file => readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
const [definition] = JSON.parse(read(source));
const compiled = entries.find(entry => entry.definition.id === FENCE_PROFILE_ID);
assert.deepEqual(compiled, { source, definition });
assert.deepEqual(new AssetRegistry(entries, assetValidators).get(FENCE_PROFILE_ID), definition);
assert.throws(() => prepareFenceProfile(undefined), /Missing compiled fence profile/);

function rejects(edit, pattern) {
  const invalid = structuredClone(definition);
  edit(invalid);
  assert.throws(() => validateFenceProfile(invalid, (field, reason) => { throw new TypeError(field + ': ' + reason); }), pattern);
}
rejects(value => { value.wallKinds.w.th = 0; }, /wallKinds\.w\.th/);
rejects(value => { value.layerAliases.s = 'missing'; }, /layerAliases\.s/);
rejects(value => { value.panelStyles.reverse(); }, /panelStyles\.0\.name/);
rejects(value => { value.dimensions.railPost.zMax = 0; }, /dimensions\.railPost/);
rejects(value => { value.breakage.garden.heights.reverse(); }, /breakage\.garden\.heights/);
rejects(value => { value.breakage.loss.hedge = 1.1; }, /breakage\.loss\.hedge/);

// Keep the runtime builder and its real geometry buffers. Supply a small terrain
// and stub only the browser canvas and tile systems outside the fixture.
const core = read('src/core.js');
const classes = core.slice(core.indexOf('export class Grow'), core.indexOf('// Buf without the garbage'));
const { Buf, Grow } = new Function('THREE', classes.replace(/^export /gm, '') + '\nreturn { Buf, Grow };')(THREE);
const resampleSource = core.slice(core.indexOf('export function resamplePolyline'), core.indexOf('export function boundedRing'));
const resamplePolyline = new Function(resampleSource.replace(/^export /gm, '') + '\nreturn resamplePolyline;')();
const paint = [];
const context = new Proxy({}, {
  get: (_, name) => (...args) => paint.push([name, ...args]),
  set: (_, name, value) => (paint.push([name, value]), true),
});
globalThis.document = { createElement: () => ({ getContext: () => context }) };
const groundY = (x, z) => 4 + x * 0.1 + z * (z > 20 ? 0.6 : 0.2);
const wallTextureSteps = function* () {};
const acquireWallMaterial = () => ({ material: new THREE.MeshBasicMaterial(), release() {} });
const dressWalls = list => list;
const hooks = {};
const build = new Function('THREE', 'Buf', 'Grow', 'buildFencePanels', 'groundY', 'hooks', 'sliceOver', 'wallTextureSteps',
  'acquireWallMaterial', 'LAYER', 'dressWalls', 'assetDefinition', 'FENCE_PROFILE_ID', 'prepareFenceProfile', 'resamplePolyline',
  read('src/fences.js').replace(/^import .*$/gm, '').replace(/^export /gm, '') +
  '\nreturn { initFences, disposeFences, buildFences, breakSpeed, fenceStats };');
const runtime = build(THREE, Buf, Grow, buildFencePanels, groundY, hooks, () => false, wallTextureSteps,
  acquireWallMaterial, LAYER, dressWalls, assetDefinition, FENCE_PROFILE_ID, prepareFenceProfile, resamplePolyline);

const segments = [];
const wall = { addSeg: (_, segment) => segments.push(segment) };
const scene = new THREE.Group();
const previousTick = hooks.tick;
runtime.initFences({ wall, scene });
assert.notEqual(hooks.tick, previousTick);
const rows = [
  ...[0, 1, 2, 3, 4].map(s => ({ k: s < 3 ? 'f' : 'g', s, ex: s === 4, h: 1.2, p: [0, -s - 2, 5, -s - 2] })),
  { k: 'w', h: 1.6, p: [0, 1, 9, 1], rail: { s: 2, h: 0.8 } },
  { k: 'w', h: 2.2, p: [0, 2, 9, 2] },
  { k: 'h', h: 1.25, p: [0, 3, 9, 3] },
  { k: 'd', h: 1.55, p: [0, 4, 9, 4] },
  { k: 'c', h: 2.6, p: [0, 5, 9, 5] },
  { k: 'j', h: 1.2, p: [0, 6, 9, 6] },
  { k: 'r', h: 1, p: [0, 10, 9, 10] },
  { k: 'r', h: 1, p: [0, 30, 9, 30] },
  { k: 's', h: 1.2, fence: true, p: [0, 14, 9, 14] },
  { k: 'q', h: 1.3, p: [0, 16, 9, 16] },
];
const iterator = runtime.buildFences(rows, 'test');
let next = iterator.next();
while (!next.done) next = iterator.next();
const result = next.value;
const meshes = result.children.map(mesh => ({
  attributes: Object.fromEntries(Object.entries(mesh.geometry.attributes).map(([name, value]) => [name, [...value.array]])),
  index: mesh.geometry.index && [...mesh.geometry.index.array],
  matrices: mesh.instanceMatrix && [...mesh.instanceMatrix.array],
}));
const contacts = segments.filter(segment => segment.fn).map(segment => {
  const { st, kind, thr, y, h, x, z, layer } = segment.fn;
  return { st, kind, thr, y, h, x, z, layer };
});
assert.equal(runtime.breakSpeed('w', 1.59, 0), 4);
assert.equal(runtime.breakSpeed('w', 1.6, 0), 5.2);
assert.equal(runtime.breakSpeed('w', 2.2, 0), 6.6);
assert.equal(runtime.breakSpeed('r', 0, 0.79), 5.4);
assert.equal(runtime.breakSpeed('r', 0, 0.8), 0);
assert.equal(runtime.breakSpeed('c', 10, 0), 0);
assert.equal(runtime.breakSpeed('unknown', 0, 0), 0);
const digest = createHash('sha256').update(JSON.stringify({ meshes, contacts, paint, stats: runtime.fenceStats() })).digest('hex');
// Legacy fixture at eee84a2. Includes panel textures, wall atlas layers, geometry and physics segments.
assert.equal(digest, 'a79cbcb627fade34c7acdbe0a451153c03098f4b7fcbfe93959622b872df27aa');
const panelMeshes = result.children.filter(mesh => mesh.isInstancedMesh);
assert.ok(panelMeshes.length > 1);
assert.ok(panelMeshes.every(mesh => mesh.userData.sharedGeometry === true));
const second = runtime.buildFences(rows, 'second');
let another = second.next();
while (!another.done) another = second.next();
const secondPanels = another.value.children.filter(mesh => mesh.isInstancedMesh);
assert.equal(secondPanels.length, panelMeshes.length);
for (let i = 0; i < panelMeshes.length; i++) {
  assert.equal(secondPanels[i].geometry, panelMeshes[i].geometry);
  assert.equal(secondPanels[i].userData.sharedGeometry, true);
}
const geometries = new Set(panelMeshes.map(mesh => mesh.geometry));
const disposals = new Map([...geometries].map(geometry => [geometry, 0]));
for (const geometry of geometries) geometry.addEventListener('dispose', () => disposals.set(geometry, disposals.get(geometry) + 1));
assert.equal(runtime.disposeFences(new THREE.Group()), false);
assert.ok([...disposals.values()].every(count => count === 0));
assert.equal(runtime.disposeFences(scene), true);
assert.equal(hooks.tick, previousTick);
assert.equal(runtime.disposeFences(scene), false);
assert.ok([...disposals.values()].every(count => count === 1));
runtime.initFences({ wall, scene });
assert.notEqual(hooks.tick, previousTick);
const third = runtime.buildFences(rows, 'third');
let rebuilt = third.next();
while (!rebuilt.done) rebuilt = third.next();
assert.ok(rebuilt.value.children.filter(mesh => mesh.isInstancedMesh).every(mesh => !geometries.has(mesh.geometry)));
assert.equal(runtime.disposeFences(scene), true);
assert.equal(hooks.tick, previousTick);
console.log('Fence profile preserves panel paint, wall geometry and collision thresholds.');
