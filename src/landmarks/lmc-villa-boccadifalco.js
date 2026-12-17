// Two places that were plain generic blocks or an empty field: the Ospedale Villa Sofia (Piazza Salerno) and the Aeroporto di Palermo-Boccadifalco (LICP), built with the landmark kit (src/landmarks/lmc-kit.js).
// Footprints and heights come from the game's own baked tiles (src/landmarks/lmc-vb-data.js); the runway, taxiways and the airfield boundary are the OSM ways (w35544669 runway 17/35, 30 m wide, w35544666/7/670 taxiways B, T and A,
// w35543327 the aerodrome), the control tower is OSM w1059491680. Looks were taken from photos (looked at only, nothing copied; none are in the repo):
//   Villa Sofia: a campus of off-white and cream concrete slabs of six to eight storeys with long projecting balconies in rows, flat roofs with lift cores and tanks, one narrow tower of raw board-marked tan concrete
//     with vertical slit windows (the main block), an older stone-clad low entrance block under a dark steel canopy, and a grey metal-clad temporary emergency department against the tower
//     (palermo.repubblica.it, palermolive.it, gds.it and medicalexcellencetv.it photos; the last one is the aerial that shows the pavilion layout).
//   Boccadifalco (Wikimedia Commons: Carsten Steger's aerial CC BY-SA 4.0, Adrica1's LICP alto CC BY-SA 3.0, the CC0 apron photo and the public-domain airfield plan): a single asphalt runway 17/35 with a short link
//     taxiway to an apron by the road, the big ribbed barrel-vault hangar by the apron (south-west), two more hangars north of it, a white two-storey building with the small control cab on its roof, grey-green and white
//     blocks among the trees, a helipad with a red cross, and a chain-link fence round the field. No signs, logos or names are drawn; the runway carries its two designators as road-marking digits.
// A model is made of many small tiles of work: the airfield is cut into the 500 m cells of the streamed world (each cell is one landmark anchored in its own tile), so it streams like the rest of the city.
import * as THREE from 'three';
import { PI, rail, defMat, initShared, begin, end, box, bx, cyl, panel, prism, gridMesh, extrude, frame, groundY, groundRange, pairsOf, centroid, obb, RNG, noiseDots, streaks } from './lmc-kit.js';
import { VS_BUILDINGS, BF_BUILDINGS } from './lmc-vb-data.js';
import { RUNWAY, TAXI, APRON } from '../props/air-clear.js';

const T = 500;
const inPoly = (x, z, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const areaOf = (P) => { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a) / 2; };
const get = (L, id) => L.find(b => b.id === id);
const hashOf = (s) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };

// ====================================================================================================
// materials
// ====================================================================================================
let MATS = false;
function mats() {
  if (MATS) return; MATS = true; initShared();
  // Villa Sofia: cream concrete slab with a balcony band and four windows per 12.8 m, two storeys to a tile of 12.8 x 6.4 m
  defMat('hsSlab', 256, 128, [12.8, 6.4], (g, w, h) => {
    g.fillStyle = '#f3f2f0'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 500, 2, 8101, ['rgba(120,100,70,0.07)', 'rgba(255,255,250,0.09)']);
    for (let s = 0; s < 2; s++) {
      const y0 = h - (s + 1) * 64;   // top of the storey
      g.fillStyle = '#f4f0e6'; g.fillRect(0, y0, w, 7); g.fillStyle = 'rgba(60,50,35,0.28)'; g.fillRect(0, y0 + 7, w, 2);   // the balcony slab above, with its shadow
      for (let k = 0; k < 4; k++) {
        const x = k * 64 + 16; g.fillStyle = '#f1eee6'; g.fillRect(x - 2, y0 + 15, 36, 33); g.fillStyle = '#323c44'; g.fillRect(x, y0 + 17, 32, 29);
        g.fillStyle = 'rgba(170,195,215,0.35)'; g.fillRect(x, y0 + 17, 32, 9); g.fillStyle = '#e9e5d9'; g.fillRect(x + 15, y0 + 17, 2, 29);
        g.fillStyle = k % 2 ? '#6d4438' : '#886150'; g.fillRect(x, y0 + 17, 32, [4,16,9,2][(k+s)%4]);
        if ((k+s)%3 === 0) {
          g.fillStyle='#9b9998'; g.fillRect(x-13,y0+28,12,9);
          g.fillStyle='#ebe9df'; g.fillRect(x-13,y0+27,11,8);
          g.fillStyle='#717276'; g.beginPath(); g.arc(x-9,y0+31,3,0,2*PI); g.fill();
        }
      }
      g.fillStyle = '#d6d0c0'; g.fillRect(0, y0 + 52, w, 3); g.fillStyle = 'rgba(40,30,20,0.18)'; for (let x = 0; x < w; x += 6) g.fillRect(x, y0 + 55, 1, 9);   // the railing
    }
    streaks(g, w, h, 8, 8102, 0.09, 50);
  });
  // the main block: raw board-marked concrete with narrow deep slits, 6.4 m square tile, storeys of 3.2 m
  defMat('hsConc', 128, 128, [6.4, 6.4], (g, w, h) => {
    g.fillStyle = '#b9a98c'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 4) { g.fillStyle = `rgba(${y % 8 ? '80,66,44' : '240,225,195'},0.10)`; g.fillRect(0, y, w, 1.2); }
    noiseDots(g, w, h, 700, 2, 8103, ['rgba(70,55,35,0.12)', 'rgba(235,220,190,0.14)']);
    for (let s = 0; s < 2; s++) { const y0 = h - (s + 1) * 64; for (const x of [12, 55, 98]) { g.fillStyle = 'rgba(40,32,22,0.55)'; g.fillRect(x - 3, y0 + 8, 17, 48); g.fillStyle = '#262b30'; g.fillRect(x, y0 + 10, 11, 44); g.fillStyle = 'rgba(170,190,205,0.22)'; g.fillRect(x, y0 + 10, 11, 7); } g.fillStyle = 'rgba(60,48,32,0.25)'; g.fillRect(0, y0, w, 2); }
    streaks(g, w, h, 12, 8104, 0.12, 60);
  });
  defMat('hsStone', 128, 128, [6.4, 6.4], (g, w, h) => {
    g.fillStyle = '#c3bba9'; g.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 10) { g.fillStyle = 'rgba(70,62,48,0.22)'; g.fillRect(0, y, w, 1.5); }
    noiseDots(g, w, h, 500, 2, 8106, ['rgba(90,80,60,0.10)', 'rgba(255,252,240,0.12)']);
    for (let s = 0; s < 2; s++) { const y0 = h - (s + 1) * 64; for (let k = 0; k < 2; k++) { const x = k * 64 + 14; g.fillStyle = '#e6e0d0'; g.fillRect(x - 3, y0 + 8, 38, 46); g.fillStyle = '#2d343a'; g.fillRect(x, y0 + 12, 32, 40); g.fillStyle = 'rgba(165,190,210,0.3)'; g.fillRect(x, y0 + 12, 32, 9); g.fillStyle = '#e6e0d0'; g.fillRect(x + 15, y0 + 12, 2, 40); } }
  });
  defMat('hsPlant', 64, 64, [3, 3], (g, w, h) => { g.fillStyle = '#c9c3b4'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 160, 2, 8105, ['rgba(80,70,50,0.12)', 'rgba(255,255,250,0.12)']); });
  defMat('hsMetal', 64, 64, [2.4, 2.4], (g, w, h) => { g.fillStyle = '#a9adaa'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 8) { g.fillStyle = 'rgba(60,65,62,0.35)'; g.fillRect(x, 0, 1.5, h); g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x + 2, 0, 1, h); } });
  // Boccadifalco
  defMat('apAsph', 128, 128, [10, 10], (g, w, h) => { g.fillStyle = '#7b7c7a'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 1200, 2.5, 8201, ['rgba(40,40,40,0.18)', 'rgba(150,150,145,0.18)', 'rgba(90,85,75,0.15)']); streaks(g, w, h, 6, 8202, 0.08, 40, '20,20,20'); });
  defMat('apConc', 128, 128, [10, 10], (g, w, h) => {
    g.fillStyle = '#aaa8a1'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 900, 2.5, 8203, ['rgba(120,115,100,0.16)', 'rgba(235,232,222,0.16)']);
    g.fillStyle = 'rgba(55,52,45,0.5)'; g.fillRect(0, 0, w, 1.5); g.fillRect(0, 0, 1.5, h); g.fillRect(0, h / 2, w, 1); g.fillRect(w / 2, 0, 1, h);
  });
  const wall = (key, base, trim) => defMat(key, 128, 128, [6.4, 6.4], (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 500, 2, 8210 + hashOf(key) % 50, ['rgba(70,60,40,0.08)', 'rgba(255,255,250,0.09)']);
    for (let s = 0; s < 2; s++) { const y0 = h - (s + 1) * 64; for (let k = 0; k < 2; k++) { const x = k * 64 + 14; g.fillStyle = trim; g.fillRect(x - 2, y0 + 14, 40, 36); g.fillStyle = '#2f3840'; g.fillRect(x, y0 + 16, 36, 32); g.fillStyle = 'rgba(165,190,210,0.3)'; g.fillRect(x, y0 + 16, 36, 10); g.fillStyle = trim; g.fillRect(x + 17, y0 + 16, 2, 32); } g.fillStyle = 'rgba(50,40,30,0.2)'; g.fillRect(0, y0, w, 2); }
    streaks(g, w, h, 6, 8230, 0.09, 50);
  });
  wall('apWhite', '#e6e3da', '#f3f1ea'); wall('apOchre', '#d6c9a3', '#ece4cc'); wall('apGreen', '#8d9b8b', '#c9d0c4');
  defMat('apRib', 64, 64, [3.4, 3.4], (g, w, h) => { g.fillStyle = '#8c7f6e'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 300, 2, 8240, ['rgba(60,50,40,0.2)', 'rgba(200,190,170,0.15)']); g.fillStyle = 'rgba(50,40,32,0.5)'; g.fillRect(0, 0, w, 3); g.fillStyle = 'rgba(235,225,205,0.25)'; g.fillRect(0, 3, w, 2); });
  defMat('apRoofG', 64, 64, [3.4, 3.4], (g, w, h) => { g.fillStyle = '#6f8672'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 300, 2, 8241, ['rgba(30,50,35,0.2)', 'rgba(190,210,190,0.15)']); g.fillStyle = 'rgba(30,45,35,0.45)'; g.fillRect(0, 0, w, 2); });
  defMat('hgDoor', 64, 64, [1, 1], (g, w, h) => { g.fillStyle = '#7a8279'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(30,35,30,0.4)'; for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 2, h); g.fillStyle = 'rgba(30,35,30,0.45)'; g.fillRect(0, h * 0.5, w, 2); }, { side: THREE.DoubleSide });
  defMat('apFence', 64, 64, [3, 2.4], (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = '#7d8286'; g.lineWidth = 1.2; for (let k = -4; k < 5; k++) { g.beginPath(); g.moveTo(k * 16, 0); g.lineTo(k * 16 + 64, h); g.stroke(); g.beginPath(); g.moveTo(k * 16 + 64, 0); g.lineTo(k * 16, h); g.stroke(); } g.fillStyle = '#5c6165'; g.fillRect(0, 0, 3, h); g.fillRect(0, 0, w, 2); },
    { alphaTest: 0.4, side: THREE.DoubleSide, noShadow: true });
  const digits = (key, txt) => defMat(key, 64, 128, [1, 1], (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#f2f2ec'; g.font = 'bold 84px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.translate(w / 2, h / 2); g.scale(1, 1.35); g.fillText(txt, 0, 0); g.restore(); },
    { alphaTest: 0.35, transparent: false, noShadow: true });
  digits('apD35', '35'); digits('apD17', '17');
}

// ====================================================================================================
// shared helpers
// ====================================================================================================
const cellOf = (x, z) => [Math.floor(x / T), Math.floor(z / T)];
const keepFor = (ci, cj) => (x, z) => Math.floor(x / T) === ci && Math.floor(z / T) === cj;

// a polyline resampled every `step` metres: [{ x, z, dx, dz, s }]
function resample(pts, step, s0 = 0, s1 = Infinity) {
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const L = cum[cum.length - 1], a = Math.max(0, s0), b = Math.min(L, s1), out = [];
  const at = (s) => { let i = 1; while (i < pts.length - 1 && cum[i] < s) i++; const A = pts[i - 1], B = pts[i], l = cum[i] - cum[i - 1] || 1, t = (s - cum[i - 1]) / l, dx = (B[0] - A[0]) / l, dz = (B[1] - A[1]) / l; return { x: A[0] + (B[0] - A[0]) * t, z: A[1] + (B[1] - A[1]) * t, dx, dz, s }; };
  const n = Math.max(1, Math.ceil((b - a) / step));
  for (let k = 0; k <= n; k++) out.push(at(a + (b - a) * k / n));
  return out;
}
const lenOf = (pts) => { let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return L; };
// a ribbon of width w along the polyline, lifted `lift` above the ground, offset `off` to the left of the direction of travel; only the runs of pieces whose middle passes keep(x, z)
function ribbon(key, pts, w, lift, o = {}) {
  const rs = resample(pts, o.step || 10, o.s0, o.s1), off = o.off || 0, keep = o.keep || (() => true), cols = o.cols || 2;
  const row = (r) => { const out = []; for (let j = 0; j <= cols; j++) { const t = off + (j / cols - 0.5) * w, x = r.x - r.dz * t, z = r.z + r.dx * t; out.push([x, groundY(x, z) + lift, z]); } return out; };
  let run = [], k0 = 0;
  const flush = () => { if (run.length > 1) gridMesh(key, run, (i, j, p) => (o.uv || ((a, b, q) => [q[0] / 10, q[2] / 10]))(i, j, p), { c: o.c, noao: true, flip: o.flip }); run = []; };
  for (let i = 0; i < rs.length - 1; i++) {
    const mx = (rs[i].x + rs[i + 1].x) / 2, mz = (rs[i].z + rs[i + 1].z) / 2;
    if (keep(mx, mz)) { if (!run.length) run.push(row(rs[i])); run.push(row(rs[i + 1])); } else flush();
    k0++;
  }
  flush();
}
// outward unit normal of each edge of a ring
function edgesOf(P) {
  const o = [];
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < 0.05) continue;
    const ux = dx / L, uz = dz / L, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2; let nx = uz, nz = -ux; if (inPoly(mx + nx * 0.3, mz + nz * 0.3, P)) { nx = -nx; nz = -nz; }
    o.push({ a, b, L, ux, uz, nx, nz, mx, mz });
  }
  return o;
}
// height above the ground of a mapped building: the area-weighted median of its lidar parts when it is split, else its mapped height
function heightOf(b) {
  const parts = b.parts;
  if (parts && parts.length > 1 && b.g != null) {
    const hs = parts.map(([ring, rr]) => [rr, areaOf(pairsOf(ring))]).sort((p, q) => p[0] - q[0]), tot = hs.reduce((t, h) => t + h[1], 0); let acc = 0;
    for (const h of hs) { acc += h[1]; if (acc >= tot / 2) return Math.max(3, h[0] - b.g); }
  }
  return Math.max(3, b.h);
}
// a plain block: walls, flat roof with parapet and plant, optional balconies; st { wall, c, roof, bal, hip }
function block(b, st) {
  const P = pairsOf(b.p), holes = (b.holes || []).map(pairsOf), gr = groundRange(P), H = st.H || heightOf(b), y0 = gr.lo - 0.4, top = gr.avg + H, tmv = 6.4;
  prism(st.wall, P, y0, top, { holes, c: st.c, uvo: [0, -y0 / tmv] });
  const rc = st.roof || (b.rc ? '#' + b.rc : '#b0aca2'), E = edgesOf(P);
  if (st.hip && P.length === 4) {
    const ob = obb(P), rise = Math.min(2.6, ob.d * 0.22), M = frame(ob.cx, top, ob.cz, ob.vx, ob.vz);
    prism('flat', P, top, top + 0.15, { c: '#8f8a80' });
    // a low hipped roof of red tiles on the box
    box('flat', ob.d + 0.8, rise * 0.55, ob.w + 0.8, { M, p: [0, 0.15, 0], c: st.hip });
    box('flat', ob.d * 0.55, rise * 0.45, ob.w * 0.8, { M, p: [0, 0.15 + rise * 0.55, 0], c: st.hip });
  } else {
    prism('flat', P, top, top + 0.2, { holes, c: rc });
    for (const e of E) if (e.L > 1.5) bx('flat', frame(e.mx, top + 0.2, e.mz, e.nx, e.nz), -e.L / 2, e.L / 2, 0, 0.55, -0.28, 0, { c: '#e6e2d6', noao: true });
    const cen = centroid(P), r = RNG(hashOf(b.id)), area = areaOf(P), ob = obb(P);
    if (area > 90) {
      const n = area > 900 ? 3 : area > 300 ? 2 : 1;
      for (let k = 0; k < n; k++) {
        const px = cen[0] + ob.ux * (k - (n - 1) / 2) * ob.w * 0.28 + ob.vx * (r() - 0.5) * ob.d * 0.2, pz = cen[1] + ob.uz * (k - (n - 1) / 2) * ob.w * 0.28 + ob.vz * (r() - 0.5) * ob.d * 0.2;
        if (!inPoly(px, pz, P)) continue;
        if (k % 2 === 0) box('hsPlant', 3.2, 2.8, 3.2, { p: [px, top + 0.2, pz], ry: Math.atan2(ob.uz, ob.ux), noao: true });
        else cyl('flat', 1.3, 1.3, 2.2, 8, { p: [px, top + 0.2, pz], c: '#9aa19c', noao: true });
      }
    }
  }
  if (st.bal) {   // long projecting balconies on the longer faces, a slab and a dark metal railing on every storey but the ground one
    const n = Math.round(H / 3.2);
    for (const e of E) {
      if (e.L < 14) continue;
      for (let s = 1; s < n; s++) {
        const M = frame(e.mx, top - H + s * 3.2 - 0.3, e.mz, e.nx, e.nz), len = e.L - 3;
        bx('flat', M, -len / 2, len / 2, 0, 0.25, 0, 1.45, { c: '#f1ede2', noao: true });
        rail(M,len,.91,{p:[0,.25,1.4],c:'#454549',noao:true});
      }
    }
  }
  return { P, top, H, y0 };
}

