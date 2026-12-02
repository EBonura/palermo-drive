import { clamp } from '../math.js';

// Road-plane contact against vehicle footprints. Position and velocity are
// projected onto the separating axis; vertical placement stays with the world.
const MAX_LEVEL_GAP = 2.6;
const sameLevel = (y, otherY) => Math.abs(y - otherY) <= MAX_LEVEL_GAP;
const project = (x, z, axisX, axisZ) => x * axisX + z * axisZ;

function projectedExtent(length, width, headingX, headingZ, axisX, axisZ) {
  return (length * Math.abs(project(headingX, headingZ, axisX, axisZ)) +
    width * Math.abs(project(headingZ, -headingX, axisX, axisZ))) / 2;
}

// Separate two oriented vehicle footprints in the road plane. The second
// vehicle stays parked. Keep any velocity that can slide along the contact.
export function resolveParkedContact(actor, length, width, parked, y) {
  const pose = parked.pose;
  if (!sameLevel(y, pose.y)) return false;
  const dx = actor.x - pose.x, dz = actor.z - pose.z;
  const reach = (length + width + parked.length + parked.width) / 2;
  if (!(Math.abs(dx) < reach && Math.abs(dz) < reach)) return false;

  const ax = Math.sin(actor.th), az = Math.cos(actor.th);
  const bx = Math.sin(pose.th), bz = Math.cos(pose.th);
  let push = Infinity, nx = 0, nz = 0;
  for (let i = 0; i < 4; i++) {
    const x = i === 0 ? ax : i === 1 ? az : i === 2 ? bx : bz;
    const z = i === 0 ? az : i === 1 ? -ax : i === 2 ? bz : -bx;
    const separation = project(dx, dz, x, z);
    const actorExtent = projectedExtent(length, width, ax, az, x, z);
    const parkedExtent = projectedExtent(parked.length, parked.width, bx, bz, x, z);
    const overlap = actorExtent + parkedExtent - Math.abs(separation);
    if (!(overlap > 0)) return false;
    if (overlap < push) {
      push = overlap;
      const direction = separation < 0 ? -1 : 1;
      nx = direction * x;
      nz = direction * z;
    }
  }
  actor.x += nx * (push + 0.001);
  actor.z += nz * (push + 0.001);
  const inward = project(actor.vx, actor.vz, nx, nz);
  if (inward < 0) {
    actor.vx -= inward * nx;
    actor.vz -= inward * nz;
  }
  return true;
}

// Two-dimensional pedestrian capsule against vehicle footprints. Coordinates
// are metres; the player's vertical placement is handled by the world terrain.
// The cap limits depenetration from a vehicle that has just driven into a player.
export const FOOT_RADIUS = 0.3;
export const FOOT_MAX_PUSH = 0.18;

// Sample the short vehicle step in relative space, including its steering.
// The caller only invokes this for a nearby pedestrian on the same road level.
export function footBlocksVehicleStep(p, v, x, z, heading) {
  const { L, W } = v.ty;
  const radius = Number.isFinite(p?.footprintRadius) && p.footprintRadius > 0 ? p.footprintRadius : FOOT_RADIUS;
  const dx = x - v.x, dz = z - v.z, turn = heading - v.h;
  const steps = Math.max(1, Math.ceil((Math.hypot(dx, dz) + Math.abs(turn) * L / 2) / radius));
  // An overlap already being resolved by the walking controller must not
  // stop a vehicle that is moving out of the player's space.
  if (footBox(p, v.x, v.z, v.h, L, W, radius, true)) return footBox(p, x, z, heading, L, W, radius, true);
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (footBox(p, v.x + dx * t, v.z + dz * t, v.h + turn * t, L, W, radius, true)) return true;
  }
  return false;
}

