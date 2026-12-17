// Street culture, batch 1 of the missing landmarks (the owner's list of 5 Dec 2026): the Opera dei Pupi theatres, the Fontana del Garraffello, the mosque's front. Built in code with the landmark kit (src/landmarks/lmc-kit.js) on top of the generic buildings, like the schools (src/landmarks/lmc-schools.js).
// Sources: OSM (the theatres n6558498885 Teatro dei Pupi of Mimmo Cuticchio, n6860429485 Teatro Agramante, n9794864400 Carlo Magno of Enzo Mancuso, n9794919193 Kemonia of Franco
// Cuticchio; the fountain n2419100589; the mosque w245450088); street photos (the theatres: a green wooden door under an arched green
// board with gold letters, painted cartelloni of the paladins in frames each side, pots; the Garraffello: a lobed grey stone basin, a pillar with a carved cartouche and a figure on top,
// palazzi round it). The fronts were found by tools/culture_bake.py: the wall of the
// building at the node that faces its street. Not verified, drawn as the likeliest reading: which posters each theatre shows, the fountain's exact lobes.
import * as THREE from 'three';
import { TREE_CLEAR } from '../props/tree-clear.js';
import { PI, bx, box, cyl, lathe, sphere, extrude, defMat, panel, frame, groundY, initShared, RNG, begin, end, statue, ringSegs } from './lmc-kit.js';

const PUPI = [{"n": "Teatro dei Pupi", "sign": "TEATRO DEI PUPI · FIGLI D'ARTE CUTICCHIO", "f": [-169.66, -558.26, 0.273, 0.962], "h": 15.4, "osm": "n6558498885"}, {"n": "Teatro Agramante", "sign": "TEATRO AGRAMANTE · OPERA DEI PUPI", "f": [-428.33, 269.1, 0.876, -0.482], "h": 24.4, "osm": "n6860429485"}, {"n": "Opera dei Pupi teatro Carlo Magno Enzo Mancuso", "sign": "OPERA DEI PUPI · CARLO MAGNO", "f": [-15.61, -1377.14, 0.476, 0.88], "h": 11.7, "osm": "n9794864400"}, {"n": "Teatro dei Pupi Kemonia - Franco Cuticchio figlio d'arte", "sign": "TEATRO DEI PUPI KEMONIA", "f": [-624.39, 607.11, -0.868, 0.496], "h": 15.7, "osm": "n9794919193"}];
const MOSCHEA = {"f": [-189.86, -56.03, -0.256, -0.967], "osm": "w245450088"};
const GARRAFFELLO = [325, -247];
TREE_CLEAR.push([GARRAFFELLO[0], GARRAFFELLO[1], 6.5]);   // no tree and no cafe table on the fountain (src/props/props.js asks the same list); the market's stalls keep off it too (src/streetlife/markets.js KEEP_CLEAR)

