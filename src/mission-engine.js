// Shared mission engine and declarative objectives/rewards for Palermo Drive.
// Provides a reusable, frame-rate independent mission lifecycle state machine
// backed by assets/gameplay/mission-objectives.json.

import MISSION_OBJECTIVE_SCHEMA from '../assets/gameplay/mission-objectives.json' with { type: 'json' };

export { MISSION_OBJECTIVE_SCHEMA };

export function runMissionCleanup(actions) {
  const errors = [];
  for (const action of actions) {
    try { action(); } catch (error) { errors.push(error); }
  }
  if (errors.length === 1) throw errors[0];
  if (errors.length) throw new AggregateError(errors, 'Mission cleanup failed');
}

export function createMissionObjectives(profileId, overrides = []) {
  const profile = MISSION_OBJECTIVE_SCHEMA.missionProfiles?.[profileId];
  if (!profile) throw new Error(`Unknown mission objective profile: "${profileId}"`);
  if (!Array.isArray(overrides)) throw new TypeError('Mission objective overrides must be an array');
  return profile.map((objective, index) => ({ ...objective, ...overrides[index] }));
}

// Only use for trees whose geometries and materials are owned by the caller.
export function disposeOwnedMeshTree(...roots) {
  const resources = new Set();
  for (const root of roots) root.traverse(({ geometry, material }) => {
    if (geometry) resources.add(geometry);
    if (Array.isArray(material)) {
      for (const entry of material) if (entry) resources.add(entry);
    } else if (material) resources.add(material);
  });
  runMissionCleanup(Array.from(resources, resource => () => resource.dispose()));
}

export function removeMissionProps(scene, ...roots) {
  runMissionCleanup([() => scene.remove(...roots), () => disposeOwnedMeshTree(...roots)]);
}

// Transfer the actor list to the activity so the call system cannot despawn it.
export function takeMissionCallers(slot) {
  const callers = slot.callers;
  slot.callers = [];
  return callers;
}

export function setMissionPhase(X, state, phase, publishedPhase = phase) {
  state.phase = phase;
  X.setPhase(publishedPhase);
}

export function beginMissionResult(X, state, duration, phase = 'done', publishedPhase = phase) {
  state.resultLeft = duration;
  setMissionPhase(X, state, phase, publishedPhase);
}

export function requestMissionWorldPosition(world, x, z, timeoutMs = 9000) {
  if (!world) return { ready: Promise.resolve(true), cancel() {} };
  let settled = false;
  let timer;
  let cancelStreaming;
  let resolveReady;
  const ready = new Promise(resolve => { resolveReady = resolve; });
  const finish = loaded => {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    cancelStreaming?.();
    resolveReady(loaded);
  };
  timer = setTimeout(() => finish(true), timeoutMs);
  cancelStreaming = world.teleport(x, z, () => finish(true));
  if (settled) cancelStreaming?.();
  return { ready, cancel: () => finish(false) };
}

export function updateMissionResult(X, state, dt, ok, onExpiry = X.endEvent) {
  if (state.resultLeft <= 0) return true;
  state.resultLeft -= dt;
  if (state.resultLeft > 0) return false;
  onExpiry(ok);
  return true;
}

// Move one passenger to the nearest side of the vehicle. Callers decide what
// happens when the passenger reaches the door or the vehicle drives away.
export function approachMissionVehicle(pedestrians, car, actor, info, dt, timerKey = 'next') {
  const sn = Math.sin(car.th), cs = Math.cos(car.th);
  const side = ((info.x - car.x) * cs - (info.z - car.z) * sn) >= 0 ? 1 : -1;
  const x = car.x - sn + cs * side, z = car.z - cs - sn * side;
  actor[timerKey] = (timerKey === 'nx' ? (actor[timerKey] || 0) : actor[timerKey]) - dt;
  if (actor[timerKey] <= 0) { pedestrians.walkTo(actor.id, x, z, 2.8); actor[timerKey] = 0.25; }
  return Math.hypot(info.x - x, info.z - z) < 0.6;
}

export function createPassengerBoarder({ car, pedestrians, seatFn }, { timerKey, force } = {}) {
  return (passenger, info, dt) => {
    if (!info || (!approachMissionVehicle(pedestrians, car, passenger, info, dt, timerKey) && !force?.())) return false;
    passenger.seated = true;
    pedestrians.attachTo(passenger.id, seatFn(passenger.slot ?? 0), { seated: true, blend: 0.4 });
    return true;
  };
}

