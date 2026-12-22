// Heights read off street photos for buildings whose baked height is only the generic estimate (no lidar roof, no survey eave), so the low-detail extrusions agree with the landmark
// models of src/landmarks/lmc-out-ovest.js: id -> metres above the foot. Applied by applyDistrictHeights (src/city/districts.js).
export const HEIGHT_FIX = {
  w243920718: 8.6,   // Noce, the long school block on the Viale (generic 18 m, the photos show two storeys; Mapillary 1766975913832322, 1829550224217199, 373708542290520)
  w197367306: 11.5,  // the AMAT depot on Via Roccazzo (generic 21.4 m, the photos show a hall of about three storeys; Mapillary 570010243968341, 494981428613172)
  // round 2 (12 Dec): every western building over 800 m2 with no lidar roof, read off the Esri aerial (roof type, car-park and yard context); notes give what it is
  'w242727204': 11,   // 51238 m2 periph, was 14.6: Conca d'Oro mall, flat roof, two levels
  'w197367305': 12,   // 33959 m2 cep, was 21.4: La Torre shopping centre
  'w1571466863': 8,   // 21410 m2 periph, was 4.9: large hall with PV roofs
  'w320787209': 9,   // 8692 m2 periph, was 14.5: sheds, red and grey flat roofs
  'w170025178': 11,   // 7826 m2 periph, was 4.9: barrel-vault works hall
  'w784305265': 9,   // 7077 m2 resut, was 23.4: huge flat-roofed industrial/retail box
  'w1560814195': 3.5,   // 5553 m2 periph, was 18: bare building site pad
  'w627791809': 9,   // 4640 m2 periph, was 4.9: saw-tooth hall with PV
  'w1292821182': 4,   // 4098 m2 sacco, was 11.2: car wash on a road island
  'w1027091240': 4.5,   // 3948 m2 periph, was 11.2: car dealer, open lot
  'w1319900263': 9,   // 3879 m2 sacco, was 11.2: Mondo Convenienza box
  'w1130605276': 10,   // 3433 m2 periph, was 11.2: Eva shopping centre, flat roof
  'c259632.2223': 9,   // 2904 m2 isola, was 21.4: hall with PV roof
  'w627113983': 11,   // 2818 m2 isola, was 11.6: new logistics warehouse
  'w262811359': 0.4,   // 2591 m2 periph, was 21.4: Ippodromo sand arena, no building
  'c259707.2239': 7,   // 2578 m2 isola, was 18.2: row of sheds
  'w1364716783': 7,   // 2464 m2 zen, was 13.7: flat grey roof at ZEN
  'w627791808': 9,   // 2399 m2 isola, was 8.3: long white shed
  'w1242967393': 7,   // 2391 m2 periph, was 18: Lidl, flat roof with PV
  'w669391941': 5,   // 2265 m2 periph, was 20.9: PV covered yard
  'w627764608': 9,   // 2263 m2 periph, was 4.9: long white shed
  'w1364716784': 6,   // 2079 m2 zen, was 16.7: flat pale roof at ZEN
  'w320787171': 9,   // 2077 m2 periph, was 11.3: sheds with PV
  'w1447995680': 8,   // 2035 m2 periph, was 27.3: white ribbed hall
  'w1250401415': 7,   // 2008 m2 resut, was 20.3: PV roofed sheds
  'w404391150': 8,   // 2006 m2 periph, was 4.9: white shed
  'w1113616187': 9,   // 1955 m2 monreale, was 18: modern white hall, Monreale
  'w669397415': 9,   // 1908 m2 periph, was 8.1: long white shed
  'c260663.2254': 6,   // 1827 m2 periph, was 14.6: yard with sheds
  'w627791812': 9,   // 1815 m2 periph, was 4.9: flat commercial block next to PV hall
  'w627791813': 9,   // 1807 m2 periph, was 4.9: flat commercial block next to PV hall
  'w1466436993': 11,   // 1780 m2 monreale, was 30: convent/school, 30 m was absurd
  'c241868.3508': 11,   // 1746 m2 capaci, was 8.3: school with courtyard, Capaci
  'c306364.18': 9,   // 1740 m2 monreale, was 14.5: white sports hall, Monreale
  'w627758880': 6,   // 1735 m2 periph, was 4.9: strip beside sheds
  'w1459927331': 9,   // 1646 m2 periph, was 27.3: shed
  'w178783081': 5,   // 1627 m2 periph, was 27.3: walled compound in woods
  'c255037.2176': 6,   // 1599 m2 periph, was 27.3: low sheds along motorway
  'w81532895': 8.5,   // 1593 m2 periph, was 11.3: school with playground
  'w426017680': 9,   // 1573 m2 periph, was 4.9: flat-roofed commercial box
  'c315443.1737': 0.4,   // 1557 m2 monreale, was 11.3: football pitch
  'w81650850': 6,   // 1534 m2 rural, was 7.7: sheds
  'w634816567': 7,   // 1523 m2 favorita, was 21.4: athletics stand ring
  'w320787185': 8,   // 1463 m2 periph, was 4.9: shed
  'w627791804': 9,   // 1455 m2 periph, was 11.3: shed
  'w524291414': 0.4,   // 1438 m2 periph, was 21.4: sports court
  'c241183.2005': 7,   // 1412 m2 isola, was 8.3: school campus low pavilions
  'w627761783': 7,   // 1407 m2 periph, was 4.9: low flat building
  'w280099526': 9,   // 1402 m2 resut, was 21.4: square flat box
  'w320787187': 9,   // 1377 m2 periph, was 4.9: shed
  'w228992298': 6,   // 1332 m2 periph, was 8.1: baseball dugout stand
  'w1427460474': 8,   // 1313 m2 sacco, was 20.3: modern low building with PV
  'w1228876259': 10,   // 1311 m2 periph, was 24.1: sports hall, flat roof
  'w1364716792': 7,   // 1291 m2 zen, was 19.7: green-roofed sheds at ZEN
  'w81411414': 4,   // 1289 m2 periph, was 4.9: lot with low sheds
  'w463453446': 9,   // 1287 m2 rural, was 21.4: L-shaped red-roofed two to three storey building
  'w320787162': 9,   // 1283 m2 isola, was 11.6: flat-roofed shed
  'w81411403': 7,   // 1265 m2 periph, was 8.1: low flat building
  'w669391938': 7,   // 1258 m2 periph, was 4.9: flat white-roofed hall
  'w320787173': 6,   // 1249 m2 periph, was 8.1: flat roof and yard
  'w627791810': 9,   // 1223 m2 periph, was 11.3: hall with PV roof
  'c254954.2161': 8,   // 1173 m2 periph, was 8.1: shed with PV
  'w627758879': 8,   // 1161 m2 periph, was 11.3: long white shed
  'w1571466865': 6,   // 1151 m2 bellolampo, was 11: low flat building in compound
  'w426017671': 8,   // 1134 m2 periph, was 11.3: white sheds on a coach yard
  'w1250025258': 6,   // 1128 m2 isola, was 21.4: lot with low structures
  'w426017679': 8,   // 1118 m2 periph, was 4.9: sheds
  'w170025482': 8,   // 1116 m2 periph, was 8.1: hall with dark flat roof
  'w1228876257': 10,   // 1114 m2 periph, was 4.9: cement works building
  'w1062626865': 7,   // 1101 m2 rural, was 4.7: white sheds
  'c259701.2233': 7,   // 1088 m2 periph, was 11.3: flat white box
  'w320787190': 8,   // 1086 m2 periph, was 4.9: hall with PV roof
  'w320787200': 9,   // 1074 m2 periph, was 4.9: white shed
  'w320787170': 6,   // 1064 m2 periph, was 27.3: flat yard roof
  'w627791807': 9,   // 1060 m2 periph, was 8.1: white shed
  'w262811277': 0.4,   // 1038 m2 periph, was 14.6: sand riding arena
  'w220261570': 6,   // 1027 m2 rural, was 18: flat dark roof in a quarry lot
  'c259631.2219': 6,   // 1016 m2 isola, was 14.6: PV strip beside hall
  'w1099850243': 9,   // 1014 m2 periph, was 21.4: white hall
  'w343961092': 9,   // 1009 m2 uditore, was 7.9: PV roofed hall
  'w320787198': 9,   // 1007 m2 periph, was 4.9: hall
  'w333223923': 5,   // 1007 m2 rural, was 10.7: flat grey roof
  'w343961085': 9,   // 1006 m2 uditore, was 7.9: PV roofed hall
  'w1459922096': 7,   // 1001 m2 periph, was 4.9: dark flat roof
  'c241871.3511': 11,   // 998 m2 capaci, was 18.2: row of Capaci houses, 31.6 m was absurd
  'w463454930': 10,   // 989 m2 monreale, was 31.6: flat-roofed public building, Monreale
  'w1102211200': 12,   // 977 m2 monreale, was 24.8: flat white block, Monreale, 24.8 m was too much
  'w1459927339': 9,   // 971 m2 periph, was 11.2: flat hall roof
  'w1459927338': 9,   // 958 m2 periph, was 18: flat hall roof
  'w263128725': 5,   // 958 m2 capaci, was 8.3: flat low structure on a lot
  'w49272541': 3,   // 954 m2 zisa, was 11.2: greenhouses
  'w280090580': 4,   // 944 m2 resut, was 23.4: flat yard roof
  'c259632.2224': 8,   // 935 m2 periph, was 21.4: flat roof among PV halls
  'w701664485': 8,   // 916 m2 resut, was 21.4: flat-roofed hall
  'c260252.2243': 9,   // 905 m2 periph, was 14.6: cement works building
  'c307826.574': 6,   // 897 m2 rural, was 7.7: dark flat roof
  'w1057199629': 10,   // 896 m2 rigano, was 24.8: red-roofed villa, 24.8 m was absurd
  'w285447549': 7,   // 894 m2 periph, was 27.3: flat-roofed shop box
  'w49272542': 3,   // 892 m2 zisa, was 14.6: greenhouses
  'w1459927344': 8,   // 882 m2 periph, was 11.2: flat roof next to hall
  'w1459927341': 9,   // 874 m2 periph, was 21.4: hall
  'w627147744': 7,   // 870 m2 periph, was 8.1: white shed on a boat yard
  'w1086658680': 6,   // 869 m2 periph, was 20.9: flat low building on a car park
  'w490469355': 7,   // 851 m2 periph, was 27.3: PV roofed building
  'w320787196': 8,   // 848 m2 periph, was 27.3: glazed shed
  'w289894563': 7,   // 844 m2 rural, was 4.7: long shed
  'w627117588': 0.4,   // 841 m2 periph, was 4.9: open sports ground
  'w333223919': 6,   // 841 m2 rural, was 10.7: red-roofed shed
  'w1466035629': 9,   // 834 m2 periph, was 4.9: white hall
  'c241097.1969': 0.4,   // 830 m2 periph, was 27.3: football pitch
  'w320787189': 8,   // 827 m2 periph, was 8.1: shed
  'c315081.1672': 7,   // 819 m2 rural, was 4.7: single red-roofed pavilion
};

