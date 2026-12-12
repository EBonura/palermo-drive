// Outskirts, lane sud (south of the centre): special buildings the generic builder drew wrong. Built in code with the landmark kit (src/landmarks/lmc-kit.js).
//
// 1. The red building at the Policlinico "Paolo Giaccone" (Via del Vespro side). OSM has no outline for it (w81202204 is a small annex, left to the generic builder); the footprint is traced on the Esri aerial: about 20 x 17 m, 10.5 m tall,
//    two tall storeys of brick-red plaster, flat roof. The long east wall faces the street: the south 45% carries the big grey-scale mural of the professor in a white coat with "A.O.U. POLICLINICO" above it,
//    the north 55% the board "POLICLINICO "PAOLO GIACCONE"", the big round window, the motto in thin lettering and the glazed entrance under a dark canopy.
//    Photos looked at (Mapillary, not copied): 815182834396401, 921132970713281, 829386512901967, 1297304412254861. Not verified: the exact height (10.5 m read from the photos), the west and south walls (never seen; plain red),
//    the stair box on the roof (seen on the aerial only), the mural's exact likeness (drawn as a simple grey-scale figure).
// 2. The school at the Via Pompei bend in Bonagia (OSM w285397783, w285399055, w285399004, w285399038; no name in OSM). The game drew five tan blocks with small dark windows; the photos show cream-white plaster
//    with ribbons of blue panel windows and a sawtooth wing (its zigzag is already in the OSM outline, 32 vertices). Footprints and heights are OSM's (8.6, 10, 8.1, 4.8 m), only the wall is new.
//    Photos looked at (Mapillary, not copied): 814432999487136, 853113888620215. Not verified: the storey count and the back (courtyard) sides, which no photo shows; the sawtooth roofs are not modelled.
//    Looked at and not built: the Convento di Santa Maria di Gesu (already a model, round 2), San Ciro (already modelled), the round church Maria SS. di Pompei at (24, 3455) (its outline is a circle already, no
//    street photo shows it: walled in), the churches of San Sergio, San Basilio, Sant'Oliva, Santissimo Crocifisso and Pietratagliata (Mapillary within 90 m shows streets only, no facade).
// 3. The big DIY store on Viale Regione Siciliana by the Forum (OSM w182688237, 9,440 m2, tagged 2.5 m by the lidar pass, so the game drew a fishermen's hut 2.5 m high). Mapillary 3908429829204157 (and 2 more of that
//    walk along the road, 2014 to 2019): a windowless white panel box about 10 to 11 m tall with a roof railing, a green band under the top edge lettered in Italian with its departments
//    (BRICOLAGE, EDILIZIA, DECORAZIONE, ARREDO BAGNO, GIARDINAGGIO) and a steel stair on the corner. The shop's name and logo are not painted (no brands). Footprint is OSM's, the height 10.8 m read against the lamp posts
//    and the tram pole in the photo. Not verified: the entrance front (it is on the car-park side no photo shows), the roof (a plain flat roof with a parapet), the exact band height.
// 4. The railway yards. The tiles carry no railway at all: the Brancaccio yard (15 to 25 parallel tracks on the Esri aerial, between Via Messina Marine's rail line and the industrial estate) and the Guadagna depot
//    (sidings round the roundhouse) were bare ground. The tracks are OSM's (src/landmarks/rail-sud-data.js, 214 polylines), drawn as 4.2 m ballast strips on the ground with the sleepers and the two rails painted on
//    (one texture, no geometry beyond the quads: about 1,000 triangles in the densest 250 m cell), one landmark per 250 m cell. Not verified: which tracks are in use (all drawn the same), the turnouts (crossing
//    strips overlap), the platforms of Brancaccio station, the overhead wires and masts (seen in Mapillary 78179965 and 48518393 behind the verge, not drawn).
// Looked at and left alone: the Civico and Policlinico pavilions (the generic blocks read right in the street photos), the cemeteries and the Pagliarelli prison (not visible from any street
// photo), the Brancaccio and Roccella stations (no photo of the building).
import '../buildings/out-sud-specs.js';   // (colours read off street photos, added to PHOTO_COL)
import * as THREE from 'three';
import { PI, panel, prism, defMat, frame, groundY, initShared, begin, end, part, RNG } from './lmc-kit.js';
import { RAILS } from './rail-sud-data.js';

