// Original stonework and metalwork. The references inform only the material,
// layout and architectural vocabulary. No lettering, likenesses or photographs.
// https://cimiteripalermo.com/category/cimitero-santorsola/page/7/
// https://www.costacrociere.it/costa-club/magazine/patrimonio/catacombe-dei-cappuccini.html
// https://www.rainews.it/tgr/sicilia/articoli/2018/08/sic-cimitero-palermo-santa-maria-rotoli-emergenza-27e831c2-040b-4952-886f-38f06daf2c62.html
// https://cimiteripalermo.com/category/cimitero-di-santa-maria-di-gesu/
import * as THREE from 'three';

// The design grid is 128 by 160. Pack it onto one 128² sheet, including
// gutters. A complete mip chain then fits in 87,380 bytes.
const W = 128, H = 160;
export const CEM_SIZE = W;
export const CEM_U = 4096; // packed U per repeat, up to eight repeats on a welded row
const cells = {
  lid: [0, 2, W, 45], base: [0, 50, W, 73],
  portal: [2, 78, 50, 137], side: [55, 78, 99, 137], tiles: [104, 78, 126, 137],
  gable: [2, 142, 62, 158], rear: [66, 142, 126, 158],
};
// CanvasTexture flips Y. Each tuple contains left, bottom, right, top.
export const cemeteryUV = {};
for (const [name, [x, y, r, b]] of Object.entries(cells)) {
  cemeteryUV[name] = [x * CEM_U / W, Math.round((H - b) * 65535 / H),
    r * CEM_U / W, Math.round((H - y) * 65535 / H)];
}

function stoneSheet() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = CEM_SIZE;
  const g = canvas.getContext('2d');
  g.scale(CEM_SIZE / W, CEM_SIZE / H);
  const box = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const dot = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.fill(); };
  const cream = '#fffdf7', bronze = '#80603a', dark = '#37312e', joint = '#958b7c';
  box(0, 0, W, H, '#e6e2da');
  let seed = 483;
  const rnd = () => (seed = Math.imul(seed, 16807) >>> 0) / 4294967296;

  // Four individual pale slabs per 5.8 m unit. The bevels and vertical
  // joints line up across the cap and sides of each long row.
  for (let x = 0; x < W; x += 32) {
    box(x, 0, 32, 47, '#726856');
    box(x + 1, 1, 30, 45, cream);
    box(x + 3, 3, 27, 41, joint);
    box(x + 4, 4, 25, 39, ['#f5f2ee', '#eae5df', '#fffdf8', '#e3e1dc'][x / 32]);
    box(x + 5, 6, 23, 1, cream);
    box(x + 6, 8, 1, 31, '#a19e962b');
    box(x, 48, 32, 27, '#faf8f3');
    box(x, 48, 1, 27, joint);
    box(x, 53, 32, 3, '#938879');
    box(x, 55, 32, 2, '#c2b9a9');
    box(x + 3, 58, 26, 9, '#cfcbbf');
    box(x + 4, 59, 25, 8, '#f5f2ed');
    box(x, 68, 32, 1, joint);
    box(x, 70, 32, 5, '#b6ad9e');
    for (let i = 0; i < 3; i++) {
      g.beginPath(); g.moveTo(x + 1, rnd() * 27);
      g.lineTo(x + 14, 14 + rnd() * 18); g.lineTo(x + 30, 29 + rnd() * 15);
      g.strokeStyle = '#7258391e'; g.lineWidth = .7; g.stroke();
    }
  }
  // A single small brass vase with foliage, no memorial iconography.
  dot(89, 11, 4, '#60472872'); dot(88, 10, 3, bronze);
  for (const [dx, dy, c] of [[-2, 1, '#627548'], [3, 0, '#56623e'], [0, 2, '#798450'], [0, -2, '#b67956'], [1, 1, cream]])
    dot(88 + dx, 10 + dy, 2.2, c);
  dot(85, 7, 1.4, '#ae493f'); dot(89, 6, 1.6, '#f7e4a5');

  // Cream calcarenite courses, projecting pilasters and a low plinth.
  box(0, 76, 102, 63, '#eeeae2');
  for (let y = 81; y < 134; y += 8) {
    box(0, y, 102, 1, '#bfb9ac');
    for (let x = y % 16 + 2; x < 100; x += 16) box(x, y - 7, 1, 7, '#cfc9bf');
  }
  for (const x of [4, 43, 57, 92]) {
    box(x, 82, 6, 49, joint); box(x, 82, 5, 49, cream);
    box(x - 1, 82, 8, 3, cream); box(x - 1, 85, 8, 1, joint);
    box(x - 1, 128, 8, 4, '#dbd6cb');
  }
  for (const y of [78, 131]) {
    box(0, y, 102, 5, '#aaa08e'); box(0, y, 102, 2, cream);
  }
  // Wrought iron arched gate and smaller side grille, both recessed.
  for (const [x, y, rad, h] of [[26, 98, 11, 33], [77, 101, 7, 14]]) {
    for (const [d, c] of [[4, joint], [3, cream], [1, '#604f41'], [0, dark]]) {
      dot(x, y, rad + d, c); box(x - rad - d, y, (rad + d) * 2, h, c);
    }
    for (let dx = -rad + 2; dx < rad; dx += 3) box(x + dx, y, 1, h, '#987c55');
    box(x - rad, y, rad * 2, 2, bronze); box(x - rad, y + 10, rad * 2, 1, bronze);
    box(x - 1, y - rad, 2, h + rad, bronze);
  }
  for (const x of [24, 28]) dot(x, 114, 1.2, '#dbc084');
  for (let i = 0; i < 3; i++) {
    box(12 - i * 3, 131 + i * 2, 28 + i * 6, 2, joint);
    box(12 - i * 3, 131 + i * 2, 28 + i * 6, 1, cream);
  }
  // Shallow pantiles: the vertex tint supplies the red or grey glaze.
  box(102, 76, 26, 63, '#eee9e5');
  for (let x = 103; x < 128; x += 4) {
    box(x, 76, 1, 63, '#83796f'); box(x + 1, 76, 1, 63, cream);
  }
  for (let y = 78; y < 138; y += 8) box(102, y, 26, 1, '#332a2364');
  for (const x of [0, 64]) {
    box(x, 140, 64, 20, '#f3f0ea');
    box(x, 156, 64, 2, joint);
    if (!x) { dot(32, 152, 4, joint); dot(32, 152, 2.5, dark); }
    else box(72, 153, 48, 1, '#b4ad9a');
  }
  for (let i = 0; i < 900; i++) box(rnd() * W, rnd() * H, 1, 1, '#75492922');

  const t = new THREE.CanvasTexture(canvas);
  t.name = 'cemetery-stone'; t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping; t.repeat.x = 65535 / CEM_U;
  return t;
}

// Lazily shared between tiles and retained across re-entry to all four sites.
let material;
export function cemeteryMaterial(base) {
  if (!material) {
    material = base.clone();
    material.map = stoneSheet();
  }
  return material;
}
