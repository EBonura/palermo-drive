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

globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.location = { search: '' };
const { createPennaEvents } = await import('../../src/event-penna.js');

function fixture() {
  const actors = new Map(), removed = [], phases = [], holds = [];
  const car = { x: 0, z: 0, th: 0, vx: 0, vz: 0, vf: 0, w: 0 };
  const pedestrians = {
    info: id => actors.get(id),
    spawnScripted(_look, x, z) { const id = Math.max(0, ...actors.keys()) + 1; actors.set(id, { id, x, y: 0, z, state: 'stand' }); return id; },
    setBounce() {}, face() {}, walkTo(id, x, z) { const actor = actors.get(id); if (actor) Object.assign(actor, { x, z, state: 'walk' }); },
    remove(id) { actors.delete(id); removed.push(id); },
    detach() {},
  };
  const X = {
    car, pedestrians, vehicle: { holdSim: on => holds.push(on) }, T: (_it, en) => en,
    hud: { toast() {}, set() {}, result() {}, burst() {} }, eur: String, speed: () => Math.hypot(car.vx, car.vz),
    say() {}, setPhase: phase => phases.push(phase), aim() {}, now: () => 0,
    calls: { hideBeacon() {} }, driverPos: {}, charHead: () => ({}),
  };
  const controller = createPennaEvents(X);
  const makeSlot = () => {
    const callers = [];
    for (let i = 0; i < 3; i++) {
      const id = i + 1;
      actors.set(id, { id, x: i, y: 0, z: 2, state: 'stand' }); callers.push(id);
    }
    return { x: 0, z: 0, dx: 0, dz: 1, coolUntil: 100, callers };
  };
  return { controller, makeSlot, actors, removed, phases, holds };
}

{
  const f = fixture(), slot = f.makeSlot();
  f.controller.start(slot);
  assert.equal(f.controller.state.phase, 'stop');
  f.controller.update(1.3);
  assert.equal(f.controller.state.phase, 'ask', 'the session advances the stop objective');
  f.controller.update(2.3);
  assert.equal(f.controller.state.phase, 'choice', 'the same session advances the ask objective');
  f.controller.stop();
  assert.equal(f.controller.active(), false);
  assert.equal(f.holds.at(-1), false, 'stop releases the vehicle hold and cancels the session');

  const next = f.makeSlot();
  f.controller.start(next);
  f.controller.update(1.3);
  assert.equal(f.controller.state.phase, 'ask', 'a stopped session can start another conversation');
  f.controller.stop();
  assert.equal(f.controller.active(), false);
}

{
  const f = fixture();
  const slot = f.makeSlot(), callerIds = [...slot.callers];
  f.controller.start(slot);
  f.controller.stop(); // normal cleanup lets the brothers walk back home
  f.controller.tick();
  assert.equal(f.removed.length, 0, 'homebound brothers remain owned by the controller');
  assert.equal(f.controller.dispose(), true, 'terminal teardown removes remaining homebound pedestrians');
  assert.deepEqual(f.removed.sort((a, b) => a - b), callerIds);
  assert.equal(f.controller.dispose(), false, 'terminal teardown is idempotent');
  f.controller.tick();
  f.controller.start(f.makeSlot());
  assert.equal(f.controller.active(), false, 'disposed controllers cannot restart');
}

console.log('Penna mission-session tests passed: objective progression, restart after cancellation and terminal pedestrian cleanup.');
