// Palermo tram. The body, platform, shelter, masts and stop names share
// a deterministic 512² paint sheet. Track paving repeats separately.
import * as THREE from 'three';
import { freeCanvas } from '../render/texture-engine.js';
import { TRAM_PATTERNS } from '../../assets/traffic/tram-lines.js';

const names = [...new Set(TRAM_PATTERNS.flatMap(line => line.stops.map(s => s.n)))];
export const rect = {
  side: [3, 3, 250, 90], cab: [259, 3, 74, 90], roof: [339, 3, 170, 90],
  paving: [3, 99, 250, 66], kerb: [3, 171, 250, 14],
  glass: [259, 99, 186, 90], driver: [451, 99, 58, 90],
  awning: [3, 195, 154, 74], seat: [163, 195, 90, 74],
  red: [259, 195, 10, 74], arm: [275, 195, 10, 74],
  slats: [340, 241, 24, 28], boot: [370, 241, 51, 28], duct: [428, 241, 32, 28],
  trim: [340,223,120,10], rib: [471, 195, 34, 74], shaft: [291, 195, 26, 74], joint: [323, 195, 10, 74],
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
  box(0, 6, 336, 2, '#878e92'); box(0, 14, 256, 1, '#a3a5a5');
  box(0, 17, 256, 45, black); box(0, 62, 256, 1, '#98999b');
  box(0, 81, 336, 2, '#7a7d80'); box(0, 83, 336, 7, '#d0d2cf');
  box(0, 90, 336, 6, '#282d32');
  for (const [x, w] of [[4, 32], [81, 45], [130, 45], [220, 32]]) {
    glass(x, 19, w, 40); box(x, 27, w, 2, black);
    box(x + 5, 29, 1, 25, '#f3dd9670'); box(x + 10, 26, 1, 30, '#f8df9b70');
    for (let i = 0; i < 4; i++) box(x + 2 + i * 7, 51, 5, 8, '#14223588');
  }
  for (const x of [38, 178]) {
    box(x, 14, 40, 70, black); box(x, 12, 40, 2, '#afb2b3');
    box(x-2, 18, 2, 65, '#ecedee'); box(x+40, 18, 2, 65, '#ecedee');
    for (const dx of [2, 21]) {
      box(x + dx, 15, 17, 67, '#858f94'); glass(x + dx + 1, 16, 15, 61);
      box(x + dx, 79, 17, 2, '#f4c340'); box(x + dx + 3, 56, 2, 3, '#ebc254');
    }
    box(x - 4, 63, 3, 3, '#83c5e2');
  }
  for (const x of [15, 101, 133, 228]) box(x, 64, 1, 16, '#999f9d');
  box(80, 63, 2, 14, '#cd632b'); text(107, 75, 44, 9, 'PALERMO', '#374b62');
  // Paired wipers, grouped lamps and rounded window corners on the
  // white Palermo Flexity. Leave the destination generic on shared cabs.
  strip(256, 0, 80, 96, ['#bfc4c4', '#fff', '#f1f4f1', '#fff', '#bbbfc4']);
  g.beginPath();
  g.moveTo(268, 16); g.lineTo(324, 16);
  g.quadraticCurveTo(330, 16, 330, 28); g.lineTo(330, 58);
  g.quadraticCurveTo(330, 63, 325, 63); g.lineTo(267, 63);
  g.quadraticCurveTo(262, 63, 262, 58); g.lineTo(262, 28);
  g.quadraticCurveTo(262, 16, 268, 16);
  g.fillStyle = black; g.fill();
  glass(264, 28, 64, 32);
  text(272, 25, 49, 9, 'PALERMO', '#ffb649');
  for (let i = 0; i < 21; i++) {
    box(315 - .87*i, 40 + i, 1.3, 1, black); box(291 - i, 40 + i, 1.3, 1, black);
  }
  const lamp = (x,y,r,c) => {
    g.beginPath(); g.arc(x,y,r,0,Math.PI*2); g.fillStyle = steel; g.fill();
    g.beginPath(); g.arc(x,y,r*.68,0,Math.PI*2); g.fillStyle = c; g.fill();
  };
  for (const s of [-1,1]) {
    lamp(296+27*s, 9, 2, '#aaa9a1'); lamp(296+24*s, 13, 2, '#d5d8d7');
    for (let i = 0; i < 3; i++) lamp(296+(22+4*i)*s, 66+2*i, 1.8, i ? '#ab2d27' : '#e69b40');
    for (let i = 0; i < 2; i++) lamp(296+(17+6*i)*s, 74, 2.9, '#fff8de');
  }
  box(256, 79, 80, 1, '#808585'); box(256, 80, 80, 12, '#d8d9d6');
  strip(336, 0, 176, 96, ['#6d787c', '#c8ccca', '#939697', '#e6ebeb', '#747e80']);
  for (const x of [349, 414, 468]) {
    box(x, 16, 31, 64, steel); box(x + 1, 17, 29, 60, '#adb3b6');
    for (let y = 19; y < 77; y += 4) box(x + 2, y, 27, 2, '#566068');
  }
  // Cab side light, ribbed gangway rubber, rooftop equipment vents.
  strip(337, 238, 30, 34, [steel, '#acb4b5', '#6b7173']);
  for (let y = 241; y < 269; y += 3) box(339, y, 26, 1, black);
  box(367, 238, 57, 34, '#272b31');
  for (let i = 369; i < 424; i += 5) {
    box(i, 238, 3, 34, '#575960'); box(i, 238, 1, 34, '#81858a');
  }
  strip(425, 238, 38, 34, ['#c6cacc', '#969da2', '#687176', '#303438']);
  for (let i = 244; i < 267; i += 4) box(430, i, 28, 2, '#363d42');
  // Paving slabs and yellow tactile band on the boarding side.
  box(0, 96, 256, 72, '#84817b');
  for (let x = 0; x < 256; x += 13) for (let y = 98; y < 165; y += 13) {
    box(x, y, 12, 12, (x * 11 + y) % 5 < 2 ? '#bcb6ac' : '#c5c0b7');
    box(x, y, 12, 1, '#d5d2c6');
  }
  // Weathering at slab joints and a white lip beside the tactile band.
  for (let i = 1; i < 250; i++) {
    box(i, 101 + i*i % 51, 3, 1, '#49342525');
    box(i, 106 + i*113 % 46, 2, 1, '#ece2d52b');
  }
  box(0, 162, 256, 6, '#e5dfd4');
  box(0, 152, 256, 10, '#ecba42');
  for (let x = 2; x < 256; x += 4) for (let y = 153; y < 161; y += 3) {
    box(x, y, 2, 2, '#b17c13'); box(x, y, 2, 1, '#ffe7a0');
  }
  strip(0, 168, 256, 20, ['#fff4df', '#b7b0a7', '#716858']);
  for (let x = 1; x < 256; x += 26) {
    box(x, 168, 1, 20, '#766e65');
    box(x+1, 169, 1, 10, '#f2e8c833');
    box(x+6, 180, 11, 4, '#47302324');
  }
  // The curved metal screens on line 1 are smoked, finely ribbed
  // and bolted to red frames. No lettering on the two-sided mesh.
  strip(256, 96, 192, 96, ['#30313a', '#76767a', '#57565d', '#3d3b42', '#797679', '#2b282c']);
  for (let x = 261; x < 445; x += 3) {
    box(x, 97, 1, 92, '#17161f52'); box(x+1, 97, 1, 92, '#fae9db13');
  }
  for (const x of [257, 349, 441]) {
    box(x-1, 96, 8, 96, '#241c26a0'); box(x, 96, 6, 96, '#751b29');
    box(x+1, 96, 1, 96, '#b35850');
    for (const y of [103, 107, 156, 179, 183]) box(x+2, y, 2, 1, '#d1c0b3');
  }
  // A line diagram and timetable under clear acrylic.
  box(397, 116, 26, 34, '#161c22a0'); box(397, 116, 25, 33, '#9ea9a7');
  box(398, 117, 23, 31, pale); box(398, 117, 23, 4, red);
  for (let i = 0; i < 7; i++) {
    box(400, 123 + 2*i, 18 - (i*11 % 6), 1, steel);
    box(400 + 3*i, 140, 1, 4, red);
  }
  box(400, 141, 19, 1, red);
  strip(336, 220, 128, 16, ['#514e50', '#bdc3c6', '#72787f', '#333338']);
  for (let x = 343; x < 460; x += 28) box(x, 226, 2, 2, steel);
  strip(468, 192, 40, 80, ['#5f121e', '#9f2830', '#801524', '#952d2a', '#581321']);
  box(468, 192, 5, 80, '#bc5249'); box(502, 192, 6, 80, '#400f1b');
  for (const y of [198, 202, 254, 260]) {
    box(478, y, 16, 2, '#2f262b'); box(478, y, 15, 1, '#f1ded4');
  }
  // Teardrop cab side lights set into the white nose.
  strip(448, 96, 64, 96, ['#bfc4c4', '#fff', '#f1f4f1', '#fff', '#bbbfc4']);
  box(448, 175, 64, 1, '#808585'); box(448, 176, 64, 12, '#d8d9d6');
  g.save(); g.beginPath();
  g.moveTo(458, 117); g.quadraticCurveTo(500, 118, 499, 157);
  g.lineTo(499, 162); g.quadraticCurveTo(458, 164, 458, 141); g.closePath();
  g.fillStyle = black; g.fill(); g.clip();
  g.lineWidth = 4; g.strokeStyle = black;
  glass(459, 118, 41, 44); g.stroke(); g.restore();
  box(489, 137, 2, 25, '#101b21'); box(465, 147, 19, 9, '#101b2190');
  box(501, 109, 1, 63, '#919a9d'); box(502, 149, 6, 3, '#ce621c');
  strip(0, 192, 160, 80, [steel, '#b1bfc1', '#93a4b1', '#e8e9e7', steel]);
  for (let x = 4; x < 160; x += 19) { box(x, 192, 2, 80, '#35434a'); box(x + 2, 192, 1, 80, pale); }
  box(160, 192, 96, 80, '#343538');
  for (let y = 193; y < 272; y += 12) strip(160, y, 96, 10, ['#dbe1df', '#8c9392', '#595f61']);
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
    // Recess the groove on the gauge side. Leave a narrow polished
    // running surface, rust-stained bitumen seam and a darker flange slot.
    for (const x of [33, 94]) {
      const gr = g.createLinearGradient(x - 16, 0, x + 16, 0);
      gr.addColorStop(0, '#57372000'); gr.addColorStop(.5, '#5d3929ad'); gr.addColorStop(1, '#57372000');
      g.fillStyle = gr; g.fillRect(x - 16, 0, 32, 128);
      const side = x < 64 ? 1 : -1;
      g.fillStyle = '#452e25'; g.fillRect(x - 4*side, 0, 9*side, 128);
      g.fillStyle = '#242225'; g.fillRect(x - 3*side, 0, 7*side, 128);
      g.fillStyle = '#78665d'; g.fillRect(x - 2*side, 0, 5*side, 128);
      g.fillStyle = '#302627'; g.fillRect(x + side, 0, 2*side, 128);
      g.fillStyle = '#c7c0ab'; g.fillRect(x - 2*side, 0, 3*side, 128);
      g.fillStyle = '#eeeade'; g.fillRect(x - side, 0, side, 128);
    }
  };
  draw(cv.getContext('2d'));
  const map = new THREE.CanvasTexture(cv);
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return freeCanvas(map, draw);
}
