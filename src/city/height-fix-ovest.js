// Heights read off street photos for buildings whose baked height is only the generic estimate (no lidar roof, no survey eave), so the low-detail extrusions agree with the landmark
// models of src/landmarks/lmc-out-ovest.js: id -> metres above the foot. Applied by applyDistrictHeights (src/city/districts.js).
export const HEIGHT_FIX = {
  w243920718: 8.6,   // Noce, the long school block on the Viale (generic 18 m, the photos show two storeys; Mapillary 1766975913832322, 1829550224217199, 373708542290520)
  w197367306: 11.5,  // the AMAT depot on Via Roccazzo (generic 21.4 m, the photos show a hall of about three storeys; Mapillary 570010243968341, 494981428613172)
};