// footprint traced on the Esri aerial (OSM has no outline for it): the east wall runs from the south-east corner (126.5, 1199.6) up the street to the north corner (116.5, 1182); set back 2 m from the aerial roof edge because the photos show a fenced ramp in front of the wall
const NC = [116.5, 1182], SE = [126.5, 1199.6], FP = [NC, SE, [106, 1199.6], [106, 1194]];
const MID = [SE[0] + (NC[0] - SE[0]) * 0.45, SE[1] + (NC[1] - SE[1]) * 0.45];   // the mural covers the south 45% of the east wall, the board and entrance the rest
const RED = '#b8482e';
// the school: footprints and eave heights from the OSM tile data (world/tiles), metres in the game frame
const SCHOOL = [
  { id: 'w285397783', h: 8.6, p: [-61.4, 3563.6, -59.7, 3562.6, -58.9, 3564.1, -50.4, 3559.2, -55.2, 3551.0, -56.8, 3551.9, -59.3, 3547.6, -49.0, 3541.7, -41.8, 3554.1, -31.5, 3548.2, -35.9, 3540.4, -15.7, 3529.0, -10.0, 3539.3, -13.8, 3541.3, -9.8, 3547.7, -16.6, 3551.7, -4.9, 3572.1, 0.6, 3568.5, 18.8, 3599.9, 15.4, 3601.9, 17.4, 3605.3, 11.6, 3608.6, 8.8, 3603.6, 3.2, 3593.2, -4.7, 3579.5, -27.3, 3592.5, -33.9, 3581.0, -11.4, 3568.1, -19.8, 3553.6, -57.7, 3575.3, -58.1, 3574.6, -63.7, 3564.9] },
  { id: 'w285399055', h: 10.0, p: [-9.8, 3547.7, -6.4, 3545.8, -6.2, 3546.1, -4.3, 3544.9, 7.1, 3564.8, 0.6, 3568.5, -4.9, 3572.1, -16.6, 3551.7] },
  { id: 'w285399004', h: 8.1, p: [0.3, 3604.3, 2.1, 3607.5, 12.0, 3624.6, -4.6, 3634.0, -10.0, 3637.1, -16.8, 3625.4, -21.4, 3616.4] },
  { id: 'w285399038', h: 4.8, p: [3.2, 3593.2, 8.8, 3603.6, 2.1, 3607.5, 0.3, 3604.3, -21.4, 3616.4, -16.8, 3625.4, -21.0, 3627.9, -30.1, 3612.3] },
];
const flatPts = f => { const o = []; for (let i = 0; i < f.length; i += 2) o.push([f[i], f[i + 1]]); return o; };
let MATS = false;
const R = RNG(8801);
function mats() {
  if (MATS) return; MATS = true; initShared();
  // the mural wall, the wide east face 9.3 m x 13 m (canvas 256 x 352): emblem top left, "A.O.U. POLIC..." along the top, a round window top right, a grey-scale portrait, two small windows low right
  defMat('soGiacE', 256, 300, [1, 1], (g, w, h) => {
    redWall(g, w, h);
    g.fillStyle = '#e9e6e0'; g.beginPath(); g.arc(30, 26, 17, 0, PI * 2); g.fill(); g.strokeStyle = '#2a5da8'; g.lineWidth = 3; g.beginPath(); g.arc(30, 26, 12, 0, PI * 2); g.stroke();
    g.fillStyle = '#f4f1ea'; g.font = 'bold 17px sans-serif'; g.fillText('A.O.U. POLIC', 58, 34);
    g.fillStyle = '#3a4046'; g.beginPath(); g.arc(212, 62, 10, 0, PI * 2); g.fill(); g.fillStyle = '#d9d6cf'; g.beginPath(); g.arc(212, 62, 7, 0, PI * 2); g.fill();
    g.save(); g.translate(0, 300); g.scale(0.95, 0.95); g.translate(0, -352);
    // the portrait: soft grey-scale, hair mass, shaded face without features, white coat with collar, dark tie
    g.fillStyle = '#e6e4df'; g.beginPath(); g.moveTo(10, 352); g.lineTo(26, 250); g.quadraticCurveTo(40, 218, 92, 206); g.lineTo(164, 206); g.quadraticCurveTo(218, 218, 232, 262); g.lineTo(246, 352); g.fill();
    g.fillStyle = '#b8b5af'; g.beginPath(); g.moveTo(98, 204); g.lineTo(128, 262); g.lineTo(158, 204); g.lineTo(150, 200); g.lineTo(128, 238); g.lineTo(106, 200); g.fill();
    g.fillStyle = '#2b2a2c'; g.beginPath(); g.moveTo(122, 236); g.lineTo(136, 236); g.lineTo(142, 330); g.lineTo(128, 342); g.lineTo(116, 330); g.fill();
    const fg = g.createRadialGradient(124, 150, 6, 128, 156, 52); fg.addColorStop(0, '#cbc6bf'); fg.addColorStop(1, '#7d746c');
    g.fillStyle = '#9a928a'; g.fillRect(114, 192, 28, 18);
    g.fillStyle = fg; g.beginPath(); g.ellipse(128, 152, 34, 46, 0, 0, PI * 2); g.fill();
    g.fillStyle = '#2a2624'; g.beginPath(); g.ellipse(128, 118, 40, 28, 0, PI, PI * 2); g.fill(); g.beginPath(); g.ellipse(92, 134, 9, 24, 0, 0, PI * 2); g.fill(); g.beginPath(); g.ellipse(164, 134, 9, 24, 0, 0, PI * 2); g.fill();
    g.fillStyle = '#d9d4cb'; for (const y of [292, 332]) { g.fillRect(190, y - 14, 46, 28); g.fillStyle = '#4a5560'; g.fillRect(193, y - 11, 40, 22); g.fillStyle = '#d9d4cb'; }
    g.restore();
  });
  // the entrance wall, the north part of the east wall (11 m x 10.5 m, canvas 256 x 244): the board along the top, the big round window, the motto, the glazed entrance under a dark canopy
  defMat('soGiacN', 256, 244, [1, 1], (g, w, h) => {
    redWall(g, w, h);
    g.fillStyle = '#f4f1ea'; g.font = 'bold 19px sans-serif'; g.fillText('POLICLINICO "PAOLO GIACCONE"', 10, 24);
    g.fillStyle = '#e4e8ea'; g.beginPath(); g.ellipse(70, 78, 40, 30, 0, 0, PI * 2); g.fill(); g.fillStyle = '#6c8794'; g.beginPath(); g.ellipse(70, 78, 36, 26, 0, 0, PI * 2); g.fill(); g.fillStyle = '#e4e8ea'; g.fillRect(68, 52, 4, 52);
    g.fillStyle = 'rgba(245,235,225,0.8)'; g.font = 'italic 12px serif'; g.fillText('Un medico,', 176, 80); g.fillText('un eroe normale', 160, 96);
    g.fillStyle = '#e4e8ea'; g.fillRect(30, 118, 84, 48); g.fillStyle = '#6c8794'; g.fillRect(34, 122, 76, 40);
    g.fillStyle = '#22262a'; g.fillRect(20, 170, 130, 10);
    g.fillStyle = '#6c8794'; g.fillRect(26, 182, 110, 62); g.fillStyle = '#2a2f33'; for (const x of [26, 63, 100, 134]) g.fillRect(x, 182, 3, 62);
    g.fillStyle = '#e8e4dc'; g.fillRect(170, 190, 60, 54);
  });
  // the school: cream-white plaster, ribbon of blue panel windows (one storey, 3.3 m wide, 3.4 m tall)
  defMat('soSchool', 128, 128, [3.3, 3.4], (g, w, h) => {
    g.fillStyle = '#ece8dc'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 120; i++) { g.fillStyle = R() < 0.5 ? 'rgba(120,110,90,0.07)' : 'rgba(255,255,250,0.10)'; g.fillRect(R() * w, R() * h, 3, 4); }
    g.fillStyle = '#f7f5ee'; g.fillRect(34, 36, 62, 52); g.fillStyle = '#4a7fc8'; g.fillRect(38, 40, 54, 44); g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(38, 40, 54, 7);
    g.fillStyle = '#d6d1c3'; g.fillRect(0, h - 4, w, 4);
  });
}
function redWall(g, w, h) {
  g.fillStyle = RED; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 400; i++) { g.fillStyle = R() < 0.5 ? 'rgba(80,20,10,0.10)' : 'rgba(255,170,140,0.08)'; g.fillRect(R() * w, R() * h, 2, 3); }
}

