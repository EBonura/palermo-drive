// The city's hospitals other than Villa Sofia (that one is in lmc-villa-boccadifalco.js), each one landmark over its OpenStreetMap hospital site: Policlinico Paolo Giaccone, Ospedale Civico, Ospedale dei Bambini, Buccheri La Ferla, Cervello,
// Ingrassia, Albanese, La Maddalena, Villa Belmonte, Guadagna, the Centro Traumatologico Ortopedico and the old psychiatric hospital pavilions (ASL, Via La Loggia). Footprints and heights come from the game's baked tiles
// (src/landmarks/lmc-hosp-data.js); the looks from photos, looked at only (Mapillary street level, CC BY-SA 4.0, and Wikimedia Commons; none is in the repo) and from the notes of the photo research:
//   Policlinico: older pavilions of ochre and sand plaster, three to four storeys, with a heavy cornice, tall windows with pale green shutters; a brick-red four-storey block; taller beige slabs behind.
//   Civico: a long beige plaster slab with a regular grid of windows and reddish shutters at the entrance, ochre pavilions with orange-red hipped roofs, smooth cream service blocks, tall beige blocks with water tanks on the roof.
//   Ospedale dei Bambini: one four-storey block in smooth peach plaster whose walls are mostly wide brown-red louvre panels.   Buccheri La Ferla: a cream plaster front of four storeys with projecting glazed bays, sand-ochre neighbours.
//   Cervello: seven to eight storey slabs in weathered beige and cream plaster with window bands and balcony slabs, white glazed stair strips; Ingrassia: cream blocks in a park; Albanese: low pavilions with red tiled roofs;
//   La Maddalena: a salmon-rendered tower with dark glazed bays; Villa Belmonte: sand-ochre villa blocks with crenellated parapets and terracotta roofs; Guadagna and the ASL: ochre and cream pavilions with hipped terracotta roofs.
//   Where no photo of a building exists it gets the plain colour and storeys of its site (nothing is drawn that was not seen). No signs or names are drawn.
import * as THREE from 'three';
import { defMat, initShared, begin, end, bx, cyl, prism, frame, groundY, groundRange, pairsOf, centroid, RNG, noiseDots, streaks } from './lmc-kit.js';
import { HOSP_SITES } from './lmc-hosp-data.js';
import { block, hashOf, mats as vsMats } from './lmc-villa-boccadifalco.js';

