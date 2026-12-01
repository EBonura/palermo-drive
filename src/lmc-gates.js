// City landmarks: the drivable city gates. Registered in src/landmarks-city.js.
//  - Porta Nuova: the model is in src/landmarks.js (centro), this file only gives it its collision (the two piers, the passage stays open)
//  - Porta dei Greci: the gate block of the Palazzo Forcella De Seta, a round arch through a three-storey block with pointed windows
//  - Porta Sant'Agata: the rough Norman wall with a pointed arch beside the Piazza Porta Sant'Agata
// Porta Felice (src/landmarks.js) stays two open pylons; Porta Carini (below) and Porta di Vicari (src/lmc-r2-g1.js) are pairs without a lintel: no arch to drive through.
// Collision is 2D against wall segments (src/vehicle.js): a landmark can hand world.js `walls` ([x0,z0,x1,z1]) and `dropWalls` (building ids whose
// footprint walls are not registered), so the passages are open for the car and the piers still block it.
// Checked against Wikimedia Commons photos (Category:Porta dei Greci, Category:Porta Sant'Agata (Palermo), Category:Porta Nuova (Palermo)) and the OSM
// tunnel=building_passage way "Porta dei Greci" (the road under the block).
import { landmarkPackage } from './landmarks/package-builder.js';
import { ringSegs } from './lmc-kit.js';

// ---------------------------------------------------------------------------------------------------
// geometry helpers
// ---------------------------------------------------------------------------------------------------
// local frame at c facing n (the passage axis): local +z along n, local +x = lateral (n.z, -n.x), as frame() in lmc-kit
const W2 = (c, n, lx, lz) => [c[0] + lx * n[1] + lz * n[0], c[1] - lx * n[0] + lz * n[1]];
const rectRing = (c, n, x0, x1, z0, z1) => [W2(c, n, x0, z0), W2(c, n, x1, z0), W2(c, n, x1, z1), W2(c, n, x0, z1)];
const flatTo = (pts) => pts.map(p => [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]);
const segsOf = (...rings) => rings.flatMap(r => ringSegs(flatTo(r)));
// the walls of a passage: the outlines of its two piers
const pierWalls = (c, n, hw, W, D) => segsOf(rectRing(c, n, -W / 2, -hw, -D / 2, D / 2), rectRing(c, n, hw, W / 2, -D / 2, D / 2));

// ---------------------------------------------------------------------------------------------------
// Porta Nuova: collision only. The model (landmarks.js) stands on the OSM footprint w815701117 (18 x 18 m, axis along the Corso, ENE); its
// 5.8 m wide passage is cut right through. The footprint's own walls would close the street, so they are dropped and the two piers replace them.
// ---------------------------------------------------------------------------------------------------
export const NUOVA = { c: [-750.8, 395.6], n: [0.907, -0.42], W: 18.0, D: 18.0, PW: 5.8, PH: 8.6 };
export const PORTA_NUOVA = {
  name: 'Porta Nuova (passage)', x: NUOVA.c[0], z: NUOVA.c[1], radius: 30, skipIds: [], dropWalls: ['w815701117'],
  walls: pierWalls(NUOVA.c, NUOVA.n, NUOVA.PW / 2, NUOVA.W, NUOVA.D),
  build: () => null,
};

// ---------------------------------------------------------------------------------------------------
// Porta dei Greci: the passage under the palace block between Piazza della Kalsa and the Foro Italico (OSM tunnel way from (1109.5,-43.1) to
// (1120.2,-52.6), 14.3 m). Round arch about 5.6 m wide and 6.4 m high in a plastered block 19 m wide and 17 m tall (two red and one green pointed window
// over the arch, a group of pointed lights on the top storey), flanked by lower wings that carry on along the OSM strip.
// ---------------------------------------------------------------------------------------------------
export const PORTA_GRECI = landmarkPackage('landmark-porta-dei-greci');

// ---------------------------------------------------------------------------------------------------
// Porta Sant'Agata: a 14 m stretch of the rough Norman wall of blocks and tuff, 8.4 m tall, 2.4 m thick, with the pointed arch (3.6 m wide, 5.2 m to
// the crown, a plain ring of voussoirs round it). It stands at the south edge of Via Cesare Battisti where the OSM footway "Piazza Porta Sant'Agata" meets the
// street; OSM has no object for the wall, so the position comes from the Commons photo geotags and Wikidata (38.1095 N 13.3617 E), good to a few metres.
// ---------------------------------------------------------------------------------------------------
export const PORTA_SANT_AGATA = landmarkPackage('landmark-porta-sant-agata');

// ---------------------------------------------------------------------------------------------------
// Porta Carini (Via Porta Carini at the Capo market): not an arch but two baroque pylons facing each other across the street, 7 m apart, pilastered shafts
// under a heavy cornice, a stone balustrade and an urn at each corner (Commons: Porta Carini (Palermo) 19 06 2026, Porta Carini - panoramio). OSM has both
// as small building footprints (w566758785, w279884676); their own walls stay, the street between them is open.
// ---------------------------------------------------------------------------------------------------
export const PORTA_CARINI_W = landmarkPackage('landmark-porta-carini');
export const PORTA_CARINI_E = landmarkPackage('landmark-porta-carini', { variant: 'east' });

export const GATES = [PORTA_NUOVA, PORTA_GRECI, PORTA_SANT_AGATA, PORTA_CARINI_W, PORTA_CARINI_E];
