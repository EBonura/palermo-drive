import INTERACTION_DEFINITIONS from '../assets/gameplay/interactions.json' with { type: 'json' };

export { INTERACTION_DEFINITIONS };

const VEHICLE_PART_INTERACTIONS = [
  ['frontLeftDoor', 'vehicle-door-fl'],
  ['frontRightDoor', 'vehicle-door-fr'],
  ['hood', 'vehicle-hood'],
  ['trunk', 'vehicle-trunk'],
];

function normalizeDefinitionMap(definitions) {
  const map = new Map();
  if (!definitions) return map;
  const list = Array.isArray(definitions)
    ? definitions
    : definitions instanceof Map
      ? Array.from(definitions.values())
      : Object.values(definitions);
  for (const def of list) {
    if (!def || typeof def.id !== 'string' || !def.id) continue;
    map.set(def.id, def);
  }
  return map;
}

function hasStateFlag(state, flag) {
  if (!state || !flag) return false;
  if (state instanceof Set) return state.has(flag);
  if (Array.isArray(state)) return state.includes(flag);
  if (typeof state === 'object') return Boolean(state[flag]);
  return false;
}

function normalizeFlagList(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  if (typeof value === 'string') return [value];
  return [];
}

function evaluateTargetState(target) {
  if (!target.active) return { active: false, state: null };
  if (typeof target.getState !== 'function') return { active: true, state: null };
  const result = target.getState();
  if (result === false) return { active: false, state: null };
  if (result && typeof result === 'object' && !Array.isArray(result) && !(result instanceof Set)) {
    if (result.active === false || result.disabled === true) {
      return { active: false, state: result };
    }
  }
  return { active: true, state: result };
}

function matchesStateGuards(def, playerState, targetState) {
  const required = normalizeFlagList(def.requiredState);
  for (const flag of required) {
    if (!hasStateFlag(playerState, flag) && !hasStateFlag(targetState, flag)) {
      return false;
    }
  }
  const forbidden = normalizeFlagList(def.forbiddenState);
  for (const flag of forbidden) {
    if (hasStateFlag(playerState, flag) || hasStateFlag(targetState, flag)) {
      return false;
    }
  }
  return true;
}

function computeDistance(posA, posB) {
  const dx = posA.x - posB.x;
  const dz = posA.z - posB.z;
  const use3D = Number.isFinite(posA.y) && Number.isFinite(posB.y);
  const dy = use3D ? (posA.y - posB.y) : 0;
  return Math.hypot(dx, dy, dz);
}

/**
 * Transforms local vehicle part anchors (frontLeftDoor, frontRightDoor, hood, trunk)
 * into world space using Three.js Y-up yaw convention and returns the nearest valid
 * part within maxDistance, or null if none is in range.
 */
export function resolveVehiclePartTarget(
  playerPos,
  vehiclePos,
  vehicleYaw,
  partsController,
  maxDistance = 2.1,
) {
  if (
    !playerPos || !vehiclePos ||
    !Number.isFinite(playerPos.x) || !Number.isFinite(playerPos.z) ||
    !Number.isFinite(vehiclePos.x) || !Number.isFinite(vehiclePos.z)
  ) {
    return null;
  }

  const yaw = Number.isFinite(vehicleYaw) ? vehicleYaw : 0;
  const sn = Math.sin(yaw);
  const cs = Math.cos(yaw);
  const baseY = Number.isFinite(vehiclePos.y) ? vehiclePos.y : null;
  const hasControllerState = Boolean(partsController && typeof partsController.getState === 'function');

  let best = null;

  for (const [partId, interactionId] of VEHICLE_PART_INTERACTIONS) {
    const def = INTERACTION_DEFINITIONS[interactionId];
    if (!def || !Array.isArray(def.anchor) || def.anchor.length < 3) continue;

    let isOpen = false;
    if (hasControllerState) {
      const partState = partsController.getState(partId);
      if (partState === null || partState === undefined) continue;
      isOpen = partState === 'open' || partState === 'opening';
    }

    const [lx, ly, lz] = def.anchor;
    const worldAnchor = {
      x: vehiclePos.x + lx * cs + lz * sn,
      y: baseY !== null ? baseY + ly : null,
      z: vehiclePos.z - lx * sn + lz * cs,
    };

    const distance = computeDistance(playerPos, worldAnchor);
    const limit = Number.isFinite(maxDistance)
      ? maxDistance
      : (Number.isFinite(def.distance) ? def.distance : 2.1);

    if (distance > limit) continue;

    if (!best || distance < best.distance) {
      best = {
        partId,
        interactionId: def.id,
        distance,
        isOpen,
        labelIt: def.labelIt,
        labelEn: def.labelEn,
      };
    }
  }

  return best;
}

