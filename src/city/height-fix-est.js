// Heights (metres above the foot) of buildings of the south-east outskirts that the map gives the generic 14 to 21 m of an unmeasured building and the photos and the Esri aerial show are low.
// Added to HEIGHT_FIX of src/city/height-fix-ovest.js, which applyDistrictHeights (src/city/districts.js) applies, so the low-detail ring and the full tiles agree.
import { HEIGHT_FIX, STYLE_FIX } from './height-fix-ovest.js';
Object.assign(HEIGHT_FIX, {
  w1560815549: 3.3,   // "Oreto": a walled plot of bare earth (Esri aerial, Mapillary 3894947937253805, 527322622308806): the wall is drawn by src/landmarks/lmc-out-est.js, this is the far ring's height
  w1463733334: 2.9,   // "Trinacria Gas": an open gravel yard behind a tan wall (Esri aerial, Mapillary 2682523525381441): same
  w80964890: 9,       // a one-storey logistics shed with truck docks and a flat roof, trailers parked at it (Esri aerial 1753,2990)
  w80978207: 8.1,     // old two-storey houses with pitched tiled roofs in a village lane (Esri aerial 1392,3542); the lidar-measured house beside it is 8.1 m
  w346035149: 5,      // Roccella station: two long low canopies over the platforms, no walls (Esri aerial 4067,3141)
  // round 2 (12 Dec): every building over 800 m2 with no measured roof outside the old centre (x >= -1500, more than 2 km from the origin) read off the Esri aerial; sheds, halls, a supermarket, a market, a sports hall, yards and the two-storey village rows of the far south (2100..3100, 7100..7800)
  'w1080653842': 10,   // logistics/warehouse hall with solar panels, white and red roofs, flat; shadow short (Esri aerial)
  'w1301208860': 9,   // industrial shed with solar roof and yard of trailers (Esri aerial)
  'w48053688': 9,   // school with sports courts beside it: stepped flat roofs, two to three storeys (Esri aerial)
  'w80836392': 6.5,   // walled farm courtyard in a citrus grove, low buildings round a yard (Esri aerial)
  'w35152503': 6.5,   // Lidl: single-storey supermarket, flat roof with solar panels, car park (Esri aerial)
  'w1301208848': 9,   // long industrial shed with shallow pitched roof (Esri aerial)
  'w80588845': 7,   // Mercato Ortofrutticolo: low market hall and sheds, flat roofs (Esri aerial)
  'w922048566': 9,   // sports hall (palestra): one tall flat-roofed volume with solar panels, pitch next to it (Esri aerial)
  'w876232663': 10,   // large hall with a white flat roof and a car park (palazzetto type), neighbours throw longer shadows (Esri aerial)
  'w1301208847': 9,   // industrial shed with solar panels (Esri aerial)
  'w1301208915': 9,   // industrial vaulted shed, trucks at the dock (Esri aerial)
  'w80933186': 4,   // ruined walls and sheds on rough ground, no real building (Esri aerial)
  'w80588924': 6,   // low shed and lean-to on open ground (Esri aerial)
  'w1301208925': 9,   // big hall with a red pitched roof, set in a yard (Esri aerial)
  'w80814279': 8,   // flat-roofed box in a fenced yard with parked cars (Esri aerial)
  'w1301208841': 8,   // industrial shed with solar panels (Esri aerial)
  'w44729964': 11,   // pitched-roof hall (church-like) with a car park (Esri aerial)
  'w1301208879': 9,   // white flat-roofed industrial box in a fenced plot (Esri aerial)
  'w1301208873': 8,   // vaulted industrial shed (Esri aerial)
  'w1301208861': 7,   // low flat-roofed annex of a larger building (Esri aerial)
  'w81132061': 3,   // open gravel yard with a few parked machines, no building (Esri aerial)
  'w546273605': 7,   // shed with a long pitched roof on a street corner (Esri aerial)
  'w80964946': 7,   // red-roofed shed and white lean-to, truck yard (Esri aerial)
  'w49681355': 7,   // detached villa with a pool (Esri aerial)
  'w48051566': 9,   // row of three-storey terraced houses on a car-park street (Esri aerial)
  'w48051577': 9,   // row of terraced houses with pitched roofs (Esri aerial)
  'c379301.2833': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379486.2958': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379505.2977': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379510.2982': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379089.2686': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379472.2944': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c358680.2605': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379193.2765': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379489.2961': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379426.2902': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379435.2911': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c358618.2553': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379515.2987': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379465.2941': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c358617.2552': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379237.2786': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379456.2932': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379458.2934': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379519.2991': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379463.2939': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379433.2909': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c358631.2563': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379520.2992': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379487.2959': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379521.2993': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c358679.2604': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c358623.2556': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379479.2951': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379451.2927': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379490.2962': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379473.2945': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c358639.2570': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c358973.2624': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379452.2928': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379232.2781': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379514.2986': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379091.2688': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379436.2912': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379491.2963': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379284.2825': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379518.2990': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379267.2813': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379457.2933': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379261.2809': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379471.2943': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379483.2955': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c358632.2564': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c358637.2568': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379260.2808': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c358659.2587': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379236.2785': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c358429.2478': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379507.2979': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379466.2942': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379522.2994': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379527.3000': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
  'c379192.2764': 9,   // row of two-storey tile-roofed village houses, short shadows in narrow streets (Esri aerial)
});

// Sheds and halls drawn as sheds ('ind'), flat slabs and yards as 'low' (hook in buildings.js before chooseStyle). Schools are left to src/landmarks/schools-data.js.
Object.assign(STYLE_FIX, {
  'w80643698': 'res',   // Corso dei Mille at (3963,2460), 173 m of one outline: the lidar height (8.9 m) is right, the photo (Mapillary 799878884066371) shows two and three storey houses, the shed wall was wrong
  'w1080653842': 'ind',
  'w1301208860': 'ind',
  'w48053688': 'low',
  'w80836392': 'low',
  'w35152503': 'ind',
  'w1301208848': 'ind',
  'w80588845': 'ind',
  'w922048566': 'ind',
  'w876232663': 'ind',
  'w1301208847': 'ind',
  'w1301208915': 'ind',
  'w80933186': 'low',
  'w80588924': 'ind',
  'w1301208925': 'ind',
  'w80814279': 'ind',
  'w1301208841': 'ind',
  'w1301208879': 'ind',
  'w1301208873': 'ind',
  'w1301208861': 'ind',
  'w81132061': 'low',
  'w546273605': 'ind',
  'w80964946': 'ind',
});
