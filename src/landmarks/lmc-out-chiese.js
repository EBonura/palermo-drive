// Outskirts, lane est (12 Dec 2026): parish churches of the borgate and post-war quarters that the tiles drew as the same generic stone church (pilasters, baroque portal) or as a plain block.
// Footprints are the OSM ones as baked in the tiles; the front is the edge that faces the Mapillary camera of the photo named below. Everything read off the photos is a shape, a proportion or a
// colour, nothing is copied; heights are the baked ones or read against the neighbours in the photo (not measured).
// 1. Old plain fronts, built by the parametric builder of src/landmarks/lmc-churches.js (row = id, name, footprint, front, baked height, hash, style):
//    Maria SS. del Rosario (Via Noce area, -4631 694): Mapillary 1108249199657066, a cream gabled front, one arched door with a mosaic niche over it and a round window; plain.
//    Maria SS. Assunta (-2609 -395): Mapillary 1490175664954116 / 1194127145330025, a small church squeezed between flats, a plain front with a gable (the bell gable is not drawn).
//    Anime Sante del Purgatorio (Via Villaciambra side, 2465 7580): Mapillary 285122180011041, a small plain front; plain.
//    Chapel at -4432 2260 (no name in the map): Mapillary 1203618656749420, a small front with a curved pediment and a garden wall; baroque (one bay wide, so no towers).
//    Sant'Oliva (-2891 1528): Mapillary 139026404927434 (pink plaster, a square campanile at the left of the front with a pyramid cap and a cross, a cross on the gable): plain front + the campanile below.
// 2. Maria SS. di Pompei (OSM w80933366, 25 3456): Mapillary 1298517357216405 and 485428762901279 (Via dell'Orsa Minore side): a modern parish church in pale concrete, a low blank body and one
//    tall concrete sail that sweeps up to a point, a green steel fence round the plot. The sail's place (24, 3441) is where the sight lines of the two photos cross; its height (about 16 m) and
//    width are read against the trees and flats in the photos. The round gold windows, the fence and the inside of the plot are not drawn.
// 3. Sacro Cuore (Villabate, OSM w48009587, 6551 3948): Mapillary 225483918916664 and 2954448568125061 show, over the roofs at the end of the street, a slim round tower with an open cage at the
//    top and a cross. Only the tower is drawn, at the north tip of the footprint (the crossing of the two sight lines, 6557 3928); its height (about 21 m) is read against the flats in the photo.
//    The church itself was not seen in any photo and stays the generic one.
// Looked at and not built: the church at 602 4166 (Mapillary 1209214622829338: a tall ochre nave wall and a corner belfry, which the plain front does not show: left generic), Santi Cosma e Damiano (Sferracavallo, already in round2), San Girolamo (Mondello, lmc-g.js), Terrasanta, Mediatrice, San Agatone (side wall only), Pietratagliata and
// Sant'Ernesto (no church in the photos), San Basilio (a slim campanile in Mapillary 613599732907554 but its place on the footprint is not certain), Madonna della Lettera, Regina degli
// Apostoli, Madonna della Provvidenza (no photo that shows the church).
import * as THREE from 'three';
import { PI, bx, cyl, pyramid, extrude, prism, begin, end, defMat, mul, tr, frame, groundY, initShared, pairsOf, groundRange } from './lmc-kit.js';
import { makeChurch } from './lmc-churches.js';

