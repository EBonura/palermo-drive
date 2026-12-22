import { gateWidth } from '../walls/gate-openings.js';
// Every school of the map (src/landmarks/schools-data.js, baked by tools/schools_bake.py): what makes a Palermo school read as one from the street, built in code on top of the
// generic buildings, as city landmarks (src/landmarks/landmarks-city.js) built with the full-detail tile that holds the site's centre:
//   - the railing round a school plot that OSM maps as grounds: a low plastered wall topped with iron bars, square pillars every few metres, painted the school's colour
//     (rust red, bottle green, grey or the blue of the Comune), left out where a building wall or an OSM fence already stands;
//   - the gate on the side nearest the street: two plastered pillars and a double iron gate, its leaves swung open in school hours;
//   - the name board: white with blue letters, the emblem of the Republic and the line of the PON/EU logos, over the door of the main building (and on the gate);
//   - the flags: Italy, Europe and, at the state schools, Sicily, on short poles slanting out of the street front above the door;
//   - the "bambini" warning triangle on both approaches of the street (not for the university).
// Sources: OSM (amenity=school/kindergarten/college/university/music_school, building=school/university, the plots and the buildings); street photos of Palermo schools
// (IC Colozza-Bonfiglio, IC Uditore-Setti Carraro, IC Lombardo Radice, the schools of Sperone and Brancaccio): long beige or ochre blocks, a parapet wall with iron bars,
// flags over the door, the white-and-blue name board with the PON strip. Not verified, drawn as the likeliest reading: each school's railing colour (seeded from its OSM id),
// the exact door position (the middle of the street front nearest the gate), how many flags each school flies.
import * as THREE from 'three';
import { assetUrl } from '../core/asset-url.js';
import { swapPicture } from '../core/core.js';
import { streamed } from './parts.js';
import { PI, bx, cyl, part, extrude, defMat, panel, frame, groundY, initShared, RNG, begin, endSteps, pauseModel } from './lmc-kit.js';
import { SCHOOLS } from './schools-data.js';
import { withCampusFront } from './school-front-anchors.js';
import { ADDITIONS } from './school-additions.js';

const RAIL_COL = ['#8e3a2c', '#7a2f26', '#2f5a3e', '#26473a', '#6f7478', '#5b6166', '#2c5a8a', '#9a4a2a'];
const WALL_COL = ['#b9ae98', '#ada084', '#a19c92', '#989388', '#aba28e', '#908d86'];   // worn plaster and bare grey concrete
const seedOf = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

let MATS = false;
// The coping covers the plaster top and the bottom is below the terrain.
// Keep both end faces, including on corners, slopes and beside open gates.
const wallSection = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0);
const { normal, uv } = wallSection.attributes;
for (let i = 0; i < normal.count; i++) if (normal.getX(i)) uv.setX(i, uv.getX(i) * .1);
wallSection.setIndex(Array.from(wallSection.index.array).filter(i => !normal.getY(i)));
wallSection.clearGroups();
// The first 20 cm of every other coping are inside the pillar. Leave
// the opposite end intact even where the next section changes height.
const postedCoping = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0);
postedCoping.setIndex(Array.from(postedCoping.index.array).filter(i => postedCoping.attributes.normal.getX(i) !== -1));
postedCoping.clearGroups();
const hub = new THREE.CircleGeometry(.21, 8);

