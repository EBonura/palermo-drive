import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { createMissionEngine, createMissionSubscription, approachMissionVehicle, retainBoardedPassengers, releaseMissionPassengers, requestMissionWorldPosition, beginMissionResult, setMissionPhase, updateMissionResult, createMissionLeg, createRouteEncounter, createMissionObjectives, MISSION_OBJECTIVE_SCHEMA } from '../../src/mission-engine.js';
import { stopMissionRoute } from '../../src/route-guide.js';
import { removeMissionProps } from '../../src/mission-engine.js';

{
  const calls = [];
  const failure = new Error('dispose failed');
  const shared = { dispose() { calls.push('shared'); throw failure; } };
  const geometry = { dispose() { calls.push('geometry'); } };
  const first = { traverse(visit) { visit({ material: shared }); } };
  const second = { traverse(visit) { visit({ geometry, material: shared }); } };
  const scene = { remove(...roots) { assert.deepEqual(roots, [first, second]); calls.push('remove'); } };
  assert.throws(() => removeMissionProps(scene, first, second), error => error === failure);
  assert.deepEqual(calls, ['remove', 'shared', 'geometry']);
}

for (const arrivalFirst of [true, false]) {
  const mission = createMissionEngine();
  const leg = createMissionLeg(mission, { id: 'deadline-leg', title: 'Route', arrival: 'destination', arrivalFirst });
  const state = { left: 1 };
  leg.start(1);
  assert.equal(leg.update(state, 1, true), false);
  assert.equal(state.left, 0);
  assert.equal(mission.getState(), arrivalFirst ? 'completed' : 'failed');
}

const three = new URL('../build/node_modules/three/', import.meta.url);
{
  const origin = { x: 10, z: 20 };
  const target = { x: 45, z: 70 };
  const engine = createMissionEngine();
  engine.registerMission({ id: 'interaction-then-route', startPosition: origin, objectives: [
    { type: 'complete-interaction', interactionId: 'accept' },
    { type: 'reach-location', target },
  ] });
  engine.start('interaction-then-route');
  let positionReads = 0;
  const context = { get position() { positionReads++; return target; } };
  engine.step(0.1, context);
  assert.equal(positionReads, 0, 'an interaction with a known start position does not sample coordinates');
  engine.recordEvent('interact', { interactionId: 'accept' });
  engine.step(0.1, context);
  assert.ok(positionReads > 0, 'the following route objective samples coordinates');
  assert.equal(engine.getState(), 'completed');
}
{
  const overrides = [{ target: { x: 1, z: 2 } }, { itemId: 'parcel', target: { x: 3, z: 4 } }];
  const objectives = createMissionObjectives('delivery', overrides);
  assert.deepEqual(objectives.map(({ id, type }) => [id, type]), [
    ['pickup-order', 'complete-interaction'], ['deliver-order', 'deliver-item'],
  ]);
  assert.deepEqual(objectives.map(({ target }) => target), overrides.map(({ target }) => target));
  assert.equal(objectives[0].interactionId, 'load-parcel');
  assert.equal(objectives[1].itemId, 'parcel');
  assert.notEqual(objectives[0], MISSION_OBJECTIVE_SCHEMA.missionProfiles.delivery[0], 'runtime overrides never mutate shared profile data');
  assert.throws(() => createMissionObjectives('missing-profile'), /Unknown mission objective profile/);
  assert.throws(() => createMissionObjectives('delivery', null), /overrides must be an array/);
}
{
  const phases = [], state = {};
  setMissionPhase({ setPhase: phase => phases.push(phase) }, state, 'go', 'ride');
  assert.deepEqual(state, { phase: 'go' });
  assert.deepEqual(phases, ['ride']);
  beginMissionResult({ setPhase: phase => phases.push(phase) }, state, 4.5, 'paid', 'done');
  assert.deepEqual(state, { phase: 'paid', resultLeft: 4.5 });
  assert.deepEqual(phases, ['ride', 'done']);
}
{
  const engine = createMissionEngine();
  engine.registerMission({ id: 'collection-progress', objectives: [{ id: 'pickups', type: 'collect-item', itemId: 'item', count: 2 }] });
  assert.equal(engine.getObjectiveProgress('pickups'), 0);
  engine.start('collection-progress');
  engine.recordEvent('collect', { itemId: 'item' });
  assert.equal(engine.getObjectiveProgress('pickups'), 1);
  engine.recordEvent('collect', { itemId: 'item' });
  assert.equal(engine.getObjectiveProgress('pickups'), 2, 'completed objectives retain readable progress');
  engine.start('collection-progress');
  assert.equal(engine.getObjectiveProgress('pickups'), 0, 'a new run resets objective progress');
  engine.recordEvent('collect', { itemId: 'item' });
  engine.cancel('test');
  assert.equal(engine.getObjectiveProgress('pickups'), 1, 'cancelled runs retain their final objective progress');
  engine.dispose();
  assert.equal(engine.getObjectiveProgress('pickups'), 0, 'disposed engine releases objective snapshots');
}
{
  const arrivals = [], outcomes = [];
  const route = createRouteEncounter({
    id: 'event-route', titleIt: 'Percorso', titleEn: 'Route', arrival: 'arrive', action: 'finish',
    onArrival: () => arrivals.push('arrived'), onOutcome: ok => outcomes.push(ok),
  });
  route.start(2, 'Destination');
  assert.equal(route.remainingAfter(0.5), 1.5);
  route.step(0.5);
  route.arrive();
  assert.deepEqual(arrivals, ['arrived'], 'arrival advances to the untimed event-specific action');
  route.complete();
  assert.deepEqual(outcomes, [true], 'the route and event action share one outcome lifecycle');
  route.stop();
  assert.deepEqual(outcomes, [true], 'stopping a completed event does not emit a second outcome');
}
{
  const outcomes = [];
  const route = createRouteEncounter({
    id: 'expiring-route', titleIt: 'Percorso', titleEn: 'Route', arrival: 'arrive',
    onOutcome: ok => outcomes.push(ok),
  });
  route.start(1);
  route.step(1);
  assert.deepEqual(outcomes, [false], 'an uncompleted route expires once');
  route.stop();
  assert.deepEqual(outcomes, [false], 'cancellation after timeout is idempotent');
}
{
  const completed = [];
  const engine = createMissionEngine({ onObjectiveComplete: ({ objective }) => completed.push(objective.id) });
  engine.registerMission({ id: 'timed-sequence', objectives: [
    { id: 'intro', type: 'complete-interaction', timeLimit: 1, completeOnTimeout: true },
    { id: 'choice', type: 'complete-interaction', interactionId: 'choice' },
  ] });
  engine.start('timed-sequence');
  engine.step(0.6);
  assert.equal(engine.getActiveMission().currentObjective.id, 'intro');
  assert.ok(Math.abs(engine.getActiveMission().currentObjective.remainingTime - 0.4) < 1e-9);
  engine.step(0.4);
  assert.deepEqual(completed, ['intro'], 'configured objective timeout advances the sequence');
  assert.equal(engine.getActiveMission().currentObjective.id, 'choice');
  engine.recordEvent('interact', { interactionId: 'choice' });
  assert.equal(engine.getState(), 'completed');
  engine.dispose();
}
{
  const calls = [], state = { resultLeft: 0.15 };
  const end = ok => calls.push(ok);
  assert.equal(updateMissionResult({ endEvent: end }, state, 0.1, true), false);
  assert.equal(updateMissionResult({ endEvent: end }, state, 0.1, true), true);
  assert.deepEqual(calls, [true], 'shared result timer ends exactly once after crossing zero');
  assert.equal(updateMissionResult({ endEvent: end }, state, 1, false), true);
  assert.deepEqual(calls, [true], 'expired result does not emit a second outcome');
  const custom = [];
  updateMissionResult({ endEvent: end }, { resultLeft: 0.1 }, 0.2, false, ok => custom.push(ok));
  assert.deepEqual(custom, [false], 'callers can preserve their custom expiry behavior');
}
{
  let ready;
  let cancellations = 0;
  const request = requestMissionWorldPosition({
    teleport(_x, _z, callback) { ready = callback; return () => { cancellations++; }; },
  }, 12, 34, 1000);
  request.cancel();
  assert.equal(await request.ready, false);
  ready();
  assert.equal(cancellations, 1, 'cancelling placement releases the streaming request once');
  assert.equal(requestMissionWorldPosition(null, 0, 0).ready instanceof Promise, true);
}
registerHooks({
  resolve(specifier, context, next) {
    if (specifier === 'three') return next(new URL('build/three.module.js', three).href, context);
    if (specifier.startsWith('three/addons/')) return next(new URL('examples/jsm/' + specifier.slice(13), three).href, context);
    return next(specifier, context);
  },
});

