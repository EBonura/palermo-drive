// Where the Boccadifalco runway, taxiways and apron are (src/landmarks/lmc-villa-boccadifalco.js draws them): the lot scrub, weeds and litter of src/props/props.js keep off them.
// Metres in the game's frame. The runway is OSM w35544669 (30 m wide), the taxiways w35544666, w35544667 and w35544670 (12 m), the apron a slab by the hangar.
export const RUNWAY = [[-4148.5, 344.5], [-4157.8, 268.5], [-4184.0, 50.4], [-4187.8, 19.0], [-4219.7, -246.7], [-4258.4, -574.7]];
export const TAXI = [
  [[-4157.8, 268.5], [-4262.7, 450.8], [-4284.9, 480.5], [-4288.9, 486.5], [-4290.4, 490.7], [-4292.1, 498.5]],
  [[-4292.1, 498.5], [-4300.5, 427.4], [-4307.2, 383.0], [-4317.4, 348.7], [-4369.4, 234.1], [-4375.6, 225.3], [-4384.4, 218.2], [-4394.0, 214.2], [-4402.6, 212.4], [-4415.6, 211.9], [-4440.9, 215.1]],
  [[-4279.1, 580.9], [-4276.5, 584.0], [-4272.2, 587.1], [-4268.7, 588.9], [-4263.5, 591.1], [-4139.9, 623.9], [-4134.3, 625.2], [-4129.4, 625.4], [-4114.6, 623.7]],
  [[-4292.1, 498.5], [-4279.1, 580.9]],
];
export const APRON = [[-4392, 536], [-4272, 536], [-4272, 642], [-4392, 642]];
const dSeg = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2)); return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz); };
const near = (x, z, line, r) => { for (let i = 0; i + 1 < line.length; i++) if (dSeg(x, z, line[i], line[i + 1]) < r) return true; return false; };
export function airClear(x, z, buffer = true) {
  if (x < -4560 || x > -4030 || z < -620 || z > 660) return false;   // (the box round all of it: nearly every call ends here)
  const pad = buffer ? 4 : 0;
  if (x >= APRON[0][0] - pad && x <= APRON[1][0] + pad && z >= APRON[0][1] - pad && z <= APRON[2][1] + pad) return true;
  if (near(x, z, RUNWAY, 15 + pad)) return true;
  for (const t of TAXI) if (near(x, z, t, buffer ? 9 : 6)) return true;
  return false;
}
