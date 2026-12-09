// Piazze and piazzali of the outskirts that OSM maps only as a road junction. Their names reach the street card through src/roads/place-streets.js.
// Piazzale Castronovo (Borgo Nuovo, at the top of Via Comiso; asked for by a player who lives there, 6 Dec): a cracked asphalt square used as a car park
// under the case popolari, weedy islands of dirt with tufts of pampas grass and stones, and the Comune's white name board on two poles at the island
// that faces the cars coming up Via Comiso. Photo reference: the Giornale di Sicilia picture of the "case popolari di piazzale Castronovo" (Jan 2026).
import * as THREE from 'three';
import { TREE_CLEAR } from '../props/tree-clear.js';
import { CURB } from '../roads/streets.js';
import { PI, bx, cyl, panel, defMat, frame, groundY, initShared, RNG, begin, end, sphere } from './lmc-kit.js';

const CASTRONOVO = {
  n: 'Piazzale Castronovo',
  // the island west of the loop (raised layer of tile -12_-5), and the board on its north tip facing down Via Comiso
  island: [[-5890, -2210], [-5884, -2205], [-5878, -2201], [-5876, -2206], [-5875, -2211], [-5875, -2215], [-5882, -2212]],
  sign: [-5878.6, -2202.6, 0.37, 0.93],
};
TREE_CLEAR.push([-5880.5, -2208, 5.5]);   // the island stays weeds, no generic tree or bollard on it

let MATS = false;
function mats() {
  if (MATS) return; MATS = true; initShared();
  // the Comune's street board: white, a thin black border, black capitals
  defMat('pzBoard', 256, 64, [1, 1], (g, w, h) => {
    g.fillStyle = '#f4f4f0'; g.fillRect(0, 0, w, h); g.strokeStyle = '#1b1b1b'; g.lineWidth = 3; g.strokeRect(5, 5, w - 10, h - 10);
    g.fillStyle = '#1b1b1b'; g.textAlign = 'center'; let s = 26; const t = 'PIAZZALE CASTRONOVO';
    g.font = 'bold ' + s + 'px "Helvetica Neue", Arial, sans-serif'; while (g.measureText(t).width > w - 26 && s > 10) { s--; g.font = 'bold ' + s + 'px "Helvetica Neue", Arial, sans-serif'; }
    g.fillText(t, w / 2, h / 2 + s * 0.36);
    const r = RNG(3105); for (let i = 0; i < 90; i++) { g.fillStyle = 'rgba(90,80,60,' + (0.05 + r() * 0.1) + ')'; g.fillRect(r() * w, r() * h, 2 + r() * 4, 1 + r() * 2); }   // road dust
  }, { noShadow: true });
  // pampas and weeds: a fan of straw-green blades with pale plumes, cut out
  defMat('pzTuft', 128, 128, [1, 1], (g, w, h) => {
    g.clearRect(0, 0, w, h); const r = RNG(77);
    for (let i = 0; i < 70; i++) {
      const a = (r() - 0.5) * 1.5, L = h * (0.45 + r() * 0.5), x0 = w / 2 + (r() - 0.5) * 18;
      g.strokeStyle = r() < 0.4 ? '#8d8a4a' : r() < 0.7 ? '#6f7a3a' : '#a59a62'; g.lineWidth = 1.5 + r() * 1.5;
      g.beginPath(); g.moveTo(x0, h); g.quadraticCurveTo(x0 + Math.sin(a) * L * 0.4, h - L * 0.6, x0 + Math.sin(a) * L, h - Math.cos(a) * L); g.stroke();
    }
    for (let i = 0; i < 5; i++) {   // plumes
      const x = w * (0.3 + r() * 0.4), y = h * (0.06 + r() * 0.16);
      g.fillStyle = '#d9cfae'; g.beginPath(); g.ellipse(x, y + 10, 5, 14, (r() - 0.5) * 0.5, 0, 7); g.fill();
      g.strokeStyle = '#b9ad84'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(x, y + 22); g.lineTo(x + (r() - 0.5) * 6, h * 0.6); g.stroke();
    }
  }, { alphaTest: 0.45, side: THREE.DoubleSide, noShadow: true });
  defMat('pzPole', 0, 0, [1, 1], null, { roughness: 0.5, metalness: 0.5 });
}

const inPoly = (x, z, P) => { let o = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) o = !o; } return o; };

function buildCastronovo() {
  mats();
  const C = CASTRONOVO, I = C.island;
  const cx = I.reduce((s, p) => s + p[0], 0) / I.length, cz = I.reduce((s, p) => s + p[1], 0) / I.length, y0 = groundY(cx, cz) + CURB;
  begin(y0);
  const W = new THREE.Matrix4();   // world axes: the parts are placed in world coordinates
  // the island's dirt, a slab just over the pavement layer
  const sh = new THREE.Shape(I.map(([x, z]) => new THREE.Vector2(x - cx, -(z - cz))));
  const geo = new THREE.ShapeGeometry(sh); geo.rotateX(-PI / 2); geo.translate(cx, 0, cz);
  const pos = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < pos.count; i++) { pos.setY(i, groundY(pos.getX(i), pos.getZ(i)) + CURB + 0.04); uv.setXY(i, pos.getX(i) / 4, pos.getZ(i) / 4); }
  const dirt = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: '#8a7a5e', polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }));
  // tufts: two crossed cards each, denser in the middle, and some stones and rubble
  const r = RNG(5103);
  let n = 0;
  for (let k = 0; k < 400 && n < 26; k++) {
    const x = cx + (r() - 0.5) * 16, z = cz + (r() - 0.5) * 16; if (!inPoly(x, z, I)) continue; n++;
    const y = groundY(x, z) + CURB + 0.03, s = 0.8 + r() * 1.1, a = r() * PI;
    for (const t of [0, PI / 2]) { const M = frame(x, y, z, Math.sin(a + t), Math.cos(a + t)); panel('pzTuft', s * 1.3, s, { M, p: [0, 0, 0] }); }
  }
  for (let k = 0; k < 80; k++) {
    const x = cx + (r() - 0.5) * 16, z = cz + (r() - 0.5) * 16; if (!inPoly(x, z, I)) continue;
    sphere('flat', 0.12 + r() * 0.15, { M: W, p: [x, groundY(x, z) + CURB, z], ky: 0.5, kz: 0.8, c: r() < 0.5 ? '#9b968a' : '#c8c0ad' });
  }
  // the name board on two poles, facing the cars that come up Via Comiso
  const [sx, sz, nx, nz] = C.sign, M = frame(sx, groundY(sx, sz) + CURB, sz, nx, nz);
  for (const u of [-0.75, 0.75]) cyl('pzPole', 0.03, 0.03, 2.55, 6, { M, p: [u, 0, -0.04], c: '#8d9096' });
  bx('flat', M, -0.92, 0.92, 1.9, 2.42, -0.03, -0.01, { c: '#d8d8d2', noao: true });
  panel('pzBoard', 1.84, 0.46, { M, p: [0, 1.93, 0] });
  const g = end('Piazzale Castronovo');
  g.add(dirt);
  return g;
}

export const PIAZZE_LANDMARKS = [
  { name: 'Piazzale Castronovo', x: -5880.5, z: -2208, radius: 9, build: buildCastronovo },
];
