// Tour della Morte stalls. Reuse the old four 512 × 256 signs' pixel budget
// for signs, glass, shelving, canvas, tiles, counters and a white tint swatch.
import * as THREE from 'three';
import { freeCanvas } from '../render/texture-engine.js';

const STYLES = {
  tab:    ['#2f6b49', 'VALORI BOLLATI'],
  kiosk:  ['#285893', 'MAFALDA CU A MEUSA', 'MEUSA', 'SCHIETTA', 'MARITATA'],
  friggi: ['#b84120', 'PANELLE E CROCCHE', 'TRIPLO', 'PANELLE', 'CROCCHE'],
  gelato: ['#af3f65', 'BRIOSCIA CU GELATO', 'GELATI', 'LIMONE', 'PISTACCHIO'],
};
const CREAM = '#fff2d6';

function paint(g, boards) {
  const rect = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const band = (x, y, w, h, top, bottom) => {
    const a = g.createLinearGradient(0, y, 0, y + h);
    a.addColorStop(0, top); a.addColorStop(1, bottom); rect(x, y, w, h, a);
  };
  const text = (t, x, y, size, width, color, font = 'Arial, sans-serif') => {
    g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'bold ' + size + 'px ' + font; g.fillText(t, x, y, width);
  };
  const shelf = (x, y, w, n, boxes) => {
    const colors = ['#96623b', '#bbb586', '#53705b', '#c35a41', '#7692a0'];
    rect(x, y - 19, w, 22, '#2c2420');
    for (let i = 0; i < n; i++) {
      const px = x + i * w / n + 2, col = colors[(i + y) % colors.length];
      const b = w / n - 3, h = boxes ? 15 : 9 + i % 4;
      if (!boxes) { rect(px + 1, y - h - 5, 3, 6, col); rect(px + 1, y - h - 5, 3, 1, CREAM); }
      rect(px, y - h, b, h, col); rect(px, y - h + 2, b, h * .4, '#e6d9b8');
      rect(px, y - h, 1, h, '#ffffff40');
    }
    rect(x, y, w, 3, '#926043'); rect(x, y, w, 1, '#d8af7a');
  };
  Object.entries(boards).forEach(([id, bd], i) => {
    const [accent, order, ...menu] = STYLES[id], tab = id === 'tab';
    g.save(); g.translate((i % 2) * 512, Math.floor(i / 2) * 128);
    rect(0, 0, 512, 128, '#42332a'); rect(3, 3, 506, 122, bd.bg);
    rect(9, 9, 494, 110, bd.fg); rect(12, 12, 488, 104, bd.bg);
    if (bd.b) {
      text(bd.a, 256, 33, 33, 420, bd.fg);
      for (const x of [30, 396]) rect(x, 32, 86, 3, bd.fg);
      text(bd.b, 256, 83, 65, 448, bd.fg2, 'Georgia, serif');
    } else {
      text(bd.a, 256, 50, 69, 458, bd.fg);
      text(id === 'kiosk' ? 'CORSO DEI MILLE' : 'PIAZZA GIULIO CESARE', 256, 98, 24, 422, '#443325');
    }
    band(3, 4, 506, 17, '#0000002c', '#00000000');
    g.restore();

    g.save(); g.translate(i * 256, 256);
    // Tiled back wall, shallow shelving and a menu beside the vendor.
    rect(0, 0, 256, 128, tab ? '#214839' : '#b3ad98');
    for (let y = 0; y < 128; y += 9) for (let x = 0; x < 256; x += 12) {
      rect(x, y, 11, 8, tab ? '#39604c' : (x + y) % 5 ? '#e3dac2' : '#d0c7b4');
    }
    rect(0, 0, 256, 16, tab ? '#395845' : '#bbaa90');
    rect(0, 30, 256, 3, accent); rect(0, 70, 256, 4, accent);
    if (!tab) {
      shelf(9, 55, 74, 10, tab); shelf(9, 78, 74, 9, tab);
      rect(172, 37, 72, 42, '#775234'); rect(174, 39, 68, 38, '#21312c');
      menu.forEach((t, j) => text(t, 208, 47 + j * 11, 10, 64, j ? CREAM : '#fbd97b', 'Georgia, serif'));
    }
    band(0, 0, 256, 85, '#171116c0', '#17111600');
    g.translate(0, 128);
    if (tab) {
      // T blade and the two glazed windows.
      rect(0, 0, 82, 76, '#17202b'); rect(12, 11, 58, 11, 'white'); rect(34, 12, 14, 42, 'white');
      text('TABACCHI', 41, 63, 11, 70, 'white');
      rect(84, 0, 98, 76, '#393832');
      for (const y of [24, 47, 70]) shelf(88, y, 89, 8, true);
      band(85, 1, 96, 74, '#77aecc80', '#dae9d930');
      g.beginPath(); g.moveTo(123, 0); g.lineTo(148, 0); g.lineTo(116, 75); g.lineTo(91, 75); g.fillStyle = '#fff3'; g.fill();
      rect(130, 0, 4, 76, '#443225'); rect(185, 0, 71, 76, 'white');
    } else {
      // Painted timber with brass edge mouldings and a dressed central panel.
      band(0, 0, 256, 76, '#392921', '#a3663b');
      for (let x = 0; x < 256; x += 13) {
        rect(x, 0, 2, 76, '#3c241b'); rect(x + 2, 0, 1, 76, '#dbac7555');
      }
      rect(0, 3, 256, 4, '#c2b594'); rect(0, 67, 256, 9, '#44342d');
      g.save(); g.scale(1, id === 'gelato' ? .65 : 1);
      rect(17, 13, 222, 48, '#312420'); rect(19, 14, 218, 44, CREAM); rect(21, 16, 214, 40, accent);
      text(order, 128, 37, 20, 204, CREAM, 'Georgia, serif');
      g.restore();
      band(0, 0, 256, 18, '#1b10107f', '#1b101000');
    }
    if (id === 'gelato') {
      // The case stretches this 14 px strip across the width of the counter.
      rect(0, 44, 256, 7, '#44342d');
      band(0, 52, 256, 14, '#7298a1', '#d7e7e0');
      for (let j = 0; j < 7; j++) {
        const x = j * 36 + 3;
        rect(x, 54, 34, 9, '#8eadb1'); rect(x + 2, 55, 30, 7, '#b9dadc');
        rect(x + 5, 57, 14, 1, '#f2f6e7'); rect(x + 7, 59, 7, 1, '#ebeee7');
      }
    }
    g.translate(0, 76);
    // Printed canvas valance. Alternating seams used to require 9–12 boxes.
    for (let j = 0; j < 11; j++) {
      const x = Math.floor(256 * j / 11);
      rect(x, 0, 24, 52, j % 2 ? CREAM : accent);
      rect(x, 0, 2, 52, '#00000018'); rect(x + 2, 0, 1, 52, '#ffffff55');
    }
    band(0, 0, 256, 16, '#13101066', '#13101000');
    rect(0, 43, 256, 2, accent); rect(0, 45, 256, 2, CREAM);
    if (tab) { rect(48, 4, 160, 36, accent); text(order, 128, 25, 16, 148, CREAM); }
    g.restore();
  });
}

export function tourAtlas(boards) {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512;
  const draw = g => paint(g, boards);
  draw(cv.getContext('2d'));
  const map = new THREE.CanvasTexture(cv); map.anisotropy = 4; map.colorSpace = THREE.SRGBColorSpace;
  freeCanvas(map, draw);
  const cells = {};
  const uv = (x, y, w, h) => [(x + 1) / cv.width, 1 - (y + h - 1) / cv.height, (x + w - 1) / cv.width, 1 - (y + 1) / cv.height];
  Object.keys(boards).forEach((id, i) => {
    const x = i * 256;
    cells[id] = {
      board: uv((i % 2) * 512, Math.floor(i / 2) * 128, 512, 128),
      wall: uv(x, 256, 256, 128), counter: uv(x, 384, 256, id === 'gelato' ? 50 : 76), glass: uv(x, 436, 256, 14), cloth: uv(x, 460, 256, 52),
      blade: uv(0, 384, 82, 76), window: uv(84, 384, 98, 76), white: uv(208, 410, 20, 20),
    };
  });
  return { cells, body: new THREE.MeshLambertMaterial({ map, vertexColors: true }), sign: new THREE.MeshBasicMaterial({ map, toneMapped: false }) };
}
