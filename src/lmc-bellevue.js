// City landmarks, Sferracavallo: the hotel on the cliff above the Baia del Corallo (Barcarello), at the bend where Via Plauto ends. No name, sign or logo is drawn, by choice.
// Footprints from OSM: main block w285426310 (building=hotel, the rounded end faces the road bend), the row of rooms by the pool w285429928 and its end room w285440716, the pool w687548358.
// References, proportions only, nothing stored: an old aerial postcard of the hotel and the cove (a white block of four storeys, the top one a row of arched openings, of arched openings and a rounded end towards the bend,
// a long wing behind it), recent guest photos of the pool terrace (cream walls, green shutters, small balconies with white rails; a row of single storey rooms with arched windows and red tile roofs
// beside the pool; a stone arch on piers at the corner of the pool; railings along the cliff side). Not verified: the exact floor count of every part, the shutter colour on the sea side.
import { PI, defMat, begin, end, box, bx, cyl, prism, pyramid, archBay, rail, frame, obb, groundRange, pairsOf, initShared, noiseDots, streaks } from './lmc-kit.js';

const MAIN = pairsOf([-8130.8, -9451.8, -8121.5, -9445.0, -8119.8, -9443.2, -8118.8, -9441.7, -8118.3, -9439.9, -8118.0, -9438.6, -8116.7, -9428.4, -8127.3, -9427.5, -8126.7, -9425.3, -8138.5, -9420.8, -8142.0, -9431.7, -8130.0, -9437.0, -8135.6, -9441.3, -8138.3, -9440.7, -8153.7, -9449.0, -8147.3, -9460.9]);
const WING = pairsOf([-8195.1, -9415.0, -8194.9, -9414.2, -8188.8, -9416.1, -8188.5, -9415.4, -8182.2, -9417.3, -8181.7, -9415.9, -8175.9, -9417.7, -8173.4, -9409.2, -8176.0, -9408.3, -8180.8, -9406.8, -8180.9, -9407.6, -8186.0, -9406.0, -8186.3, -9406.7, -8192.1, -9405.0, -8192.2, -9405.5, -8198.4, -9403.6, -8199.7, -9407.8, -8201.3, -9413.1]);
const ANNEX = pairsOf([-8169.7, -9419.7, -8166.8, -9410.4, -8173.1, -9408.5, -8173.4, -9409.2, -8175.9, -9417.7]);
const POOL = pairsOf([-8170.3, -9434.1, -8175.8, -9424.2, -8174.7, -9422.4, -8160.3, -9426.0, -8161.0, -9427.6]);
const H = 12.9, ROOM_H = 3.4;

