// Big venues, batch 2 of the missing landmarks (the owner's list of 5 Dec 2026): the Stadio delle Palme, the Palasport di Fondo Patti, the PalaOreto and the Ecomuseo Mare Memoria
// Viva in the ex Deposito Locomotive di Sant'Erasmo. Built in code with the landmark kit (src/landmarks/lmc-kit.js), like the schools (src/landmarks/lmc-schools.js) and the street culture (src/landmarks/lmc-culture.js).
// Sources: OSM (the Palme: stadium w24747856, its stand ring w634816567 and grandstand w634816565, the inner field w1364063405; Fondo Patti w40665480 and its hall w228992300; the
// PalaOreto w80743099; the Ecomuseo w931688185 and the depot w49706741) and photos found on Bing Images (the Palme: a red eight-lane track round a grass football pitch, low concrete
// terraces on the curves, a grandstand on the west straight, a glass judges' box on a steel stand, floodlight masts; Fondo Patti: a saddle roof that rises at two opposite sides,
// carried by rows of grey concrete ribs leaning out over a dark glazed skirt; the PalaOreto: salmon walls and a grey curved roof on wooden arches; the depot: a long cream hall
// with pilasters, tall arched windows framed in dark green, a terracotta roof with a raised lantern along the ridge, arches in the gable ends).
// The track was fitted to the OSM field and stands by tools/venues_bake.py (a standard 400 m track: straights 84.39 m, inner radius 36.5 m, eight lanes of 1.22 m); the stands of the
// ring follow the OSM building, column by column. Not verified, drawn as the likeliest reading: which way Fondo Patti's saddle turns, the PalaOreto's walls and entrance, the colours.
// The generic buildings these replace were drawn wrong: the Palme's stand ring was a 21 m curved block of flats with windows, Fondo Patti a 35 m box (with a block of flats, w285431066, standing in its corner).
import * as THREE from 'three';
import { PI, bx, cyl, defMat, panel, frame, groundY, initShared, begin, end, gridMesh, gable, extrude, RNG } from './lmc-kit.js';
import { pitchPaint } from '../stadium/pitch-paint.js';
import { TREE_CLEAR } from '../props/tree-clear.js';

const PALME = {"c":[-1807.5,-4332.0],"th":1.0516,"S":84.39,"R0":36.5,"NS":12,"NC":24,"stands":[["g",54.8,59.2],["g",55.6,60.1],["g",56.4,61.0],["g",57.1,64.2],["g",57.5,64.3],["g",57.9,69.6],["g",58.3,69.5],["g",58.0,69.5],["g",57.7,64.8],["g",57.5,64.8],["g",56.6,64.7],["g",55.7,60.4],["g",54.8,59.5],null,null,null,null,null,null,["t",50.4,54.5],["t",49.7,53.9],["t",49.3,53.7],["t",49.2,53.6],["t",49.0,53.5],["t",49.0,53.5],["t",49.2,53.7],["t",49.5,53.9],["t",49.7,54.1],["t",49.9,54.3],["t",50.2,54.8],["t",50.8,55.4],["t",51.6,56.2],["t",52.4,56.8],["t",52.9,57.5],["t",53.6,58.4],["t",54.3,59.2],["t",55.2,60.2],["t",56.1,61.0],["t",56.6,61.5],["t",57.1,62.1],["t",57.5,62.6],["t",57.5,62.8],["t",57.4,62.8],["t",57.3,62.9],["t",56.9,62.5],["t",56.5,62.1],["t",56.1,61.7],["t",55.4,60.9],["t",54.4,60.0],["t",53.2,58.7],["t",52.2,57.5],["t",51.2,56.4],["t",50.3,55.2],["t",49.6,54.2],["t",48.9,53.4],["t",48.3,52.6],["t",47.7,52.1],["t",47.5,51.8],["t",47.2,51.5],["t",46.9,51.1],["t",46.8,51.1],["t",46.8,51.1],["t",46.9,51.3],["t",47.2,51.8],["t",47.5,51.9],["t",48.1,52.4],null,null,null,null,null,null]};
// the grandstand (w634816565): the corners of its rectangle, the first two on the track side
const PALME_GS = [[-1830.5, -4263.0], [-1877.4, -4344.3], [-1890.5, -4336.7], [-1843.7, -4255.4]];
// Fondo Patti's hall (w228992300): its four corners, the saddle's high sides are the 1st-2nd and 3rd-4th
const PATTI = [[-3895.4, -8387.0], [-3821.8, -8425.6], [-3781.9, -8350.7], [-3855.5, -8312.1]];
// the PalaOreto (x82552) and the depot (w49706741): centre, the front's outward normal (towards the street), half width along the front, half depth
const ORETO = { c: [957.35, 2422.4], n: [-0.889, 0.458], hw: 23.45, hd: 25.05 };
const DEPOT = { c: [1686.35, 722.7], n: [-0.736, 0.677], hw: 25.2, hd: 15.15 };

