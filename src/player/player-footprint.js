// The player's vehicle as the traffic meets it (src/traffic/traffic.js): collision circles along its length, worked out once when a vehicle is mounted (src/player/vehicle.js
// applyPreset puts it on car.foot), so nothing is computed or allocated in the traffic's loops.
//   r, a[]   the circles: radius, and how far ahead of the centre each one is (m)
//   reach    beyond a vehicle's half length plus this, centre to centre, nothing can touch
//   hl, hw   half length and half width, for the traffic that queues behind it or goes round it
//   iy       yaw inertia in a shunt (the player's mass is 1)
// The garage uses the same radius and span as the wall probes. Borrowed
// vehicles use their actual dimensions instead of the nearest garage type.
// Fill the gaps once when mounting. Adjacent probes are at most .9 radii
// apart so a small rider cannot pass through the side of a van.
const foot = (r, a, iy) => { const far = Math.max(...a.map(Math.abs)); return Object.freeze({ r, a: Object.freeze(a), reach: far + r + 1.14, hl: far + r, hw: r, iy }); };
export const FOOT = Object.freeze({ ...foot(0.74, [0.72, -0.72], 1.7), reach: 2.6, hl: 1.5, hw: 0.75 });
export function footprintOf(preset, street) {
  const borrowed = street?.length > 0 && street.width > 0 &&
    Number.isFinite(street.length) && Number.isFinite(street.width);
  if (!borrowed && !(preset?.R>0 && preset.AXLE>0)) return FOOT;
  const R = borrowed ? street.width*.5 : preset.R;
  const AX = borrowed ? Math.max(0,street.length*.5-R) : preset.AXLE;
  const probes = borrowed ? null : preset.probes;
  const hi = probes?.length ? Math.max(...probes)*AX : AX;
  const lo = probes?.length ? Math.min(...probes)*AX : -AX;
  const n = Math.max(1, Math.ceil((hi-lo)/(R*.9)));
  return foot(R, Array.from({length:n+1}, (_,i)=>hi+(lo-hi)*i/n),
    1.7*Math.max(1, (AX/.72)**2));
}
