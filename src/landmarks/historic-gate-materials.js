import * as THREE from 'three';
import { defMat, noiseDots, paintAshlar, paintFacade, PI, streaks } from '../lmc-kit.js';

function paintGrecFront(g, w, h) {
  const BW = 19, BH = 17, X = (m) => (m + BW / 2) / BW * w, Y = (y) => h - y / BH * h, sx = w / BW, sy = h / BH;
  g.fillStyle = '#d6bc86'; g.fillRect(0, 0, w, h);
  noiseDots(g, w, h, 1500, 3, 411, ['rgba(110,85,50,0.10)', 'rgba(255,245,215,0.10)', 'rgba(90,70,45,0.07)']);
  g.fillStyle = '#b9a173'; g.fillRect(0, Y(1.1), w, 1.1 * sy);                                         // plinth
  g.fillStyle = '#e3cf9b'; g.fillRect(X(-9.5), 0, 0.7 * sx, h); g.fillRect(X(8.8), 0, 0.7 * sx, h);   // corner pilasters
  for (const [y, hh] of [[9.0, 0.3], [11.4, 0.4], [15.9, 0.9]]) { g.fillStyle = '#ead8a9'; g.fillRect(0, Y(y + hh), w, hh * sy); g.fillStyle = 'rgba(40,28,14,0.3)'; g.fillRect(0, Y(y), w, 2); }
  // moulding round the round arch
  g.strokeStyle = '#ead8a9'; g.lineWidth = 0.55 * sx; g.beginPath(); g.moveTo(X(-3.15), Y(0)); g.lineTo(X(-3.15), Y(3.6)); g.arc(X(0), Y(3.6), 3.15 * sx, PI, 0); g.lineTo(X(3.15), Y(0)); g.stroke();
  const point = (cx, y0, y1, ww, col) => {
    const l = cx - ww / 2, r = cx + ww / 2, tp = y1;
    g.fillStyle = '#ead8a9'; g.beginPath(); g.moveTo(X(l - 0.18), Y(y0)); g.lineTo(X(l - 0.18), Y(tp - ww * 0.55)); g.quadraticCurveTo(X(l - 0.18), Y(tp - ww * 0.1), X(cx), Y(tp + ww * 0.55)); g.quadraticCurveTo(X(r + 0.18), Y(tp - ww * 0.1), X(r + 0.18), Y(tp - ww * 0.55)); g.lineTo(X(r + 0.18), Y(y0)); g.fill();
    g.fillStyle = col; g.beginPath(); g.moveTo(X(l), Y(y0)); g.lineTo(X(l), Y(tp - ww * 0.5)); g.quadraticCurveTo(X(l), Y(tp - ww * 0.1), X(cx), Y(tp + ww * 0.45)); g.quadraticCurveTo(X(r), Y(tp - ww * 0.1), X(r), Y(tp - ww * 0.5)); g.lineTo(X(r), Y(y0)); g.fill();
  };
  point(-5.9, 7.4, 9.0, 1.3, '#b8283a'); point(5.9, 7.4, 9.0, 1.3, '#b8283a'); point(0, 7.4, 9.0, 1.3, '#3d7a56');   // the three coloured panes over the arch
  for (const [cx, n] of [[-5.3, 3], [0, 5], [5.3, 3]]) for (let i = 0; i < n; i++) point(cx + (i - (n - 1) / 2) * 1.15, 12.2, 14.2, 0.8, '#2f3640');   // top-storey lights
  streaks(g, w, h, 30, 412, 0.14, 140, '60,45,25');
  const gb = g.createLinearGradient(0, h, 0, h - 3 * sy); gb.addColorStop(0, 'rgba(25,20,14,0.3)'); gb.addColorStop(1, 'rgba(25,20,14,0)'); g.fillStyle = gb; g.fillRect(0, h - 3 * sy, w, 3 * sy);
}
export function prepareHistoricGateMaterials() {
  const BW = 19, Hc = 17, Hw = 12.2;
  defMat('grFront', 512, 512, [BW, Hc], paintGrecFront);
  defMat('grWing', 256, 256, [4.4, Hw], (g, w, h) => paintFacade(g, w, h, 4.4, Hw, { base: '#d9c18e', trim: '#ecdcb0', glass: '#2d2a28', seed: 421, plinth: { h: 1.0, c: '#bda677' }, grime: 1,
    bands: [{ y: 4.4, h: 0.25, c: '#ead8a9' }, { y: 8.0, h: 0.25, c: '#ead8a9' }, { y: 11.3, h: 0.7, c: '#ead8a9' }],
    rows: [{ y0: 1.5, y1: 3.7, xs: [2.2], w: 1.0, kind: 'rect', fr: 0.12 }, { y0: 5.2, y1: 7.5, xs: [2.2], w: 1.0, kind: 'rect', shut: 'open', fr: 0.12 }, { y0: 8.8, y1: 10.9, xs: [2.2], w: 0.9, kind: 'rect', shut: 'open', fr: 0.1 }], shut: '#556a56' }));
  defMat('grVault', 128, 128, [3.3, 3.3], (g, w, h) => paintAshlar(g, w, h, 3.3, 3.3, 0.5, 1.1, '#9a8c70', '#5c5240', 413, 2, 0.1), { side: THREE.DoubleSide });
}
