// Plaster colours read off street photos, building by building (the outskirts pass, December 2026): OSM id -> colour, used like an OSM building:colour (src/buildings/buildings.js).
// Each entry names the photo it was read from (Mapillary image id), so it can be checked again. Colours are albedo, like the zone palettes of src/city/districts.js.
export const PHOTO_COL = {
  // Via Roma from the Procida crossing, pale limestone and warm render (2098460533640389).
  'r4779697.0': '#e1dacd',
  w279882967: '#ded5c5',
  w279883938: '#dfd1c0',
  'r2071045.0': '#ecc4b8',   // Ospedale dei Bambini: a peach plaster front (Mapillary 488981212444419, Via dei Cantieri side)
  w80717352: '#b8c392',   // Brancaccio, the six-storey block on the corner of the forecourt: sage green with white parapets (1954059548092071, 144532240980506)
  // Borgo Nuovo
  w82092912: '#e0b650',   // the bright yellow palazzina on the right (2966136733615608, 347456290311059)
  w279328656: '#e2aa8a',  // low peach house on the left (2966136733615608)
  'r3714618.0': '#dba698',   // the pink house after it (2966136733615608)
  w338065766: '#c98a6a',  // terracotta block with white balconies on the left (303023124784107)
  w279324246: '#ecdc96',  // cream yellow block on the right (303023124784107)
  w279329036: '#d9c9a8',  // tan block on the right (155883649875272)
  w338065773: '#efe6d2',  // off-white block on the left (155883649875272)
  w279323031: '#dcb898',  // pinkish tan palazzina with green balcony rails (177357647603554)
  w279327301: '#ecdc96',  // pale yellow houses on the right (3942193705860578)
};
