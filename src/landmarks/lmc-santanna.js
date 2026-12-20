// The lamp post in the middle of Piazza Sant'Anna, Palermo: a tall black cast iron post on a low round disc of stone, in front of the left bay of the church of Sant'Anna la Misericordia.
// Drawn from Wikimedia Commons photographs (proportions and colours only, nothing is copied): "Chiesa di Sant'Anna, Palermo, Italia - facciata.jpg" (the post and its stone disc in front of the
// fence, the two globes at the top), "Piazza sant'anna, concerto roy paci.jpg" (the post in the night, two globes on curved arms), "Chiesa di Sant'Anna la Misericordia.jpg" (the lanterns against the facade).
// Heights are estimated from a passer-by standing at its foot (about 10 m to the lamps, a disc about 2.6 m across and 0.2 m high); the exact spot is placed by eye from the same photos and the
// church's footprint (OSM way 49863590): about 5 m from the facade, five metres west of the middle door. Not verified: the pattern of the cast iron foot, the shape of the arms.
// The piazza has no trees in the photos, so this file also keeps out the two orange trees and the two fan palms that the game could plant there (which pair shows differs from one load to the next) (TREE_CLEAR; the tile's random numbers are untouched, see src/props/props.js OWN_CLEARS).
import * as THREE from 'three';
import { defMat, begin, end, part, lathe, cyl, sphere, cone, box, mul, tr, groundY, RNG } from './lmc-kit.js';
import { TREE_CLEAR } from '../props/tree-clear.js';

export const POLE = [332.0, 63.5];   // x, z in game metres
TREE_CLEAR.push([335, 90.1, 2.5], [323.7, 70, 2.5], [333.5, 82, 2.5], [349.5, 70.5, 2.5]);   // the orange trees, and the fan palms of the other planting (nothing grows there in the photos)

const IRON = '#26231f', STONE = '#8b857a';
let ready = false;
function setup() {
  if (ready) return; ready = true;
  // Keep the stone flecks stable across tile reloads and texture restores.
  defMat('snStone', 64, 64, [1.2, 1.2], (g, w, h) => {
    const random = RNG(3320635);
    g.fillStyle = '#9a9488'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) {
      g.fillStyle = i & 1 ? 'rgba(60,54,46,.22)' : 'rgba(225,218,200,.2)';
      g.fillRect(random() * w, random() * h, 2, 2);
    }
  });
  defMat('snIron', 0, 0, [1, 1], null, { roughness: 0.55, metalness: 0.25 });
  defMat('snGlass', 0, 0, [1, 1], null, { roughness: 0.3, metalness: 0, emissive: new THREE.Color('#ffb15a'), emissiveIntensity: 0.0 });
}
function buildPole() {
  setup();
  const gy = groundY(POLE[0], POLE[1]);
  begin(gy);
  const M = tr(POLE[0], gy, POLE[1]);
  // the disc: sixteen sided, a little crooked at the rim like the old cut stone, flush with the cobbles but for 0.2 m
  lathe('snStone', [[1.4, -0.1], [1.36, 0.14], [1.3, 0.2], [0.001, 0.2]], 16, { M, c: STONE, noao: true });
  // the foot: a swelling, fluted base, a collar, then a slender shaft that thins towards the top
  lathe('snIron', [[0.001, 0.2], [0.3, 0.2], [0.27, 0.45], [0.2, 0.75], [0.16, 1.1], [0.22, 1.2], [0.15, 1.35], [0.12, 1.5], [0.1, 4.5], [0.085, 8.0], [0.1, 8.1], [0.075, 8.3], [0.07, 9.4]], 10, { M, c: IRON, noao: true });
  for (const y of [2.6, 5.5]) cyl('snIron', 0.12, 0.12, 0.1, 10, { M, p: [0, y, 0], c: IRON, noao: true });   // rings on the shaft
  // two curved arms, one each side at the top, ending in a hanging lantern: the lower one on the church side, the upper one to the street (photos show them at different heights)
  const arm = (side, y0, dy) => {
    const pts = [[0, 0], [0.3, 0.45], [0.75, 0.7], [1.15, 0.45], [1.3, 0.1]];   // a scroll: up and out, then over and down
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y_0] = pts[i], [x1, y_1] = pts[i + 1], L = Math.hypot(x1 - x0, y_1 - y_0), a = Math.atan2(y_1 - y_0, x1 - x0);
      box('snIron', L + 0.03, 0.06, 0.06, { M, p: [side * (x0 + x1) / 2, y0 + (y_0 + y_1) / 2 + dy, 0], rz: side * a, c: IRON, noao: true });
      // (a box is centred on its base, so lift it by half its height; the error is under 3 cm)
    }
    const lx = side * 1.3, ly = y0 + dy;
    cyl('snIron', 0.03, 0.03, 0.35, 5, { M, p: [lx, ly - 0.25, 0], c: IRON, noao: true });   // the hanger
    cone('snIron', 0.26, 0.14, 8, { M, p: [lx, ly - 0.12, 0], c: IRON, noao: true });   // the little roof
    sphere('snGlass', 0.22, { M, p: [lx, ly - 0.62, 0], ky: 1.15, seg: 8, noao: true });   // the globe
  };
  arm(1, 8.2, 0.0); arm(-1, 8.2, -0.85);
  sphere('snIron', 0.09, { M, p: [0, 9.35, 0], noao: true });   // the finial
  const o = end("Palo in Piazza Sant'Anna");
  o.userData.lampPts = new Float32Array([POLE[0] + 1.3, gy, POLE[1], 7.5, POLE[0] - 1.3, gy, POLE[1], 6.7]);   // lit at night like the street lamps (src/environment/daynight.js: x, ground y, z, height of the lens)
  setTimeout(() => dispatchEvent(new Event('pd-lamps-changed')), 0);
  return o;
}
const r = 0.28, [px, pz] = POLE;
export const SANTANNA_POLE = { name: "Palo in Piazza Sant'Anna", x: px, z: pz, radius: 6, skipIds: [], build: buildPole,
  walls: [[px - r, pz - r, px + r, pz - r], [px + r, pz - r, px + r, pz + r], [px + r, pz + r, px - r, pz + r], [px - r, pz + r, px - r, pz - r]] };   // the post is solid
