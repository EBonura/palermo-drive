// Outskirts, lane sud (south of the centre): special buildings the generic builder drew wrong. Built in code with the landmark kit (src/landmarks/lmc-kit.js).
//
// 1. The red building at the Policlinico "Paolo Giaccone" (Via del Vespro side, OSM w81202204, a 69 m2 box the survey measured at 5 m): in the street photos it is a four storey block
//    of brick-red plaster, flat roof, a round window high up on each front, a big black and white mural of the professor in a white coat on its north wall with "A.O.U. POLICLINICO" above it,
//    and on the east wall the board "POLICLINICO "PAOLO GIACCONE"", a motto in thin lettering, a glazed entrance under a dark canopy.
//    Photos looked at (Mapillary, not copied): 815182834396401, 921132970713281, 829386512901967, 1297304412254861. Not verified: the exact height (read as about 13 m from the photos, 4 storeys),
//    the west and south walls (never seen; plain red), the mural's exact likeness (drawn as a simple grey-scale figure).
// Looked at and left alone: the Civico and Policlinico pavilions (the generic blocks read right in the street photos), the cemeteries and the Pagliarelli prison (not visible from any street
// photo), the Brancaccio and Roccella stations (no photo of the building).
import { PI, panel, prism, defMat, frame, groundY, initShared, begin, end, RNG } from './lmc-kit.js';

