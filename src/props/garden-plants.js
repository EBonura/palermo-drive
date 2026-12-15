// Garden edges in the Mondello villa belt. Low planted beds at the foot
// of a house, evergreen shrubs against the boundary and openings at gates.
// https://www.domusicily.com/casa-iole/
// https://www.booking.com/hotel/it/casa-tolomea-palermo.html
import { isVillaZone } from '../buildings/villa-bays.js';
import { zoneAt } from '../city/districts.js';

export function hasGarden(b, x, z, area) {
  return area >= 42 && area <= 410 && b.h >= 2.5 && b.h < 12 &&
    !b.yb && !b.split && !b.parts && !b.am &&
    (!b.t || /^(house|residential|detached|villa|apartments|yes)$/.test(b.t)) &&
    isVillaZone(zoneAt(x,z,'',99),x,z);
}

// Reuse existing atlas cells. The hashes come from plot placement, which
// must not advance the random stream for parked cars, props or collisions.
export function gardenPlant(spr, boundary, x, z, a, b, c) {
  if (boundary) {
    if (a < .22) return false;
    spr(c < .28 ? 'spr_agave' : c < .55 ? 'spr_bush' : 'spr_lentisk',
      x,z,.37+.23*b,a,b,c);
  } else if (a < .48) {
    spr(b < .28 ? 'spr_agave' : c < .45 ? 'spr_daisies' : 'spr_grass_b',
      x,z,.32+.2*c,a,b,c);
  } else return false;
  return true;
}
