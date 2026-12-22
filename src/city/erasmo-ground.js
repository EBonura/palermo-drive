// The little harbour of Sant'Erasmo. The map has the edge of its two stone quays (the retaining walls r of tiles 2_0 and 3_0) but no quay record, so the terrain ran down in front of the stone as a bank of mud.
// Here is that record, for src/city/quays.js: the wharf under the Padre Messina building and the quay along Piazza Sant'Erasmo. Read off the Esri aerial (zoom 19) and Mapillary 140316181598603 (paved to the edge, no parapet).
// Not verified: the height over the water. The town's ground stands at 2.4 m there, the photo shows less.
const H = 2.3;
const Q = {
  203200: [[H, 1, 1, [1492.7,284.2,1558.5,265.5,1547,241.5,1541,245,1549.5,260.5,1490.5,277], '110000']],
  202200: [[H, 1, 1, [1492.7,284.2,1484.5,286.5,1492,311.5,1500.5,339,1509,336.5,1500,309.3], '000011']],
};
export function erasmoQuays(key) {
  const d = Q[key]; if (!d) return null;
  const w = []; for (const [h,,, p, flags] of d) for (let i = 0; i < flags.length; i++) if (flags[i] === '1') { const j = (i + 1) % flags.length; w.push([p[2 * i], p[2 * i + 1], p[2 * j], p[2 * j + 1], h]); }
  return { d, w };
}
export const ERASMO_WALLS = [...erasmoQuays(203200).w, ...erasmoQuays(202200).w];
