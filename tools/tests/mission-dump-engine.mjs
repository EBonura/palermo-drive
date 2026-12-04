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

const [{ createDumpEvents }, { PIT }] = await Promise.all([
  import('../../src/event-dump.js'),
  import('../../src/discarica-ground.js'),
]);

function fixture() {
  const phases = [], fares = [], results = [], removed = [], dropped = [];
  const car = { x: PIT.x - 100, z: PIT.z, th: 0, vx: 0, vz: 0, lift: 0 };
  let inPit = false;
  const state = { lip: 0, air: false };
  const pedestrian = { x: car.x, y: 0, z: car.z };
  const X = {
    car, ROUTES: { dump: [['dump', 9, [[car.x, car.z], [PIT.x, PIT.z]]]] },
    pedestrians: {
      info: () => pedestrian, spawnScripted: () => 1, face() {}, setBounce() {}, remove: id => removed.push(id),
    },
    T: (_it, en) => en, hud: { toast() {}, set() {}, result: (...args) => results.push(args), burst() {} },
    eur: String, speed: () => 10, say() {}, vehicle: { camMoment() {} }, driverPos: {},
    calls: { hideBeacon() {} }, setPhase: phase => phases.push(phase), guide: { path() {}, off() {} },
    destBeacon: { set() {}, show() {} }, addMarker: () => 'marker', dropMarker: marker => dropped.push(marker),
    aim() {}, endEvent: ok => phases.push(`end:${ok}`), addFare: (amount, type) => fares.push({ amount, type }),
    charHead: () => ({}),
  };
  const dump = {
    state, IN_PIT: 10, hold() {}, inPit: () => inPit,
    recover: async () => {},
  };
  const controller = createDumpEvents(X, dump);
  const slot = { callers: [], x: car.x, z: car.z };
  return { controller, slot, car, state, phases, fares, results, removed, dropped, setInPit: value => { inPit = value; } };
}

{
  const f = fixture();
  f.controller.start(f.slot);
  f.controller.update(3.5);
  assert.equal(f.controller.state.phase, 'go');
  f.controller.update(56.1);
  assert.equal(f.controller.state.phase, 'done', 'the Mission Engine times out the landfill route');
  assert.equal(f.fares.length, 0);
  assert.equal(f.results.length, 1);
  f.controller.stop();
  assert.deepEqual(f.removed, [1]);
}

{
  const f = fixture();
  f.controller.start(f.slot);
  f.controller.update(3.5);
  f.setInPit(true);
  f.controller.update(56.1);
  assert.equal(f.controller.state.phase, 'fall', 'entering the pit advances the declared objective sequence');
  f.car.x = PIT.x; f.car.z = PIT.z;
  f.controller.update(1.4);
  assert.equal(f.controller.state.phase, 'done', 'the fall objective completes through the Mission Engine');
  assert.equal(f.fares.length, 1, 'successful completion pays exactly once');
  assert.equal(f.results.length, 1);
  f.controller.stop();
  assert.equal(f.fares.length, 1, 'stopping after completion does not repeat the payout');
}

{
  const f = fixture();
  f.controller.start(f.slot);
  f.controller.update(3.5);
  f.controller.stop();
  assert.deepEqual(f.removed, [1], 'cancellation releases the scripted caller');
  assert.equal(f.controller.active(), false);
}

console.log('Dump mission engine tests passed: route timeout, ordered pit/fall objectives, payout and cancellation.');
