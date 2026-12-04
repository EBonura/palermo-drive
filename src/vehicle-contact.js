// Separate two oriented vehicle footprints in the road plane. The second
// vehicle stays parked. Keep any velocity that can slide along the contact.
export function resolveParkedContact(actor, length, width, parked, y) {
  const pose = parked.pose;
  if (!(Math.abs(y - pose.y) <= 2.6)) return false;
  const dx = actor.x - pose.x, dz = actor.z - pose.z;
  const reach = (length + width + parked.length + parked.width) / 2;
  if (!(Math.abs(dx) < reach && Math.abs(dz) < reach)) return false;

  const ax = Math.sin(actor.th), az = Math.cos(actor.th);
  const bx = Math.sin(pose.th), bz = Math.cos(pose.th);
  let push = Infinity, nx = 0, nz = 0;
  for (let i = 0; i < 4; i++) {
    const x = i === 0 ? ax : i === 1 ? az : i === 2 ? bx : bz;
    const z = i === 0 ? az : i === 1 ? -ax : i === 2 ? bz : -bx;
    const separation = dx * x + dz * z;
    const actorExtent = (length * Math.abs(ax * x + az * z) + width * Math.abs(az * x - ax * z)) / 2;
    const parkedExtent = (parked.length * Math.abs(bx * x + bz * z) + parked.width * Math.abs(bz * x - bx * z)) / 2;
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
  const inward = actor.vx * nx + actor.vz * nz;
  if (inward < 0) {
    actor.vx -= inward * nx;
    actor.vz -= inward * nz;
  }
  return true;
}
