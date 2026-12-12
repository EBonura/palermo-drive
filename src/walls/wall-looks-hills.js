// Wall looks for the hill edge (outskirts pass, lane sud hills, 12 Dec 2026), read by src/walls/wall-looks.js.
// Lanes at Baida and Boccadifalco: Mapillary shows continuous 2.5 to 4 m walls of rough ochre and grey-brown rubble with weeds along the foot (487438122502598, 327385595415357: both sides of the
// Baida lane, left one grey rendered and older, right one ochre rubble; 939857436772589: Boccadifalco, ochre stone on the right and plain plaster on the left, 3 m (left out: the plaster side was not separable); 371833254151977, a pale limestone bank on Via Micciulla, is not done: the mapped wall there is not the one in the photo). The map has these walls as plain 2 m pieces (drawn as grey concrete) or as 1.3 m fences. Here they take the photographed stone and height. Collision stays as the map says.
// Not verified: wall heights are read by eye against the cars; the retaining wall of 159655079423084 (Baida, about 6 m, stone) has no mapped line and its side is not traced.
const RUBBLE = { h: 3.0, th: 0.55, ly: 'k', col: '#cfccc2', coping: '#8e897c' };
// Tommaso Natale, Via del Mandarino side (Mapillary 506405817340938, 540024630735806): a low wall of cream render with precast concrete lattice panels on it, bougainvillea and pines behind.
const TN_WALL = { h: 1.15, th: 0.3, ly: 'n', col: '#f0e9d6', coping: '#d8d0bc', rail: { s: 6, h: 1.1 } };
// Boccadifalco airfield boundary on Via Pitrè, north side (Mapillary 1080495162480530, 581184402765525, 149381423809037, 3932874780127246): a low pale concrete wall of about 0.8 m with a chain-link
// fence on it, trees behind. The map has these as plain railing fences. Only the three mapped lines along the north kerb are changed; the rest of the airfield boundary has no photo.
const AIRFIELD = { h: 0.8, th: 0.3, ly: 'j', col: '#d8d4c6', coping: '#c8c4b4', rail: { s: 2, h: 1.4 } };
// Round 6 (outskirts/sud/audit, pitre06 (-4076,666) 2997186427231387 and pitre07 (-4474,708) 3961586473894958): west of x -4000 the airfield side is a low concrete wall of about 0.8 m with weeds and
// dry scrub over it, no mesh; the south side at x -4500..-4370 is a low whitewashed wall of about 0.9 m with a hedge behind it. The game drew a 2.2 m lattice on the first and a 2.4 m panel wall on the second.
const AIRFIELD_LOW = { h: 0.8, th: 0.3, ly: 'j', col: '#d8d4c6', coping: '#c8c4b4', rail: { s: 2, h: 0.4 } };
const PITRE_SOUTH = { h: 0.9, th: 0.3, ly: 'n', col: '#e4dfd0', coping: '#cfc9b6' };
export const HILLS_STRETCHES = [
  { name: 'Via Pitre airfield fence 1', line: [-3750.4, 622.6, -3890.3, 637.0, -3975.3, 645.1, -4000.0, 648.2], look: AIRFIELD },
  { name: 'Via Pitre airfield fence 2', line: [-3575.3, 604.2, -3653.8, 611.8, -3736.1, 620.9], look: AIRFIELD },
  { name: 'Via Pitre airfield fence 3', line: [-4000.1, 648.2, -4026.4, 651.5, -4075.6, 656.0, -4242.9, 675.4, -4266.8, 677.9, -4295.5, 679.7], look: AIRFIELD_LOW },
  { name: 'Tommaso Natale lattice wall', line: [-3291, -7891, -3273, -7892], look: TN_WALL },
  { name: 'Tommaso Natale lattice wall 2', line: [-3273, -7900, -3273, -7889, -3210, -7887, -3207, -7913], look: TN_WALL },
];
// Round 4 (29 mapped walls sampled over the outskirts, Mapillary, outskirts/sud/hills/r4): the common post-war plot wall is a low render or concrete wall of about 1 m with chain link or green screen on it
// (505190610674127 Via Ugo La Malfa side, 1233207850448313, 901539260417291, 1396629124048091 CEP tram road: 190 m); one lane has a low pale render wall 1.3 m (119929170122320); one a rubble base with a black
// railing (245716793997370). Rubble stone walls were NOT common in the sample (none in the Ciaculli, Croceverde, Villagrazia, Resuttana, Sferracavallo or Mondello picks), so no zone rule: boxes on the sampled lanes only.
const LOWSTONE = { h: 1.0, th: 0.45, ly: 'k', col: '#cfccc2', coping: '#8e897c', rail: { s: 0, h: 1.1 } };
const LOWRENDER = { h: 1.3, th: 0.4, ly: 'n', col: '#cdc8b8', coping: '#b8b2a0' };
// Round 5 audit drive (outskirts/sud/audit): castelforte06 (-4029,-8828), Mapillary 1200930143696187: a rough fieldstone wall of about 2.5 m on the lane's left; villagrazia05 (-2345,3944), 174380521226783: a low stone-faced
// wall of about 1 m with a dark screen on it, the game had a 2 m wall that read as a green block.
const LANESTONE = { h: 2.5, th: 0.5, ly: 'k', col: '#cfccc2', coping: '#8e897c' };
const LOWSCREEN = { h: 1.0, th: 0.4, ly: 'k', col: '#cfccc2', coping: '#8e897c', rail: { s: 2, h: 1.0 } };
// calatafimi09 (-8302,5651), 798806337733217: a plastered garden wall of about 1.3 m with an iron railing, the game had a 4 m brick-faced wall; villagrazia04 (-2169,3584), 747417382589496: old stone walls of about 1.5 m;
// villagrazia02 (-1610,3180), 1012719985984944: render wall of about 1.2 m with iron railing and gate.
const GARDEN = { h: 1.3, th: 0.35, ly: 'n', col: '#e8dcc0', coping: '#d0c4a8', rail: { s: 0, h: 0.9 } };
const OLDSTONE = { h: 1.5, th: 0.5, ly: 'k', col: '#cfccc2', coping: '#8e897c' };
export const HILLS_AREAS = [
  { name: 'Via Pitre south side: low whitewashed wall', box: [-4510, 705, -4370, 730], look: PITRE_SOUTH, force: 1 },
  { name: 'Monreale road bend: plastered garden wall', box: [-8340, 5635, -8285, 5695], look: GARDEN, force: 1 },
  { name: 'Via Villagrazia lane 2: render wall with railing', box: [-1655, 3155, -1585, 3205], look: GARDEN, force: 1 },
  { name: 'Via Villagrazia lane 3: old stone walls', box: [-2200, 3555, -2145, 3650], look: OLDSTONE, force: 1 },
  { name: 'Via Castelforte lane (Sferracavallo): fieldstone wall', box: [-4115, -8935, -4040, -8860], look: LANESTONE, force: 1 },
  { name: 'Via Villagrazia lane: low stone wall with screen', box: [-2370, 3895, -2325, 3995], look: LOWSCREEN, force: 1 },
  { name: 'Lane 3599,2919: low wall with mesh', box: [3560, 2880, 3638, 2958], look: AIRFIELD, force: 1 },
  { name: 'Lane 5,2942: low wall with mesh', box: [-34, 2902, 44, 2982], look: AIRFIELD, force: 1 },
  { name: 'Lane 59,3474: low wall with mesh', box: [4, 3420, 114, 3528], look: AIRFIELD, force: 1 },
  { name: 'CEP tram road: low concrete wall with screen', box: [-5254, -1493, -5024, -1263], look: AIRFIELD, force: 1 },
  { name: 'Lane -4842,5720: low render wall', box: [-4890, 5672, -4794, 5768], look: LOWRENDER, force: 1 },
  { name: 'Centro Piccolo lane: rubble base with railing', box: [7668, 3406, 7792, 3530], look: LOWSTONE, force: 1 },
  { name: 'Baida lane', box: [-4720, 235, -4590, 380], look: RUBBLE },
];

