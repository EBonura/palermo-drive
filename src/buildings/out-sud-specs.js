// Outskirts, lane sud: per-building colours read off Mapillary street photos (id -> plaster colour, with the photo it was read from), added to the shared PHOTO_COL table
// (src/buildings/photo-colours.js) from here so that lane's file stays untouched; imported for its side effect by src/landmarks/lmc-out-sud.js.
import { PHOTO_COL } from './photo-colours.js';

Object.assign(PHOTO_COL, {
  // Via Villagrazia, the IACP blocks at the junction with Via Dante's side street: orange-ochre plaster under a low roof (473839383842960)
  w44845213: '#e5aa50', w44845215: '#e5aa50',
  // Corso Tukory, the Istituto behind the white church on the corner: pale yellow plaster (507762380256379)
  w338047583: '#e3cb86',
  // Via Oreto at the Villagrazia roundabout, salmon blocks along the avenue (1828105270700147)
  w80711219: '#d6a289', w80717796: '#d6a289',
  // Corso Calatafimi towards Mezzomonreale: the tall slabs are terracotta and brick-red with long balcony runs (Mapillary 479641206575375, 913034249552130, 206029257872354)
  w81410872: '#a85a40', w81943240: '#a85a40', w81410932: '#c08058',
  // Via Belmonte Chiavelli, the towers on the Bonagia side: brick orange-brown (2015674958588682, 218498116478397)
  w80933108: '#a8643f', w80933136: '#a8643f', w80933341: '#a8643f', w80933246: '#a8643f',
});
