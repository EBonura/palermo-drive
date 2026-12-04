import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const three = new URL('../build/node_modules/three/', import.meta.url);
const transitionStub = new URL('./fixtures/discarica-transition-stub.mjs', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return next(new URL('build/three.module.js', three).href, context);
    if (specifier.startsWith('three/addons/')) return next(new URL('examples/jsm/' + specifier.slice(13), three).href, context);
    if (specifier === './transition.js' && context.parentURL.endsWith('/src/discarica.js')) return next(transitionStub.href, context);
    return next(specifier, context);
  },
});

class AudioContextStub {
  constructor() { this.sampleRate = 8000; this.currentTime = 1; this.state = 'running'; this.destination = {}; this.closeCount = 0; AudioContextStub.instances.push(this); }
  addEventListener() {}
  removeEventListener() {}
  createBuffer(_channels, length) { const data = new Float32Array(length); return { getChannelData: () => data }; }
  createGain() { return { gain: parameter(), connect() {}, disconnect() {} }; }
  createDynamicsCompressor() { return { threshold: {}, ratio: {}, connect() {} }; }
  createOscillator() { return { frequency: parameter(), type: '', connect() {}, start() {}, stop() {} }; }
  createBiquadFilter() { return { frequency: parameter(), Q: { value: 1 }, type: '', connect() {} }; }
  close() { this.closeCount++; this.state = 'closed'; return Promise.resolve(); }
}
AudioContextStub.instances = [];
function parameter() { return { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} }; }
globalThis.window = { AudioContext: AudioContextStub, devicePixelRatio: 1, addEventListener() {}, removeEventListener() {}, PALERMO_DATA: { bounds: [-1000, -1000, 1000, 1000] }, matchMedia: () => ({ matches: false }) };
globalThis.matchMedia = window.matchMedia;
globalThis.requestAnimationFrame = () => 1;
const context2d = new Proxy({}, { get: (target, key) => target[key] ?? (() => {}) });
globalThis.document = { hidden: false, addEventListener() {}, removeEventListener() {}, createElement: name => name === 'canvas' ? { getContext: () => context2d } : {} };

let intervalId = 0;
const intervals = new Map(), clearedIntervals = [];
const nativeSetInterval = globalThis.setInterval, nativeClearInterval = globalThis.clearInterval;
globalThis.setInterval = fn => { const id = ++intervalId; intervals.set(id, fn); return id; };
globalThis.clearInterval = id => { clearedIntervals.push(id); intervals.delete(id); };

const [{ createRave }, { createDiscarica }, THREE, { FLOOR }, { PIT }, { pendingTransitions }] = await Promise.all([
  import('../../src/rave.js'), import('../../src/discarica.js'), import('three'),
  import('../../src/rave-ground.js'), import('../../src/discarica-ground.js'), import('./fixtures/discarica-transition-stub.mjs'),
]);

function makeWalls() {
  const segments = new Set(), keys = new Set();
  return {
    segments, keys,
    addSeg(segment, _x0, _z0, _x1, _z1, bucketKeys) { segments.add(segment); keys.add(segment); bucketKeys?.add(segment); },
    removeSegments(remove, bucketKeys) { for (const segment of remove) segments.delete(segment); for (const key of bucketKeys) keys.delete(key); },
  };
}
function watchScene(scene) {
  const counts = new Map(), instances = new Map();
  scene.traverse(object => {
    if (object.geometry && !counts.has(object.geometry)) { counts.set(object.geometry, 0); object.geometry.addEventListener('dispose', () => counts.set(object.geometry, counts.get(object.geometry) + 1)); }
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) if (material && !counts.has(material)) {
      counts.set(material, 0); material.addEventListener('dispose', () => counts.set(material, counts.get(material) + 1));
    }
    if (object.isInstancedMesh && !instances.has(object)) { instances.set(object, 0); object.addEventListener('dispose', () => instances.set(object, instances.get(object) + 1)); }
  });
  return { counts, instances };
}