function buildGiaccone() {
  mats();
  const y0 = Math.min(...FP.map(p => groundY(p[0], p[1]))) - 0.3, H = 10.5;
  begin(y0);
  prism('flat', FP, y0, y0 + H, { c: RED });
  prism('flat', FP, y0 + H, y0 + H + 0.5, { c: '#9c3a24' });                       // the parapet band
  prism('flat', [[118, 1190], [121.5, 1190], [121.5, 1193], [118, 1193]], y0 + H + 0.5, y0 + H + 2, { c: '#9c3a24' });   // the stair box seen on the aerial
  // the two parts of the east wall, from the south-east corner SE to the north corner NC
  const onEdge = (a, b, key) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), nx = -dz / L, nz = dx / L;   // outward normal (east side)
    panel(key, L - 0.05, H, { M: frame((a[0] + b[0]) / 2 + nx * 0.05, y0, (a[1] + b[1]) / 2 + nz * 0.05, nx, nz), p: [0, 0, 0] });
  };
  onEdge(SE, MID, 'soGiacE');
  onEdge(MID, NC, 'soGiacN');
  return end('Policlinico, edificio Giaccone');
}


// a footprint prism whose wall texture starts at the ground: one storey of the texture per `st` metres
function wallsOf(list, key, st, roofKey, roofCol) {
  mats();
  const all = list.flatMap(f => flatPts(f.p)), lo = Math.min(...all.map(p => groundY(p[0], p[1]))) - 0.3;
  begin(lo);
  for (const f of list) {
    const pts = flatPts(f.p), top = Math.min(...pts.map(p => groundY(p[0], p[1]))) + f.h;
    prism(key, pts, lo, top, { uvo: [0, -lo / st] });
    prism(roofKey, pts, top, top + 0.2, { c: roofCol });
  }
}
function buildSchool() { wallsOf(SCHOOL, 'soSchool', 3.4, 'flat', '#b9b2a4'); return end('Scuola, Via Pompei Bonagia'); }