function createMockWallet(initial = 0) {
  let balance = initial;
  const calls = [];
  return {
    add(amount) {
      balance += amount;
      calls.push({ op: 'add', amount });
    },
    subtract(amount) {
      balance -= amount;
      calls.push({ op: 'subtract', amount });
    },
    getBalance: () => balance,
    getCalls: () => calls.slice(),
  };
}

{
  const removed = [], pedestrians = { remove: id => removed.push(id) };
  const passengers = [{ id: 1, seated: true }, { id: 2, seated: false }, { id: 3, seated: true }];
  assert.deepEqual(retainBoardedPassengers(pedestrians, passengers), [passengers[0], passengers[2]]);
  assert.deepEqual(removed, [2]);
  assert.equal(retainBoardedPassengers(pedestrians, [{ id: 4, seated: false }]), null);
  assert.deepEqual(removed, [2]);
}

for (const ok of [true, false]) {
  const calls = [], passengers = [{ id: 1, seated: true }, { id: 2, seated: true }];
  const car = { x: 2, z: 3, th: 0 }, destination = { x: 10, z: 20, vx: 10, vz: 30 };
  releaseMissionPassengers({ detach: id => calls.push(['detach', id]), walkTo: (...args) => calls.push(['walk', ...args]) }, passengers, car, destination, ok);
  assert.deepEqual(passengers.map(p => p.seated), [false, false]);
  assert.deepEqual(calls.map(c => c[0]), ['detach', 'walk', 'detach', 'walk']);
  assert.deepEqual(calls[1].slice(1), ok ? [1, 10, 27, 2.2] : [1, 2 + Math.sin(1.2) * 9, 3 + Math.cos(1.2) * 9, 3.2]);
}

// Compare the shared boarding approach with the former in-controller calculation.
for (const angle of [0, Math.PI / 3, -Math.PI / 2]) for (const side of [-1, 1]) for (const timerKey of ['next', 'nx']) {
  const car = { x: 12, z: -7, th: angle }, sn = Math.sin(angle), cs = Math.cos(angle);
  const info = { x: car.x + cs * side * 2, z: car.z - sn * side * 2 };
  const actor = { id: 8, [timerKey]: 0 }, calls = [];
  const pedestrians = { walkTo: (...args) => calls.push(args) };
  const x = car.x + sn * -1.0 + cs * side * 1.0, z = car.z + cs * -1.0 - sn * side * 1.0;
  assert.equal(approachMissionVehicle(pedestrians, car, actor, info, 0.1, timerKey), Math.hypot(info.x - x, info.z - z) < 0.6);
  assert.deepEqual(calls, [[8, x, z, 2.8]]);
  approachMissionVehicle(pedestrians, car, actor, info, 0.1, timerKey);
  assert.equal(calls.length, 1, 'walking target is not reissued before 0.25 seconds');
  approachMissionVehicle(pedestrians, car, actor, info, 0.16, timerKey);
  assert.equal(calls.length, 2);
  assert.equal(approachMissionVehicle(pedestrians, car, actor, { x, z }, 0, timerKey), true);
}

{
  const active = new Set(); let hits = 0;
  const subscription = createMissionSubscription(fn => { active.add(fn); return () => active.delete(fn); }, () => hits++);
  subscription.start(); subscription.start();
  assert.equal(active.size, 1);
  for (const fn of active) fn();
  subscription.stop(); subscription.stop();
  assert.equal(active.size, 0);
  assert.equal(hits, 1);
}

{
  const calls = [], shared = { id: 'shared' }, local = { marker: { id: 'local' } };
  const X = { destMarker: shared, destBeacon: { show: v => calls.push(['beacon', v]) },
    dropMarker: marker => calls.push(['drop', marker]), guide: { off: () => calls.push(['off']) } };
  stopMissionRoute(X, false, local, 'marker');
  assert.equal(local.marker, null);
  assert.equal(X.destMarker, shared);
  assert.deepEqual(calls, [['beacon', false], ['drop', { id: 'local' }], ['off']]);
  calls.length = 0;
  stopMissionRoute(X, false, local, 'marker');
  assert.deepEqual(calls, [['beacon', false], ['off']]);
  stopMissionRoute(X);
  assert.equal(X.destMarker, null);
  calls.length = 0;
  stopMissionRoute(X, true, X, 'destMarker', true);
  assert.deepEqual(calls, [['off'], ['beacon', false], ['drop', null]], 'opt-in guide-first teardown preserves activity ordering');
}

// Objective callbacks can replace or cancel the current activity synchronously.
for (const action of ['cancel', 'replace']) {
  const wallet = createMockWallet();
  let engine;
  engine = createMissionEngine({ wallet, onObjectiveComplete() {
    if (action === 'cancel') engine.cancel();
    else engine.start('next');
  } });
  for (const id of ['first', 'next']) engine.registerMission({ id, reward: 10,
    objectives: [{ type: 'collect-item', itemId: 'item', count: 1 }] });
  engine.start('first');
  engine.recordEvent('collect', { itemId: 'item' });
  assert.equal(wallet.getBalance(), 0);
  if (action === 'replace') {
    assert.equal(engine.getActiveMission().id, 'next');
    assert.equal(engine.getActiveMission().currentObjectiveIndex, 0);
  } else assert.equal(engine.getActiveMission(), null);
}

for (const outcome of ['reward', 'penalty', 'starting']) {
  let engine;
  const replace = () => engine.start('next');
  engine = createMissionEngine({
    wallet: { add: replace, subtract: replace },
    onTransition: ({ to, mission }) => { if (outcome === 'starting' && to === 'starting' && mission.id === 'first') replace(); },
  });
  for (const id of ['first', 'next']) engine.registerMission({ id, reward: 10, penalty: 5,
    objectives: [{ type: 'collect-item', itemId: 'item', count: 1 }] });
  engine.start('first');
  if (outcome === 'reward') engine.recordEvent('collect', { itemId: 'item' });
  if (outcome === 'penalty') engine.fail('test');
  assert.equal(engine.getState(), 'active');
  assert.equal(engine.getActiveMission().id, 'next');
  assert.equal(engine.getActiveMission().currentObjectiveIndex, 0);
}