// The park lawn that src/roads/streets.js drapes over the field is drawn with a polygon offset of -5: the pitch, its lines and the track pull further forward, or the lawn wins from an angle.
const OVER = (k) => ({ polygonOffset: true, polygonOffsetFactor: k, polygonOffsetUnits: k });
let MATS = false;
function mats() {
  if (MATS) return; MATS = true; initShared();
  // the track: red tartan, a white line between the eight lanes (u across the track, 0 to 1 over the eight lanes; v along it)
  defMat('vnTrack', 256, 128, [1, 1], (g, w, h) => {
    h /= 2;   // plain lanes above, finish straight below
    g.fillStyle = '#b5482f'; g.fillRect(0, 0, w, h); const r = RNG(9201);
    for (let i = 0; i < 900; i++) { g.fillStyle = r() < 0.5 ? 'rgba(90,25,15,0.18)' : 'rgba(240,150,120,0.14)'; g.fillRect(r() * w, r() * h, 2, 2); }
    // Broad footfall down each lane, with darker edges beside the paint.
    for (let k = 0; k < 8; k++) {
      const x = w * k / 8, lane = g.createLinearGradient(x, 0, x + w / 8, 0);
      lane.addColorStop(0, 'rgba(61,24,15,.16)'); lane.addColorStop(.5, 'rgba(238,166,130,.13)'); lane.addColorStop(1, 'rgba(61,24,15,.16)');
      g.fillStyle = lane; g.fillRect(x, 0, w / 8, h);
    }
    g.fillStyle = '#f2efe8'; for (let k = 0; k <= 8; k++) g.fillRect(Math.min(w - 3, Math.max(0, k / 8 * w - 1.5)), 0, 3, h);
    g.drawImage(g.canvas, 0, 0, w, h, 0, h, w, h);
    g.fillRect(0, h + 20, w, 1.5);
    g.font = 'bold 18px sans-serif'; g.textAlign = 'center';
    for (let k = 0; k < 8; k++) {
      g.save(); g.translate((k + .5) * w / 8, h + 38); g.scale(-1, 1);
      g.fillText(String(k + 1), 0, 0); g.restore();
    }
  }, { roughness: 0.95, ...OVER(-6) });
  // the pitch: mown stripes
  defMat('vnGrass', 640, 304, [160, 76], (g, w, h) => {
    pitchPaint(g, w, h, 160, 76, 100, 64, false);
  }, { roughness: 1, ...OVER(-6) });
  defMat('vnConc', 128, 128, [4, 4], (g, w, h) => {
    g.fillStyle = '#b9b4aa'; g.fillRect(0, 0, w, h); const r = RNG(9203);
    for (let i = 0; i < 500; i++) { g.fillStyle = r() < 0.5 ? 'rgba(70,65,55,0.16)' : 'rgba(255,255,250,0.12)'; g.fillRect(r() * w, r() * h, 2, 2); }
    for (let i = 0; i < 14; i++) { g.fillStyle = 'rgba(60,55,45,0.10)'; g.fillRect(r() * w, 0, 2 + r() * 4, h); }
  });
  defMat('vnSteel', 0, 0, [1, 1], null, { roughness: 0.5, metalness: 0.4 });
  defMat('vnLamp', 0, 0, [1, 1], null, { color: '#fffbe8', emissive: '#fff3c4', emissiveIntensity: 0.6, roughness: 0.4 });
  defMat('vnDark', 0, 0, [1, 1], null, { roughness: 0.3, metalness: 0.2, color: '#2c3238', side: THREE.DoubleSide });
  defMat('vnRib', 64, 64, [3, 3], (g, w, h) => { g.fillStyle = '#d6d4cd'; g.fillRect(0, 0, w, h); const r = RNG(9204); for (let i = 0; i < 160; i++) { g.fillStyle = 'rgba(60,58,50,0.18)'; g.fillRect(r() * w, r() * h, 1.5, 3 + r() * 6); } }, { side: THREE.DoubleSide });
  defMat('vnRoof', 128, 128, [6, 6], (g, w, h) => { g.fillStyle = '#9fa3a3'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(40,40,40,0.18)'; for (let x = 0; x < w; x += 8) g.fillRect(x, 0, 1, h); const r = RNG(9205); for (let i = 0; i < 300; i++) { g.fillStyle = 'rgba(80,70,50,0.12)'; g.fillRect(r() * w, r() * h, 3, 3); } });
  defMat('vnRoofW', 128, 128, [6, 6], (g, w, h) => { g.fillStyle = '#f2f0ea'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(40,40,40,0.18)'; for (let x = 0; x < w; x += 8) g.fillRect(x, 0, 1, h); const r = RNG(9205); for (let i = 0; i < 300; i++) { g.fillStyle = 'rgba(80,70,50,0.12)'; g.fillRect(r() * w, r() * h, 3, 3); } });   // Fondo Patti: the aerial shows a bright white roof
  defMat('vnSalmon', 128, 64, [3, 1.5], (g, w, h) => { g.fillStyle = '#c9876b'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(90,40,25,0.25)'; for (let y = 0; y < h; y += 8) g.fillRect(0, y, w, 1); for (let y = 0; y < h; y += 8) for (let x = (y / 8 % 2) * 8; x < w; x += 16) g.fillRect(x, y, 1, 8); });
  defMat('vnCream', 128, 128, [4, 4], (g, w, h) => { g.fillStyle = '#e3d6b8'; g.fillRect(0, 0, w, h); const r = RNG(9206); for (let i = 0; i < 400; i++) { g.fillStyle = r() < 0.5 ? 'rgba(120,100,70,0.12)' : 'rgba(255,255,245,0.14)'; g.fillRect(r() * w, r() * h, 3, 3); } });
  defMat('vnTiles', 64, 64, [1.2, 0.6], (g, w, h) => { g.fillStyle = '#b4583a'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(70,25,15,0.35)'; for (let y = 0; y < h; y += 8) g.fillRect(0, y, w, 2); for (let x = 0; x < w; x += 8) g.fillRect(x, 0, 1, h); });
  // a tall arched window of the depot: dark green frame, small panes
  defMat('vnArchWin', 64, 128, [1, 1], (g, w, h) => {
    g.clearRect(0, 0, w, h); g.fillStyle = '#2f4a38'; g.beginPath(); g.moveTo(0, h); g.lineTo(0, w / 2); g.arc(w / 2, w / 2, w / 2, PI, 0); g.lineTo(w, h); g.fill();
    g.fillStyle = '#3b4b52'; g.beginPath(); g.moveTo(5, h - 4); g.lineTo(5, w / 2); g.arc(w / 2, w / 2, w / 2 - 5, PI, 0); g.lineTo(w - 5, h - 4); g.fill();
    g.fillStyle = '#2f4a38'; for (let x = 16; x < w - 4; x += 16) g.fillRect(x - 1, 8, 3, h); for (let y = 30; y < h; y += 18) g.fillRect(0, y, w, 3);
  }, { alphaTest: 0.5, side: THREE.DoubleSide });
  const board = (key, txt, bg, fg, sub) => defMat(key, 512, 96, [1, 1], (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12); g.fillStyle = fg; g.textAlign = 'center';
    let s = 46; g.font = 'bold ' + s + 'px Arial, sans-serif'; while (g.measureText(txt).width > w - 40 && s > 12) { s--; g.font = 'bold ' + s + 'px Arial, sans-serif'; }
    g.fillText(txt, w / 2, sub ? h * 0.55 : h * 0.66); if (sub) { g.font = '20px Arial, sans-serif'; g.fillText(sub, w / 2, h * 0.84); }
  }, { roughness: 0.6 });
  board('vnPalmeSign', 'CITTÀ DI PALERMO', '#f4f1ea', '#434247', 'STADIO DELLE PALME · VITO SCHIFANI');
  defMat('vnPalmeEntry',512,128,[1,1],g=>{
    g.fillStyle='#eee9dc'; g.fillRect(0,0,512,128);
    for (const x of [85,256,427]) {
      g.fillStyle='#302c23'; g.beginPath(); g.arc(x,98,72,Math.PI,2*Math.PI);
      g.lineTo(x+72,128); g.lineTo(x-72,128); g.fill();
      g.fillStyle='#e4b52b';
      for (let i=-66;i<=66;i+=6) g.fillRect(x+i,78,2,50);
      for (const y of [76,95,114]) g.fillRect(x-69,y,138,3);
    }
  });
  board('vnOretoSign', 'PALAORETO', '#1d4f9a', '#ffffff', 'PALAZZETTO DELLO SPORT');
  board('vnPattiSign', 'PALASPORT FONDO PATTI', '#f4f1ea', '#a01e2a');
  board('vnEcoSign', 'ECOMUSEO MARE MEMORIA VIVA', '#1f4f6a', '#f2efe6', 'EX DEPOSITO LOCOMOTIVE DI SANT\'ERASMO');
}

// ====================================================================================================
// 1. Stadio delle Palme
const PA = (() => {
  const { c, th, S, NS, NC } = PALME, a = [Math.cos(th), Math.sin(th)], n = [-a[1], a[0]], N = 2 * NS + 2 * NC;
  // column j of the oval: the point on the centre frame and the outward direction there
  const col = (j) => {
    j = ((j % N) + N) % N;
    if (j < NS) return [-S / 2 + S * j / NS, n];
    j -= NS; if (j < NC) { const g = PI * j / NC, dx = Math.sin(g), dn = Math.cos(g); return [S / 2, [a[0] * dx + n[0] * dn, a[1] * dx + n[1] * dn]]; }
    j -= NC; if (j < NS) return [S / 2 - S * j / NS, [-n[0], -n[1]]];
    j -= NS; { const g = PI * j / NC, dx = -Math.sin(g), dn = -Math.cos(g); return [-S / 2, [a[0] * dx + n[0] * dn, a[1] * dx + n[1] * dn]]; }
  };
  const at = (j, r) => { const [s, u] = col(j); return [c[0] + a[0] * s + u[0] * r, c[1] + a[1] * s + u[1] * r]; };
  return { a, n, N, col, at };
})();

function buildPalme() {
  mats();
  const { R0, NS, NC, stands } = PALME, { N, at } = PA, LIFT = 0.42;   // (the oval stands on a flat platform, src/stadium/stadium-ground.js; the pitch and the track 0.42 m over it, above the park lawn layer that src/roads/streets.js drapes there)
  const y0 = groundY(PALME.c[0], PALME.c[1]); begin(y0);
  const P3 = (j, r, dy = 0) => { const [x, z] = at(j, r); return [x, groundY(x, z) + LIFT + dy, z]; };
  const rowsOf = (radii, dy) => radii.map(r => [...Array(N)].map((_, j) => P3(j, r, dy)));
  // the pitch inside the track (rings from the axis out to the inner kerb), the track, a red apron round it
  // The platform stays flat out to 48 m. Keep the curve samples and
  // map the field in metres along the oval instead of the global axes.
  const { a, n } = PA, C = PALME.c;
  gridMesh('vnGrass', rowsOf([0, R0 - 0.3], 0.02), (i, j, p) => {
    const dx = p[0] - C[0], dz = p[2] - C[1];
    return [.5 + (dx * a[0] + dz * a[1]) / 160, .5 + (dx * n[0] + dz * n[1]) / 76];
  }, { wrap: true, flip: true });
  const lane = [R0, R0 + 4.88, R0 + 9.76];
  // Use one material batch for the repeating rubber and the numbered
  // segment on the west straight. Mirror alternate repeats at their joins.
  const strips = rowsOf([R0 - 0.3, ...lane]), finish = NS + NC + 9;
  const along = j => j % 2 ? .98 : .52;
  const across = i => i === 0 ? 0 : (i - 1) / 2;
  gridMesh('vnTrack', strips, (i, j) => [across(i), along(j)], { wrap: true, flip: true, skip: (i, j) => j === finish });
  gridMesh('vnTrack', strips.map(row => row.slice(finish, finish + 2)), (i, j) => [across(i), j ? .02 : .48], { flip: true });
  gridMesh('vnTrack', [...rowsOf([R0 + 9.76, R0 + 11.5]), ...rowsOf([R0 + 12.5], -LIFT + 0.02)], (i, j, p) => [0.06, along(j)], { wrap: true, flip: true });   // (the apron: plain red, u inside the first lane's colour)
  // the inner kerb: a low white rail round the pitch
  for (let j = 0; j < N; j++) {
    const p = P3(j, R0 - 0.15, -0.04), q = P3(j + 1, R0 - 0.15, -0.04), L = Math.hypot(q[0] - p[0], q[2] - p[2]);
    bx('flat', frame((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, (q[0] - p[0]) / L, (q[2] - p[2]) / L), -0.06, 0.06, 0, 0.08, -L / 2, L / 2, { c: '#f2f0ea', noao: true });
  }
  const HL = 50;
  // goals
  for (const sg of [-1, 1]) {
    const x = C[0] + a[0] * sg * HL, z = C[1] + a[1] * sg * HL, M = frame(x, groundY(x, z) + LIFT + 0.02, z, a[0] * sg, a[1] * sg);
    for (const px of [-3.66, 3.66]) bx('flat', M, px - 0.06, px + 0.06, 0, 2.44, -0.06, 0.06, { c: '#ffffff', noao: true });
    bx('flat', M, -3.72, 3.72, 2.38, 2.5, -0.06, 0.06, { c: '#ffffff', noao: true });
  }
  // the terraces of the ring (where OSM has its stand): a front wall, five concrete steps, a back wall down to the ground
  const T = (j) => stands[((j % N) + N) % N], isT = (j) => T(j) && T(j)[0] === 't';
  const prof = [[0, 0], [0, 1.1]]; for (let k = 0; k < 5; k++) { prof.push([(k + 0.2) / 5.2, 1.1 + k * 0.45]); prof.push([(k + 1.2) / 5.2, 1.1 + k * 0.45]); prof.push([(k + 1.2) / 5.2, 1.1 + (k + 1) * 0.45]); }
  prof.push([1, 1.1 + 5 * 0.45]); prof.push([1, -0.6]);
  const tRows = prof.map(([f, h]) => [...Array(N + 1)].map((_, j) => {
    const s = isT(j) ? T(j) : (isT(j - 1) ? T(j - 1) : (isT(j + 1) ? T(j + 1) : ['t', 50, 54])), r = s[1] + (s[2] - s[1]) * f, [fx, fz] = at(j, s[1]), base = groundY(fx, fz);
    const [x, z] = at(j, r); return [x, base + h, z];
  }));
  gridMesh('vnConc', tRows, (i, j, p) => [(p[0] + p[2]) / 4, p[1] / 4], { flip: true, skip: (i, j) => !(isT(j) && isT(j + 1)) });
  // the grandstand: twelve rows with blue seats, a back wall, the canopy on steel posts, the name on the back
  {
    const [p0, p1, p2] = PALME_GS, L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), D = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const ux = (p1[0] - p0[0]) / L, uz = (p1[1] - p0[1]) / L, nx = -(p2[0] - p1[0]) / D, nz = -(p2[1] - p1[1]) / D;   // nx,nz: towards the track
    const mx = (p0[0] + p1[0]) / 2, mz = (p0[1] + p1[1]) / 2, gy = Math.min(groundY(p0[0], p0[1]), groundY(p1[0], p1[1]), groundY(mx, mz));
    const M = frame(mx, gy, mz, nx, nz), hl = L / 2;   // local x along the stand, +z towards the track, the stand goes back to z = -D
    const RW = 12, rd = (D - 1.5) / RW, rh = 0.55;
    bx('vnConc', M, -hl, hl, 0, 1.2, -1.2, 0, { c: '#c9c4b9' });   // the front wall
    for (let k = 0; k < RW; k++) {
      const zf = -1.2 - k * rd, yt = 1.2 + (k + 1) * rh;
      bx('vnConc', M, -hl, hl, 0, yt, zf - rd, zf, { c: '#c9c4b9' });
      bx('flat', M, -hl + 1, hl - 1, yt, yt + 0.42, zf - rd * 0.55, zf - rd * 0.35, { c: k % 4 === 3 ? '#e8e6e0' : '#2a5fb0', noao: true });   // the seats (a white row every fourth)
    }
    const top = 1.2 + RW * rh;
    bx('vnConc', M, -hl, hl, top, top + 1.2, -D, -D + 0.4, { c: '#c9c4b9' });
    panel('vnPalmeSign', 14, 2.6, { M, p: [0, 4.65, -D - .03], ry: PI });
    panel('vnPalmeEntry',18,4.5,{M,p:[0,.15,-D-.04],ry:PI});
    for (let x = -hl + 2; x <= hl - 2; x += 9.6) {   // the canopy posts and their raking beams
      bx('vnSteel', M, x - 0.18, x + 0.18, top, top + 4.6, -D + 0.05, -D + 0.45, { c: '#e2e4e6', noao: true });
      bx('vnSteel', M, x - 0.12, x + 0.12, top + 4.4, top + 4.75, -D, 1.5, { c: '#e2e4e6', noao: true });
    }
    bx('flat', M, -hl - 0.5, hl + 0.5, top + 4.75, top + 5.0, -D - 0.3, 1.8, { c: '#eceeee' });
    // the judges' glass box on its steel stand, at the finish line end of the stand
    const jx = hl - 5, jz = 4;
    for (const [qx, qz] of [[-1.6, -1.2], [1.6, -1.2], [-1.6, 1.2], [1.6, 1.2]]) bx('vnSteel', M, jx + qx - 0.1, jx + qx + 0.1, 0, 6.5, jz + qz - 0.1, jz + qz + 0.1, { c: '#8a9096', noao: true });
    bx('flat', M, jx - 2.1, jx + 2.1, 6.5, 6.8, jz - 1.6, jz + 1.6, { c: '#e9eaea' });
    bx('glass', M, jx - 2, jx + 2, 6.8, 9.2, jz - 1.5, jz + 1.5, { c: '#8fb0bf' });
    bx('flat', M, jx - 2.15, jx + 2.15, 9.2, 9.5, jz - 1.65, jz + 1.65, { c: '#e9eaea' });
  }
  // four floodlight masts at the corners
  for (const [j, r] of [[0, 66], [NS, 66], [NS + NC + 0.01, 64], [2 * NS + NC, 64]]) {
    const [x, z] = PA.at(j, r), y = groundY(x, z), [ox, oz] = [PALME.c[0] - x, PALME.c[1] - z], l = Math.hypot(ox, oz), M = frame(x, y, z, ox / l, oz / l);
    cyl('vnSteel', 0.35, 0.6, 28, 8, { M, c: '#9aa0a6', noao: true });
    bx('vnSteel', M, -2.4, 2.4, 27.2, 30.6, -0.4, 0, { c: '#5c6066', noao: true });
    bx('vnLamp', M, -2.2, 2.2, 27.4, 30.4, 0, 0.06, { c: '#ffffff', noao: true, rx: -0.3 });
  }
  return end('Stadio delle Palme');
}
// the walls: the front and back of the terraces, the grandstand's outline
function palmeWalls() {
  const { stands } = PALME, { N, at } = PA, w = [];
  for (let j = 0; j < N; j++) {
    const s = stands[j], t = stands[(j + 1) % N];
    if (!(s && t && s[0] === 't' && t[0] === 't')) continue;
    for (const k of [1, 2]) { const o = k === 1 ? -0.9 : 0, [ax, az] = at(j, s[k] + o), [bx_, bz] = at(j + 1, t[k] + o); w.push([ax, az, bx_, bz]); }   // (the front one 0.9 m out, so the lapa's nose stops at the steps, not in them)
  }
  for (let i = 0; i < 4; i++) { const p = PALME_GS[i], q = PALME_GS[(i + 1) % 4]; w.push([p[0], p[1], q[0], q[1]]); }
  return w;
}
// no tree in front of the Ecomuseo's board
TREE_CLEAR.push([DEPOT.c[0] + DEPOT.n[0] * (DEPOT.hd + 6), DEPOT.c[1] + DEPOT.n[1] * (DEPOT.hd + 6), 7]);
for (const u of [-8, 0, 8]) TREE_CLEAR.push([DEPOT.c[0] + DEPOT.n[0] * (DEPOT.hd + 15) + DEPOT.n[1] * u, DEPOT.c[1] + DEPOT.n[1] * (DEPOT.hd + 15) - DEPOT.n[0] * u, 6]);   // and the street trees at the kerb of Via Messina Marine in front of it
// no tree on the track, the pitch or the stands
for (const s of [-66, -33, 0, 33, 66]) TREE_CLEAR.push([PALME.c[0] + PA.a[0] * s, PALME.c[1] + PA.a[1] * s, 58]);

// ====================================================================================================
// 2. Palasport di Fondo Patti: a hyperbolic-paraboloid saddle on four leaning skirts of concrete ribs
function buildPatti() {
  mats();
  const [c0, c1, c2, c3] = PATTI, cx = (c0[0] + c2[0]) / 2, cz = (c0[1] + c2[1]) / 2;
  const base = Math.min(...PATTI.map(p => groundY(p[0], p[1]))) - 0.2; begin(base);
  // corner bilinear map: (u, v) in [-1, 1]^2 -> world xz
  const map = (u, v, k = 1) => {
    const a = (1 - u) * (1 - v) / 4, b = (1 + u) * (1 - v) / 4, c = (1 + u) * (1 + v) / 4, d = (1 - u) * (1 + v) / 4;
    const x = a * c0[0] + b * c1[0] + c * c2[0] + d * c3[0], z = a * c0[1] + b * c1[1] + c * c2[1] + d * c3[1];
    return [cx + (x - cx) * k, cz + (z - cz) * k];
  };
  const roofY = (u, v) => base + 18 + 8 * v * v - 7 * u * u;   // high along the c0-c1 and c2-c3 sides (v = -1, 1), low midway along the other two
  const G = 16, R = [];
  for (let i = 0; i <= G; i++) { const row = []; for (let j = 0; j <= G; j++) { const u = -1 + 2 * j / G, v = -1 + 2 * i / G, [x, z] = map(u, v, 1.02); row.push([x, roofY(u, v) + 0.4, z]); } R.push(row); }
  gridMesh('vnRoofW', R, (i, j, p) => [p[0] / 6, p[2] / 6], { flip: true, c: '#ffffff' });
  gridMesh('vnRoof', R, (i, j, p) => [p[0] / 6, p[2] / 6], { flip: false, c: '#77797a' });   // the underside
  // the four skirts: from the ground, set in 7 m, up to the roof's edge; a rib every 3 m standing out of the glass
  const IN = 1 - 7 / 42;
  const sides = [[(t) => [t, -1]], [(t) => [1, t]], [(t) => [-t, 1]], [(t) => [-1, -t]]];
  for (const [f] of sides) {
    const K = 28, rows = [[], []];
    for (let k = 0; k <= K; k++) {
      const t = -1 + 2 * k / K, [u, v] = f(t), [bxw, bzw] = map(u * IN, v * IN), [tx, tz] = map(u, v);
      rows[0].push([bxw, base, bzw]); rows[1].push([tx, roofY(u, v) + 0.3, tz]);
    }
    gridMesh('vnDark', rows, (i, j, p) => [j / 4, i], {});
    for (let k = 1; k < K; k++) {
      const t = -1 + 2 * k / K, [u, v] = f(t), [bxw, bzw] = map(u * IN, v * IN), [tx, tz] = map(u, v), ox = (tx - cx), oz = (tz - cz), ol = Math.hypot(ox, oz);
      const ex = ox / ol * 1.1, ez = oz / ol * 1.1, yt = roofY(u, v) + 0.5;   // the rib stands 1.1 m out of the skirt
      const P = [[[bxw, base, bzw], [bxw + ex, base, bzw + ez]], [[tx, yt, tz], [tx + ex, yt, tz + ez]]];
      gridMesh('vnRib', P, (i, j) => [j, i * 6], {});
    }
  }
  // the name on a low wall by the entrance (the middle of the low c1-c2 side)
  {
    const [x, z] = map(1.18, 0), [ix, iz] = map(0, 0), l = Math.hypot(x - ix, z - iz), M = frame(x, groundY(x, z), z, (x - ix) / l, (z - iz) / l);
    bx('vnConc', M, -6, 6, 0, 1.6, -0.3, 0, { c: '#d4cfc4' }); panel('vnPattiSign', 11, 1.2, { M, p: [0, 0.25, 0.02] });
  }
  return end('Palasport Fondo Patti');
}
function pattiWalls() {
  const [c0, c1, c2, c3] = PATTI, cx = (c0[0] + c2[0]) / 2, cz = (c0[1] + c2[1]) / 2, k = 1 - 6 / 42, P = PATTI.map(p => [cx + (p[0] - cx) * k, cz + (p[1] - cz) * k]);
  return P.map((p, i) => [p[0], p[1], P[(i + 1) % 4][0], P[(i + 1) % 4][1]]);
}

// ====================================================================================================
// 3. PalaOreto: salmon walls, a shallow curved roof across the hall, a glazed strip under it, the entrance with its board
function buildOreto() {
  mats();
  const { c, n, hw, hd } = ORETO, fx = c[0] + n[0] * hd, fz = c[1] + n[1] * hd;
  const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => [c[0] + n[1] * s * hw + n[0] * t * hd, c[1] - n[0] * s * hw + n[1] * t * hd]);
  const y = Math.min(...pts.map(p => groundY(p[0], p[1]))) - 0.3, M = frame(c[0], y, c[1], n[0], n[1]);   // local x along the front, +z out of the front
  begin(y);
  const WH = 7.8, RISE = 4.5;
  bx('vnSalmon', M, -hw, hw, 0, WH, -hd, hd, { c: '#ffffff' });
  bx('glass', M, -hw - 0.05, hw + 0.05, WH - 1.6, WH - 0.4, -hd + 1, hd - 1, { c: '#7f98a6', noao: true });   // the window band (shows on the two long sides)
  // the roof: an arch across the width, running front to back
  const AR = 14, rows = [];
  for (const zz of [-hd - 0.6, hd + 0.6]) { const r = []; for (let k = 0; k <= AR; k++) { const s = -1 + 2 * k / AR, x = s * (hw + 0.6), yy = WH + RISE * (1 - s * s); const v = new THREE.Vector3(x, yy, zz).applyMatrix4(M); r.push([v.x, v.y, v.z]); } rows.push(r); }
  gridMesh('vnRoof', rows, (i, j, p) => [j / 2, i * 8], { flip: true });
  gridMesh('vnRoof', rows, (i, j, p) => [j / 2, i * 8], { c: '#6f7272' });
  // the gable infill at both ends: a glazed lunette over the wall
  const sh = new THREE.Shape(); sh.moveTo(-hw, 0); for (let k = 0; k <= AR; k++) { const s = -1 + 2 * k / AR; sh.lineTo(s * hw, RISE * (1 - s * s)); } sh.lineTo(-hw, 0);
  extrude('glass', sh, 0.2, { M, p: [0, WH, hd - 0.3], c: '#8aa3b0' }); extrude('glass', sh, 0.2, { M, p: [0, WH, -hd + 0.1], c: '#8aa3b0' });
  // the entrance: glass doors, a canopy, the board
  bx('glass', M, -6, 6, 0, 3.2, hd, hd + 0.08, { c: '#5e7584', noao: true });
  bx('flat', M, -7.5, 7.5, 3.4, 3.7, hd, hd + 3.5, { c: '#e6e3dc' });
  for (const px of [-7, 7]) bx('vnSteel', M, px - 0.1, px + 0.1, 0, 3.4, hd + 3.2, hd + 3.4, { c: '#6a7078', noao: true });
  panel('vnOretoSign', 13, 2.4, { M, p: [0, 4.4, hd + 0.05] });
  return end('PalaOreto');
}

// ====================================================================================================
// 4. Ecomuseo Mare Memoria Viva (ex Deposito Locomotive di Sant'Erasmo): a cream hall with pilasters and arched windows, a tiled roof with a lantern, arches in the ends
function buildDepot() {
  mats();
  const { c, n, hw, hd } = DEPOT;
  const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([s, t]) => [c[0] + n[1] * s * hw + n[0] * t * hd, c[1] - n[0] * s * hw + n[1] * t * hd]);
  const y = Math.min(...pts.map(p => groundY(p[0], p[1]))) - 0.3, M = frame(c[0], y, c[1], n[0], n[1]);   // local x along the long side, +z towards Via Messina Marine
  begin(y);
  const WH = 8.2;
  bx('vnCream', M, -hw, hw, 0, WH, -hd, hd, { c: '#ffffff' });
  bx('vnCream', M, -hw - 0.3, hw + 0.3, WH - 0.5, WH, -hd - 0.3, hd + 0.3, { c: '#d9c9a6' });   // the cornice
  bx('vnCream', M, -hw - 0.15, hw + 0.15, 0, 0.8, -hd - 0.15, hd + 0.15, { c: '#c9b994' });     // the plinth
  // the long sides: a pilaster every 5 m, a tall arched window between
  const bays = Math.round(2 * hw / 5);
  for (const sg of [-1, 1]) for (let i = 0; i <= bays; i++) {
    const x = -hw + i * (2 * hw / bays);
    bx('vnCream', M, x - 0.35, x + 0.35, 0, WH - 0.5, sg * hd - 0.2, sg * hd + 0.2, { c: '#eee3c8' });
    if (i < bays) panel('vnArchWin', 2.2, 4.0, { M, p: [x + hw / bays, 1.3, sg * (hd + 0.04)], ry: sg > 0 ? 0 : PI });
  }
  // the ends: three tall arches each
  for (const sg of [-1, 1]) for (const zz of [-hd * 0.6, 0, hd * 0.6]) panel('vnArchWin', zz === 0 ? 4.2 : 3.2, zz === 0 ? 6.0 : 5.2, { M, p: [sg * (hw + 0.04), 0.9, zz], ry: sg * PI / 2 });
  // the roof along the length, and the lantern along its ridge
  const R = new THREE.Matrix4().makeRotationY(PI / 2).premultiply(M);   // gable(): ridge along local z, so turn it to run along x
  gable('vnTiles', 'vnCream', R, 2 * hd, 2 * hw, WH, 4.2, { ov: 0.5 });
  bx('vnCream', R, -2.2, 2.2, WH + 3.4, WH + 5.0, -hw * 0.8, hw * 0.8, { c: '#efe4ca' });
  bx('glass', R, -2.25, 2.25, WH + 3.8, WH + 4.7, -hw * 0.78, hw * 0.78, { c: '#526670', noao: true });
  gable('vnTiles', 'vnCream', new THREE.Matrix4().makeTranslation(0, 0, 0).premultiply(R), 4.4, hw * 1.6, WH + 5.0, 1.0, { ov: 0.3 });
  // the board on the street side
  panel('vnEcoSign', 10, 1.9, { M, p: [0, 5.6, hd + 0.25] });
  return end('Ecomuseo Mare Memoria Viva');
}

export const VENUE_LANDMARKS = [
  { name: 'Stadio delle Palme', x: PALME.c[0], z: PALME.c[1], radius: 75, skipIds: ['w634816567', 'w634816565'], dropWalls: ['w634816567', 'w634816565'], build: buildPalme, walls: palmeWalls() },
  { name: 'Palasport Fondo Patti', x: (PATTI[0][0] + PATTI[2][0]) / 2, z: (PATTI[0][1] + PATTI[2][1]) / 2, radius: 50, skipIds: ['w228992300', 'w285431066'], dropWalls: ['w228992300', 'w285431066'], build: buildPatti, walls: pattiWalls() },
  { name: 'PalaOreto', x: ORETO.c[0], z: ORETO.c[1], radius: 30, skipIds: ['x82552'], build: buildOreto },
  { name: 'Ecomuseo Mare Memoria Viva', x: DEPOT.c[0], z: DEPOT.c[1], radius: 30, skipIds: ['w49706741'], build: buildDepot },
];