// ====================================================================================================
// 1. Ospedale Villa Sofia
// ====================================================================================================
const VS_SKIP = VS_BUILDINGS.map(b => b.id);
function buildVillaSofia() {
  mats();
  begin(38);
  const solids = [];
  for (const b of VS_BUILDINGS) {
    const id = b.id;
    let st;
    if (id === 'r9306789.0') st = { wall: 'hsConc', c: '#e3ded2', roof: '#bd886b' };           // the main block: the tall tan concrete tower
    else if (id === 'w280090618') st = { wall: 'hsStone', c: '#f9f7f2', roof: '#989996' };         // the older stone-clad entrance block
    else if (b.h <= 5.5) st = { wall: 'hsSlab', c: '#f0ebdd', roof: b.rc ? '#' + b.rc : '#a9a59b' };
    else st = { wall: 'hsSlab', c: '#ffffff', bal: true, roof: b.rc ? '#' + b.rc : '#b7b2a6' };   // the cream slabs with their balconies
    const o = block(b, st);
    solids.push([o.P.flat(), (b.holes || []).length ? b.holes : null, o.top]);
    // a taller wing of a split building (a stair tower or an upper floor) stands up out of the roof
    if (b.parts && b.g != null) for (const [ring, rr] of b.parts) { const P = pairsOf(ring), hh = rr - b.g, a = areaOf(P); if (hh > o.H + 3 && a > 30) { const wt = o.top - o.H + hh; prism(st.wall, P, o.top - 0.5, wt, { c: st.c, uvo: [0, -(o.top - 0.5) / 6.4] }); prism('flat', P, wt, wt + 0.2, { c: '#9a968c' }); } }
  }
  // the entrance block's dark steel canopy on slim posts, on the long face that looks towards the gate
  { const b = get(VS_BUILDINGS, 'w280090618'), P = pairsOf(b.p), E = edgesOf(P).filter(e => e.L > 8).sort((p, q) => (q.nx * -0.8 + q.nz * 0.6) - (p.nx * -0.8 + p.nz * 0.6))[0];
    if (E) { const y = groundRange(P).avg, M = frame(E.mx, y, E.mz, E.nx, E.nz), w = Math.min(E.L - 2, 16);
      bx('dark', M, -w / 2, w / 2, 3.4, 3.7, 0, 5.2, { noao: true, c: '#33383c' });
      for (const x of [-w / 2 + 0.4, 0, w / 2 - 0.4]) bx('dark', M, x - 0.12, x + 0.12, 0, 3.4, 4.9, 5.1, { noao: true, c: '#33383c' }); } }
  // the temporary emergency department against the tower: a grey ribbed-metal box with two bays
  { const b = get(VS_BUILDINGS, 'r9306789.0'), P = pairsOf(b.p), ob = obb(P), cx = ob.cx - ob.ux * (ob.w / 2 + 6) , cz = ob.cz - ob.uz * (ob.w / 2 + 6), y = groundY(cx, cz), M = frame(cx, y, cz, ob.vx, ob.vz);
    bx('hsMetal', M, -7, 7, 0, 3.9, -4.5, 4.5, { c: '#ffffff' }); bx('flat', M, -7.3, 7.3, 3.9, 4.1, -4.8, 4.8, { c: '#8e9390', noao: true });
    bx('dark', M, -3.4, -0.4, 0, 2.9, 4.45, 4.6, { c: '#d8dcd6', noao: true }); bx('dark', M, 1.2, 4.4, 0, 2.7, 4.45, 4.6, { c: '#2c3238', noao: true }); }
  const o = end('Villa Sofia'); o.userData.solids = solids; return o;
}
export const VILLA_SOFIA = { name: 'Villa Sofia', x: -2200, z: -4330, radius: 160, skipIds: VS_SKIP, build: buildVillaSofia };

