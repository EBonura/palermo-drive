// Mapillary frame IDs, checked against the in-game view. Heights are
// visual estimates. These profiles only follow existing survey lines.
const mesh = {h:.5, th:.28, ly:'j', col:'#b9b6a8', rail:{s:2,h:1.55}};
const bars = {h:.62, th:.32, ly:'j', col:'#bfb6a2', rail:{s:0,h:1.48}};
const stone = {h:1.95, th:.36, ly:'r', col:'#aa9882', coping:'#928473'};
export const PHOTO_FRONTAGES = [
  // 287999829707986, Via degli Emiri. Trees visible through both sides.
  {line:[-2508.3,46.6,-2500,44,-2434.9,23.7],look:mesh},
  {line:[-2519.9,66.2,-2508.3,62.7,-2500,60.1,-2448.1,43.5],look:bars},
  // 937777007009986, Via Generale Francesco Salemi, school on the right.
  {line:[-2503.3,384.4,-2500,386.4,-2485.3,395.1],look:{...bars,h:.48,rail:{s:0,h:1.78}}},
  {line:[-2508.3,368.7,-2500,373.7,-2436.4,413],look:{...mesh,h:.77,rail:{s:2,h:1.12}}},
  // 543729453289792, Viale Europa, Villabate.
  {line:[6757.7,4184.5,6746,4168.3],look:{...bars,h:.35,rail:{s:0,h:1.85}}},
  // 824047278496201, Via Bruna Boldrini, high rendered plinth.
  {line:[-2654.9,1013.1,-2635.9,1079.6],look:{...bars,h:1.55,rail:{s:0,h:1.13}}},
  // 475162747245931, Via Giovanni Evangelista di Blasi. Screen then stone.
  {line:[-4062.1,-1081.4,-4025.4,-1047.5,-4010.2,-1037.4],look:mesh},
  {line:[-4003.5,-1032.9,-4000,-1030.6,-3988.6,-1023],look:stone},
  {line:[-4045.7,-1076.5,-4015.6,-1051,-4000,-1040.2],look:stone},
  // 148651100553091, Via Pitrè. Vegetation above the low street wall.
  {line:[-3575.3,604.2,-3503.9,598.3],look:{...mesh,h:.52,rail:{s:2,h:1.35}}},
  // 173502544658070, Via Falsomiele, continuous right side opposite the open gate.
  {line:[0,4481.6,64.8,4462.5],look:{...stone,h:2.25,col:'#a59c8e'}},
];