const FP = [[120.2, 1200.9], [121.4, 1205.2], [118.6, 1206.0], [120.0, 1210.7], [123.5, 1209.7], [128.4, 1208.3], [125.9, 1199.3]];
const RED = '#c24c2d';
let MATS = false;
const R = RNG(8801);
function mats() {
  if (MATS) return; MATS = true; initShared();
  // north wall: 5.9 m x 13 m, the whole face painted (canvas 160 x 352)
  defMat('soGiacN', 160, 352, [1, 1], (g, w, h) => {
    g.fillStyle = RED; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) { g.fillStyle = R() < 0.5 ? 'rgba(80,20,10,0.10)' : 'rgba(255,170,140,0.08)'; g.fillRect(R() * w, R() * h, 2, 3); }
    // the round window and the hospital's emblem disc, high up
    g.fillStyle = '#e9e6e0'; g.beginPath(); g.arc(30, 26, 15, 0, PI * 2); g.fill(); g.strokeStyle = '#2a5da8'; g.lineWidth = 3; g.beginPath(); g.arc(30, 26, 11, 0, PI * 2); g.stroke();
    g.fillStyle = '#f4f1ea'; g.font = 'bold 15px sans-serif'; g.fillText('A.O.U. POLIC', 52, 32);
    g.fillStyle = '#3a4046'; g.beginPath(); g.arc(120, 62, 8, 0, PI * 2); g.fill(); g.fillStyle = '#d9d6cf'; g.beginPath(); g.arc(120, 62, 5.5, 0, PI * 2); g.fill();
    // the mural: grey-scale man in a white coat, dark tie, dark hair
    g.fillStyle = '#e8e6e1'; g.beginPath(); g.moveTo(-5, 300); g.lineTo(20, 205); g.lineTo(60, 185); g.lineTo(100, 185); g.lineTo(145, 205); g.lineTo(165, 300); g.lineTo(165, 352); g.lineTo(-5, 352); g.fill();
    g.fillStyle = '#b9b6b0'; g.beginPath(); g.moveTo(60, 190); g.lineTo(80, 235); g.lineTo(100, 190); g.fill();
    g.fillStyle = '#9d8e82'; g.beginPath(); g.ellipse(80, 150, 25, 33, 0, 0, PI * 2); g.fill();
    g.fillStyle = '#26211f'; g.beginPath(); g.ellipse(80, 126, 28, 17, 0, PI, PI * 2); g.fill(); g.fillRect(53, 124, 8, 16); g.fillRect(99, 124, 8, 16);
    g.fillStyle = '#2d2a2a'; g.fillRect(75, 192, 11, 60); g.fillStyle = '#cfcac2'; for (let y = 196; y < 250; y += 12) g.fillRect(76, y, 9, 3);
    g.fillStyle = '#5a4a40'; g.fillRect(66, 140, 8, 3); g.fillRect(88, 140, 8, 3); g.fillRect(71, 168, 18, 3);
    // small windows at the foot of the wall, right side
    g.fillStyle = '#d9d4cb'; for (const y of [292, 330]) { g.fillRect(104, y - 12, 40, 26); g.fillStyle = '#4a5560'; g.fillRect(107, y - 9, 34, 20); g.fillStyle = '#d9d4cb'; }
  });
  // east wall: 9.3 m x 13 m (canvas 256 x 352): the board, a round window, the motto, the glazed entrance under a dark canopy
  defMat('soGiacE', 256, 352, [1, 1], (g, w, h) => {
    g.fillStyle = RED; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 500; i++) { g.fillStyle = R() < 0.5 ? 'rgba(80,20,10,0.10)' : 'rgba(255,170,140,0.08)'; g.fillRect(R() * w, R() * h, 2, 3); }
    g.fillStyle = '#f4f1ea'; g.font = 'bold 15px sans-serif'; g.fillText('POLICLINICO "PAOLO GIACCONE"', 10, 24);
    g.fillStyle = '#e4e8ea'; g.beginPath(); g.arc(50, 78, 25, 0, PI * 2); g.fill(); g.fillStyle = '#6c8794'; g.beginPath(); g.arc(50, 78, 21, 0, PI * 2); g.fill(); g.fillStyle = '#e4e8ea'; g.fillRect(48, 57, 4, 42);
    g.fillStyle = 'rgba(245,235,225,0.8)'; g.font = 'italic 11px serif'; g.fillText('Un medico,', 150, 120); g.fillText('un eroe normale', 156, 134);
    g.fillStyle = '#e4e8ea'; g.fillRect(36, 190, 70, 60); g.fillStyle = '#6c8794'; g.fillRect(40, 194, 62, 52);
    g.fillStyle = '#d9d4cb'; for (const x of [150]) { g.fillRect(x, 190, 56, 40); g.fillStyle = '#4a5560'; g.fillRect(x + 3, 193, 50, 34); g.fillStyle = '#d9d4cb'; }
    g.fillStyle = '#22262a'; g.fillRect(0, 266, w, 14);                       // the canopy
    g.fillStyle = '#6c8794'; g.fillRect(14, 284, 150, 68); g.fillStyle = '#2a2f33'; for (const x of [14, 64, 114, 162]) g.fillRect(x, 284, 3, 68);
    g.fillStyle = '#d9d4cb'; g.fillRect(180, 284, 66, 68); g.fillStyle = '#4a5560'; g.fillRect(186, 292, 54, 44);
  });
}

function buildGiaccone() {
  mats();
  const y0 = Math.min(...FP.map(p => groundY(p[0], p[1]))) - 0.3, H = 13;
  begin(y0);
  prism('flat', FP, y0, y0 + H, { c: RED });
  prism('flat', FP, y0 + H, y0 + H + 0.5, { c: '#9c3a24' });                       // the parapet band
  // the north wall (edge 7 to 0 of the ring) and the east wall (edge 5 to 6)
  const onEdge = (a, b, w, h, key, ny) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), nx = -dz / L, nz = dx / L, mx = (a[0] + b[0]) / 2 + nx * 0.05, mz = (a[1] + b[1]) / 2 + nz * 0.05;
    panel(key, L - 0.1, h, { M: frame(mx, y0, mz, nx, nz), p: [0, 0, 0] });
  };
  onEdge(FP[6], FP[0], 5.9, H, 'soGiacN');
  onEdge(FP[5], FP[6], 9.3, H, 'soGiacE');
  return end('Policlinico, edificio Giaccone');
}

export const OUT_SUD = [
  { name: 'Policlinico, edificio Giaccone', x: 124, z: 1205, radius: 20, skipIds: ['w81202204'], build: buildGiaccone },
];
