// One stack, in fractional glasses. An extra drink or a coffee changes the
// count without resetting the time already spent on this tick.
export const SECONDS_PER_GLASS = 30;
export function wearOff(units,elapsed) {
  if (!(elapsed>0) || elapsed>1) return units; // background tab or suspended page
  const left=Math.max(0,units-elapsed/SECONDS_PER_GLASS);
  // Snap floating point dust so ceil() drops exactly at the boundary.
  const nearest=Math.round(left);
  return Math.abs(left-nearest)<1e-9 ? nearest : left;
}
export function glassSeconds(units) {
  return units>0 ? (units-Math.ceil(units)+1)*SECONDS_PER_GLASS : 0;
}
