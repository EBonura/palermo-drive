import { defMat, initShared, noiseDots, PI, streaks } from '../lmc-kit.js';

export function prepareHarbourMaterials() {
  initShared();
  defMat('mdlStone', 128, 128, [4, 4], (g, w, h) => {
    g.fillStyle = '#c8ab82'; g.fillRect(0, 0, w, h);
    noiseDots(g, w, h, 900, 3.2, 901, ['rgba(120,92,60,0.22)', 'rgba(236,214,172,0.28)', 'rgba(90,70,48,0.16)']);
    g.strokeStyle = 'rgba(100,78,52,0.28)'; g.lineWidth = 1.2; for (let y = 6; y < h; y += 13) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + 1); g.stroke(); }
  });
  defMat('mnHull', 0, 0, [1, 1], null, { roughness: 0.7 });
  defMat('mnTerra', 64, 64, [1, 1], (g, w, h) => { g.fillStyle = '#b8643f'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 80, 2, 902, ['rgba(80,40,20,0.2)', 'rgba(240,190,150,0.2)']); });
}

export function prepareSeafrontMaterials() {
  prepareHarbourMaterials();
  defMat('mqWall', 128, 128, [4, 4], (g, w, h) => { g.fillStyle = '#f2ead8'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 500, 2.5, 961, ['rgba(130,100,70,0.1)', 'rgba(255,255,255,0.12)']); });
  defMat('mqFacade', 192, 576, [3, 9.4], (g, w, h) => {   // one 3 m bay, 9.4 m high: shop arch, a shuttered balcony window, a smaller window under the cornice (near white: the vertex colour is the house's plaster)
    const sx = w / 3, sy = h / 9.4, X = (s) => s * sx, Y = (y) => h - y * sy;
    g.fillStyle = '#fbf7ee'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 300, 2, 962, ['rgba(120,90,60,0.08)', 'rgba(255,255,255,0.1)']);
    g.fillStyle = 'rgba(70,55,40,0.28)'; g.fillRect(0, Y(0.9), w, 0.9 * sy);                                                     // the plinth
    g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(X(0.45), Y(0.1)); g.lineTo(X(0.45), Y(2.3)); g.arc(X(1.5), Y(2.3), 1.05 * sx, PI, 0); g.lineTo(X(2.55), Y(0.1)); g.fill();   // the arch of the shop front
    g.fillStyle = '#26333d'; g.beginPath(); g.moveTo(X(0.62), Y(0.1)); g.lineTo(X(0.62), Y(2.3)); g.arc(X(1.5), Y(2.3), 0.88 * sx, PI, 0); g.lineTo(X(2.38), Y(0.1)); g.fill();
    g.fillStyle = 'rgba(200,215,225,0.25)'; g.fillRect(X(0.62), Y(2.8), 1.76 * sx, 1.4 * sy);
    g.fillStyle = 'rgba(255,255,255,0.7)'; g.fillRect(0, Y(3.55), w, 0.22 * sy);                                                    // the string course
    g.fillStyle = '#ffffff'; g.fillRect(X(0.78), Y(6.55), 1.44 * sx, 2.5 * sy); g.fillStyle = '#4d6b4a'; g.fillRect(X(0.9), Y(6.4), 0.57 * sx, 2.2 * sy); g.fillRect(X(1.53), Y(6.4), 0.57 * sx, 2.2 * sy);   // the shuttered window with its frame
    g.fillStyle = 'rgba(20,20,20,0.25)'; for (let y = 4.2; y < 6.4; y += 0.16) { g.fillRect(X(0.9), Y(y + 3.9 - 0.0) + 0, 0.57 * sx, 1); g.fillRect(X(1.53), Y(y + 3.9), 0.57 * sx, 1); }
    g.fillStyle = '#2a2a2e'; g.fillRect(X(0.6), Y(4.75), 1.8 * sx, 0.1 * sy); for (let k = 0; k <= 9; k++) g.fillRect(X(0.6 + k * 0.2), Y(4.75), 1.5, 0.75 * sy);   // the balcony rail
    g.fillStyle = '#ffffff'; g.fillRect(X(0.92), Y(8.85), 1.16 * sx, 1.55 * sy); g.fillStyle = '#34414d'; g.fillRect(X(1.0), Y(8.75), 1.0 * sx, 1.35 * sy);   // the attic window
    g.fillStyle = 'rgba(255,255,255,0.75)'; g.fillRect(0, Y(9.4), w, 0.4 * sy); g.fillStyle = 'rgba(60,40,20,0.35)'; g.fillRect(0, Y(9.0), w, 0.08 * sy);
    streaks(g, w, h, 6, 963, 0.14, 120);
  });
  defMat('hoWall', 192, 416, [6, 13], (g, w, h) => {   // the hotel: white plaster, a glazed ground floor and three floors of blue balcony fronts
    const sx = w / 6, sy = h / 13, X = (s) => s * sx, Y = (y) => h - y * sy;
    g.fillStyle = '#f4f2ec'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 300, 2, 971, ['rgba(120,110,90,0.08)', 'rgba(255,255,255,0.12)']);
    g.fillStyle = '#2b3b4a'; g.fillRect(X(0.4), Y(3.0), 5.2 * sx, 2.6 * sy); g.fillStyle = 'rgba(200,225,240,0.25)'; g.fillRect(X(0.4), Y(3.0), 5.2 * sx, 1.0 * sy);  // the glazed ground floor
    g.fillStyle = '#e9e5da'; g.fillRect(0, Y(3.35), w, 0.3 * sy);
    for (let f = 0; f < 3; f++) {
      const y0 = 3.7 + f * 3.0;
      g.fillStyle = '#ffffff'; g.fillRect(0, Y(y0 + 0.12), w, 0.22 * sy);                                                            // the slab edge
      g.fillStyle = '#2f73c4'; g.fillRect(X(0.0), Y(y0 + 1.15), w, 1.0 * sy); g.fillStyle = 'rgba(255,255,255,0.35)'; for (let k = 0; k < 12; k++) g.fillRect(X(k * 0.5 + 0.22), Y(y0 + 1.15), 1.5, 1.0 * sy);   // the blue balustrade
      g.fillStyle = '#25323d'; g.fillRect(X(0.45), Y(y0 + 2.75), 1.7 * sx, 1.6 * sy); g.fillRect(X(3.45), Y(y0 + 2.75), 1.7 * sx, 1.6 * sy);   // sliding doors
      g.fillStyle = 'rgba(190,210,225,0.3)'; g.fillRect(X(0.45), Y(y0 + 2.75), 0.85 * sx, 1.6 * sy); g.fillRect(X(3.45), Y(y0 + 2.75), 0.85 * sx, 1.6 * sy);
    }
    g.fillStyle = '#e4e0d4'; g.fillRect(0, Y(13.0), w, 0.5 * sy);
    streaks(g, w, h, 8, 972, 0.12, 120);
  });
}
