// Original paint for the commercial harbour and industrial yards. One 512×256
// sheet for every yard and all nine cranes. No fetched logos or photographs.
import * as THREE from 'three';
import { freeCanvas } from '../render/texture-engine.js';

const cells = {
  long: [0, 0, 4], short: [4, 0, 2], door: [6, 0], end: [7, 0],
  curtain: [0, 1, 4], box: [4, 1, 2], rear: [6, 1], grille: [7, 1],
  roof: [0, 2, 4], wheel: [4, 2], glass: [5, 2], side: [6, 2], pallet: [7, 2],
  crate: [0, 3], film: [1, 3], drum: [2, 3], skip: [3, 3], house: [4, 3],
  cabin: [5, 3], beam: [6, 3], plain: [7, 3],
};
export const freightUV = {};
for (const [name, [x, y, n = 1]] of Object.entries(cells)) {
  const u = (x * 64 + 3) / 512, v = 1 - (y * 64 + 61) / 256;
  const r = ((x + n) * 64 - 3) / 512, t = 1 - (y * 64 + 3) / 256;
  freightUV[name] = [u, v, r, v, r, t, u, t];
}

// Split the last white swatch. Keep a solid sample for unpainted metal.
function inset(x, y, w, h) {
  const u = (448 + x) / 512, v = (64 - y - h) / 256, r = u + w / 512, t = v + h / 256;
  return [u, v, r, v, r, t, u, t];
}
freightUV.bogie = inset(4, 4, 56, 16);
freightUV.mooring = inset(4, 28, 56, 16);
freightUV.plain = inset(30, 54, 4, 2);

let texture;
export function freightAtlas() {
  if (texture) return texture;
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 256;
  paint(canvas.getContext('2d'));
  texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  return freeCanvas(texture, paint);
}