// ====================================================================================================
// 2. Aeroporto di Palermo-Boccadifalco
// ====================================================================================================
const AERODROME = [[-4345.1, -630.9], [-4383.9, -440.3], [-4390.4, -408.5], [-4406.3, -377.0], [-4446.2, -355.6], [-4449.5, -352.0], [-4463.3, -332.1], [-4477.0, -325.2], [-4494.1, -308.3], [-4505.0, -282.1], [-4546.0, -186.0], [-4565.5, -156.8], [-4592.7, -125.4], [-4630.8, 18.4], [-4660.2, 54.3], [-4665.2, 124.7], [-4666.0, 221.0], [-4666.9, 255.2], [-4660.2, 262.8], [-4658.0, 294.6], [-4649.1, 369.1], [-4617.0, 494.1], [-4598.6, 599.9], [-4592.1, 625.8], [-4587.7, 659.1], [-4552.7, 676.3], [-4495.8, 704.3], [-4293.1, 681.9], [-3758.1, 622.5], [-3737.1, 620.2], [-3623.7, 607.6], [-3576.0, 602.3], [-3634.5, 357.2], [-3663.6, 236.3], [-3713.2, 110.3], [-3858.2, -358.9], [-3867.0, -387.3], [-3984.5, -535.8], [-4027.3, -606.8], [-4129.2, -627.7], [-4293.1, -683.5], [-4323.5, -658.5]];
const HELIPAD = [-4316, 584];
const PLANES = [[-4296, 612, 0.2, '#e9ebea', '#c0392b'], [-4318, 618, -0.1, '#e9ebea', '#2f5d9b'], [-4340, 612, 0.15, '#f1e9d2', '#c0392b'], [-4362, 620, 0.0, '#e9ebea', '#d99a1e'], [-4284, 556, 1.6, '#e9ebea', '#2f5d9b'], [-4372, 556, 1.5, '#e9ebea', '#c0392b']];
const TOWER_ID = 'w1059491680', HANGAR_S = 'w279322744', HANGARS_N = ['w82216939', 'w82217053'];
const BF_BLOCKS = BF_BUILDINGS.filter(b => b.id !== TOWER_ID && b.id !== HANGAR_S && !HANGARS_N.includes(b.id));