export function createPassengerBoarding(X, onBoard) {
  const { car, pedestrians, speed, endEvent } = X;
  const board = createPassengerBoarder(X);
  return (ride, dt, depart) => {
    const velocity = speed();
    for (const passenger of ride.chars) {
      if (passenger.seated) continue;
      if (board(passenger, pedestrians.info(passenger.id), dt)) onBoard?.(passenger);
    }
    if (ride.chars.length && ride.chars.every(passenger => passenger.seated)) {
      ride.doorT += dt;
      if (ride.doorT > 0.3) depart();
    } else if (velocity > 3.5 && Math.hypot(car.x - ride.slot.x, car.z - ride.slot.z) > 12) {
      const boarded = retainBoardedPassengers(pedestrians, ride.chars);
      if (!boarded) { endEvent(false, true); return false; }
      ride.chars = boarded;
      depart();
    }
    return true;
  };
}

export function retainBoardedPassengers(pedestrians, passengers) {
  if (!passengers.some(passenger => passenger.seated)) return null;
  for (const passenger of passengers) if (!passenger.seated) pedestrians.remove(passenger.id);
  return passengers.filter(passenger => passenger.seated);
}

export function releaseMissionPassengers(pedestrians, passengers, car, destination, ok) {
  const dx = destination.vx - destination.x, dz = destination.vz - destination.z;
  const distance = Math.hypot(dx, dz) || 1, step = ok ? Math.min(distance, 7) : 9;
  passengers.forEach((passenger, i) => {
    pedestrians.detach(passenger.id); passenger.seated = false;
    const x = ok ? destination.x + dx / distance * step + i * 0.8 : car.x + Math.sin(car.th + 1.2 + i) * 9;
    const z = ok ? destination.z + dz / distance * step : car.z + Math.cos(car.th + 1.2 + i) * 9;
    pedestrians.walkTo(passenger.id, x, z, ok ? 2.2 : 3.2);
  });
}

// Activities own subscriptions and may start or stop more than once.
export function createMissionSubscription(subscribe, listener) {
  let unsubscribe = null;
  return {
    start() { this.stop(); unsubscribe = subscribe?.(listener) || null; },
    stop() { const release = unsubscribe; unsubscribe = null; release?.(); },
  };
}

const VALID_STATES = new Set(MISSION_OBJECTIVE_SCHEMA.states);
const RUNNING_STATES = new Set(['starting', 'active', 'paused']);
const DISTANCE_OBJECTIVES = new Set(['reach-location', 'deliver-item', 'return-to-start', 'timed-objective']);
const OBJECTIVE_TYPES = MISSION_OBJECTIVE_SCHEMA.objectiveTypes;
const REWARD_PRESETS = MISSION_OBJECTIVE_SCHEMA.rewardPresets;
const OBJECTIVE_EVENTS = new Map([
  ['collect', { type: 'collect-item', payloadKey: 'itemId' }],
  ['interact', { type: 'complete-interaction', payloadKey: 'interactionId', flag: 'interacted' }],
  ['deliver', { type: 'deliver-item', payloadKey: 'itemId', flag: 'delivered' }],
]);

function isValidPoint(point) {
  return Boolean(point && Number.isFinite(point.x) && Number.isFinite(point.z));
}

function clonePoint(point) {
  if (!isValidPoint(point)) return null;
  return Number.isFinite(point.y)
    ? { x: point.x, y: point.y, z: point.z }
    : { x: point.x, z: point.z };
}

function extractPosition(context) {
  if (!context || typeof context !== 'object') return null;
  if (isValidPoint(context.position)) return context.position;
  if (isValidPoint(context)) return context;
  return null;
}

