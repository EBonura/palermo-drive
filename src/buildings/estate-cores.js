// The outer stair of a housing insula serves a group of flats, not a
// whole wall of repeated stairs. Centre each core in about seven bays.
// Compute it from the wall alone so upper flights and entrances align,
// including on streamed rebuilds and across different detail levels.
export function coreCount(bays) {
  return Math.max(1, Math.round(bays / 7));
}
export function coreBay(bays, count, i) {
  return i < count ? Math.floor((i + .5) * bays / count) : -1;
}