// Buildings drawn as a style other than the one chooseStyle would draw (hook: buildings.js, before chooseStyle). ind = shed or hall (flat metal roof, roller doors), low = a flat slab,
// ret = a retail box (supermarket, showroom): glazed front with an entrance and a fascia on the street walls. The two malls Conca d'Oro and La Torre are landmarks (src/landmarks/lmc-malls.js), so they are not here.
export const STYLE_FIX = {
  'w1571466863': 'ind',
  'w320787209': 'ind',
  'w170025178': 'ind',
  'w784305265': 'ind',
  'w1560814195': 'ind',
  'w627791809': 'ind',
  'w1292821182': 'ind',
  'w1027091240': 'ret',
  'w1319900263': 'ret',
  'w1130605276': 'ret',
  'c259632.2223': 'ind',
  'w627113983': 'ind',
  'w262811359': 'low',
  'c259707.2239': 'ind',
  'w1364716783': 'ind',
  'w627791808': 'ind',
  'w1242967393': 'ret',
  'w669391941': 'ind',
  'w627764608': 'ind',
  'w1364716784': 'ind',
  'w320787171': 'ind',
  'w1447995680': 'ind',
  'w1250401415': 'ind',
  'w404391150': 'ind',
  'w669397415': 'ind',
  'c260663.2254': 'ind',
  'w627791812': 'ind',
  'w627791813': 'ind',
  'c306364.18': 'ind',
  'w627758880': 'ind',
  'w1459927331': 'ind',
  'w178783081': 'ind',
  'c255037.2176': 'ind',
  'w426017680': 'ind',
  'c315443.1737': 'low',
  'w81650850': 'ind',
  'w320787185': 'ind',
  'w627791804': 'ind',
  'w524291414': 'low',
  'w627761783': 'ind',
  'w280099526': 'ret',
  'w320787187': 'ind',
  'w228992298': 'ind',
  'w1427460474': 'ind',
  'w1228876259': 'ind',
  'w1364716792': 'ind',
  'w81411414': 'ind',
  'w320787162': 'ind',
  'w81411403': 'ind',
  'w669391938': 'ind',
  'w320787173': 'ind',
  'w627791810': 'ind',
  'c254954.2161': 'ind',
  'w627758879': 'ind',
  'w1571466865': 'ind',
  'w426017671': 'ind',
  'w1250025258': 'ind',
  'w426017679': 'ind',
  'w170025482': 'ind',
  'w1228876257': 'ind',
  'w1062626865': 'ind',
  'c259701.2233': 'ind',
  'w320787190': 'ind',
  'w320787200': 'ind',
  'w320787170': 'ind',
  'w627791807': 'ind',
  'w262811277': 'low',
  'w220261570': 'ind',
  'c259631.2219': 'ind',
  'w1099850243': 'ret',   // white three-bay hall with a car park on two sides (Esri aerial; no street photo found)
  'w343961092': 'ind',
  'w320787198': 'ind',
  'w333223923': 'ind',
  'w343961085': 'ind',
  'w1459922096': 'ind',
  'w1459927339': 'ind',
  'w1459927338': 'ind',
  'w263128725': 'ind',
  'w49272541': 'ind',
  'w280090580': 'ind',
  'c259632.2224': 'ind',
  'w701664485': 'ind',
  'c260252.2243': 'ind',
  'c307826.574': 'ind',
  'w285447549': 'ind',
  'w49272542': 'ind',
  'w1459927344': 'ind',
  'w1459927341': 'ind',
  'w627147744': 'ind',
  'w1086658680': 'ind',
  'w490469355': 'ind',
  'w320787196': 'ind',
  'w289894563': 'ind',
  'w627117588': 'low',
  'w333223919': 'ind',
  'w1466035629': 'ind',
  'c241097.1969': 'low',
  'w320787189': 'ind',
  'c315081.1672': 'ind',
'w318113279': 'ret',
'w1242782206': 'ret',
};