/**
 * Shared interaction engine managing static definitions, explicit action handlers,
 * world targets, state-guarded proximity resolution, and re-validated dispatch.
 */
export function createInteractionEngine(definitions = INTERACTION_DEFINITIONS) {
  const defMap = normalizeDefinitionMap(definitions);
  const actions = new Map();
  const targets = new Map();
  let disposed = false;

  function registerAction(actionId, handler) {
    if (disposed) return false;
    if (typeof actionId !== 'string' || !actionId || typeof handler !== 'function') {
      return false;
    }
    actions.set(actionId, handler);
    return true;
  }

  function registerTarget(target) {
    if (disposed) return false;
    if (!target || typeof target.id !== 'string' || !target.id) return false;
    if (!defMap.has(target.interactionId)) return false;

    targets.set(target.id, {
      id: target.id,
      interactionId: target.interactionId,
      x: Number.isFinite(target.x) ? Number(target.x) : 0,
      y: Number.isFinite(target.y) ? Number(target.y) : null,
      z: Number.isFinite(target.z) ? Number(target.z) : 0,
      getState: typeof target.getState === 'function' ? target.getState : null,
      active: target.active !== false,
      meta: target.meta ?? null,
    });
    return true;
  }

  function unregisterTarget(id) {
    if (disposed) return false;
    return targets.delete(id);
  }

  function updateTargetPosition(id, x, y, z) {
    if (disposed) return false;
    const target = targets.get(id);
    if (!target) return false;
    if (Number.isFinite(x)) target.x = Number(x);
    target.y = Number.isFinite(y) ? Number(y) : null;
    if (Number.isFinite(z)) target.z = Number(z);
    return true;
  }

  function clearTargets() {
    targets.clear();
  }

  function findNearest(playerPos, playerState = {}) {
    if (disposed) return null;
    if (!playerPos || !Number.isFinite(playerPos.x) || !Number.isFinite(playerPos.z)) {
      return null;
    }

    let best = null;

    for (const target of targets.values()) {
      const { active, state: targetState } = evaluateTargetState(target);
      if (!active) continue;

      const def = defMap.get(target.interactionId);
      if (!def) continue;

      if (!matchesStateGuards(def, playerState, targetState)) continue;

      const distance = computeDistance(playerPos, target);
      const maxDist = Number.isFinite(def.distance) ? def.distance : 0;
      if (distance > maxDist) continue;

      const priority = Number.isFinite(def.priority) ? def.priority : 0;
      const isBetter = !best ||
        priority > best.priority ||
        (priority === best.priority && distance < best.distance) ||
        (priority === best.priority && distance === best.distance && target.id < best.targetId);

      if (isBetter) {
        best = {
          targetId: target.id,
          interactionId: def.id,
          actionId: def.actionId,
          targetType: def.targetType,
          priority,
          distance,
          labelIt: def.labelIt,
          labelEn: def.labelEn,
          promptStyle: def.promptStyle,
          target,
          definition: def,
        };
      }
    }

    return best;
  }

  function dispatch(targetId, context = {}) {
    if (disposed) return { ok: false, reason: 'disposed' };

    const target = targets.get(targetId);
    if (!target) return { ok: false, reason: 'not-found' };

    const { active, state: targetState } = evaluateTargetState(target);
    if (!active) return { ok: false, reason: 'inactive' };

    const def = defMap.get(target.interactionId);
    if (!def) return { ok: false, reason: 'unknown-definition' };

    const playerState = context?.playerState ?? context?.state ?? {};
    if (!matchesStateGuards(def, playerState, targetState)) {
      return { ok: false, reason: 'state-mismatch' };
    }

    const maxDist = Number.isFinite(def.distance) ? def.distance : 0;
    if (maxDist > 0) {
      if (!context?.playerPos || !Number.isFinite(context.playerPos.x) || !Number.isFinite(context.playerPos.z)) {
        return { ok: false, reason: 'missing-position' };
      }
      const distance = computeDistance(context.playerPos, target);
      if (distance > maxDist) {
        return { ok: false, reason: 'out-of-range', distance };
      }
    }

    const handler = actions.get(def.actionId);
    if (!handler) return { ok: false, reason: 'unregistered-action' };

    const result = handler({
      targetId: target.id,
      target,
      definition: def,
      context,
    });

    return {
      ok: true,
      actionId: def.actionId,
      targetId: target.id,
      result,
    };
  }

  function dispose() {
    disposed = true;
    targets.clear();
    actions.clear();
  }

  return {
    registerAction,
    registerTarget,
    unregisterTarget,
    updateTargetPosition,
    clearTargets,
    findNearest,
    dispatch,
    dispose,
  };
}
