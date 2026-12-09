// The playing area of the Stadio Renzo Barbera (src/landmarks/lmc-a.js builds the bowl, the track and the pitch) is a flat platform: inside the OSM playing-area ring the ground is PITCH_Y (the terrain
// there varied by a few decimetres, 47.1 to 47.4 m before the ground pin of 6 Dec 2026, see PITCH_Y; the platform is flat so that the track and the pitch can be drawn on it without touching the street layers draped on the ground), and from the
// edge of the ring inwards it climbs to that level over a ramp RAMP metres wide. src/city/world.js passes the terrain through pitchGround() when it answers hooks.ground, so the lapa, the
// pedestrians, the props and the street layers all see the same surface the pitch is drawn on (before, the pitch floated 0.8 m over the ground the lapa drove on, and the lapa sank into it).
// Where the vehicle gate meets the ring the ground climbs the ramp, so there is no step. Outside the ring's bounding circle this costs one comparison.
import { FP } from '../landmarks/landmarks-city-data.js';

// 8 Dec 2026: 39.3, was 48.0. The citywide ground pin of 6 Dec (tools/ground_pin_city.py, bd8e9809d) lowered the terrain here by about 9 m (the old surface model read the stands, not the
// ground), and a fixed 48 left the pitch on a 10 m plateau that no vehicle could climb into from the gate. Measured after the pin, 4 m outside the ring: 36.7 to 39.1 m, median 38.6; the
// platform keeps the 0.7 m it used to stand over the ground. If the terrain is baked again, measure again: these two heights do not follow it by themselves.
export const PITCH_Y = 39.3, PITCH_RAMP = 6;
const flat = FP.stadio.holes[0], ring = []; for (let i = 0; i < flat.length; i += 2) ring.push([flat[i], flat[i + 1]]);
let cx = 0, cz = 0; for (const p of ring) { cx += p[0]; cz += p[1]; } cx /= ring.length; cz /= ring.length;
let R2 = 0; for (const p of ring) R2 = Math.max(R2, (p[0] - cx) ** 2 + (p[1] - cz) ** 2); R2 = (Math.sqrt(R2) + 1) ** 2;
export const pitchCentre = { x: cx, z: cz };
export const pitchRing = ring;
// how far inside the ring a point is, in metres (-1 outside)
export function pitchDepth(x, z) {
  const dx = x - cx, dz = z - cz; if (dx * dx + dz * dz > R2) return -1;
  let inside = false, d2 = 1e18;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const ax = ring[j][0], az = ring[j][1], bx = ring[i][0], bz = ring[i][1];
    if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) inside = !inside;
    const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez, t = l2 > 0 ? Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2)) : 0, qx = ax + ex * t - x, qz = az + ez * t - z, q = qx * qx + qz * qz;
    if (q < d2) d2 = q;
  }
  return inside ? Math.sqrt(d2) : -1;
}
// The Stadio delle Palme (src/landmarks/lmc-venues.js draws its track and pitch) stands on a platform too: the terrain under its oval varies from 47.3 to 47.9 m, and drawn on the ground the
// pitch went under it where the tile's fine heights came after the model. The platform is the 400 m oval out to the apron plus PALME_RAMP metres of ramp (PALME_R from the axis).
// PALME_Y: 41.5, was 48.0, for the same reason as PITCH_Y (after the 6 Dec ground pin the ground around the oval is 39.4 to 42.4 m, median 41.0).
export const PALME_Y = 41.5, PALME_C = [-1807.5, -4332.0], PALME_TH = 1.0516, PALME_S = 84.39, PALME_R = 53, PALME_RAMP = 5;
const PA_A = [Math.cos(PALME_TH), Math.sin(PALME_TH)];
function palmeDepth(x, z) {
  const dx = x - PALME_C[0], dz = z - PALME_C[1]; if (dx * dx + dz * dz > (PALME_S / 2 + PALME_R) ** 2) return -1;
  const s = dx * PA_A[0] + dz * PA_A[1], t = -dx * PA_A[1] + dz * PA_A[0], sc = Math.max(-PALME_S / 2, Math.min(PALME_S / 2, s)), d = PALME_R - Math.hypot(s - sc, t);
  return d > 0 ? d : -1;
}
// the terrain y at a point, pulled up to the platform
export function pitchGround(x, z, y) {
  const e = palmeDepth(x, z); if (e > 0) { const t = Math.min(1, e / PALME_RAMP); return y + (PALME_Y - y) * t * t * (3 - 2 * t); }
  const d = pitchDepth(x, z); if (d < 0) return y;
  const t = Math.min(1, d / PITCH_RAMP);
  return y + (PITCH_Y - y) * t * t * (3 - 2 * t);
}
