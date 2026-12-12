// Start-pin polish, lane nord (12 Dec 2026). Places looked at: Esri aerial (zoom 19), Mapillary 377827186918920, 1450413958644410, 501029567694600, 1446279012399177 (Piazza Sferracavallo).
// Piazza Sferracavallo: the garden between the road and the houses on its west side is a raised wedge of dense old broadleaf trees and pines (aerial: a closed canopy about 25 by 45 m); the map has no
// park there and only one tree, so the game showed bare ground and two palms. Trees are planted as the tile's own holm oaks and stone pines (no model, no triangles); the retaining wall along the road
// edge is in src/walls/wall-looks-pins-nord.js. Not verified: tree count and exact crown positions (read off the aerial), the steps and benches seen in the photos (not modelled).
import { begin, end, groundY, initShared, wood, RNG } from './lmc-kit.js';

const GARDEN = [[-7407, -9108], [-7416, -9127], [-7421, -9136], [-7418, -9146], [-7410, -9140], [-7405, -9128], [-7403, -9112]];
const inPoly = (x, z, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
function buildSfGarden() {
  initShared(); const r = RNG(7311); begin();
  let n = 0;
  for (let gx = -7424; gx <= -7402 && n < 14; gx += 4.6) for (let gz = -9148; gz <= -9106 && n < 14; gz += 4.6) {
    const x = gx + (r() - 0.5) * 3, z = gz + (r() - 0.5) * 3;
    if (!inPoly(x, z, GARDEN) || r() < 0.18) continue;
    wood(r() < 0.25 ? 1 : (r() < 0.5 ? 2 : 3), x, groundY(x, z), z, r() * 6.28, 0.85 + r() * 0.45); n++;
  }
  return end('Sferracavallo piazza garden');
}
// Pallavicino (pin -2946,-6280): the Esri aerial shows a closed dark canopy about 25 by 40 m just south of the junction (centre about -2966,-6247), over what the map has as six single trees; the game showed a
// handful of small crowns. Planted as holm oaks and one stone pine, off the houses (w285441346, w285448593, w285446973). Not verified: species (read from the aerial's colour and crown size only).
const GROVE_PALL = [[-2975, -6240], [-2968, -6236], [-2961, -6240], [-2972, -6247], [-2965, -6246], [-2959, -6248], [-2974, -6254], [-2967, -6254], [-2961, -6257], [-2971, -6260], [-2965, -6262]];
function buildPallGrove() {
  initShared(); const r = RNG(5521); begin();
  for (const [gx, gz] of GROVE_PALL) { const x = gx + (r() - 0.5) * 2.5, z = gz + (r() - 0.5) * 2.5; wood(r() < 0.12 ? 1 : (r() < 0.5 ? 2 : 3), x, groundY(x, z), z, r() * 6.28, 0.95 + r() * 0.5); }
  return end('Pallavicino grove');
}
// Palasport di Fondo Patti (pin -3809,-8366): on the aerial the hall stands in a closed dark wood on its east and south sides (blocks A east, B south-east band, C north-east), the game had bare grass and a few
// trees. Holm oaks and Aleppo pines on a jittered 5.2 m grid (denser in round 4: the aerial canopy is closed), read off the aerial's canopy outline; species and exact crowns not verified.
const PATTI_WOOD = [[[-3778, -8408], [-3733, -8416], [-3728, -8346], [-3780, -8336]], [[-3815, -8332], [-3700, -8302], [-3690, -8282], [-3830, -8305]], [[-3766, -8452], [-3716, -8456], [-3720, -8412], [-3768, -8414]]];
function buildPattiWood() {
  initShared(); const r = RNG(9137); begin();
  for (const P of PATTI_WOOD) {
    const xs = P.map(q => q[0]), zs = P.map(q => q[1]);
    for (let gx = Math.min(...xs); gx <= Math.max(...xs); gx += 5.2) for (let gz = Math.min(...zs); gz <= Math.max(...zs); gz += 5.2) {
      const x = gx + (r() - 0.5) * 5, z = gz + (r() - 0.5) * 5;
      if (!inPoly(x, z, P) || r() < 0.06) continue;
      wood(r() < 0.3 ? 0 : (r() < 0.5 ? 2 : 3), x, groundY(x, z), z, r() * 6.28, 0.9 + r() * 0.6);
    }
  }
  return end('Fondo Patti wood');
}
export const OUT_PINS_NORD = [
  { name: 'Fondo Patti wood', x: -3745, z: -8370, radius: 95, skipIds: [], build: buildPattiWood },
  { name: 'Piazza Sferracavallo garden', x: -7412, z: -9126, radius: 25, skipIds: [], build: buildSfGarden },
  { name: 'Pallavicino grove', x: -2966, z: -6248, radius: 22, skipIds: [], build: buildPallGrove },
];
