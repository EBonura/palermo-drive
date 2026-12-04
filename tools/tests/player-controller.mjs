import assert from 'node:assert/strict';
import {
  advanceFootFall, advanceFootMotion, advanceFootVertical, createFootVertical, pedestrianPersonalSpacePush,
  PLAYER_CONTROLLER, resolveFootClimb, validatePlayerControllerProfile,
} from '../../src/player-controller.js';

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

// Vertical profile: declarative values, clamped to safe limits.
assert.equal(PLAYER_CONTROLLER.vertical.jumpSpeed, 5.2);
assert.equal(PLAYER_CONTROLLER.vertical.gravity, 14);
const wild = validatePlayerControllerProfile({ vertical: { jumpSpeed: 99, gravity: -3, coyoteTime: 5, jumpBuffer: -1 } });
assert.equal(wild.vertical.jumpSpeed, 9);
assert.equal(wild.vertical.gravity, 6);
assert.equal(wild.vertical.coyoteTime, 0.3);
assert.equal(wild.vertical.jumpBuffer, 0);

// Jump: same arc at any fixed step, a single jump per press, and no double jump in the air.
function jumpArc(step) {
  const v = createFootVertical();
  let peak = 0, airborne = 0, started = false;
  for (let t = 0; t < 1.6 - 1e-9; t += step) {
    const press = !started; started = true;
    const h = advanceFootVertical(v, press, true, step);
    peak = Math.max(peak, h);
    if (h > 0) airborne += step;
  }
  return { peak, airborne };
}
const arcFine = jumpArc(1 / 240), arcCoarse = jumpArc(1 / 60);
close(arcFine.peak, PLAYER_CONTROLLER.vertical.jumpSpeed ** 2 / (2 * PLAYER_CONTROLLER.vertical.gravity), 0.03);
close(arcFine.peak, arcCoarse.peak, 0.06);
close(arcFine.airborne, 2 * PLAYER_CONTROLLER.vertical.jumpSpeed / PLAYER_CONTROLLER.vertical.gravity, 0.05);

const air = createFootVertical();
advanceFootVertical(air, true, true, 1 / 60);
for (let i = 0; i < 6; i++) advanceFootVertical(air, false, false, 1 / 60);
const climbing = air.velocity;
advanceFootVertical(air, true, true, 1 / 60);
assert.ok(air.velocity < climbing, 'a second press in the air does not launch again');

// A press just before landing is remembered and jumps on touchdown.
const landing = createFootVertical();
advanceFootVertical(landing, true, true, 1 / 60);
let pressed = false;
for (let i = 0; i < 200 && !pressed; i++) {
  const h = advanceFootVertical(landing, false, false, 1 / 60);
  if (landing.velocity < 0 && h < 0.12) { advanceFootVertical(landing, true, true, 1 / 60); pressed = true; }
}
assert.ok(pressed, 'the descent was reached');
let relaunched = false;
for (let i = 0; i < 30; i++) { advanceFootVertical(landing, false, false, 1 / 60); if (landing.velocity > 4) relaunched = true; }
assert.ok(relaunched, 'a jump pressed shortly before landing is buffered');

// Walking off a ledge keeps the jump available for the coyote time only.
const ledge = createFootVertical();
advanceFootVertical(ledge, false, false, 1 / 60);
advanceFootFall(ledge, 1, 0, 1 / 60);
advanceFootVertical(ledge, true, false, 1 / 60);
assert.ok(ledge.velocity > 4, 'a jump just after leaving a ledge is allowed');
const late = createFootVertical();
advanceFootVertical(late, false, false, 1 / 60);
advanceFootFall(late, 1, 0, 1 / 60);
for (let i = 0; i < 12; i++) advanceFootVertical(late, false, false, 1 / 60);
advanceFootVertical(late, true, false, 1 / 60);
assert.ok(late.velocity <= 0, 'the coyote time runs out');

// Falling follows a drop with growing speed and takes a rise at once.
const fall = createFootVertical();
let floor = 3;
for (let i = 0; i < 20; i++) floor = advanceFootFall(fall, floor, 0, 1 / 60);
assert.ok(floor < 3 && floor > 0 && fall.fall > 0 && fall.fall <= PLAYER_CONTROLLER.vertical.maxFallSpeed, 'a drop is followed gradually');
assert.equal(advanceFootFall(fall, 0, 0.3, 1 / 60), 0.3);
assert.equal(fall.fall, 0, 'a rise stops the fall');

// Climbing: a kerb is stepped, a wall of rock slides the move along it instead of stopping dead.
const heightAt = (x, z, rock) => (x > 1 ? rock : 0);
const step = { x: 0, z: 0 };
resolveFootClimb(0.9, 0, 0.95, 0.05, 0, (x, z) => heightAt(x, z, 0.3), null, step);
assert.deepEqual(step, { x: 0.95, z: 0.05 }, 'a low kerb is taken as it is');
resolveFootClimb(0.95, 0, 1.1, 0.1, 0, (x, z) => heightAt(x, z, 3), null, step);
close(step.x, 0.95); close(step.z, 0.1);
resolveFootClimb(0.95, 0, 1.1, 0, 0, (x, z) => heightAt(x, z, 3), null, step);
assert.deepEqual(step, { x: 0.95, z: 0 }, 'a head-on move into the rock stops');
resolveFootClimb(0.95, 0, 1.1, 0.1, 0, (x, z) => heightAt(x, z, 3), (x, z) => z < 0.05, step);
close(step.x, 0.95); close(step.z, 0, 1e-9);

console.log('player controller profile, movement response, vertical motion, climbing, normalization, and fixed-step checks passed');