const ROWS = [
  ["w1027087141", "Chiesa Maria Santissima del Rosario", [-4635.9, 686.9, -4636.8, 688.8, -4636.9, 691.1, -4635.0, 694.8, -4631.3, 702.0, -4630.3, 702.0, -4627.7, 706.3, -4619.5, 701.5, -4626.6, 689.4, -4631.0, 686.7, -4632.7, 686.5], [-4623.6, 703.9, 0.505, 0.863, 9.502], 15.8, 230, "plain"],
  ["w279167881", "Parrocchia Maria SS. Assunta", [-2612.1, -395.2, -2612.0, -396.5, -2611.3, -397.7, -2610.3, -398.5, -2609.0, -398.9, -2607.6, -398.8, -2606.6, -398.3, -2605.8, -397.5, -2605.3, -396.5, -2605.2, -395.3, -2604.6, -395.3, -2607.1, -379.9, -2614.1, -381.2], [-2610.6, -380.55, -0.183, 0.983, 7.12], 6.6, 229, "plain"],
  ["w487530926", "Chiesa delle Anime Sante del Purgatorio", [2456.7, 7585.0, 2463.6, 7571.3, 2473.7, 7573.0, 2465.2, 7590.2], [2460.15, 7578.15, -0.893, -0.45, 15.339], 11.2, 647, "plain"],
  ["w81946577", "Cappella (Altarello)", [-4426.7, 2249.7, -4423.7, 2253.4, -4428.1, 2256.9, -4424.2, 2265.3, -4437.1, 2272.5, -4439.0, 2265.3, -4434.1, 2263.6, -4436.3, 2259.1, -4436.2, 2253.1], [-4426.15, 2261.1, 0.907, -0.421, 9.261], 8.4, 841, "baroque"],
];
const OLIVA = ["w81411194", "Sant'Oliva", [-2907.2, 1516.2, -2892.4, 1508.7, -2891.6, 1510.1, -2888.7, 1509.1, -2887.3, 1511.4, -2890.1, 1513.1, -2880.1, 1532.6, -2882.2, 1534.0, -2881.1, 1536.1, -2880.7, 1537.6, -2881.3, 1540.1, -2884.8, 1541.7, -2887.3, 1540.9, -2889.3, 1537.3, -2891.3, 1538.3, -2893.4, 1538.8, -2895.5, 1537.9, -2896.3, 1535.2, -2895.7, 1533.6, -2894.9, 1532.7, -2901.8, 1519.2, -2905.6, 1520.4], [-2898.35, 1525.95, -0.89, 0.455, 15.161], 11.4, 737, "plain"];

const POMPEI = [10, 3434, 19, 3442, 21, 3440, 16, 3436, 24, 3431, 28, 3439, 27, 3442, 29, 3444, 37, 3443, 43, 3446, 49, 3452, 50, 3457, 50, 3461, 47, 3467, 44, 3471, 36, 3473, 28, 3472, 21, 3466, 19, 3458, 17, 3459, 17, 3463, 20, 3469, 22, 3473, 16, 3481, 9, 3473, 7, 3467, 7, 3457, 9, 3449, 0, 3444];
const SAIL = [24, 3441], SAIL_N = [0.65, -0.76];   // the sail stands here, its flat side towards the street the photos were taken from
const VILLABATE = [6557, 3928];

let MATS = false;
function mats() {
  if (MATS) return; MATS = true; initShared();
  defMat('ocqConc', 128, 128, [5, 5], (g, w, h) => {
    g.fillStyle = '#d3cfc4'; g.fillRect(0, 0, w, h);
    let s = 41; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 260; i++) { g.fillStyle = r() < 0.5 ? 'rgba(90,85,75,0.10)' : 'rgba(255,255,250,0.12)'; g.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 2); }
    g.fillStyle = 'rgba(60,55,45,0.10)'; for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 1, h);   // shuttering joints
  });
}

const gy = (P) => { let lo = 1e9; for (const p of P) lo = Math.min(lo, groundY(p[0], p[1])); return lo; };

function buildPompei() {
  mats();
  const P = pairsOf(POMPEI), gr = groundRange(P); begin(gr.lo);
  const y0 = gr.hi, H = 5.2;   // the low blank body of the church
  prism('ocqConc', P, gr.lo - 1.2, y0 + H, { uv: 'world' });
  prism('flat', P, y0 + H, y0 + H + 0.15, { c: '#a9a59b', noao: true });
  // the concrete sail: a thin blade, concave on its rising side, steep on the other, ending in a point
  const sh = new THREE.Shape();
  sh.moveTo(-11, 0); sh.quadraticCurveTo(-3, 2.5, 3.2, 16.5); sh.lineTo(5.2, 16.5); sh.quadraticCurveTo(7.4, 7, 8.6, 0); sh.lineTo(-11, 0);
  const F = frame(SAIL[0], y0 + H - 0.2, SAIL[1], SAIL_N[0], SAIL_N[1]);
  extrude('ocqConc', sh, 1.5, { M: mul(F, tr(0, 0, -0.75)), uv: 'world', cs: 8 });
  const o = end('Chiesa Maria SS. di Pompei');
  o.userData.solids = [[POMPEI, null, y0 + H]];
  return o;
}

