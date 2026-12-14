// Palermo tram. The body, platform, shelter, masts and stop names share
// a deterministic 512² paint sheet. Track paving repeats separately.
import * as THREE from 'three';
import { freeCanvas } from '../render/texture-engine.js';
import { TRAM_PATTERNS } from '../../assets/traffic/tram-lines.js';

const names = [...new Set(TRAM_PATTERNS.flatMap(line => line.stops.map(s => s.n)))];
export const rect = {
  side: [3, 3, 250, 90], cab: [259, 3, 74, 90], roof: [339, 3, 170, 90],
  paving: [3, 99, 250, 66], kerb: [3, 171, 250, 14],
  glass: [259, 99, 186, 90], slats: [451, 99, 58, 90],
  awning: [3, 195, 154, 74], seat: [163, 195, 90, 74],
  red: [259, 195, 10, 74], arm: [275, 195, 10, 74],
  shaft: [291, 195, 26, 74], joint: [323, 195, 10, 74],
};
export function label(name) {
  const i = names.indexOf(name);
  if (i < 0 || i >= 48) return [340, 198, 120, 16];
  return [i % 4 * 128 + 3, 274 + 20 * Math.floor(i / 4), 122, 16];
}

let texture;
export function tramAtlas() {
  if (texture) return texture;
  const cv = document.createElement('canvas'); cv.width = cv.height = 512;
  paint(cv.getContext('2d'));
  texture = new THREE.CanvasTexture(cv);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  return freeCanvas(texture, paint);
}

