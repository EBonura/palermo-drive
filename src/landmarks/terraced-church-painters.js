import { PI, noiseDots, streaks } from '../lmc-kit.js';

// Atlas resources for themed facades and the terrace balustrade.
function tools(g, w, h, FW, FH) {
  const sx = w / FW, sy = h / FH, X = x => (x + FW / 2) * sx, Y = y => h - y * sy;
  return {
    X, Y, sx, sy,
    R: (x0, y0, x1, y1, c) => { g.fillStyle = c; g.fillRect(X(x0), Y(y1), (x1 - x0) * sx, (y1 - y0) * sy); },
    arch: (x, y0, y1, ww, c) => { const r = ww / 2; g.fillStyle = c; g.beginPath(); g.moveTo(X(x - r), Y(y0)); g.lineTo(X(x - r), Y(y1 - r)); g.arc(X(x), Y(y1 - r), r * sx, PI, 0); g.lineTo(X(x + r), Y(y0)); g.fill(); },
    point: (x, y0, y1, ww, c) => { const r = ww / 2; g.fillStyle = c; g.beginPath(); g.moveTo(X(x - r), Y(y0)); g.lineTo(X(x - r), Y(y1 - r * 1.4)); g.quadraticCurveTo(X(x - r), Y(y1 - r * 0.6), X(x), Y(y1)); g.quadraticCurveTo(X(x + r), Y(y1 - r * 0.6), X(x + r), Y(y1 - r * 1.4)); g.lineTo(X(x + r), Y(y0)); g.fill(); },
    tri: (x0, x1, y, hh, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(X(x0), Y(y)); g.lineTo(X((x0 + x1) / 2), Y(y + hh)); g.lineTo(X(x1), Y(y)); g.fill(); },
    circ: (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(X(x), Y(y), r * sx, 0, 2 * PI); g.fill(); },
  };
}
// a side bay of 4.5 m (the sides of the body and of the nave): plaster, a pilaster half at each edge, an arched window high up, a cornice
export function paintPilasteredWall(g, w, h, hm, win, seed, C) {
  const sx = w / 4.5, sy = h / hm, X = x => x * sx, Y = y => h - y * sy;
  const R = (x0, y0, x1, y1, c) => { g.fillStyle = c; g.fillRect(X(x0), Y(y1), (x1 - x0) * sx, (y1 - y0) * sy); };
  const arch = (x, y0, y1, ww, c) => { const r = ww / 2; g.fillStyle = c; g.beginPath(); g.moveTo(X(x - r), Y(y0)); g.lineTo(X(x - r), Y(y1 - r)); g.arc(X(x), Y(y1 - r), r * sx, PI, 0); g.lineTo(X(x + r), Y(y0)); g.fill(); };
  g.fillStyle = C.base; g.fillRect(0, 0, w, h);
  noiseDots(g, w, h, w * h / 70, 2, seed, ['rgba(150,110,60,0.09)', 'rgba(255,245,215,0.08)']);
  R(0, 0, 0.5, hm, C.trim); R(4.0, 0, 4.5, hm, C.trim);
  if (win) { arch(2.25, hm - 5.4, hm - 1.3, 1.7, C.trim); arch(2.25, hm - 5.15, hm - 1.55, 1.2, '#2b3540'); }
  else { R(0, 0, 4.5, 1.0, '#a98259'); arch(2.25, 4.6, 8.0, 1.4, C.trim); arch(2.25, 4.8, 7.8, 1.0, '#2b3540'); }
  R(0, hm - 0.7, 4.5, hm, C.highlight); R(0, hm - 1.1, 4.5, hm - 0.7, 'rgba(50,30,15,0.28)');
  streaks(g, w, h, 10, seed + 5, 0.1, 80, '70,50,35');
}
const softShadow = (g, w, h, Y, sy, ys, a) => { for (const y of ys) { const gs = g.createLinearGradient(0, Y(y - 1.4), 0, Y(y - 3.0)); gs.addColorStop(0, `rgba(60,35,15,${a})`); gs.addColorStop(1, 'rgba(60,35,15,0)'); g.fillStyle = gs; g.fillRect(0, Y(y - 1.4), w, 1.4 * sy); } };
const groundShadow = (g, w, h, Y, sy) => { const gb = g.createLinearGradient(0, Y(0), 0, Y(3)); gb.addColorStop(0, 'rgba(40,28,18,0.32)'); gb.addColorStop(1, 'rgba(40,28,18,0)'); g.fillStyle = gb; g.fillRect(0, Y(3), w, 3 * sy); };

