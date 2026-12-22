// Halls of the shipyard's back yard and of the port's edge (Acquasanta, Via dei Cantieri) that the district tables dressed as flats and nineteenth-century blocks (13 Dec 2026).
// Each footprint was laid on the Esri World Imagery aerial: barrel-vaulted and ribbed metal roofs, photovoltaic arrays, yards with lorries, no courtyard, balconies or gardens.
// The red tile-roofed blocks beside them (the old workshops and the courtyard building on the street) are left as they are. Dressed like the other halls (STYLE_FIX, src/city/height-fix-ovest.js).
import { STYLE_FIX } from './height-fix-ovest.js';
Object.assign(STYLE_FIX, {
  w278800282: 'ind',   // 7568 m2 porto, was n19 at 14 m: the barrel-vaulted halls with solar panels south of the long shed
  w278804433: 'ind',   // 1975 m2 periph, was pal at 20.6 m: the vaulted hall at their east end
  x44976: 'ind',       // 2292 m2 acquasanta, was n19 at 15.6 m: the tan-roofed shed row
  w278475387: 'ind',   // 1109 m2 acquasanta, was n19 at 8.2 m: its lower west aisle
  w278802691: 'ind',   // 887 m2 acquasanta, was res at 8.2 m: the white ribbed-roof hall
  w278804965: 'ind',   // 869 m2 acquasanta, was res at 15.9 m: the same hall, the taller part
  w278803411: 'ind',   // 2258 m2 acquasanta, was n19 at 15.6 m: the sheds at the yard's north gate
  // Via Messina Marine and Acqua dei Corsari (same check, same day)
  w49706775: 'ind',    // 3977 m2 corsoMille, was pal at 14.6 m: a white ribbed-roof hall in its own yard off Via Messina Marine
  w1248809801: 'ret',  // 1833 m2 rural, was res at 5.5 m: a supermarket box with solar panels and a marked car park in front
  w1248809810: 'ind',  // 1321 m2 rural, was res at 5.4 m: a cluster of white sheds south of it
  // South and south-west (Viale Regione Siciliana, Via Pitre, Brancaccio), same check, same day
  w81125435: 'ind',    // 5779 m2 periph, was low at 4.9 m: grey ribbed-roof sheds in a yard
  w81532842: 'ind',    // 5274 m2 periph, was res at 5.3 m: a row of red and grey sheds
  w153102204: 'ind',   // 4809 m2 vsr, was res at 8.6 m: barrel-vaulted and saw-tooth workshop roofs
  w80964939: 'ind',    // 3467 m2 brancaccio, was res at 6.3 m: red-roofed sheds with solar panels, lorries in the yard
  w80964890: 'ind',    // 2646 m2 brancaccio, was res at 9 m: a white shed in a lorry yard
  w81512216: 'ret',    // 2391 m2 periph, was res at 6.1 m: a white-roofed store behind a car park with solar canopies
  w81370312: 'ind',    // 2523 m2 zisa, was n19 at 9.2 m: white-roofed halls
  w81132089: 'ind',    // 2267 m2 vsr, was res at 8.1 m: a grey flat-roofed hall
  // North-west (Uditore, Via Ugo La Malfa side), same check, same day
  w279170117: 'ind',   // 4485 m2 uditore, was fish at 7.3 m: white and red ribbed-roof sheds in a yard
  w280092322: 'ind',   // 3447 m2 uditore, was fish at 5.4 m: white logistics halls with lorries at the docks
  w280093223: 'ind',   // 2692 m2 uditore, was fish at 6.8 m: the long shed beside them, trailers along it
  // East (Brancaccio, Sperone, the citrus plain towards Villabate), same check, same day
  w285397784: 'ind',   // 3134 m2 rural, was fish at 5.3 m: a flat-roofed hall in a lorry yard
  w80629082: 'ind',    // 2737 m2 rural, was res at 6.4 m: a shed with a yard among the groves
  w285401483: 'ind',   // 2605 m2 rural, was fish at 5 m: rows of white barrel-vaulted sheds
  w80920217: 'ind',    // 2579 m2 rural, was res at 6.2 m: white sheds, lorries in the yard
  w80849134: 'ind',    // 2187 m2 rural, was fish at 5.4 m: a long shed with solar panels
  w285397771: 'ind',   // 2029 m2 avenue, was n19 at 7.1 m: a big red-roofed shed
  w285401457: 'ind',   // 1885 m2 brancaccio, was res at 7.4 m: workshops with barrel roofs
  w285402249: 'ind',   // 1844 m2 sperone, was n19 at 7.9 m: a dark saw-tooth hall
  w80838672: 'ret',    // 1840 m2 rural, was fish at 6.5 m: a bathroom showroom with pink walls (street photo)
  w285401467: 'ind',   // 1819 m2 sperone, was n19 at 8.5 m: long sheds of a vehicle depot
  w285401444: 'ind',   // 1648 m2 corsoMille, was n19 at 11.3 m: a dark flat-roofed hall in the fields
  w80723317: 'ind',    // 1582 m2 corsoMille, was res at 8.8 m: a white box in a fenced lot
  // Tommaso Natale and the motorway side (same check, same day)
  w285429709: 'ind',   // 2998 m2 tn, was fish at 4 m: white ribbed-roof sheds beside a car park
  w285449745: 'ind',   // 2519 m2 tn, was fish at 6.6 m: a row of red and white sheds
  w280100591: 'ind',   // 1690 m2 periph, was pal at 13 m: a long grey-roofed hall beside the motorway
  // East again, the 800 to 1,500 m2 footprints (same check, same day)
  w285402299: 'ind',   // 1344 m2 periph, was fish at 5 m: a long flat hall beside lorry bays
  w285401475: 'ind',   // 1328 m2 periph, was low at 4.6 m: red-roofed sheds, coaches in the yard
  w80610740: 'ind',   // 1280 m2 corsoMille, was res at 8.7 m: a shed in a walled yard by the railway
  w285402373: 'ind',   // 1228 m2 brancaccio, was res at 8.1 m: a barrel-roofed workshop
  w285402364: 'ind',   // 1164 m2 rural, was res at 5.7 m: a big red-roofed shed
  w80611209: 'ind',   // 1065 m2 rural, was fish at 4.2 m: a white shed in a yard
  w285401480: 'ind',   // 1034 m2 sperone, was res at 6.6 m: a shed in a vehicle depot
  w285397761: 'ind',   // 1010 m2 rural, was fish at 4.1 m: a long shed along a yard
  w285402389: 'ind',   // 1001 m2 rural, was fish at 6.2 m: a white shed with trailers at the docks
  // South-west and north-west, the 800 to 1,500 m2 footprints (same check, same day)
  w81370083: 'ind',   // 1487 m2 zisa, was res at 6.4 m: a white ribbed-roof shed in a bare yard
  w81532857: 'ind',   // 1482 m2 periph, was fish at 4.9 m: a white shed along a field
  w80957829: 'ind',   // 1481 m2 periph, was low at 4 m: a cluster of sheds round a yard
  w80964847: 'ind',   // 1422 m2 brancaccio, was fish at 7 m: a shed with solar panels, lorries beside it
  w285424632: 'ind',   // 1262 m2 tn, was fish at 7 m: a row of red-roofed sheds by the road
  w280105524: 'ind',   // 1257 m2 uditore, was res at 8.2 m: white logistics sheds
  w279169474: 'ind',   // 1078 m2 uditore, was res at 5.4 m: ribbed-roof sheds in a row
  w80964843: 'ind',   // 1009 m2 brancaccio, was res at 7.1 m: a red-roofed shed, coaches parked round it
  w81370098: 'ind',   // 960 m2 zisa, was low at 3.5 m: a red-roofed shed in a coach yard
  w80964869: 'ind',   // 910 m2 brancaccio, was res at 8.6 m: a red-roofed shed in a walled yard
  w81370294: 'ind',   // 899 m2 zisa, was res at 5.6 m: a long dark-roofed shed
  w280091298: 'ind',   // 889 m2 periph, was fish at 3.7 m: a white ribbed-roof shed
  w279167795: 'ind',   // 844 m2 uditore, was fish at 3.5 m: a big white flat-roofed hall
  w285433026: 'ret',   // 840 m2 tn, was fish at 4.4 m: a glazed showroom (street photo)
  // Port side and Via Messina Marine, the 800 to 1,500 m2 footprints (same check, same day; the red tile-roofed workshop rows are left as they are)
  w80688904: 'ret',   // 1268 m2 corsoMille, was low at 3.5 m: a white flat-roofed store, car park and delivery bays round it
  w80625195: 'ind',   // 1173 m2 rural, was fish at 6.3 m: white sheds round a small yard
});
