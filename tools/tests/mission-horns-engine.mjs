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
globalThis.window = { PALERMO_DATA: { bounds: [-1000, -1000, 1000, 1000] } };
const [{ createHornsEvents }, THREE] = await Promise.all([
  import('../../src/event-horns.js'),
  import('three'),
]);

function fixture() {
  const phases = [], fares = [], outcomes = [], events = [], removed = [];
  const car = { x: 0, z: 0, th: 0, vx: 0, vz: 0, lift: 0, kind: 'car' };
  let nextId = 0;
  const pedestrians = {
    info: id => ({ id, x: car.x - 4, y: 0, z: car.z }),
    spawnScripted: () => ++nextId, face() {}, setBounce() {}, remove: id => removed.push(id), personNear: () => null,
  };
  globalThis.CustomEvent = class CustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail; } };
  globalThis.dispatchEvent = event => events.push(event);
  const X = {
    scene: new THREE.Scene(), car, pedestrians, T: (_it, en) => en,
    hud: { toast() {}, set() {}, result: (...args) => outcomes.push(args), burst() {} },
    eur: String, speed: () => Math.hypot(car.vx, car.vz), say() {}, groundAt: () => 0, driverPos: {},
    vehicle: { seats: [] }, ROUTES: { horns: [['horns', 100, [[0, 0], [1, 1]]]] },
    calls: { hideBeacon() {} }, setPhase: phase => phases.push(phase), guide: { path() {}, off() {} },
    destBeacon: { set() {}, show() {} }, addMarker: () => 'marker', dropMarker() {}, aim() {},
    addFare: (amount, type) => fares.push({ amount, type }), charHead: () => ({}),
  };
  const controller = createHornsEvents(X);
  const slot = { callers: [] };
  return { controller, slot, car, scene: X.scene, phases, fares, outcomes, events, removed };
}

{
  const f = fixture();
  f.controller.start(f.slot);
  f.controller.update(4.5);
  assert.equal(f.controller.state.phase, 'go', 'the route engine starts after the introduction');
  f.controller.update(111);
  assert.equal(f.controller.state.phase, 'done', 'the Mission Engine expires the arch route');
  assert.equal(f.fares.length, 0);
  assert.equal(f.outcomes.length, 1);
  f.controller.stop();
}

{
  const f = fixture();
  f.controller.start(f.slot);
  const gate = f.controller.state.gate;
  f.car.x = gate.x - gate.ux * 3; f.car.z = gate.z - gate.uz * 3;
  f.controller.update(4.5);
  f.controller.update(0.1);
  f.car.x = gate.x + gate.ux; f.car.z = gate.z + gate.uz;
  f.car.vx = gate.ux * 8; f.car.vz = gate.uz * 8;
  f.controller.update(0.1);
  assert.equal(f.controller.state.phase, 'pass', 'a valid directional crossing advances to the squeeze-through objective');
  assert.equal(f.fares.length, 0, 'crossing alone does not award the fare');
  f.controller.update(2.21);
  assert.equal(f.controller.state.phase, 'done', 'clearing the arch completes the declared objective sequence');
  assert.equal(f.fares.length, 1);
  assert.equal(f.events.filter(event => event.type === 'pd-horns').length, 1);
  assert.equal(f.outcomes.length, 1);
  f.controller.stop();
  assert.equal(f.fares.length, 1, 'stop after completion does not repeat the reward');
}

{
  const f = fixture();
  f.controller.start(f.slot);
  f.controller.update(4.5);
  f.controller.stop();
  assert.equal(f.controller.active(), false, 'stop cancels the Mission Engine run');
  assert.equal(f.removed.length, 2, 'stop releases both scripted pedestrians');
  f.controller.start(f.slot);
  const disposals = [];
  f.scene.traverse(node => {
    for (const resource of [node.geometry, node.material]) {
      resource?.addEventListener('dispose', () => disposals.push(resource));
    }
  });
  f.controller.dispose();
  f.controller.dispose();
  f.controller.start(f.slot);
  assert.equal(f.scene.children.length, 0);
  assert.equal(f.controller.active(), false);
  assert.equal(disposals.length, 4);
  assert.equal(new Set(disposals).size, 4);
}

console.log('Horns mission engine tests passed: route timeout, directional crossing, ordered completion, payout and cancellation.');