// the cells of the streamed world that hold any part of the airfield
const CELLS = (() => {
  const s = new Set(), add = (x, z) => s.add(cellOf(x, z).join('_'));
  for (const r of resample(RUNWAY, 40)) add(r.x, r.z);
  for (const t of TAXI) for (const r of resample(t, 40)) add(r.x, r.z);
  for (let i = 0; i < AERODROME.length; i++) for (const r of resample([AERODROME[i], AERODROME[(i + 1) % AERODROME.length]], 40)) add(r.x, r.z);
  for (const b of BF_BUILDINGS) add(...centroid(pairsOf(b.p)));
  add(...HELIPAD); for (const p of PLANES) add(p[0], p[1]);
  return [...s].map(k => k.split('_').map(Number));
})();

function plane(x, z, ry, body, stripe) {
  const y = groundY(x, z), M = new THREE.Matrix4().makeRotationY(ry); M.setPosition(x, y, z);
  bx('flat', M, -0.6, 0.6, 0.55, 1.75, -3.6, 3.4, { c: body }); bx('flat', M, -0.55, 0.55, 0.9, 1.5, 3.4, 4.4, { c: body });   // fuselage and nose
  bx('flat', M, -5.4, 5.4, 1.75, 1.9, -1.6, 0.4, { c: body }); bx('flat', M, -5.4, 5.4, 1.9, 1.95, -1.0, -0.8, { c: stripe, noao: true });   // high wing
  bx('flat', M, -0.06, 0.06, 1.75, 3.0, -3.6, -2.6, { c: stripe }); bx('flat', M, -1.8, 1.8, 1.9, 2.0, -3.6, -2.7, { c: body });   // fin and tailplane
  for (const sx of [-1, 1]) bx('dark', M, sx * 1.1 - 0.06, sx * 1.1 + 0.06, 0, 1.0, 0.2, 0.3, { c: '#2c2c2c', noao: true });   // main gear struts
  bx('dark', M, -1.2, 1.2, 0, 0.35, 0.1, 0.5, { c: '#2c2c2c', noao: true });
}