const TFW = 29.8, TFH = 21.6, TLOW = 12.4, TUP = 17.0, TNW = 5.7;
const TC = { wall: '#dcb08c', stn: '#d9967a', hi: '#e6b494' };
function paintTol(g, w, h) {
  const { X, Y, sx, sy, R, arch, tri, circ } = tools(g, w, h, TFW, TFH);
  const PEACH = '#e0a583', PEACHH = '#ecbf9f', PEACHD = '#c4876a', PAN = '#cfc1b2', WHITE = '#efe7dc';
  g.fillStyle = PEACH; g.fillRect(0, 0, w, h);
  noiseDots(g, w, h, w * h / 60, 2, 7101, ['rgba(160,100,70,0.08)', 'rgba(255,240,220,0.09)', 'rgba(120,70,50,0.06)']);
  R(-TFW / 2, 0, TFW / 2, 0.9, '#a98259');
  // lower order: panels in the bays, pilasters
  const panel = (x0, x1, y0, y1) => { R(x0 - 0.15, y0 - 0.15, x1 + 0.15, y1 + 0.15, PEACHD); R(x0, y0, x1, y1, PAN); };
  for (const s of [-1, 1]) {
    panel(s * 5.4 - 1.5, s * 5.4 + 1.5, 2.4, 9.0); panel(s * 9.2 - 1.6, s * 9.2 + 1.6, 2.4, 9.0); panel(s * 12.6 - 1.2, s * 12.6 + 1.2, 2.4, 9.0);
    R(s * 4.3 - 0.8, 0.9, s * 4.3 + 0.8, TLOW - 1.7, PEACHH); R(s * 4.3 - 0.8, 0.9, s * 4.3 - 0.65, TLOW - 1.7, 'rgba(255,240,215,0.4)'); R(s * 4.3 + 0.6, 0.9, s * 4.3 + 0.8, TLOW - 1.7, 'rgba(70,35,20,0.3)');
    R(s * 4.3 - 1.05, TLOW - 2.5, s * 4.3 + 1.05, TLOW - 1.7, '#c98d6b'); R(s * 4.3 - 0.95, TLOW - 1.7, s * 4.3 + 0.95, TLOW - 1.45, PEACHH);
    R(s * 14.3 - 0.8, 0.9, s * 14.3 + 0.8, TLOW - 1.7, PEACHH);
  }
  R(-TFW / 2, TLOW - 1.7, TFW / 2, TLOW, PEACHH); R(-TFW / 2, TLOW - 1.7, TFW / 2, TLOW - 1.5, 'rgba(70,35,20,0.4)'); R(-TFW / 2, TLOW - 1.1, TFW / 2, TLOW - 0.5, '#d7a283'); R(-TFW / 2, TLOW - 0.4, TFW / 2, TLOW, PEACHH);
  for (let x = -TFW / 2; x < TFW / 2; x += 0.7) R(x, TLOW - 0.55, x + 0.3, TLOW - 0.3, 'rgba(90,50,30,0.35)');
  // the portal: a stone surround, the dark door, a pediment broken for the statue niche
  R(-2.1, 0.9, 2.1, 6.4, '#d8d3c8'); R(-1.75, 0.9, 1.75, 6.0, '#3a2a20'); R(-0.04, 0.9, 0.04, 6.0, '#241810');
  for (let y = 1.5; y < 5.8; y += 1.4) { R(-1.65, y, -0.1, y + 1.2, 'rgba(0,0,0,0.12)'); R(0.1, y, 1.65, y + 1.2, 'rgba(0,0,0,0.12)'); }
  tri(-3.4, -0.2, 6.4, 1.0, '#c98d6b'); tri(0.2, 3.4, 6.4, 1.0, '#c98d6b'); R(-3.4, 6.3, 3.4, 6.55, '#c98d6b'); R(-0.5, 7.0, 0.5, 7.2, PEACHH);
  arch(0, 7.2, 10.1, 1.8, PEACHH); arch(0, 7.4, 9.9, 1.4, '#9a8672'); R(-0.3, 7.5, 0.3, 9.1, '#e8e2d2'); circ(0, 9.3, 0.3, '#e8e2d2');
  R(-4.0, 10.1, 4.0, 10.45, PEACHH);
  // the attic: two pilasters with the scrolls below, white panels, the arched window with its fan, pediment
  R(-TNW, TLOW, TNW, TUP, PEACH); R(-TNW - 0.1, TLOW, -TNW + 1.0, TUP, PEACHH); R(TNW - 1.0, TLOW, TNW + 0.1, TUP, PEACHH);
  for (const s of [-1, 1]) {
    R(s * 3.6 - 1.2, 13.8, s * 3.6 + 1.2, 16.2, '#e8dfd2'); R(s * 3.6 - 1.2, 13.8, s * 3.6 - 1.05, 16.2, PEACHD); R(s * 3.6 + 1.05, 13.8, s * 3.6 + 1.2, 16.2, PEACHD);
    g.fillStyle = PEACHH; g.beginPath(); g.moveTo(X(s * TNW), Y(TLOW)); g.bezierCurveTo(X(s * (TNW + 1.4)), Y(TLOW), X(s * (TNW + 2.6)), Y(TLOW), X(s * (TNW + 2.6)), Y(TLOW + 0.9)); g.lineTo(X(s * (TNW + 2.6)), Y(TLOW + 1.9)); g.lineTo(X(s * TNW), Y(TLOW + 1.9)); g.fill();
    R(s * (TNW + 1.6) - 0.9, TLOW + 0.3, s * (TNW + 1.6) + 0.9, TLOW + 1.6, '#e8b08e'); R(s * (TNW + 1.6) - 0.55, TLOW + 0.6, s * (TNW + 1.6) + 0.55, TLOW + 1.3, PEACHD);
  }
  R(-1.9, 13.6, 1.9, 14.0, PEACHH); R(-1.7, 14.0, 1.7, 17.9, PEACHD); arch(0, 14.0, 17.9, 3.4, PEACHD);
  R(-1.3, 14.3, 1.3, 16.6, '#2e2a2a'); arch(0, 14.3, 17.6, 2.6, '#2e2a2a'); R(-0.04, 14.3, 0.04, 17.3, '#6b5438'); for (const y of [15.2, 16.2]) R(-1.3, y, 1.3, y + 0.06, '#6b5438');
  R(-TNW, TUP - 0.9, TNW, TUP + 0.1, PEACHH); R(-TNW - 0.4, TUP + 0.1, TNW + 0.4, TUP + 0.55, PEACHH);
  tri(-TNW - 0.5, TNW + 0.5, TUP + 0.55, 3.0, PEACHH); tri(-TNW + 0.4, TNW - 0.4, TUP + 0.8, 2.5, WHITE); circ(0, 19.6, 0.55, '#d4b99c');
  softShadow(g, w, h, Y, sy, [TLOW, TUP + 0.1], 0.3); streaks(g, w, h, 30, 7102, 0.09, 110, '90,50,35'); groundShadow(g, w, h, Y, sy);
}

