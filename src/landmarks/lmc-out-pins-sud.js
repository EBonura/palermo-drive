// Outskirts, lane sud, start-pin polish (12 Dec 2026): things the Mapillary photos show at a map start pin that the tiles drew as a generic block.
// 1. Chiesa di Sant'Antonio, Monreale (OSM w153253769, Via Roma pin): Mapillary 1168968950244509 and 1781823365322005 show a pale plaster front with
//    pilasters and a baroque portal with a curved pediment and an oval window over it, facing the small square at the south-east corner (the
//    edge seen head on from both cameras). The parametric baroque front of src/landmarks/lmc-churches.js has that portal; the height is lowered from the tile 19.9 m to 13 m, read against the cars and the neighbours in the photos, the front width follows the 10.6 m edge.
import { makeChurch } from './lmc-churches.js';

const SANT_ANTONIO = ['w153253769', "Chiesa di Sant'Antonio (Monreale)", [-6193.1, 3725.1, -6179.9, 3714.5, -6173.2, 3722.7, -6186.5, 3733.3], [-6176.55, 3718.6, 0.78, -0.63, 10.6], 13, 194, 'baroque'];

export const OUT_PINS_SUD = [makeChurch(SANT_ANTONIO)];
