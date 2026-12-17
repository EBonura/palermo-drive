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

export { industrialUV } from './low-walls.js';