function buildVillabateTower() {
  mats();
  const [x, z] = VILLABATE, y0 = groundY(x, z); begin(y0);
  const F = frame(x, y0, z, 0, 1), SH = 14.5, CAGE = 6.5, R = 1.55;
  cyl('ocqConc', R, R * 1.08, SH, 12, { M: F, p: [0, 0, 0], uvk: [1, 1] });
  bx('ocqConc', F, -R - 0.2, R + 0.2, SH, SH + 0.35, -R - 0.2, R + 0.2, { noao: true });
  for (let i = 0; i < 8; i++) { const a = i / 8 * 2 * PI; cyl('ocqConc', 0.16, 0.16, CAGE, 5, { M: F, p: [Math.cos(a) * (R - 0.1), SH + 0.35, Math.sin(a) * (R - 0.1)], noao: true }); }
  cyl('ocqConc', R, R, 0.3, 12, { M: F, p: [0, SH + 0.35 + CAGE * 0.5, 0], noao: true });
  cyl('ocqConc', R + 0.1, R + 0.1, 0.4, 12, { M: F, p: [0, SH + 0.35 + CAGE, 0], noao: true });
  const T = SH + 0.35 + CAGE + 0.4;
  bx('flat', F, -0.09, 0.09, T, T + 3.0, -0.09, 0.09, { c: '#8a8d8e', noao: true });
  bx('flat', F, -0.8, 0.8, T + 1.9, T + 2.1, -0.09, 0.09, { c: '#8a8d8e', noao: true });
  return end('Campanile del Sacro Cuore (Villabate)');
}

// Sant'Oliva: the campanile of the photo (square, pink plaster, a pyramid cap and a cross) at the left of the front
function olivaTower({ F, y0, FZ, FW, EAVE }) {
  const W = 3.4, x1 = -FW / 2 + 0.3 + W, TH = EAVE + 8.5;
  bx('plaster', F, -FW / 2 + 0.3, x1, -1, TH, FZ - W - 0.6, FZ - 0.6, { c: '#f0cdb8' });
  bx('flat', F, -FW / 2 + 0.1, x1 + 0.2, TH - 0.3, TH + 0.25, FZ - W - 0.8, FZ - 0.4, { c: '#efe3d0', noao: true });
  pyramid('tile', W + 0.2, W + 0.2, 3.4, { M: F, p: [(-FW / 2 + 0.3 + x1) / 2, TH + 0.25, FZ - W / 2 - 0.6], c: '#a8654a', noao: true });
  const cx = (-FW / 2 + 0.3 + x1) / 2, cz = FZ - W / 2 - 0.6, cy = TH + 0.25 + 3.4;
  bx('flat', F, cx - 0.07, cx + 0.07, cy, cy + 1.7, cz - 0.07, cz + 0.07, { c: '#6c6862', noao: true });
  bx('flat', F, cx - 0.5, cx + 0.5, cy + 1.1, cy + 1.25, cz - 0.07, cz + 0.07, { c: '#6c6862', noao: true });
}

const rowEntry = (row, extra) => makeChurch(row, extra);

export const OUT_CHIESE = [
  ...ROWS.map((r) => rowEntry(r)),
  rowEntry(OLIVA, olivaTower),
  { name: 'Chiesa Maria SS. di Pompei', x: 28, z: 3455, radius: 48, skipIds: ['w80933366'], build: buildPompei },
  { name: 'Campanile del Sacro Cuore (Villabate)', x: VILLABATE[0], z: VILLABATE[1], radius: 15, skipIds: [], build: buildVillabateTower },
];
