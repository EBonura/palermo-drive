// Outskirts, lane sud (south of the centre): special buildings the generic builder drew wrong. Built in code with the landmark kit (src/landmarks/lmc-kit.js).
//
// 1. The red building at the Policlinico "Paolo Giaccone" (Via del Vespro side, OSM w81202204, a 69 m2 box the survey measured at 5 m): in the street photos it is a four storey block
//    of brick-red plaster, flat roof, a round window high up on each front, a big black and white mural of the professor in a white coat on its wide street-corner (east) wall with "A.O.U. POLICLINICO" above it,
//    and on the narrow north wall the board "POLICLINICO "PAOLO GIACCONE"", a motto in thin lettering, a glazed entrance under a dark canopy.
//    Photos looked at (Mapillary, not copied): 815182834396401, 921132970713281, 829386512901967, 1297304412254861. Not verified: the exact height (read as about 13 m from the photos, 4 storeys),
//    the west and south walls (never seen; plain red), the mural's exact likeness (drawn as a simple grey-scale figure).
// Looked at and left alone: the Civico and Policlinico pavilions (the generic blocks read right in the street photos), the cemeteries and the Pagliarelli prison (not visible from any street
// photo), the Brancaccio and Roccella stations (no photo of the building).
import '../buildings/out-sud-specs.js';   // (colours read off street photos, added to PHOTO_COL)
import { PI, panel, prism, defMat, frame, groundY, initShared, begin, end, RNG } from './lmc-kit.js';

const FP = [[120.2, 1200.9], [121.4, 1205.2], [118.6, 1206.0], [120.0, 1210.7], [123.5, 1209.7], [128.4, 1208.3], [125.9, 1199.3]];
const RED = '#b8482e';
let MATS = false;
const R = RNG(8801);
function mats() {
  if (MATS) return; MATS = true; initShared();
  // the mural wall, the wide east face 9.3 m x 13 m (canvas 256 x 352): emblem top left, "A.O.U. POLIC..." along the top, a round window top right, a grey-scale portrait, two small windows low right
  defMat('soGiacE', 256, 352, [1, 1], (g, w, h) => {
    redWall(g, w, h);
    g.fillStyle = '#e9e6e0'; g.beginPath(); g.arc(30, 26, 17, 0, PI * 2); g.fill(); g.strokeStyle = '#2a5da8'; g.lineWidth = 3; g.beginPath(); g.arc(30, 26, 12, 0, PI * 2); g.stroke();
    g.fillStyle = '#f4f1ea'; g.font = 'bold 17px sans-serif'; g.fillText('A.O.U. POLIC', 58, 34);
    g.fillStyle = '#3a4046'; g.beginPath(); g.arc(212, 62, 10, 0, PI * 2); g.fill(); g.fillStyle = '#d9d6cf'; g.beginPath(); g.arc(212, 62, 7, 0, PI * 2); g.fill();
    // the portrait: soft grey-scale, hair mass, shaded face without features, white coat with collar, dark tie
    g.fillStyle = '#e6e4df'; g.beginPath(); g.moveTo(10, 352); g.lineTo(26, 250); g.quadraticCurveTo(40, 218, 92, 206); g.lineTo(164, 206); g.quadraticCurveTo(218, 218, 232, 262); g.lineTo(246, 352); g.fill();
    g.fillStyle = '#b8b5af'; g.beginPath(); g.moveTo(98, 204); g.lineTo(128, 262); g.lineTo(158, 204); g.lineTo(150, 200); g.lineTo(128, 238); g.lineTo(106, 200); g.fill();
    g.fillStyle = '#2b2a2c'; g.beginPath(); g.moveTo(122, 236); g.lineTo(136, 236); g.lineTo(142, 330); g.lineTo(128, 342); g.lineTo(116, 330); g.fill();
    const fg = g.createRadialGradient(124, 150, 6, 128, 156, 52); fg.addColorStop(0, '#cbc6bf'); fg.addColorStop(1, '#7d746c');
    g.fillStyle = '#9a928a'; g.fillRect(114, 192, 28, 18);
    g.fillStyle = fg; g.beginPath(); g.ellipse(128, 152, 34, 46, 0, 0, PI * 2); g.fill();
    g.fillStyle = '#2a2624'; g.beginPath(); g.ellipse(128, 118, 40, 28, 0, PI, PI * 2); g.fill(); g.beginPath(); g.ellipse(92, 134, 9, 24, 0, 0, PI * 2); g.fill(); g.beginPath(); g.ellipse(164, 134, 9, 24, 0, 0, PI * 2); g.fill();
    g.fillStyle = '#d9d4cb'; for (const y of [292, 332]) { g.fillRect(190, y - 14, 46, 28); g.fillStyle = '#4a5560'; g.fillRect(193, y - 11, 40, 22); g.fillStyle = '#d9d4cb'; }
  });
  // the entrance wall, the narrow north face 5.9 m x 13 m (canvas 160 x 352): the board, a round window, the motto, the glazed entrance under a dark canopy
  defMat('soGiacN', 160, 352, [1, 1], (g, w, h) => {
    redWall(g, w, h);
    g.fillStyle = '#f4f1ea'; g.font = 'bold 14px sans-serif'; g.fillText('POLICLINICO', 8, 24); g.fillText('"PAOLO GIACCONE"', 8, 42);
    g.fillStyle = '#e4e8ea'; g.beginPath(); g.arc(40, 92, 22, 0, PI * 2); g.fill(); g.fillStyle = '#6c8794'; g.beginPath(); g.arc(40, 92, 18, 0, PI * 2); g.fill(); g.fillStyle = '#e4e8ea'; g.fillRect(38, 74, 4, 36);
    g.fillStyle = 'rgba(245,235,225,0.8)'; g.font = 'italic 11px serif'; g.fillText('Un medico,', 80, 138); g.fillText('un eroe normale', 70, 152);
    g.fillStyle = '#e4e8ea'; g.fillRect(14, 196, 60, 52); g.fillStyle = '#6c8794'; g.fillRect(18, 200, 52, 44);
    g.fillStyle = '#d9d4cb'; g.fillRect(100, 196, 46, 36); g.fillStyle = '#4a5560'; g.fillRect(103, 199, 40, 30);
    g.fillStyle = '#22262a'; g.fillRect(0, 262, w, 12);
    g.fillStyle = '#6c8794'; g.fillRect(8, 280, 144, 72); g.fillStyle = '#2a2f33'; for (const x of [8, 56, 104, 149]) g.fillRect(x, 280, 3, 72);
  });
}
function redWall(g, w, h) {
  g.fillStyle = RED; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 400; i++) { g.fillStyle = R() < 0.5 ? 'rgba(80,20,10,0.10)' : 'rgba(255,170,140,0.08)'; g.fillRect(R() * w, R() * h, 2, 3); }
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
