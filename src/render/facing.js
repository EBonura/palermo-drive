// The triangles of a building mesh sorted by the way they face, inside each part of it (src/render/engine-lean.js): half of a street's walls look away from the camera, and the graphics chip
// works out their corners before it throws them away. Eight sides, up, and the rest. For each group: the range of its normals, and how far the nearest of its planes is from the part's centre.
export const BINS = 10;
export const SIDE_REC = 10;   // numbers a group: ox, oy, oz, then the normals' ranges x0, x1, y0, y1, z0, z1, then the plane
const REC = SIDE_REC, NONE = 1e9;

export function facingBins(oy) {
  let F = new Float64Array(16 * BINS * REC), made = 0;
  function room(part) {
    if ((part + 1) * BINS * REC > F.length) { const g = new Float64Array(F.length * 2); g.set(F); F = g; }
    for (; made <= part; made++) for (let b = 0; b < BINS; b++) {
      const o = (made * BINS + b) * REC;
      F[o + 1] = oy; F[o + 3] = F[o + 5] = F[o + 7] = F[o + 9] = NONE; F[o + 4] = F[o + 6] = F[o + 8] = -NONE;
    }
  }
  return {
    // the group (part and side) of a triangle, in world space; ox, oz: the middle of its part's cell
    add(part, ox, oz, ax, ay, az, bx, by, bz, cx, cy, cz) {
      if (part >= made) room(part);
      const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az;
      let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.sqrt(x * x + y * y + z * z);
      if (!(l > 1e-9)) return part * BINS + 9;   // no area: never drawn, wherever it goes
      x /= l; y /= l; z /= l;
      const bin = y > 0.7 ? 8 : y < -0.7 ? 9 : Math.floor(Math.atan2(z, x) / (Math.PI / 4) + 4 + SHIFT) & 7;
      const g = part * BINS + bin, o = g * REC;
      F[o] = ox; F[o + 2] = oz;
      if (x < F[o + 3]) F[o + 3] = x; if (x > F[o + 4]) F[o + 4] = x;
      if (y < F[o + 5]) F[o + 5] = y; if (y > F[o + 6]) F[o + 6] = y;
      if (z < F[o + 7]) F[o + 7] = z; if (z > F[o + 8]) F[o + 8] = z;
      const h = x * (ax - ox) + y * (ay - oy) + z * (az - oz); if (h < F[o + 9]) F[o + 9] = h;
      return g;
    },
    done: parts => F.slice(0, parts * BINS * REC)
  };
}
// Palermo's old centre and the grid of the new one stand 30 degrees or so off the axes; the walls of a street fall in the middle of a side and not on the line between two.
const SHIFT = 0.65;

// Is all of a group turned away from an eye here? Never true for a triangle that shows: the furthest the eye can be in front of any of its planes, with 2 cm to spare.
export function facesAway(F, group, x, y, z) {
  const o = group * REC, dx = x - F[o], dy = y - F[o + 1], dz = z - F[o + 2];
  return (dx > 0 ? dx * F[o + 4] : dx * F[o + 3]) + (dy > 0 ? dy * F[o + 6] : dy * F[o + 5]) + (dz > 0 ? dz * F[o + 8] : dz * F[o + 7]) < F[o + 9] - 0.02;
}