// a plastered wall: two windows to a 6.4 m tile of two storeys; kind picks the window dress
//   'pav' tall windows in pale surrounds with shutters (old pavilions), 'slab' a window band with a balcony slab, 'punch' small punched windows, 'louvre' wide louvre panels, 'glass' dark glazed bays
function wall(key, base, trim, shut, kind) {
  defMat(key, 128, 128, [6.4, 6.4], (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 600, 2, 8300 + hashOf(key) % 90, ['rgba(70,60,40,0.09)', 'rgba(255,255,250,0.10)']);
    for (let s = 0; s < 2; s++) {
      const y0 = h - (s + 1) * 64;
      if (kind === 'pav') {
        for (let k = 0; k < 2; k++) {
          const x = k * 64 + 14;
          g.fillStyle = 'rgba(30,25,18,0.28)'; g.fillRect(x - 3, y0 + 9, 42, 50); g.fillStyle = trim; g.fillRect(x - 3, y0 + 8, 40, 48); g.fillStyle = '#463f36'; g.fillRect(x + 1, y0 + 12, 32, 40);
          g.fillStyle = '#2f3840'; g.fillRect(x + 3, y0 + 14, 28, 38); g.fillStyle = 'rgba(165,190,210,0.28)'; g.fillRect(x + 3, y0 + 14, 28, 9); g.fillStyle = trim; g.fillRect(x + 16, y0 + 14, 2, 38);
          g.fillStyle = shut; g.fillRect(x - 9, y0 + 12, 9, 40); g.fillRect(x + 35, y0 + 12, 9, 40); g.fillStyle = 'rgba(0,0,0,0.25)'; for (let yy = y0 + 14; yy < y0 + 52; yy += 3) { g.fillRect(x - 9, yy, 9, 1); g.fillRect(x + 35, yy, 9, 1); }
          g.fillStyle = trim; g.fillRect(x - 5, y0 + 56, 46, 3);
        }
        g.fillStyle = 'rgba(40,32,22,0.25)'; g.fillRect(0, y0, w, 2);
      } else if (kind === 'slab') {
        g.fillStyle = trim; g.fillRect(0, y0, w, 7); g.fillStyle = 'rgba(50,40,30,0.38)'; g.fillRect(0, y0 + 7, w, 4);
        for (let k = 0; k < 4; k++) { const x = k * 32 + 5; g.fillStyle = '#463f36'; g.fillRect(x - 1, y0 + 17, 24, 30); g.fillStyle = '#2f3840'; g.fillRect(x + 1, y0 + 19, 20, 26); g.fillStyle = 'rgba(165,190,210,0.3)'; g.fillRect(x + 1, y0 + 19, 20, 7); g.fillStyle = shut; g.fillRect(x - 1, y0 + 17, 24, 4); g.fillStyle = trim; g.fillRect(x + 10, y0 + 19, 2, 26); }
        g.fillStyle = trim; g.fillRect(0, y0 + 52, w, 3);
      } else if (kind === 'punch') {
        for (let k = 0; k < 4; k++) { const x = k * 32 + 8; g.fillStyle = 'rgba(30,25,18,0.35)'; g.fillRect(x - 2, y0 + 15, 20, 26); g.fillStyle = '#3a3e42'; g.fillRect(x, y0 + 18, 16, 21); g.fillStyle = 'rgba(165,190,210,0.28)'; g.fillRect(x, y0 + 18, 16, 6); g.fillStyle = trim; g.fillRect(x - 2, y0 + 41, 20, 2); }
        g.fillStyle = 'rgba(40,32,22,0.2)'; g.fillRect(0, y0, w, 2);
      } else if (kind === 'louvre') {
        for (let yy = y0 + 6; yy < y0 + 56; yy += 4) { g.fillStyle = shut; g.fillRect(6, yy, w - 12, 2.5); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(6, yy + 2.5, w - 12, 1.2); }
        g.fillStyle = 'rgba(40,32,22,0.25)'; g.fillRect(0, y0, w, 3);
      } else {   // glass
        g.fillStyle = '#26323a'; g.fillRect(0, y0 + 8, w, 44); g.fillStyle = 'rgba(165,190,210,0.25)'; g.fillRect(0, y0 + 8, w, 12);
        for (let x = 0; x < w; x += 32) { g.fillStyle = base; g.fillRect(x, y0 + 8, 3, 44); }
        g.fillStyle = base; g.fillRect(0, y0, w, 8); g.fillRect(0, y0 + 52, w, 12);
      }
    }
    streaks(g, w, h, 8, 8390, 0.09, 50);
  });
}
let MATS = false;
function mats() {
  if (MATS) return; MATS = true; initShared(); vsMats();
  wall('hbOchre', '#d2b98f', '#ece1c6', '#7f9a78', 'pav');       // Policlinico's old pavilions: sand-ochre plaster, pale green shutters
  wall('hbOchreB', '#cdb98f', '#e8dcc0', '#9a5a46', 'pav');      // Civico's pavilions: ochre with reddish shutters
  wall('hbBrick', '#c4503a', '#eadfce', '#6c3426', 'pav');       // the brick-red block of the Policlinico
  wall('hbBeige', '#dcd0b4', '#f0e8d4', '#9a5a46', 'slab');      // long beige slabs with reddish shutters (Civico entrance slab, Policlinico, Cervello)
  wall('hbBeigeP', '#d6cdb8', '#eee7d4', '#7a7266', 'punch');    // weathered beige with punched windows (Cervello left slab, Civico tall blocks)
  wall('hbCream', '#e8dfc9', '#f5efdf', '#8a8f86', 'slab');      // lighter cream (Cervello centre, Buccheri, Ingrassia, CTO)
  wall('hbCreamP', '#e6dfcc', '#f3eddc', '#8a8f86', 'punch');    // smooth cream stucco (service blocks)
  wall('hbSand', '#d2ad78', '#ead9b4', '#6f7f68', 'pav');        // villa sandstone render (Belmonte, Guadagna, ASL)
  wall('hbPeach', '#e0b090', '#efd2bb', '#8a5a48', 'louvre');    // Ospedale dei Bambini
  wall('hbSalmon', '#d9a58f', '#ecc9b8', '#2a343c', 'glass');    // La Maddalena tower
  defMat('hbRoof', 64, 64, [3.4, 3.4], (g, w, h) => { g.fillStyle = '#b5593a'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 260, 2, 8391, ['rgba(60,20,10,0.2)', 'rgba(230,150,110,0.18)']); for (let x = 0; x < w; x += 8) { g.fillStyle = 'rgba(60,20,10,0.3)'; g.fillRect(x, 0, 1.5, h); } });
}