function paint(g) {
  const box = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const strip = (x, y, w, h, colors) => {
    const grad = g.createLinearGradient(0, y, 0, y + h);
    colors.forEach((c, i) => grad.addColorStop(i / (colors.length - 1), c));
    box(x, y, w, h, grad);
  };
  const text = (x, y, w, size, s, c) => {
    g.fillStyle = c; g.font = 'bold ' + size + 'px sans-serif'; g.fillText(s, x, y, w);
  };
  const black = '#151d24', steel = '#58636a', pale = '#eceeea', red = '#893529';
  box(0, 0, 512, 512, pale);
  // White low-floor body, dark continuous window band and double plug doors.
  const glass = (x, y, w, h) => {
    strip(x, y, w, h, ['#172332', '#3d556d', '#5d7989', '#252f3c', '#17202c']);
    for (let i = 0; i < h; i++) box(x + w * .48 - i * .18, y + i, w * .14, 1, '#d9f4ff13');
  };
  strip(0, 0, 336, 96, ['#bfc4c4', '#fff', '#f1f4f1', '#fff', '#bbbfc4']);
  box(0, 6, 336, 2, '#868d8e'); box(0, 17, 256, 45, black);
  box(0, 81, 336, 6, steel); box(0, 87, 336, 9, '#19191b');
  for (const [x, w] of [[4, 32], [81, 45], [130, 45], [220, 32]]) {
    glass(x, 19, w, 40); box(x, 27, w, 2, black);
    box(x + 5, 29, 1, 25, '#f3dd9670'); box(x + 10, 26, 1, 30, '#f8df9b70');
    for (let i = 0; i < 4; i++) box(x + 2 + i * 7, 51, 5, 8, '#14223588');
  }
  for (const x of [38, 178]) {
    box(x, 14, 40, 70, black);
    for (const dx of [2, 21]) {
      box(x + dx, 15, 17, 67, '#858f94'); glass(x + dx + 1, 16, 15, 61);
      box(x + dx, 79, 17, 2, '#f4c340'); box(x + dx + 3, 56, 2, 3, '#ebc254');
    }
    box(x - 4, 63, 3, 3, '#83c5e2');
  }
  for (const x of [15, 101, 133, 228]) box(x, 64, 1, 16, '#999f9d');
  box(80, 63, 2, 14, '#cd632b'); text(107, 75, 44, 9, 'PALERMO', '#374b62');
  // Raked windscreen, destination LED, lights and dark skirt.
  box(258, 7, 76, 56, black); glass(261, 21, 70, 39);
  text(272, 18, 49, 10, 'PALERMO', '#ffc64b');
  for (let i = 0; i < 25; i++) box(304 - i, 36 + i, 2, 1, black);
  for (const x of [262, 315]) {
    box(x, 67, 15, 7, black); box(x + 2, 69, 11, 3, '#fffbd1');
    box(x + 1, 75, 13, 2, '#f08e3b');
  }
  box(284, 79, 24, 11, black); box(288, 80, 16, 5, steel);
  strip(336, 0, 176, 96, ['#6d787c', '#c8ccca', '#939697', '#e6ebeb', '#747e80']);
  for (const x of [349, 414, 468]) {
    box(x, 16, 31, 64, steel); box(x + 1, 17, 29, 60, '#adb3b6');
    for (let y = 19; y < 77; y += 4) box(x + 2, y, 27, 2, '#566068');
  }
  // Paving slabs and yellow tactile band on the boarding side.
  box(0, 96, 256, 72, '#84817b');
  for (let x = 0; x < 256; x += 13) for (let y = 98; y < 165; y += 13) {
    box(x, y, 12, 12, (x * 11 + y) % 5 < 2 ? '#bcb6ac' : '#c5c0b7');
    box(x, y, 12, 1, '#d5d2c6');
  }
  box(0, 152, 256, 10, '#ecba42');
  for (let x = 2; x < 256; x += 4) for (let y = 153; y < 161; y += 3) {
    box(x, y, 2, 2, '#b17c13'); box(x, y, 2, 1, '#ffe7a0');
  }
  strip(0, 168, 256, 20, ['#fff4df', '#b7b0a7', '#716858']);
  for (let x = 1; x < 256; x += 26) box(x, 168, 1, 20, '#766e65');
  // Four framed panes, public timetable and route diagram.
  box(256, 96, 192, 96, '#35434a');
  for (let x = 261; x < 444; x += 46) {
    strip(x, 102, 43, 81, ['#405962', '#abc1c5', '#a9babf', '#577680', '#343d45']);
    for (let y = 102; y < 183; y++) box(x + 27 - (y - 102) * .26, y, 7, 1, '#ffffff24');
    box(x, 140, 43, 2, pale); box(x, 144, 43, 1, pale);
    box(x - 1, 102, 1, 81, '#bdc3c6');
  }
  box(400, 111, 39, 55, steel); box(402, 113, 35, 51, pale);
  text(404, 121, 30, 7, 'TRAM', red);
  for (let i = 0; i < 8; i++) {
    box(405, 124 + 3 * i, 27 - (i * 11 % 9), 1, steel);
    box(406 + 4 * i, 154, 2, 4, red);
  }
  box(405, 155, 30, 1, red);
  strip(448, 96, 64, 96, [steel, '#acb4b5', '#6b7173']);
  for (let y = 102; y < 188; y += 5) box(452, y, 56, 2, black);
  strip(0, 192, 160, 80, [steel, '#b1bfc1', '#93a4b1', '#e8e9e7', steel]);
  for (let x = 4; x < 160; x += 19) { box(x, 192, 2, 80, '#35434a'); box(x + 2, 192, 1, 80, pale); }
  box(160, 192, 96, 80, '#4f4436');
  for (let y = 193; y < 272; y += 12) strip(160, y, 96, 10, ['#d6a56e', '#986b4a']);
  for (const x of [169, 208, 247]) box(x, 192, 2, 80, '#51514f');
  box(256, 192, 16, 80, red); box(272, 192, 16, 80, steel);
  box(288, 192, 32, 80, red); box(288, 254, 32, 18, '#3a3938');
  box(288, 251, 32, 3, '#bc7b49');
  for (const y of [202, 207, 230, 245]) box(288, y, 32, 1, black);
  box(320, 192, 16, 80, '#434345');
  for (let y = 195; y < 272; y += 8) box(320, y, 16, 3, '#151b1d');

  const board = (x, y, name) => {
    box(x, y, 128, 20, '#232e38'); box(x + 4, y + 3, 14, 14, '#b43e2f');
    text(x + 7, y + 15, 10, 13, 'T', pale);
    text(x + 21, y + 14, 102, 12, name.toUpperCase(), '#fff');
  };
  board(336, 196, 'Palermo');
  names.slice(0, 48).forEach((n, i) => board(i % 4 * 128, 272 + Math.floor(i / 4) * 20, n));
}

export function tramTrack() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const draw = g => {
    g.fillStyle = '#888781'; g.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 32) {
      g.fillStyle = '#656561'; g.fillRect(0, y, 128, 1);
      g.fillStyle = '#adaca5'; g.fillRect(0, y + 1, 128, 1);
    }
    let seed = 441;
    const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
    for (let i = 0; i < 1200; i++) {
      g.fillStyle = i % 2 ? '#f6f3de33' : '#35302333';
      g.fillRect(rand() * 128, rand() * 128, 1, 2);
    }
    for (const x of [33, 94]) {
      const gr = g.createLinearGradient(x - 16, 0, x + 16, 0);
      gr.addColorStop(0, '#57372000'); gr.addColorStop(.5, '#5d3929ad'); gr.addColorStop(1, '#57372000');
      g.fillStyle = gr; g.fillRect(x - 16, 0, 32, 128);
      g.fillStyle = '#282626'; g.fillRect(x - 3, 0, 7, 128);
      g.fillStyle = '#91908e'; g.fillRect(x - 2, 0, 4, 128);
      g.fillStyle = '#dbdad6'; g.fillRect(x - 1, 0, 2, 128);
    }
  };
  draw(cv.getContext('2d'));
  const map = new THREE.CanvasTexture(cv);
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return freeCanvas(map, draw);
}