function mats() {
  if (MATS) return; MATS = true; initShared();
  // iron bars over a low wall: white so the vertex colour paints them; a top and bottom rail, bars every 12 cm with a spear tip
  defMat('schBars', 64, 64, [1, 1], (g, w, h) => {
    g.clearRect(0, 0, w, h); g.fillStyle = '#ffffff';
    g.fillRect(0, 8, w, 4); g.fillRect(0, h - 5, w, 5);
    for (let x = 3; x < w; x += 8) { g.fillRect(x, 3, 2.5, h - 3); g.beginPath(); g.moveTo(x - 1, 4); g.lineTo(x + 1.25, 0); g.lineTo(x + 3.5, 4); g.fill(); }
  }, { alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6 });
  // Inset basement grilles on historic school fronts.
  defMat('schGrille',128,96,[1,1],(g,w,h)=>{
    g.clearRect(0,0,w,h);
    g.beginPath(); g.moveTo(0,h); g.lineTo(0,51);
    g.bezierCurveTo(0,-16,w,-16,w,51); g.lineTo(w,h); g.closePath();
    g.fillStyle='#242121'; g.fill(); g.clip();
    g.strokeStyle='#f0d5aa'; g.lineWidth=16; g.stroke();
    g.fillStyle='#60584b';
    for(let x=14;x<w-8;x+=10) g.fillRect(x,0,3,h);
    g.fillRect(8,52,w-16,4);
  },{alphaTest:.5});
  // a gate leaf: frame, bars, a solid band at the foot and a middle rail
  defMat('schGate', 64, 128, [1, 1], (g, w, h) => {
    g.clearRect(0, 0, w, h); g.fillStyle = '#ffffff';
    g.fillRect(0, 0, w, 5); g.fillRect(0, 0, 5, h); g.fillRect(w - 5, 0, 5, h); g.fillRect(0, h - 30, w, 30); g.fillRect(0, h * 0.45, w, 4);
    for (let x = 10; x < w - 6; x += 9) g.fillRect(x, 0, 3, h);
    // Folded kick plates and recessed ribs, shaded so the school tint still comes through.
    g.fillStyle = '#0005'; g.fillRect(4, h - 26, w - 8, 2); g.fillRect(4, h - 6, w - 8, 2);
    for (let x = 10; x < w - 6; x += 9) { g.fillRect(x + 2, 3, 1, h - 34); g.fillRect(x, h - 24, 2, 18); }
    g.fillStyle = '#0008'; g.fillRect(0, 5, w, 2); g.fillRect(0, 61, w, 2);
    for (const y of [12, 82]) { g.fillRect(0, y, 6, 7); g.fillRect(w - 6, y, 6, 7); }
  }, { alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6 });
  defMat('schPlaster', 128, 64, [3, 1.2], (g, w, h) => {
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h); const r = RNG(7101);
    for (let i = 0; i < 500; i++) { g.fillStyle = r() < 0.6 ? 'rgba(90,70,50,0.09)' : 'rgba(255,255,255,0.12)'; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
    const gb = g.createLinearGradient(0, h, 0, h * 0.55); gb.addColorStop(0, 'rgba(50,40,30,0.32)'); gb.addColorStop(1, 'rgba(50,40,30,0)'); g.fillStyle = gb; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(60,50,40,0.18)'; g.fillRect(0, 0, w, 3);
    // Faded poster outlines, lime streaks under the coping and occasional small tags.
    g.fillStyle = '#6e63532b'; g.fillRect(0, 2, w, 4);
    for (let i = 0; i < 24; i++) g.fillRect(r() * w, 3, .5 + r(), 2 + r() * 14);
    for (const x of [13, 61, 73]) {
      g.fillStyle = '#736b5a38'; g.fillRect(x, 10, 10, 14);
      g.fillStyle = '#fff8'; g.fillRect(x, 10, 9, 12);
      g.fillStyle = '#47576645'; g.fillRect(x + 1, 12, 6, 2); g.fillRect(x + 1, 16, 6, 1);
    }
    g.lineWidth = 1.1; g.strokeStyle = '#46485396'; g.beginPath();
    g.moveTo(97, 26); g.bezierCurveTo(107, 4, 102, 38, 108, 15); g.bezierCurveTo(92, 33, 113, 27, 115, 16); g.stroke();
  });
  defMat('schDoor', 96, 96, [1, 1], (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    for (const [t, c] of [[0, '#233037'], [.45, '#738e99'], [.51, '#91a59f'], [.55, '#45504e'], [1, '#24313b']]) sky.addColorStop(t, c);
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    g.fillStyle = '#12252c55'; g.fillRect(4, 43, 25, 45); g.fillRect(25, 38, 11, 50); g.fillRect(64, 40, 30, 48);
    g.fillStyle = '#f1e4ba99'; g.fillRect(9, 26, 25, 1); g.fillRect(62, 26, 25, 1);
    g.fillStyle = '#26313a'; for (const x of [0, 44, 90]) g.fillRect(x, 0, 6, h);
    g.fillStyle = '#a6a7a1'; for (const x of [0, 46, 92]) g.fillRect(x, 0, 4, h);
    for (const y of [0, 16, 87]) g.fillRect(0, y, w, y === 87 ? 9 : 3);
    g.fillStyle = '#e3ddbc'; for (const x of [5, 52]) g.fillRect(x, 52, 39, 2);
    g.fillStyle = '#252c31'; for (const x of [39, 54]) g.fillRect(x, 47, 3, 14);
    g.fillStyle = '#eeeeea'; for (const x of [39, 54]) g.fillRect(x, 47, 1, 13);
    g.fillRect(14, 33, 11, 15); g.fillStyle = '#425980'; g.fillRect(15, 34, 9, 2);
  }, { roughness: .28 });
  defMat('schPole', 0, 0, [1, 1], null, { roughness: 0.45, metalness: 0.3 });
  // a flag hangs limp from its slanting pole: the hoist runs along the top of the cloth, so each is painted turned a quarter, the hoist edge up
  // Pack the three original 64×96 cloths into one double-sided draw.
  // Extend edge texels into the gutters so mip filtering preserves their colours.
  const flags = [];
  flags.push((g, w, h) => { g.fillStyle = '#119246'; g.fillRect(0, 0, w / 3, h); g.fillStyle = '#f4f5f0'; g.fillRect(w / 3, 0, w / 3, h); g.fillStyle = '#ce2b37'; g.fillRect(2 * w / 3, 0, w / 3 + 1, h); });
  flags.push((g, w, h) => {
    g.fillStyle = '#1f3f9a'; g.fillRect(0, 0, w, h); g.fillStyle = '#f7d116';
    for (let i = 0; i < 12; i++) { const a = i * PI / 6, x = w / 2 + Math.cos(a) * h * 0.33, y = h / 2 + Math.sin(a) * h * 0.33; g.beginPath(); for (let k = 0; k < 10; k++) { const rr = k % 2 ? 1.4 : 3.4, b = -PI / 2 + k * PI / 5; g.lineTo(x + Math.cos(b) * rr, y + Math.sin(b) * rr); } g.fill(); }
  });
  flags.push((g, w, h) => {   // the Trinacria flag: red and yellow halves on the diagonal, the head with three legs in the middle
    g.fillStyle = '#c8202f'; g.fillRect(0, 0, w, h); g.fillStyle = '#f4c21b'; g.beginPath(); g.moveTo(w, 0); g.lineTo(w, h); g.lineTo(0, h); g.fill();
    g.fillStyle = '#e9c48f'; g.beginPath(); g.arc(w / 2, h / 2, 6, 0, 7); g.fill(); g.strokeStyle = '#e9c48f'; g.lineWidth = 3;
    for (let i = 0; i < 3; i++) { const a = -PI / 2 + i * 2 * PI / 3; g.beginPath(); g.moveTo(w / 2, h / 2); g.lineTo(w / 2 + Math.cos(a) * 15, h / 2 + Math.sin(a) * 15); g.lineTo(w / 2 + Math.cos(a + 0.9) * 19, h / 2 + Math.sin(a + 0.9) * 19); g.stroke(); }
  });
  defMat('schFlags', 240, 96, [1, 1], g => {
    flags.forEach((paint,i) => {
      const x = i * 80 + 8;
      g.save();
      g.translate(x + 64, 0);
      g.rotate(PI / 2);
      paint(g, 96, 64);
      g.restore();
      g.drawImage(g.canvas, x, 0, 1, 96, x - 8, 0, 8, 96);
      g.drawImage(g.canvas, x + 63, 0, 1, 96, x + 64, 0, 8, 96);
    });
  }, { side: THREE.DoubleSide, roughness: 0.85, noShadow: true });
  // the warning triangle "bambini" (figura II.26 of the Codice della Strada): red border, white field, two children walking
  defMat('schKids', 64, 64, [1, 1], (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const tri = (m, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(w / 2, 4 + m); g.lineTo(w - 3 - m * 0.87, h - 6 - m * 0.5); g.lineTo(3 + m * 0.87, h - 6 - m * 0.5); g.fill(); };
    tri(0, '#c8202f'); tri(7, '#f6f6f2');
    g.fillStyle = '#1a1a1a';
    const kid = (x, s) => { g.beginPath(); g.arc(x, 30 - 6 * s, 3.2 * s, 0, 7); g.fill(); g.fillRect(x - 2.4 * s, 30 - 2 * s, 4.8 * s, 9 * s); g.fillRect(x - 2.4 * s, 30 + 7 * s, 1.8 * s, 8 * s); g.fillRect(x + 0.8 * s, 30 + 7 * s, 1.8 * s, 8 * s); };
    kid(26, 1.15); kid(38, 0.95); g.fillRect(28, 33, 9, 1.6);
  }, { alphaTest: 0.5, side: THREE.DoubleSide, noShadow: true });
  defMat('schSignBack', 0, 0, [1, 1], null, { roughness: 0.7 });
  // hospitals: the blue H road sign (figura II.354 kind), the red PRONTO SOCCORSO sign, the barrier arm, the ambulance's sides and front
  defMat('schHosp', 64, 64, [1, 1], (g, w, h) => { g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, w, h); g.fillStyle = '#1e4f95'; g.fillRect(3, 3, w - 6, h - 6); g.fillStyle = '#f7f7f7'; g.fillRect(18, 14, 8, 36); g.fillRect(38, 14, 8, 36); g.fillRect(18, 28, 28, 8); }, { noShadow: true });
  defMat('schPS', 256, 64, [1, 1], (g, w, h) => {
    g.fillStyle = '#d4202c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.strokeRect(4, 4, w - 8, h - 8);
    g.fillStyle = '#ffffff'; g.fillRect(14, 18, 28, 8); g.fillRect(24, 8, 8, 28);   // a white cross
    g.textAlign = 'center'; fitText(g, 'PRONTO SOCCORSO', 150, 33, 190, 30); fitText(g, 'EMERGENCY · 118', 150, 53, 190, 14, '600');
  }, { noShadow: true, emissive: '#5a0a0e' });
  defMat('schBoom', 64, 8, [1.2, 0.12], (g, w, h) => { for (let x = 0; x < w; x += 16) { g.fillStyle = (x / 16) % 2 ? '#ffffff' : '#d4202c'; g.fillRect(x, 0, 16, h); } });
  defMat('schAmbSide', 256, 128, [1, 1], (g, w, h) => {
    g.fillStyle = '#f6f6f2'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ff6a13'; g.fillRect(0, 68, w, 14); g.fillRect(0, 4, w, 5);
    g.fillStyle = '#1e4f95'; g.fillRect(0, 84, w, 6);
    g.fillStyle = '#46494b'; g.fillRect(0, 111, w, 17);
    for (const x of [11, 183]) {
      g.strokeStyle = '#878a8b'; g.strokeRect(x, 13, 62, 95);
      g.fillStyle = '#222a2f'; g.fillRect(x + 4, 22, 54, 36); g.fillRect(x + 5, 61, 13, 4);
      g.fillStyle = '#516571'; g.fillRect(x + 6, 24, 50, 14);
      g.fillStyle = '#acbfc2'; g.fillRect(x + 6, 38, 50, 16);
      g.fillStyle = '#e9a84b'; g.fillRect(x + 20, 115, 12, 3);
    }
    g.fillStyle = '#bd242b'; g.font = 'bold 38px Arial, sans-serif'; g.textAlign = 'center'; g.fillText('118', w / 2, 53);
  });
  defMat('schAmbFront', 128, 128, [1, 1], (g, w, h) => {
    // Upper half on the raked windshield, lower half on the bonnet and grille.
    g.fillStyle = '#f6f6f2'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#202931'; g.fillRect(4, 3, 120, 59);
    const sky = g.createLinearGradient(0, 5, 0, 60);
    sky.addColorStop(0, '#2a3947'); sky.addColorStop(.58, '#758a94'); sky.addColorStop(.65, '#44535d'); sky.addColorStop(1, '#242830');
    g.fillStyle = sky; g.fillRect(7, 6, 114, 51);
    for (const x of [21, 74]) {
      g.fillStyle = '#27313a8f'; g.fillRect(x, 25, 29, 29);
      g.strokeStyle = '#151c21'; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 8, 57); g.lineTo(x + 30, 48); g.stroke();
    }
    g.fillStyle = '#d4202c'; g.font = 'bold 15px Arial, sans-serif'; g.textAlign = 'center'; g.save(); g.translate(64, 81); g.scale(-1, 1); g.fillText('AMBULANZA', 0, 0); g.restore();
    g.fillStyle = '#ff6a13'; g.fillRect(0, 85, w, 7); g.fillStyle = '#333b40'; g.fillRect(0, 94, w, 34);
    g.fillStyle = '#0d1015'; g.fillRect(30, 90, 68, 26); g.fillStyle = '#869096';
    for (let y = 92; y < 115; y += 5) g.fillRect(31, y, 66, 1);
    for (const x of [5, 100]) {
      g.fillStyle = '#eef0de'; g.fillRect(x, 93, 23, 9); g.fillRect(x + 7, 116, 9, 3);
      g.fillStyle = '#6899cf'; g.fillRect(x + 4, 106, 14, 4);
    }
    g.fillStyle = '#ebebe6'; g.fillRect(49, 116, 30, 7);
  });
}

