// Outskirts, lane est, shopping centres and big-box retail (12 Dec 2026). The three malls (Conca d'Oro, Forum Palermo, La Torre) and the DIY store on Viale Regione Siciliana
// by the Forum already have landmark models (lmc-malls.js, lmc-out-sud.js); the chain supermarkets and the Eva centre have the `ret` style (height-fix-ovest.js RETAIL).
// Built here:
// 1. The big DIY store west of the Carini road (OSM w368694575, 11,086 m2, tagged 2.5 m by the lidar pass, so the game drew a low tan shed): Mapillary 125297939746567 (SS113 dual carriageway,
//    2021) shows a white panel box under a flat roof, a continuous green band under the roof edge, a glazed front with a green fascia at the end nearest Palermo, and a tall white gable
//    with a green triangle standing at that corner; Esri aerial: white membrane roof with roof plant, car park to the north. No lettering and no logo painted (no brands).
//    Not verified: the real wall height (read as 10 m against the lamp posts), the west and south walls (no photo), the car park (aerial only, not drawn), the gable's exact outline.
// Looked at and not built (no photo shows the building): Centro Guadagna (w80759975, 10,373 m2, aerial: skylit galleries and a car park; Mapillary within 300 m shows only the streets round it),
// Simply Market (w285402518), BricoCenter (w280104313, the one photo is a train), Centro Olimpo (w228992303), Legno Market Village (w279169124), Cash & Carry (w285447287).
import { prism, panel, defMat, frame, groundY, initShared, begin, end, RNG } from './lmc-kit.js';

// OSM outline, A and D are the ends of the long wall that faces the road (east); the entrance end is A, the north one
const LW = [[-5997.4, -6976], [-6068.6, -6938.9], [-6003.9, -6816.9], [-5932.7, -6854.1]];
const LW_H = 10;
let MATS = false;
function mats() {
  if (MATS) return; MATS = true; initShared();
  const R = RNG(4417);
  // white panel wall (a joint every 1.25 m), dust at the foot, the green band 2.4 to 3.2 m under the canvas top, which is 12 m above the foot
  defMat('lwWall', 512, 192, [40, 12], (g, w, h) => {
    g.fillStyle = '#e8e7e1'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 16) { g.fillStyle = 'rgba(120,118,108,0.15)'; g.fillRect(x, 0, 1, h); }
    for (let i = 0; i < 200; i++) { g.fillStyle = R() < 0.5 ? 'rgba(120,112,96,0.06)' : 'rgba(255,255,255,0.12)'; g.fillRect(R() * w, R() * h, 6, 14); }
    const gr = g.createLinearGradient(0, h * 0.75, 0, h); gr.addColorStop(0, 'rgba(90,86,72,0)'); gr.addColorStop(1, 'rgba(90,86,72,0.22)'); g.fillStyle = gr; g.fillRect(0, h * 0.75, w, h * 0.25);
    g.fillStyle = '#2f9a45'; g.fillRect(0, 38, w, 22);
  });
  // glazed front: dark blue glass, a mullion every 2 m, a transom, doors in the middle
  defMat('lwGlass', 256, 64, [16, 4.5], (g, w, h) => {
    g.fillStyle = '#34495c'; g.fillRect(0, 0, w, h);
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(180,205,225,0.38)'); gr.addColorStop(1, 'rgba(20,30,40,0.2)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c9ccc9'; for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 2, h); g.fillRect(0, h * 0.42, w, 2); g.fillRect(0, 0, w, 3); g.fillRect(0, h - 3, w, 3);
  });
  defMat('lwGreen', 32, 32, [1, 1], (g, w, h) => { g.fillStyle = '#2f9a45'; g.fillRect(0, 0, w, h); });
  defMat('lwRoof', 64, 64, [10, 10], (g, w, h) => { g.fillStyle = '#dcdad2'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(100,96,86,0.18)'; for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 1, h); });
  // the gable: a white triangle with a green triangle in it, transparent outside
  defMat('lwGable', 128, 160, [1, 1], (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#ecebe5'; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w, h); g.lineTo(0, h); g.closePath(); g.fill();
    g.fillStyle = '#2f9a45'; g.beginPath(); g.moveTo(w / 2, h * 0.36); g.lineTo(w * 0.78, h * 0.9); g.lineTo(w * 0.22, h * 0.9); g.closePath(); g.fill();
    g.fillStyle = 'rgba(80,76,66,0.5)'; g.fillRect(0, h - 3, w, 3);
  }, { alphaTest: 0.5, side: 2 });
}

function buildLeroyW() {
  mats();
  const lo = Math.min(...LW.map(p => groundY(p[0], p[1]))) - 0.3, top = lo + LW_H + 0.3;
  begin(lo);
  prism('lwWall', LW, lo, top, { uvo: [0, -lo / 12] });
  prism('lwRoof', LW, top, top + 0.5, {});
  // the road wall: from A to D, outward normal east
  const A = LW[0], D = LW[3], dx = D[0] - A[0], dz = D[1] - A[1], L = Math.hypot(dx, dz), ux = dx / L, uz = dz / L, nx = uz, nz = -ux;   // (nx, nz) points out of the building
  const out = (nx * (-6000 - A[0]) + nz * (-6900 - A[1])) > 0 ? -1 : 1;   // flip if it points inwards
  const ox = nx * out, oz = nz * out;
  const at = (s, d = 0.08) => [A[0] + ux * s + ox * d, A[1] + uz * s + oz * d];
  // glazed front, 34 m from the north corner, 4.6 m high, green fascia over it
  const s0 = 6, GL = 34, gy = (s) => { const p = at(s, 0); return groundY(p[0], p[1]); };
  const gc = at(s0 + GL / 2); const M = frame(gc[0], Math.min(gy(s0), gy(s0 + GL)) - 0.05, gc[1], ox, oz);
  panel('lwGlass', GL, 4.6, { M, p: [0, 0, 0], uvk: [GL / 16, 1] });
  panel('lwGreen', GL + 0.4, 0.9, { M, p: [0, 4.6, 0.03] });
  // the gable at the corner, 15 m tall, 13 m wide, on the front
  const gcn = at(s0 + 8, 0.2); panel('lwGable', 17, 19, { M: frame(gcn[0], lo + 0.1, gcn[1], ox, oz), p: [0, 0, 0] });
  return end('Magazzino del bricolage, SS113 Carini');
}

export const OUT_MALLS = [
  { name: 'Magazzino del bricolage, SS113 Carini', x: -6000, z: -6896, radius: 95, skipIds: ['w368694575'], build: buildLeroyW },
];