// Rave can unload and rebuild when the camera travels away; terminal disposal also releases the floor and static wall registrations.
{
  const scene = new THREE.Scene(), walls = makeWalls(), actors = new Set(), removed = [];
  const camera = { position: { x: FLOOR.x, z: FLOOR.z } };
  let actorId = 0;
  const rave = createRave({ scene, camera, car: { x: FLOOR.x, z: FLOOR.z, vx: 0, vz: 0, th: 0 }, game: { settings: { musicVolume: 0.5 } },
    pedestrians: {
      spawnScripted() { const id = ++actorId; actors.add(id); return id; }, face() {}, attachTo() {}, remove(id) { removed.push(id); actors.delete(id); },
    }, groundY: () => FLOOR.y, isNight: () => true, walls2d: walls,
  });
  rave.setPowered(true);
  rave.update(0.1);
  assert.ok(rave.built);
  assert.ok(rave.crowdSize > 0);
  assert.equal(walls.segments.size, 4);
  assert.equal(intervals.size, 1, 'nearby music owns one scheduling timer');

  camera.position.x = FLOOR.x + 900;
  rave.update(0.5);
  assert.equal(rave.built, null, 'distance unload drops the stage');
  assert.equal(walls.segments.size, 4, 'distance unload retains reusable collision registration');
  assert.equal(rave.crowdSize, 0);
  camera.position.x = FLOOR.x;
  rave.update(0.5);
  assert.ok(rave.built, 'the scene rebuilds after returning');
  const watched = watchScene(scene), audio = AudioContextStub.instances.at(-1);
  rave.dispose(); rave.dispose(); rave.update(1); rave.setPowered(true);
  assert.equal(scene.children.length, 0);
  assert.equal(walls.segments.size, 0);
  assert.equal(walls.keys.size, 0);
  assert.equal(intervals.size, 0);
  assert.equal(clearedIntervals.length, 2, 'distance unload and terminal teardown each stop their own timer');
  assert.equal(audio.closeCount, 1);
  assert.equal(actors.size, 0);
  assert.equal(new Set(removed).size, removed.length, 'each dancer is removed once');
  for (const count of watched.counts.values()) assert.equal(count, 1, 'each owned geometry/material is disposed once');
  for (const count of watched.instances.values()) assert.equal(count, 1, 'each instanced mesh releases its instance buffer once');
}

// Discarica releases its generated textures, gulls, plume, debris and collision fence, and invalidates queued recovery work.
{
  const scene = new THREE.Scene(), walls = makeWalls();
  const camera = { position: { x: PIT.x, z: PIT.z }, projectionMatrix: { elements: [0, 0, 0, 0, 0, 1] } };
  const teleports = [], vehicle = { camMoment() {}, teleport: (...args) => teleports.push(args) };
  const dump = createDiscarica({ scene, camera, car: { x: PIT.x + 500, z: PIT.z, vx: 0, vz: 0 }, game: { state: 'play', settings: { volume: 0 } },
    groundY: () => 0, isNight: () => false, walls2d: walls, vehicle,
  });
  dump.update(0.1);
  assert.ok(dump.built());
  assert.ok(scene.children.length >= 3, 'yard, smoke and daytime gulls are built');
  assert.ok(walls.segments.size > 0);
  dump.burst(PIT.x, 3, PIT.z, 3);
  assert.equal(scene.children.length >= 4, true, 'debris joins the scene');
  const watched = watchScene(scene), audio = AudioContextStub.instances.at(-1);
  assert.ok(audio);
  dump.update(0.2); // a nearby daytime call starts gull audio.
  const recovery = dump.recover({ hold: 1 });
  assert.equal(pendingTransitions.length, 1);
  const returned = dump.dispose(); dump.dispose();
  assert.equal(returned, recovery, 'dispose returns the pending recovery completion');
  assert.equal(scene.children.length, 0);
  assert.equal(walls.segments.size, 0);
  assert.equal(walls.keys.size, 0);
  assert.equal(dump.built(), false);
  assert.equal(dump.parts, null);
  assert.equal(audio.closeCount, 1);
  for (const count of watched.counts.values()) assert.equal(count, 1, 'each owned geometry/material is disposed once');
  for (const count of watched.instances.values()) assert.equal(count, 1, 'each instanced mesh releases its instance buffer once');
  const queued = pendingTransitions.shift();
  assert.equal(await queued.work(), false, 'a queued recovery is invalidated after terminal disposal');
  queued.resolve(false);
  await recovery;
  assert.deepEqual(teleports, [], 'queued recovery cannot move the player after teardown');
  await assert.doesNotReject(dump.recover());
  dump.update(1); dump.burst(PIT.x, 0, PIT.z, 2);
  assert.equal(scene.children.length, 0);
  assert.equal(walls.segments.size, 0);
}

globalThis.setInterval = nativeSetInterval;
globalThis.clearInterval = nativeClearInterval;
console.log('Rave and Discarica distance rebuilds remain reusable; terminal teardown releases owned scene, audio, actor and collision resources and blocks pending recovery.');