function barrel(b, o) {
  const P = pairsOf(b.p), ob = obb(P), gr = groundRange(P), H = Math.min(b.h, 9), hw = H * 0.52, rise = H - hw, W = ob.d, L = ob.w, y = gr.lo - 0.3, M = frame(ob.cx, y, ob.cz, ob.ux, ob.uz), N = 9;
  const wall = o.wall || 'apWhite';
  bx(wall, M, -W / 2, W / 2, 0, hw, -L / 2, L / 2, { c: o.c || '#ffffff', uvo: [0, 0] });
  const rows = [];
  for (const z of [-L / 2 - 0.3, L / 2 + 0.3]) { const r = []; for (let k = 0; k <= N; k++) { const a = PI * k / N; r.push([-Math.cos(a) * (W / 2 + 0.3), hw + Math.sin(a) * rise, z]); } rows.push(r); }
  const M2 = M, tm = new THREE.Matrix4(); void tm;
  const world = rows.map(r => r.map(p => { const v = new THREE.Vector3(p[0], p[1], p[2]).applyMatrix4(M2); return [v.x, v.y, v.z]; }));
  gridMesh(o.roof, world, (i, j) => [j / N * (PI * (W + rise) / 2) / 3.4, i * L / 3.4], { c: '#ffffff', noao: true, flip: true });
  for (const z of [-L / 2, L / 2]) { const sh = new THREE.Shape(); sh.absellipse(0, 0, W / 2, rise, 0, PI, false); sh.lineTo(W / 2, 0); extrude(wall, sh, 0.3, { M, p: [0, hw, z - (z > 0 ? 0 : 0.3)], c: o.c }); }
  panel('hgDoor', W * 0.82, hw * 0.92, { M, p: [0, 0, L / 2 + 0.34], noao: true, uvk: [1, 1] });   // the big door at the front, facing along the long axis
  bx('flat', M, -W / 2 - 0.1, W / 2 + 0.1, hw - 0.1, hw + 0.15, -L / 2 - 0.35, L / 2 + 0.35, { c: '#cfcac0', noao: true });
  return { top: y + H, P, y };
}

