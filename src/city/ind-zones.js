// The industrial estates of the south-east outskirts, as outlines read off the Esri aerial (12 Dec 2026) with the game's footprints laid over it (outskirts/sud/ind/OV*.jpg).
// Until now the district seeds (src/city/districts.js) gave the Brancaccio estate the housing zone of the quarter round it: every shed on the aerial was drawn as a res or n19 block, 5 to 12 m,
// with windows and balconies, and the plot walls were the generic town mix. Inside these outlines zoneAt returns 'brin' (the shed zone: grey palette, ind first, 1 to 3 storeys of 4.6 m),
// and the roadside walls of src/walls/fence-walls.js become the estate's plot wall (cream block panels between white pilasters, sliding gates; Mapillary Via Pecoraino 06950399,
// 09472690, 21803980, 17760660, 01417714: a 2.5 to 3 m wall the whole length of a plot, pines behind it, corrugated sheds low and far back).
// NO_IND: outlines where the Brin seeds of districts.js must not reach: the dense low houses between Via Oreto and Corso dei Mille were drawn as sheds.
// Not verified: the exact boundaries (read by eye from a 0.8 m/px aerial, 10 to 30 m out); which plots are really warehouses and which workshops with a flat above.
const EST = [
  { name: 'Brancaccio estate (Via Pecoraino, Via Galletti side streets, east of the rail yard)', p: [2578, 2106, 2750, 2098, 2914, 2098, 2914, 2180, 2990, 2190, 3010, 2318, 3190, 2260, 3262, 2290, 3310, 2306, 3406, 2354, 3406, 2466, 3560, 2482, 3560, 2900, 3374, 2850, 3302, 2818, 3166, 2738, 3014, 2610, 2830, 2486, 2750, 2442, 2717, 2410, 2621, 2392, 2554, 2337, 2562, 2232] },
  { name: 'Via Messina Montagne sheds', p: [5380, 3332, 5514, 3298, 5657, 3302, 5758, 3323, 5926, 3323, 6094, 3323, 6094, 3424, 5968, 3483, 5926, 3567, 6035, 3659, 6035, 3718, 5960, 3718, 5884, 3651, 5750, 3617, 5666, 3651, 5582, 3651, 5514, 3567, 5430, 3525, 5380, 3500] },
];
const NO_IND = [
  { name: 'Oreto houses east of the Guadagna depot', p: [1618, 1172, 1886, 1172, 1886, 1592, 1802, 1550, 1668, 1450, 1618, 1357] },
];
for (const L of [EST, NO_IND]) for (const e of L) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < e.p.length; i += 2) { a = Math.min(a, e.p[i]); c = Math.max(c, e.p[i]); b = Math.min(b, e.p[i + 1]); d = Math.max(d, e.p[i + 1]); } e.box = [a, b, c, d]; }
function inside(e, x, z) {
  const b = e.box; if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) return false;
  const p = e.p; let c = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < (p[j] - p[i]) * (z - p[i + 1]) / (p[j + 1] - p[i + 1]) + p[i]) c = !c;
  return c;
}
export const indAt = (x, z) => EST.some(e => inside(e, x, z));
export const noInd = (x, z) => NO_IND.some(e => inside(e, x, z));

// A shed's roof: pitched (a shallow metal gable or hip) where the map says so (roof:shape gabled, hipped...) or the orthophoto roof is red-brown (the red metal and tile roofs of the Brancaccio and
// Messina Montagne halls on the aerial), flat otherwise (white and grey panel roofs, the solar roofs). Used by src/buildings/buildings.js for style ind, which was always flat.
export function indPitch(b) {
  if (b.rs) return /^(hipped|gabled|gambrel|pyramidal|half-hipped|saltbox)/.test(b.rs);
  if (!b.rc) return false;
  const n = parseInt(b.rc, 16), R = (n >> 16 & 255) / 255, G = (n >> 8 & 255) / 255, B = (n & 255) / 255, mx = Math.max(R, G, B), mn = Math.min(R, G, B), d = mx - mn;
  if (!d || mx > 0.85) return false;
  const h = (mx === R ? ((G - B) / d + 6) % 6 : mx === G ? (B - R) / d + 2 : (R - G) / d + 4) * 60;
  return (h <= 40 || h >= 340) && d / mx >= 0.22;
}
