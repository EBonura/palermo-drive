// The player's vehicle as the traffic meets it (src/traffic/traffic.js): collision circles along its length, worked out once when a vehicle is mounted (src/player/vehicle.js
// applyPreset puts it on car.foot), so nothing is computed or allocated in the traffic's loops.
//   r, a[]   the circles: radius, and how far ahead of the centre each one is (m)
//   reach    beyond a vehicle's half length plus this, centre to centre, nothing can touch
//   hl, hw   half length and half width, for the traffic that queues behind it or goes round it
//   iy       yaw inertia in a shunt (the player's mass is 1)
// Every vehicle with the usual two circles keeps the footprint the traffic has always used (FOOT, the Calessino's, whatever its own R and AXLE: nothing changes for
// them). A preset that says where its circles are (probes: the lorry, four of 1.2 m along 8.9 m) is met by circles of that radius from its first probe to its last,
// no further apart than 0.9 of the radius (the lorry: seven), so that a car cannot sink into the flank between two of them; its yaw inertia grows with the square of
// its length, so a knock on a corner of the bed turns it no more than it would a car.
const foot = (r, a, iy) => { const far = Math.max(...a.map(Math.abs)); return Object.freeze({ r, a: Object.freeze(a), reach: far + r + 1.14, hl: far + r, hw: r, iy }); };
export const FOOT = Object.freeze({ ...foot(0.74, [0.72, -0.72], 1.7), reach: 2.6, hl: 1.5, hw: 0.75 });
export function footprintOf(preset) {
  if (!preset || !Array.isArray(preset.probes) || preset.probes.length < 3) return FOOT;
  const R = preset.R ?? FOOT.r, AX = preset.AXLE ?? 0.72;
  const hi = Math.max(...preset.probes) * AX, lo = Math.min(...preset.probes) * AX, n = Math.ceil((hi - lo) / (R * 0.9));
  return foot(R, Array.from({ length: n + 1 }, (_, i) => hi + (lo - hi) * i / n), 1.7 * (AX / 0.72) ** 2);
}
