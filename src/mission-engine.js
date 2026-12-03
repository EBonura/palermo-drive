// Shared mission engine and declarative objectives/rewards for Palermo Drive.
// Provides a reusable, frame-rate independent mission lifecycle state machine
// backed by assets/gameplay/mission-objectives.json.

import MISSION_OBJECTIVE_SCHEMA from '../assets/gameplay/mission-objectives.json' with { type: 'json' };

export { MISSION_OBJECTIVE_SCHEMA };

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

export function createMissionEngine({ wallet, onTransition, onObjectiveComplete, onOutcome } = {}) {
  const registry = new Map();
  let state = 'available';
  let activeMission = null;
  let lastRemainingTime = null;
  let disposed = false;
  const isRunning = () => !disposed && activeMission && RUNNING_STATES.has(state);

  function transition(nextState, reason = null, missionForEvent = activeMission) {
    if (!VALID_STATES.has(nextState)) {
      throw new Error(`Invalid mission state: ${nextState}`);
    }
    const prevState = state;
    if (prevState === nextState) return;
    state = nextState;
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

  function endMission(mission, nextState, reason, remainingTime = mission.remainingTime) {
    lastRemainingTime = remainingTime;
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
    return endMission(mission, 'completed', 'objectives-complete');
  }

  function completeCurrentObjective() {
    if (!activeMission || state !== 'active') return false;
    const index = activeMission.currentObjectiveIndex;
    const obj = activeMission.objectives[index];
    if (!obj || obj.completed) return false;

    obj.completed = true;
    obj.completedAt = activeMission.elapsedTime;

    if (typeof onObjectiveComplete === 'function') {
      onObjectiveComplete({
        mission: snapshotMission(activeMission),
        objective: snapshotObjective(obj),
        index,
      });
    }

    activeMission.currentObjectiveIndex += 1;
    if (activeMission.currentObjectiveIndex >= activeMission.objectives.length) {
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
    lastRemainingTime = runtimeMission.remainingTime;

    if (state !== 'available') {
      state = 'available';
    }
    transition('starting', 'start', runtimeMission);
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
    return isRunning() ? endMission(activeMission, 'cancelled', reason, null) : false;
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
    const pos = extractPosition(context);

    if (!activeMission.startOrigin && pos) {
      activeMission.startOrigin = clonePoint(pos);
    }

    activeMission.elapsedTime += stepDt;

    if (activeMission.remainingTime !== null) {
      activeMission.remainingTime = Math.max(0, activeMission.remainingTime - stepDt);
      lastRemainingTime = activeMission.remainingTime;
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
        fail('objective-timeout');
        return state;
      }
    }

    if (DISTANCE_OBJECTIVES.has(obj.type)) {
      const target = obj.type === 'return-to-start' ? obj.target || activeMission.startOrigin : obj.target;
      if (obj.type === 'timed-objective' && context?.completed === true) {
        obj.progress = obj.requiredCount;
        completeCurrentObjective();
      } else if (pos && target && distanceXZ(pos, target) <= obj.distanceThreshold) {
        obj.progress = 1;
        completeCurrentObjective();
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

  function getRemainingTime() {
    if (disposed) return null;
    if (activeMission) return activeMission.remainingTime;
    return lastRemainingTime;
  }

  function dispose() {
    if (disposed) return;
    if (isRunning()) cancel('disposed');
    registry.clear();
    activeMission = null;
    lastRemainingTime = null;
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
    getRemainingTime,
    dispose,
  };
}

// Instant jobs share engine timing and keep their own objectives and HUD content.
export function createTimedJob(X, id, { advance, render, result, afterResult }) {
  const { car } = X;
  let run = null;
  const engine = createMissionEngine({
    wallet: { add: amount => X.addFare(amount) },
    onTransition({ to, reason }) {
      if (run?.phase !== 'run' || (to !== 'completed' && to !== 'failed')) return;
      const ok = to === 'completed', hold = ok ? 4.2 : 3.4;
      run.phase = 'done'; run.t = 0; run.ok = ok; run.hold = hold; run.reason = reason;
      X.setPhase('done');
      result(run, ok, reason, hold);
    },
  });
  return {
    engine,
    get active() { return run?.phase === 'run' ? run : null; },
    start(data, { titleIt, titleEn, objective }) {
      run = data; run.phase = 'run'; run.t = 0;
      engine.registerMission({
        id, titleIt, titleEn, timeLimit: run.secs, reward: run.pay,
        startPosition: { x: car.x, z: car.z }, objectives: [objective],
      });
      engine.start(id);
      X.setPhase('run');
    },
    update(dt) {
      if (!run) return;
      run.t += dt;
      if (run.phase === 'run') {
        if (advance?.(run, dt) === false) return;
        engine.step(dt, { position: { x: car.x, z: car.z } });
        if (run?.phase === 'run') render(run, engine.getRemainingTime() ?? Math.max(0, run.secs - run.t));
      } else if (run.t >= run.hold) {
        const { ok, reason } = run;
        run = null;
        X.endEvent(ok);
        afterResult?.(reason);
      }
    },
    stop() { engine.cancel('stopped'); run = null; },
  };
}
