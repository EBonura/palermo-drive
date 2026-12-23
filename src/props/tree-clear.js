import { raveClears } from '../events/rave-ground.js';
import { dumpClears } from '../events/discarica-ground.js';
import { cemCleared } from './cemetery-props.js';   // the grave fields and cypress strips of the big cemeteries
import { FlatGrid } from '../core/flat-grid.js';
// Ground the generic trees of src/props/props.js keep clear of: [x, z, radius] in metres. A landmark that is a tree itself (the strangler figs of the Villa Garibaldi, src/landmarks/lmc-g.js)
// is the one tree there; the generic lumps under its crown only hide its aerial roots. The bollards that src/props/props.js sets along the edges of pavements keep clear of them too.
// Preserve planted edges but leave a continuous path between each
// school gate and its porch. Both tree and weed lookups are spatially indexed.
const schoolWalks = [];
for (const [x,z,n,m,length] of [
  [1068.5,2450.176,-.464,-.886,13], [-2670.9,-3230.31,.543,.84,22],
  [-2822.45,-3187.4,-.43,-.903,26], [3520.8,3937.35,.756,.655,9],
]) {
  for(let t=1;t<length+1;t+=3) schoolWalks.push([x+t*n,z+t*m,2.45]);
}
export const TREE_CLEAR = [
  ...schoolWalks,
  [507,645,21], // covered ticket hall, Palermo Centrale
  [648, -224, 24],   // the giant fig, crown about 40 m wide
  [704, -168, 16],   // and the second one
  [279.5, 526.8, 3.6],   // the mouth of the Arco di Cutò (src/landmarks/lmc-cuto.js): the OSM palm of the palace courtyard is mapped 4 m out in the street, and the bollards would stand across the way in
  [-1767, -4038, 4.5],   // where the access road of the Stadio Renzo Barbera (the way in to its main entrance, src/landmarks/lmc-a.js) crosses the pavement of Viale del Fante
  // The tall point on Guadagna renders as a giant palm through the balconies (zs22).
  [449,1477,1.2],
  // Via Villagrazia to Via Altofonte, Mapillary 160753756050074.
  // The pavement runs directly along the balconies, without a tree row.
  [-2845,4730,11], [-2852,4744,11], [-2859,4758,11], [-2866,4772,11],
  // Maqueda south, photograph 835577393764395. Keep the café
  // frontage clear of procedural palms, preserving the courtyard behind.
  [128.6,231.2,5.1], [134.4,242.6,5.4],
  [773.6, 152.8, 13], [780.7, 162.5, 14],   // the dancehall's stage and dance floor on the lawn of Piazza Magione (src/streetlife/dancehall.js SPOT): kept open for the Shakalab nights
  // North tip of the southern mole (Esri World Imagery z18/101000/140809
  // and 101001/140809): rock armour beside the sea wall. Four canopy
  // detections here grew a giant fig through the wall. Keep the quay bollards.
  [939, -1037, 12], [941, -1005, 3],
];
// Diga Foranea's final straight, from the end of the existing harbour
// exclusions to the outer tip. Bare concrete in Esri World Imagery (z18).
// Follow the outer edge, where the survey places a row of phantom trees.
const mole = Array.from({length: 13}, (_,i) => [1323 + 30*i, -1123 + 31.5*i, 25]);
TREE_CLEAR.push(...mole);
// The lists grow to thousands of circles once the railways add a corridor along every track, and every tree, bollard and weed of every tile asks, so a list is looked up through a 32 m grid
// (rebuilt when the list has grown): inAny(list, x, z, from) says whether a circle of the list at index `from` or later holds the point.
const GRID = 32, IDX = new Map();
export function inAny(list, x, z, from = 0) {
  let ix = IDX.get(list);
  if (!ix || ix.n !== list.length) {
    ix = { n: list.length, m: null };
    ix.m = new FlatGrid(add => list.forEach((c, i) => { for (let gx = Math.floor((c[0] - c[2]) / GRID); gx <= Math.floor((c[0] + c[2]) / GRID); gx++) for (let gz = Math.floor((c[1] - c[2]) / GRID); gz <= Math.floor((c[1] + c[2]) / GRID); gz++) add(gx * 100003 + gz, i); }));
    IDX.set(list, ix);
  }
  const { at, items } = ix.m, cell = ix.m.cell(Math.floor(x / GRID) * 100003 + Math.floor(z / GRID));
  if (cell >= 0) for (let q = at[cell], end = at[cell + 1]; q < end; q++) { const i = items[q]; if (i < from) continue; const c = list[i], dx = x - c[0], dz = z - c[1]; if (dx * dx + dz * dz < c[2] * c[2]) return true; }
  return false;
}
export const treeClearedBase = (x, z) => { if (inAny(TREE_CLEAR, x, z)) return true; return raveClears(x, z) || dumpClears(x, z); };
export const treeCleared = (x, z) => treeClearedBase(x, z) || cemCleared(x, z);   // (the cemeteries plant their own cypresses: src/props/cemetery-props.js)   // + the dance floor of the rave and its track (src/events/rave-ground.js), and the yard of the landfill mission (src/events/discarica-ground.js)
// Ground the 2D weeds of src/props/props.js keep off as well (the canes at the foot of a wall, the tufts of the lots): [x, z, radius]. A landmark that draws tended ground adds its circles
// (the stage, the pit and the stand of the Teatro di Verdura, src/landmarks/lmc-verdura.js). The weeds take no random numbers, so nothing else moves.
export const WEED_CLEAR = [...mole, ...schoolWalks];
// Regularly swept pedestrian pavements. Leave the planted troughs.
for (let z=211;z<=273;z+=9) WEED_CLEAR.push([15.7+.51*z,z,8]);
for (let z=-336;z<=-270;z+=9) WEED_CLEAR.push([15.7+.51*z,z,8]);
// Low ground by the sea where the photos show scrub (circles x, z, radius): the lot weeds grow here although the ground is under the 1.6 m that counts as shore elsewhere, down to 0.25 m.
export const SHORE_SCRUB = [];
export const shoreScrub = (x, z) => inAny(SHORE_SCRUB, x, z);
export const weedCleared = (x, z) => inAny(WEED_CLEAR, x, z);
// Benches of the map that a landmark models itself: [x, z, radius]. Their place stays taken, the generic bench is not drawn (the tiled seats of the Foro Italico, src/landmarks/lmc-foro-seafront.js).
export const OWN_BENCH = [];
export const benchModelled = (x, z) => inAny(OWN_BENCH, x, z);
