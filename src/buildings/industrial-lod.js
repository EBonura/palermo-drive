// The six bespoke halls on the two shipyard tiles use the same envelope
// as the warehouses until the Cantieri Navali landmarks replace them.
import { STYLE_FIX } from '../city/height-fix-ovest.js';
import { indAt } from '../city/ind-zones.js';

const yard = new Set(['w278803248', 'w278802131', 'w278475677', 'w278801011', 'w278801443', 'x44938']);

export function industrialHall(b, area, height, x, z) {
  if (area < 400 || height < 4) return false;
  if (yard.has(b.id)) return true;
  if (STYLE_FIX[b.id]) return STYLE_FIX[b.id] === 'ind';
  if (b.t === 'industrial' || b.t === 'warehouse') return true;
  return (!b.t || b.t === 'yes') && height <= 16 && indAt(x,z);
}

// Crop the existing repeating 128 px distant wall across its wrap seam.
// At the bottom we see the head of one group of windows as loading doors,
// in the middle the plain spandrel and at the eaves a thin strip of glass.
// No new texture, program, vertices or changes to residential sampling.
export function industrialUV(uv, i, length) {
  const u = Math.max(1, Math.round(length / 9)) * .5;
  uv[i] = uv[i+6] = 0;
  uv[i+2] = uv[i+4] = u;
  uv[i+1] = uv[i+3] = .81;
  uv[i+5] = uv[i+7] = 1.135;
}
