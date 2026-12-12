// Heights (metres, eave to ground) of the buildings of the south-east outskirts that the map gives the generic 14 to 21 m of an unmeasured building and the photos and the Esri aerial show are low.
// OSM id -> height. Used by applyDistrictHeights (src/city/districts.js), which both the low-detail ring and the full tiles go through, so a building keeps its size as you approach.
export const OUT_EST_H = {
  w1560815549: 3.3,   // "Oreto": a walled plot of bare earth (Esri aerial, Mapillary 3894947937253805, 527322622308806): the wall is drawn by src/landmarks/lmc-out-est.js, this is the far ring's height
  w1463733334: 2.9,   // "Trinacria Gas": an open gravel yard behind a tan wall (Esri aerial, Mapillary 2682523525381441): same
  w80964890: 9,       // a one-storey logistics shed with truck docks and a flat roof, trailers parked at it (Esri aerial 1753,2990; its neighbours are sheds too)
  w80978207: 8.1,     // old two-storey houses with pitched tiled roofs in a village lane (Esri aerial 1392,3542); the lidar-measured house next to it is 8.1 m
  w346035149: 5,      // Roccella station: two long low canopies over the platforms, no walls (Esri aerial 4067,3141)
};
