// Wall looks for the south of the city (outskirts pass, lane sud 2, 12 Dec 2026), read by src/walls/wall-looks.js.
// 1. The university campus edge (Viale delle Scienze, Via Ernesto Basile): the map has only a railing line; Mapillary shows a low stone-faced or concrete retaining wall under the dark green railing
//    (1426300941055528, 321813769278530, 836496286944806, 145305457555532: the pavement-high wall of rough stone with a pale lattice pattern, the fence on top, the school behind it). The base is drawn under the railing.
// 2. Lanes at the foot of Monte Grifone and Monte Cuccio (Santa Maria di Gesu, Falsomiele): the photos show continuous walls of 2 to 3 m on both sides (2816632061931948, 2250996071721653, 1885681374933185, 670831577345835,
//    3158175034449201, 487363053088355, 330758341812318, 292745009143663 and 554065672751231): dark dry stone on Via Santa Maria di Gesu, neat tan ashlar with a flat coping in the side lane. Via Falsomiele (292745009143663, 554065672751231) has the same walls in the photos but the map holds only short pieces there, so it is left alone.
//    The generic rule drew them waist high (open ground); here they are drawn at the photographed height. Not verified: wall heights are read by eye against the cars; collision stays as the map says.
const CAMPUS = { h: 1.0, th: 0.4, ly: 'r', col: '#b9b09c', rail: { s: 0, h: 1.2 } };
const CAMPUS_LINES = [
  [-680.4,824.5,-719.7,871.1],
  [-724,875.9,-731.7,884.4,-779.2,939.2],
  [-783.8,944.5,-831.9,1000],
  [-749.6,1000,-686.3,930.2,-668.6,908.5],
  [-672.2,821.8,-675,820.7],
  [-675.1,820.7,-677.1,820],
  [-831.9,1000,-859,1031.2],
  [-1000,1284.4,-979.7,1255.4,-853,1114.3,-852,1105.3,-850.5,1103.6],
  [-1150.7,1500,-1139.5,1484.8,-1073.7,1390.7,-1072.8,1375.9],
  [-1031.8,1329.8,-1000,1284.4],
  [-1337.7,1757.2,-1298,1712,-1262.4,1743.8,-1230.9,1668.1,-1237.7,1661.7,-1237.1,1661.1],
  [-1229,1652.9,-1228.7,1652.6,-1226.4,1654.9,-1223.8,1653.9,-1195.7,1581.6,-1180.4,1545.2,-1173.4,1532.7,-1164.1,1518,-1150.7,1500],
  [-1269.5,1608.4,-1239,1640.6,-1234.5,1634.9,-1233.6,1635.6],
  [-1230.9,1637.9,-1228.9,1640.2,-1234.7,1645.9,-1228.7,1652.6]
];
export const SUD2_STRETCHES = CAMPUS_LINES.map((line, i) => ({ name: 'Campus edge ' + i, line, look: CAMPUS }));

const GREY_LANE = { h: 2.4, th: 0.5, ly: 'r', col: '#77746e', coping: '#8a8680' };   // Via Santa Maria di Gesu: dark dry stone
const TUFA_LANE = { h: 2.1, th: 0.5, ly: 'r', col: '#bcab8c', coping: '#cdbb98' };   // the side lane by the convent: tan ashlar blocks, a flat coping
// area boxes [x0, z0, x1, z1]: any wall piece (not a railing or guard rail) whose middle falls inside takes the look
export const SUD2_AREAS = [
  { name: 'Via Santa Maria di Gesu', box: [1375, 3430, 1435, 3520], look: GREY_LANE },
  { name: 'Lane by the Convento', box: [1320, 3540, 1375, 3620], look: TUFA_LANE },
];
