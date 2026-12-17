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
import { box, PI, panel, prism, defMat, frame, groundY, initShared, begin, end, part, RNG } from './lmc-kit.js';
import { RAILS } from './rail-sud-data.js';
import { railLandmarks } from './rail-strip.js';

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

// 4. the yards: drawn by the shared strip builder (src/landmarks/rail-strip.js). The Brancaccio yard has contact-line masts in the Mapillary photos (Via Pecoraino 78179965, 48518393), so its long tracks get masts.
const RAIL_LM = railLandmarks(RAILS, { name: 'Binari', masts: true, mastMin: 200 });

// Island in the 8.5 m gap between ways 151 and 138/213. The geometry
// follows the surveyed axis. Platform finish and furniture are illustrative.
function brancaccioPlatform(){
  initShared();
  defMat('brancaccioName',512,64,[1,1],g=>{
    g.fillStyle='#173863';g.fillRect(0,0,512,64);
    g.fillStyle='#fff';g.textAlign='center';g.font='bold 40px Arial';
    g.fillText('Palermo Brancaccio',256,46,490);
  });
  const x=2739.57-.61*4.23,z=2500.09+.79*4.23;
  const base=groundY(x,z);
  begin(base);
  for(let i=-4;i<4;i++){
    const d=i*9+4.5,X=x+d*.791,Z=z+d*.612;
    const M=frame(X,groundY(X,Z),Z,-.612,.791);
    box('flat',9.02,1,3.65,{M,p:[0,-.32,0],c:'#a39c8e'});
    for(const side of [-1,1]){
      box('flat',9,.024,.16,{M,p:[0,.683,side*1.48],c:'#ffcf39'});
      box('flat',9,.17,.18,{M,p:[0,.52,side*1.76],c:'#e6e1d6'});
    }
    if(i===-3||i===2){
      for(const s of [-1,1])box('flat',.09,2.68,.09,{M,p:[s*1.99,.68,0],c:'#767a76'});
      box('flat',4.9,.62,.12,{M,p:[0,2.78,0],c:'#213650'});
      for(const s of [-1,1])panel('brancaccioName',4.88,.61,{M,p:[0,2.79,s*.067],ry:s<0?PI:0});
    }
    if(i===-1||i===0){
      box('flat',9, .19,3.75,{M,p:[0,4.1,0],c:'#d7d7cc'});
      for(const s of [-1,1]){
        box('flat',.15,3.45,.17,{M,p:[s*3.1,.68,0],c:'#606872'});
        box('flat',.11,.41,.88,{M,p:[s*1,.68,0],c:'#3d484e'});
      }
      box('flat',2.55,.12,1,{M,p:[0,1.09,0],c:'#708399'});
    }
  }
  return end('Palermo Brancaccio');
}

export const OUT_SUD = [
  {name:'Palermo Brancaccio',x:2737,z:2503,radius:42,skipIds:[],build:brancaccioPlatform},
  { name: 'Policlinico, edificio Giaccone', x: 116, z: 1191, radius: 22, skipIds: [], build: buildGiaccone },
  { name: 'Magazzino del bricolage, Viale Regione Siciliana', x: 4172, z: 2800, radius: 85, skipIds: ['w182688237'], build: buildDIY },
  { name: 'Scuola, Via Pompei Bonagia', x: -20, z: 3578, radius: 62, skipIds: SCHOOL.map(f => f.id), build: buildSchool },
  ...RAIL_LM,
];
