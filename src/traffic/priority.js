// Arrival delta is the other driver's ETA minus ours. A vehicle coming from
// our right heads *against* our right normal. IDs only resolve head-on ties.
export function yieldAtTie(delta, rightDot, id, otherId) {
  if (Math.abs(delta) > 0.4) return delta < 0;
  if (Math.abs(rightDot) > 0.35) return rightDot < 0;
  return otherId < id;
}

// Don't pull out when the doors will close before we can get past the bus.
// The first part of a pass is limited to 2.5 m/s, then up to 7 m/s.
export function busPassWindow(obstacles, distance, length) {
  for (const o of obstacles) {
    if (o.dwell > 0 && o.dwell < 1.5 + (length + 2) / 2.5 + Math.max(0, distance - length) / 5) return false;
  }
  return true;
}

// Use the existing crowd hash. Start at the front bumper (especially for
// buses), never behind the driver. Clear lanes only need a probe at 7.5 Hz.
// Recheck occupied lanes every step so a walker clearing the lane releases it.
export function crossingGap(v, e, peds, fx, fz, step) {
  if (!peds || v.lazy || e.br || v.pav || v.reckless || v.cop?.pursue) { v.walkHold = false; return Infinity; }
  if (!v.walkHold && ((step + v.id) & 3)) return Infinity;
  const nose = v.ty.L * 0.5;
  const reach = Math.min(20, 4 + v.v * 0.65 + v.v * v.v / 10);
  const distance = peds.walkerAhead(v.x + nose * fx, v.z + nose * fz, fx, fz, reach, v.ty.W * 0.5);
  v.walkHold = distance < reach;
  return v.walkHold ? distance - 0.3 : Infinity;
}
