import parkedFamilies from '../../assets/vehicles/parked-families.json' with { type: 'json' };
import { VEHICLE_FAMILIES, buildParametricTrafficGeometry } from '../vehicles/parametric-vehicles.js';


/** Additional families use the same instanced material and footprint rules as parked traffic. */
export function registerParkedFamilies(register) {
  return Object.fromEntries(parkedFamilies.models.map(id => {
    const family = VEHICLE_FAMILIES[id];
    if (!family) throw new RangeError('Missing parked vehicle family ' + id);
    const [width, , length] = family.dimensions;
    const offset = Math.max(0, length / 2 - width / 2);
    register(id, buildParametricTrafficGeometry(id), 'traffic-paint');
    return [id, { kind: 'park', c: [[0, offset, width / 2], [0, -offset, width / 2]], m: 1.1, thr: 4, L: length, W: width }];
  }));
}

/** Reuse the slot's existing random draw; reject families that cannot fit a mapped bay. */
export function chooseParkedFamily(random, length = Infinity, width = Infinity) {
  if (random >= parkedFamilies.share) return null;
  const eligible = parkedFamilies.models.filter(id => {
    const [w, , l] = VEHICLE_FAMILIES[id].dimensions;
    return l + 0.2 <= length && w + 0.2 <= width;
  });
  return eligible.length ? eligible[Math.min(eligible.length - 1, Math.floor(random / parkedFamilies.share * eligible.length))] : null;
}

