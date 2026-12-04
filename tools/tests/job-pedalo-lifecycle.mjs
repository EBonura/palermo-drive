import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const three = new URL('../build/node_modules/three/', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return next(new URL('build/three.module.js', three).href, context);
    if (specifier.startsWith('three/addons/')) return next(new URL('examples/jsm/' + specifier.slice(13), three).href, context);
    if (specifier === './vehicles/vehicle.js' && context.parentURL.endsWith('/src/job-pedalo.js')) {
      return next('data:text/javascript,export%20const%20SPEED_SCALE%3D1', context);
    }
    return next(specifier, context);
  },
});
globalThis.window = { PALERMO_DATA: { bounds: [-5000, -12000, 5000, 1000] } };
globalThis.location = { search: '' };
globalThis.document = { documentElement: { lang: 'it' }, body: { dataset: {} } };
globalThis.localStorage = { getItem: () => null, setItem() {} };
const THREE = await import('three');
const { default: setupPedalo } = await import('../../src/job-pedalo.js');

const scene = new THREE.Scene();
const markers = new Set();
const beaconDisposals = [];
const transitions = [];
let transitionCount = 0, teleports = 0, debugPut = null, debugCancels = 0, debugTeleports = 0;
const car = { x: -3058, z: -9712, th: 0, vf: 0, floats: false, wet: 0, lift: 0 };
let swapLocked = false, simulationHeld = false, preview = null;
const vehicle = {
  water: { isWater: () => true },
  look: () => ({ parts: {} }),
  preview(value) { preview = value; },
  lockSwap(value) { swapLocked = value; },
  holdSim(value) { simulationHeld = value; },
  teleport() { debugTeleports++; },
  async teleportRaceStart() { teleports++; },
};
const X = {
  scene, car, vehicle, hud: { set() {}, toast() {} }, T: (_it, en) => en,
  params: new URLSearchParams('pedalo=1'), game: { state: 'play' },
  isNight: () => false, now: () => 0, groundAt: () => 0,
  addMarker(...values) { const marker = { values }; markers.add(marker); return marker; },
  dropMarker(marker) { markers.delete(marker); },
  makeBeacon() {
    const group = new THREE.Group(), beam = new THREE.Group(); group.add(beam); scene.add(group);
    const beacon = {
      group, beam, set() {}, show(on) { group.visible = on; },
      dispose() { beaconDisposals.push(beacon); scene.remove(group); },
    };
    return beacon;
  },
  calls: { armed: () => false }, guide: { path() {}, off() {} },
  world: { teleport(_x, _z, callback) { debugPut = callback; return () => { debugCancels++; }; } },
  setPhase() {}, endEvent() {}, start() {},
  transition(task) {
    transitionCount++;
    return new Promise(resolve => { transitions.push({ task, resolve }); });
  },
};
X.kinds = {};

setupPedalo(X);
const pedalo = X.kinds.pedalo;
pedalo.tick(1.6, true); // Build the near-shore meshes and queue the debug streaming placement.
assert.equal(typeof debugPut, 'function');
const meshes = scene.children.filter(child => child.isInstancedMesh);
assert.equal(meshes.length, 3);
assert.equal(markers.size, 1);
const disposalEvents = new Map();
for (const mesh of meshes) {
  disposalEvents.set(mesh, 0);
  mesh.addEventListener('dispose', () => disposalEvents.set(mesh, disposalEvents.get(mesh) + 1));
}
const geometries = new Set(meshes.map(mesh => mesh.geometry));
let geometryDisposals = 0;
for (const geometry of geometries) geometry.addEventListener('dispose', () => geometryDisposals++);
const materials = new Set(meshes.flatMap(mesh => Array.isArray(mesh.material) ? mesh.material : [mesh.material]));
let materialDisposals = 0;
for (const material of materials) material.addEventListener('dispose', () => materialDisposals++);

pedalo.start(pedalo.slot);
assert.equal(transitionCount, 1);
assert.equal(car.floats, true);
assert.equal(swapLocked, true);
assert.equal(simulationHeld, true);

pedalo.stop();
assert.equal(pedalo.R, null, 'ordinary stop clears the active race');
assert.equal(car.floats, false);
assert.equal(swapLocked, false);
assert.equal(simulationHeld, false);
assert.equal(scene.children.filter(child => child.isInstancedMesh).length, 3, 'ordinary stop keeps ambient boats available');
pedalo.start(pedalo.slot);
assert.equal(transitionCount, 2, 'ordinary stop leaves the race controller restartable');
assert.equal(car.floats, true);

pedalo.dispose();
pedalo.dispose();
assert.equal(pedalo.R, null);
assert.equal(car.floats, false);
assert.equal(car.wet, 0);
assert.equal(swapLocked, false);
assert.equal(simulationHeld, false);
assert.equal(preview, null);
assert.equal(markers.size, 0);
assert.equal(scene.children.filter(child => child.isInstancedMesh).length, 0);
assert.deepEqual([...disposalEvents.values()], [1, 1, 1], 'each rendered instanced mesh is disposed once');
assert.equal(geometryDisposals, geometries.size, 'each owned course geometry is disposed once');
assert.equal(materialDisposals, materials.size, 'the shared course material is disposed once');
assert.equal(beaconDisposals.length, 2, 'the join and checkpoint beacons are released once');
assert.equal(debugCancels, 1, 'terminal shutdown cancels outstanding debug streaming');

// Transition callbacks captured before shutdown must not teleport or reactivate the disposed race.
for (const transition of transitions) {
  await transition.task();
  transition.resolve();
}
await Promise.resolve();
assert.equal(teleports, 0);
const teleportsBeforeLateDebugCallback = debugTeleports;
debugPut();
assert.equal(debugTeleports, teleportsBeforeLateDebugCallback, 'late debug streaming callback cannot teleport after disposal');
assert.equal(pedalo.R, null);
pedalo.tick(1, true);
pedalo.update(1);
pedalo.start(pedalo.slot);
assert.equal(transitionCount, 2, 'disposed controller cannot start again');
assert.equal(scene.children.filter(child => child.isInstancedMesh).length, 0);

console.log('Pedalò terminal disposal, resource ownership, repeated shutdown and pending transition checks passed.');
