import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const threeUrl = new URL('../build/node_modules/three/build/three.module.js', import.meta.url);
registerHooks({ resolve(specifier, context, next) {
  return next(specifier === 'three' ? threeUrl.href : specifier, context);
} });
const { getWheelieProfile, stepWheelie, WHEELIE_PROFILES } = await import('../../src/vehicles/two-wheel-dynamics.js');
const { TWO_WHEEL_MODELS } = await import('../../src/vehicles/two-wheel-builder.js');

const ids = Object.keys(TWO_WHEEL_MODELS);
assert.deepEqual(Object.keys(WHEELIE_PROFILES).sort(), [...ids, 'vespa', 'scooterone', 'motorino'].sort());
for (const id of ids) {
  const profile = getWheelieProfile(id);
  assert.ok(Array.isArray(profile.centerOfMass) && profile.centerOfMass.length === 3, `${id} has a model-space COM`);
  assert.ok(profile.maxAngle > 0 && profile.minSpeed < profile.maxSpeed, `${id} has bounded wheelie limits`);
}
assert.equal(getWheelieProfile('urban-e-scooter').enabled, false, 'e-scooter wheelie remains a JSON opt-in');
assert.ok(getWheelieProfile('sport-moto').maxAngle > getWheelieProfile('urban-scooter').maxAngle);

function simulate(id, step = 1 / 120, seconds = 2) {
  const profile = getWheelieProfile(id), state = { wheelie: 0 }, out = { angle: 0, landing: false, landingImpulse: 0, riderLean: 0 };
  const input = { speed: Math.min(profile.maxSpeed * 0.6, Math.max(profile.minSpeed + 1, 6)), throttle: 1, requested: true, braking: false, wet: false, airborne: false, steer: 0 };
  for (let t = 0; t < seconds - 1e-9; t += step) {
    stepWheelie(state, profile, input, Math.min(step, seconds - t), out);
    state.wheelie = out.angle;
  }
  return { profile, state, out, input };
}

const bike = simulate('mountain-bike'), scooter = simulate('urban-scooter'), sport = simulate('sport-moto');
assert.ok(bike.state.wheelie > 0.2 && bike.state.wheelie <= bike.profile.maxAngle, 'bike lifts progressively to its configured limit');
assert.ok(scooter.state.wheelie > 0.1 && scooter.state.wheelie <= scooter.profile.maxAngle, 'scooter has its own controlled lift');
assert.ok(sport.state.wheelie > bike.state.wheelie, 'sport motorcycle has a distinct response');

const fine = simulate('sport-moto', 1 / 120, 1.25).state.wheelie;
const coarse = simulate('sport-moto', 1 / 60, 1.25).state.wheelie;
assert.ok(Math.abs(fine - coarse) < 1e-4, 'wheelie response is timestep independent');

const state = { wheelie: 0.4 }, out = { angle: 0, landing: false, landingImpulse: 0, riderLean: 0 };
const profile = getWheelieProfile('mountain-bike');
stepWheelie(state, profile, { speed: 7, throttle: 1, requested: true, braking: false, wet: false, airborne: false, steer: 0 }, 1 / 120, out);
assert.ok(out.angle > 0 && out.angle <= profile.maxAngle && Math.abs(out.angle - 0.4) < 0.1, 'lifting changes are gradual and bounded');
stepWheelie({ wheelie: 0.3 }, profile, { speed: 7, throttle: 1, requested: false, braking: true, wet: false, airborne: false, steer: 0 }, 1 / 120, out);
assert.ok(out.angle < 0.3, 'braking lowers the front smoothly');
stepWheelie({ wheelie: 0.2 }, getWheelieProfile('urban-e-scooter'), { speed: 6, throttle: 1, requested: true, braking: false, wet: false, airborne: false, steer: 0 }, 1 / 120, out);
assert.ok(out.angle < 0.2, 'disabled models settle without a wheelie');

console.log('two-wheel wheelie profiles, shared response, limits, and fixed-step behavior passed');
