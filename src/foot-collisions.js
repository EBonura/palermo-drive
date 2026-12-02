// Two-dimensional pedestrian capsule against vehicle footprints. Coordinates
// are metres; the player's vertical placement is handled by the world terrain.
// The cap limits depenetration from a vehicle that has just driven into a player.
import { PLAYER_CONTROLLER } from './player-controller.js';

export const FOOT_RADIUS = PLAYER_CONTROLLER.actor.colliderRadius;
export const FOOT_MAX_PUSH = PLAYER_CONTROLLER.collision.maxCorrection;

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
  const lx = dx * cs - dz * sn, lz = dx * sn + dz * cs;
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
      if (Number.isFinite(y) && Math.abs(y - p.footY) > 2.6) continue;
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
