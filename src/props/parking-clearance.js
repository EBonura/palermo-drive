import { FOOT } from '../player/player-footprint.js';

// A kerb can belong to a different street after a bend or beside a traffic
// island. Fitting the asphalt alone can put the car across a through road.
// Use the tile's existing road index and collision discs, once per viable
// slot. Narrow streets allow a single displaced lane around parked cars.
const throughRoad = road => !road.br && !road.tn && (road.cw || road.w) >= 6;

export function blocksThroughRoad(x, z, hx, hz, circles, nearRoad) {
  for (let i = 0; i < circles.length; i++) {
    const disc = circles[i], px = x + hx * disc[1] + hz * disc[0], pz = z + hz * disc[1] - hx * disc[0];
    if (nearRoad(px, pz, disc[2] + FOOT.r, throughRoad)) return true;
  }
  return false;
}