// 3. the big DIY store: white panel walls with the green department band under the roof edge (canvas 512 x 192 for 40 m x 12 m: the lettering repeats every 40 m of wall)
const LM = [[4209.4, 2858.4], [4207.3, 2857.5], [4204.8, 2862.0], [4172.9, 2845.0], [4170.6, 2849.4], [4153.6, 2840.5], [4155.9, 2836.3], [4113.6, 2814.1], [4126.8, 2789.1], [4155.7, 2752.3], [4158.5, 2753.9], [4166.3, 2738.1], [4213.2, 2762.8], [4214.4, 2760.4], [4215.5, 2758.1], [4234.0, 2767.5], [4232.7, 2769.9], [4231.3, 2772.3], [4249.2, 2781.9]];
const LM_H = 10.8;
function lmMat() {
  mats();
  defMat('soLM', 512, 192, [40, 12], (g, w, h) => {
    g.fillStyle = '#e9e8e2'; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 16) { g.fillStyle = 'rgba(120,118,108,0.16)'; g.fillRect(x, 0, 1, h); }   // panel joints every 1.25 m
    for (let i = 0; i < 260; i++) { g.fillStyle = R() < 0.5 ? 'rgba(120,112,96,0.06)' : 'rgba(255,255,255,0.12)'; g.fillRect(R() * w, R() * h, 6, 14); }
    const gr = g.createLinearGradient(0, h * 0.72, 0, h); gr.addColorStop(0, 'rgba(90,86,72,0)'); gr.addColorStop(1, 'rgba(90,86,72,0.22)'); g.fillStyle = gr; g.fillRect(0, h * 0.72, w, h * 0.28);   // dust at the foot
    g.fillStyle = '#4c9a2e'; g.fillRect(0, 40, w, 38);   // the band, 2.5 m below the top of the canvas, which is 12 m above the foot, so about 1.5 m under the roof edge (canvas y runs down)
    g.fillStyle = '#f4f6ee'; g.font = 'bold 22px sans-serif'; g.textBaseline = 'middle'; g.fillText('BRICOLAGE - EDILIZIA - DECORAZIONE - ARREDO BAGNO - GIARDINAGGIO', 6, 60, 500);
  });
}
function buildDIY() {
  lmMat();
  const lo = Math.min(...LM.map(p => groundY(p[0], p[1]))) - 0.3, top = lo + LM_H + 0.3;
  begin(lo);
  prism('soLM', LM, lo, top, { uvo: [0, -lo / 12] });
  prism('flat', LM, top, top + 0.4, { c: '#c9c8c0' });
  return end('Magazzino del bricolage, Viale Regione Siciliana');
}

