import CHARACTER_ANIMATION_PROFILES from '../assets/characters/animation-profiles.json' with { type: 'json' };

export { CHARACTER_ANIMATION_PROFILES };

const DEFAULT_PROFILE_NAME = 'idle';
const DEFAULT_INTERACTION_ID = 'character-talk';

/**
 * Pure, frame-rate independent animation evaluator backed by declarative profiles.
 * Accepts an optional `out` scratch object to avoid per-frame allocations in hot loops.
 */
export function evaluateCharacterAnimation(profileName, timeSeconds, speed = 1, out = null) {
  const resolvedName =
    typeof profileName === 'string' && Object.prototype.hasOwnProperty.call(CHARACTER_ANIMATION_PROFILES, profileName)
      ? profileName
      : DEFAULT_PROFILE_NAME;
  const spec = CHARACTER_ANIMATION_PROFILES[resolvedName] || CHARACTER_ANIMATION_PROFILES[DEFAULT_PROFILE_NAME];
  const frames = Array.isArray(spec?.frames) && spec.frames.length > 0 ? spec.frames : [0];
  const frameCount = frames.length;
  const frameDuration = Number.isFinite(spec?.frameDuration) && spec.frameDuration > 0 ? spec.frameDuration : 0.25;
  const loop = spec?.loop !== false;
  const speedScale = Number.isFinite(spec?.speedScale) && spec.speedScale > 0 ? spec.speedScale : 0;

  const safeTime = Number.isFinite(timeSeconds) && timeSeconds > 0 ? timeSeconds : 0;
  const safeSpeed = Number.isFinite(speed) ? Math.max(0, speed) : 1;
  const rate = speedScale > 0 ? safeSpeed * speedScale : 1;
  const scaledTime = safeTime * rate;
  const totalDuration = frameCount * frameDuration;

  let normalizedPhase = 0;
  let frameIndex = 0;

  if (totalDuration > 0) {
    if (loop) {
      const cycleTime = scaledTime % totalDuration;
      normalizedPhase = cycleTime / totalDuration;
      frameIndex = Math.floor(normalizedPhase * frameCount);
      if (frameIndex >= frameCount) frameIndex = frameCount - 1;
    } else {
      normalizedPhase = Math.min(1, scaledTime / totalDuration);
      frameIndex = Math.min(frameCount - 1, Math.floor(scaledTime / frameDuration));
    }
  }

  const frame = frames[frameIndex];
  const result = out || { profile: resolvedName, frameIndex: 0, frame: 0, normalizedPhase: 0 };
  result.profile = resolvedName;
  result.frameIndex = frameIndex;
  result.frame = frame;
  result.normalizedPhase = normalizedPhase;
  return result;
}

/**
 * Selects the appropriate character animation profile name from movement state and speed.
 */
export function selectMovementAnimation(speed, sitting = false, driving = false) {
  if (driving) return 'drive';
  if (sitting) return 'sit';

  const absSpeed = Number.isFinite(speed) ? Math.abs(speed) : 0;
  const runMin = Number.isFinite(CHARACTER_ANIMATION_PROFILES.run?.minSpeed)
    ? CHARACTER_ANIMATION_PROFILES.run.minSpeed
    : 2.5;
  const walkMin = Number.isFinite(CHARACTER_ANIMATION_PROFILES.walk?.minSpeed)
    ? CHARACTER_ANIMATION_PROFILES.walk.minSpeed
    : 0.12;

  if (absSpeed >= runMin) return 'run';
  if (absSpeed >= walkMin) return 'walk';
  return 'idle';
}

/**
 * Bridges character lifecycle (spawn, movement, tile unload, despawn, dispose)
 * to the shared interaction engine so stale/unloaded characters are never interactive.
 */
export function createCharacterInteractionBridge(interactionEngine) {
  const characters = new Map();
  const tileIndex = new Map();
  let disposed = false;

  function detachFromTile(id, tileKey) {
    if (tileKey === null || tileKey === undefined) return;
    const bucket = tileIndex.get(tileKey);
    if (!bucket) return;
    bucket.delete(id);
    if (bucket.size === 0) tileIndex.delete(tileKey);
  }

  function attachToTile(id, tileKey) {
    if (tileKey === null || tileKey === undefined) return;
    let bucket = tileIndex.get(tileKey);
    if (!bucket) {
      bucket = new Set();
      tileIndex.set(tileKey, bucket);
    }
    bucket.add(id);
  }

  function registerCharacter(char) {
    if (disposed || !interactionEngine || !char) return false;
    if (typeof char.id !== 'string' && typeof char.id !== 'number') return false;
    const id = String(char.id);
    if (!id) return false;

    const existing = characters.get(id);
    if (existing) {
      detachFromTile(id, existing.tileKey);
    }

    const interactionId =
      typeof char.interactionId === 'string' && char.interactionId
        ? char.interactionId
        : DEFAULT_INTERACTION_ID;
    const x = Number.isFinite(char.x) ? Number(char.x) : 0;
    const y = Number.isFinite(char.y) ? Number(char.y) : null;
    const z = Number.isFinite(char.z) ? Number(char.z) : 0;
    const tileKey = char.tileKey !== undefined ? char.tileKey : null;

    const registered = interactionEngine.registerTarget({
      id,
      interactionId,
      x,
      y,
      z,
      getState: typeof char.getState === 'function' ? char.getState : null,
      active: char.active !== false,
      meta: char.meta ?? (tileKey !== null ? { tileKey } : null),
    });

    if (!registered) {
      if (existing) {
        characters.delete(id);
      }
      return false;
    }

    characters.set(id, { id, interactionId, x, y, z, tileKey });
    attachToTile(id, tileKey);
    return true;
  }

  function unregisterCharacter(id) {
    if (id === null || id === undefined) return false;
    const key = String(id);
    const record = characters.get(key);
    if (!record) return false;

    characters.delete(key);
    detachFromTile(key, record.tileKey);
    interactionEngine?.unregisterTarget?.(key);
    return true;
  }

  function updateCharacterPosition(id, x, y, z) {
    if (disposed || id === null || id === undefined) return false;
    const key = String(id);
    const record = characters.get(key);
    if (!record) return false;

    if (Number.isFinite(x)) record.x = Number(x);
    record.y = Number.isFinite(y) ? Number(y) : null;
    if (Number.isFinite(z)) record.z = Number(z);

    if (typeof interactionEngine?.updateTargetPosition === 'function') {
      return interactionEngine.updateTargetPosition(key, record.x, record.y, record.z);
    }
    return true;
  }

  function unloadTile(tileKey) {
    if (disposed || tileKey === null || tileKey === undefined) return 0;
    const bucket = tileIndex.get(tileKey);
    if (!bucket || bucket.size === 0) return 0;

    const ids = Array.from(bucket);
    let removed = 0;
    for (const id of ids) {
      if (unregisterCharacter(id)) removed++;
    }
    tileIndex.delete(tileKey);
    return removed;
  }

  function dispose() {
    if (disposed) return;
    const ids = Array.from(characters.keys());
    for (const id of ids) {
      interactionEngine?.unregisterTarget?.(id);
    }
    characters.clear();
    tileIndex.clear();
    disposed = true;
  }

  return {
    registerCharacter,
    unregisterCharacter,
    updateCharacterPosition,
    unloadTile,
    dispose,
  };
}
