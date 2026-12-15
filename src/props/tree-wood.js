// Tile-local woodland lattice. Both the far stands and the near planting job
// use these exact positions and sizes. A far tile takes a sparse subset.
import { hash01 } from './species.js';

export const WOOD_STEP = 14;
const STONE_SHARE = { favorita: .22, mondello: .4, valdesi: .4, lido: .4, sferra: .25 };
const TOWN_PARKS = new Set(['-4_3', '-6_3']); // campus and Mezzomonreale have their own street trees

export function woodRate(kind, width, depth, i, j) {
  if (kind === 'forest') return .72;
  if (kind === 'green' && Math.min(width, depth) > 400 && !TOWN_PARKS.has(i+'_'+j)) return .36;
  return 0;
}

export const woodX = (x, z, step = WOOD_STEP) => x + hash01(x,z) * step;
export const woodZ = (x, z, step = WOOD_STEP) => z + hash01(z+7.1,x-3.3) * step;
export const woodDensity = (x, z) => hash01(x*1.3,z*.7);
export const woodScale = (x, z) => .75 + hash01(x+1.9,z+4.2)*.8;

// Species indices in t.woodTrees. Dark oak avenues along Viale Diana,
// stone pines around the villas of Mondello, paler Aleppos on the hills.
export const WOOD_SPECIES = ['aleppo','stone','holm','holm_b'];
export function woodKind(x, z, zone, avenue = false) {
  const u = hash01(x*.7+3.3,z*1.3-8.1), stone = STONE_SHARE[zone] ?? .08;
  if (avenue) {
    if (zone === 'favorita' && u < .62) return hash01(x*1.9+5.1,z*.6-2.7) < .5 ? 2 : 3;
    return u < stone+.3 ? 1 : 0;
  }
  if (u < stone) return 1;
  if (zone === 'favorita' && hash01(x*.9-4.4,z*1.1+6.6) < .45) return 2;
  return 0;
}
