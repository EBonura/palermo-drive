// Outskirts, lane nord: per-building colours read off Mapillary street photos (id -> plaster colour, with the photo it was read from), added to the shared PHOTO_COL table
// (src/buildings/photo-colours.js) from here so that file stays untouched; imported for its side effect by src/landmarks/lmc-out-nord.js.
import { PHOTO_COL } from './photo-colours.js';

Object.assign(PHOTO_COL, {
  // The two 13-storey towers of Via Sferracavallo (Sferracavallo): cream plaster (Mapillary 219466336349714)
  w699195095: '#ece3c8', w699195096: '#ece3c8',
});
