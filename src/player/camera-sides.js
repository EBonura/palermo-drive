import { crestAt } from '../walls/clearance.js';
// The centre ray can clear a parallel facade while a balcony fills half
// the phone view. Measure the signed lateral gap near the lens, easing
// through the ends of a block. Ignore deck barriers and low garden walls.
export function facadeOffset(s, p, f, clearance) {
  if (!(s.top > p.y + 0.5) || s.lv !== undefined || s.h || s.rampGate) return 0;
  const x = s[0] - p.x, z = s[1] - p.z;
  const dx = s[2] - s[0], dz = s[3] - s[1];
  const along = dx * f.x + dz * f.z, cross = dz * f.x - dx * f.z;
  if (Math.abs(along) < 1 || Math.abs(cross) >= Math.abs(along) * 0.5) return 0;
  const a = x * f.x + z * f.z, b = a + along;
  const past = Math.max(0, Math.min(a, b) - 2, -Math.max(a, b));
  if (past >= 4) return 0;
  const slope = cross / along;
  const side = z * f.x - x * f.z + (1 - a) * slope;
  const need = clearance - Math.abs(side);
  if (need <= 0 || (s.profile && crestAt(s,p.x,p.z) + 1.5 <= p.y + .5)) return 0;
  const parallel = Math.min(1, 2 - 4 * Math.abs(slope));
  return -Math.sign(side) * Math.min(2.25, need) * parallel * (1 - past / 4);
}
