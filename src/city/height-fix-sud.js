// South-east industrial belt (12 Dec, lane sud). Buildings the lidar pass gave exactly the 2.5 m floor (a roof it could not see) although the Esri aerial and street photos show a hall, a supermarket or a depot;
// HEIGHT_FORCE overrides measured heights too (HEIGHT_FIX in height-fix-ovest.js only touches unmeasured ones). Applied in applyDistrictHeights (src/city/districts.js), so the full tile, the low ring and
// the far city bake agree. Heights in metres above the foot.
import { STYLE_FIX, RETAIL } from './height-fix-ovest.js';
export const HEIGHT_FORCE = {
  w1248807669: 5.5,   // supermarket box in the Brancaccio estate (Esri aerial 3155,2320): a single-storey flat-roofed shop, car park in front
  w1248809801: 5.5,   // the same chain's supermarket at 5470,2192 (Esri aerial)
  w285398931: 8,      // large red-roofed shed on Via Messina Montagne (Esri aerial 5465,3443; Mapillary shows sheds of 6 to 9 m along that road)
  w182691137: 8,      // big box south-east of Forum Palermo, tagged depot, flat roof with skylights (Esri aerial 4577,3129); no street photo of it, height by comparison with the DIY store beside the Forum
  w368694575: 10,     // the big DIY store west of the Carini road, 11,086 m2 tagged 2.5 m (lmc-out-malls.js draws it at 10 m; this is the far ring's height)
  w80964932: 7,       // 15 x 10 m footprint tagged 21.4 m under the Via Giafar flyover at 1971,2884: Mapillary 816926195920763, 193948472568192, 545580190149806 show sheds and a billboard frame, nothing tall
  w80964845: 3.5,     // the 13 x 13 m box tagged 11.2 m at 1926,2963 stands as a four-storey tower in the game; Mapillary 791471111736873 (looking at it from the road) shows open ground with a bush and the sheds beyond, nothing tall
  w80964851: 7,       // the shed beside it, tagged 14.6 m (same photos: a single-storey shed with a canopy)
  w182688237: 10.8,   // the DIY store by the Forum, 9,440 m2 tagged 2.5 m (lmc-out-sud.js draws it at 10.8 m; far ring)
};
Object.assign(STYLE_FIX, {
  w182691137: 'ind',
  w285398931: 'ind',
});

// The car showroom on Via Belmonte Chiavelli (OSM w80951129, a 4.2 m `low` block): a single-storey glazed hall with a flat roof and a red steel frame, white fascia (Mapillary 251215456751862, 2275704502563372, from the road). Dressed as the retail style.
HEIGHT_FORCE.w80951129 = 5;
STYLE_FIX.w80951129 = 'ret';
RETAIL.w80951129 = ['ret_door', '#ece6dc'];