function buildAirfield(ci, cj) {
  mats();
  const keep = keepFor(ci, cj);
  begin(groundY(ci * T + T / 2, cj * T + T / 2));
  // surfaces: the runway, the taxiways, the apron
  ribbon('apAsph', RUNWAY, 30, 0.07, { step: 12, keep, cols: 4 });
  for (const t of TAXI) ribbon('apAsph', t, 12, 0.06, { step: 8, keep, cols: 2, c: '#d6d4cf' });
  { const g = [], nx = 8, nz = 6; for (let j = 0; j <= nz; j++) { const r = []; for (let i = 0; i <= nx; i++) { const x = APRON[0][0] + (APRON[1][0] - APRON[0][0]) * i / nx, z = APRON[0][1] + (APRON[3][1] - APRON[0][1]) * j / nz; r.push([x, groundY(x, z) + 0.06, z]); } g.push(r); }
    if (keep(...centroid(APRON))) gridMesh('apConc', g, (i, j, p) => [p[0] / 10, p[2] / 10], { noao: true, flip: true }); }
  // runway markings: the edge lines, the dashed centre line, the threshold bars, the aiming marks and the designators
  const L = lenOf(RUNWAY);
  ribbon('flat', RUNWAY, 0.35, 0.1, { step: 12, keep, off: 14.2, cols: 1, c: '#f1f1ea' }); ribbon('flat', RUNWAY, 0.35, 0.1, { step: 12, keep, off: -14.2, cols: 1, c: '#f1f1ea' });
  for (let s = 40; s + 30 < L - 30; s += 50) { const mid = resample(RUNWAY, 10, s, s + 30); if (!keep(mid[Math.floor(mid.length / 2)].x, mid[Math.floor(mid.length / 2)].z)) continue; ribbon('flat', RUNWAY, 0.9, 0.1, { step: 6, s0: s, s1: s + 30, cols: 1, c: '#f1f1ea' }); }
  for (const [s0, dir] of [[8, 1], [L - 8, -1]]) {   // threshold bars: eight stripes across the runway
    for (let k = 0; k < 8; k++) for (const sg of [-1, 1]) {
      const off = sg * (1.2 + k * 1.7); if (Math.abs(off) > 14) continue;
      const a = s0, b = s0 + dir * 24, ss = a < b ? [a, b] : [b, a]; const mid = resample(RUNWAY, 10, ss[0], ss[1]); const m = mid[Math.floor(mid.length / 2)];
      if (keep(m.x, m.z)) ribbon('flat', RUNWAY, 0.9, 0.1, { step: 8, s0: ss[0], s1: ss[1], off, cols: 1, c: '#f1f1ea' });
    }
  }
  for (const [s] of [[300], [L - 300]]) { for (const sg of [-1, 1]) { const mid = resample(RUNWAY, 10, s - 22, s + 22), m = mid[Math.floor(mid.length / 2)]; if (keep(m.x, m.z)) ribbon('flat', RUNWAY, 2.8, 0.1, { step: 8, s0: s - 22, s1: s + 22, off: sg * 7.2, cols: 1, c: '#f1f1ea' }); } }
  for (const [s, key, up] of [[46, 'apD35', 1], [L - 46, 'apD17', -1]]) {   // the designators, upright to a pilot rolling in
    const m = resample(RUNWAY, 10, s - 3, s + 3), r = m[Math.floor(m.length / 2)]; if (!keep(r.x, r.z)) continue;
    const ux = r.dx * up, uz = r.dz * up, rx = -uz, rz = ux, hw = 3.4, hl = 5, rows = [];
    for (let i = 0; i <= 1; i++) { const row = []; for (let j = 0; j <= 1; j++) { const x = r.x + ux * (i ? hl : -hl) + rx * (j ? hw : -hw), z = r.z + uz * (i ? hl : -hl) + rz * (j ? hw : -hw); row.push([x, groundY(x, z) + 0.11, z]); } rows.push(row); }
    gridMesh(key, rows, (i, j) => [j, i], { noao: true, flip: false });
  }
  // the yellow taxi centre lines
  for (const t of TAXI) ribbon('flat', t, 0.25, 0.09, { step: 8, keep, cols: 1, c: '#d8b92a' });
  // the helipad: a white ring with a red cross on the apron
  if (keep(...HELIPAD)) {
    const ring = []; for (let k = 0; k <= 24; k++) ring.push([HELIPAD[0] + Math.cos(k / 24 * 2 * PI) * 9, HELIPAD[1] + Math.sin(k / 24 * 2 * PI) * 9]);
    ribbon('flat', ring, 0.8, 0.1, { step: 3, cols: 1, c: '#eeeeea' });
    for (const [ax, az] of [[1, 0], [0, 1]]) ribbon('flat', [[HELIPAD[0] - ax * 5.5, HELIPAD[1] - az * 5.5], [HELIPAD[0] + ax * 5.5, HELIPAD[1] + az * 5.5]], 2.2, 0.11, { step: 3, cols: 1, c: '#c0302b' });
  }
  for (const p of PLANES) if (keep(p[0], p[1])) plane(...p);
  // the boundary fence: chain link, 2.4 m
  const viaPitre = r => r.x < -4000 && r.z > 600 && r.z < 730;
  for (let i = 0; i < AERODROME.length; i++) {
    const e = [AERODROME[i], AERODROME[(i + 1) % AERODROME.length]], rs = resample(e, 15), lo = [], hi = [];
    let any = false, s = 0;
    for (let k = 0; k < rs.length; k++) { const r = rs[k], g = groundY(r.x, r.z); lo.push([r.x, g - 0.1, r.z]); hi.push([r.x, g + (viaPitre(r) ? 0.9 : 2.3), r.z]); }   // (viaPitre: west of x -4000 the verge shows a low concrete wall and open scrub, Mapillary 2997186427231387, 3961586473894958; the mesh there stood 2.4 m tall)
    for (let k = 0; k < rs.length - 1; k++) { if (!keep((rs[k].x + rs[k + 1].x) / 2, (rs[k].z + rs[k + 1].z) / 2)) continue; any = true; }
    if (!any) continue;
    // only the pieces in this cell
    let run = [[], []], len0 = 0; void len0;
    const flush = () => { if (run[0].length > 1) gridMesh('apFence', run, (ii, jj, p) => [Math.hypot(p[0] - run[0][0][0], p[2] - run[0][0][2]) / 3, ii * (p[1] - groundY(p[0], p[2]) + 0.1) / 2.4], { noao: true }); run = [[], []]; };
    for (let k = 0; k < rs.length - 1; k++) {
      if (keep((rs[k].x + rs[k + 1].x) / 2, (rs[k].z + rs[k + 1].z) / 2)) { if (!run[0].length) { run[0].push(lo[k]); run[1].push(hi[k]); } run[0].push(lo[k + 1]); run[1].push(hi[k + 1]); } else flush();
    }
    flush(); void s;
  }
  // the buildings that stand in this cell
  const solids = [], skip = [];
  const mine = (b) => { const c = centroid(pairsOf(b.p)); return keep(c[0], c[1]); };
  const hs = get(BF_BUILDINGS, HANGAR_S), ha = get(BF_BUILDINGS, HANGARS_N[0]), hb = get(BF_BUILDINGS, HANGARS_N[1]);
  if (mine(hs)) { const r = barrel(hs, { roof: 'apRib', wall: 'apWhite', c: '#e0dccf' }); solids.push([r.P.flat(), null, r.top]); }
  if (mine(ha)) { const r = barrel(ha, { roof: 'apRoofG', wall: 'apGreen', c: '#ffffff' }); solids.push([r.P.flat(), null, r.top]); }
  if (mine(hb)) { const r = barrel(hb, { roof: 'apRoofG', wall: 'apGreen', c: '#ffffff' }); solids.push([r.P.flat(), null, r.top]); }
  const tw = get(BF_BUILDINGS, TOWER_ID);
  for (const b of BF_BLOCKS) {
    if (!mine(b)) continue;
    const h = hashOf(b.id), pick = ['apWhite', 'apOchre', 'apGreen', 'apWhite'][h % 4], pitched = b.h < 9 && b.p.length === 8 && h % 3 === 0;
    const r = block(b, { wall: pick, c: '#ffffff', hip: pitched ? '#b5694a' : undefined });
    solids.push([r.P.flat(), null, r.top]);
    if (b.id === 'w1059491679' && mine(tw)) {   // the control cab on its own shaft beside the white building
      const TP = pairsOf(tw.p), c = centroid(TP), gy = groundRange(TP), top = r.top + 3.5;
      prism('apWhite', TP, gy.lo - 0.3, top, { c: '#ffffff', uvo: [0, 0] });
      bx('glass', null, c[0] - 3.2, c[0] + 3.2, top, top + 2.9, c[1] - 3.2, c[1] + 3.2, { c: '#3b5160', noao: true });
      bx('dark', null, c[0] - 4.1, c[0] + 4.1, top + 2.9, top + 3.3, c[1] - 4.1, c[1] + 4.1, { c: '#4a4e50', noao: true });
      cyl('dark', 0.07, 0.07, 6, 5, { p: [c[0] + 2, top + 3.3, c[1] - 2], c: '#bbbbbb', noao: true });
      bx('flat', null, c[0] - 3.3, c[0] + 3.3, top, top + 0.35, c[1] - 3.3, c[1] + 3.3, { c: '#d9d6cd', noao: true });
      solids.push([TP.flat(), null, top + 3.3]);
    }
  }
  const o = end('Boccadifalco ' + ci + '_' + cj);
  if (!o.userData.tris) return null;
  o.userData.solids = solids;
  return o;
}

const skipFor = (ci, cj) => BF_BUILDINGS.filter(b => b.k === ci + '_' + cj).map(b => b.id);
export const AIRFIELD_LANDMARKS = CELLS.map(([ci, cj]) => ({ name: 'Boccadifalco ' + ci + '_' + cj, x: ci * T + T / 2, z: cj * T + T / 2, radius: 90, skipIds: skipFor(ci, cj), build: () => buildAirfield(ci, cj) }));
export const VB_LANDMARKS = [VILLA_SOFIA, ...AIRFIELD_LANDMARKS];
