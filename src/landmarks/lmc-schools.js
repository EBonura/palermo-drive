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
import { streamed } from './parts.js';
import { PI, bx, cyl, part, extrude, defMat, panel, frame, groundY, initShared, RNG, begin, endSteps, pauseModel } from './lmc-kit.js';
import { SCHOOLS } from './schools-data.js';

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
const hub = new THREE.CircleGeometry(.21, 8);

function mats() {
  if (MATS) return; MATS = true; initShared();
  // iron bars over a low wall: white so the vertex colour paints them; a top and bottom rail, bars every 12 cm with a spear tip
  defMat('schBars', 64, 64, [1, 1], (g, w, h) => {
    g.clearRect(0, 0, w, h); g.fillStyle = '#ffffff';
    g.fillRect(0, 8, w, 4); g.fillRect(0, h - 5, w, 5);
    for (let x = 3; x < w; x += 8) { g.fillRect(x, 3, 2.5, h - 3); g.beginPath(); g.moveTo(x - 1, 4); g.lineTo(x + 1.25, 0); g.lineTo(x + 3.5, 4); g.fill(); }
  }, { alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6 });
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
  const flag = (key, paint) => defMat(key, 64, 96, [1, 1], (g, w, h) => { g.save(); g.translate(w, 0); g.rotate(PI / 2); paint(g, h, w); g.restore(); }, { side: THREE.DoubleSide, roughness: 0.85, noShadow: true });
  flag('schFlagIT', (g, w, h) => { g.fillStyle = '#119246'; g.fillRect(0, 0, w / 3, h); g.fillStyle = '#f4f5f0'; g.fillRect(w / 3, 0, w / 3, h); g.fillStyle = '#ce2b37'; g.fillRect(2 * w / 3, 0, w / 3 + 1, h); });
  flag('schFlagEU', (g, w, h) => {
    g.fillStyle = '#1f3f9a'; g.fillRect(0, 0, w, h); g.fillStyle = '#f7d116';
    for (let i = 0; i < 12; i++) { const a = i * PI / 6, x = w / 2 + Math.cos(a) * h * 0.33, y = h / 2 + Math.sin(a) * h * 0.33; g.beginPath(); for (let k = 0; k < 10; k++) { const rr = k % 2 ? 1.4 : 3.4, b = -PI / 2 + k * PI / 5; g.lineTo(x + Math.cos(b) * rr, y + Math.sin(b) * rr); } g.fill(); }
  });
  flag('schFlagSIC', (g, w, h) => {   // the Trinacria flag: red and yellow halves on the diagonal, the head with three legs in the middle
    g.fillStyle = '#c8202f'; g.fillRect(0, 0, w, h); g.fillStyle = '#f4c21b'; g.beginPath(); g.moveTo(w, 0); g.lineTo(w, h); g.lineTo(0, h); g.fill();
    g.fillStyle = '#e9c48f'; g.beginPath(); g.arc(w / 2, h / 2, 6, 0, 7); g.fill(); g.strokeStyle = '#e9c48f'; g.lineWidth = 3;
    for (let i = 0; i < 3; i++) { const a = -PI / 2 + i * 2 * PI / 3; g.beginPath(); g.moveTo(w / 2, h / 2); g.lineTo(w / 2 + Math.cos(a) * 15, h / 2 + Math.sin(a) * 15); g.lineTo(w / 2 + Math.cos(a + 0.9) * 19, h / 2 + Math.sin(a + 0.9) * 19); g.stroke(); }
  });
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
    g.fillStyle = '#f7f7f2'; g.fillRect(0, 0, w, h);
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
  const lines = signLines(o);
  const layout = o.k === 'hosp' || o.k === 'uni' ? o.k : 'school';
  const label = JSON.stringify([layout, ...lines]);
  let key = printedBoards.get(label);
  if (!key) {
    key = 'schSign' + idx;
    defMat(key, 512, 128, [1, 1], paintSign(o, lines), { roughness: 0.55 });
    printedBoards.set(label, key);
  }
  return key;
}

