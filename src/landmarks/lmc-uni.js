// The University campus of Viale delle Scienze: the F-104 outside Ingegneria, the building of the "Costanza" reactor and the bar kiosk facing Lettere. Registered through UNI in src/landmarks/landmarks-city.js;
// the white fronts of Ingegneria are specs in assets/facades/specs.js. Photos and the orthophoto were only looked at, nothing is copied.
// F-104: Commons "F-104-dario.JPG"; balarm.it "Un aereo in facoltà" (almost 17 m long, 7 m span, on a 4 m steel trestle); place and heading from the Regione Siciliana orthophoto (SITR 2012-13).
// Reactor: Commons "Edificio che contiene il reattore Costanza": a faceted drum, buff ribs at the corners, a band of glass blocks under the eaves, a low faceted roof, an iron fence. Footprint w44331837.
// Bar kiosk: footprint w44335378 and its roof from the orthophoto. Not verified: its fronts, sign and tables (no photo found), drawn plain.
import * as THREE from 'three';
import { TREE_CLEAR } from '../props/tree-clear.js';
import { PI, bx, cyl, cone, extrude, prism, panel, begin, end, defMat, mul, tr, rotY, frame, groundY, initShared, pairsOf, groundRange, centroid, part } from './lmc-kit.js';

// a thin square bar from a to b ([x, y, z] in the frame M)
function strut(M, a, b, t, c) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), len = d.length(), m = new THREE.Matrix4();
  m.compose(new THREE.Vector3(...a), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1));
  cyl('flat', t, t, len, 5, { M: mul(M, m), c, noao: true });
}

// ---------- the F-104 ----------
const JET = { x: -1135, z: 1211, nose: [-1, 0.12] };
function buildJet() {
  initShared();
  const y0 = groundY(JET.x, JET.z); begin(y0);
  const M = frame(JET.x, y0, JET.z, JET.nose[0], JET.nose[1]);   // +z of the frame is the nose
  const white = '#e4e6e6', grey = '#b9bec2', steel = '#8d949a', Y = 5.0;
  const along = (z, rb, rt, len, c) => cyl('flat', rt, rb, len, 10, { M, p: [0, Y, z], rx: PI / 2, c, noao: true });   // a length of fuselage from z towards the nose
  along(-7.6, 0.62, 0.82, 3.0, grey); along(-4.6, 0.82, 0.82, 7.4, white); along(2.8, 0.82, 0.55, 3.6, white); along(6.4, 0.55, 0.08, 2.4, white); along(8.8, 0.04, 0.02, 0.9, steel);
  along(-7.9, 0.5, 0.62, 0.3, '#33363a');   // the nozzle
  cyl('glass', 0.2, 0.42, 2.0, 8, { M, p: [0, Y + 0.68, 2.2], rx: PI / 2, c: '#6f8797', noao: true });   // the canopy
  for (const s of [-1, 1]) {
    cone('flat', 0.34, 1.3, 8, { M, p: [s * 0.95, Y, 0.6], rx: PI / 2, c: '#2c2f33', noao: true });   // the intake's shock cone
    cyl('flat', 0.34, 0.42, 2.2, 8, { M, p: [s * 0.95, Y, -1.6], rx: PI / 2, c: white, noao: true });
    // wing and tailplane: flat trapezoids, short and straight
    const wing = (x0, x1, za, zb, zc, zd, y) => { const sh = new THREE.Shape(); sh.moveTo(s * x0, za); sh.lineTo(s * x1, zb); sh.lineTo(s * x1, zc); sh.lineTo(s * x0, zd); sh.lineTo(s * x0, za); extrude('flat', sh, 0.09, { M, p: [0, y, 0], rx: PI / 2, c: white, noao: true }); };
    wing(0.75, 3.5, -0.6, -2.1, -3.1, -3.3, Y - 0.1);
  }
  const fin = new THREE.Shape(); fin.moveTo(-5.2, 0); fin.lineTo(-7.4, 2.5); fin.lineTo(-8.6, 2.5); fin.lineTo(-7.6, 0); fin.lineTo(-5.2, 0);
  extrude('flat', fin, 0.12, { M, p: [0.06, Y + 0.6, 0], ry: -PI / 2, c: white, noao: true });
  bx('flat', M, -1.9, 1.9, Y + 2.98, Y + 3.08, -8.6, -7.6, { c: white, noao: true });   // the tailplane on top of the fin
  cyl('flat', 0.22, 0.22, 0.03, 12, { M, p: [0.83, Y, -4.2], rz: PI / 2, c: '#2e7d46', noao: true }); cyl('flat', 0.13, 0.13, 0.05, 12, { M, p: [0.83, Y, -4.2], rz: PI / 2, c: '#c5312c', noao: true });   // roundel
  // the trestle: four splayed legs and their bracing, up to two points under the belly
  for (const s of [-1, 1]) for (const [zf, zt] of [[2.6, 1.0], [-3.4, -1.6]]) { strut(M, [s * 2.2, 0, zf], [s * 0.3, Y - 0.8, zt], 0.09, steel); strut(M, [s * 2.2, 0, zf], [-s * 0.3, Y - 0.8, zt], 0.05, steel); }
  for (const s of [-1, 1]) { strut(M, [s * 1.25, 2.1, 1.8], [s * 1.25, 2.1, -2.5], 0.05, steel); strut(M, [s * 2.2, 0.05, 2.6], [s * 2.2, 0.05, -3.4], 0.06, steel); }
  return end('F-104 di Ingegneria');
}
// the legs of the trestle are what the car meets
const jetFoot = () => { const [nx, nz] = JET.nose, l = Math.hypot(nx, nz), f = [nx / l, nz / l], r = [f[1], -f[0]], at = (a, b) => [JET.x + r[0] * a + f[0] * b, JET.z + r[1] * a + f[1] * b]; return [at(-2.2, 2.6), at(2.2, 2.6), at(2.2, -3.4), at(-2.2, -3.4)]; };
const ring = p => p.map((a, i) => { const b = p[(i + 1) % p.length]; return [a[0], a[1], b[0], b[1]]; });

