import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const three = new URL('../build/node_modules/three/', import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return next(new URL('build/three.module.js', three).href, context);
    if (specifier.startsWith('three/addons/')) return next(new URL('examples/jsm/' + specifier.slice(13), three).href, context);
    return next(specifier, context);
  },
});

globalThis.window = { devicePixelRatio: 1, PALERMO_DATA: { bounds: [-500, -500, 500, 500], roads: [
  { n: 'Corso Vittorio Emanuele', k: 'primary', p: [-100, 0, 0, 0, 100, 0, 200, 0] },
  { n: 'Via Calatafimi', k: 'primary', p: [-200, 0, -100, 0] },
  { n: 'Via Foro Italico', k: 'primary', p: [200, 0, 300, 0] },
] } };
globalThis.localStorage = { getItem: () => '7', setItem() {} };
globalThis.CustomEvent ??= class extends Event { constructor(type, options = {}) { super(type); this.detail = options.detail; } };
const events = new EventTarget();
globalThis.dispatchEvent = event => events.dispatchEvent(event);

const [{ default: setupFestino }, THREE, { JOBS, KIND_COLOR }] = await Promise.all([
  import('../../src/job-festino.js'), import('three'), import('../../src/event-calls.js'),
]);

const scene = new THREE.Scene(), removedActors = [], detachedActors = [], droppedMarkers = [], slots = [], pins = [];
const wallSegments = new Set(), wallKeys = new Set(), marker = { x: 0, z: 0 };
let nextActor = 100, disposedCrowds = 0, maker, canceled = 0, phase = '';
const pedestrianInfo = new Map([[7, { id: 7, x: 0, z: 0 }], [8, { id: 8, x: 0, z: 0 }]]);
const pedestrians = {
  info: id => pedestrianInfo.get(id) ?? null,
  spawnScripted() { const id = nextActor++; pedestrianInfo.set(id, { id, x: 0, z: 0 }); return id; },
  attachTo() {}, detach: id => detachedActors.push(id), remove: id => { removedActors.push(id); pedestrianInfo.delete(id); },
  spriteCrowd(n, cast) { return {
    cast: [0], put() {}, show() {}, dispose() { disposedCrowds++; }, n,
  }; },
};
const X = {
  scene, car: { x: 0, z: 0, th: 0, vx: 0, vz: 0, nosFreeT: 0, nosLock: false }, pedestrians,
  params: new URLSearchParams('festino=1&debug=1'), game: { time: { hour: 22 } }, phone: false,
  slots, pins, kinds: {}, director: { add(type, find) { assert.equal(type, 'festino'); maker = find; }, state: { slot: null }, cancel() { canceled++; } },
  proj(lat, lon) { return lon > 13.37 ? [300, 0] : lon < 13.36 ? [-200, 0] : [100, 0]; },
  groundAt: () => 0, now: () => 10, isNight: () => true,
  walls2d: {
    addSeg(seg, _x0, _z0, _x1, _z1, keys) { wallSegments.add(seg); keys.add(seg); },
    removeSegments(segments, keys) { for (const seg of segments) wallSegments.delete(seg); for (const key of keys) wallKeys.delete(key); },
  },
  addMarker: () => marker, dropMarker: value => droppedMarkers.push(value),
  say() {}, setPhase: value => { phase = value; }, aim() {}, speed: () => 0,
  seatFn: () => () => {}, seatPos: {}, driverPos: {}, eur: String, T: (_it, en) => en,
  hud: { toast() {}, set() {}, result() {}, burst() {} }, calls: { hideBeacon() {} },
  guide: { to() {}, off() {} }, destBeacon: { R: 20, show() {} }, destInfo: id => ({ id, name: id, x: 200, z: 0 }),
  addFare() {}, endEvent() {}, snapRoad: (x, z) => ({ x, z, d: 0, dx: 1, dz: 0, w: 8 }),
};
setupFestino(X);
const controller = X.kinds.festino;
const debug = window.__festino;
assert.ok(JOBS.has('festino'));
assert.equal(KIND_COLOR.festino, '#f5d77a');

debug.forceOn();
controller.tick(0.1, true);
assert.equal(debug.built, true, 'nearby Festino builds its cart, crowd, mayor and route walls');
assert.ok(scene.children.length >= 2);
assert.equal(wallSegments.size, 4);
assert.equal(slots.includes(debug.slot), true);
assert.equal(pins.length, 1, 'map pin is registered');

const mayor = debug.mayor;
const caller = 7;
debug.slot.callers = [caller];
debug.slot.dest = { name: 'Hospital', x: 200, z: 0 };
controller.start(debug.slot);
X.director.state.slot = debug.slot;
debug.slot.callers = [8];
assert.ok(debug.e);
controller.dispose();
controller.dispose();
controller.start(debug.slot);
controller.tick(1, true);
assert.equal(debug.e, null, 'terminal dispose cancels any active ride');
assert.equal(debug.on, false);
assert.equal(debug.built, false);
assert.equal(scene.children.length, 0, 'cart and fireworks leave the scene');
assert.equal(disposedCrowds, 1);
assert.equal(removedActors.filter(id => id === mayor).length, 1, 'the attached mayor is removed once');
assert.ok(detachedActors.includes(caller), 'the active passenger is detached before removal');
assert.equal(removedActors.filter(id => id === caller).length, 1, 'the active passenger is removed once');
assert.equal(removedActors.filter(id => id === 8).length, 1, 'a pending caller is removed once');
assert.ok(droppedMarkers.length >= 1);
assert.equal(slots.includes(debug.slot), false);
assert.equal(pins.length, 0, 'map pin is removed');
assert.equal(wallSegments.size, 0, 'route collision segments are unregistered');
assert.equal(wallKeys.size, 0, 'route collision bucket keys are released');
assert.equal(canceled, 1, 'the director offer is canceled once when Festino turns off');
assert.equal(window.__festino, undefined, 'debug state does not retain disposed resources');

console.log('Festino terminal disposal is idempotent and releases scene, actor, marker, slot, pin and wall resources.');