// 4. the yards: a flat ballast strip with sleepers and rails painted on it (3 m of track per tile, 4.2 m wide, ragged edges cut out by alpha), pieces of at most 15 m laid on the ground
const RAIL_STEP = 15, RAIL_CELL = 250, RAIL_W = 4.2;
function railMat() {
  mats();
  defMat('soRail', 128, 96, [RAIL_W, 3], (g, w, h) => {   // 32 px per metre both ways; canvas y runs along the track
    g.clearRect(0, 0, w, h);
    for (let y = 0; y < h; y++) {   // ballast: a ragged edge on each side, mid grey-brown with stones
      const a = 4 + ((y * 37) % 11) * 1.3, b = w - 4 - ((y * 53) % 9) * 1.3;
      g.fillStyle = y % 5 < 2 ? '#b3ad9f' : '#a8a294'; g.fillRect(a, y, b - a, 1);
    }
    for (let i = 0; i < 900; i++) { g.fillStyle = R() < 0.5 ? 'rgba(200,196,184,0.5)' : 'rgba(60,56,48,0.5)'; g.fillRect(8 + R() * (w - 16), R() * h, 1 + R() * 2, 1 + R() * 2); }
    for (let k = 0; k < 5; k++) { const y = k * 19.2 + 4;   // a concrete sleeper every 0.6 m, 2.6 m long (84 px) and 0.26 m wide
      g.fillStyle = '#c4c0b6'; g.fillRect(22, y, 84, 8); g.fillStyle = 'rgba(40,36,30,0.35)'; g.fillRect(22, y + 7, 84, 1); }
    for (const x of [64 - 23, 64 + 23]) { g.fillStyle = '#6a6761'; g.fillRect(x - 1.5, 0, 3, h); g.fillStyle = '#c9c6be'; g.fillRect(x - 0.5, 0, 1, h); }   // two rails, 1.435 m apart
    g.fillStyle = 'rgba(120,70,40,0.18)'; g.fillRect(64 - 23 - 2, 0, 5, h); g.fillRect(64 + 23 - 2, 0, 5, h);   // rust on the ballast beside them
  }, { alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, noShadow: true, side: THREE.DoubleSide });
}
const RAIL_CELLS = new Map();
(function () {
  RAILS.forEach((pl, wi) => {
    let along = 0;
    for (let i = 0; i + 3 < pl.length; i += 2) {
      const ax = pl[i], az = pl[i + 1], bx = pl[i + 2], bz = pl[i + 3], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / RAIL_STEP));
      for (let k = 0; k < n; k++) {
        const x0 = ax + (bx - ax) * k / n, z0 = az + (bz - az) * k / n, x1 = ax + (bx - ax) * (k + 1) / n, z1 = az + (bz - az) * (k + 1) / n;
        const key = Math.floor((x0 + x1) / 2 / RAIL_CELL) + ',' + Math.floor((z0 + z1) / 2 / RAIL_CELL);
        let a = RAIL_CELLS.get(key); if (!a) RAIL_CELLS.set(key, a = []);
        a.push([x0, z0, x1, z1, wi, (along + L * k / n) / 3]);
      }
      along += L;
    }
  });
})();
function buildRails(key) {
  railMat();
  const pcs = RAIL_CELLS.get(key), pos = [], uv = [], nor = [];
  begin(Math.min(...pcs.map(q => groundY(q[0], q[1]))) - 1);
  for (const [x0, z0, x1, z1, wi, v0] of pcs) {
    const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, nx = -uz * RAIL_W / 2, nz = ux * RAIL_W / 2, e = 0.25;   // a quarter metre of overlap hides the gap at a bend
    const ax = x0 - ux * e, az = z0 - uz * e, bx = x1 + ux * e, bz = z1 + uz * e, eps = 0.07 + (wi % 7) * 0.004, v1 = v0 + (L + 2 * e) / 3;
    const c = [[ax + nx, az + nz, 0, v0 - e / 3], [ax - nx, az - nz, 1, v0 - e / 3], [bx - nx, bz - nz, 1, v1 - e / 3], [bx + nx, bz + nz, 0, v1 - e / 3]];
    for (const i of [0, 1, 2, 0, 2, 3]) { const q = c[i]; pos.push(q[0], groundY(q[0], q[1]) + eps, q[1]); uv.push(q[2], q[3]); nor.push(0, 1, 0); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  part('soRail', g, { uv: 'keep', noao: true });
  return end('Binari ' + key);
}
const RAIL_LM = [...RAIL_CELLS.keys()].map(key => { const [i, j] = key.split(',').map(Number); return { name: 'Binari, riquadro ' + key, x: (i + 0.5) * RAIL_CELL, z: (j + 0.5) * RAIL_CELL, radius: 180, skipIds: [], build: () => buildRails(key) }; });

export const OUT_SUD = [
  { name: 'Policlinico, edificio Giaccone', x: 116, z: 1191, radius: 22, skipIds: [], build: buildGiaccone },
  { name: 'Magazzino del bricolage, Viale Regione Siciliana', x: 4172, z: 2800, radius: 85, skipIds: ['w182688237'], build: buildDIY },
  { name: 'Scuola, Via Pompei Bonagia', x: -20, z: 3578, radius: 62, skipIds: SCHOOL.map(f => f.id), build: buildSchool },
  ...RAIL_LM,
];