let MATS = false;
function mats() {
  if (MATS) return; MATS = true; initShared();
  // a cartellone: the week's story in four painted panels, paladins and Saracens with swords and plumed helmets, in a carved frame
  const knight = (g, x, y, s, col, r) => {
    g.fillStyle = '#c8ccd2'; g.beginPath(); g.arc(x, y - 18 * s, 6 * s, PI, 0); g.fill(); g.fillRect(x - 6 * s, y - 18 * s, 12 * s, 6 * s);   // helmet
    g.fillStyle = r() < 0.5 ? '#d4202c' : '#f2c230'; g.beginPath(); g.moveTo(x, y - 24 * s); g.quadraticCurveTo(x + 12 * s, y - 34 * s, x + 14 * s, y - 20 * s); g.lineTo(x + 2 * s, y - 22 * s); g.fill();   // plume
    g.fillStyle = '#e8c9a0'; g.fillRect(x - 3 * s, y - 13 * s, 6 * s, 3 * s);
    g.fillStyle = '#b8bcc4'; g.fillRect(x - 7 * s, y - 10 * s, 14 * s, 12 * s);   // cuirass
    g.fillStyle = col; g.fillRect(x - 8 * s, y + 2 * s, 16 * s, 8 * s);   // tunic
    g.fillStyle = '#7d8088'; g.fillRect(x - 6 * s, y + 10 * s, 4 * s, 12 * s); g.fillRect(x + 2 * s, y + 10 * s, 4 * s, 12 * s);
    g.fillStyle = col; g.beginPath(); g.arc(x - 10 * s, y - 2 * s, 6 * s, 0, 7); g.fill(); g.fillStyle = '#f2c230'; g.fillRect(x - 11 * s, y - 7 * s, 2 * s, 10 * s); g.fillRect(x - 15 * s, y - 3 * s, 10 * s, 2 * s);   // shield
    g.strokeStyle = '#e6e8ec'; g.lineWidth = 2 * s; g.beginPath(); g.moveTo(x + 8 * s, y - 2 * s); g.lineTo(x + 20 * s, y - 22 * s); g.stroke();   // sword
  };
  defMat('cuPoster', 128, 192, [1, 1], (g, w, h) => {
    const r = RNG(8101); g.fillStyle = '#5a3418'; g.fillRect(0, 0, w, h); g.fillStyle = '#c99a3c'; g.fillRect(4, 4, w - 8, h - 8);
    const BG = ['#3d6fb0', '#b0402a', '#d9a63a', '#4f8a4a', '#7a3b8a', '#c86a2a'];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 2; i++) {
      const x0 = 9 + i * 56, y0 = 9 + j * 58; g.fillStyle = BG[(i + j * 2 + (r() * 3 | 0)) % BG.length]; g.fillRect(x0, y0, 54, 56);
      g.fillStyle = 'rgba(255,240,200,0.25)'; g.beginPath(); g.arc(x0 + 40, y0 + 12, 8, 0, 7); g.fill();
      knight(g, x0 + 18, y0 + 32, 0.95, r() < 0.5 ? '#2a4f9a' : '#a01e2a', r); knight(g, x0 + 40, y0 + 34, 0.85, r() < 0.5 ? '#2a7a3a' : '#d06a1a', r);
    }
  }, { roughness: 0.8 });
  // the arched board over the door: green, a gold edge, the theatre's name in gold
  for (const [k, p] of PUPI.entries()) defMat('cuArch' + k, 256, 96, [1, 1], (g, w, h) => {
    g.clearRect(0, 0, w, h); g.fillStyle = '#1f5a3a'; g.beginPath(); g.moveTo(0, h); g.lineTo(0, h * 0.5); g.quadraticCurveTo(w / 2, -h * 0.35, w, h * 0.5); g.lineTo(w, h); g.fill();
    g.strokeStyle = '#d9b44a'; g.lineWidth = 4; g.stroke(); g.fillStyle = '#e6c25a'; g.textAlign = 'center';
    const [a, b] = p.sign.split(' · '); let s = 24; g.font = 'bold ' + s + 'px Georgia, serif'; while (g.measureText(a).width > w - 40 && s > 10) { s--; g.font = 'bold ' + s + 'px Georgia, serif'; }
    g.fillText(a, w / 2, h * 0.62); if (b) { g.font = 'italic 15px Georgia, serif'; g.fillText(b, w / 2, h * 0.86); }
  }, { alphaTest: 0.5, side: THREE.DoubleSide });
  defMat('cuWood', 64, 64, [1, 1.4], (g, w, h) => { g.fillStyle = '#2f6a45'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 8) { g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(x, 0, 1, h); } g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(6, 6, w - 12, h * 0.42); g.fillRect(6, h * 0.52, w - 12, h * 0.42); });
  defMat('cuSilver', 0, 0, [1, 1], null, { roughness: 0.35, metalness: 0.7 });
  // the fountain's cartouche: a carved oval shield with scrolls, in the grey stone
  defMat('cuCart', 128, 128, [1, 1], (g, w, h) => {
    g.fillStyle = '#c9c3b6'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8f897c'; g.lineWidth = 5; g.beginPath(); g.ellipse(w / 2, h / 2, 40, 50, 0, 0, 7); g.stroke();
    g.lineWidth = 3; for (const s of [-1, 1]) { g.beginPath(); g.arc(w / 2 + s * 46, h * 0.3, 12, 0, 6); g.stroke(); g.beginPath(); g.arc(w / 2 + s * 46, h * 0.72, 10, 0, 6); g.stroke(); }
    g.fillStyle = '#a49e90'; g.font = 'bold 14px Georgia, serif'; g.textAlign = 'center'; g.fillText('S.P.Q.P.', w / 2, h / 2 + 5);
    const r = RNG(8111); for (let i = 0; i < 260; i++) { g.fillStyle = r() < 0.5 ? 'rgba(60,55,45,0.14)' : 'rgba(255,255,250,0.12)'; g.fillRect(r() * w, r() * h, 2, 2); }
  });
  defMat('cuWater', 0, 0, [1, 1], null, { roughness: 0.15, metalness: 0.1, color: '#5f7f86' });
  // the mosque's board
  defMat('cuMosque', 256, 64, [1, 1], (g, w, h) => {
    g.fillStyle = '#1d6b45'; g.fillRect(0, 0, w, h); g.strokeStyle = '#e8e2c8'; g.lineWidth = 3; g.strokeRect(5, 5, w - 10, h - 10);
    g.fillStyle = '#f2ecd2'; g.beginPath(); g.arc(30, 32, 14, 0, 7); g.fill(); g.fillStyle = '#1d6b45'; g.beginPath(); g.arc(36, 29, 12, 0, 7); g.fill();   // a crescent
    g.fillStyle = '#f2ecd2'; g.textAlign = 'center'; g.font = 'bold 22px Georgia, serif'; g.fillText('MOSCHEA DI PALERMO', 146, 40);
  });
}

