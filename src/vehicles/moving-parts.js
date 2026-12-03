import MOVING_PART_PROFILES from '../../assets/vehicles/moving-parts.json' with { type: 'json' };

export { MOVING_PART_PROFILES };

const DEFAULT_ACKERMANN = MOVING_PART_PROFILES.steering.ackermann;
const DEFAULT_BLINK_HZ = MOVING_PART_PROFILES.lighting.blinkHz;
const LIGHT_MODES = MOVING_PART_PROFILES.lighting.modes;

const TAU = Math.PI * 2;

export function advanceWheelSpin(angle, distance, radius) {
  return (((angle || 0) + distance / radius + Math.PI) % TAU + TAU) % TAU - Math.PI;
}

function clamp01(value) {
  return value <= 0 ? 0 : value >= 1 ? 1 : value;
}

function smoothstep(t) {
  const u = clamp01(t);
  return u * u * (3 - 2 * u);
}

/**
 * Computes Ackermann inner/outer front wheel steering angles (radians).
 * Positive steer turns left (+x in local frame: left wheel is inner, sharper).
 * Negative steer turns right (-x in local frame: right wheel is inner, sharper).
 */
export function computeAckermannAngles(
  steer,
  wheelbase = DEFAULT_ACKERMANN.wheelbase,
  trackWidth = DEFAULT_ACKERMANN.trackWidth,
) {
  if (!Number.isFinite(steer) || Math.abs(steer) < 1e-4) {
    return { left: 0, right: 0 };
  }
  const sign = Math.sign(steer);
  const absSteer = Math.min(Math.abs(steer), Math.PI * 0.49);
  const turnRadius = wheelbase / Math.tan(absSteer);
  const halfTrack = trackWidth * 0.5;
  const innerRadius = Math.max(0.1, turnRadius - halfTrack);
  const outerRadius = turnRadius + halfTrack;
  const inner = sign * Math.atan2(wheelbase, innerRadius);
  const outer = sign * Math.atan2(wheelbase, outerRadius);
  return sign > 0 ? { left: inner, right: outer } : { left: outer, right: inner };
}

/**
 * Manages hinged and sliding vehicle moving parts with smoothstep interpolation,
 * mid-animation reversal, and frame-rate independent stepping.
 */
export function createMovingPartsController(partDefs = MOVING_PART_PROFILES.car) {
  const parts = new Map();
  let disposed = false;

  const entries = Array.isArray(partDefs)
    ? partDefs.map(def => [def.id, def])
    : Object.entries(partDefs || {});

  for (const [key, def] of entries) {
    if (!def) continue;
    const id = def.id || key;
    const mechanism = def.mechanism === 'sliding' ? 'sliding' : 'hinged';
    const axis = def.axis || (mechanism === 'sliding' ? 'z' : 'y');
    const openDuration = Math.max(1e-4, Number(def.openDuration) || 0.45);
    const closeDuration = Math.max(1e-4, Number(def.closeDuration) || 0.38);
    const maxDelta = mechanism === 'sliding' ? (Number(def.maxOffset) || 0) : (Number(def.maxAngle) || 0);
    parts.set(id, {
      id,
      def,
      mechanism,
      axis,
      maxDelta,
      openDuration,
      closeDuration,
      state: 'closed',
      rawProgress: 0,
      object3D: null,
      baseValue: 0,
    });
  }

  function applyTransform(part) {
    if (!part.object3D) return;
    const eased = smoothstep(part.rawProgress);
    const value = part.baseValue + part.maxDelta * eased;
    if (part.mechanism === 'sliding') {
      if (part.object3D.position) part.object3D.position[part.axis] = value;
    } else if (part.object3D.rotation) {
      part.object3D.rotation[part.axis] = value;
    }
  }

  function bind(id, object3D) {
    if (disposed) return false;
    const part = parts.get(id);
    if (!part) return false;
    part.object3D = object3D || null;
    if (part.object3D) {
      const target = part.mechanism === 'sliding' ? part.object3D.position : part.object3D.rotation;
      part.baseValue = target ? (Number(target[part.axis]) || 0) : 0;
      applyTransform(part);
    } else {
      part.baseValue = 0;
    }
    return true;
  }

  function setTarget(id, shouldOpen) {
    if (disposed) return null;
    const part = parts.get(id);
    if (!part) return null;
    if (shouldOpen) {
      if (part.rawProgress >= 1) {
        part.rawProgress = 1;
        part.state = 'open';
      } else {
        part.state = 'opening';
      }
    } else if (part.rawProgress <= 0) {
      part.rawProgress = 0;
      part.state = 'closed';
    } else {
      part.state = 'closing';
    }
    return part.state;
  }

  function open(id) {
    return setTarget(id, true);
  }

  function close(id) {
    return setTarget(id, false);
  }

  function toggle(id) {
    if (disposed) return null;
    const part = parts.get(id);
    if (!part) return null;
    const isOpenOrOpening = part.state === 'open' || part.state === 'opening';
    return setTarget(id, !isOpenOrOpening);
  }

  function step(dt) {
    if (disposed || !Number.isFinite(dt) || dt <= 0) return false;
    let anyUpdated = false;
    for (const part of parts.values()) {
      if (part.state === 'opening') {
        part.rawProgress = Math.min(1, part.rawProgress + dt / part.openDuration);
        if (part.rawProgress >= 1) {
          part.rawProgress = 1;
          part.state = 'open';
        }
        applyTransform(part);
        anyUpdated = true;
      } else if (part.state === 'closing') {
        part.rawProgress = Math.max(0, part.rawProgress - dt / part.closeDuration);
        if (part.rawProgress <= 0) {
          part.rawProgress = 0;
          part.state = 'closed';
        }
        applyTransform(part);
        anyUpdated = true;
      }
    }
    return anyUpdated;
  }

  function getState(id) {
    const part = parts.get(id);
    return part ? part.state : null;
  }

  function getProgress(id) {
    const part = parts.get(id);
    return part ? smoothstep(part.rawProgress) : 0;
  }

  function getObject(id) {
    return parts.get(id)?.object3D || null;
  }

  function isAnyAnimating() {
    if (disposed) return false;
    for (const part of parts.values()) {
      if (part.state === 'opening' || part.state === 'closing') return true;
    }
    return false;
  }

  function dispose() {
    disposed = true;
    for (const part of parts.values()) {
      part.object3D = null;
      part.baseValue = 0;
      part.rawProgress = 0;
      part.state = 'closed';
    }
  }

  return {
    bind,
    open,
    close,
    toggle,
    setTarget,
    step,
    getState,
    getProgress,
    getObject,
    isAnyAnimating,
    dispose,
  };
}

