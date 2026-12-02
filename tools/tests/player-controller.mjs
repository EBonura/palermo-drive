import assert from 'node:assert/strict';
import { advanceFootMotion, pedestrianPersonalSpacePush, PLAYER_CONTROLLER, validatePlayerControllerProfile } from '../../src/player-controller.js';

const close = (a, b, eps = 1e-8) => assert.ok(Math.abs(a - b) <= eps, `${a} differs from ${b}`);
function simulate({ forward = 0, strafe = 0, run = false, sprint = false, seconds = 1, step = 1 / 120 } = {}) {
  const state = { vx: 0, vz: 0, heading: 0 }, out = { vx: 0, vz: 0, heading: 0 };
  for (let elapsed = 0; elapsed < seconds - 1e-9; elapsed += step) {
    const dt = Math.min(step, seconds - elapsed);
    advanceFootMotion(state, forward, strafe, run, sprint, 0, dt, out);
    state.vx = out.vx; state.vz = out.vz; state.heading = out.heading;
  }
  return state;
}

assert.equal(PLAYER_CONTROLLER.movement.runSpeed, 7.2);
assert.equal(PLAYER_CONTROLLER.movement.sprintSpeed, 9.4);
assert.equal(PLAYER_CONTROLLER.actor.massKg, 68);

const invalid = validatePlayerControllerProfile({
  actor: { height: 50 },
  movement: { walkSpeed: 99, runSpeed: -4, sprintSpeed: 0 },
  camera: { distance: 1, minDistance: 7, maxDistance: 2, minPitch: 0.8, maxPitch: -0.9 },
});
assert.equal(invalid.actor.height, 2.4, 'out-of-range values clamp to safe limits');
assert.equal(invalid.movement.walkSpeed, 4);
assert.ok(invalid.movement.runSpeed >= invalid.movement.walkSpeed);
assert.ok(invalid.movement.sprintSpeed >= invalid.movement.runSpeed);
assert.ok(invalid.camera.minDistance <= invalid.camera.distance);
assert.ok(invalid.camera.maxDistance >= invalid.camera.distance);
assert.ok(invalid.camera.maxPitch >= invalid.camera.minPitch);

const walking = simulate({ forward: 1 });
const diagonal = simulate({ forward: 1, strafe: 1 });
close(Math.hypot(walking.vx, walking.vz), PLAYER_CONTROLLER.movement.walkSpeed, 0.01);
close(Math.hypot(diagonal.vx, diagonal.vz), Math.hypot(walking.vx, walking.vz), 0.01);

const running = simulate({ forward: 1, run: true });
const sprinting = simulate({ forward: 1, run: true, sprint: true });
close(Math.hypot(running.vx, running.vz), PLAYER_CONTROLLER.movement.runSpeed, 0.01);
close(Math.hypot(sprinting.vx, sprinting.vz), PLAYER_CONTROLLER.movement.sprintSpeed, 0.01);
assert.ok(PLAYER_CONTROLLER.movement.runSpeed > 6.2, 'run is faster than the previous 6.2 m/s cap');

const fine = simulate({ forward: 1, run: true, sprint: true, seconds: 0.7, step: 1 / 120 });
const doubled = simulate({ forward: 1, run: true, sprint: true, seconds: 0.7, step: 1 / 60 });
close(fine.vx, doubled.vx, 1e-4);
close(fine.vz, doubled.vz, 1e-4);

const stopped = { vx: running.vx, vz: running.vz, heading: running.heading }, out = { vx: 0, vz: 0, heading: 0 };
for (let i = 0; i < 240; i++) {
  advanceFootMotion(stopped, 0, 0, false, false, 0, 1 / 120, out);
  stopped.vx = out.vx; stopped.vz = out.vz;
}
assert.ok(Math.hypot(stopped.vx, stopped.vz) < 0.01, 'no-input decelerates to rest');

const turn = { vx: 0, vz: 0, heading: 0 };
advanceFootMotion(turn, 0, 1, false, false, 0, 1 / 120, out);
assert.ok(out.heading > 0 && out.heading < Math.PI / 2, 'facing turns smoothly toward lateral movement');
advanceFootMotion({ vx: 0, vz: 0, th: 1 }, 1, 0, false, false, 0, 1 / 120, out);
assert.ok(Number.isFinite(out.heading) && out.heading > 0, 'accepts the live vehicle proxy heading field');

assert.equal(pedestrianPersonalSpacePush(PLAYER_CONTROLLER.interaction.personalSpace + 0.1, 1 / 120), 0);
assert.equal(pedestrianPersonalSpacePush(0, 1 / 120), 0);
assert.ok(pedestrianPersonalSpacePush(0.7, 1 / 120) < 0.002, 'ordinary proximity produces only a gentle sidestep');
assert.ok(pedestrianPersonalSpacePush(0.3, 1 / 120) < 0.01, 'near-collision response remains bounded');

console.log('player controller profile, movement response, normalization, and fixed-step checks passed');