function* buildSchool(o, idx) {
  mats();
  const seed = seedOf(o.osm), r = RNG(seed), rail = RAIL_COL[seed % RAIL_COL.length], wallC = WALL_COL[(seed >> 4) % WALL_COL.length];
  const signKey = schoolBoard(o, idx);
  begin(groundY(o.x, o.z));
  // ---- the railing round the plot ----
  const gate = o.gate, GATE_W = o.k === 'uni' || o.k === 'hosp' ? 6 : 4.4, WH = 0.6 + ((seed >> 9) % 8) * 0.1, BH = 1.1 + ((seed >> 13) % 4) * 0.15;   // wall 0.6 to 1.3 m, bars 1.1 to 1.55 m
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
      part('schPlaster', wallSection, { M, p: [0, bottom, 0], s: [L + .02, WH - bottom, .26], c: wallC,
        noao: true, uv: 'keep', uvk: [L / 3, 1], uvo: [i * .37, 0] });
      bx('flat', M, -L / 2 - 0.02, L / 2 + 0.02, WH, WH + 0.07, -0.16, 0.16, { c: '#bfb8aa', noao: true });   // the coping
      panel('schBars', L, BH, { M, p: [0, WH + 0.07, 0], c: rail, uvk: [L / 0.95, 1] });
      if (i % 4 === 0) bx('flat', M, -L / 2 - 0.2, -L / 2 + 0.2, WH, WH + BH + 0.1, -0.2, 0.2, { c: wallC });   // a pillar every other bay
    }
  }
  yield* pauseModel();
  // ---- the gate (on a ground site: on its outline; on a building-only site: none, the door is on the street) ----
  if (o.gr && gate && o.road) {
    let nx = o.road[0] - gate[0], nz = o.road[1] - gate[1]; const d = Math.hypot(nx, nz) || 1; nx /= d; nz /= d;
    if (o.rdir) { const t = nx * o.rdir[0] + nz * o.rdir[1]; nx -= t * o.rdir[0]; nz -= t * o.rdir[1]; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l; }
    const y = groundY(gate[0], gate[1]), M = frame(gate[0], y, gate[1], nx, nz), hw = GATE_W / 2;
    for (const s of [-1, 1]) {
      bx('flat', M, s * hw, s * (hw + 0.6), -0.4, 2.6, -0.3, 0.3, { c: wallC });
      bx('flat', M, s * (hw - 0.05), s * (hw + 0.65), 2.6, 2.72, -0.35, 0.35, { c: '#c9c2b4', noao: true });
      // a leaf swung open towards the yard
      const LW = hw - 0.05, a = 1.25;   // hinged on the pillar, swung in by a = 72 degrees
      panel('schGate', LW, 2.1, { M, p: [s * hw - s * Math.cos(a) * LW / 2, 0.05, -Math.sin(a) * LW / 2], ry: s > 0 ? PI - a : a, c: rail });
    }
    // the board over the gate, on a bar between the pillars
    bx('schPole', M, -hw - 0.6, hw + 0.6, 2.72, 2.82, -0.1, 0.1, { c: rail, noao: true });   // a beam from pillar top to pillar top, the board standing on it
    bx('schSignBack', M, -1.7, 1.7, 2.82, 3.67, -0.06, -0.02, { c: '#d6d6d0', noao: true });
    panel(signKey, 3.3, 0.82, { M, p: [0, 2.84, -0.015] });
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
    const doorY = 3.1, flagY = Math.max(3.9, Math.min(bh * 0.5, 5.6));   // the flags hang from the first floor, under the roofline of a low school
    bx('schSignBack', M, -1.9, 1.9, doorY - 0.05, doorY + 1.0, 0.02, 0.08, { c: '#d6d6d0', noao: true });
    panel(signKey, 3.7, 0.92, { M, p: [0, doorY, 0.085] });
    // the door: an aluminium-framed glass double door on two steps, under a concrete canopy
    bx('flat', M, -1.6, 1.6, -0.3, 0.16, 0.0, 0.9, { c: '#bdb7aa' }); bx('flat', M, -1.6, 1.6, -0.3, 0.32, 0.0, 0.5, { c: '#c6c0b3' });
    bx('flat', M, -1.35, 1.35, 0.3, 2.75, 0.0, 0.06, { c: '#8f9396', noao: true });
    panel('schDoor', 2.5, 2.27, { M, p: [0, .38, .08] });
    bx('flat', M, -1.8, 1.8, doorY - 0.35, doorY - 0.2, 0.02, 1.3, { c: '#8d8a84', noao: true });
    if (bh > 4.5 && o.k !== 'hosp') {
      const flags = o.k === 'uni' || o.pv ? ['schFlagIT', 'schFlagEU'] : ['schFlagIT', 'schFlagEU', 'schFlagSIC'];
      const tilt = 0.62, PL = 2.4;   // poles slant 35 degrees out of the wall
      flags.forEach((fk, i) => {
        const px = (i - (flags.length - 1) / 2) * 0.9;
        const base = [px, flagY, 0.06];
        cyl('schPole', 0.025, 0.025, PL, 5, { M, p: base, rx: tilt, c: '#d8d8d8', noao: true });
        bx('schPole', M, px - 0.08, px + 0.08, flagY - 0.1, flagY + 0.1, 0.02, 0.1, { c: '#bcbcbc', noao: true });
        // the cloth hangs from the upper half of the pole, a little fold to it
        const ty = flagY + Math.cos(tilt) * PL, tz = 0.06 + Math.sin(tilt) * PL, fl = 1.05, fh = 0.7;
        const sway = (r() - 0.5) * 0.5;
        panel(fk, fh, fl, { M, p: [px, ty - fl - 0.05, tz - fh / 2 + 0.05], ry: PI / 2 + sway });
      });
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
  const out = [], gate = o.gate, GATE_W = o.k === 'uni' || o.k === 'hosp' ? 6 : 4.4;
  for (const run of o.rail || []) for (let i = 0; i + 3 < run.length; i += 2) {
    const ax = run[i], az = run[i + 1], cx = run[i + 2], cz = run[i + 3], L = Math.hypot(cx - ax, cz - az);
    if (L < 0.3 || L > 6 || (gate && Math.hypot((ax + cx) / 2 - gate[0], (az + cz) / 2 - gate[1]) < GATE_W / 2 + 0.4)) continue;
    out.push([ax, az, cx, cz]);
  }
  return out;
}

const T = 500;   // the world tile (src/city/world.js): a landmark is handed the fences of the tile that holds its anchor only
const dropper = pts => f => f.filter(e => !pts.some(d => Math.abs(e.p[0] - d[0]) < 0.05 && Math.abs(e.p[1] - d[1]) < 0.05));
export const SCHOOL_LANDMARKS = SCHOOLS.flatMap((o, i) => {
  const home = Math.floor(o.x / T) + '_' + Math.floor(o.z / T), drop = o.dropF || {};
  const lm = { name: 'school ' + ((o.n && o.n[0]) || o.osm), x: o.x, z: o.z, radius: 30, school: o, walls: railWalls(o), ...streamed(() => buildSchool(o, i)) };
  if (drop[home]) lm.clearFences = dropper(drop[home]);   // the OSM fences and walls along the outline that the railing replaces
  // the same in the neighbouring tiles a big plot reaches: an empty landmark there that only takes those fences out
  const extra = Object.keys(drop).filter(k => k !== home).map(k => { const [ti, tj] = k.split('_').map(Number); return { name: lm.name + ' (fences ' + k + ')', x: ti * T + T / 2, z: tj * T + T / 2, radius: 0, clearFences: dropper(drop[k]), build: () => null }; });
  return [lm, ...extra];
});