// "Istituto Comprensivo Statale "Antonio Ugo"" -> ['ISTITUTO COMPRENSIVO STATALE', 'ANTONIO UGO']
const PREFIX = /^((istituto|ist\.|i\.?c\.?s?\.?|iiss|i\.i\.s\.s\.|iis|itis|iti|itc|itet|ipsia|ipssar|ipseoa|ipsseoa|ipsscst|ips|convitto|nazionale|educandato|statale|comprensivo|omnicomprensivo|scuola|scuole|plesso|sede|succursale|centrale|primaria|elementare|media|secondaria|di|del|dell'|dell’|della|dei|delle|i|ii|primo|secondo|1°|2°|grado|infanzia|materna|asilo|nido|liceo|classico|scientifico|linguistico|artistico|musicale|coreutico|europeo|internazionale|delle scienze umane|scienze|umane|tecnico|tecnologico|economico|professionale|superiore|d'istruzione|d’istruzione|istruzione|direzione|didattica|circolo|paritaria|paritario|settore|per|il|l'|l’|e|ed|commercio|turismo|geometri|industriale|alberghiero|ristorazione|servizi|agrario|nautico|conservatorio|musica|accademia|belle|arti|università|universita|degli|studi|dipartimento|facoltà|facolta|polo|didattico|aula|aule|edificio)\s+)+/i;
export function signLines(o) {
  const raw = (o.n && o.n[0]) || '';
  if (o.k === 'hosp') {   // 'Ospedale Civico e Benefratelli "G. Di Cristina" e "M. Ascoli"' -> ['OSPEDALE CIVICO E BENEFRATELLI', 'G. DI CRISTINA E M. ASCOLI']
    const i = raw.search(/[«"“]/), clean = t => t.replace(/["«»“”]/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
    return i > 0 ? [clean(raw.slice(0, i)), clean(raw.slice(i))] : ['', clean(raw)];
  }
  if (!raw) return o.k === 'uni' ? ['UNIVERSITÀ DEGLI STUDI', 'PALERMO'] : [o.k === 'asilo' ? "SCUOLA DELL'INFANZIA" : 'SCUOLA STATALE', o.street ? o.street.toUpperCase() : 'PALERMO'];
  let top = '', main = raw.replace(/\s+-\s+.*$/, '');
  const q = main.match(/^(.*?)[«"“”]\s*([^"«»“”]+?)\s*[»"“”]?\s*$/);
  if (q && q[2].length > 2) { top = q[1]; main = q[2]; }
  else { const m = main.match(PREFIX); if (m && m[0].length < main.length - 2) { top = m[0]; main = main.slice(m[0].length); } }
  top = top.replace(/[\s"«“]+$/, '').trim();
  if (!top) top = o.k === 'uni' ? 'UNIVERSITÀ DEGLI STUDI DI PALERMO' : o.k === 'asilo' ? "SCUOLA DELL'INFANZIA" : o.k === 'music' ? 'SCUOLA DI MUSICA' : 'SCUOLA';
  return [top.toUpperCase(), main.replace(/["«»“”]/g, '').trim().toUpperCase()];
}
function fitText(g, text, x, y, maxW, size, weight = 'bold') {
  let s = size; g.font = `${weight} ${s}px "Helvetica Neue", Arial, sans-serif`;
  while (s > 8 && g.measureText(text).width > maxW) { s -= 1; g.font = `${weight} ${s}px "Helvetica Neue", Arial, sans-serif`; }
  g.fillText(text, x, y);
}
// the name board: 512 x 128, white, a blue frame, the emblem on the left, the two lines of the name, the strip of EU logos along the foot
function paintSign(o, [top, main]) {
  const uni = o.k === 'uni';
  if (o.k === 'hosp') return (g, w, h) => {   // a hospital's board: white letters on the blue of the health service, a white H on the left
    g.fillStyle = '#1e4f95'; g.fillRect(0, 0, w, h); g.strokeStyle = '#f2f4f7'; g.lineWidth = 4; g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = '#f2f4f7'; g.fillRect(22, 22, 70, h - 44); g.fillStyle = '#1e4f95'; g.fillRect(36, 34, 12, h - 68); g.fillRect(66, 34, 12, h - 68); g.fillRect(36, h / 2 - 6, 42, 12);
    g.textAlign = 'center'; g.fillStyle = '#f7f8fa'; const cx = (104 + w - 14) / 2, tw = w - 130;
    if (top) { fitText(g, top, cx, 50, tw, 26, '600'); fitText(g, main, cx, 92, tw, 34); } else fitText(g, main, cx, 76, tw, 40);
  };
  return (g, w, h) => {
    const style = fronts[o.osm];
    if (style?.board && style.board !== '#ffffff') {
      g.fillStyle = style.board; g.fillRect(0,0,w,h);
      g.fillStyle = style.ink || '#ffffff'; g.textAlign = 'center';
      if (style.garland) {
        fitText(g,main,w/2,75,w-44,47);
        fitText(g,'1943',w/2,112,100,23);
        g.strokeStyle='#23583e'; g.lineWidth=8;
        for (let i=0;i<4;i++) {
          g.beginPath(); g.moveTo(i*w/4,0);
          g.quadraticCurveTo((i+.5)*w/4,44,(i+1)*w/4,0); g.stroke();
        }
        return;
      }
      if (top) fitText(g,top,w/2,42,w-36,25);
      fitText(g,main,w/2,top?91:77,w-32,42);
      return;
    }
    g.fillStyle = style?.board || '#f7f7f2'; g.fillRect(0, 0, w, h);
    g.strokeStyle = uni ? '#7a1e2a' : '#1d4f9c'; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
    // the emblem of the Republic (or the university's seal): a star in a cog wreath, drawn small
    const ex = 52, ey = 50; g.strokeStyle = '#4f6a3a'; g.lineWidth = 4; g.beginPath(); g.arc(ex, ey, 26, 0.4, PI * 2 - 0.4); g.stroke();
    g.fillStyle = '#9aa0a6'; g.beginPath(); g.arc(ex, ey, 17, 0, 7); g.fill(); g.fillStyle = '#ffffff'; g.beginPath();
    for (let k = 0; k < 10; k++) { const rr = k % 2 ? 5 : 12, b = -PI / 2 + k * PI / 5; g.lineTo(ex + Math.cos(b) * rr, ey + Math.sin(b) * rr); } g.fill();
    if (uni) { g.fillStyle = '#7a1e2a'; g.beginPath(); g.arc(ex, ey, 22, 0, 7); g.fill(); g.fillStyle = '#f7f7f2'; g.font = 'bold 22px Georgia, serif'; g.textAlign = 'center'; g.fillText('U', ex, ey + 8); }
    g.textAlign = 'center'; g.fillStyle = uni ? '#7a1e2a' : '#1d4f9c';
    const cx = (100 + w - 14) / 2, tw = w - 120;
    if (top) { fitText(g, top, cx, 34, tw, 20, '600'); fitText(g, main, cx, 76, tw, 38); }
    else fitText(g, main, cx, 64, tw, 40);
    if (!uni) {   // the PON strip: a row of small coloured logos
      g.fillStyle = '#e9edf2'; g.fillRect(8, h - 30, w - 16, 22);
      const cols = ['#1f3f9a', '#119246', '#ce2b37', '#1d4f9c', '#f4c21b', '#5a6a7a', '#1f3f9a'];
      for (let i = 0; i < cols.length; i++) { g.fillStyle = cols[i]; g.fillRect(40 + i * 64, h - 26, 34, 14); }
    }
  };
}

// Separate entrances can share the same printed board. Use the actual
// printed lines and layout so a shared name never changes the emblem.
const printedBoards = new Map();
function schoolBoard(o, idx) {
  const lines = fronts[o.osm]?.label || signLines(o);
  const layout = o.k === 'hosp' || o.k === 'uni' ? o.k : 'school';
  const label = JSON.stringify([layout, fronts[o.osm]?.board, fronts[o.osm]?.ink, ...lines]);
  let key = printedBoards.get(label);
  if (!key) {
    key = 'schSign' + idx;
    defMat(key, 512, 128, [1, 1], paintSign(o, lines), { roughness: 0.55 });
    printedBoards.set(label, key);
  }
  return key;
}

// Photo observations only. Wall widths come from the site bake. Profiles
// address individual entrances, not every branch of a school by that name.
const fronts = {
  // The Cesareo photo on the school's plan shows the tall cream end
  // wall, dark lettering and a covered approach at the side.
  w80743059: {wall:'#eee1c9',trim:'#fffaeb',bays:[3.3,2.46,1.01,1.57],rail:'#687276',
    porch:8.2,stepWidth:5.3,canopy:'#fffaef',column:'#e6d3ae',board:'#eee1c9',ink:'#46332e',
    label:['','CESAREO'],broad:true,low:true,returnSign:true},
  w1427633603: {wall:'#f0d6a8',trim:'#ffefc1',bays:[2.55,1.98,.98,1.58],rail:'#296659',
    stripe:true,low:true,board:'#275f56',label:['SCUOLA PRIMARIA','M. GANDHI'],porch:5,canopy:'#fdebbf',column:'#d37b49'},
  w80920170: {wall:'#d6ad83',rail:'#2c5147',low:true,wood:true,notice:true,
    gateLabelOnly:true,board:'#325345',label:['SCUOLA PRIMARIA','NINO BIXIO'],stepWidth:3.54},
  // School's own courtyard photographs IMG_1075 and IMG_3453.
  w1242785918: {wall:'#9d6a59',trim:'#f4dbad',rail:'#444f47',porch:8.9,canopy:'#ffedc9',
    stepWidth:6,column:'#eee3cf',board:'#764938',label:['ISTITUTO','SAN FRANCESCO D’ASSISI'],broad:true,cloister:true},
  w81370156: { wall:'#a45c41', band:'#749581', rail:'#47493d', low:true, plinth:'#a45c41' },
  n9468588580: { wall:'#f4de9d', rail:'#642637', board:'#388bc1', ink:'#ffe470', ledge:true },
  w80632980: { wall:'#d39153', rail:'#302f31', porch:7, canopy:'#f4e2c8', plinth:'#a49c8d', pair:true, broad:true },
  w685098171: { wall:'#e7d7b7', rail:'#23477e', board:'#214880', plinth:'#d6c4a8', band:'#31496c', vents:true },
  w680197918: { wall:'#d5c9b0', plinth:'#8b8985', wood:true },
  w416871479: { wall:'#f2ddbb', arches:1, course:'#e6c399', twin:true },
  w679997030: { wall:'#f3efe4', porch:9, four:true, band:'#566363' },
  'r4781753.0': { wall:'#dbc5a2', board:'#c29855', ink:'#30271d', wood:true, garland:true },
  'r1210960.0': { wall:'#eddfbc', band:'#b9877c', course:'#ab5643', rail:'#34544c', plinth:'#d8c69e' },
  w683513244: { wall:'#d9a7a0', band:'#686a68', rail:'#2c604b', low:true },
  w80743050: { wall:'#f5df9a', plinth:'#d2c7a4', rail:'#254d3c', course:'#f5efce' },
  w155784076: { wall:'#e3dbcb', porch:5, band:'#4b5053', broad:true },
  n5109240871: { wall:'#ce825e', board:'#ffdf56', ink:'#312e35', canopy:'#f8f5ef', porch:5, ledge:true },
  n8614854559: { wall:'#e2ac8d', arches:1.04, plinth:'#ac9276' },
  n9991099206: { wall:'#ede4cf', ledge:true, board:'#faf9f4', ink:'#22487b' },
  n14331965301: { wall:'#eddbc3', rail:'#323336', balconyRows:true, board:'#eef0ed', ink:'#284772' },
  n9196124041: { wall:'#e6dfca', plinth:'#725144', course:'#f7eddb', porch:7, four:true },
  'r1223247.0': { wall:'#ece4d0', plinth:'#e2bd70', band:'#665b50' },
  r2090301: { wall:'#dacaad', plinth:'#92918b' },
  r15682152: { wall:'#faf6ec', porch:8, canopy:'#43433f', four:true, broad:true },
  'r3706655.0': { wall:'#ddad95', band:'#575c60', rail:'#393f43' },
  w1113616187: { wall:'#efdfbe', plinth:'#cfbd9c', course:'#504c47', rail:'#3d4142' },
  w220261570: { wall:'#c4c2bc', porch:10, four:true, canopy:'#b3b5b1' },
  w278478320: { wall:'#efe3c9', plinth:'#cac1af', course:'#eedfc5', wood:true },
  w278479527: { wall:'#ddd3bf', porch:7, four:true },
  w278479816: { wall:'#ebe2ca', plinth:'#ede4d3', board:'#234d92', ink:'#ffffff', wood:true },
  w278803955: { wall:'#e9ddc5', plinth:'#c2b59e', course:'#f6eedc' },
  w279883432: { wall:'#d9c4a4', plinth:'#a19278', board:'#fffefa', course:'#f1e8d3' },
  w34356856: { wall:'#aa4837', band:'#445568', glass:true, rail:'#dfd9cd', porch:6 },
  // Street-facing details recorded in docs/faithfulness/school-photos.json.
  // bays = minimum spacing, clear width, sill, opening height in local metres.
  w242247444: { wall:'#e8e0d0', porch:9, four:true, canopy:'#fffdf2', column:'#46aea4', handrail:'#b72521', bays:[3.1,2.43,.86,1.52] },
  w221625094: { wall:'#da9989', trim:'#fff0d6', stripe:true, rail:'#a32f27', gateFrame:[-2949,-4169.5,-.48,-.877,6.3], board:'#858583', label:['', 'V.E. ORLANDO'], bays:[2.58,2.08,.78,1.64], broad:true },
  w34015857: { wall:'#f1ebd6', bays:[2.02,1.76,1.79,.64] },
  w1503266102: { wall:'#faf8ea', rail:'#195f4a', trim:'#286748', shade:'#c9ae77', tint:'#85d6b7', bays:[2,1.77,.71,1.61], porch:6.8, canopy:'#eee4c6', low:true },
  w682718516: { wall:'#d5a069', trim:'#efdfbf', round:true, bays:[2.48,1.69,.5,2.49] },
  r6464816: { wall:'#bc8c5a', arches:1.08, course:'#efdaad', twin:true },
  w42412869: { wall:'#d5b792', porch:6.9, canopy:'#f5e7ce', bays:[2.73,2.55,.85,1.62], gateOnWall:true },
  w262801280: { wall:'#f1e1b5', rail:'#2e6344', porch:4.5, canopy:'#f1e1c3' },
  w48849515: { wall:'#efebdf', band:'#435254', plinth:'#bbb6a8', rail:'#484942' },
  w44335413: { wall:'#868481', porch:6, canopy:'#bdbbb6', barsDoor:true, stepWidth:5.6, skinHeight:2.78, bays:[3.1,2.14,.81,1.52] },
  w44335414: { wall:'#bd8d58', bays:[3.6,2.47,.84,1.6], skinHeight:7.11, grid:true, clock:true, porch:6.8, column:'#e9deca', canopy:'#d5cbb8' },
  w34356894: { wall:'#d9978e', bays:[1.74,.93,.8,2], skinHeight:28.7, grid:true, trim:'#734943' },
  r324777: { wall:'#525352', bays:[4,2.15,.35,7.58], trim:'#26282b', skinHeight:8.39, stepWidth:8.6 },
  r324778: { wall:'#a6a6a2', plinth:'#93918f', stepWidth:10 },
  r324780: { wall:'#b5a29c', ribs:true, bays:[1.52,.82,2.36,.82], skinHeight:5.48, trim:'#493f3a' },
  w44331824: { wall:'#e6dabf', plinth:'#b4a182', band:'#39434d', porch:5 },
  w279169399: { wall:'#e7dfcb', band:'#5f6469', rail:'#363a37', plinth:'#c9c4b9' },
  w279170275: { wall:'#f3ebce', rail:'#657874', ledge:true },
  w828461668: { wall:'#fff9eb', rail:'#383938', low:true, board:'#f7edda', ink:'#212121' },
  w977504739: { wall:'#f9f7ee', band:'#414449', porch:8, four:true },
  w44335467: { wall:'#dc9b90', band:'#45414c', porch:7 },
  w676385015: { wall:'#ded1b5', rail:'#274069', plinth:'#aaa18c' },
  w622407913: { wall:'#f2dfbb', plinth:'#d28873', rail:'#333435' },
  w681708217: { wall:'#cf9f57', rail:'#264683', plinth:'#c89b64' },
  w81388756: { wall:'#e6d8bd', arches:1.02 },
  w81131832: { wall:'#e7d7b8', rail:'#315c4d', plinth:'#c8bca4' },
  w240490834: {wall:'#ece8de',course:'#fffaf0',plinth:'#d2cdc0'},
  w686392941: {wall:'#ebb492',glass:true,rail:'#535b61',canopy:'#8ba6ab',porch:4.5},
  w34350129: {broad:true,wall:'#d8c9ac',rail:'#3e4650'},
  r1291641: {wall:'#c19b6b',course:'#dabc91',pointed:true},
  w279167992: {wall:'#e1d4b0',rail:'#345341',canopy:'#345341',porch:4.3},
  n5092316170: {broad:true,board:'#16457c'},
  n5229069433: {drums:true},
  w80762349: {low:true,rail:'#1c4d37'},
  w278476410: {broad:true,wall:'#d8c6a8',plinth:'#b0a895'},
  w278479784: {board:'#247965',ink:'#fef1b3'},
  w546735211: {rail:'#923d29'},
  w1490158146: {wall:'#d1ac73',rail:'#292731'},
  w1319906509: {rail:'#276044'},
  w279324071: {rail:'#a0362f'},
  w279173336: {wall:'#bfbfbb',rail:'#264986'},
  n8548776164: {rail:'#883524'},
  n13283694835: {rail:'#922d29',wall:'#cfbe9e'},
  n7326523530: {wall:'#dfccb0',plinth:'#c6ae8c'},
  n8551507773: {wall:'#8ecad8',train:true},
  w685265864: { rail:'#252422', wall:'#e7b08c', arches:1, course:'#f5e2c2' },
  r1225160: { rail:'#382d27', wall:'#ba915f', arches:.72, course:'#dcc593' },
  w680330255: { rail:'#1d543f', wall:'#e8c575', plinth:'#8b352d' },
  w921275727: { rail:'#ac2b28', wall:'#eeeadd', porch:4.3, canopy:'#b73731' },
  w917845175: { rail:'#313536', wall:'#e9a680', porch:4.8 },
  w918002627: { rail:'#287049', wall:'#eee2bc', porch:4.4 },
  w965254400: { rail:'#556570', canopy:'#87b9c6', glass:true, porch:5.2 },
  w681858005: { rail:'#274d38', wall:'#e6d9bc', wood:true, porch:5.8 },
  w681854190: { rail:'#315338', wall:'#d99a92', balcony:true },
  w679563599: { wall:'#f2f0e8', baseColor:'#a65d43', baseHeight:.72, bars:1.45, rail:'#29332f', porch:6.2 },
  w404369020: { pots:true },
  w684023235: { broad:true },
  w605358788: { board:'#ffffff' },
  w546735212: { wall:'#a5a29c', bars:1.62 },
  w40666243: { wall:'#e1c7a1', pair:true, porch:4.1 },
  w669372015: { bars:1.65, band:'#455760' },
  w137844183: { rail:'#295a3c', bars:1.62, wall:'#e1c49c', porch:4.4 },
  w356951929: { board:'#34312b', ink:'#edce85', broad:true },
  w681857053: { broad:true, notice:true },
  w42412740: { wall:'#eeeae3', board:'#24568a', porch:4.7 },
  w1320330679: { canopy:'#37725c', porch:5.8 },
  w687175908: { wall:'#e1c7a0', rail:'#882e26', canopy:'#882e26', porch:4.3 },
  w1378396555: { wall:'#dfc09c', canopy:'#f1eeea', porch:4.7 },
  w679566166: { wall:'#b6a082', plinth:'#b6a082', course:'#dbc6ad' },
  w1242595641: { wall:'#ecd899', rail:'#555b5e', porch:4.3 },
  w24818423: { arches:1.2, wall:'#cdb994' },
  w33473313: { board:'#202020', wall:'#aa9986', ledge:true },
  w34350146: { wall:'#edd997', ledge:true },
  w34356852: { wall:'#eeebe0', band:'#415161' },
  w42414065: { rail:'#34604a', wall:'#d5bd9e', porch:4.7, canopy:'#41654b' },
  w44331834: { wall:'#e8e0d7', band:'#415760' },
  w44331870: { rail:'#305540', wall:'#b9aa93', course:'#e7d9c5', plinth:'#b9aa93' },
  w44333866: { wall:'#d19587', band:'#302d33' },
  r324440: { board:'#676868' },
  w45357540: { wall:'#d7bf9d', canopy:'#ab6147', porch:4.6 },
  r403340: { board:'#315f42' },
  w80725585: { wall:'#b8a891', rail:'#8d332e', low:true },
  w81304062: { wall:'#ccb796', arches:1.15, course:'#e4d7c4' },
  w81977362: { wall:'#f2efe4', canopy:'#214786', porch:5.1 },
  w278475545: { wall:'#dec69e', porch:4.4 },
  r3706708: { wall:'#d49b92', canopy:'#777675', porch:4.8 },
  w279883512: { wall:'#bca889', porch:4.9 },
  w279887735: { wall:'#ac9a7e', porch:4.5, plinth:'#baa787', course:'#d6bfa0' },
  w926581674: { wall:'#deccab', arches:1.12, ledge:true },
  n267371247: { wall:'#f6f6f3', canopy:'#858588', porch:4.3 },
  n268654262: { wall:'#decfb2', porch:7, four:true }
};
// Keep the glazing on the existing material batches. Each opening is two
// quads (reveal and pane), with the upper pane cut from the school glass.
function entranceBays(f, M, span) {
  const [pitch, width, sill, height] = f.bays;
  const h = f.skinHeight || 4.03;
  const strip = (x,y,w,h,c,z=.105) => panel('flat',w,h,{M,p:[x,y,z],c});
  const frameColor = f.trim || '#d4cebf';
  strip(0,-.16,span*2,h+.16,f.wall,.028);
  strip(0,h-.17,span*2,.17,frameColor,.04);
  if (f.stripe) strip(0,2.56,span*2,.19,frameColor,.053);
  // Repeat just the straight middle of the grille across the whole wall.
  if (f.ribs) panel('schBars',span*2,h-.18,{M,p:[0,0,.052],uvk:[span*2/(.37*8),.58],uvo:[0,.2],c:'#827471'});
  const opening = (x,y) => {
    if (f.round) {
      panel('schGrille',width,height,{M,p:[x,y,.12]});
      strip(x,y-.08,width+.16,.09,frameColor);
      return;
    }
    strip(x,y-.07,width+.14,height+.14,frameColor);
    panel('schDoor',width,height,{M,p:[x,y,.127],uvk:[.485,.441],uvo:[.515,.559],c:f.tint || '#eeeae2'});
    if (width>1.52) strip(x,y,.058,height,frameColor,.145);
    if (height>4) for (let j=1;j<=3;j++) strip(x,y+j*height/4,width,.09,frameColor,.149);
    if (f.shade) bx('flat',M,x-width/2-.1,x+width/2+.1,y+height,y+height+.09,.14,.43,{c:f.shade});
  };
  const count = Math.floor((span-1.58)/pitch);
  for (const side of [-1,1]) {
    for (let i=0;i<count;i++) {
      const x = side*(1.58+(i+.5)*(span-1.58)/count);
      opening(x,sill);
      if (f.grid) for (let y=4.3;y+height<h-.24;y+=3.4) opening(x,y);
    }
    if (f.handrail) {
      for (const z of [.26,1.13]) bx('flat',M,side-0.036,side+.036,0,1.04,z,z+.07,{c:f.handrail});
      bx('flat',M,side-.05,side+.05,.99,1.07,.26,1.24,{c:f.handrail});
    }
  }
  if (f.grid) strip(0,4.13,2.56,h-4.3,'#393639',.057);
  if (f.clock) {
    for (const [r,z,c] of [[.8,.13,'#423932'],[.68,.15,'#fff7d6']])
      part('flat',hub,{M,p:[0,5.34,z],s:[r/.21,r/.21,1],c});
    strip(0,5.34,.066,.54,'#332820',.17);
    strip(.2,5.31,.4,.067,'#332820',.17);
  }
  if (f.barsDoor) panel('schBars',2.52,2.24,{M,p:[0,.39,.15],uvk:[2.35,1],c:'#b4b5b6'});
}

function reviewedFront(o, f, M, width) {
  if (!f) return;
  const span = width / 2 - .14;
  if (f.bays) entranceBays(f, M, span);
  if (f.cloister) {
    const strip=(x,y,w,h,c,z)=>panel('flat',w,h,{M,p:[x,y,z],c});
    strip(0,-.2,span*2,11.94,f.wall,.026);
    for(let i=-4;i<=4;i++) strip(3.12*i+1.47,0,.22,11.74,'#c69472',.051);
    for(const y of [.68,4.52,8.12]) {
      strip(0,y+2.25,span*2,.28,f.trim,.055);
      for(let i=-4;i<=4;i++){
        const x=i*3.12;
        if(!i && y<1) continue;
        strip(x,y,2.28,2.25,f.trim,.061);
        panel('schDoor',2.06,2.09,{M,p:[x,y+.08,.082],uvk:[.485,.441],uvo:[.515,.559]});
        strip(x,y,.08,2.25,'#e5d5bf',.09);
      }
    }
    for(const side of [-1,1]) {
      bx('flat',M,side*4.43,side*4.53,2.73,3.04,0,3.4,{c:f.trim});
      for(const x of [3.52,5.13]){
        cyl('flat',.45,.33,.58,7,{M,p:[x*side,0,1.48],c:'#b56745'});
        cyl('flat',.32,.62,1.18,7,{M,p:[x*side,.55,1.48],c:x>4?'#466139':'#5c783d'});
      }
    }
    bx('flat',M,-4.45,4.45,2.75,3.01,1.85,3.4,{c:f.canopy});
    bx('flat',M,-4.51,4.51,2.76,3.21,3.38,3.53,{c:'#e4c69d'});
  }
  if (f.twin) {
    for (const side of [-1,1]) for (let x=2.8;x<span-1.4;x+=4) {
      for (const dx of [-.72,.72]) panel('schGrille',1.32,2.18,{M,p:[side*(x+dx),1.86,.19]});
    }
  }
  if (f.balconyRows) {
    for (let y=5;y<18;y+=3.2) for (const x of [-8,-3,3,8]) {
      if (Math.abs(x)+1.85>span) continue;
      bx('flat',M,x-1.85,x+1.85,y,y+.16,0,1.12,{c:f.wall});
      panel('schBars',3.7,.94,{M,p:[x,y+.16,1.1],c:f.rail,uvk:[3.7,1]});
    }
  }
  if (f.vents) {
    for (const side of [-1,1]) {
      panel('flat',1.2,2.55,{M,p:[side*2.15,.72,.15],c:f.wall});
      for (let j=0;j<4;j++) part('flat',hub,{M,p:[side*2.15,1.12+.57*j,.16],c:'#423d36'});
    }
  }
  if (f.drums && span>2.6) {
    panel('flat',1.15,1.82,{M,p:[2,.45,.14],c:'#293638'});
    for(const x of [1.72,2.24]) {
      cyl('flat',.22,.13,.8,7,{M,p:[x,.48,.29],c:'#925638'});
      cyl('flat',.24,.23,.06,7,{M,p:[x,1.28,.29],c:'#ebd6a3'});
    }
  }
  if (f.pointed && span>2.1) {
    for (const s of [-1,1]) {
      bx('flat',M,s*1.4,s*1.65,.06,2.72,.03,.2,{c:f.wall});
      for(let i=0;i<9;i++){
        const x=s*(1.56-.18*i),y=2.7+1.32*Math.sqrt(i/8);
        bx('flat',M,x-.14,x+.14,y,y+.25,.11,.23,{c:i%2?f.wall:f.course});
      }
    }
  }
  if (f.train && span>2.6) {
    for(const side of [-1,1]) {
      const half=(span-1.4)/2, x=side*(1.4+half);
      panel('flat',half*2,1.58,{M,p:[x,.08,.16],c:f.wall});
      for(let i=0;i<Math.floor(half*2);i++) {
        const a=x-half+.52+i;
        panel('flat',.93,.48,{M,p:[a,.52,.17],c:['#c84833','#eeb84e','#39765b'][i%3]});
        panel('flat',.48,.24,{M,p:[a,.7,.18],c:'#eaf0ed'});
        for(const dx of [-.26,.26]) part('flat',hub,{M,p:[a+dx,.46,.185],s:[.62,.62,.62],c:'#333743'});
      }
    }
  }
  if (f.band || f.ledge) {
    const hw = f.ledge ? Math.min(span,2.32) : Math.min(span,8);
    bx('flat',M,-hw,hw,4.14,4.32,.01,f.ledge?1.14:.17,{c:f.wall});
    if (f.ledge) panel('schBars',hw*2,.96,{M,p:[0,4.32,1.12],c:'#353330',uvk:[hw*2,1]});
    else {
      panel('flat',hw*2,1.08,{M,p:[0,4.32,.12],c:f.band});
      for(let x=-hw;x<hw;x+=1.5) panel('flat',.07,1.08,{M,p:[x,4.32,.135],c:f.wall});
    }
  }
  if (f.notice) panel('flat',1,.76,{M,p:[1.97,1.13,.16],c:'#d4c7a6'});
  if (f.arches || f.plinth) {
    const h = f.arches ? 1.66 : .62;
    for (const side of [-1,1]) {
      const left=side<0 ? -span : 1.48, right=side<0 ? -1.48 : span;
      bx('schPlaster',M,left,right,-.15,h,0,.12,{c:f.plinth || f.wall});
      bx('flat',M,left,right,h,h+.11,0,.18,{c:f.course || f.wall});
      if (f.arches) {
        for (let y=.37;y<h;y+=.41) panel('flat',right-left,.024,{M,p:[(left+right)/2,y,.135],c:'#92775b'});
        const n=Math.floor((right-left)/2.5);
        for(let j=0;j<n;j++) panel('schGrille',1.45*f.arches,1.18*f.arches,
          { M,p:[left+(j+.5)*(right-left)/n,.23,.16] });
      } else if (f.rail) {
        panel('schBars',right-left,1.48,{M,p:[(left+right)/2,.75,.18],uvk:[right-left,1],c:f.rail});
      }
    }
    if (f.course) bx('flat',M,-span,span,4.1,4.32,0,.24,{c:f.course});
  }
  if (f.porch) {
    const hw = Math.min(span,f.porch/2), c=f.canopy || f.wall;
    bx('flat',M,-hw,hw,2.75,3.01,.01,1.87,{c});
    for (const s of [-1,1]) {
      const x=s*(hw-.22), w=f.glass ? .055 : .17;
      bx('flat',M,x-w,x+w,-.15,2.77,1.28,1.65,{c:f.glass ? f.rail : f.column || c});
      if(f.four) bx('flat',M,s*1.25,s*1.55,-.1,2.77,1.28,1.65,{c:f.column || c});
      if(f.glass) bx('flat',M,x*.47-.045,x*.47+.045,2.7,2.76,0,1.88,{c:f.rail});
    }
  }
  if (f.wood) for(const x of [-1.24,0,1.24]) bx('flat',M,x-.07,x+.07,.31,2.74,.07,.15,{c:'#523229'});
  if (f.balcony) {
    bx('flat',M,-3,3,4.2,4.42,.01,1.05,{c:'#f2dfca'});
    panel('schBars',6,1.02,{M,p:[0,4.42,1.04],uvk:[6,1],c:f.rail});
    for(const s of [-1,1]) {
      bx('schPlaster',M,s*1.75,s*2.75,.05,7.35,0,.15,{c:f.wall});
      for(let j=0;j<10;j++) panel('flat',.68,.165,{M,p:[s*1.35,4.55+j*.18,.22],c:f.rail});
    }
  }
  if (f.pots) {
    panel('schBars',2.45,2.2,{M,p:[0,.37,.11],uvk:[2.5,1],c:'#292929'});
    for(const x of [-1.96,1.96]) {
      cyl('flat',.31,.21,.56,7,{M,p:[x,0,.65],c:'#a35032'});
      cyl('flat',.15,.31,.55,7,{M,p:[x,.56,.65],c:'#447332'});
    }
  }
}

// West end of w1037767464, edge 1. The adjoining Loggiato is a separate building.
let calaMap;
function calaMural() {
  if (!calaMap) {
    const backing = document.createElement('canvas');
    backing.width = backing.height = 1;
    const ctx = backing.getContext('2d');
    ctx.fillStyle = '#dfc7aa';
    ctx.fillRect(0, 0, 1, 1);
    calaMap = new THREE.CanvasTexture(backing);
    calaMap.colorSpace = THREE.SRGBColorSpace;
    calaMap.anisotropy = 4;
    new THREE.ImageLoader().load(assetUrl('textures/falcone-borsellino.webp'), image => {
      swapPicture(calaMap, image);
    });
    defMat('calaMural', 0, 0, [1, 1], null, { map: calaMap, noShadow: true });
  }
  const M = frame(767.5, 2.4, -429.5, -10.6, .8);
  panel('calaMural', Math.hypot(.8, 10.6), 21.55, { M, p: [0, -.2, .055] });
}

function railProfile(o) {
  const seed = seedOf(o.osm), front = fronts[o.osm];
  const GATE_W = gateWidth(o), WH = front?.baseHeight ?? (front?.low ? .55 : 0.6 + ((seed >>> 9) % 8) * 0.1), BH = front?.bars || 1.1 + ((seed >>> 13) % 4) * 0.15;   // wall 0.6 to 1.3 m, bars 1.1 to 1.55 m
  return { GATE_W, WH, BH };
}

function* buildSchool(o, idx) {
  mats();
  const seed = seedOf(o.osm), r = RNG(seed), front = fronts[o.osm];
  const rail = front?.rail || RAIL_COL[seed % RAIL_COL.length], wallC = front?.wall || WALL_COL[(seed >>> 4) % WALL_COL.length];
  const signKey = schoolBoard(o, idx);
  // Painted signs use the same blank backing as the porch. Both pieces
  // then share one material at the four revised entrances.
  const backing = o.reviewedApproach ? 'flat' : 'schSignBack';
  begin(groundY(o.x, o.z));
  if (o.osm === 'w977504739') calaMural();
  // ---- the railing round the plot ----
  const gate = o.gate, { GATE_W, WH, BH } = railProfile(o);
  const nearGate = (x, z) => gate && Math.hypot(x - gate[0], z - gate[1]) < GATE_W / 2 + 0.4;
  for (const run of o.rail || []) {
    for (let i = 0; i + 3 < run.length; i += 2) {
      if ((i & 15) === 0) yield* pauseModel();
      const ax = run[i], az = run[i + 1], cx = run[i + 2], cz = run[i + 3];
      const mx = (ax + cx) / 2, mz = (az + cz) / 2, L = Math.hypot(cx - ax, cz - az); if (L < 0.3 || L > 6) continue;
      if (nearGate(mx, mz)) continue;
      const ga = groundY(ax, az), gc = groundY(cx, cz), lo = Math.min(ga, gc), y = (ga + gc) / 2;
      const ux = (cx - ax) / L, uz = (cz - az) / L, M = frame(mx, y, mz, -uz, ux);
      const bottom = lo - y - .3;
      part('schPlaster', wallSection, { M, p: [0, bottom, 0], s: [L + .02, WH - bottom, .26], c: front?.baseColor || wallC,
        noao: true, uv: 'keep', uvk: [L / 3, 1], uvo: [i * .37, 0] });
      const pillar = i % 4 === 0;
      if (pillar) part('flat', postedCoping, { M, p: [0, WH, 0], s: [L + .04, .07, .32], c: '#bfb8aa', noao: true });
      else bx('flat', M, -L / 2 - .02, L / 2 + .02, WH, WH + .07, -.16, .16, { c: '#bfb8aa', noao: true });
      panel('schBars', L, BH, { M, p: [0, WH + 0.07, 0], c: rail, uvk: [L / 0.95, 1] });
      if (pillar) bx('flat', M, -L / 2 - 0.2, -L / 2 + 0.2, WH, WH + BH + 0.1, -0.2, 0.2, { c: wallC });   // a pillar every other bay
    }
  }
  yield* pauseModel();
  // ---- the gate (on a ground site: on its outline; on a building-only site: none, the door is on the street) ----
  if (o.gr && gate && o.road && !front?.gateOnWall) {
    let nx = o.road[0] - gate[0], nz = o.road[1] - gate[1]; const d = Math.hypot(nx, nz) || 1; nx /= d; nz /= d;
    if (o.rdir) { const t = nx * o.rdir[0] + nz * o.rdir[1]; nx -= t * o.rdir[0]; nz -= t * o.rdir[1]; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; }
    // An inner court may run across the road instead of along it.
    if (o.gateNormal) [nx,nz] = o.gateNormal;
    // At Orlando the nearest road runs perpendicular to the fenced edge.
    // Align the gate to the fence and keep its swinging leaves off the wall.
    const [gx,gz,gn,gm,clearWidth] = front?.gateFrame || [gate[0],gate[1],nx,nz,GATE_W];
    const M = frame(gx, groundY(gx,gz), gz, gn, gm), hw = clearWidth / 2;
    for (const s of [-1, 1]) {
      bx('flat', M, s * hw, s * (hw + 0.6), -0.4, 2.6, -0.3, 0.3, { c: wallC });
      bx('flat', M, s * (hw - 0.05), s * (hw + 0.65), 2.6, 2.72, -0.35, 0.35, { c: '#c9c2b4', noao: true });
      // a leaf swung open towards the yard
      const LW = front?.gateFrame ? 1.72 : hw - .05, a = front?.gateFrame ? .34 : 1.25;
      panel('schGate', LW, 2.1, { M, p: [s * hw - s * Math.cos(a) * LW / 2, 0.05, -Math.sin(a) * LW / 2], ry: s > 0 ? PI - a : a, c: rail });
    }
    // the board over the gate, on a bar between the pillars
    if (!front?.gateFrame) {
      bx('schPole', M, -hw - 0.6, hw + 0.6, 2.72, 2.82, -0.1, 0.1, { c: rail, noao: true });   // a beam from pillar top to pillar top, the board standing on it
      bx(backing, M, -1.7, 1.7, 2.82, 3.67, -0.06, -0.02, { c: '#d6d6d0', noao: true });
      panel(signKey, 3.3, 0.82, { M, p: [0, 2.84, -0.015] });
    }
    if (o.k === 'hosp') {   // the car park barrier, its arm up, and the porter's booth inside the gate
      bx('flat', M, hw - 0.9, hw - 0.5, 0, 1.0, -1.4, -1.0, { c: '#d8c23a' });
      bx('schBoom', M, -hw + 0.6, hw - 0.7, 0.95, 1.05, -1.25, -1.15, { c: '#ffffff', noao: true });
      bx('flat', M, -hw - 2.4, -hw - 0.4, 0, 2.5, -3.2, -1.2, { c: '#cfc9bc' }); bx('flat', M, -hw - 2.5, -hw - 0.3, 2.5, 2.65, -3.3, -1.1, { c: '#8d8a84', noao: true });
      panel('schDoor', 1.8, 1.2, { M, p: [-hw - 1.4, 1, -1.18], uvk: [1, .48], uvo: [0, .52] });
    }
  }
  yield* pauseModel();
  // ---- the street front of the main building: the board over the door and the flags ----
  if (o.wall) {
    const [wx, wz, nx, nz, wl] = o.wall, bh = o.bh || 10;
    const y = groundY(wx, wz), M = frame(wx, y, wz, nx, nz);
    // Fit the entrance including its name board below short rooflines.
    // This local matrix never affects the surveyed gate or collision wall.
    const sy = Math.min(1, (bh-(front?.shade ? .34 : .08))/4.1);
    const sx = Math.min(1,wl/4.1, .55 + sy*.55);
    M.scale(new THREE.Vector3(sx, sy, sx));
    reviewedFront(o,front,M,wl/sx);
    if (front?.returnSign) {
      // End of the classroom wing facing Via Paratore.
      const end = frame(1085.6,groundY(1085.6,2447.4),2447.4,.884,-.468);
      panel('flat',7.61,8.33,{M:end,p:[0,-.2,.038],c:front.wall});
      panel(signKey,5.9,1.45,{M:end,p:[0,5.65,.062]});
      for(const x of [-1.66,1.66]){
        panel('schDoor',1.68,1.54,{M:end,p:[x,3.35,.085],uvk:[.485,.441],uvo:[.515,.559]});
        panel('schBars',1.68,1.54,{M:end,p:[x,3.35,.096],c:front.rail,uvk:[1.62,1]});
        panel('schBars',2.04,1.13,{M:end,p:[x,.3,.085],c:front.rail});
      }
    }
    const doorY = 3.1, flagY = Math.max(3.9, Math.min(bh * 0.5, 5.6));   // the flags hang from the first floor, under the roofline of a low school
    // The Cassaro gate sits just two metres in front of the door.
    if (!front?.gateLabelOnly) {
      const nameW = front?.broad ? 5.4 : 3.7;
      const signDepth = front?.cloister ? 3.49 : 0;
      bx(backing, M, -nameW/2-.05, nameW/2+.05, doorY - 0.05, doorY + 1.0, signDepth + .02, signDepth + .08, { c: '#d6d6d0', noao: true });
      panel(signKey, nameW, 0.92, { M, p: [0, doorY, signDepth + .085] });
    }
    // the door: an aluminium-framed glass double door on two steps, under a concrete canopy
    const step = front?.stepWidth ? front.stepWidth / 2 : 1.6;
    bx('flat', M, -step, step, -0.3, 0.16, 0.0, 0.9, { c: '#bdb7aa' });
    bx('flat', M, -step, step, -0.3, 0.32, 0.0, 0.5, { c: '#c6c0b3' });
    bx('flat', M, -1.35, 1.35, 0.3, 2.75, 0.0, 0.06, { c: '#8f9396', noao: true });
    panel('schDoor', 2.5, 2.27, { M, p: [0, .38, .08] });
    if (!front?.porch) bx('flat', M, -1.8, 1.8, doorY - 0.35, doorY - 0.2, 0.02, 1.3, { c: '#8d8a84', noao: true });
    if (bh > 4.5 && o.k !== 'hosp' && !front?.clock) {
      const flagCount = o.k === 'uni' || o.pv || front?.glass || front?.pair ? 2 : 3;
      const tilt = 0.62, PL = 2.4;   // poles slant 35 degrees out of the wall
      for (let i = 0; i < flagCount; i++) {
        const px = (i - (flagCount - 1) / 2) * 0.9;
        const base = [px, flagY, 0.06];
        cyl('schPole', 0.025, 0.025, PL, 5, { M, p: base, rx: tilt, c: '#d8d8d8', noao: true });
        bx('schPole', M, px - 0.08, px + 0.08, flagY - 0.1, flagY + 0.1, 0.02, 0.1, { c: '#bcbcbc', noao: true });
        // the cloth hangs from the upper half of the pole, a little fold to it
        const ty = flagY + Math.cos(tilt) * PL, tz = 0.06 + Math.sin(tilt) * PL, fl = 1.05, fh = 0.7;
        const sway = (r() - 0.5) * 0.5;
        panel('schFlags', fh, fl, { M, uvk:[64/240,1], uvo:[(80*i+8)/240,0], p: [px, ty - fl - 0.05, tz - fh / 2 + 0.05], ry: PI / 2 + sway });
      }
    }
  }
  yield* pauseModel();
  // ---- the warning triangles on both approaches ----
  if (o.k !== 'uni' && o.road && o.rdir && o.gate) {   // (a hospital: the blue H instead, further out)
    const [rx, rz] = o.road, [dx, dz] = o.rdir, side = Math.sign((o.gate[0] - rx) * -dz + (o.gate[1] - rz) * dx) || 1, off = (o.rw || 6) / 2 + 0.6, far = o.k === 'hosp' ? 45 : 28;
    for (const s of [-1, 1]) {
      const px = rx + dx * s * far - dz * side * off, pz = rz + dz * s * far + dx * side * off, gy = groundY(px, pz);
      // facing the traffic coming towards the school: the sign's front looks out along the road, away from the gate
      const M = frame(px, gy, pz, dx * s, dz * s);
      cyl('schPole', 0.03, 0.03, 2.55, 5, { M, c: '#9a9a9a', noao: true });
      panel(o.k === 'hosp' ? 'schHosp' : 'schKids', o.k === 'hosp' ? 0.75 : 0.9, o.k === 'hosp' ? 0.75 : 0.9, { M, p: [0, 1.8, 0.04] });
    }
  }
  if (o.ps) emergency(o, r);
  return yield* endSteps('school:' + ((o.n && o.n[0]) || o.osm));
}

// The pronto soccorso: a concrete canopy out from the front over the ambulance bay, the red sign along its edge, an ambulance parked under it nose out, a bollard each side.
function emergency(o, r) {
  const [x, z, nx, nz] = o.ps, y = groundY(x, z), M = frame(x, y, z, nx, nz), CW = 4.6, CD = 6;
  bx('flat', M, -CW, CW, 3.6, 3.9, 0, CD, { c: '#cfcac0', noao: true });   // the canopy
  for (const sx of [-CW + 0.3, CW - 0.3]) bx('flat', M, sx - 0.18, sx + 0.18, -0.2, 3.6, CD - 0.5, CD - 0.14, { c: '#bdb7aa' });
  bx('schSignBack', M, -2.6, 2.6, 3.95, 4.75, CD - 0.3, CD - 0.1, { c: '#a01820', noao: true });
  panel('schPS', 5.1, 0.76, { M, p: [0, 3.97, CD - 0.08] });
  panel('schPS', 3.6, 0.54, { M, p: [0, 3.0, 0.07] });   // and over the doors
  panel('schDoor', 2.8, 2.55, { M, p: [0, .05, .08] });
  bx('flat', M, -CW, CW, -0.3, 0.12, 0, CD, { c: '#6d6d6a' });   // the bay's asphalt apron, a touch raised
  // the ambulance: a white van box body, nose out to the street
  const ax = (r() - 0.5) * 2.2, A = (x0, x1, y0, y1, z0, z1, c) => bx('flat', M, ax + x0, ax + x1, y0, y1, z0, z1, { c, noao: true });
  A(-1, 1, .48, 2.55, .8, 4.05, '#f6f6f2');
  A(-1, 1, .48, 1.44, 4.05, 5.7, '#f6f6f2');
  for (const side of [-1, 1]) {
    panel('schAmbSide', 3.25, 2.07, { M, p: [ax + side * 1.005, .48, 2.425], ry: side * PI / 2 });
    const x = side * 1.005;
    const band = (y, h, c) => panel('flat', 1.65, h, { M, p: [ax + x, y, 4.875], ry: side * PI / 2, c });
    band(.48, .28, '#46494b'); band(1.225, .215, '#ff6a13'); band(1.095, .095, '#1e4f95');
    A(x - .09, x + .09, 1.46, 1.77, 4.94, 5.1, '#282e32');
  }
  const cab = new THREE.Shape();
  cab.moveTo(0, 0); cab.lineTo(1.35, 0); cab.lineTo(.9, .94); cab.lineTo(0, .94); cab.closePath();
  extrude('flat', cab, 1.96, { M, p: [ax + .98, 1.44, 4.05], ry: -PI / 2, c: '#35434d', noao: true });
  A(-1, 1, 2.38, 2.48, 4.05, 4.96, '#f6f6f2');
  panel('schAmbFront', 1.96, Math.hypot(.45, .94), { M, p: [ax, 1.44, 5.405], rx: -Math.atan2(.45, .94), uvk: [1, .5], uvo: [0, .5] });
  panel('schAmbFront', 2, .96, { M, p: [ax, .48, 5.705], uvk: [1, .5] });
  A(-.74, .74, 2.48, 2.64, 4.5, 4.78, '#2779cb');
  A(-.25, .25, 2.48, 2.64, 4.49, 4.79, '#e0ebe9');
  for (const wx of [-1, 1]) for (const wz of [1.6, 4.8]) {
    cyl('dark', .38, .38, .26, 10, { M, p: [ax + wx * .93 + .13, .5, wz], rz: PI / 2, c: '#202020', noao: true });
    part('flat', hub, { M, p: [ax + wx * 1.066, .5, wz], ry: wx * PI / 2, c: '#afb4b3', noao: true });
  }
}

// the railing's collision: the same runs, less the gate opening, as wall segments for src/city/world.js
function railWalls(o) {
  const out = [], gate = o.gate, { GATE_W, WH, BH } = railProfile(o);
  for (const run of o.rail || []) for (let i = 0; i + 3 < run.length; i += 2) {
    const ax = run[i], az = run[i + 1], cx = run[i + 2], cz = run[i + 3], L = Math.hypot(cx - ax, cz - az);
    if (L < 0.3 || L > 6 || (gate && Math.hypot((ax + cx) / 2 - gate[0], (az + cz) / 2 - gate[1]) < GATE_W / 2 + 0.4)) continue;
    const segment = [ax, az, cx, cz];
    segment.railHeight = WH + .07 + BH;
    out.push(segment);
  }
  return out;
}

const T = 500;   // the world tile (src/city/world.js): a landmark is handed the fences of the tile that holds its anchor only
const dropper = pts => f => f.filter(e => !pts.some(d => Math.abs(e.p[0] - d[0]) < 0.05 && Math.abs(e.p[1] - d[1]) < 0.05));
export const SCHOOL_LANDMARKS = SCHOOLS.concat(ADDITIONS).map(withCampusFront).flatMap((o, i) => {
  const home = Math.floor(o.x / T) + '_' + Math.floor(o.z / T), drop = o.dropF || {};
  const lm = { name: 'school ' + ((o.n && o.n[0]) || o.osm), x: o.x, z: o.z, radius: 30, school: o, walls: railWalls(o), ...streamed(() => buildSchool(o, i)) };
  // Via Marcellini, Mapillary 521777332191485. The street-facing run
  // already has iron bars. Keep the returns, remove the second wall in front.
  if (o.osm === 'w622407913') lm.clearFences = list => list.flatMap(r => {
    const p = r.p;
    if (p[0] !== -3308.3 || p[1] !== 1524.8 || p[2] !== -3368.4) return [r];
    return [{...r, p:[p[0],p[1],-3335.5,1535.2]}, {...r,p:p.slice(2)}];
  });
  else if (drop[home]) lm.clearFences = dropper(drop[home]);   // the OSM fences and walls along the outline that the railing replaces
  // the same in the neighbouring tiles a big plot reaches: an empty landmark there that only takes those fences out
  const extra = Object.keys(drop).filter(k => k !== home).map(k => { const [ti, tj] = k.split('_').map(Number); return { name: lm.name + ' (fences ' + k + ')', x: ti * T + T / 2, z: tj * T + T / 2, radius: 0, clearFences: dropper(drop[k]), build: () => null }; });
  return [lm, ...extra];
});
