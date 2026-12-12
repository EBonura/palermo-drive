// Stations that differ clearly from the kit, keyed by the first fuel point of the tile (rounded "x,z"): L and D (canopy length and depth, m), I (islands). Read by the planner (fuel-plan.js) only.
// From the Esri aerial (0.24 m/px, outskirts/nord/fuel/aer*.jpg) and the street photos: the Eni at 517,3078 has a canopy about 19 by 14 m over three pump lines; the Q8 stations at 848,-3698 and 3323,1611 have a
// small canopy of about 10 by 7 m over one island, next to the street.
// Round 2, from the aerial (aer-extra.jpg) beside street photos: 811,-3916 (Via Papa Sergio Primo) a canopy about 17 by 9 m; 3817,1836 (Via Messina Marine) two small canopies about 8 m square, one island each; -3965,2010
// (a Q8 on Viale Regione Siciliana, photo 151792943619483) a large canopy about 22 by 13 m over three lines. The stations of Via Leonardo da Vinci and Corso Calatafimi show no canopy on the aerial that can be measured: kit sizes.
export const OVERRIDE = { '811,-3916': { L: 17, D: 9, I: 2 }, '3817,1836': { L: 8, D: 7, I: 1 }, '-3965,2010': { L: 22, D: 13.1, I: 3 }, '517,3078': { L: 19, D: 13.1, I: 3 }, '848,-3698': { L: 10, D: 7.5, I: 1 }, '3323,1611': { L: 10, D: 7.5, I: 1 } };