const MFW = 28.9, MFH = 21.0, MLOW = 9.6, MUP = 17.0, MANN = 17.6, MCX = -4.2, MSPL = 6.0, MBODY = 15.5;
const MC = { wall: '#d6b98c', stn: '#a98a5a', hi: '#c0a272' };
function paintMat(g, w, h) {
  const { X, Y, sx, sy, R, arch, tri, circ } = tools(g, w, h, MFW, MFH);
  const ST = '#ab8c5c', STH = '#c2a674', STD = '#836a42', WH = '#eee8da', GL = '#26303a';
  g.fillStyle = ST; g.fillRect(0, 0, w, h);
  noiseDots(g, w, h, w * h / 30, 2, 7201, ['rgba(110,80,40,0.16)', 'rgba(235,215,170,0.16)', 'rgba(80,60,30,0.12)']);
  for (let y = 0.7; y < MUP + 1; y += 0.62) R(-MFW / 2, y, MSPL, y + 0.05, 'rgba(70,50,25,0.28)');
  R(-MFW / 2, 0, MFW / 2, 0.8, '#7f6a4a');
  const frame = (x, y0, y1, ww) => { R(x - ww / 2 - 0.35, y0 - 0.2, x + ww / 2 + 0.35, y1 + 0.35, STH); R(x - ww / 2, y0, x + ww / 2, y1, GL); R(x - 0.04, y0, x + 0.04, y1, '#5a4631'); R(x - ww / 2, (y0 + y1) / 2, x + ww / 2, (y0 + y1) / 2 + 0.06, '#5a4631'); };
  // church lower order: white panels, pilasters (stone), windows, doors
  const panelW = (x0, x1, y0, y1) => { R(x0, y0, x1, y1, WH); };
  for (const dx of [-8.6, 0.2]) panelW(MCX + dx - 1.6, MCX + dx + 1.6, 2.2, MLOW - 1.8);
  for (const dx of [-12.4, 4.0]) panelW(MCX + dx - 1.0, MCX + dx + 1.0, 1.0, MLOW - 1.8);
  for (const dx of [-8.6, 0.2]) frame(MCX + dx, 3.2, 6.6, 1.5);
  for (const dx of [-12.6, 4.2]) { R(MCX + dx - 0.9, 0.8, MCX + dx + 0.9, 4.0, STH); R(MCX + dx - 0.65, 0.8, MCX + dx + 0.65, 3.7, '#3a2a20'); }
  // portal with a broken pediment and cherubs
  R(MCX - 2.0, 0.8, MCX + 2.0, 6.6, STH); R(MCX - 1.5, 0.8, MCX + 1.5, 6.1, '#2f241b'); R(MCX - 0.04, 0.8, MCX + 0.04, 6.1, '#1c140e');
  tri(MCX - 3.0, MCX - 0.1, 6.6, 1.0, STH); tri(MCX + 0.1, MCX + 3.0, 6.6, 1.0, STH); R(MCX - 1.0, 7.3, MCX + 1.0, 8.4, '#d6c8a6'); circ(MCX, 7.9, 0.45, '#c2b08a');
  for (const sg of [-1, 1]) for (const x of [2.4, 6.5]) { R(MCX + sg * x - 0.6, 0.8, MCX + sg * x + 0.6, MLOW - 1.7, STH); R(MCX + sg * x - 0.6, 0.8, MCX + sg * x - 0.48, MLOW - 1.7, 'rgba(255,240,200,0.35)'); R(MCX + sg * x + 0.45, 0.8, MCX + sg * x + 0.6, MLOW - 1.7, 'rgba(60,40,20,0.35)'); }
  R(-MFW / 2, 0.8, -MFW / 2 + 0.9, MLOW - 1.7, STH); R(MSPL - 0.9, 0.8, MSPL, MLOW - 1.7, STH);
  R(-MFW / 2, MLOW - 1.7, MSPL, MLOW, STH); R(-MFW / 2, MLOW - 1.7, MSPL, MLOW - 1.5, 'rgba(60,40,20,0.4)'); R(-MFW / 2, MLOW - 1.0, MSPL, MLOW - 0.55, STD);
  for (let x = -MFW / 2; x < MSPL; x += 0.55) R(x, MLOW - 0.55, x + 0.25, MLOW - 0.3, 'rgba(60,40,20,0.4)');
  // upper order: the round window in an oval frame, a window each side, pilasters, white panels, pediment with finials
  for (const dx of [-5.9, 5.9]) panelW(MCX + dx - 1.0, MCX + dx + 1.0, MLOW + 0.7, MUP - 1.0);
  panelW(MCX - 4.2, MCX + 4.2, MLOW + 0.7, MUP - 1.0);
  for (const dx of [-4.4, 4.4]) frame(MCX + dx, MLOW + 2.6, MLOW + 6.0, 1.4);
  circ(MCX, MLOW + 5.2, 2.0, STH); circ(MCX, MLOW + 5.2, 1.65, STD); circ(MCX, MLOW + 5.2, 1.25, '#4a3a2a');
  for (const sg of [-1, 1]) for (const x of [2.4, 6.6]) { R(MCX + sg * x - 0.55, MLOW, MCX + sg * x + 0.55, MUP - 0.9, STH); R(MCX + sg * x - 0.55, MLOW, MCX + sg * x - 0.43, MUP - 0.9, 'rgba(255,240,200,0.35)'); }
  R(-MFW / 2, MLOW, -MFW / 2 + 0.8, MUP, STH); R(MSPL - 0.8, MLOW, MSPL, MUP, STH);
  R(-MFW / 2, MUP - 0.9, MSPL, MUP + 0.15, STH); R(-MFW / 2, MUP - 0.9, MSPL, MUP - 0.75, 'rgba(60,40,20,0.4)');
  tri(-MFW / 2, MSPL, MUP + 0.15, 3.2, STH); tri(-MFW / 2 + 1.5, MSPL - 1.5, MUP + 0.4, 2.3, WH);
  // the annex: pale plaster, two floors of arched windows, quoins, a cornice
  R(MSPL, 0, MFW / 2, MANN, '#e2d6b8'); R(MSPL, 0, MSPL + 0.3, MANN, 'rgba(60,40,20,0.35)');
  noiseDots(g, w, h, w * h / 90, 2, 7202, ['rgba(150,110,60,0.08)']);
  R(MSPL, 0, MFW / 2, 0.8, '#7f6a4a'); R(MSPL + 0.3, 0.8, MSPL + 1.0, MANN, STH); R(MFW / 2 - 0.7, 0.8, MFW / 2, MANN, STH);
  for (const x of [8.4, 12.2]) { arch(x, 1.4, 4.8, 1.5, STH); arch(x, 1.6, 4.6, 1.1, GL); arch(x, 6.2, 9.6, 1.5, STH); arch(x, 6.4, 9.4, 1.1, GL); R(x - 0.8, 11.4, x + 0.8, 14.6, STH); R(x - 0.55, 11.6, x + 0.55, 14.4, GL); R(x - 0.8, 15.3, x + 0.8, 16.6, STH); R(x - 0.5, 15.5, x + 0.5, 16.4, GL); }
  R(MSPL, 10.3, MFW / 2, 10.7, STH); R(MSPL, MANN - 0.6, MFW / 2, MANN, STH); R(MSPL, 5.2, MFW / 2, 5.4, 'rgba(70,50,25,0.3)');
  softShadow(g, w, h, Y, sy, [MLOW, MUP + 0.1], 0.32); streaks(g, w, h, 40, 7203, 0.12, 120, '70,50,35'); groundShadow(g, w, h, Y, sy);
}

