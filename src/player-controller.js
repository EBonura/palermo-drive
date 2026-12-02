import PROFILE from '../assets/characters/player-controller.json' with { type: 'json' };

const LIMITS = {
  actor: { width: [0.3, 1.2], height: [1, 2.4], massKg: [25, 180], colliderRadius: [0.16, 0.6] },
  movement: {
    walkSpeed: [0.5, 4], runSpeed: [2, 9], sprintSpeed: [3, 12],
    acceleration: [1, 30], deceleration: [1, 35], turnRate: [1, 18],
    maxStepHeight: [0.12, 0.8], maxSlope: [0.1, 1.5],
  },
  camera: {
    distance: [2, 8], minDistance: [1.5, 5], maxDistance: [3, 10],
    height: [1.3, 4], eyeHeight: [0.8, 1.8], lookAhead: [1, 12],
    minPitch: [-0.8, -0.05], maxPitch: [0.1, 1.2], pitchSensitivity: [0.001, 0.02],
    mouseSensitivity: [0.001, 0.02], keyboardYawSensitivity: [0.5, 6], gamepadYawSensitivity: [0.5, 6],
    gamepadPitchSensitivity: [0.3, 4], wheelZoomStep: [0.05, 1], transitionRate: [1, 20],
  },
  interaction: { distance: [0.7, 3.5], personalSpace: [0.4, 1.5] },
  collision: { maxCorrection: [0.02, 0.25], maxObjectImpulse: [0, 2] },
  animation: { walkRate: [0.2, 4], runRate: [0.5, 6], sprintRate: [0.5, 8], transitionRate: [1, 20] },
};

const FALLBACK = {
  actor: { width: 0.62, height: 1.72, massKg: 68, colliderRadius: 0.28 },
  movement: { walkSpeed: 2.1, runSpeed: 7.2, sprintSpeed: 9.4, acceleration: 11, deceleration: 13, turnRate: 8.5, maxStepHeight: 0.65, maxSlope: 0.85 },
  camera: { distance: 4.2, minDistance: 2.5, maxDistance: 6.2, height: 2.15, eyeHeight: 1.12, lookAhead: 5.5, minPitch: -0.32, maxPitch: 0.68, pitchSensitivity: 0.004, mouseSensitivity: 0.006, keyboardYawSensitivity: 2.4, gamepadYawSensitivity: 2.7, gamepadPitchSensitivity: 1.5, wheelZoomStep: 0.32, transitionRate: 6 },
  interaction: { distance: 1.65, personalSpace: 0.78 },
  collision: { maxCorrection: 0.12, maxObjectImpulse: 0 },
  animation: { walkRate: 1.4, runRate: 2.2, sprintRate: 2.8, transitionRate: 8 },
};

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

export function validatePlayerControllerProfile(input) {
  const result = {};
  for (const [section, fields] of Object.entries(LIMITS)) {
    result[section] = {};
    for (const [key, [lo, hi]] of Object.entries(fields)) {
      const value = input?.[section]?.[key];
      const fallback = FALLBACK[section][key];
      result[section][key] = clamp(Number.isFinite(value) ? value : fallback, lo, hi);
    }
  }
  result.movement.runSpeed = Math.max(result.movement.walkSpeed, result.movement.runSpeed);
  result.movement.sprintSpeed = Math.max(result.movement.runSpeed, result.movement.sprintSpeed);
  result.camera.minDistance = Math.min(result.camera.minDistance, result.camera.distance);
  result.camera.maxDistance = Math.max(result.camera.maxDistance, result.camera.distance);
  result.camera.maxPitch = Math.max(result.camera.minPitch, result.camera.maxPitch);
  for (const section of Object.values(result)) Object.freeze(section);
  return Object.freeze(result);
}

export const PLAYER_CONTROLLER = validatePlayerControllerProfile(PROFILE);

const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));

// Exponential response keeps this movement stable when fixed-step sizes change.
export function advanceFootMotion(state, forward, strafe, run, sprint, viewHeading, dt, out) {
  const cfg = PLAYER_CONTROLLER.movement;
  const currentHeading = Number.isFinite(state.th) ? state.th : Number.isFinite(state.heading) ? state.heading : 0;
  let f = clamp(Number.isFinite(forward) ? forward : 0, -1, 1);
  let s = clamp(Number.isFinite(strafe) ? strafe : 0, -1, 1);
  const inputLength = Math.hypot(f, s);
  if (inputLength > 1) { f /= inputLength; s /= inputLength; }
  const active = inputLength > 1e-4;
  const speed = active ? sprint ? cfg.sprintSpeed : run ? cfg.runSpeed : cfg.walkSpeed : 0;
  const tx = (Math.sin(viewHeading) * f + Math.cos(viewHeading) * s) * speed;
  const tz = (Math.cos(viewHeading) * f - Math.sin(viewHeading) * s) * speed;
  const currentSpeed = Math.hypot(state.vx, state.vz);
  const response = speed > currentSpeed + 0.01 ? cfg.acceleration : cfg.deceleration;
  const blend = 1 - Math.exp(-response * Math.max(0, dt));
  out.vx = state.vx + (tx - state.vx) * blend;
  out.vz = state.vz + (tz - state.vz) * blend;
  out.heading = currentHeading;
  if (active) {
    const target = Math.atan2(tx, tz), delta = wrap(target - currentHeading);
    out.heading = currentHeading + clamp(delta, -cfg.turnRate * dt, cfg.turnRate * dt);
  }
  return out;
}

export function pedestrianPersonalSpacePush(distance, dt) {
  const space = PLAYER_CONTROLLER.interaction.personalSpace;
  if (!Number.isFinite(distance) || distance >= space || distance <= 1e-4) return 0;
  const urgency = distance < 0.48 ? 2.2 : 1.5;
  const step = Math.max(0, dt);
  return Math.min(0.7 * step, (space - distance) * urgency * step);
}
