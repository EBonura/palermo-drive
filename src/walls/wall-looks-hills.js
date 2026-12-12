// Wall looks for the hill edge (outskirts pass, lane sud hills, 12 Dec 2026), read by src/walls/wall-looks.js.
// Lanes at Baida and Boccadifalco: Mapillary shows continuous 2.5 to 4 m walls of rough ochre and grey-brown rubble with weeds along the foot (487438122502598, 327385595415357: both sides of the
// Baida lane, left one grey rendered and older, right one ochre rubble; 939857436772589: Boccadifalco, ochre stone on the right and plain plaster on the left, 3 m (left out: the plaster side was not separable); 371833254151977, a pale limestone bank on Via Micciulla, is not done: the mapped wall there is not the one in the photo). The map has these walls as plain 2 m pieces (drawn as grey concrete) or as 1.3 m fences. Here they take the photographed stone and height. Collision stays as the map says.
// Not verified: wall heights are read by eye against the cars; the retaining wall of 159655079423084 (Baida, about 6 m, stone) has no mapped line and its side is not traced.
const RUBBLE = { h: 3.0, th: 0.55, ly: 'o', col: '#ecdcb8', coping: '#b8a47e' };
export const HILLS_STRETCHES = [];
export const HILLS_AREAS = [
  { name: 'Baida lane', box: [-4720, 235, -4590, 380], look: RUBBLE },
];

// Viale Margherita di Savoia under the cliff (Mapillary 326586122409798, 1057664968435715, heading north on the east carriageway): a low wall of grey-white rubble faces the road
// at the foot of the white limestone, about 1 m, with the cliff above. Not in the map; traced as an offset of 6.8 m from the carriageway line (outskirts/sud/hills), as far as the photos show it.
import { EXTRA } from './wall-looks-sud.js';
const CLIFF_FOOT = { h: 1.0, th: 0.45, ly: 'r', col: '#d8d2c0', coping: '#a9a392' };
EXTRA.push({ name: 'Viale Margherita di Savoia cliff wall', look: CLIFF_FOOT, line: [-2384.1, -7441.2, -2385.3, -7451.2, -2386.5, -7461.1, -2387.7, -7471.0, -2388.9, -7481.0, -2390.1, -7490.9, -2391.2, -7500.8, -2392.4, -7510.7, -2393.6, -7520.7, -2394.8, -7530.6, -2396.0, -7540.5, -2397.2, -7550.5, -2398.4, -7560.4, -2399.6, -7570.3, -2400.8, -7580.2, -2402.0, -7590.2, -2403.2, -7600.1, -2404.4, -7610.0, -2405.5, -7620.0, -2406.7, -7629.9, -2407.9, -7639.8, -2409.1, -7649.7, -2410.3, -7659.7, -2411.5, -7669.6, -2412.7, -7679.5, -2413.9, -7689.5, -2415.1, -7699.4, -2416.3, -7709.3, -2417.5, -7719.2, -2418.7, -7729.2, -2419.8, -7739.1, -2421.0, -7749.0] });
