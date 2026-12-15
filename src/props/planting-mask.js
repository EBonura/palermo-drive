// The map can carry a sports ground or a pond inside a much broader park
// or orchard. Use the same exact footprint for both tiers of vegetation.
// Buffer neither the lawn nor the pitch: a tree just outside is legitimate.
import { inPoly, pairs } from '../core/core.js';
import { repairedPaving } from '../roads/monreale-paving.js';
import { hillPaths } from '../roads/hill-paths.js';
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
  // Only the missing pedestrian paving also masks rubble generated
  // under the assumption that a bare gap in the street layer is a lot.
  const firstRepair = rings.length;
  const extra = repairedPaving(x0, z0);
  if (extra) for (const [p, ...holes] of extra) add({ p, holes });
  // Keep the airport check off the common path elsewhere in the city.
  const air = x0 <= -4030 && x0 + 500 >= -4560 && z0 <= 660 && z0 + 500 >= -620;
  const corridor = corridorMask(tile);
  if (!air && !rings.length && !corridor) return null;
  return (x, z, repairOnly = false) => {
    if (!repairOnly && (corridor?.(x, z) || (air && airClear(x, z, false)))) return true;
    for (let i = repairOnly ? firstRepair : 0; i < rings.length; i++) {
      const q = rings[i];
      if (x < q.l || x > q.r || z < q.t || z > q.b || !inPoly(q.pts, x, z)) continue;
      if (q.holes?.some(h => inPoly(h, x, z))) continue;
      return true;
    }
    return false;
  };
}

// Dirt tracks are drawn separately from asphalt. Filter at the final
// planting step so distant crowns and near trunks agree without shifting
// any of the tile's other random placements. Road lists are immutable.
const corridorMasks = new WeakMap();
const CELL = 24;
function corridorMask(tile) {
  const roads = tile?.roads;
  if (!roads && !tile?.structs) return null;
  if (corridorMasks.has(tile)) return corridorMasks.get(tile);
  const paths = roads && hillPaths(tile);
  let cells = null;
  function addLine(p, radius) {
    for (let j = 2; j < p.length; j += 2) {
      const x = p[j-2], z = p[j-1], u = p[j]-x, v = p[j+1]-z;
      const length2 = u*u + v*v;
      if (!length2) continue;
      const segment = { x, z, u, v, inv: 1/length2, r2: radius*radius };
      const x1 = Math.floor((Math.max(x,p[j])+radius)/CELL);
      const z1 = Math.floor((Math.max(z,p[j+1])+radius)/CELL);
      cells ||= new Map();
      for (let a = Math.floor((Math.min(x,p[j])-radius)/CELL); a <= x1; a++) {
        for (let b = Math.floor((Math.min(z,p[j+1])-radius)/CELL); b <= z1; b++) {
          const key = a*100003+b;
          let list = cells.get(key);
          if (!list) cells.set(key, list = []);
          list.push(segment);
        }
      }
    }
  }
  for (const road of roads || []) {
    const foot = road.k === 'path' && paths?.includes(road);
    if (!foot && (road.k !== 'track' || road.tn || road.br)) continue;
    // buildTracks half-width plus a woodland trunk and shoulder.
    const radius = foot ? 1.3 : Math.max(road.w || 3.5, 2.2) * .34 + 1.4;
    addLine(road.p, radius);
  }
  // Bridge decks are absent from the ground asphalt. Use the actual
  // structure width (including pavements) and leave a trunk-width margin.
  // Tunnels do not block planting on the ground above them.
  for (const deck of tile.structs || []) {
    if (deck.k === 'b') addLine(deck.p, deck.w * .5 + .6);
  }
  const mask = cells && ((x,z) => {
    const list = cells.get(Math.floor(x/CELL)*100003+Math.floor(z/CELL));
    if (list) for (const s of list) {
      const dx = x-s.x, dz = z-s.z;
      const t = Math.max(0, Math.min(1, (dx*s.u+dz*s.v)*s.inv));
      const a = dx-t*s.u, b = dz-t*s.v;
      if (a*a+b*b < s.r2) return true;
    }
    return false;
  });
  corridorMasks.set(tile, mask);
  return mask;
}
