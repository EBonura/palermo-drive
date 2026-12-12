// Roof colours read off the Esri World Imagery aerial for the buildings round the Liceo Cannizzaro (x -1300..-460, z -2800..-1960) whose game roof contradicted it (outskirts lane est, 12 Dec 2026).
// The game decides tiled pitched roof or flat terrace from `rc`, the orthophoto colour baked in the tile (src/city/roof-want.js): where `rc` is missing or reads the wrong family the value here replaces it
// (applied with the height fixes in applyDistrictHeights, src/city/districts.js). 'tile' = warm terracotta, 'flat' = grey or white terrace. Taken from the mean colour of the pixels well inside each footprint.
// Slivers: footprints under 1.6 m wide (mean width 2 A / perimeter) and over 6 m tall round the school, which stood as paper-thin walls between the blocks in the overhead view.
// None has a twin of its own height, so they are not duplicates, only strips of party wall or gaps mapped as buildings; they carry a lidar roof, so HEIGHT_FIX cannot remove them: districts.js drops these ids.
export const SLIVERS = new Set(['w278476161', 'w278477117', 'w278801125', 'w278476594', 'w278803350', 'w278802350', 'w278801221']);

export const ROOF_RC = {
  'w278478162': '9e9c96',   // aerial: flat roof
  'w990890861': '8e6e51',   // aerial: tile roof
  'w278804367': '8e8983',   // aerial: flat roof
  'w275296844': 'd5d4cf',   // aerial: flat roof
  'w278477113': 'b08a6f',   // aerial: tile roof
  'w278477331': '878580',   // aerial: flat roof
  'w278479125': 'cea77f',   // aerial: tile roof
  'w278802192': '9e815f',   // aerial: tile roof
  'w278802331': '686b62',   // aerial: flat roof
  'r3706678.0': '807e7b',   // aerial: flat roof
  'x43430': 'af8560',   // aerial: tile roof
  'w278476440': 'a86d61',   // aerial: tile roof
  'w278476815': 'b1896d',   // aerial: tile roof
  'w278477452': '956b5e',   // aerial: tile roof
  'w278802773': 'cf8765',   // aerial: tile roof
  'w278802997': '61605b',   // aerial: flat roof
  'w278803206': '64625e',   // aerial: flat roof
  'w278804115': 'bdbcb5',   // aerial: flat roof
  'w278477300': 'b38365',   // aerial: tile roof
  'w278477633': 'a97759',   // aerial: tile roof
  'w278804660': 'b57253',   // aerial: tile roof
  'w1058359884': 'b97f5f',   // aerial: tile roof
  'w1058359885': 'b37d5f',   // aerial: tile roof
  'w1168147364': 'c6997e',   // aerial: tile roof
  'x43075': '7c5d46',   // aerial: tile roof
  'w278478310': '5b5a57',   // aerial: flat roof
  w278475699: 'c8644f',   // the long school hall: a red ribbed roof, strips about 5 m apart along the long side (aerial; src/buildings/ind-roofs.js draws the teeth)
};

// Car parks the aerial shows as tarmac with parked cars (and some trees at the edges) inside the blocks round the school; the map data leaves them bare ground, which the game paints as bleached sand.
// They join the street layer as asphalt when their tile loads (src/city/world.js), as signage.asphalt does. Corners read off the Esri aerial, x east, z south, metres from the Quattro Canti.
export const CAR_PARKS = [
  [-796, -2431, -750, -2431, -749, -2382, -796, -2384],   // behind the Liceo Cannizzaro, between Via Arimondi and the white block
  [-680, -2701, -641, -2701, -641, -2658, -680, -2658],   // the lot north of Via Pindemonte
  [-622, -2423, -597, -2423, -597, -2386, -622, -2386],   // beside the filling station
  [-587, -2383, -565, -2383, -565, -2358, -587, -2358],
];
const tileOf = (x, z) => Math.floor(x / 500) + '_' + Math.floor(z / 500);
export function addCarParks(d, id) {
  if (!d.streets) return;
  for (const p of CAR_PARKS) {
    let x = 0, z = 0; for (let i = 0; i < p.length; i += 2) { x += p[i]; z += p[i + 1]; }
    if (tileOf(x / (p.length / 2), z / (p.length / 2)) === id) (d.streets.asphalt = d.streets.asphalt || []).push([p]);
  }
}
