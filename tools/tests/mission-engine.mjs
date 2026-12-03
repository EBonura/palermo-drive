import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { createMissionEngine, MISSION_OBJECTIVE_SCHEMA } from '../../src/mission-engine.js';

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'three' || specifier === 'three/addons/utils/BufferGeometryUtils.js') {
      return { url: `mock:${specifier}`, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === 'mock:three') {
      return {
        format: 'module',
        shortCircuit: true,
        source: `
          export class BoxGeometry {
            constructor() { this.attributes = { position: { count: 24 } }; }
            translate() { return this; }
            toNonIndexed() { return this; }
            deleteAttribute() {}
            setAttribute(k, v) { this.attributes[k] = v; }
            dispose() {}
          }
          export class Color { constructor() { this.r = 1; this.g = 1; this.b = 1; } }
          export class BufferAttribute { constructor(array, itemSize) { this.array = array; this.itemSize = itemSize; this.count = array.length / itemSize; } }
          export class MeshBasicMaterial { constructor() {} dispose() {} }
          export class Mesh {
            constructor(g, m) {
              this.geometry = g; this.material = m;
              this.frustumCulled = true; this.visible = true;
              this.rotation = { order: 'XYZ', y: 0 };
              this.scale = { setScalar() {} };
              this.position = { set() {} };
            }
          }
        `,
      };
    }
    if (url === 'mock:three/addons/utils/BufferGeometryUtils.js') {
      return {
        format: 'module',
        shortCircuit: true,
        source: `export function mergeGeometries(arr) { return { merged: arr.length, dispose() {} }; }`,
      };
    }
    return nextLoad(url, context);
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

// 6. Production wiring: src/job-hit.js & src/job-quiet.js
{
  const listeners = new Map();
  globalThis.addEventListener = (type, fn) => {
    if (!listeners.has(type)) listeners.set(type, []);
    listeners.get(type).push(fn);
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
  globalThis.innerWidth = 1280;
  globalThis.innerHeight = 720;
  globalThis.devicePixelRatio = 1;

  const { default: setupHit } = await import('../../src/job-hit.js');
  const { default: setupQuiet } = await import('../../src/job-quiet.js');
  const { default: setupDelivery, DELIVERY_SHOPS } = await import('../../src/job-delivery.js');
  const { default: setupWanderer } = await import('../../src/job-wanderer.js');
  const { createFares } = await import('../../src/event-fares.js');

  {
    const listeners = new Set(), phases = [], results = [], actors = new Map([[7, { x: 1, y: 0, z: -1 }]]);
    const car = { x: 0, z: 0, th: 0, scrape: 0, drift: 0, tip: 0, vx: 0, vz: 0 };
    const pedestrians = {
      onKnock(fn) { listeners.add(fn); return () => listeners.delete(fn); },
      info: id => actors.get(id), attachTo() {}, detach() {}, walkTo() {}, remove() {},
    };
    const fares = createFares({
      car, pedestrians, T: (_it, en) => en, hud: { toast() {}, set() {}, result: html => results.push(html), burst() {} },
      eur: String, speed: () => 0, say() {}, driverPos: () => ({}), seatPos: () => ({}), seatFn: () => () => ({}), toast() {},
      isNight: () => false, ROUTES: {}, destInfo: () => ({ name: 'Test destination', x: 30, z: 30, vx: 31, vz: 31 }),
      setPhase: phase => phases.push(phase), URGENT_TIGHT: {}, URGENT_DEF: {}, earned: () => 0, addFare() {}, endEvent() {}, aim() {},
      calls: { hideBeacon() {} }, guide: { path() {}, to() {}, off() {} }, destBeacon: { R: 8, set() {}, show() {} }, addMarker: () => 1, dropMarker() {},
    });
    const makeSlot = () => ({ id: 'fare:test', kind: 'fare', sub: 'taxi', key: 'fare:test', x: 0, z: 0, callers: [7], quoted: ['destination', 100, null] });
    fares.start(makeSlot());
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
        result: html => results.push(html),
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

  // 6a. src/job-hit.js lifecycle, countdown, idempotent payout, timeout, cancel
  {
    const X = createMockX();
    setupHit(X);
    const hit = X.kinds.hit;
    assert.ok(hit.engine, 'job-hit must wire createMissionEngine');

    const slot = { ox: 0, oz: 0 };
    hit.start(slot);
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
    assert.equal(hit.engine.getState(), 'cancelled');
    assert.deepEqual(X.fares, [35]);
  }

  // 6b. src/job-quiet.js lifecycle, countdown, idempotent payout, noise fail, timeout, cancel
  {
    const X = createMockX();
    setupQuiet(X);
    const quiet = X.kinds.quiet;
    assert.ok(quiet.engine, 'job-quiet must wire createMissionEngine');

    // Offer & complete cleanly
    const offer1 = X.directorFns.quiet();
    assert.ok(offer1 && offer1.slot);
    quiet.start(offer1.slot);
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
    X.say = () => {};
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
    delivery.update(2.0); // complete load phase
    assert.equal(delivery.engine.getState(), 'active');
    dispatchEvent(new CustomEvent('pd-drowned', {}));
    assert.equal(delivery.engine.getState(), 'failed');
    assert.deepEqual(X.fares, [paidFirst], 'Drowning must not grant reward');
    delivery.stop();

    // Cancel on stop()
    const offer4 = X.directorFns.delivery(false);
    delivery.start(offer4.slot);
    assert.equal(delivery.engine.getState(), 'active');
    delivery.stop();
    assert.equal(delivery.engine.getState(), 'cancelled');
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
    assert.ok(wanderer.engine, 'job-wanderer must wire createMissionEngine');

    const offer = X.directorFns.wanderer(500);
    assert.ok(offer && offer.who === 'The Sicilian Wanderer');

    // Start -> objective 0: pickup-wanderer
    wanderer.start();
    assert.equal(knockListeners.size, 1, 'wanderer listens for knocks only while the job is active');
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
    wanderer.update(0.4); // goto -> board
    wanderer.update(0.1); // board -> ride
    assert.equal(wanderer.state().phase, 'ride');
    assert.equal(wanderer.engine.getState(), 'active');
    const endsBefore = X.ends.length;
    dispatchEvent(new CustomEvent('pd-drowned', {}));
    assert.equal(wanderer.engine.getState(), 'failed');
    assert.equal(knockListeners.size, 0, 'failure removes the knock listener');
    assert.equal(X.ends.length, endsBefore + 1);
    assert.equal(X.ends.at(-1), false);
    assert.deepEqual(X.fares, [expectedBase + expectedBonus], 'Drowning must not grant reward');
    wanderer.stop();

    // Cancel on stop()
    wanderer.start();
    assert.equal(knockListeners.size, 1);
    assert.equal(wanderer.engine.getState(), 'active');
    wanderer.stop();
    assert.equal(wanderer.engine.getState(), 'cancelled');
    assert.equal(knockListeners.size, 0, 'cancellation removes the knock listener');
    assert.deepEqual(X.fares, [expectedBase + expectedBonus]);
  }
}

console.log('Mission engine lifecycle, multi-objective progression, timer precision, idempotent rewards, production job wiring, and cleanup passed.');