// 1. Declarative schema validation
assert.deepEqual(
  MISSION_OBJECTIVE_SCHEMA.states,
  ['available', 'starting', 'active', 'paused', 'completed', 'failed', 'cancelled'],
);
for (const type of [
  'reach-location',
  'collect-item',
  'deliver-item',
  'timed-objective',
  'complete-interaction',
  'return-to-start',
]) {
  const def = MISSION_OBJECTIVE_SCHEMA.objectiveTypes[type];
  assert.ok(def, `Missing objective type: ${type}`);
  assert.equal(typeof def.distanceThreshold, 'number');
  assert.equal(typeof def.timed, 'boolean');
  assert.equal(typeof def.labelIt, 'string');
  assert.equal(typeof def.labelEn, 'string');
  if (type === 'complete-interaction') assert.equal(typeof def.completeOnTimeout, 'boolean');
}
for (const preset of ['standard-delivery', 'timed-bonus', 'collection-complete']) {
  assert.ok(MISSION_OBJECTIVE_SCHEMA.rewardPresets[preset], `Missing reward preset: ${preset}`);
}

// 2. Full mission lifecycle + multi-objective progression:
//    available -> starting -> active -> paused -> active -> completed
//    reach-location -> collect-item -> deliver-item -> return-to-start
{
  const wallet = createMockWallet(100);
  const transitions = [];
  const completedObjectives = [];
  const outcomes = [];

  const engine = createMissionEngine({
    wallet,
    onTransition: ev => transitions.push(`${ev.from}->${ev.to}`),
    onObjectiveComplete: ev => completedObjectives.push(ev.objective.type),
    onOutcome: ev => outcomes.push({ ok: ev.ok, reason: ev.reason, missionId: ev.mission.id }),
  });

  assert.equal(engine.getState(), 'available');
  assert.equal(engine.getActiveMission(), null);

  engine.registerMission({
    id: 'market-run',
    titleIt: 'Spesa a Ballarò',
    titleEn: 'Ballarò Market Run',
    timeLimit: 120,
    reward: 75,
    objectives: [
      { id: 'go-market', type: 'reach-location', target: { x: 100, z: 0 }, distanceThreshold: 10 },
      { id: 'pick-crates', type: 'collect-item', count: 3, itemId: 'crate' },
      { id: 'drop-crates', type: 'deliver-item', target: { x: 200, z: 50 }, distanceThreshold: 12 },
      { id: 'go-home', type: 'return-to-start', distanceThreshold: 15 },
    ],
  });

  assert.equal(engine.start('market-run'), true);
  assert.equal(engine.getState(), 'active');
  assert.equal(engine.getRemainingTime(), 120);

  // First step captures startOrigin = (0, 0) and does not yet reach (100, 0)
  engine.step(1.0, { position: { x: 0, z: 0 } });
  assert.equal(engine.getActiveMission().currentObjectiveIndex, 0);
  assert.deepEqual(engine.getActiveMission().startOrigin, { x: 0, z: 0 });
  assert.equal(engine.getRemainingTime(), 119);

  // Pause freezes timer and ignores step / events
  assert.equal(engine.pause(), true);
  assert.equal(engine.getState(), 'paused');
  engine.step(10.0, { position: { x: 100, z: 0 } });
  assert.equal(engine.getRemainingTime(), 119, 'Timer must freeze while paused');
  assert.equal(engine.getActiveMission().currentObjectiveIndex, 0, 'Objectives must not advance while paused');
  assert.equal(engine.recordEvent('collect', { itemId: 'crate' }), false);

  // Resume returns to active
  assert.equal(engine.resume(), true);
  assert.equal(engine.getState(), 'active');

  // Objective 1: reach-location at (100, 0)
  engine.step(0.5, { position: { x: 95, z: 0 } });
  assert.equal(engine.getActiveMission().currentObjectiveIndex, 1);

  // Objective 2: collect-item (count 3, ignores mismatched itemId)
  assert.equal(engine.recordEvent('collect', { itemId: 'wrong' }), false);
  assert.equal(engine.recordEvent('collect', { itemId: 'crate', amount: 1 }), true);
  assert.equal(engine.getActiveMission().currentObjective.progress, 1);
  assert.equal(engine.recordEvent('collect', { itemId: 'crate', amount: 2 }), true);
  assert.equal(engine.getActiveMission().currentObjectiveIndex, 2);

  // Objective 3: deliver-item via proximity to (200, 50)
  engine.step(0.5, { position: { x: 205, z: 54 } }); // dist = sqrt(25+16) = 6.4 <= 12
  assert.equal(engine.getActiveMission().currentObjectiveIndex, 3);

  // Objective 4: return-to-start at captured origin (0, 0)
  engine.step(0.5, { position: { x: 8, z: 6 } }); // dist = 10 <= 15
  assert.equal(engine.getState(), 'completed');
  assert.equal(engine.getActiveMission(), null);

  assert.deepEqual(transitions, [
    'available->starting',
    'starting->active',
    'active->paused',
    'paused->active',
    'active->completed',
  ]);
  assert.deepEqual(completedObjectives, [
    'reach-location',
    'collect-item',
    'deliver-item',
    'return-to-start',
  ]);
  assert.deepEqual(outcomes, [{ ok: true, reason: 'objectives-complete', missionId: 'market-run' }]);

  // Reward granted exactly once
  assert.equal(wallet.getBalance(), 175);
  assert.equal(wallet.getCalls().length, 1);

  // 5. Reward uniqueness: repeated step / recordEvent calls after completion never double-pay
  engine.step(1.0, { position: { x: 0, z: 0 } });
  engine.step(1.0, { position: { x: 0, z: 0 } });
  assert.equal(engine.recordEvent('deliver', {}), false);
  assert.equal(engine.recordEvent('interact', {}), false);
  assert.equal(wallet.getBalance(), 175);
  assert.equal(wallet.getCalls().length, 1);
}

// 3. complete-interaction objective + reward preset
{
  const wallet = createMockWallet(0);
  const engine = createMissionEngine({ wallet });
  engine.registerMission({
    id: 'talk-contact',
    titleIt: 'Parla col contatto',
    titleEn: 'Talk to contact',
    rewardPreset: 'standard-delivery',
    objectives: [
      { id: 'talk', type: 'complete-interaction', interactionId: 'npc-nino' },
    ],
  });

  engine.start('talk-contact');
  assert.equal(engine.recordEvent('interact', { interactionId: 'wrong-npc' }), false);
  assert.equal(engine.getState(), 'active');
  assert.equal(engine.recordEvent('interact', { interactionId: 'npc-nino' }), true);
  assert.equal(engine.getState(), 'completed');
  assert.equal(wallet.getBalance(), MISSION_OBJECTIVE_SCHEMA.rewardPresets['standard-delivery'].baseReward);
  assert.equal(wallet.getCalls().length, 1);
}