const AFW = 18.9, AFH = 13.0, ALOW = 6.5, AUP = 11.4, APAR = 12.6, AN_UP = 3.4, AN_BACK = 2.6;
const AC = { wall: '#c9b08a', stn: '#a98d66', hi: '#d8c298' };
const AN_PORT = [[0, 3.1, 5.1], [-6.2, 2.2, 4.4], [6.2, 2.2, 4.4]];   // [x, width, apex] of the doors
const AN_WIN = [[-5.8, 1.75, 7.0, 9.9], [5.8, 1.75, 7.0, 9.9]];   // [x, width, sill, apex]
function paintAnt(g, w, h) {
  const { X, Y, sx, sy, R, point, circ } = tools(g, w, h, AFW, AFH);
  const ST = '#cdb384', STH = '#dfcaa0', STD = '#8f744d', DOOR = '#5c2e28';
  g.fillStyle = ST; g.fillRect(0, 0, w, h);
  const r = (n) => { const x = Math.sin(n * 12.9898) * 43758.5453; return x - Math.floor(x); };
  // big blocks of sandstone, each its own tone
  for (let y = 0, k = 0; y < AFH; y += 0.62, k++) for (let x = -AFW / 2 - (k % 2) * 0.8, i = 0; x < AFW / 2; x += 1.6, i++) {
    const v = r(k * 31 + i * 7 + 3); R(x, y, x + 1.58, y + 0.6, v < 0.3 ? 'rgba(235,210,160,0.45)' : v < 0.52 ? 'rgba(140,105,65,0.28)' : v < 0.6 ? 'rgba(120,110,95,0.3)' : 'rgba(0,0,0,0)');
    R(x, y, x + 0.04, y + 0.62, 'rgba(80,60,30,0.22)'); R(x, y, x + 1.6, y + 0.04, 'rgba(80,60,30,0.28)');
  }
  noiseDots(g, w, h, w * h / 30, 2, 7301, ['rgba(120,90,50,0.14)', 'rgba(245,230,190,0.14)']);
  // pilaster strips with their long sunk panels
  for (const x of [-8.55, -3.1, 3.1, 8.55]) for (const [a, b] of [[1.2, ALOW - 0.7], [ALOW + 0.5, AUP - 0.55]]) { R(x - 0.6, a - 0.5, x + 0.6, b + 0.4, 'rgba(225,205,160,0.35)'); R(x - 0.36, a, x + 0.36, b, STD); R(x - 0.27, a + 0.08, x + 0.3, b - 0.08, '#d6bf90'); }
  R(-AFW / 2, ALOW - 0.3, AFW / 2, ALOW + 0.2, STH); R(-AFW / 2, ALOW - 0.45, AFW / 2, ALOW - 0.3, 'rgba(60,40,20,0.45)');
  R(-AFW / 2, AUP - 0.35, AFW / 2, AUP + 0.25, STH); R(-AFW / 2, AUP - 0.5, AFW / 2, AUP - 0.35, 'rgba(60,40,20,0.45)');
  for (const x of [-5.8, 0, 5.8]) { R(x - 2.0, AUP + 0.45, x + 2.0, APAR - 0.2, 'rgba(120,90,55,0.22)'); }
  // the portals: three orders of pointed archivolt, colonnettes, a panelled reddish door; tracery over the middle one
  for (const [x, ww, apex] of AN_PORT) {
    point(x, 0, apex + 0.75, ww + 1.2, STH); point(x, 0, apex + 0.5, ww + 0.8, STD); point(x, 0, apex + 0.25, ww + 0.45, '#cbb184'); point(x, 0, apex, ww, '#33201a');
    const dw = ww * 0.72, dh = apex - ww * 0.75;
    R(x - dw / 2, 0, x + dw / 2, dh, DOOR); R(x - 0.035, 0, x + 0.035, dh, '#241210');
    for (let y = 0.35; y < dh - 0.45; y += 0.62) for (const s of [-1, 1]) for (const q of [0.14, 0.34]) { R(x + s * dw * q - 0.12, y, x + s * dw * q + 0.12, y + 0.42, 'rgba(20,6,4,0.35)'); R(x + s * dw * q - 0.07, y + 0.3, x + s * dw * q + 0.07, y + 0.4, 'rgba(255,190,160,0.14)'); }
    R(x - dw / 2 - 0.1, dh, x + dw / 2 + 0.1, dh + 0.18, STH);
    for (const s of [-1, 1]) for (const q of [0.08, 0.3]) { const cx = x + s * (ww / 2 + q); R(cx - 0.07, 0, cx + 0.07, apex - ww * 0.62, '#e2d0a8'); R(cx - 0.12, apex - ww * 0.62 - 0.22, cx + 0.12, apex - ww * 0.62, STD); }
    if (!x) { g.strokeStyle = '#cdb384'; g.lineWidth = Math.max(1, sx * 0.09); for (let i = -3; i <= 3; i++) { g.beginPath(); g.moveTo(X(0), Y(dh + 0.2)); g.quadraticCurveTo(X(i * 0.12), Y(dh + 0.8), X(i * 0.36), Y(apex - 0.35 - Math.abs(i) * 0.2)); g.stroke(); } for (const [cx, cy] of [[-0.55, dh + 0.55], [0.55, dh + 0.55], [0, dh + 1.05]]) { g.beginPath(); g.arc(X(cx), Y(cy), 0.27 * sx, 0, 2 * PI); g.stroke(); } }
  }
  // the rose window and the small statue under it
  circ(0, 8.45, 1.15, STH); circ(0, 8.45, 0.98, STD); circ(0, 8.45, 0.82, '#2e2a28'); g.strokeStyle = '#d2bd92'; g.lineWidth = Math.max(1, sx * 0.07);
  for (let i = 0; i < 12; i++) { const a = i / 12 * 2 * PI; g.beginPath(); g.moveTo(X(0), Y(8.45)); g.lineTo(X(Math.cos(a) * 0.82), Y(8.45 + Math.sin(a) * 0.82)); g.stroke(); g.beginPath(); g.arc(X(Math.cos(a) * 0.6), Y(8.45 + Math.sin(a) * 0.6), 0.17 * sx, 0, 2 * PI); g.stroke(); }
  circ(0, 8.45, 0.2, '#d2bd92');
  for (const [x, ww, sill, apex] of AN_WIN) {
    point(x, sill - 0.1, apex + 0.45, ww + 0.65, STH); point(x, sill, apex + 0.2, ww + 0.25, STD); point(x, sill, apex, ww * 0.84, '#3a241e');
    R(x - 0.04, sill, x + 0.04, apex - 1.0, '#241210'); for (let y = sill + 0.3; y < apex - 1.1; y += 0.3) R(x - ww * 0.36, y, x + ww * 0.36, y + 0.05, 'rgba(150,90,70,0.5)');
    g.strokeStyle = '#d2bd92'; g.lineWidth = Math.max(1, sx * 0.08); for (const [cx, cy, rr] of [[-0.28, apex - 0.85, 0.27], [0.28, apex - 0.85, 0.27], [0, apex - 0.45, 0.2]]) { g.beginPath(); g.arc(X(x + cx), Y(cy), rr * sx, 0, 2 * PI); g.stroke(); }
    for (const s of [-1, 1]) R(x + s * (ww / 2 + 0.12) - 0.07, sill, x + s * (ww / 2 + 0.12) + 0.07, apex - 0.95, '#e2d0a8');
  }
  softShadow(g, w, h, Y, sy, [ALOW + 0.1, AUP + 0.1], 0.25); streaks(g, w, h, 26, 7302, 0.1, 100, '70,50,35'); groundShadow(g, w, h, Y, sy);
}
// the flank: tan plaster, a tall pointed window with its hood in each bay, a drain pipe, the cornice
function paintAnSide(g, w, h) {
  const H = AN_UP + AUP, sx = w / 4.5, sy = h / H, X = x => x * sx, Y = y => h - y * sy;
  const R = (x0, y0, x1, y1, c) => { g.fillStyle = c; g.fillRect(X(x0), Y(y1), (x1 - x0) * sx, (y1 - y0) * sy); };
  const arch = (x, y0, y1, ww, c) => { const r = ww / 2; g.fillStyle = c; g.beginPath(); g.moveTo(X(x - r), Y(y0)); g.lineTo(X(x - r), Y(y1 - r)); g.arc(X(x), Y(y1 - r), r * sx, PI, 0); g.lineTo(X(x + r), Y(y0)); g.fill(); };
  g.fillStyle = '#bd9a70'; g.fillRect(0, 0, w, h);
  noiseDots(g, w, h, w * h / 55, 2.5, 7331, ['rgba(130,85,45,0.14)', 'rgba(240,215,170,0.12)', 'rgba(90,80,70,0.1)']);
  arch(2.25, AN_UP + 4.6, AN_UP + 9.5, 1.75, '#a58a66'); arch(2.25, AN_UP + 4.75, AN_UP + 9.3, 1.35, '#cdb388'); arch(2.25, AN_UP + 4.9, AN_UP + 8.9, 0.85, '#2c2a28');
  R(1.2, AN_UP + 4.35, 3.3, AN_UP + 4.6, '#8f7658');
  R(0.3, 0, 0.46, H - 0.9, '#4e4338');
  R(0, H - 0.55, 4.5, H, '#d3bd94'); R(0, H - 0.8, 4.5, H - 0.55, 'rgba(50,30,15,0.35)');
  R(0, 0, 4.5, AN_UP - 0.2, 'rgba(120,105,90,0.55)'); for (let y = 0.4; y < AN_UP - 0.2; y += 0.5) R(0, y, 4.5, y + 0.05, 'rgba(60,45,30,0.4)');
  streaks(g, w, h, 12, 7332, 0.13, 100, '70,50,35');
}

