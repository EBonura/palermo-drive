import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const three = new URL('../build/node_modules/three/', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return next(new URL('build/three.module.js', three).href, context);
    if (specifier.startsWith('three/addons/')) return next(new URL('examples/jsm/' + specifier.slice(13), three).href, context);
    return next(specifier, context);
  },
  load(url, context, next) {
    const result = next(url, context);
    if (!url.endsWith('/src/audio-recover.js')) return result;
    return { ...result, source: result.source + '\nexport const __testHookCount = () => hooks.size;\n' };
  },
});

class AudioContextStub {
  constructor() { this.currentTime = 0; this.state = 'running'; this.destination = {}; this.closeCount = 0; AudioContextStub.instances.push(this); }
  addEventListener() {}
  removeEventListener() {}
  createMediaElementSource() { return { connect() {} }; }
  createGain() { return { gain: { value: 0, setTargetAtTime() {} }, connect() {} }; }
  createAnalyser() { return { fftSize: 0, smoothingTimeConstant: 0 }; }
  createStereoPanner() { return { pan: { value: 0 }, connect() {} }; }
  resume() { return Promise.resolve(); }
  close() { this.closeCount++; this.state = 'closed'; return Promise.resolve(); }
}
AudioContextStub.instances = [];
globalThis.window = {
  PALERMO_DATA: { bounds: [-10_000, -10_000, 10_000, 10_000] },
  AudioContext: AudioContextStub,
  matchMedia: () => ({ matches: false }),
  addEventListener() {}, removeEventListener() {},
};
globalThis.matchMedia = window.matchMedia;
globalThis.location = { search: '' };
globalThis.document = {
  hidden: false,
  addEventListener() {}, removeEventListener() {},
  createElement(name) {
    if (name !== 'canvas') return {};
    const context = new Proxy({}, { get: (_target, key) => key.startsWith('create') ? () => ({ addColorStop() {} }) : () => {} });
    return { width: 0, height: 0, getContext: () => context };
  },
};
globalThis.Audio = class {
  constructor() { this.paused = true; this.volume = 1; this.playCount = 0; }
  setAttribute() {} removeAttribute() {} load() {} pause() { this.paused = true; }
  play() { this.paused = false; this.playCount++; return Promise.resolve(); }
};

let nextTimer = 0;
const timers = new Map(), clearedTimers = [];
globalThis.setInterval = callback => { const id = ++nextTimer; timers.set(id, callback); return id; };
globalThis.clearInterval = id => { clearedTimers.push(id); timers.delete(id); };

const [{ Scene }, { createPubs }, audioRecover, fronts] = await Promise.all([
  import('three'), import('../../src/pubs.js'), import('../../src/audio-recover.js'), import('../../src/pub-fronts.js'),
]);

const scene = new Scene(), markers = new Set(), actors = new Set();
let markerId = 0, beaconDisposals = 0;
const car = { x: 0, z: 0, type: 'car' };
const X = {
  scene, car, camera: { position: { x: 0, z: 0 }, getWorldDirection(out) { out.set(0, 0, 1); } },
  pedestrians: {
    spawnCrowd() { return []; }, removeCrowd() {}, spawnScripted() { const id = actors.size + 1; actors.add(id); return id; },
    remove(id) { actors.delete(id); }, face() {}, info() { return null; }, setBounce() {},
  },
  groundAt: () => 0, speed: () => 0, say() {}, now: () => 0, lang: () => 'en',
  addMarker() { const id = ++markerId; markers.add(id); return id; }, dropMarker(id) { markers.delete(id); },
  makeBeacon() { return { beam: { scale: { set() {} } }, set() {}, show() {}, dispose() { beaconDisposals++; } }; },
};
const game = { state: 'play', settings: { musicVolume: 0 } };
const hooksBefore = audioRecover.__testHookCount();
const pubs = createPubs(X, { game });
assert.equal(timers.size, 1, 'factory installs its one pub music interval');
assert.equal(audioRecover.__testHookCount(), hooksBefore + 1, 'factory subscribes to audio recovery');

