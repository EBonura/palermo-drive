// Which small buildings outside the old centre have a tiled (coppi) roof. One decision, three users: the full-detail building (src/buildings/buildings.js, which adds the gates only it knows:
// style church, industrial, ruin), the low-detail ring (lowBuildings in src/city/world.js) and the far city bake (tools/farcity.mjs), so a roof does not change colour when a tile streams in.
// Pure data and functions, no three.js: node can import it.
import { ZONES, zoneAt } from './districts.js';
import { ROOF_RC, ROOF_FLAT } from './roof-fix-aerial.js';

export const OLDZ = new Set(['corso', 'roma', 'old', 'centro', 'kalsa', 'alberg', 'politeama', 'stazione']);   // the old town: its roofs are decided there, not from the orthophoto
export const COPPI_HEX = ['#ad6a50', '#a8705a', '#b37a5e', '#9c7466'];   // terracotta seen from afar
const SACRED = /church|cathedral|chapel|religious|mosque|synagogue/;

// [roof shapes] +1 tiled pitched roof, -1 flat terrace, 0 undecided (the old chance rule). From the OSM roof:shape where baked (`rs`), else from the orthophoto roof colour `rc`:
// warm and saturated is terracotta tile, grey or white or cold is a flat terrace, the weakly warm band between is left to chance. Tuned against Esri aerials, see the lane notes of 12 Dec.
// Large halls whose roof is plainly terracotta tile on the Esri aerial: w280108954, the red-tiled depot hall east of San Lorenzo Colli station (a pitched tiled roof over 2900 m2; Mapillary 301717508136584).
export const ROOF_TILED = new Set(['w280108954']);
export function roofWant(b, area, H0) {
  if (ROOF_TILED.has(b.id)) return 1;
  if (b.rs) return /^(hipped|gabled|gambrel|pyramidal|half-hipped|saltbox|skillion)/.test(b.rs) && H0 <= 18 ? 1 : b.rs === 'flat' ? -1 : 0;
  if (!b.rc) return 0;
  const n = parseInt(b.rc, 16), R = (n >> 16 & 255) / 255, G = (n >> 8 & 255) / 255, Bl = (n & 255) / 255, mx = Math.max(R, G, Bl), mn = Math.min(R, G, Bl), d = mx - mn, s = mx ? d / mx : 0;
  let h = 0; if (d) { h = mx === R ? ((G - Bl) / d + 6) % 6 : mx === G ? (Bl - R) / d + 2 : (R - G) / d + 4; h *= 60; }
  const warm = h <= 50 || h >= 335;
  if (warm && s >= 0.14 && !(area >= 500 && mx > 0.7)) return H0 <= 18 && area < 1500 ? 1 : 0;
  if (s < 0.10 || !warm || mx >= 0.85) return -1;
  return 0;
}

// +1 when the building at (cx, cz) will be drawn with a tiled roof at full detail, else 0 or -1; the part of the gate that needs no style and no street name
export function roofTiledAt(b, area, H0, cx, cz) {
  if ((Math.hypot(cx, cz) <= 2000 && !ROOF_RC[b.id]) || SACRED.test(b.t || '')) return 0;
  if (ROOF_FLAT.has(b.id)) return -1;   // decided from the aerial: a flat terrace or a ribbed sheet
  const zone = zoneAt(cx, cz, '', 1e9);
  if (OLDZ.has(zone) || (ZONES[zone] && ZONES[zone].beach && !ROOF_RC[b.id])) return 0;
  return roofWant(b, area, H0);
}
