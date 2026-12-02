import WHEELIE_SOURCE from '../../assets/vehicles/wheelie-profiles.json' with { type: 'json' };

const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));
const LIMITS = {
  minSpeed: [0, 60], maxSpeed: [1, 70], minThrottle: [0, 1], maxAngle: [0, 0.9],
  liftRate: [0.1, 12], lowerRate: [0.1, 16], sensitivity: [0.1, 2], stability: [0.1, 1],
  massKg: [5, 350], referenceMassKg: [5, 350], autoLift: [0, 0.4],
  landingDamping: [0, 1], landingBounce: [0, 2], riderLean: [0, 1], steeringInfluence: [0, 1], wheelbase: [0.5, 3],
};

function validateProfile(id, input) {
  const result = { enabled: input?.enabled === true };
  for (const [key, [min, max]] of Object.entries(LIMITS)) {
    const value = input?.[key];
    result[key] = clamp(Number.isFinite(value) ? value : key === 'maxSpeed' ? 20 : key === 'massKg' || key === 'referenceMassKg' ? 60 : 0, min, max);
  }
  const center = input?.centerOfMass;
  result.centerOfMass = Array.isArray(center) && center.length === 3
    ? [clamp(Number(center[0]) || 0, -0.3, 0.3), clamp(Number(center[1]) || 0.55, 0.2, 1.2), clamp(Number(center[2]) || 0, -1, 1)]
    : [0, 0.55, 0];
  result.maxSpeed = Math.max(result.minSpeed, result.maxSpeed);
  return Object.freeze(result);
}

export const WHEELIE_PROFILES = Object.freeze(Object.fromEntries(
  Object.entries(WHEELIE_SOURCE).map(([id, profile]) => [id, validateProfile(id, profile)]),
));

export function getWheelieProfile(modelId) {
  return WHEELIE_PROFILES[modelId] || WHEELIE_PROFILES.motorino;
}

export function stepWheelie(state, profile, input, dt, out) {
  const speed = Number.isFinite(input.speed) ? Math.abs(input.speed) : 0;
  const throttle = clamp(Number.isFinite(input.throttle) ? input.throttle : 0, 0, 1);
  const steer = clamp(Number.isFinite(input.steer) ? input.steer : 0, -1, 1);
  const allowed = profile.enabled && speed >= profile.minSpeed && speed <= profile.maxSpeed &&
    throttle >= profile.minThrottle && !input.braking && !input.wet && !input.airborne;
  let target = 0;
  if (allowed && input.requested) {
    const throttleRatio = clamp((throttle - profile.minThrottle) / Math.max(0.01, 1 - profile.minThrottle), 0, 1);
    const steering = Math.max(0.35, 1 - Math.abs(steer) * profile.steeringInfluence);
    const mass = clamp(Math.sqrt(profile.referenceMassKg / profile.massKg), 0.65, 1.35);
    const com = profile.centerOfMass;
    const center = clamp(1 + (com[1] - 0.55) * 0.8 - Math.abs(com[2]) * 0.12 - Math.abs(com[0]) * 0.2, 0.7, 1.3);
    target = Math.min(profile.maxAngle, profile.maxAngle * profile.sensitivity * (0.25 + 0.75 * throttleRatio) * steering * mass * center);
  } else if (allowed && profile.autoLift > 0) {
    target = profile.maxAngle * profile.autoLift * throttle;
  }
  const current = Number.isFinite(state.wheelie) ? Math.max(0, state.wheelie) : 0;
  const rate = target > current ? profile.liftRate * profile.stability : profile.lowerRate;
  const angle = current + (target - current) * (1 - Math.exp(-rate * Math.max(0, dt)));
  out.angle = clamp(angle, 0, profile.maxAngle);
  out.landing = current > 0.08 && out.angle <= 0.08 && !input.requested;
  out.landingImpulse = out.landing ? Math.min(2, current * profile.landingDamping + profile.landingBounce * current) : 0;
  out.riderLean = out.angle * profile.riderLean;
  return out;
}
