// A vehicle its driver has got out of at speed (the owner, 10 Dec 2026: "when you scinni and are driving fast, you should just scendere and the vehicle keeps going until it stops").
// The player's own `car` becomes the walker, so the empty vehicle is carried by a copy of it (the ghost): the same sphere model (src/player/vehicle-sphere.js, its own instance) rolls it
// on with the speed it had, no throttle, no brake and the wheel as it was, over the walls, kerbs, ramps and decks like the driven one, while the drag, the road and the slope slow it.
// src/main.js (stepCoast) lets the ghost knock into traffic, people, props and the other left vehicles as the driven one does, and the pose it keeps in sync is the parked pose
// (src/player/vehicle.js parkAt), so the vehicle is a parked one the whole time and the moment it has stopped: the walker can get back in.
import { createSphere } from './vehicle-sphere.js';
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

export const COAST_V = 3;   // m/s: from this speed a driver who gets out leaves the vehicle rolling; slower than this it stands where it is
const STOP_V = 0.25, MAX_T = 40, BIKE_DRAG = 6.5, BIKE_FALL_T = 0.45;

export function createCoast({ car, T, deps, hooks, groundY, ss }) {   // deps: what createSphere is given but the car, the tune and the hooks; ss: the game's speed scale
  // the ghost's hooks: the world's (levels, bounds, fences that break) but not the ones that belong to the driven vehicle (the trams and fence clock, falls, the landfill pit)
  const ghostHooks = Object.create(hooks); ghostHooks.tick = null; ghostHooks.fall = null; ghostHooks.plunge = null;
  let ghost = null, sph = null, pose = null, t = 0, lean = 0, tune = null, Tc = T;
  const api = {
    get active() { return !!ghost; },
    get ghost() { return ghost; },
    get pose() { return pose; },
    get speed() { return ghost ? Math.hypot(ghost.vx, ghost.vz) : 0; },
    // before the car is given to the walker: copy the vehicle as it is now (speed, heading, wheel, height) and its sphere
    snapshot(tuneArgs, sphereState) {
      ghost = { ...car, sIn: 0, thr: 0, nosOn: false, nosAmt: 0, braking: false, hb: false, drift: 0, dLatch: 0, onFoot: false };
      Tc = { ...T };
      sph = createSphere({ ...deps, car: ghost, T: Tc, hooks: ghostHooks, onHit: null, onLand: null });
      tune = tuneArgs; if (tune) sph.tune(...tune);
      Object.assign(sph.state, sphereState);
      pose = null; t = 0; lean = 0;
      return ghost;
    },
    // after the parked pose is made: from now on it is the ghost's
    bind(p) {
      pose = p; p.coast = true; p.exit = null;
      p.vf = ghost.vf; p.pitch = ghost.pitch; p.roll = ghost.roll; p.lean = 0; p.steer = ghost.steer;
    },
    stop() {
      if (pose) { pose.coast = false; pose.vf = 0; pose.pitch = pose.roll = pose.lean = 0; }
      ghost = sph = pose = null;
    },
    // one fixed step of the rolling vehicle, before the collisions with traffic, people and props; false once it has stopped
    step(dt) {
      if (!ghost) return false;
      t += dt;
      const sn = Math.sin(ghost.th), cs = Math.cos(ghost.th), S = sph.state;
      let vf = ghost.vx * sn + ghost.vz * cs;
      const vl = ghost.vx * cs - ghost.vz * sn, wet = ghost.wet || 0;
      const slope = (sph.floorAt(ghost.x + sn * 1.2, ghost.z + cs * 1.2, S.y) - sph.floorAt(ghost.x - sn * 1.2, ghost.z - cs * 1.2, S.y)) / 2.4;
      vf -= 9.81 * slope * dt;
      // no throttle and no brake: what slows it is what slows a driven one with its foot off (vehicle.js coast); a two-wheeler with nobody on it falls over and slides to a stop
      let drag = S.air ? 0.25 + 0.5 * Tc.drag * vf * vf : 1.1 * ss + Tc.roll + Tc.drag * vf * vf + wet * 0.55;
      if (Tc.bike && !S.air) drag += BIKE_DRAG * clamp(t / BIKE_FALL_T, 0, 1);
      const resist = drag * dt;
      vf = Math.abs(vf) <= resist ? 0 : vf - Math.sign(vf) * resist;
      ghost.vx = sn * vf + cs * vl; ghost.vz = cs * vf - sn * vl;
      ghost.sIn = 0; ghost.thr = 0;
      sph.step(dt, { hb: false, d: 0, against: false });
      return true;
    },
    // after the collisions: the parked pose follows the ghost; false (and the vehicle is parked for good) when it has stopped
    sync(dt, ashore = true) {
      if (!ghost || !pose) return false;
      const sn = Math.sin(ghost.th), cs = Math.cos(ghost.th), S = sph.state;
      ghost.vf = ghost.vx * sn + ghost.vz * cs;
      pose.x = ghost.x; pose.z = ghost.z; pose.th = ghost.th; pose.y = S.y + (ghost.hop || 0); pose.deck = ghost.deck || 0;
      pose.vf = ghost.vf;
      const k = Math.min(1, 7 * dt);
      pose.pitch += (-Math.atan(S.slopeF) - pose.pitch) * k; pose.roll += (Math.atan(S.side) - pose.roll) * k;
      if (Tc.bike) { lean = Math.min(1, lean + dt / BIKE_FALL_T); pose.lean = lean; }
      const v = Math.hypot(ghost.vx, ghost.vz);
      if ((v < STOP_V && !S.air) || t > MAX_T || !ashore) { api.stop(); return false; }
      return true;
    },
  };
  return api;
}