// per site: a function from a building to a style (wall key, tint, optional balcony slabs, hipped terracotta roof, roof colour, storey height override)
const TERRA = '#b5593a';
const STYLES = {
  policlinico: (b, h) => b.id === 'w81202205' ? { wall: 'hbBrick', roof: '#9a948a' } : h >= 17 ? { wall: 'hbBeigeP', roof: '#a49f94' } : h >= 9 ? { wall: 'hbOchre', roof: '#a8a398', hip: TERRA } : { wall: 'hbOchre', roof: '#a8a398', hip: TERRA },
  civico: (b, h) => h >= 17 ? { wall: 'hbBeigeP', roof: '#a49f94' } : h >= 11 ? { wall: 'hbBeige', roof: '#a8a398' } : h >= 7 ? { wall: 'hbOchreB', roof: '#a8a398', hip: TERRA } : { wall: 'hbCreamP', roof: '#b0aca2' },
  bambini: () => ({ wall: 'hbPeach', roof: '#aaa69c' }),
  buccheri: (b, h) => h >= 11 ? { wall: 'hbCream', roof: '#b0aca2' } : { wall: 'hbSand', roof: '#b5a88d' },
  cervello: (b, h) => h >= 14 ? { wall: hashOf(b.id) % 2 ? 'hbBeigeP' : 'hbCream', roof: '#b7b2a6', bal: h >= 20 } : { wall: 'hbCreamP', roof: '#b9b4a8' },
  ingrassia: (b, h) => ({ wall: 'hbCream', roof: '#b0aca2' }),
  albanese: (b, h) => h >= 11 ? { wall: 'hbCream', roof: '#b0aca2' } : { wall: 'hbCreamP', roof: '#b9b4a8', hip: TERRA },
  maddalena: (b, h) => h >= 12 ? { wall: 'hbSalmon', roof: '#9a958c' } : { wall: 'hbCream', roof: '#b0aca2' },
  belmonte: (b, h) => ({ wall: 'hbSand', roof: '#b5a88d', hip: TERRA }),
  guadagna: (b, h) => ({ wall: 'hbSand', roof: '#b5a88d', hip: TERRA }),
  cto: (b, h) => ({ wall: 'hbCream', roof: '#b0aca2' }),
  'asl-psich': (b, h) => ({ wall: hashOf(b.id) % 3 ? 'hbSand' : 'hbCreamP', roof: '#b5a88d', hip: TERRA }),
};

function buildSite(key) {
  mats();
  const S = HOSP_SITES[key], styleOf = STYLES[key];
  begin(groundY(S.x, S.z));
  const solids = [];
  for (const b of S.buildings) {
    const H = b.h, st = styleOf(b, H);
    const o = block(b, { wall: st.wall, c: '#ffffff', roof: b.rc ? '#' + b.rc : st.roof, bal: st.bal, hip: st.hip && H < 14 ? st.hip : undefined });
    solids.push([o.P.flat(), (b.holes || []).length ? b.holes : null, o.top]);
  }
  const o = end('Hospital ' + key); o.userData.solids = solids; return o;
}
// Only the sites with at least one photo of the buildings themselves are redrawn. Bambini (a courtyard block under a tiled roof in the generic model, one peach wall seen), Ingrassia, Albanese, Guadagna and the CTO (walls and gates only, no
// photo of a building) keep the generic buildings until a photo turns up: their data and styles stay here, ready.
const ENABLED = ['policlinico', 'civico', 'buccheri', 'cervello', 'maddalena', 'belmonte', 'asl-psich'];
export const HOSPITAL_LANDMARKS = ENABLED.map(key => {
  const S = HOSP_SITES[key];
  return { name: 'Hospital ' + key, x: S.x, z: S.z, radius: S.r, skipIds: S.buildings.map(b => b.id), build: () => buildSite(key) };
});
