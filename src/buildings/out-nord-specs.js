// Outskirts, lane nord: per-building colours read off Mapillary street photos (id -> plaster colour, with the photo it was read from), added to the shared PHOTO_COL table
// (src/buildings/photo-colours.js) from here so that file stays untouched; imported for its side effect by src/landmarks/lmc-out-nord.js.
import { PHOTO_COL } from './photo-colours.js';
import SPECS from '../../assets/facades/specs.js';

Object.assign(PHOTO_COL, {
  // The two 13-storey towers of Via Sferracavallo (Sferracavallo): cream plaster (Mapillary 219466336349714)
  w699195095: '#ece3c8', w699195096: '#ece3c8',
});

// Piazza Sferracavallo (Mapillary 377827186918920, 1450413958644410, 501029567694600, 1446279012399177): the houses round the piazza are painted orange, ochre, pink and white where the game gave beige.
// The colours are the four seen in the photos; which house gets which is NOT matched facade by facade (the footprints could not be tied to single frontages), only spread so no two neighbours repeat.
const SF_PAL = ['#d98a52', '#d8ae55', '#dba39c', '#eee8da'];
['w285428568', 'w285429863', 'w285450506', 'w285435906', 'w285448167', 'w285442431', 'w285430171', 'w285440192', 'w285436664', 'w285429353', 'w285425786', 'w285428228', 'w285450408', 'w285427372', 'w285424881'].forEach((id, i) => { PHOTO_COL[id] = SF_PAL[(i * 3 + (i >> 2)) % 4]; });

// Via Vergine Maria (Mapillary 4 street photos near 715,-5393, see the lane sheets): the houses along the street are 3 to 5 storey cream and white plastered blocks with balconies and plain doors or
// garage shutters below; the game drew them yellow with red-striped shop fronts. Heights are the lidar ones already in the tiles (8 to 16 m), so only the look is set: plain residential style, cream plaster,
// mixed ground floors, balconies on alternate bays. Which block is which cream is not matched facade by facade.
for (const id of ['w278477672', 'w278478497', 'w278479332', 'w278803483', 'w278804588', 'w1303397950', 'w1303397952', 'w278803260', 'w278800649', 'w278475231', 'w278477024', 'w278478348'])
  SPECS[id] = { style: 'res', ground: 'mixed', balc: 'alt', col: id.charCodeAt(id.length - 1) % 2 ? '#ebe2cc' : '#f1ede2', grime: 0.3 };

// Isola delle Femmine square (Mapillary c29): two-storey houses, yellow and peach plaster (the red brick came from the baked roof colour).
SPECS.w263128727 = { style: 'res', ground: 'mixed', balc: 'alt', col: '#e4c66a', grime: 0.3 };
SPECS.w263128751 = { style: 'res', ground: 'mixed', balc: 'alt', col: '#ecc0a0', grime: 0.3 };
SPECS.w1027609193 = { style: 'res', ground: 'blind', balc: 'none', col: '#efd48a', grime: 0.3 };
// Via Vergine Maria, round 5 (n-vergine4.jpg, three photos): the right side of the street (east, the tonnara side) is one long plain rendered wall with a few gates and no shops; the left side has low houses
// with roller shutters and few shops. Heights stay the lidar ones; only the ground floors and balconies change. (Replaces the round 4 'mixed' ground floors of the right side.)
for (const id of ['w278477024', 'w278479332', 'w278803483', 'w278804588', 'w1303397950', 'w1303397952', 'w278803260', 'w278800649', 'w278475231', 'w278478497'])
  SPECS[id] = { style: 'res', ground: 'blind', balc: 'none', col: id.charCodeAt(id.length - 1) % 2 ? '#ece1c8' : '#f1ebdd', grime: 0.35 };
for (const id of ['w278478348', 'w278477672', 'w1303397966', 'w278800495', 'w1303400285', 'w278475802', 'x25531'])
  SPECS[id] = { style: 'res', ground: 'rustic', balc: 'alt', col: id.charCodeAt(id.length - 1) % 2 ? '#e9dcc0' : '#efe4cf', grime: 0.4 };
['w627110229', 'w263128735', 'w263128755', 'w263128719'].forEach((id, i) => { SPECS[id] = { style: 'res', ground: 'mixed', balc: 'alt', col: ['#e4c66a', '#ecc0a0', '#efd48a', '#e8b890'][i], grime: 0.3 }; });