// 4. Countdown timer accuracy across varying frame rates (dt = 0.016 vs dt = 0.1) & timeout failure
{
  const duration = 10;
  const runAtStep = dt => {
    const wallet = createMockWallet(50);
    const engine = createMissionEngine({ wallet });
    engine.registerMission({
      id: 'sprint',
      titleIt: 'Corsa veloce',
      titleEn: 'Quick sprint',
      timeLimit: duration,
      reward: 60,
      penalty: 10,
      objectives: [
        { id: 'dest', type: 'timed-objective', target: { x: 500, z: 500 } },
      ],
    });
    engine.start('sprint');
    // Advance exactly 4.0 seconds in fixed dt steps
    const stepsForFourSeconds = Math.round(4.0 / dt);
    const simulatedElapsed = stepsForFourSeconds * dt;
    for (let i = 0; i < stepsForFourSeconds; i++) {
      engine.step(dt, { position: { x: 0, z: 0 } });
    }
    const midRemaining = engine.getRemainingTime();
    assert.ok(
      Math.abs(midRemaining - (duration - simulatedElapsed)) < 1e-6,
      `Expected remaining ~${duration - simulatedElapsed}, got ${midRemaining}`,
    );

    // Pause freeze check
    engine.pause();
    for (let i = 0; i < 20; i++) engine.step(dt, { position: { x: 0, z: 0 } });
    assert.equal(engine.getRemainingTime(), midRemaining);
    engine.resume();

    // Advance until timeout
    let ticks = 0;
    while (engine.getState() === 'active' && ticks < 5000) {
      engine.step(dt, { position: { x: 0, z: 0 } });
      ticks++;
    }
    assert.equal(engine.getState(), 'failed');
    assert.equal(engine.getRemainingTime(), 0);
    // Penalty applied once, reward never granted
    assert.equal(wallet.getBalance(), 40);
    assert.equal(wallet.getCalls().length, 1);
    return midRemaining;
  };

  const rem60fps = runAtStep(0.016); // 250 * 0.016 = 4.0s exactly
  const rem10fps = runAtStep(0.1);   // 40 * 0.1 = 4.0s exactly
  assert.ok(Math.abs(rem60fps - rem10fps) < 1e-6, `Frame-rate drift detected: ${rem60fps} vs ${rem10fps}`);
}

// 5. Cancellation & dispose() cleanup
{
  const wallet = createMockWallet(20);
  const reasons = [];
  const outcomes = [];
  const engine = createMissionEngine({
    wallet,
    onTransition: ev => reasons.push({ to: ev.to, reason: ev.reason }),
    onOutcome: ev => outcomes.push({ ok: ev.ok, reason: ev.reason, missionId: ev.mission.id }),
  });

  engine.registerMission({
    id: 'cancel-me',
    titleIt: 'Annulla',
    titleEn: 'Cancel me',
    timeLimit: 30,
    reward: 100,
    objectives: [{ type: 'reach-location', target: { x: 50, z: 50 } }],
  });

  engine.start('cancel-me');
  assert.equal(engine.cancel('player-aborted'), true);
  assert.equal(engine.getState(), 'cancelled');
  assert.equal(engine.getActiveMission(), null);
  assert.equal(engine.getRemainingTime(), null);
  assert.equal(wallet.getBalance(), 20, 'Cancelled mission must not grant reward');
  assert.equal(reasons.at(-1).reason, 'player-aborted');
  assert.deepEqual(outcomes, [], 'cancellation is not reported as a completed or failed outcome');

  assert.equal(engine.start('cancel-me'), true);
  assert.equal(engine.fail('test-failure'), true);
  assert.deepEqual(outcomes, [{ ok: false, reason: 'test-failure', missionId: 'cancel-me' }]);

  // Restart then dispose() while active
  assert.equal(engine.start('cancel-me'), true);
  assert.equal(engine.getState(), 'active');
  engine.dispose();
  assert.equal(engine.getState(), 'cancelled');
  assert.equal(engine.getActiveMission(), null);
  assert.equal(engine.getRemainingTime(), null);
  assert.equal(wallet.getBalance(), 20);

  // All post-dispose operations are safe no-ops
  assert.equal(engine.start('cancel-me'), false);
  assert.equal(engine.pause(), false);
  assert.equal(engine.resume(), false);
  assert.equal(engine.cancel(), false);
  assert.equal(engine.fail(), false);
  assert.equal(engine.recordEvent('collect', {}), false);
  assert.equal(engine.step(1.0, { position: { x: 50, z: 50 } }), 'cancelled');
  assert.equal(wallet.getBalance(), 20);
}