function paint(g) {
  let seed = 334;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const box = (x, y, w, h, color) => { g.fillStyle = color; g.fillRect(x, y, w, h); };
  const disc = (x, y, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.fill(); };
  function wash(y, h, ...tones) {
    const gradient = g.createLinearGradient(0, y, 0, y + h);
    tones.forEach((tone, i) => gradient.addColorStop(i / (tones.length - 1), tone));
    return gradient;
  }
  const steel = '#959895', black = '#252629', pale = '#f7f6ef';
  function slats(x, y, w, h) {
    box(x, y, w, h, '#434a4d');
    for (let i = 0; i < h; i += 3) box(x, y + i, w, 1, steel);
  }
  function label(x, y) {
    box(x, y, 10, 7, '#e7e3ce');
    box(x + 1, y + 1, 8, 1, black);
    for (let i = 0; i < 4; i++) box(x + 1 + i * 2, y + 3, 1, 3, '#655953');
  }
  for (const [name, [x, y, n = 1]] of Object.entries(cells)) {
    const W = 64 * n;
    g.save(); g.translate(x * 64, y * 64);
    g.beginPath(); g.rect(0, 0, W, 64); g.clip();
    box(0, 0, W, 64, '#fff');
    if (['long', 'short', 'end', 'roof', 'house'].includes(name)) {
      box(0, 0, W, 64, '#dededc');
      for (let i = 7; i < W - 7; i += 7) {
        box(i, 7, 3, 50, '#b5b6b7'); box(i, 7, 1, 50, '#929494'); box(i + 3, 7, 1, 50, '#fff');
      }
      box(3, 5, W - 6, 2, steel); box(3, 57, W - 6, 4, '#55524f');
      for (const x of [3, W - 7]) {
        box(x, 3, 4, 58, '#aaa8a4'); box(x, 3, 1, 58, '#fff');
        for (const y of [3, 57]) box(x + 1, y + 1, 2, 2, black);
      }
      if (name === 'long' || name === 'short') {
        label(W - 21, 10);
        g.fillStyle = 'white'; g.font = 'bold 9px monospace'; g.fillText('PMO ' + (n === 4 ? '42G1' : '22G1'), 11, 19);
      } else if (name === 'house') {
        slats(12, 28, 16, 19); slats(35, 28, 16, 19);
        box(12, 11, 39, 8, '#2a3742');
        for (let i = 21; i < 51; i += 10) box(i, 11, 2, 8, steel);
      }
    } else if (name === 'door' || name === 'rear') {
      box(3, 3, 58, 58, '#636466');
      for (const x of [5, 33]) {
        box(x, 6, 26, 51, '#e8e6e0');
        for (const dx of [5, 20]) {
          box(x + dx, 5, 3, 53, '#53555b'); box(x + dx, 5, 1, 53, '#fff');
          for (const y of [8, 28, 52]) box(x + dx - 1, y, 4, 2, '#97968f');
          box(x + dx - 3, 41, 6, 2, black);
        }
        label(x + 9, 13);
      }
      if (name === 'rear') {
        box(3, 52, 58, 9, '#35373c');
        for (const x of [6, 46]) { box(x, 54, 11, 4, '#da3022'); box(x, 54, 3, 4, '#f8ab37'); }
        box(24, 54, 16, 4, pale);
      }
    } else if (name === 'curtain' || name === 'box' || name === 'beam') {
      box(0, 0, W, 64, wash(3, 58, '#b6b5ad', '#fff', '#e7e7e1', '#b5aca0'));
      for (let x = 7; x < W - 5; x += 14) {
        box(x, 6, 1, 48, 'rgba(38,39,42,.31)');
        if (name === 'curtain') {
          box(x - 2, 6, 2, 47, 'rgba(255,255,255,.55)'); box(x + 1, 8, 3, 45, 'rgba(28,28,32,.08)');
          box(x - 1, 46, 3, 9, '#77736b'); box(x - 1, 49, 3, 3, '#342f29');
        }
        for (const y of [8, 51]) box(x, y, 1.5, 1.5, '#656565');
      }
      box(2, 4, W - 4, 2, steel); box(3, 55, W - 6, 6, '#5b5d60');
      for (let i = 9; i < W - 5; i += 18) box(i, 56, 10, 2, '#ffde97');
    } else if (name === 'wheel') {
      box(0, 0, W, 64, '#1c1c1e');
      for (const [r, c] of [[25, '#333438'], [23, '#232427'], [18, black], [16, steel], [14, '#48494a'], [11, '#c3bfb4'], [5, '#66676a']]) disc(32, 32, r, c);
      for (let i = 0; i < 8; i++) disc(32 + Math.cos(i * Math.PI / 4) * 8, 32 + Math.sin(i * Math.PI / 4) * 8, 1.6, black);
    } else if (name === 'grille') {
      box(0, 0, W, 64, '#e1e1dd'); slats(14, 8, 36, 32);
      box(3, 41, 58, 20, '#494d50'); slats(19, 43, 26, 13);
      for (const x of [5, 47]) { box(x, 44, 12, 9, '#e4dbc3'); box(x, 44, 3, 9, '#e58f3b'); }
      box(26, 48, 12, 6, pale);
    } else if (['glass', 'cabin', 'side'].includes(name)) {
      box(0, 0, W, 64, '#22292d'); box(6, 7, 52, 49, wash(7, 49, '#263037', '#617c8c', '#283f4c', '#19222a'));
      box(6, 12, 52, 2, '#9db3bc');
      if (name !== 'glass') box(23, 6, 3, 51, black);
      if (name === 'cabin') { box(0, 37, 64, 2, black); box(40, 6, 2, 51, black); }
      if (name === 'glass') for (const x of [9, 35]) {
        g.save(); g.translate(x, 53); g.rotate(-.21); box(0, 0, 19, 1.8, black); g.restore();
      }
    } else if (name === 'pallet') {
      box(0, 0, 64, 64, '#392d25');
      for (let y = 3; y < 61; y += 10) {
        box(2, y, 60, 4, '#c39971');
        for (const x of [5, 29, 53]) { box(x, y + 4, 7, 6, '#97704e'); box(x + 2, y + 1, 1, 1, black); }
      }
    } else if (name === 'film') {
      for (let i = 0; i < 23; i++) box(0, rand() * 64, 64, 1, 'rgba(80,80,78,.25)');
      for (const x of [14, 48]) box(x, 0, 3, 64, '#3f494b');
      label(26, 20);
    } else if (name === 'drum') {
      for (const y of [3, 20, 41, 58]) { box(0, y, 64, 3, '#656364'); box(0, y, 64, 1, '#bbbbbc'); }
      label(20, 26);
    } else if (name === 'crate') {
      box(0, 0, 64, 64, '#727271'); box(6, 10, 52, 46, '#ddd');
      for (let i = 11; i < 58; i += 7) box(i, 22, 3, 28, '#48494c');
      box(21, 11, 22, 7, black); box(2, 4, 60, 4, '#fff');
    } else if (name === 'skip') {
      for (let i = 6; i < 64; i += 12) { box(i, 9, 3, 52, steel); box(i, 9, 1, 52, '#fff'); }
      box(0, 4, 64, 5, '#636465'); box(3, 12, 12, 18, '#332c2a');
      for (let i = 0; i < 3; i++) box(4, 13 + i * 6, 10, 3, '#ffdab9');
    }
    if (name === 'plain') {
      // Triple axle printed on the parked trailers' single opaque bogie.
      box(0, 0, 64, 24, '#28272a');
      for (const x of [13, 32, 51]) {
        disc(x, 12, 8, '#0d1114'); disc(x, 12, 6.5, '#333539');
        disc(x, 12, 4, '#bbb8ae'); disc(x, 12, 3, '#56575a'); disc(x, 12, 2, '#d8d7cc');
      }
      box(0, 24, 64, 24, wash(28, 16, '#5c4c3a', '#aa8a65', '#554d48'));
      for (let i = 0; i < 115; i++) box(rand() * 64, 26 + rand() * 18, 1, 3, 'rgba(33,27,21,.27)');
      box(0, 31, 64, 2, '#e0ac42');
    } else {
      box(0, 36, W, 28, wash(36, 28, 'rgba(72,46,31,0)', 'rgba(72,46,31,.44)'));
      for (let i = 0; i < 60 * n; i++) box(rand() * W, rand() * 64, 1, 1 + rand() * 2, 'rgba(84,48,19,.16)');
    }
    g.restore();
  }
}