// a pupo: a knight in shining armour on a little stand, as the theatres put one by the door (1.3 m)
function pupo(M, x, z, col, r) {
  const P = (x0, x1, y0, y1, z0, z1, c, k = 'flat') => bx(k, M, x + x0, x + x1, y0, y1, z + z0, z + z1, { c, noao: true });
  P(-0.25, 0.25, 0, 0.3, -0.25, 0.25, '#5a3418');   // the stand
  P(-0.12, -0.03, 0.3, 0.72, -0.05, 0.05, '#8a8e96', 'cuSilver'); P(0.03, 0.12, 0.3, 0.72, -0.05, 0.05, '#8a8e96', 'cuSilver');   // legs in greaves
  P(-0.17, 0.17, 0.66, 0.9, -0.09, 0.09, col);   // the skirt of the tunic
  P(-0.16, 0.16, 0.88, 1.18, -0.08, 0.1, '#c9ccd3', 'cuSilver');   // the cuirass
  cyl('cuSilver', 0.085, 0.09, 0.2, 8, { M, p: [x, 1.18, z], c: '#d4d7de', noao: true });   // the helmet
  lathe('flat', [[0, 0], [0.04, 0.02], [0.02, 0.22], [0, 0.26]], 6, { M, p: [x, 1.36, z - 0.02], rx: -0.5, c: r() < 0.5 ? '#d4202c' : '#f2c230', noao: true });   // the plume
  cyl('flat', 0.15, 0.15, 0.03, 10, { M, p: [x - 0.2, 0.95, z + 0.04], rz: PI / 2, c: col, noao: true });   // the shield
  P(0.18, 0.21, 0.85, 1.45, 0.02, 0.05, '#e6e8ec', 'cuSilver');   // the sword, raised
}

function buildPupi(p, k) {
  mats();
  const [x, z, nx, nz] = p.f, y = groundY(x, z), M = frame(x, y, z, nx, nz), r = RNG(8200 + k);
  begin(y);
  if (k === 3) {
    bx('flat',M,-3.67,3.67,-.15,3.92,0,.07,{c:'#e7be4f'});
    for (const x of [-1.85,1.85]) {
      bx('flat',M,x-.84,x+.84,0,2.83,.07,.13,{c:'#235540'});
      bx('flat',M,x-.72,x+.72,0,2.79,.13,.15,{c:'#272526'});
      panel('cuArch3',2.45,.96,{M,p:[x,2.8,.16]});
      for (const s of [-1,1]) panel('cuPoster',.73,1.65,{M,p:[x+s*1.24,.63,.18]});
    }
    pupo(M,0,.54,'#ad3120',r);
    return end('pupi:'+p.n);
  }
  bx('cuWood', M, -1.0, 1.0, -0.2, 2.8, 0.0, 0.1, { c: '#ffffff', noao: true });   // the door frame and leaves
  bx('flat', M, -0.78, 0.78, 0, 2.55, 0.1, 0.12, { c: '#3a2a1e', noao: true });   // the doorway, a dark way in
  if (k === 0) {
    bx('flat',M,-.77,.77,0,2.54,.12,.145,{c:'#194732'});
    bx('flat',M,-.04,.04,0,2.54,.145,.19,{c:'#416449'});
    bx('stone',M,-1.02,1.02,0,.1,0,.37,{c:'#d5cdbd'});
  }
  // The side alley at Agramante is narrow. Keep the dressing within the wall line.
  if (k === 1) bx('flat',M,-1.4,1.4,3.81,3.92,0,.27,{c:'#9a7057'});
  panel('cuArch' + k, 2.6, 0.98, { M, p: [0, 2.85, 0.12] });
  for (const s of [-1, 1]) {   // the cartelloni each side
    bx('flat', M, s * 1.35 - 0.48, s * 1.35 + 0.48, 0.75, 2.25, 0.02, 0.08, { c: '#5a3418', noao: true });
    panel('cuPoster', 0.9, 1.4, { M, p: [s * 1.35, 0.8, 0.085] });
    cyl('flat', 0.2, 0.15, 0.36, 8, { M, p: [s * 2.1, 0, k === 1 ? .22 : .35], c: '#a85a35' }); sphere('flat', 0.32, { M, p: [s * 2.1, 0.62, k === 1 ? .22 : .35], c: '#4f7f3a', seg: 6, ky: 0.9 });   // a pot
  }
  pupo(M, 0.0 + 1.35 * (r() < 0.5 ? -1 : 1), 0.55, r() < 0.5 ? '#2a4f9a' : '#a01e2a', r);
  return end('pupi:' + p.n);
}

