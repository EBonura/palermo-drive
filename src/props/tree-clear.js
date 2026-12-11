import { raveClears } from '../events/rave-ground.js';
import { dumpClears } from '../events/discarica-ground.js';
// Ground the generic trees of src/props/props.js keep clear of: [x, z, radius] in metres. A landmark that is a tree itself (the strangler figs of the Villa Garibaldi, src/landmarks/lmc-g.js)
// is the one tree there; the generic lumps under its crown only hide its aerial roots. The bollards that src/props/props.js sets along the edges of pavements keep clear of them too.
export const TREE_CLEAR = [
  [648, -224, 24],   // the giant fig, crown about 40 m wide
  [704, -168, 16],   // and the second one
  [279.5, 526.8, 3.6],   // the mouth of the Arco di Cutò (src/landmarks/lmc-cuto.js): the OSM palm of the palace courtyard is mapped 4 m out in the street, and the bollards would stand across the way in
  [-1767, -4038, 4.5],   // where the access road of the Stadio Renzo Barbera (the way in to its main entrance, src/landmarks/lmc-a.js) crosses the pavement of Viale del Fante
  [773.6, 152.8, 13], [780.7, 162.5, 14],   // the dancehall's stage and dance floor on the lawn of Piazza Magione (src/streetlife/dancehall.js SPOT): kept open for the Shakalab nights
];
export const treeCleared = (x, z) => { for (const c of TREE_CLEAR) if (Math.hypot(x - c[0], z - c[1]) < c[2]) return true; return raveClears(x, z) || dumpClears(x, z); };   // + the dance floor of the rave and its track (src/events/rave-ground.js), and the yard of the landfill mission (src/events/discarica-ground.js)
// Ground the 2D weeds of src/props/props.js keep off as well (the canes at the foot of a wall, the tufts of the lots): [x, z, radius]. A landmark that draws tended ground adds its circles
// (the stage, the pit and the stand of the Teatro di Verdura, src/landmarks/lmc-verdura.js). The weeds take no random numbers, so nothing else moves.
export const WEED_CLEAR = [];
export const weedCleared = (x, z) => { for (const c of WEED_CLEAR) if (Math.hypot(x - c[0], z - c[1]) < c[2]) return true; return false; };