const [musicVenue, partialVenue] = [pubs.venues.find(v => v.def.music), pubs.venues.find(v => !v.def.music)];
assert.ok(musicVenue && partialVenue, 'fixture has one music venue and another front to cancel');
for (const [venue, x] of [[musicVenue, 0], [partialVenue, 2]]) {
  venue.door.x = x; venue.door.z = 0; venue.n.x = 0; venue.n.z = 1;
  venue.slot.x = x; venue.slot.z = 0;
}

// Let the real factory build Krust, then keep the other venue's own generator paused after it paints a texture.
let built = false;
for (let frame = 0; frame < 3000 && !built; frame++) {
  pubs.update(0.5, false);
  built = !!musicVenue.front;
}
assert.ok(built, 'factory completed a real pub front');
const ownedBuilt = new Set(), sharedSpriteGeometryDisposals = new Map();
musicVenue.front.group.traverse(({ geometry, material, type }) => {
  if (geometry && type === 'Sprite') {
    sharedSpriteGeometryDisposals.set(geometry, 0);
    geometry.addEventListener('dispose', () => sharedSpriteGeometryDisposals.set(geometry, sharedSpriteGeometryDisposals.get(geometry) + 1));
  } else if (geometry) ownedBuilt.add(geometry);
  for (const mat of Array.isArray(material) ? material : material ? [material] : []) {
    ownedBuilt.add(mat);
    if (mat.map && mat.blending !== 2) ownedBuilt.add(mat.map);
  }
});
const textureDisposals = new Map(), geometryDisposals = new Map(), materialDisposals = new Map();
for (const resource of ownedBuilt) {
  const map = resource.isTexture ? textureDisposals : resource.isBufferGeometry ? geometryDisposals : materialDisposals;
  map.set(resource, 0); resource.addEventListener('dispose', () => map.set(resource, map.get(resource) + 1));
}

let canvasesBefore = 0;
const originalCreateElement = document.createElement;
document.createElement = name => { if (name === 'canvas') canvasesBefore++; return originalCreateElement(name); };
for (let frame = 0; frame < 1000 && !partialVenue.build; frame++) pubs.update(0.5, false);
assert.ok(partialVenue.build, 'factory queued a second front');
for (let step = 0; step < 100 && canvasesBefore === 0; step++) partialVenue.build.next();
assert.ok(canvasesBefore > 0, 'partial front owns a painted canvas texture');
document.createElement = originalCreateElement;

// Run the actual audio timer once so createMusic opens its media graph and owns a context.
for (const callback of timers.values()) callback();
assert.equal(musicVenue.music.loaded, true, 'music interval opened the venue audio element');
assert.equal(AudioContextStub.instances.length, 1, 'music timer lazily created its audio context');

pubs.dispose(); pubs.dispose();
assert.equal(timers.size, 0, 'terminal disposal clears the actual music interval');
assert.deepEqual(clearedTimers, [1], 'music interval is cleared exactly once');
assert.equal(audioRecover.__testHookCount(), hooksBefore, 'terminal disposal unsubscribes its audio recovery callback');
assert.equal(AudioContextStub.instances[0].closeCount, 1, 'terminal disposal closes the music context');
for (const [resource, count] of [...textureDisposals, ...geometryDisposals, ...materialDisposals]) assert.equal(count, 1, `${resource.type} disposed exactly once`);
for (const count of sharedSpriteGeometryDisposals.values()) assert.equal(count, 0, 'front disposal preserves the renderer-owned shared sprite geometry');
assert.equal(scene.children.length, 0, 'built front and all owned scene objects are removed');
assert.equal(markers.size, 0, 'pub slot markers are removed');
assert.equal(actors.size, 0, 'pub callers and crowds are removed');
assert.equal(beaconDisposals, 1, 'errand beacon is disposed exactly once');
assert.equal(pubs.update(1, true), null, 'disposed factory ignores later updates');
assert.equal(pubs.venues.every(v => !v.front && !v.build && !v.notes && !v.ring && !v.music), true, 'all venue owners are cleared');
console.log('Pub factory disposal releases its music lifecycle, built front, partial front, markers and actors.');
