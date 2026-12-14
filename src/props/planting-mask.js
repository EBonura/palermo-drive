// The map can carry a sports ground or a pond inside a much broader park
// or orchard. Use the same exact footprint for both tiers of vegetation.
// Buffer neither the lawn nor the pitch: a tree just outside is legitimate.
import { inPoly, pairs } from '../core/core.js';
import { airClear } from './air-clear.js';

export function plantingMask(tile, x0, z0) {
  const rings = [];
  function add(area) {
    if (!area.p || area.p.length < 6) return;
    const pts = pairs(area.p);
    let l = Infinity, r = -Infinity, t = Infinity, b = -Infinity;
    for (const [x, z] of pts) {
      l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, z); b = Math.max(b, z);
    }
    rings.push({ pts, l, r, t, b, holes: area.holes?.map(p => pairs(p)) });
  }
  for (const area of tile?.areas || []) if (area.k === 'pitch' || area.k === 'water') add(area);
  for (const area of tile?.props?.areas || []) if (area.k === 'fountain') add(area);
  // Keep the airport check off the common path elsewhere in the city.
  const air = x0 <= -4030 && x0 + 500 >= -4560 && z0 <= 660 && z0 + 500 >= -620;
  if (!air && !rings.length) return null;
  return (x, z) => {
    if (air && airClear(x, z, false)) return true;
    for (const q of rings) {
      if (x < q.l || x > q.r || z < q.t || z > q.b || !inPoly(q.pts, x, z)) continue;
      if (q.holes?.some(h => inPoly(h, x, z))) continue;
      return true;
    }
    return false;
  };
}
