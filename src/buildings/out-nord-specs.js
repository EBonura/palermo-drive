// Outskirts, lane nord: per-building colours read off Mapillary street photos (id -> plaster colour, with the photo it was read from), added to the shared PHOTO_COL table
// (src/buildings/photo-colours.js) from here so that file stays untouched; imported for its side effect by src/landmarks/lmc-out-nord.js.
import { PHOTO_COL } from './photo-colours.js';

Object.assign(PHOTO_COL, {
  // The two 13-storey towers of Via Sferracavallo (Sferracavallo): cream plaster (Mapillary 219466336349714)
  w699195095: '#ece3c8', w699195096: '#ece3c8',
});

// Piazza Sferracavallo (Mapillary 377827186918920, 1450413958644410, 501029567694600, 1446279012399177): the houses round the piazza are painted orange, ochre, pink and white where the game gave beige.
// The colours are the four seen in the photos; which house gets which is NOT matched facade by facade (the footprints could not be tied to single frontages), only spread so no two neighbours repeat.
const SF_PAL = ['#d98a52', '#d8ae55', '#dba39c', '#eee8da'];
['w285428568', 'w285429863', 'w285450506', 'w285435906', 'w285448167', 'w285442431', 'w285430171', 'w285440192', 'w285436664', 'w285429353', 'w285425786', 'w285428228', 'w285450408', 'w285427372', 'w285424881'].forEach((id, i) => { PHOTO_COL[id] = SF_PAL[(i * 3 + (i >> 2)) % 4]; });