// The retail boxes: id -> [front layer (src/buildings/out-ovest-layers.js) or null, wall colour]. A chain store has no front of its own: its glazing, band and parody sign are hung on the wall facing the
// street by src/props/props.js (2b), so its walls are plain. The wall colours are read off the Esri aerial (roof and car-park context); no street photo shows these fronts.
export const RETAIL = {
  'w1242967393': [null, '#e6e2d6'],   // Lidl (Noce)
  'w280099526': [null, '#e8e4da'],   // Penny
  'w318113279': [null, '#e8e6de'],   // Eurospin
  'w1242782206': [null, '#e6e0d0'],   // Eurospin
  'w1130605276': ['ret_door', '#ddd3bc'],   // Eva shopping centre
  'w1319900263': ['ret_door', '#e4e2dc'],   // Mondo Convenienza
  'w1027091240': ['ret_door', '#e6e4de'],   // Mondo Auto
  'w1099850243': ['ret_door', '#e8e6de'],   // white three-bay hall (aerial only)
  'w81512216': ['ret_door', '#c3cace'],   // the store on Viale Regione: grey metal panels over a glazed ground floor (street photo)
  'w285433026': ['ret_door', '#7e8c96'],   // showroom at Tommaso Natale: dark glass and blue-grey bands (street photo)
  'w80838672': ['ret_door', '#e2b8a2'],   // bathroom showroom in the east: pink walls (street photo)
};
// Plastered halls with barred windows, no metal (street photos): id -> wall colour
const PLASTER_HALL = { 'w285397771': '#d9cabb' };
const IND_COLS = ['#e8e8e4', '#cfd3d4', '#c8d4dc', '#cfdccb', '#e0d2a8', '#dcc9b4', '#d8d6cc', '#bfc7c9', '#e6dcc4', '#c9cdb8'];
// How a building of STYLE_FIX is dressed (hook: buildings.js). u in [0,1) is a hash of its place. A retail box gets its front layer; a shed gets one of three walls (corrugated, white panel, block),
// a wall tone, and on the street side the roller doors of the ind style.
export function ovestLook(id, key, u) {
  if (key === 'ret') { const R = RETAIL[id] || ['ret_door', '#e6e2d6']; return { col: R[1], ret: R[0], back: 'blank_g', gl: R[0] ? null : [['blank_g', 1]] }; }
  if (PLASTER_HALL[id]) return { col: PLASTER_HALL[id], ret: null, back: 'blank_g', gl: [['blank_g', 3], ['g_win', 1.4], ['ind_roll', 0.6]] };
  const w = u < 0.34 ? 'ind_a' : u < 0.64 ? 'ind_pan' : 'ind_blk', c = IND_COLS[Math.floor(((u * 997) % 1) * IND_COLS.length)];
  return { col: c, ret: null, back: w, gl: [[w, 5], ['ind_roll', 1.2], ['ind_b', 0.8]] };
}