// 6. Production wiring: src/job-instant.js (Hit and Quiet)
{
  const listeners = new Map();
  globalThis.addEventListener = (type, fn) => {
    if (!listeners.has(type)) listeners.set(type, []);
    listeners.get(type).push(fn);
  };
  globalThis.__missionTestListeners = listeners;
  globalThis.removeEventListener = (type, fn) => {
    const entries = listeners.get(type);
    if (!entries) return;
    const index = entries.indexOf(fn);
    if (index >= 0) entries.splice(index, 1);
  };
  globalThis.CustomEvent = class CustomEvent {
    constructor(type, init) {
      this.type = type;
      this.detail = init?.detail;
    }
  };
  globalThis.dispatchEvent = ev => {
    for (const fn of listeners.get(ev.type) || []) fn(ev);
  };
  globalThis.location = { search: '?danger=5' };
  globalThis.localStorage = { getItem: () => null, setItem: () => {} };
  globalThis.document = {
    documentElement: { lang: 'it', style: { setProperty() {}, getPropertyValue: () => '' } },
    createElement: () => ({ style: {}, clientWidth: 1280, clientHeight: 720, setAttribute() {}, getContext: () => null, classList: { add() {}, remove() {}, toggle() {} } }),
    body: { appendChild() {} },
  };
  globalThis.window = {};
  window.PALERMO_DATA = { bounds: [-1000, -1000, 1000, 1000], roads: [] };
  globalThis.innerWidth = 1280;
  globalThis.innerHeight = 720;
  globalThis.devicePixelRatio = 1;

  // Exercise the real director with deterministic offers and a controlled card.
  const { createDirector } = await import('../../src/mission-director.js');
  for (const scenario of ['accepted', 'displaced', 'expired', 'lost', 'instant']) {
    let response = null, dropped = 0, started = null, guideOff = 0;
    const slot = { id: 'test', kind: 'test', x: 200, z: 0, quoted: 'destination', offerPed: 'face', offerV: 4 };
    const X = {
      car: { x: 0, z: 0, th: 0, type: 'car' }, T: (it, en) => en, hud: { toast() {}, set() {} }, speed: () => 10,
      params: new URLSearchParams('call=test'), slots: [], pedestrians: {}, traffic: null,
      now: () => 0, isNight: () => false, calls: {}, guide: { to() {}, off() { guideOff++; } },
      eur: String, aim() {}, start(s) { started = s; }, offer: null,
    };
    const card = { show() {}, hide() {}, update: () => response };
    const director = createDirector(X, { slots: X.slots, fares: {}, card });
    director.add('test', () => ({ slot, instant: scenario === 'instant', pay: 1,
      drop() { dropped++; } }));
    director.update(3, true);
    assert.equal(director.state.mode, 'ring');
    if (scenario === 'expired') { response = 'gone'; director.update(0, true); }
    else {
      response = 'yes'; director.update(0, true);
      if (scenario === 'accepted') director.taken(slot);
      if (scenario === 'displaced') director.taken({ id: 'other' });
      if (scenario === 'lost') { X.car.x = 1000; director.update(1, true); }
    }
    assert.equal(director.state.mode, 'wait');
    assert.equal(dropped, ['expired', 'displaced', 'lost'].includes(scenario) ? 1 : 0);
    assert.equal(slot.quoted, dropped ? null : 'destination');
    if (dropped) { assert.equal(slot.offerPed, null); assert.equal(slot.offerV, -1); }
    if (scenario === 'accepted') { assert.equal(slot.offerPed, null); assert.equal(slot.offerV, -1); }
    if (scenario === 'instant') assert.equal(started, slot);
    if (['accepted', 'displaced', 'lost'].includes(scenario)) assert.equal(guideOff, 1);
  }

  {
    const originalRandom = Math.random, started = [];
    let response = null;
    Math.random = () => 0;
    try {
      const X = {
        car: { x: 0, z: 0, th: 0, type: 'car' }, T: (_it, en) => en, hud: { toast() {}, set() {} }, speed: () => 10,
        params: new URLSearchParams(), slots: [], pedestrians: {}, traffic: null,
        now: () => 0, isNight: () => false, calls: {}, guide: { to() {}, off() {} }, eur: String, aim() {}, offer: null,
        start(slot) { started.push(slot.kind); },
      };
      const card = { show() {}, hide() {}, update: () => response };
      const director = createDirector(X, { slots: X.slots, fares: {}, card });
      const offer = kind => () => ({ slot: { id: kind, kind, x: 0, z: 0 }, instant: true });
      director.add('job-a', offer('job-a'), 3);
      director.add('job-b', offer('job-b'), 4);
      director.add('job-c', offer('job-c'), 5);
      const acceptNext = () => {
        director.state.t = director.state.beat;
        director.update(3, true);
        assert.equal(director.state.mode, 'ring');
        response = 'yes'; director.update(0, true); response = null;
      };
      acceptNext();
      assert.equal(started[0], 'job-c', 'out-of-order registration retains the catalog-ordered shuffled deck');
      director.add('job-late-high', offer('job-late-high'), 8);
      director.add('job-late-low', offer('job-late-low'), 6);
      director.add('job-late-mid', offer('job-late-mid'), 7);
      while (started.length < 6) acceptNext();
      assert.deepEqual(started, ['job-c', 'job-b', 'job-a', 'job-late-low', 'job-late-mid', 'job-late-high'],
        'late jobs join the current cycle in catalog order, once per type');
      assert.equal(new Set(started).size, started.length, 'the current cycle never deals a type twice');
    } finally { Math.random = originalRandom; }
  }

  const { setupHit, setupQuiet } = await import('../../src/job-instant.js');
  const { default: setupDelivery, DELIVERY_SHOPS } = await import('../../src/job-delivery.js');
  const { default: setupWanderer } = await import('../../src/job-wanderer.js');
  const { default: setupFestino } = await import('../../src/job-festino.js');
  const { createFares } = await import('../../src/event-fares.js');

  {
    const listeners = new Set(), phases = [], results = [], actors = new Map([[7, { x: 1, y: 0, z: -1 }]]);
    let taxiSpeed = 0;
    const endings = [], removed = [], paid = [];
    const car = { x: 0, z: 0, th: 0, scrape: 0, drift: 0, tip: 0, vx: 0, vz: 0 };
    const pedestrians = {
      onKnock(fn) { listeners.add(fn); return () => listeners.delete(fn); },
      info: id => actors.get(id), attachTo() {}, detach() {}, walkTo() {}, remove: id => removed.push(id),
    };
    const fares = createFares({
      car, pedestrians, T: (_it, en) => en, hud: { toast() {}, set() {}, result: html => results.push(html), burst() {} },
      eur: String, speed: () => taxiSpeed, say() {}, driverPos: () => ({}), seatPos: () => ({}), seatFn: () => () => ({}), toast() {},
      isNight: () => false, ROUTES: {}, destInfo: () => ({ name: 'Test destination', x: 30, z: 30, vx: 31, vz: 31 }),
      setPhase: phase => phases.push(phase), URGENT_TIGHT: {}, URGENT_DEF: {}, earned: () => 0, addFare: amount => paid.push(amount), endEvent: (...args) => endings.push(args), aim() {},
      calls: { hideBeacon() {} }, guide: { path() {}, to() {}, off() {} }, destBeacon: { R: 8, set() {}, show() {} }, addMarker: () => 1, dropMarker() {},
    });
    const makeSlot = () => ({ id: 'fare:test', kind: 'fare', sub: 'taxi', key: 'fare:test', x: 0, z: 0, callers: [7], quoted: ['destination', 100, null] });
    const firstFare = makeSlot();
    fares.start(firstFare);
    assert.deepEqual(firstFare.callers, [], 'the caller slot releases ownership before boarding');
    assert.deepEqual(fares.state.chars.map(passenger => passenger.id), [7]);
    assert.equal(listeners.size, 1, 'fare subscribes to pedestrian knocks only while active');
    fares.update(0.2); fares.update(0.2);
    assert.equal(fares.state.phase, 'ride');
    listeners.values().next().value();
    fares.drowned();
    assert.equal(listeners.size, 0, 'fare outcome removes its temporary knock listener');
    fares.stop();
    assert.equal(listeners.size, 0, 'fare cleanup leaves no knock listeners');
    assert.ok(results.length > 0);
    assert.ok(phases.includes('ride'));
    actors.delete(7);
    car.x = 0; taxiSpeed = 0;
    fares.start(makeSlot());
    fares.update(0.1);
    assert.equal(fares.state.phase, 'board', 'missing passenger does not board');
    car.x = 20; taxiSpeed = 4;
    fares.update(0.1);
    assert.deepEqual(endings.at(-1), [false, true], 'leaving without passengers aborts the fare');
    fares.stop();
    assert.equal(listeners.size, 0);
    actors.set(7, { x: 1, y: 0, z: -1 });
    actors.set(8, { x: 30, y: 0, z: 30 });
    car.x = 0; taxiSpeed = 0; removed.length = 0;
    const group = makeSlot(); group.callers.push(8);
    fares.start(group);
    fares.update(0.1);
    assert.equal(fares.state.chars[0].seated, true);
    assert.equal(fares.state.chars[1].seated, false);
    car.x = 20; taxiSpeed = 4;
    fares.update(0.1);
    assert.equal(fares.state.phase, 'ride');
    assert.deepEqual(fares.state.chars.map(c => c.id), [7]);
    assert.deepEqual(removed, [8]);
    fares.stop();
    assert.equal(listeners.size, 0);

    removed.length = 0; car.x = 0; car.z = 0; taxiSpeed = 0;
    fares.start(makeSlot()); fares.update(0.2); fares.update(0.2);
    car.x = 30; car.z = 30;
    fares.update(fares.state.limit);
    assert.equal(fares.state.phase, 'drop', 'a valid fare arrival wins on the deadline frame');
    assert.equal(paid.length, 1, 'a successful fare pays exactly once');
    fares.stop();

    car.x = 0; car.z = 0; taxiSpeed = 0;
    fares.start(makeSlot()); fares.update(0.2); fares.update(0.2);
    fares.update(34);
    assert.equal(fares.state.phase, 'drop', 'the Mission Engine expires the timed fare');
    assert.equal(paid.length, 1, 'timeout does not pay');
    fares.stop();
  }

  const createMockX = () => {
    const fares = [];
    const ends = [];
    const phases = [];
    const hudCards = [];
    const results = [];
    const directorFns = {};
    let currentSpeed = 0;
    const X = {
      car: { x: 0, z: 0, nosOn: false, scrape: 0 },
      T: (it, _en) => it,
      eur: v => `€ ${v}`,
      speed: () => currentSpeed,
      setSpeed: v => { currentSpeed = v; },
      isNight: () => true,
      pedestrians: { near: () => 20 },
      traffic: null,
      snapRoad: (x, z) => ({ x, z, d: 1 }),
      destBeacon: { R: 12, set() {}, show() {} },
      guide: { to() {} },
      aim() {},
      hud: {
        set: o => hudCards.push({ ...o }),
        toast() {},
        result: title => results.push(title),
        burst() {},
      },
      director: { add: (name, fn) => { directorFns[name] = fn; } },
      kinds: {},
      setPhase: p => phases.push(p),
      addFare: amt => fares.push(amt),
      endEvent: ok => ends.push(ok),
      fares,
      ends,
      phases,
      hudCards,
      results,
      directorFns,
    };
    return X;
  };

  {
    const X = createMockX(), removed = [], actors = new Map([[7, { x: 1, z: -1 }], [8, { x: 30, z: 30 }]]);
    X.car.th = 0;
    X.params = new URLSearchParams('debug'); X.slots = []; X.pins = [];
    X.scene = { add() {}, remove() {} }; X.walls2d = {}; X.now = () => 0;
    X.director = { add() {}, face() {} };
    X.pedestrians = { info: id => actors.get(id), spawnScripted: () => 8, walkTo() {}, attachTo() {}, detach() {}, remove: id => removed.push(id) };
    X.seatFn = () => () => ({}); X.seatPos = X.driverPos = () => ({}); X.say = () => {};
    X.calls = { hideBeacon() {} }; X.guide = { to() {}, off() {} };
    X.addMarker = () => 1; X.dropMarker = () => {};
    setupFestino(X);
    const job = X.kinds.festino;
    const slot = { x: 0, z: 0, callers: [7], dest: { x: 30, z: 30, vx: 31, vz: 31, name: 'Hospital' }, len: 100, pay: 10 };
    job.start(slot); job.update(0.1);
    assert.equal(window.__festino.e.chars.length, 2, 'Festino creates the second passenger');
    assert.equal(window.__festino.e.chars[0].seated, true);
    assert.equal(window.__festino.e.chars[1].seated, false);
    X.car.x = 20; X.setSpeed(4); job.update(0.1);
    assert.equal(window.__festino.e.phase, 'ride');
    assert.deepEqual(window.__festino.e.chars.map(c => c.id), [7]);
    assert.deepEqual(removed, [8]);
    X.car.x = 30; X.car.z = 30; X.setSpeed(0); job.update(0.1);
    assert.equal(window.__festino.e.phase, 'drop');
    assert.equal(X.fares.length, 1, 'Festino pays once on arrival');
    job.update(0.1);
    assert.equal(X.fares.length, 1);
    job.stop();
    X.car.x = 0; X.car.z = 0; X.setSpeed(0); removed.length = 0;
    job.start({ ...slot, callers: [7] });
    job.update(0.1);
    X.car.x = 20; X.setSpeed(4); job.update(0.1);
    assert.equal(window.__festino.e.phase, 'ride');
    job.update(100);
    assert.equal(window.__festino.e.phase, 'drop');
    assert.equal(window.__festino.e.total, 0, 'timeout grants no fare');
    assert.equal(X.fares.length, 1, 'timeout cannot add a reward');
    job.update(4.1);
    assert.equal(X.ends.at(-1), false);
    const endCount = X.ends.length;
    job.update(0.1);
    assert.equal(X.ends.length, endCount, 'expired drop-off only ends the event once');
    job.stop(); job.stop();
    assert.equal(window.__festino.e, null);
    delete window.__festino;
  }

  // 6a. Hit lifecycle, countdown, idempotent payout, timeout, cancel
  {
    const X = createMockX();
    setupHit(X);
    const hit = X.kinds.hit;
    assert.equal(listeners.get('pd-chaos')?.length || 0, 0);
    assert.ok(hit.engine, 'job-hit must wire createMissionEngine');

    const slot = { ox: 0, oz: 0 };
    hit.start(slot);
    assert.equal(listeners.get('pd-chaos').length, 1);
    assert.equal(hit.engine.getState(), 'active');
    assert.equal(hit.engine.getRemainingTime(), 45);

    hit.update(2.0);
    assert.equal(hit.engine.getRemainingTime(), 43);
    assert.equal(X.hudCards.at(-1).label, 'Travagghieddu');

    // Complete 5 knockdowns -> pays exact 35 euro once
    for (let i = 0; i < 5; i++) {
      dispatchEvent(new CustomEvent('pd-chaos', { detail: { kind: 'knock' } }));
    }
    assert.equal(hit.engine.getState(), 'completed');
    assert.equal(listeners.get('pd-chaos').length, 0);
    assert.deepEqual(X.fares, [35]);
    assert.ok(X.results.at(-1).includes('Fattu!'));

    // Extra knockdowns / updates must never double-pay
    dispatchEvent(new CustomEvent('pd-chaos', { detail: { kind: 'knock' } }));
    hit.update(1.0);
    assert.deepEqual(X.fares, [35]);

    // Timeout failure path
    hit.start(slot);
    assert.equal(hit.engine.getState(), 'active');
    hit.update(45.5);
    assert.equal(hit.engine.getState(), 'failed');
    assert.deepEqual(X.fares, [35], 'Timeout must not grant reward');
    assert.ok(X.results.at(-1).includes('Truappu lientu'));

    // Cancel on stop()
    hit.start(slot);
    assert.equal(hit.engine.getState(), 'active');
    hit.stop();
    assert.equal(listeners.get('pd-chaos').length, 0);
    assert.equal(hit.engine.getState(), 'cancelled');
    assert.deepEqual(X.fares, [35]);
    hit.start(slot);
    hit.engine.cancel('external');
    assert.equal(listeners.get('pd-chaos').length, 0, 'external cancellation releases the active listener');
    const cardsAfterCancel = X.hudCards.length;
    hit.update(1);
    assert.equal(X.hudCards.length, cardsAfterCancel, 'cancelled activity no longer updates its HUD');
    hit.start(slot);
    hit.start(slot);
    assert.equal(hit.engine.getState(), 'active');
    assert.equal(listeners.get('pd-chaos').length, 1, 'replacement retains exactly one listener');
    const cardsAfterReplacement = X.hudCards.length;
    hit.update(0.1);
    assert.equal(X.hudCards.length, cardsAfterReplacement + 1, 'replacement renders the new run');
    hit.stop();
  }

  // 6b. Quiet lifecycle, countdown, idempotent payout, noise fail, timeout, cancel
  {
    const X = createMockX();
    setupQuiet(X);
    const quiet = X.kinds.quiet;
    assert.equal(listeners.get('pd-horn')?.length || 0, 0);
    assert.ok(quiet.engine, 'job-quiet must wire createMissionEngine');

    // Offer & complete cleanly
    const offer1 = X.directorFns.quiet();
    assert.ok(offer1 && offer1.slot);
    quiet.start(offer1.slot);
    assert.equal(listeners.get('pd-horn').length, 1);
    assert.equal(quiet.engine.getState(), 'active');
    const initialRemaining = quiet.engine.getRemainingTime();
    assert.ok(initialRemaining > 0);

    quiet.update(1.0);
    assert.equal(quiet.engine.getRemainingTime(), initialRemaining - 1.0);
    assert.equal(X.hudCards.at(-1).label, 'Mutu e araciu');

    // Park at destination for HOLD (0.8s) -> completes and pays once
    X.car.x = offer1.slot.tx;
    X.car.z = offer1.slot.tz;
    X.setSpeed(0);
    quiet.update(0.9);
    assert.equal(quiet.engine.getState(), 'completed');
    assert.equal(listeners.get('pd-horn').length, 0);
    assert.deepEqual(X.fares, [offer1.pay]);
    quiet.update(0.5);
    assert.deepEqual(X.fares, [offer1.pay], 'Quiet job must not double-pay');

    // Noise failure path
    const offer2 = X.directorFns.quiet();
    quiet.start(offer2.slot);
    assert.equal(quiet.engine.getState(), 'active');
    for (let i = 0; i < 10; i++) dispatchEvent(new CustomEvent('pd-horn', { detail: {} }));
    quiet.update(0.1);
    assert.equal(quiet.engine.getState(), 'failed');
    assert.deepEqual(X.fares, [offer1.pay], 'Noise failure must not grant reward');

    // Timeout failure path
    const offer3 = X.directorFns.quiet();
    quiet.start(offer3.slot);
    const lim = quiet.engine.getRemainingTime();
    quiet.update(lim + 1);
    assert.equal(quiet.engine.getState(), 'failed');
    assert.deepEqual(X.fares, [offer1.pay], 'Timeout must not grant reward');

    // Cancel on stop()
    const offer4 = X.directorFns.quiet();
    quiet.start(offer4.slot);
    assert.equal(quiet.engine.getState(), 'active');
    quiet.stop();
    assert.equal(listeners.get('pd-horn').length, 0);
    assert.equal(quiet.engine.getState(), 'cancelled');
    assert.deepEqual(X.fares, [offer1.pay]);
  }

  // 6c. src/job-delivery.js lifecycle, multi-step pickup/delivery, countdown, idempotent payout, timeout, drowned, cancel
  {
    assert.ok(Array.isArray(DELIVERY_SHOPS) && DELIVERY_SHOPS.length > 0, 'DELIVERY_SHOPS export preserved');
    const X = createMockX();
    X.car.th = 0;
    X.car.lift = 0;
    X.lang = () => 'it';
    X.slots = [];
    X.scene = { added: [], removed: [], add(m) { this.added.push(m); }, remove(m) { this.removed.push(m); } };
    X.calls = { hideBeacon() {} };
    X.groundAt = () => 0;
    let deliveryVoicePosition;
    X.say = (_line, position) => { deliveryVoicePosition = position; };
    X.proj = () => [0, 0];
    X.sideSpot = () => null;
    X.charHead = () => () => ({ x: 0, y: 1.8, z: 0 });
    X.addMarker = () => ({ id: 'm1' });
    X.dropMarker = () => {};
    X.guide = { to() {}, off() {} };
    X.pedestrians = {
      near: () => 20,
      face() {},
      info: () => null,
      remove() {},
      spawnScripted: () => -1,
    };
    X.director = {
      add: (name, fn) => { X.directorFns[name] = fn; },
      place: (_kind, _far, pred) => X.slots.find(pred) || null,
      face: () => 'owner',
    };

    setupDelivery(X);
    const delivery = X.kinds.delivery;
    assert.ok(delivery.engine, 'job-delivery must wire createMissionEngine');
    assert.ok(X.slots.length > 0, 'delivery slots registered');

    // Offer & multi-step pickup -> delivery completion
    const offer1 = X.directorFns.delivery(false);
    assert.ok(offer1 && offer1.slot && offer1.slot.quoted);
    const quoted1 = { ...offer1.slot.quoted };
    delivery.start(offer1.slot);
    assert.equal(globalThis.__missionTestListeners.get('pd-drowned').length, 1, 'delivery subscribes to drowning only during its session');
    assert.equal(delivery.engine.getState(), 'active');
    assert.equal(delivery.engine.getActiveMission().currentObjectiveIndex, 0);
    assert.equal(delivery.engine.getActiveMission().currentObjective.id, 'pickup-order');
    const initialLimit = delivery.engine.getRemainingTime();
    assert.ok(initialLimit > 0);

    // During load phase, timer has not started ticking yet
    delivery.update(0.5);
    assert.equal(delivery.engine.getActiveMission().currentObjectiveIndex, 0);
    assert.equal(delivery.engine.getRemainingTime(), initialLimit);

    // Finish loading -> advances to deliver-order objective
    delivery.update(1.5);
    assert.equal(delivery.engine.getActiveMission().currentObjectiveIndex, 1);
    assert.equal(delivery.engine.getActiveMission().currentObjective.id, 'deliver-order');

    // Countdown ticks during ride; high speed inside beacon does NOT complete delivery
    X.car.x = quoted1.dest.x;
    X.car.z = quoted1.dest.z;
    X.setSpeed(10);
    delivery.update(2.0);
    assert.equal(delivery.engine.getState(), 'active');
    assert.ok(Math.abs(delivery.engine.getRemainingTime() - (initialLimit - 2.0)) < 1e-6);

    // Stop inside beacon -> completes and pays base + bonus exactly once
    X.setSpeed(0);
    delivery.update(0.1);
    assert.equal(delivery.engine.getState(), 'completed');
    assert.equal(globalThis.__missionTestListeners.get('pd-drowned').length, 0, 'completed delivery releases its temporary event subscription');
    assert.equal(X.fares.length, 1);
    assert.ok(X.fares[0] >= quoted1.pay, 'Delivery payout includes base + speed bonus');
    assert.ok(X.results.at(-1).includes(quoted1.dest.name));

    // Repeated updates / deliver events after completion must never double-pay
    const paidFirst = X.fares[0];
    delivery.engine.recordEvent('deliver', { itemId: offer1.slot.item });
    delivery.update(0.5);
    assert.deepEqual(X.fares, [paidFirst], 'Delivery job must not double-pay');
    delivery.stop();

    // Timeout failure path
    const offer2 = X.directorFns.delivery(false);
    X.car.x = 99999;
    X.car.z = 99999;
    X.setSpeed(5);
    delivery.start(offer2.slot);
    delivery.update(2.0); // complete load phase
    assert.equal(delivery.engine.getActiveMission().currentObjectiveIndex, 1);
    const lim2 = delivery.engine.getRemainingTime();
    delivery.update(lim2 + 1);
    assert.equal(delivery.engine.getState(), 'failed');
    assert.deepEqual(X.fares, [paidFirst], 'Timeout must not grant reward');
    assert.ok(X.results.at(-1).includes('Truappu taiddu'));
    delivery.stop();

    // Drowned failure path
    const offer3 = X.directorFns.delivery(false);
    delivery.start(offer3.slot);
    assert.equal(globalThis.__missionTestListeners.get('pd-drowned').length, 1);
    delivery.update(2.0); // complete load phase
    assert.equal(delivery.engine.getState(), 'active');
    dispatchEvent(new CustomEvent('pd-drowned', {}));
    assert.equal(delivery.engine.getState(), 'failed');
    assert.equal(globalThis.__missionTestListeners.get('pd-drowned').length, 0, 'drowning failure releases its event subscription');
    assert.deepEqual(X.fares, [paidFirst], 'Drowning must not grant reward');
    delivery.stop();

    // Cancel on stop()
    const offer4 = X.directorFns.delivery(false);
    offer4.slot.callers = [17];
    delivery.start(offer4.slot);
    assert.equal(delivery.engine.getState(), 'active');
    assert.equal(globalThis.__missionTestListeners.get('pd-drowned').length, 1);
    delivery.stop();
    assert.equal(delivery.engine.getState(), 'cancelled');
    assert.equal(globalThis.__missionTestListeners.get('pd-drowned').length, 0, 'cancellation releases its event subscription');
    assert.equal(deliveryVoicePosition().y, 2.4, 'delayed delivery audio resolves after the owner has been released');
    assert.deepEqual(X.fares, [paidFirst]);
  }

  // 6d. src/job-wanderer.js lifecycle, multi-leg objectives, idempotent payout, drowned fail, cancel
  {
    const X = createMockX();
    X.car.th = 0;
    X.now = () => 100;
    X.calls = { hideBeacon() {} };
    X.groundAt = () => 0;
    X.say = () => {};
    X.proj = () => [200, 0];
    X.charHead = () => () => ({ x: 0, y: 1.8, z: 0 });
    X.seatFn = () => () => ({ x: 0, y: 1, z: 0 });
    X.seatPos = () => ({ x: 0, y: 1, z: 0 });
    X.addMarker = () => ({ id: 'mw' });
    X.dropMarker = () => {};
    X.guide = { to() {}, off() {} };
    const pedPos = { x: 1, z: -1 };
    let pedPresent = true;
    const knockListeners = new Set();
    X.pedestrians = {
      near: () => 20,
      onKnock(fn) { knockListeners.add(fn); return () => knockListeners.delete(fn); },
      face() {},
      walkTo(_id, x, z) { pedPos.x = x; pedPos.z = z; },
      attachTo() {},
      detach() {},
      remove() {},
      info: () => (pedPresent ? { x: pedPos.x, y: 0, z: pedPos.z } : null),
    };
    let gaveWalkHome = null;
    X.wanderer = {
      x: 0,
      z: 0,
      id: () => 7,
      grab: () => 7,
      give: walkHome => { gaveWalkHome = walkHome; },
    };

    setupWanderer(X);
    const wanderer = X.kinds.wanderer;
    assert.ok(wanderer.engine, 'job-wanderer exposes its session-owned mission engine');

    const offer = X.directorFns.wanderer(500);
    assert.ok(offer && offer.who === 'The Sicilian Wanderer');

    // Start -> objective 0: pickup-wanderer
    wanderer.start();
    assert.equal(knockListeners.size, 1, 'wanderer listens for knocks only while the job is active');
    assert.equal(globalThis.__missionTestListeners.get('pd-drowned').length, 1, 'wanderer drowning listener is scoped to its mission session');
    assert.equal(wanderer.engine.getState(), 'active');
    assert.equal(wanderer.engine.getActiveMission().currentObjectiveIndex, 0);
    assert.equal(wanderer.engine.getActiveMission().currentObjective.id, 'pickup-wanderer');

    // Stop near wanderer for > 0.35s -> grabs wanderer & starts boarding
    X.car.x = 0;
    X.car.z = 0;
    X.setSpeed(0);
    wanderer.update(0.4);
    assert.equal(wanderer.state().phase, 'board');

    // Board finishes -> advances to leg 1 & objective 1: drive-to-castle
    wanderer.update(0.1);
    assert.equal(wanderer.state().phase, 'ride');
    assert.equal(wanderer.state().leg, 1);
    assert.equal(wanderer.engine.getActiveMission().currentObjectiveIndex, 1);
    assert.equal(wanderer.engine.getActiveMission().currentObjective.id, 'drive-to-castle');

    // Drive to castle at high speed -> does NOT complete yet
    const { dest, home } = wanderer.points();
    X.car.x = dest.x;
    X.car.z = dest.z;
    X.setSpeed(10);
    wanderer.update(0.1);
    assert.equal(wanderer.engine.getActiveMission().currentObjectiveIndex, 1);
    assert.equal(wanderer.state().phase, 'ride');

    // Stop at castle -> completes drive-to-castle, enters 'out' speech phase, objective 2: return-to-garraffello
    X.setSpeed(0);
    wanderer.update(0.1);
    assert.equal(wanderer.state().phase, 'out');
    assert.equal(wanderer.engine.getActiveMission().currentObjectiveIndex, 2);
    assert.equal(wanderer.engine.getActiveMission().currentObjective.id, 'return-to-garraffello');

    // Run through castle script (15.8s) -> re-boards for return leg
    wanderer.update(16.0);
    assert.equal(wanderer.state().phase, 'board');
    wanderer.update(0.1);
    wanderer.update(0.1);
    assert.equal(wanderer.state().phase, 'ride');
    assert.equal(wanderer.state().leg, 2);

    // Return to Piazza Garraffello -> completes mission and pays base + steady-footage bonus once
    X.car.x = home.x;
    X.car.z = home.z;
    X.setSpeed(0);
    const expectedBase = wanderer.state().base;
    const expectedBumps = wanderer.state().bumps;
    assert.equal(expectedBumps, 1, 'Hard stop at castle should register 1 steady-footage bump');
    const expectedBonus = Math.round(expectedBase * 0.4 * Math.max(0, 1 - expectedBumps / 5) * 2) / 2;
    wanderer.update(0.1);
    assert.equal(wanderer.engine.getState(), 'completed');
    assert.equal(globalThis.__missionTestListeners.get('pd-drowned').length, 0, 'completed wanderer session releases its drowning listener');
    assert.equal(knockListeners.size, 0, 'successful completion removes the knock listener');
    assert.equal(wanderer.state().phase, 'drop');
    assert.equal(gaveWalkHome, true);
    assert.deepEqual(X.fares, [expectedBase + expectedBonus]);
    assert.ok(X.results.at(-1).includes('The Sicilian Wanderer'));

    // Repeated updates after completion must never double-pay
    wanderer.update(0.5);
    wanderer.engine.step(0.5, { position: { x: home.x, z: home.z } });
    assert.deepEqual(X.fares, [expectedBase + expectedBonus], 'Wanderer job must not double-pay');
    wanderer.stop();

    // Drowned failure path during ride
    X.car.x = 0;
    X.car.z = 0;
    pedPos.x = 1;
    pedPos.z = -1;
    wanderer.start();
    assert.equal(knockListeners.size, 1);
    assert.equal(globalThis.__missionTestListeners.get('pd-drowned').length, 1);
    wanderer.update(0.4); // goto -> board
    wanderer.update(0.1); // board -> ride
    assert.equal(wanderer.state().phase, 'ride');
    assert.equal(wanderer.engine.getState(), 'active');
    const endsBefore = X.ends.length;
    dispatchEvent(new CustomEvent('pd-drowned', {}));
    assert.equal(wanderer.engine.getState(), 'failed');
    assert.equal(globalThis.__missionTestListeners.get('pd-drowned').length, 0, 'drowning failure releases the session listener');
    assert.equal(knockListeners.size, 0, 'failure removes the knock listener');
    assert.equal(X.ends.length, endsBefore + 1);
    assert.equal(X.ends.at(-1), false);
    assert.deepEqual(X.fares, [expectedBase + expectedBonus], 'Drowning must not grant reward');
    wanderer.stop();

    // Cancel on stop()
    wanderer.start();
    assert.equal(knockListeners.size, 1);
    assert.equal(globalThis.__missionTestListeners.get('pd-drowned').length, 1);
    assert.equal(wanderer.engine.getState(), 'active');
    wanderer.stop();
    assert.equal(wanderer.engine.getState(), 'cancelled');
    assert.equal(globalThis.__missionTestListeners.get('pd-drowned').length, 0, 'cancellation releases the session listener');
    assert.equal(knockListeners.size, 0, 'cancellation removes the knock listener');
    assert.deepEqual(X.fares, [expectedBase + expectedBonus]);
  }
}

console.log('Mission engine lifecycle, multi-objective progression, timer precision, idempotent rewards, production job wiring, and cleanup passed.');
