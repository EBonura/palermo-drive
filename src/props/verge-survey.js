// Points estimated along the photographed side of each road. The placement
// pass checks the live mask and occupancy before committing each instance.
// Mapillary 475162747245931. Beyond the hedge and gate, an irregular
// evergreen crown line backed by narrow cypresses on Via di Blasi.
const blasi = [
  [-4022.6,-1041.9,'tree',1.09], [-4018,-1039,'holm',1.16],
  [-4018.5,-1034.7,'cypress',.95], [-4011.8,-1035.2,'holm',1.24],
  [-4012,-1030,'cypress',1.05], [-4004.5,-1029.9,'tree',1.25],
  [-3997.2,-1025.7,'holm',1.12], [-3992,-1022,'tree',1.25],
  [-3985,-1019,'cypress',.92], [-3979,-1015,'holm',1.28],
];
// Mapillary 1137241550078849. Dense, rounded foliage behind the parked
// row on the north side of Via dell'Orsa Maggiore, with a gap by the lamps.
const orsa = [
  [224,2410,'holm',1.1], [230,2409,'holm',1.25],
  [236,2410,'tree',1.36], [248,2408,'tree',1.18], [256,2409,'holm',1.2],
];

export function surveyVerge(x0,z0) {
  if (z0===-1500 && (x0===-4500 || x0===-4000)) return blasi;
  if (z0===2000 && x0===0) return orsa;
  return null;
}
