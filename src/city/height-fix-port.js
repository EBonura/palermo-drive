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
});