// Returns true on overlap. In query mode the point is left untouched; otherwise
// it is projected out along the nearest face or corner, allowing wall sliding.
export function footBox(p, x, z, heading, length, width, radius = FOOT_RADIUS, query = false, maxPush = FOOT_MAX_PUSH) {
  const sn = Math.sin(heading), cs = Math.cos(heading), dx = p.x - x, dz = p.z - z;
  const lx = project(dx, dz, cs, -sn), lz = project(dx, dz, sn, cs);
  const hx = Math.max(0, width * 0.5), hz = Math.max(0, length * 0.5);
  const qx = Math.max(-hx, Math.min(hx, lx)), qz = Math.max(-hz, Math.min(hz, lz));
  let nx = lx - qx, nz = lz - qz, d = Math.hypot(nx, nz), penetration;
  if (d > 1e-9) {
    if (d >= radius) return false;
    nx /= d; nz /= d; penetration = radius - d;
  } else {
    const sideX = hx - Math.abs(lx), sideZ = hz - Math.abs(lz);
    if (sideX < sideZ) { nx = lx < 0 ? -1 : 1; nz = 0; penetration = radius + sideX; }
    else { nx = 0; nz = lz < 0 ? -1 : 1; penetration = radius + sideZ; }
  }
  if (!query) { const push = Math.min(maxPush, penetration); p.x += (nx * cs + nz * sn) * push; p.z += (-nx * sn + nz * cs) * push; }
  return true;
}

// Traffic is already capped at 60 vehicles; a cheap broad-phase distance test
// avoids an OBB calculation for all but vehicles immediately around the actor.
export function collideFootTraffic(p, vehicles, radius = FOOT_RADIUS, query = false, getY = null, ignore = null) {
  let hit = false;
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i], ty = v.ty;
    if (v === ignore || v.dead || v.fly || !ty) continue;
    const reach = (ty.L + ty.W) * 0.5 + radius;
    if (Math.abs(p.x - v.x) > reach || Math.abs(p.z - v.z) > reach) continue;
    if (getY && Number.isFinite(p.footY)) {
      const y = getY(v);
      if (Number.isFinite(y) && !sameLevel(y, p.footY)) continue;
    }
    if (footBox(p, v.x, v.z, v.h || 0, ty.L, ty.W, radius, query)) {
      hit = true;
      if (query) return true;
      // Ask the NPC to brake without applying the car-vs-car impulse that can
      // fling the character or destroy the vehicle.
      v.stopT = Math.max(v.stopT || 0, 0.5);
    }
  }
  return hit;
}


// Both driving models use the same axle probes. Each supplies its level,
// roof clearance, vault calculation and impulse response.
export function createWallCollision({ car, T, walls2d, closestOnSeg, groundY, hooks }, {
  levelY, airborne, flightY = levelY, vault, respond, beforeBounds,
}) {
  let sin, cos, axle, cx, cz, px, pz, touched;
  function probe(segment) {
    if (segment.lv !== undefined) {
      if (Math.abs(levelY() - segment.lv) > MAX_LEVEL_GAP || airborne()) return;
    } else if (car.flying && flightY() > (segment.top !== undefined ? segment.top : groundY(
      (segment[0] + segment[2]) * 0.5, (segment[1] + segment[3]) * 0.5) + 4) - 1.2) return;
    const [qx, qz] = closestOnSeg(cx + px, cz + pz, segment);
    const dx = cx + px - qx, dz = cz + pz - qz, distance = Math.hypot(dx, dz);
    if (distance >= T.R) return;

    const outward = distance > 1e-4;
    let nx = outward ? dx / distance : 0, nz = outward ? dz / distance : 0;
    if (segment.fn && hooks.breakFence) {
      const speed = -(car.vx * nx + car.vz * nz);
      if (speed > 0 && hooks.breakFence(segment, speed, nx, nz, car)) return;
    }
    if (!outward) {
      const ex = segment[2] - segment[0], ez = segment[3] - segment[1];
      const length = Math.hypot(ex, ez) || 1;
      nx = -ez / length; nz = ex / length;
    }
    if (segment.jump && Math.hypot(car.vx, car.vz) > 11 && vault(dx, dz, distance, nx, nz)) return;

    const push = T.R - distance;
    px += nx * push; pz += nz * push;
    touched = true;
    respond(nx, nz, axle, sin, cos);
  }
  return function collide() {
    sin = Math.sin(car.th); cos = Math.cos(car.th);
    touched = false;
    for (let side = 1; side >= -1; side -= 2) {
      axle = T.AXLE * side;
      cx = car.x + sin * axle; cz = car.z + cos * axle;
      px = pz = 0;
      walls2d.query(cx - T.R, cz - T.R, cx + T.R, cz + T.R, probe);
      car.x += px; car.z += pz;
    }
    beforeBounds?.();
    const [x0, z0, x1, z1] = hooks.bounds;
    if (car.x < x0 || car.x > x1) { car.x = clamp(car.x, x0, x1); car.vx = 0; }
    if (car.z < z0 || car.z > z1) { car.z = clamp(car.z, z0, z1); car.vz = 0; }
    return touched;
  };
}