// Viale Margherita di Savoia under the cliff (Mapillary 326586122409798, 1057664968435715, heading north on the east carriageway): a low wall of grey-white rubble faces the road
// at the foot of the white limestone, about 1 m, with the cliff above. Not in the map; traced as an offset of 6.8 m from the carriageway line (outskirts/sud/hills), as far as the photos show it.
import { EXTRA } from './wall-looks-sud.js';
const CLIFF_FOOT = { h: 1.0, th: 0.45, ly: 'k', col: '#cfccc2', coping: '#8e897c' };
EXTRA.push({ name: 'Viale Margherita di Savoia cliff wall', look: CLIFF_FOOT, line: [-2384.1, -7441.2, -2385.3, -7451.2, -2386.5, -7461.1, -2387.7, -7471.0, -2388.9, -7481.0, -2390.1, -7490.9, -2391.2, -7500.8, -2392.4, -7510.7, -2393.6, -7520.7, -2394.8, -7530.6, -2396.0, -7540.5, -2397.2, -7550.5, -2398.4, -7560.4, -2399.6, -7570.3, -2400.8, -7580.2, -2402.0, -7590.2, -2403.2, -7600.1, -2404.4, -7610.0, -2405.5, -7620.0, -2406.7, -7629.9, -2407.9, -7639.8, -2409.1, -7649.7, -2410.3, -7659.7, -2411.5, -7669.6, -2412.7, -7679.5, -2413.9, -7689.5, -2415.1, -7699.4, -2416.3, -7709.3, -2417.5, -7719.2, -2418.7, -7729.2, -2419.8, -7739.1, -2421.0, -7749.0] });