function buildGarraffello() {
  mats();
  const [x, z] = GARRAFFELLO, y = groundY(x, z), M = frame(x, y, z, 0, 1);
  begin(y);
  // the lobed basin: four lobes round a square, a stone rim and the green water inside
  const lobed = (R, r0) => { const s = new THREE.Shape(); for (let i = 0; i <= 64; i++) { const a = i / 64 * 2 * PI, rr = R + r0 * Math.cos(4 * a); const px = Math.cos(a) * rr, pz = Math.sin(a) * rr; i ? s.lineTo(px, pz) : s.moveTo(px, pz); } return s; };
  extrude('stone', lobed(2.1, 0.35), 0.62, { M, p: [0, -0.3, 0], rx: -PI / 2, c: '#c4beb2' });
  extrude('stone', lobed(2.15, 0.36), 0.1, { M, p: [0, 0.32, 0], rx: -PI / 2, c: '#d6d0c4' });
  const inner = lobed(1.8, 0.3); extrude('cuWater', inner, 0.05, { M, p: [0, 0.27, 0], rx: -PI / 2, c: '#5f7f86', noao: true });
  bx('stone', M, -0.32, 0.32, 0.3, 1.5, -0.32, 0.32, { c: '#cfc9bc' });   // the pillar
  for (const s of [-1, 1]) for (const ax of [0, 1]) {   // four small spouts and basins round the pillar
    const px = ax ? s * 0.55 : 0, pz = ax ? 0 : s * 0.55; cyl('stone', 0.3, 0.22, 0.2, 10, { M, p: [px, 0.6, pz], c: '#cfc9bc' });
  }
  for (const sx of [-1,1]) for (const sz of [-1,1]) cyl('stone',.095,.15,1.15,6,{M,p:[sx*.42,.34,sz*.3],c:'#52473a'});
  bx('stone', M, -0.62, 0.62, 1.5, 2.65, -0.14, 0.14, { c: '#d2ccbf' });   // the cartouche slab
  panel('cuCart', 1.23, 1.12, { M, p: [0, 1.52, 0.145] }); panel('cuCart', 1.2, 1.12, { M, p: [0, 1.52, -0.145], ry: PI });
  bx('stone', M, -0.25, 0.25, 2.65, 2.85, -0.2, 0.2, { c: '#cfc9bc' });
  statue('marble', frame(x, y + 2.85, z, 0, 1), 0.9, { c: '#d8d3c6' });   // the little figure on top
  return end('Fontana del Garraffello');
}

function buildMoschea() {
  mats();
  const [x, z, nx, nz] = MOSCHEA.f, y = groundY(x, z), M = frame(x, y, z, nx, nz);
  begin(y);
  bx('flat', M, -1.6, 1.6, 3.0, 3.85, 0.02, 0.07, { c: '#c9c3a8', noao: true });
  panel('cuMosque', 3.1, 0.78, { M, p: [0, 3.04, 0.075] });
  bx('cuWood', M, -0.9, 0.9, -0.2, 2.7, 0.0, 0.1, { c: '#ffffff', noao: true });
  return end('Moschea di Palermo');
}

export const CULTURE_LANDMARKS = [
  ...PUPI.map((p, k) => ({ name: p.n, x: p.f[0], z: p.f[1], radius: 6, build: () => buildPupi(p, k) })),
  { name: 'Fontana del Garraffello', x: GARRAFFELLO[0], z: GARRAFFELLO[1], radius: 4, build: buildGarraffello, walls: ringSegs([...Array(12)].map((_, i) => [GARRAFFELLO[0] + Math.cos(i * PI / 6) * 2.3, GARRAFFELLO[1] + Math.sin(i * PI / 6) * 2.3])) },
  { name: 'Moschea di Palermo (insegna)', x: MOSCHEA.f[0], z: MOSCHEA.f[1], radius: 4, build: buildMoschea },
];