function defBvMats() {
  initShared();
  defMat('bvWall', 224, 826, [3.5, H], (g, w, h) => {   // one 3.5 m bay, full height: glazed ground floor, two floors of shuttered windows with small balconies, the top floor of arches, the parapet
    const sx = w / 3.5, sy = h / H, X = (s) => s * sx, Y = (y) => h - y * sy;
    g.fillStyle = '#f6f1e4'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 900, 2, 1301, ['rgba(120,100,70,0.08)', 'rgba(255,255,255,0.12)']);
    g.fillStyle = 'rgba(80,70,55,0.25)'; g.fillRect(0, Y(0.6), w, 0.6 * sy);                                                         // the plinth
    g.fillStyle = '#ffffff'; g.fillRect(X(0.45), Y(2.75), 2.6 * sx, 2.35 * sy); g.fillStyle = '#2a3640'; g.fillRect(X(0.6), Y(2.6), 2.3 * sx, 2.2 * sy);   // ground floor glazing
    g.fillStyle = 'rgba(200,220,235,0.3)'; g.fillRect(X(0.6), Y(2.6), 1.1 * sx, 2.2 * sy);
    g.fillStyle = '#ece4d0'; g.fillRect(0, Y(3.5), w, 0.25 * sy);
    for (let f = 0; f < 2; f++) {
      const y0 = 3.5 + f * 3.1;
      g.fillStyle = '#ffffff'; g.fillRect(0, Y(y0 + 0.15), w, 0.18 * sy);                                                            // slab edge
      g.fillStyle = '#ffffff'; g.fillRect(X(0.95), Y(y0 + 2.55), 1.6 * sx, 2.25 * sy);                                                  // window frame
      g.fillStyle = '#2b3a33'; g.fillRect(X(1.05), Y(y0 + 2.45), 1.4 * sx, 2.1 * sy);
      g.fillStyle = '#4f7a52'; g.fillRect(X(0.55), Y(y0 + 2.45), 0.5 * sx, 2.1 * sy); g.fillRect(X(2.45), Y(y0 + 2.45), 0.5 * sx, 2.1 * sy);   // green shutters folded back
      g.fillStyle = 'rgba(20,30,20,0.35)'; for (let y = y0 + 0.5; y < y0 + 2.4; y += 0.14) { g.fillRect(X(0.55), Y(y), 0.5 * sx, 1); g.fillRect(X(2.45), Y(y), 0.5 * sx, 1); }
      g.fillStyle = '#efe9da'; g.fillRect(X(0.75), Y(y0 + 0.5), 2.0 * sx, 0.18 * sy);                                                   // balcony slab
      g.fillStyle = '#ffffff'; g.fillRect(X(0.75), Y(y0 + 1.45), 2.0 * sx, 0.08 * sy); for (let k = 0; k <= 10; k++) g.fillRect(X(0.75 + k * 0.2), Y(y0 + 1.45), 2, 0.95 * sy);   // white rail
    }
    const yl = 9.7;   // the top floor: arched openings between square piers
    g.fillStyle = '#ffffff'; g.fillRect(0, Y(yl + 0.15), w, 0.2 * sy);
    g.fillStyle = '#26323a'; g.beginPath(); g.moveTo(X(0.55), Y(yl + 0.3)); g.lineTo(X(0.55), Y(yl + 1.6)); g.arc(X(1.75), Y(yl + 1.6), 1.2 * sx, PI, 0); g.lineTo(X(2.95), Y(yl + 0.3)); g.fill();
    g.fillStyle = 'rgba(190,210,225,0.25)'; g.fillRect(X(0.55), Y(yl + 1.9), 2.4 * sx, 0.9 * sy);
    g.fillStyle = '#ffffff'; g.fillRect(X(0.55), Y(yl + 1.25), 2.4 * sx, 0.07 * sy); for (let k = 0; k <= 12; k++) g.fillRect(X(0.55 + k * 0.2), Y(yl + 1.25), 2, 0.95 * sy);
    g.fillStyle = '#ebe3cf'; g.fillRect(0, Y(H), w, 0.3 * sy); g.fillStyle = 'rgba(60,45,30,0.3)'; g.fillRect(0, Y(H - 0.3), w, 0.06 * sy);
    streaks(g, w, h, 8, 1302, 0.1, 140);
  });
  defMat('bvRoom', 192, 204, [3.2, ROOM_H], (g, w, h) => {   // one 3.2 m bay of the pool rooms: an arched French window with green shutters
    const sx = w / 3.2, sy = h / ROOM_H, X = (s) => s * sx, Y = (y) => h - y * sy;
    g.fillStyle = '#f1e6c8'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 300, 2, 1311, ['rgba(120,100,70,0.08)', 'rgba(255,255,255,0.12)']);
    g.fillStyle = 'rgba(80,70,55,0.22)'; g.fillRect(0, Y(0.4), w, 0.4 * sy);
    g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(X(0.95), Y(0.05)); g.lineTo(X(0.95), Y(2.15)); g.arc(X(1.6), Y(2.15), 0.65 * sx, PI, 0); g.lineTo(X(2.25), Y(0.05)); g.fill();
    g.fillStyle = '#2b3a33'; g.beginPath(); g.moveTo(X(1.05), Y(0.05)); g.lineTo(X(1.05), Y(2.15)); g.arc(X(1.6), Y(2.15), 0.55 * sx, PI, 0); g.lineTo(X(2.15), Y(0.05)); g.fill();
    g.fillStyle = '#4f7a52'; g.fillRect(X(0.5), Y(2.3), 0.45 * sx, 2.25 * sy); g.fillRect(X(2.25), Y(2.3), 0.45 * sx, 2.25 * sy);
    g.fillStyle = '#e8dcbc'; g.fillRect(0, Y(ROOM_H), w, 0.25 * sy);
    streaks(g, w, h, 4, 1312, 0.08, 60);
  });
  defMat('bvStone', 128, 128, [2.4, 2.4], (g, w, h) => { g.fillStyle = '#cdb48c'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 900, 3, 1321, ['rgba(110,80,50,0.18)', 'rgba(240,225,195,0.2)']); g.fillStyle = 'rgba(90,70,45,0.3)'; for (let y = 0; y < h; y += 21) g.fillRect(0, y, w, 2); for (let y = 0; y < h; y += 42) for (let x = (y / 42) % 2 ? 0 : 32; x < w; x += 64) g.fillRect(x, y, 2, 21); });
}
// the rooms' red tile roofs: one hip roof per room along the long side of the footprint
function hipRow(pts, gy, n) {
  const ob = obb(pts), ry = Math.atan2(-ob.uz, ob.ux), seg = ob.w / n;
  for (let k = 0; k < n; k++) {
    const t = -ob.w / 2 + seg * (k + 0.5);
    pyramid('tile', seg + 0.5, ob.d + 0.8, 1.6, { p: [ob.cx + ob.ux * t, gy + ROOM_H + 0.12, ob.cz + ob.uz * t], ry, noao: true });
  }
}
function buildBellevue() {
  defBvMats();
  const gm = groundRange(MAIN), gy = gm.lo + (gm.hi - gm.lo) * 0.6 + 0.15;
  begin(gy);
  // the main block: stone footing down to the lowest ground, the walls (texture bands pinned to the floor line), flat roof, cornice
  prism('bvStone', MAIN, gm.lo - 2, gy);
  prism('bvWall', MAIN, gy, gy + H, { uvo: [0, -gy / H] });
  prism('flat', MAIN, gy + H, gy + H + 0.2, { c: '#d9d3c6' });
  for (let i = 0; i < MAIN.length; i++) {
    const A = MAIN[i], B = MAIN[(i + 1) % MAIN.length], dx = B[0] - A[0], dz = B[1] - A[1], l = Math.hypot(dx, dz); if (l < 1.2) continue;
    bx('flat', frame((A[0] + B[0]) / 2, gy + H - 0.1, (A[1] + B[1]) / 2, -dz / l, dx / l), -l / 2 - 0.1, l / 2 + 0.1, 0, 0.9, -0.45, 0.45, { c: '#f4efe2', noao: true });   // the parapet
  }
  bx('flat', frame(-8140, gy + H + 0.2, -9446, 0.47, -0.88), -3, 3, 0, 2.6, -2, 2, { c: '#efe9db' });   // a plant room on the roof
  // the pool rooms and the end room
  for (const [pts, n] of [[WING, 4], [ANNEX, 1]]) {
    const gr = groundRange(pts), y = gr.hi + 0.1;
    prism('bvStone', pts, gr.lo - 1.5, y);
    prism('bvRoom', pts, y, y + ROOM_H, { uvo: [0, -y / ROOM_H] });
    prism('flat', pts, y + ROOM_H, y + ROOM_H + 0.12, { c: '#e7dcc0' });
    hipRow(pts, y, n);
  }
  // the pool terrace: a stone deck round the pool, the water, railings on the cliff side, the stone arch at the corner by the steps
  const po = obb(POOL), pg = groundRange(POOL), dy = pg.hi + 0.15, ry = Math.atan2(-po.uz, po.ux);
  const M = frame(po.cx, dy, po.cz, po.vx, po.vz);   // local x along the pool's length (u), z across it (v)
  bx('bvStone', M, -po.w / 2 - 4, po.w / 2 + 4, pg.lo - dy - 1.2, 0, -po.d / 2 - 4, po.d / 2 + 4, { c: '#fbf6ee' });
  prism('flat', POOL, dy + 0.005, dy + 0.03, { c: '#86c8d4', noao: true });
  for (const [x0, z0, x1, z1] of [[-1, -1, 1, -1], [-1, 1, 1, 1], [-1, -1, -1, 1]]) {   // rails on three sides (the fourth faces the rooms)
    const ax = x0 * (po.w / 2 + 4), az = z0 * (po.d / 2 + 4), bxx = x1 * (po.w / 2 + 4), bz = z1 * (po.d / 2 + 4), len = Math.hypot(bxx - ax, bz - az);
    const mx = (ax + bxx) / 2, mz = (az + bz) / 2, ux = (bxx - ax) / len, uz = (bz - az) / len;
    const wx = po.cx + po.ux * mx + po.vx * mz, wz = po.cz + po.uz * mx + po.vz * mz, dxw = po.ux * ux + po.vx * uz, dzw = po.uz * ux + po.vz * uz;
    rail(frame(wx, dy, wz, dzw, -dxw), len, 1.05, { c: '#f2f2ee' });
  }
  const ax = po.cx + po.ux * (po.w / 2 + 2.5) + po.vx * (po.d / 2 + 2.5), az = po.cz + po.uz * (po.w / 2 + 2.5) + po.vz * (po.d / 2 + 2.5);
  archBay('plaster', 4.4, 4.6, 3.0, 3.9, 0.7, { M: frame(ax, dy, az, po.ux, po.uz), c: '#f3e7d2' });   // the arch: square stone piers and a round head
  for (const s of [-1, 1]) box('flat', 0.5, 0.35, 0.4, { p: [po.cx + po.vx * s * (po.d / 2 + 1.8) - po.ux * (po.w / 2 + 1.5), dy, po.cz + po.vz * s * (po.d / 2 + 1.8) - po.uz * (po.w / 2 + 1.5)], ry, c: '#f4f4f0' });   // two loungers' worth of white
  return end('Hotel on the Baia del Corallo');
}
export const BELLEVUE = { name: 'Hotel on the Baia del Corallo', x: -8150, z: -9435, radius: 80, skipIds: ['w285426310', 'w285429928', 'w285440716'], build: buildBellevue };