// the trees mapped round the aircraft would swallow it
TREE_CLEAR.push([JET.x, JET.z, 13], [JET.x - 9, JET.z + 1, 8], [JET.x + 9, JET.z - 1, 8]);

// ---------- the reactor building ----------
const RE = { id: 'w44331837', p: [-909.9, 1041.4, -909.1, 1031.7, -907.6, 1027.3, -901.6, 1023.8, -895.0, 1025.8, -891.3, 1030.8, -892.7, 1037.5, -898.4, 1041.1, -904.9, 1040.3] };
function buildReactor() {
  initShared();
  const P = pairsOf(RE.p), rg = groundRange(P), c = centroid(P), y0 = (rg.lo + rg.hi) / 2, H = 12;
  begin(y0);
  const grow = k => P.map(p => [c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k]);
  prism('flat', P, rg.lo - 1, y0 + H - 2.6, { c: '#d6d2c6' });
  prism('glass', grow(0.99), y0 + H - 2.6, y0 + H - 1.6, { c: '#8fa3ab', noao: true });
  prism('flat', grow(1.03), y0 + H - 1.6, y0 + H - 1.1, { c: '#a69e86', noao: true });
  // the low faceted roof
  const O = grow(1.05), top = [c[0], y0 + H + 1.2, c[1]], pos = [];
  for (let i = 0; i < O.length; i++) { const a = O[i], b = O[(i + 1) % O.length], A = [a[0], y0 + H - 1.1, a[1]], B = [b[0], y0 + H - 1.1, b[1]]; const up = (B[2] - A[2]) * (top[0] - A[0]) - (B[0] - A[0]) * (top[2] - A[2]); pos.push(...(up > 0 ? [...A, ...B, ...top] : [...B, ...A, ...top]));  /* wound to face up */ }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  part('flat', g, { c: '#bdb6a2', noao: true });
  for (let i = 0; i < P.length; i++) { const p = grow(1.025)[i]; bx('flat', frame(p[0], 0, p[1], p[0] - c[0], p[1] - c[1]), -0.28, 0.28, rg.lo - 0.5, y0 + H - 0.7, -0.3, 0.2, { c: '#a69e86' }); }
  // the iron fence round it
  const F = grow(1.28);
  for (let i = 0; i < F.length; i++) {
    const a = F[i], b = F[(i + 1) % F.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ya = groundY(...a);
    panel('rail', L, 1.7, { M: frame((a[0] + b[0]) / 2, ya, (a[1] + b[1]) / 2, -(b[1] - a[1]), b[0] - a[0]), uvk: [L / 1, 1] });
  }
  const o = end('Reattore Costanza'); o.userData.solids = [[RE.p, null, y0 + H]]; return o;
}

// ---------- the bar kiosk facing Lettere ----------
const BA = { id: 'w44335378', p: [-1275.7, 1415.4, -1268.9, 1422.0, -1263.1, 1414.9, -1270.1, 1409.1] };
function signMat(key, text) {
  defMat(key, 256, 64, [1, 1], (g, w, h) => { g.fillStyle = '#7a2230'; g.fillRect(0, 0, w, h); g.fillStyle = '#f6ead2'; g.font = '700 42px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 2); });
}
import { furniture } from './lmc-kit.js';
function table(x, z, umbrella) {
  const y = groundY(x,z);
  furniture('table', x, y, z, .4, 0, umbrella ? 2.6 : .77, () => drawTable(x,z,umbrella));
}
function drawTable(x,z,umbrella) {
  const M = frame(x, groundY(x, z), z, 0, 1);
  cyl('flat', 0.05, 0.05, 0.72, 5, { M, c: '#8d949a' }); cyl('flat', 0.45, 0.45, 0.05, 10, { M, p: [0, 0.72, 0], c: '#d9dcdd' });
  for (const [dx, dz] of [[0.75, 0], [-0.75, 0]]) furniture('chair', x+dx, groundY(x,z), z, .19, 0, .95, () => { bx('flat', M, dx - 0.2, dx + 0.2, 0.42, 0.48, dz - 0.2, dz + 0.2, { c: '#b9483c' }); bx('flat', M, dx - 0.18, dx + 0.18, 0, 0.42, dz - 0.18, dz - 0.14, { c: '#7c8085' }); bx('flat', M, dx + Math.sign(dx) * 0.2 - 0.03, dx + Math.sign(dx) * 0.2 + 0.03, 0.48, 0.95, dz - 0.2, dz + 0.2, { c: '#b9483c' }); });
  if (umbrella) { cyl('flat', 0.03, 0.03, 2.3, 5, { M, c: '#8d949a' }); cone('flat', 1.3, 0.5, 8, { M, p: [0, 2.1, 0], c: '#e8e0cc' }); }
}
function buildKiosk() {
  initShared(); signMat('uniBar', 'BAR');
  const P = pairsOf(BA.p), rg = groundRange(P), c = centroid(P), y0 = (rg.lo + rg.hi) / 2;
  begin(y0);
  prism('flat', P, rg.lo - 1, y0 + 3.7, { c: '#e6e3da' });
  prism('flat', P.map(p => [c[0] + (p[0] - c[0]) * 1.12, c[1] + (p[1] - c[1]) * 1.12]), y0 + 3.7, y0 + 4.2, { c: '#cfccc2', noao: true });
  for (const [dx, dz] of [[-1.2, 0.4], [0.6, -0.8], [1.4, 1.0]]) cyl('flat', 0.45, 0.45, 0.4, 8, { M: frame(c[0] + dx, y0 + 4.2, c[1] + dz, 0, 1), c: '#a9adb0' });
  // the front is the side towards the road (south west): the edge from the last point to the first, and its neighbour
  for (const [i, j, sign] of [[0, 1, true], [3, 0, false]]) {
    const a = P[i], b = P[j], L = Math.hypot(b[0] - a[0], b[1] - a[1]); let nx = -(b[1] - a[1]) / L, nz = (b[0] - a[0]) / L;
    if (((a[0] + b[0]) / 2 - c[0]) * nx + ((a[1] + b[1]) / 2 - c[1]) * nz < 0) { nx = -nx; nz = -nz; }
    const M = frame((a[0] + b[0]) / 2 + nx * 0.05, y0, (a[1] + b[1]) / 2 + nz * 0.05, nx, nz);
    bx('glass', M, -L * 0.36, L * 0.36, 0.1, 2.6, -0.04, 0.02, { c: '#3b4a52', noao: true });
    for (let x = -L * 0.36; x <= L * 0.361; x += L * 0.18) bx('flat', M, x - 0.05, x + 0.05, 0.1, 2.6, 0, 0.07, { c: '#8d949a' });
    if (sign) { panel('uniBar', 3.2, 0.8, { M, p: [0, 2.75, 0.45] }); for (let k = -2; k <= 2; k++) table((a[0] + b[0]) / 2 + nx * 2.4 + (b[0] - a[0]) / L * k * 2.1, (a[1] + b[1]) / 2 + nz * 2.4 + (b[1] - a[1]) / L * k * 2.1, k % 2 === 0); }
  }
  const o = end('Bar davanti a Lettere'); o.userData.solids = [[BA.p, null, y0 + 3.7]]; return o;
}

export const UNI = [
  { name: 'F-104 di Ingegneria', x: JET.x, z: JET.z, radius: 20, skipIds: [], build: buildJet, walls: ring(jetFoot()) },
  { name: 'Reattore Costanza', x: -901, z: 1033, radius: 20, skipIds: [RE.id], build: buildReactor },
  { name: 'Bar davanti a Lettere', x: -1270, z: 1415, radius: 20, skipIds: [BA.id], build: buildKiosk },
];