function distanceXZ(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

function normalizeObjective(raw, index) {
  if (!raw || typeof raw !== 'object') {
    throw new Error(`Invalid objective at index ${index}`);
  }
  const defaults = OBJECTIVE_TYPES[raw.type];
  if (!defaults) {
    throw new Error(`Unknown objective type "${raw.type}" at index ${index}`);
  }
  const requiredCount = Math.max(
    1,
    Number.isFinite(raw.requiredCount)
      ? raw.requiredCount
      : (Number.isFinite(raw.count) ? raw.count : 1),
  );
  const timeLimit = Number.isFinite(raw.timeLimit) && raw.timeLimit > 0 ? raw.timeLimit : null;

  return {
    id: raw.id ?? `obj-${index}`,
    type: raw.type,
    labelIt: raw.labelIt ?? defaults.labelIt,
    labelEn: raw.labelEn ?? defaults.labelEn,
    distanceThreshold: Number.isFinite(raw.distanceThreshold)
      ? raw.distanceThreshold
      : defaults.distanceThreshold,
    timed: typeof raw.timed === 'boolean' ? raw.timed : (defaults.timed || timeLimit !== null),
    timeLimit,
    completeOnTimeout: raw.completeOnTimeout === true,
    target: clonePoint(raw.target),
    requiredCount,
    itemId: raw.itemId ?? null,
    interactionId: raw.interactionId ?? null,
  };
}

function resolveRewardConfig(def) {
  const preset = def.rewardPreset ? REWARD_PRESETS[def.rewardPreset] : null;
  if (def.rewardPreset && !preset) {
    throw new Error(`Unknown reward preset "${def.rewardPreset}"`);
  }
  const reward = Number.isFinite(def.reward)
    ? def.reward
    : (preset ? preset.baseReward : 0);
  const penalty = Number.isFinite(def.penalty)
    ? def.penalty
    : (preset ? (preset.failurePenalty ?? 0) : 0);
  return { reward, penalty, preset };
}

function computeFinalReward(mission) {
  let total = Number.isFinite(mission.reward) ? mission.reward : 0;
  const preset = mission.rewardPreset ? REWARD_PRESETS[mission.rewardPreset] : null;
  if (preset && !mission.explicitReward) {
    if (Number.isFinite(preset.completionBonus)) {
      total += preset.completionBonus;
    }
    if (Number.isFinite(preset.timeBonusPerSecond) && preset.timeBonusPerSecond > 0 && mission.remainingTime !== null) {
      total += Math.floor(mission.remainingTime * preset.timeBonusPerSecond);
    }
    if (Number.isFinite(preset.perItemReward) && preset.perItemReward > 0) {
      const collected = mission.objectives.reduce((sum, objective) => sum + (objective.type === 'collect-item' ? objective.progress : 0), 0);
      total += collected * preset.perItemReward;
    }
  }
  return Math.max(0, total);
}

function snapshotObjective(obj) {
  return {
    id: obj.id,
    type: obj.type,
    labelIt: obj.labelIt,
    labelEn: obj.labelEn,
    distanceThreshold: obj.distanceThreshold,
    timed: obj.timed,
    timeLimit: obj.timeLimit,
    completeOnTimeout: obj.completeOnTimeout,
    remainingTime: obj.remainingTime,
    target: clonePoint(obj.target),
    requiredCount: obj.requiredCount,
    progress: obj.progress,
    itemId: obj.itemId,
    interactionId: obj.interactionId,
    completed: obj.completed,
    completedAt: obj.completedAt,
  };
}

function snapshotMission(mission) {
  if (!mission) return null;
  const currentObjective = mission.objectives[mission.currentObjectiveIndex] || null;
  return {
    id: mission.id,
    titleIt: mission.titleIt,
    titleEn: mission.titleEn,
    timeLimit: mission.timeLimit,
    remainingTime: mission.remainingTime,
    elapsedTime: mission.elapsedTime,
    reward: mission.reward,
    penalty: mission.penalty,
    rewardPreset: mission.rewardPreset,
    rewardGranted: mission.rewardGranted,
    currentObjectiveIndex: mission.currentObjectiveIndex,
    currentObjective: currentObjective ? snapshotObjective(currentObjective) : null,
    objectives: mission.objectives.map(snapshotObjective),
    startOrigin: clonePoint(mission.startOrigin),
  };
}

export function createMissionEngine(options) {
  return createMissionRuntime(options);
}

function createMissionRuntime({ wallet, onTransition, onObjectiveComplete, onOutcome } = {}, onStateChange) {
  const registry = new Map();
  let state = 'available';
  let activeMission = null;
  let lastMission = null;
  let disposed = false;
  const isRunning = () => !disposed && activeMission && RUNNING_STATES.has(state);

  function transition(nextState, reason = null, missionForEvent = activeMission) {
    if (!VALID_STATES.has(nextState)) {
      throw new Error(`Invalid mission state: ${nextState}`);
    }
    const prevState = state;
    if (prevState === nextState) return;
    state = nextState;
    onStateChange?.(nextState);
    if (typeof onTransition === 'function') {
      onTransition({ from: prevState, to: nextState, reason, mission: snapshotMission(missionForEvent) });
    }
    if ((nextState === 'completed' || nextState === 'failed') && typeof onOutcome === 'function')
      onOutcome({ ok: nextState === 'completed', reason, mission: snapshotMission(missionForEvent) });
  }

  function registerMission(def) {
    if (disposed) return null;
    if (!def || typeof def !== 'object' || !def.id) {
      throw new Error('Mission definition requires a non-empty id');
    }
    if (!Array.isArray(def.objectives) || def.objectives.length === 0) {
      throw new Error(`Mission "${def.id}" must define at least one objective`);
    }

    const { reward, penalty } = resolveRewardConfig(def);
    const normalized = {
      id: String(def.id),
      titleIt: def.titleIt ?? String(def.id),
      titleEn: def.titleEn ?? String(def.id),
      objectives: def.objectives.map((obj, idx) => normalizeObjective(obj, idx)),
      timeLimit: Number.isFinite(def.timeLimit) && def.timeLimit > 0 ? def.timeLimit : null,
      reward,
      explicitReward: Number.isFinite(def.reward),
      penalty,
      rewardPreset: def.rewardPreset ?? null,
      startPosition: clonePoint(def.startPosition),
    };

    registry.set(normalized.id, normalized);
    return normalized;
  }

  function endMission(mission, nextState, reason) {
    lastMission = mission;
    activeMission = null;
    transition(nextState, reason, mission);
    return true;
  }

  function completeMission() {
    if (disposed || state !== 'active' || !activeMission) return false;
    const mission = activeMission;
    if (!mission.rewardGranted) {
      mission.rewardGranted = true;
      const payout = computeFinalReward(mission);
      if (payout > 0 && typeof wallet?.add === 'function') {
        wallet.add(payout);
      }
    }
    if (activeMission !== mission) return true;
    return endMission(mission, 'completed', 'objectives-complete');
  }

  function completeCurrentObjective() {
    if (!activeMission || state !== 'active') return false;
    const mission = activeMission;
    const index = mission.currentObjectiveIndex;
    const obj = mission.objectives[index];
    if (!obj || obj.completed) return false;

    obj.completed = true;
    obj.completedAt = mission.elapsedTime;

    if (typeof onObjectiveComplete === 'function') {
      onObjectiveComplete({
        mission: snapshotMission(mission),
        objective: snapshotObjective(obj),
        index,
      });
    }

    if (activeMission !== mission) return true;
    mission.currentObjectiveIndex += 1;
    if (mission.currentObjectiveIndex >= mission.objectives.length) {
      completeMission();
    }
    return true;
  }

  function start(id) {
    if (disposed) return false;
    const def = registry.get(id);
    if (!def) {
      throw new Error(`Unknown mission: "${id}"`);
    }

    if (isRunning()) cancel('replaced');

    const runtimeMission = {
      id: def.id,
      titleIt: def.titleIt,
      titleEn: def.titleEn,
      timeLimit: def.timeLimit,
      remainingTime: def.timeLimit,
      elapsedTime: 0,
      reward: def.reward,
      explicitReward: def.explicitReward,
      penalty: def.penalty,
      rewardPreset: def.rewardPreset,
      rewardGranted: false,
      penaltyApplied: false,
      currentObjectiveIndex: 0,
      startOrigin: clonePoint(def.startPosition),
      objectives: def.objectives.map(obj => ({
        ...obj,
        target: clonePoint(obj.target),
        remainingTime: obj.timeLimit,
        progress: 0,
        interacted: false,
        delivered: false,
        completed: false,
        completedAt: null,
      })),
    };

    activeMission = runtimeMission;
    lastMission = null;

    if (state !== 'available') {
      state = 'available';
    }
    transition('starting', 'start', runtimeMission);
    if (activeMission !== runtimeMission || state !== 'starting' || disposed) return false;
    transition('active', 'started', runtimeMission);
    return true;
  }

  function pause() {
    if (disposed || state !== 'active' || !activeMission) return false;
    transition('paused', 'paused', activeMission);
    return true;
  }

  function resume() {
    if (disposed || state !== 'paused' || !activeMission) return false;
    transition('active', 'resumed', activeMission);
    return true;
  }

  function cancel(reason = 'cancelled') {
    return isRunning() ? endMission(activeMission, 'cancelled', reason) : false;
  }

  function fail(reason = 'failed') {
    if (!isRunning()) return false;
    const mission = activeMission;
    if (!mission.penaltyApplied && mission.penalty > 0) {
      mission.penaltyApplied = true;
      if (typeof wallet?.subtract === 'function') {
        wallet.subtract(mission.penalty);
      } else if (typeof wallet?.add === 'function') {
        wallet.add(-mission.penalty);
      }
    }
    if (activeMission !== mission) return true;
    return endMission(mission, 'failed', reason);
  }

  function recordEvent(eventType, payload = {}) {
    if (disposed || state !== 'active' || !activeMission) return false;
    const obj = activeMission.objectives[activeMission.currentObjectiveIndex];
    if (!obj || obj.completed) return false;
    if ((eventType === 'collect' || eventType === 'deliver') && obj.itemId && payload?.itemId && payload.itemId !== obj.itemId) return false;

    const event = OBJECTIVE_EVENTS.get(eventType);
    if (!event || (obj.type !== event.type && obj.type !== 'timed-objective')) return false;
    const { payloadKey, flag } = event;
    if (obj[payloadKey] && payload?.[payloadKey] && payload[payloadKey] !== obj[payloadKey]) return false;
    if (flag) {
      obj[flag] = true;
      obj.progress = 1;
    } else {
      const amount = Number.isFinite(payload?.amount)
        ? payload.amount
        : (Number.isFinite(payload?.count) ? payload.count : 1);
      if (amount <= 0) return false;
      obj.progress = Math.min(obj.requiredCount, obj.progress + amount);
    }
    if (flag || obj.progress >= obj.requiredCount) completeCurrentObjective();
    return true;
  }

  function step(dt, context = {}) {
    if (disposed || state !== 'active' || !activeMission) return state;

    const stepDt = Number.isFinite(dt) && dt > 0 ? dt : 0;
    let position;
    if (!activeMission.startOrigin) {
      position = extractPosition(context);
      if (position) activeMission.startOrigin = clonePoint(position);
    }

    activeMission.elapsedTime += stepDt;

    if (activeMission.remainingTime !== null) {
      activeMission.remainingTime = Math.max(0, activeMission.remainingTime - stepDt);
      if (activeMission.remainingTime <= 0) {
        fail('timeout');
        return state;
      }
    }

    const obj = activeMission.objectives[activeMission.currentObjectiveIndex];
    if (!obj) {
      completeMission();
      return state;
    }

    if (obj.remainingTime !== null) {
      obj.remainingTime = Math.max(0, obj.remainingTime - stepDt);
      if (obj.remainingTime <= 0) {
        if (obj.completeOnTimeout) {
          completeCurrentObjective();
          return state;
        }
        fail('objective-timeout');
        return state;
      }
    }

    if (DISTANCE_OBJECTIVES.has(obj.type)) {
      const target = obj.type === 'return-to-start' ? obj.target || activeMission.startOrigin : obj.target;
      if (obj.type === 'timed-objective' && context?.completed === true) {
        obj.progress = obj.requiredCount;
        completeCurrentObjective();
      } else if (target) {
        position ??= extractPosition(context);
        if (position && distanceXZ(position, target) <= obj.distanceThreshold) {
          obj.progress = 1;
          completeCurrentObjective();
        }
      }
    } else if (obj.type === 'collect-item') {
      if (Number.isFinite(context?.collectedCount)) {
        obj.progress = Math.min(obj.requiredCount, Math.max(obj.progress, context.collectedCount));
      }
      if (obj.progress >= obj.requiredCount) {
        completeCurrentObjective();
      }
    } else if (obj.type === 'complete-interaction') {
      const flagMatched = context?.interactionCompleted === true
        || (obj.interactionId && context?.completedInteraction === obj.interactionId);
      if (obj.interacted || flagMatched) {
        obj.interacted = true;
        obj.progress = 1;
        completeCurrentObjective();
      }
    }

    return state;
  }

  function getState() {
    return state;
  }

  function getActiveMission() {
    return isRunning() ? snapshotMission(activeMission) : null;
  }

  function getObjectiveProgress(id) {
    const mission = activeMission || lastMission;
    return mission?.objectives.find(objective => objective.id === id)?.progress ?? 0;
  }

  function getRemainingTime() {
    if (disposed) return null;
    if (activeMission) return activeMission.remainingTime;
    return state === 'cancelled' ? null : lastMission?.remainingTime ?? null;
  }

  function getObjectiveRemainingTime() {
    return activeMission?.objectives[activeMission.currentObjectiveIndex]?.remainingTime ?? null;
  }

  function dispose() {
    if (disposed) return;
    if (isRunning()) cancel('disposed');
    registry.clear();
    activeMission = null;
    lastMission = null;
    disposed = true;
  }

  return {
    registerMission,
    start,
    pause,
    resume,
    cancel,
    fail,
    step,
    recordEvent,
    getState,
    getActiveMission,
    getObjectiveProgress,
    getRemainingTime,
    getObjectiveRemainingTime,
    dispose,
  };
}

export function createMissionCollection(mission = createMissionEngine()) {
  const itemId = 'pickup';
  return {
    start(id, timeLimit, requiredCount) {
      mission.registerMission({ id, timeLimit, objectives: [
        { id: itemId, type: 'collect-item', itemId, requiredCount },
      ] });
      mission.start(id);
    },
    pickup() { mission.recordEvent('collect', { itemId }); },
    count() { return mission.getObjectiveProgress(itemId); },
    update(run, dt) {
      // Pickups are processed first, so the final pickup wins on the deadline frame.
      if (mission.getState() === 'completed') {
        run.left = Math.max(0, (mission.getRemainingTime() ?? run.left) - dt);
        return true;
      }
      const state = mission.step(dt);
      run.left = mission.getRemainingTime() ?? run.left;
      return state === 'failed';
    },
    stop() { mission.cancel('stopped'); },
  };
}

export function startMissionRoute(mission, { id, titleIt, titleEn, arrival, timeLimit, action }) {
  const objectives = [{ id: arrival, type: 'complete-interaction', interactionId: arrival, timeLimit }];
  if (action) objectives.push({ id: action, type: 'complete-interaction', interactionId: action });
  mission.registerMission({ id, titleIt, titleEn, objectives });
  mission.start(id);
}

// Route phases share an engine while retaining their own deadline precedence.
export function createMissionLeg(mission, { id, title, arrival, arrivalFirst = true }) {
  const arrive = () => mission.recordEvent('interact', { interactionId: arrival });
  return {
    start(timeLimit) {
      startMissionRoute(mission, { id, titleIt: title, titleEn: title, timeLimit, arrival });
    },
    update(state, dt, reached) {
      if (arrivalFirst && reached) {
        state.left = Math.max(0, state.left - dt);
        arrive();
        return false;
      }
      mission.step(dt);
      state.left = mission.getObjectiveRemainingTime() ?? 0;
      if (mission.getState() !== 'active') return false;
      if (reached) {
        arrive();
        return false;
      }
      return true;
    },
  };
}

// Route encounters allow arrival on the deadline frame, then run an untimed action.
export function createRouteEncounter({ id, titleIt, titleEn, arrival = 'arrival', action, onArrival, onOutcome }) {
  const mission = createMissionEngine({
    onObjectiveComplete: ({ index }) => { if (index === 0) onArrival?.(); },
    onOutcome: ({ ok }) => onOutcome(ok),
  });
  return {
    start(timeLimit, destination) {
      startMissionRoute(mission, { id, titleIt: destination ?? titleIt, titleEn: destination ?? titleEn, arrival, timeLimit, action });
    },
    remainingAfter(dt) { return Math.max(0, (mission.getObjectiveRemainingTime() ?? 0) - dt); },
    arrive() { mission.recordEvent('interact', { interactionId: arrival }); },
    step(dt) {
      mission.step(dt);
      return mission.getObjectiveRemainingTime() ?? 0;
    },
    complete() { mission.recordEvent('interact', { interactionId: action }); },
    fail: mission.fail,
    stop() { mission.cancel('stopped'); },
  };
}

// Own one mission engine run and its temporary event subscriptions. Both short timed jobs and
// multi-stage jobs use this lifecycle so cancellation always detaches listeners before cleanup.
export function createMissionSession({ wallet, onObjectiveComplete, onOutcome, events = {} } = {}) {
  let data = null, listening = false;
  const subscriptions = Object.entries(events).map(([type, handler]) => [type, event => {
    if (data) handler(data, event, engine);
  }]);
  const listen = () => {
    if (listening) return;
    listening = true;
    for (const [type, handler] of subscriptions) addEventListener(type, handler);
  };
  const unlisten = () => {
    if (!listening) return;
    listening = false;
    for (const [type, handler] of subscriptions) removeEventListener(type, handler);
  };
  const engine = createMissionRuntime({
    wallet,
    onObjectiveComplete,
    onOutcome(event) {
      onOutcome?.({ ...event, data });
    },
  }, state => {
    if (state === 'cancelled') data = null;
    if (state === 'cancelled' || state === 'completed' || state === 'failed') unlisten();
  });
  return {
    engine,
    get data() { return data; },
    start(nextData, definition) {
      if (engine.getState() === 'active' || engine.getState() === 'paused' || engine.getState() === 'starting') engine.cancel('replaced');
      data = nextData;
      engine.registerMission(definition);
      const started = engine.start(definition.id);
      if (started && engine.getState() === 'active') listen();
      return started;
    },
    stop(reason = 'stopped') {
      unlisten();
      engine.cancel(reason);
      data = null;
    },
  };
}

// Instant jobs share engine timing and keep their own objectives and HUD content.
export function createTimedJob(X, id, { advance, render, result, afterResult, events = {} }) {
  const { car } = X;
  const context = { position: { x: 0, z: 0 } };
  const session = createMissionSession({
    wallet: { add: amount => X.addFare(amount) },
    events,
    onOutcome({ ok, reason, data: run }) {
      if (run?.phase !== 'run') return;
      const hold = ok ? 4.2 : 3.4;
      run.ok = ok; run.reason = reason;
      beginMissionResult(X, run, hold);
      result(run, ok, reason, hold);
    },
  });
  const engine = session.engine;
  return {
    engine,
    get active() { return session.data?.phase === 'run' ? session.data : null; },
    start(run, { titleIt, titleEn, objective }) {
      run.phase = 'run';
      if (session.start(run, {
        id, titleIt, titleEn, timeLimit: run.secs, reward: run.pay,
        startPosition: { x: car.x, z: car.z }, objectives: [objective],
      })) X.setPhase('run');
    },
    update(dt) {
      const run = session.data;
      if (!run) return;
      if (run.phase === 'run') {
        if (advance?.(run, dt) === false) return;
        context.position.x = car.x;
        context.position.z = car.z;
        engine.step(dt, context);
        if (session.data === run && run.phase === 'run') render(run, engine.getRemainingTime());
      } else updateMissionResult(X, run, dt, run.ok, ok => {
        session.stop();
        X.endEvent(ok);
        afterResult?.(run.reason);
      });
    },
    stop: session.stop,
  };
}

// Compose the timed lifecycle with an instant offer and its controller registration.
export function createInstantTimedJob(X, id, { kind, order, slot, find, start, advance, render, result, afterResult, events }) {
  const controller = createTimedJob(X, id, { advance, render, result, afterResult, events });
  let pending = null;
  X.director.add(kind, () => {
    const prepared = find();
    if (!prepared) return null;
    pending = prepared;
    slot.x = X.car.x; slot.z = X.car.z;
    return {
      ...prepared.offer,
      slot,
      instant: true,
      drop() {
        if (pending !== prepared) return;
        pending = null;
      },
    };
  }, order);

  const registered = {
    engine: controller.engine,
    update: controller.update,
    stop: controller.stop,
    start(callSlot) {
      const prepared = pending;
      pending = null;
      start(callSlot, prepared?.data);
    },
  };
  X.kinds[kind] = registered;
  return controller;
}
