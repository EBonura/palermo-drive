import assert from 'node:assert/strict';
import { createMissionEngine, MISSION_OBJECTIVE_SCHEMA } from '../../src/mission-engine.js';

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

  const engine = createMissionEngine({
    wallet,
    onTransition: ev => transitions.push(`${ev.from}->${ev.to}`),
    onObjectiveComplete: ev => completedObjectives.push(ev.objective.type),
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
  const engine = createMissionEngine({
    wallet,
    onTransition: ev => reasons.push({ to: ev.to, reason: ev.reason }),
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
}

console.log('Mission engine lifecycle, multi-objective progression, timer precision, idempotent rewards, production job wiring, and cleanup passed.');
