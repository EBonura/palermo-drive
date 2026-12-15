// Pedestrians wait 1.2–2.6 m from the mapped point (streetlife/pedestrians.js).
// At stops placed on asphalt the pole/shelter can move to the kerb, so check
// both centres. Only generated weed cards use this, never mapped plantings.
const WAIT = 2.6, EDGE = .95, REACH = WAIT + EDGE;

// Tile neighbours are supplied before generation, regardless of load order.
// Cache only their mapped stops instead of rescanning all OSM furniture
// for each of the eight neighbours. A tile unload releases the key.
const cache = new WeakMap();
export function collectStops(out, items, x, z, size) {
  if (!items?.length) return;
  let stops = cache.get(items);
  if (!stops) {
    stops = items.filter(item => item.k === 'busstop');
    cache.set(items, stops);
  }
  for (const p of stops) {
    if (p.x >= x-REACH && p.x <= x+size+REACH && p.z >= z-REACH && p.z <= z+size+REACH)
      out.push(p.x, p.z);
  }
}

export function inWaitingArea(stops, x, z, height) {
  // About a third of the card on either side carries actual leaves.
  // Bound the extra clearance so a tall reed cannot clear a whole verge.
  const r = WAIT + Math.min(EDGE, height*.33);
  for (let i=0; i<stops.length; i+=2) {
    const dx = x-stops[i];
    if (dx < -r || dx > r) continue;
    const dz = z-stops[i+1];
    if (dx*dx + dz*dz < r*r) return true;
  }
  return false;
}
