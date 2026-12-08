// The playing area of the Stadio Renzo Barbera (src/lmc-a.js builds the bowl, the track and the pitch) is a flat platform: inside the OSM playing-area ring the ground is PITCH_Y (the terrain
// there varies by a few decimetres, 47.1 to 47.4 m; the platform is flat so that the track and the pitch can be drawn on it without touching the street layers draped on the ground), and from the
// edge of the ring inwards it climbs to that level over a ramp RAMP metres wide. src/world.js passes the terrain through pitchGround() when it answers hooks.ground, so the lapa, the
// pedestrians, the props and the street layers all see the same surface the pitch is drawn on (before, the pitch floated 0.8 m over the ground the lapa drove on, and the lapa sank into it).
// Where the vehicle gate meets the ring the ground climbs the ramp, so there is no step. Outside the ring's bounding circle this costs one comparison.
import { FP } from './landmarks-city-data.js';

export const PITCH_Y = 48.0, PITCH_RAMP = 6;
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
// The Stadio delle Palme (src/lmc-venues.js draws its track and pitch) stands on a platform too: the terrain under its oval varies from 47.3 to 47.9 m, and drawn on the ground the
// pitch went under it where the tile's fine heights came after the model. The platform is the 400 m oval out to the apron plus PALME_RAMP metres of ramp (PALME_R from the axis).
export const PALME_Y = 48.0, PALME_C = [-1807.5, -4332.0], PALME_TH = 1.0516, PALME_S = 84.39, PALME_R = 53, PALME_RAMP = 5;
const PA_A = [Math.cos(PALME_TH), Math.sin(PALME_TH)];
function palmeDepth(x, z) {
  const dx = x - PALME_C[0], dz = z - PALME_C[1]; if (dx * dx + dz * dz > (PALME_S / 2 + PALME_R) ** 2) return -1;
  const s = dx * PA_A[0] + dz * PA_A[1], t = -dx * PA_A[1] + dz * PA_A[0], sc = Math.max(-PALME_S / 2, Math.min(PALME_S / 2, s)), d = PALME_R - Math.hypot(s - sc, t);
  return d > 0 ? d : -1;
}
// The Barbera's vehicle gate is in the middle of the front, on the Viale del Fante side, and there the street and the stand's foot are about 10 m BELOW the platform (the terrain under the
// front is about 38 m, the pitch is 48 m). The 6 m ramp above is all there is from the ring's edge inwards, so the tunnel ended at a 10 m rise in 6 m, steeper than the slope limit of any
// vehicle (src/vehicle-sphere.js slopeMax, 0.65 to 0.9): the ground acted as a wall and nobody could drive in. Along the gate's axis the ground therefore climbs through the whole tunnel,
// from the front wall (s = 0) to the pitch wall (s = S) and arrives at PITCH_Y exactly where the ring's own ramp would start; the steepest part is about 0.4 m per m, and the lateral
// fade (GATE_FADE past the tunnel's walls) stays inside the tunnel's abutments. src/lmc-a.js registers the gate (it owns its geometry) and builds the tunnel's floor and roof on this slope.
let gate = null, gateOff = false;
const GATE_FADE = 1.5;
export function setGateRamp(g) { gate = g; }   // { x, z: the gate's mouth on the front wall, dx, dz: the way in (unit), S: wall to wall, halfW }
// the terrain as it is without the gate's slope: the stands' heights are measured with it (the bowl follows the ground at its foot, not the tunnel's floor)
export function withoutGateRamp(fn) { const o = gateOff; gateOff = true; try { return fn(); } finally { gateOff = o; } }
function gateLift(x, z, y) {
  const ax = x - gate.x, az = z - gate.z, s = ax * gate.dx + az * gate.dz;
  if (s <= 0 || s > gate.S + 8) return y;
  const l = Math.abs(-ax * gate.dz + az * gate.dx); if (l >= gate.halfW + GATE_FADE) return y;
  const f = Math.min(1, s / gate.S), a = l <= gate.halfW ? 1 : 1 - (l - gate.halfW) / GATE_FADE, w = a * a * (3 - 2 * a);
  return y + (PITCH_Y - y) * f * f * (3 - 2 * f) * w;
}
// the terrain y at a point, pulled up to the platform
export function pitchGround(x, z, y) {
  if (gate && !gateOff) y = gateLift(x, z, y);
  const e = palmeDepth(x, z); if (e > 0) { const t = Math.min(1, e / PALME_RAMP); return y + (PALME_Y - y) * t * t * (3 - 2 * t); }
  const d = pitchDepth(x, z); if (d < 0) return y;
  const t = Math.min(1, d / PITCH_RAMP);
  return y + (PITCH_Y - y) * t * t * (3 - 2 * t);
}