const VFW = 27.5, VFH = 12.4, VEAVE = 11.2, VPX = 0.0;
const VC = { wall: '#dba98f', stn: '#e4c4a8', hi: '#ead2b8' };
function paintVal(g, w, h) {
  const { X, Y, sx, sy, R, arch, circ } = tools(g, w, h, VFW, VFH);
  const PINK = '#dca88e', CREAM = '#eadcc0', GREY = '#9c9c98', GREYH = '#b6b6b0', GL = '#3a342f';
  g.fillStyle = PINK; g.fillRect(0, 0, w, h);
  noiseDots(g, w, h, w * h / 55, 2, 7401, ['rgba(150,90,60,0.09)', 'rgba(255,235,215,0.1)', 'rgba(120,70,50,0.07)']);
  for (let i = 0; i < 5; i++) { const cx = X(-12 + i * 5.5), cy = Y(3 + (i % 3) * 3), gr = g.createRadialGradient(cx, cy, 0, cx, cy, 4 * sx); gr.addColorStop(0, 'rgba(150,100,70,0.16)'); gr.addColorStop(1, 'rgba(150,100,70,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
  R(-VFW / 2, 0, VFW / 2, 0.9, '#9c7a62');
  // thin vertical drain pipe lines, the cornice
  R(-VFW / 2, VEAVE - 0.8, VFW / 2, VEAVE + 0.1, '#e9c9b0'); R(-VFW / 2, VEAVE - 0.8, VFW / 2, VEAVE - 0.68, 'rgba(70,40,25,0.4)');
  // the two arched windows high up (shuttered), one over the portal
  for (const x of [-9.6, 0.4]) { arch(x, 6.7, 10.0, 2.1, CREAM); arch(x, 6.85, 9.85, 1.7, '#7a5a40'); for (let k = -3; k <= 3; k++) R(x + k * 0.22 - 0.02, 6.9, x + k * 0.22 + 0.02, 9.6, 'rgba(40,25,15,0.5)'); }
  // the portal: a grey stone surround with two pilasters, scrolls and a shield above
  R(-1.1 + VPX - 1.0, 0.9, 1.1 + VPX + 1.0, 5.6, GREYH);
  const px = VPX + 0.4;
  R(px - 2.2, 0.9, px + 2.2, 5.6, GREYH); R(px - 1.55, 0.9, px + 1.55, 5.0, '#5a3a24'); arch(px, 3.6, 5.2, 3.1, '#5a3a24'); R(px - 0.04, 0.9, px + 0.04, 5.0, '#2a1810');
  for (let y = 1.3; y < 4.8; y += 0.95) { R(px - 1.45, y, px - 0.1, y + 0.8, 'rgba(0,0,0,0.12)'); R(px + 0.1, y, px + 1.45, y + 0.8, 'rgba(0,0,0,0.12)'); }
  R(px - 2.4, 5.6, px + 2.4, 6.1, GREY); R(px - 0.9, 6.1, px + 0.9, 7.3, '#d8cfb8'); circ(px, 7.8, 0.75, '#d8cfb8'); circ(px - 1.9, 6.9, 0.5, GREYH); circ(px + 1.9, 6.9, 0.5, GREYH);
  // the cream corner block on the right with painted red pilasters
  R(8.4, 0, VFW / 2, VEAVE + 0.1, CREAM); R(8.4, 0, 8.55, VEAVE, 'rgba(90,50,30,0.35)'); R(8.4, 0, VFW / 2, 0.9, '#a98f74');
  for (const x of [9.6, 12.0]) R(x - 0.3, 1.0, x + 0.3, VEAVE - 1.0, '#c9604e');
  R(8.9, 4.6, 11.4, 8.4, '#d6a28e'); R(9.1, 4.8, 11.2, 8.2, '#c9604e'); circ(10.15, 6.5, 0.7, '#e8c9a0');
  R(12.6, 1.0, 13.7, 5.8, '#3a2a20'); R(12.4, 5.8, 13.9, 6.1, GREYH);
  softShadow(g, w, h, Y, sy, [VEAVE + 0.1], 0.25); streaks(g, w, h, 30, 7402, 0.09, 100, '90,55,40'); groundShadow(g, w, h, Y, sy);
}

export const pilasteredFacadePainters = Object.freeze({
  'san-nicolo-tolentino': paintTol, 'san-mattia-crociferi': paintMat,
  'sant-antonio-abate': paintAnt, 'santa-maria-valverde': paintVal,
});
export { paintAnSide };

export function paintAntonioRail(g, w, h) {
    g.clearRect(0, 0, w, h); g.fillStyle = '#d9cfba'; g.fillRect(0, 0, w, 9); g.fillRect(0, h - 10, w, 10); g.fillRect(0, 0, 11, h); g.fillRect(w - 3, 0, 3, h);
    g.strokeStyle = '#c3b69c'; g.lineWidth = 3.2; g.beginPath();
    for (const x of [11, 36]) { g.moveTo(x, 9); g.lineTo(x + 25, h - 10); g.moveTo(x + 25, 9); g.lineTo(x, h - 10); g.moveTo(x + 12.5, 9); g.lineTo(x + 12.5, h - 10); }
    g.moveTo(11, 31.5); g.lineTo(w, 31.5); g.stroke();
  }
