// Industrial and commercial halls of the northern industrial zone (Via Ugo La Malfa, Via Rosario Nicoletti, Partanna Mondello inland side, Castelforte, Tommaso Natale and the Viale Regione Siciliana
// north-west) that the survey gives a measured height and the district tables dressed as flats and houses (pal, res, n19, fish). Every footprint over 1,000 m2 in those blocks was laid on the Esri
// World Imagery aerial (outskirts/ovest/ind/ac*/): the ones listed here show roofs of sheds, barrel vaults, saw-teeth, photovoltaic arrays, ribbed metal or flat boxes with yards and lorry
// parks, and no courtyard, balconies or gardens. Street photos (Mapillary 303507557959107, 295770655353830, 1790970444413937, 180390370610807, 153515266716337) show the same stretch: corrugated
// and ribbed metal sheds, blank concrete walls, no windows on the road. Dressed by ovestLook (src/city/height-fix-ovest.js), roof colour from the orthophoto. Applied to STYLE_FIX / HEIGHT_FIX.
// Left alone on purpose: hospitals, schools, blocks of flats, the Villa Sofia and Cervello complexes, multi-storey car parks, and the bare lots that carry a survey height (a style cannot remove them).
import { HEIGHT_FIX, STYLE_FIX } from './height-fix-ovest.js';
import SPECS from '../../assets/facades/specs.js';
Object.assign(HEIGHT_FIX, {
  w1250366214: 0.4,   // 6604 m2: an overgrown bare lot drawn as a palazzo (Esri aerial), no building
});
Object.assign(STYLE_FIX, {
  'w280093572': 'ind',   // 17158 m2 periph, was pal at 12.3 m
  'w280090771': 'ind',   // 10998 m2 periph, was n19 at 8.3 m
  'w285424987': 'ind',   // 9088 m2 tn, was res at 8.3 m
  'w285449586': 'ind',   // 7194 m2 tn, was low at 5 m
  'w285450042': 'ind',   // 5716 m2 tn, was res at 10.2 m
  'w285437629': 'ind',   // 5605 m2 tn, was fish at 5.1 m
  'w280093044': 'ind',   // 5240 m2 resut, was res at 7.7 m
  'w280109097': 'ind',   // 5073 m2 resut, was res at 8.9 m
  'w280091759': 'ind',   // 4962 m2 periph, was pal at 12.1 m
  'w280095015': 'ind',   // 6148 m2 resut, was n19 at 5.7 m
  'w280099581': 'ind',   // 4806 m2 periph, was n19 at 9.4 m
  'w280108747': 'ind',   // 4522 m2 periph, was res at 8.9 m
  'w121236183': 'ind',   // 4387 m2 periph, was res at 6 m
  'w280101646': 'ind',   // 4107 m2 periph, was res at 8.3 m
  'w285429490': 'ind',   // 3957 m2 tn, was fish at 6.6 m
  'w280106868': 'ind',   // 3681 m2 periph, was n19 at 5.2 m
  'w280094088': 'ind',   // 3471 m2 resut, was res at 7.2 m
  'w280109100': 'ind',   // 3396 m2 resut, was res at 8.1 m
  'w280104313': 'ind',   // 3299 m2 periph, was res at 8 m
  'w280093972': 'ind',   // 3284 m2 periph, was n19 at 8.6 m
  'w280090188': 'ind',   // 3097 m2 avenue, was res at 6.9 m
  'w280108954': 'ind',   // 2911 m2 periph, was res at 9.6 m
  'w280108902': 'ind',   // 2893 m2 periph, was pal at 10.1 m
  'w285445008': 'ind',   // 2824 m2 tn, was low at 5.1 m
  'w285442575': 'ind',   // 2701 m2 tn, was res at 5.4 m
  'w280093926': 'ind',   // 2556 m2 periph, was res at 7.1 m
  'w285446859': 'ind',   // 2550 m2 tn, was res at 6.5 m
  'w285424567': 'ind',   // 2493 m2 tn, was res at 7.3 m
  'w285431237': 'ind',   // 2443 m2 tn, was low at 5.1 m
  'w285428503': 'ind',   // 2356 m2 tn, was res at 8.6 m
  'w280091049': 'ind',   // 2259 m2 periph, was fish at 6.4 m
  'w285425596': 'ind',   // 2179 m2 tn, was res at 8.1 m
  'w280100587': 'ind',   // 2036 m2 periph, was fish at 5.7 m
  'w280095173': 'ind',   // 2006 m2 periph, was res at 6.6 m
  'w280100217': 'ind',   // 1990 m2 resut, was res at 11.1 m
  'w280104788': 'ind',   // 1984 m2 resut, was res at 7.6 m
  'w285441832': 'ind',   // 1982 m2 tn, was fish at 4.9 m
  'w280093619': 'ind',   // 1935 m2 resut, was pal at 10.6 m
  'w285444911': 'ind',   // 1929 m2 tn, was pw at 13.6 m
  'w280108904': 'ind',   // 1905 m2 periph, was res at 7.1 m
  'w280091262': 'ind',   // 1893 m2 resut, was low at 4.2 m
  'w280092749': 'ind',   // 1868 m2 resut, was res at 5.4 m
  'w280091685': 'ind',   // 1868 m2 periph, was n19 at 6.8 m
  'w280093523': 'ind',   // 1835 m2 resut, was res at 12.3 m
  'w280091405': 'ind',   // 1808 m2 periph, was res at 8.5 m
  'w280091068': 'ind',   // 1725 m2 periph, was res at 6.6 m
  'w280094196': 'ind',   // 1708 m2 periph, was fish at 9.2 m
  'w285437255': 'ind',   // 1624 m2 tn, was pal at 10.4 m
  'w1023057464': 'ind',   // 1544 m2 resut, was res at 7.4 m
  'w280090621': 'ind',   // 1510 m2 resut, was res at 7.1 m
  'w280108754': 'ind',   // 1492 m2 avenue, was n19 at 6.7 m
  'r3785723.0': 'ind',   // 1484 m2 tn, was res at 6.6 m
  'w280101815': 'ind',   // 1467 m2 periph, was res at 10.1 m
  'w280101954': 'ind',   // 1444 m2 resut, was res at 7.5 m
  'w280095032': 'ind',   // 1430 m2 periph, was res at 10.2 m
  'w285427550': 'ind',   // 1338 m2 villini, was fish at 3.5 m
  'w285434003': 'ind',   // 1320 m2 periph, was fish at 5.7 m
  'w285425472': 'ind',   // 1275 m2 tn, was res at 9.1 m
  'w285428408': 'ind',   // 1275 m2 tn, was fish at 5.9 m
  'w280102934': 'ind',   // 1231 m2 periph, was n19 at 8 m
  'w280091133': 'ind',   // 1225 m2 periph, was n19 at 5.4 m
  'w280093728': 'ind',   // 1210 m2 periph, was fish at 5.1 m
  'w280103389': 'ind',   // 1198 m2 periph, was fish at 7.5 m
  'w280100515': 'ind',   // 1161 m2 avenue, was n19 at 6.8 m
  'w285437117': 'ind',   // 1124 m2 tn, was fish at 7.2 m
  'w280094333': 'ind',   // 1110 m2 periph, was fish at 6.3 m
  'w285428016': 'ind',   // 1053 m2 borgata, was fish at 3.5 m
  'w280108859': 'ind',   // 1046 m2 periph, was res at 6.9 m
  'w280102840': 'ind',   // 1019 m2 resut, was res at 6.3 m
  'w280092204': 'ind',   // 1017 m2 resut, was low at 3.6 m
  'w285446659': 'ind',   // 1009 m2 tn, was res at 7 m
  'w280090454': 'ind',   // 5941 m2 PV sheds, was a house style
  'w280093676': 'ind',   // 1781 m2 PV vault sheds, was a house style
  'w280093869': 'ind',   // 1656 m2 PV sheds, was a house style
  'w279168280': 'ind',   // 1036 m2 white vault hall, was a house style
  'w280099879': 'ind',   // 1477 m2 flat box beside the Viale, was a house style
});

// The long pink office slab beside the Via Ugo La Malfa expressway, opposite the 4,000 m2 shed at -4390,-5130 (Mapillary 295770655353830, 292039389067636): salmon render, tall glazed bays under diagonal braces, and dark
// blue glass wings. Three of its tall blocks get the fronts of src/buildings/out-ovest-layers.js (cop_*); the low blocks between them keep the district's look (no photo of them).
const COP = (floors, up) => ({ style: 'pw', balc: 'none', ground: 'blind', floors, g0: 4.2, bay: 5.5, corn: 0.1, col: '#ffffff', grime: 0.1, bl: { ground: ['cop_g'], up: [up] } });
Object.assign(SPECS, {
  w280104417: { name: 'La Malfa slab, brace block', ...COP(5, 'cop_up') },
  w280094868: { name: 'La Malfa slab, long block', ...COP(6, 'cop_up') },
  w280096493: { name: 'La Malfa slab, glass wing', ...COP(5, 'cop_glass') },
});
