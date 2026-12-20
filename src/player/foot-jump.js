import { crestAt } from '../walls/clearance.js';

export const FOOT_GRAVITY = 14;
export const NORMAL_JUMP = 5.2;
const VAULT_LIMIT = 1.60;

// One short probe on take-off, never in the walking loop. A walker pressed
// against a muretto has zero velocity, so use the requested movement. The
// wall still blocks every substep until the feet actually clear its crest.
export function footTakeoff(walls, x, z, floor, heading, speed) {
  const reach = Math.max(.55, Math.min(6, Math.abs(speed) * .55 + .28));
  const sign = speed < 0 ? -1 : 1;
  const dx = Math.sin(heading) * sign, dz = Math.cos(heading) * sign;
  const endX = x + dx * reach, endZ = z + dz * reach;
  let nearest = Infinity, height = 0;
  walls.query(Math.min(x,endX), Math.min(z,endZ), Math.max(x,endX), Math.max(z,endZ), s => {
    if (s.lv !== undefined && Math.abs(floor - s.lv) > 2.6) return;
    const ax = s[0]-x, az = s[1]-z, sx = s[2]-s[0], sz = s[3]-s[1];
    const cross = dx*sz - dz*sx;
    if (Math.abs(cross) < 1e-8) return;
    const d = (ax*sz - az*sx)/cross, u = (ax*dz - az*dx)/cross;
    if (d < 0 || d > reach || d > nearest || u < 0 || u > 1) return;
    const h = s.crest === undefined ? s.h || Infinity : crestAt(s,x+d*dx,z+d*dz)-floor;
    // At a joint, respect the higher post regardless of tile load order.
    height = d === nearest ? Math.max(height,h) : h;
    nearest = d;
  });
  if (!(height > 0 && height <= VAULT_LIMIT + 1e-5)) return NORMAL_JUMP;
  // Leave room for the whole walking capsule to cross at the apex. Avoid
  // giving the full vault height to a kerb or an ordinary open-road jump.
  return Math.max(NORMAL_JUMP, Math.sqrt(2 * FOOT_GRAVITY * (height + .18)));
}