/**
 * Manages vehicle headlight mode (off / low / high), turn indicators,
 * hazard lights, and synchronized blink phase.
 */
export function createVehicleLightingController(blinkHz = DEFAULT_BLINK_HZ) {
  let lightsMode = 0;
  let leftIndicator = false;
  let rightIndicator = false;
  let hazard = false;

  function normalizeMode(mode) {
    if (typeof mode === 'string') {
      const idx = LIGHT_MODES.indexOf(mode);
      return idx >= 0 ? idx : 0;
    }
    const n = Math.trunc(Number(mode) || 0);
    return n <= 0 ? 0 : n >= 2 ? 2 : n;
  }

  function setLightsMode(mode) {
    lightsMode = normalizeMode(mode);
    return lightsMode;
  }

  function cycleLights() {
    lightsMode = (lightsMode + 1) % 3;
    return lightsMode;
  }

  function toggleIndicator(side) {
    if (side === 'left') {
      leftIndicator = !leftIndicator;
      if (leftIndicator) rightIndicator = false;
      return leftIndicator;
    }
    if (side === 'right') {
      rightIndicator = !rightIndicator;
      if (rightIndicator) leftIndicator = false;
      return rightIndicator;
    }
    return false;
  }

  function toggleHazard() {
    hazard = !hazard;
    return hazard;
  }

  function isBlinkOn(timeSeconds = 0) {
    const t = Number.isFinite(timeSeconds) ? timeSeconds : 0;
    const phase = ((t * blinkHz) % 1 + 1) % 1;
    return phase < 0.5;
  }

  function getState(timeSeconds = 0, { braking = false, reversing = false, ambientNight = false } = {}) {
    const effectiveMode = lightsMode > 0 ? lightsMode : (ambientNight ? 1 : 0);
    const blinkOn = isBlinkOn(timeSeconds);
    return {
      lightsMode,
      lightsModeName: LIGHT_MODES[lightsMode] || 'off',
      effectiveLightsMode: effectiveMode,
      headlights: effectiveMode > 0,
      lowBeam: effectiveMode >= 1,
      highBeam: effectiveMode >= 2,
      tailLights: effectiveMode > 0,
      brakeLights: Boolean(braking),
      reverseLights: Boolean(reversing),
      blinkOn,
      leftIndicator,
      rightIndicator,
      hazard,
      leftBlinker: blinkOn && (hazard || leftIndicator),
      rightBlinker: blinkOn && (hazard || rightIndicator),
    };
  }

  return {
    get lightsMode() { return lightsMode; },
    get leftIndicator() { return leftIndicator; },
    get rightIndicator() { return rightIndicator; },
    get hazard() { return hazard; },
    cycleLights,
    setLightsMode,
    toggleIndicator,
    toggleHazard,
    isBlinkOn,
    getState,
  };
}
