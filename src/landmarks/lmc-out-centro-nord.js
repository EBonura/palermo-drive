// Outskirts lane "centro-nord" (12 Dec 2026): north-west of the centre, round Viale Regione Siciliana. Four things the generic builder drew wrong, each laid on its OSM footprint
// (as baked in the tiles) and built with the landmark kit (src/landmarks/lmc-kit.js). Photo sources are Mapillary street photos, looked at and not copied (ids in brackets).
//   Il Pallone (OSM w318106875, "Ex centro stampa Mondiali '90 detto Il Pallone", Viale del Fante by the Favorita): drawn as a 4 m box on an empty lot. The photos (462680005010460,
//     751426108908696, 798661827690538, 971898013606763) show a long barrel-vaulted air hall in white membrane with pale blue diagonal bands, rounded ends, a low grey skirt and a
//     chain-link fence. Not verified: its real height (drawn 12.5 m at the crown, a guess from the photos), the colours of the far side, what the teal-roofed hall behind it is.
//   Assessorato Regionale della Salute (OSM w279167816, Piazza Ottavio Ziino): drawn as a cream block with balconies. The photos (316450023320316, 297473491936320, 478818816777570,
//     740368489991615) show an ochre nine-storey slab, no balconies, window pairs between cream piers that carry small stepped caps above the roof, thin white string courses
//     every two floors, and a lower ground floor with a canopy and glazing. Not verified: the back and the east side (taken as the front repeated), the exact height steps of the wings.
//   The green shed on Via Pietro Nenni (OSM w280093691, 1,615 m2, building=yes, lidar roof median 4.6 m): drawn as a generic block. The photos 979913979244442 and 793675341536674
//     look at it from the road (id.mjs: it is 47 to 51 m ahead, 46 degrees right of the first camera's heading) and show a long shed clad in dark green ribbed panels over a low plinth,
//     under a grey-green corrugated roof. Drawn as a low gable. Not verified: the height steps, the far sides.
//   Taken out after checking: the 17,000 m2 shed (w280093572) and a green shed footprint (w784305265) that I had matched to the photos by position only; no camera looks at either.
// No signs, no brands. The generic buildings are left out (skipIds) and their collision walls stay.
import * as THREE from 'three';
import { RAILS_CN } from './rail-cn-data.js';
import { PI, pairsOf, bx, cyl, defMat, prism, part, frame, groundY, initShared, begin, end, gridMesh, obb, centroid, RNG } from './lmc-kit.js';

const PALLONE = [[-1710.7, -3941.0], [-1672.8, -3959.9], [-1644.4, -3903.6], [-1682.4, -3884.8]];
const ASSESS = [[-2074.3, -1704.7], [-2064.2, -1673.0], [-2081.8, -1667.5], [-2085.1, -1677.2], [-2079.3, -1679.0], [-2082.3, -1689.9], [-2081.8, -1690.0], [-2082.3, -1691.6], [-2083.1, -1694.1], [-2091.4, -1693.9], [-2091.4, -1700.9], [-2091.4, -1704.3]];
const ASSESS_E = [[-2072.5, -1707.7], [-2070.3, -1700.8], [-2068.0, -1693.3], [-2067.2, -1691.0], [-2065.0, -1683.8], [-2061.0, -1671.3], [-2081.0, -1665.2], [-2081.8, -1667.5], [-2064.2, -1673.0], [-2074.3, -1704.7], [-2091.4, -1704.3], [-2091.4, -1706.9]];
const HOSP_A = [[-4189.8, -5631.8], [-4175.1, -5660.9], [-4110.7, -5628.8], [-4125.4, -5599.7]];
const HOSP_B = [[-4160.7, -5670.9], [-4165.4, -5674.1], [-4171.1, -5678.0], [-4164.0, -5688.4], [-4170.0, -5692.4], [-4165.4, -5699.0], [-4159.6, -5695.1], [-4136.7, -5728.7], [-4125.0, -5720.7], [-4122.3, -5724.7], [-4116.1, -5720.5], [-4118.8, -5716.5], [-4113.5, -5712.9], [-4124.0, -5697.5], [-4125.4, -5696.4], [-4126.8, -5696.1], [-4128.7, -5696.1], [-4129.6, -5696.7], [-4131.1, -5697.8], [-4132.9, -5699.0], [-4143.2, -5683.9], [-4145.6, -5680.5], [-4143.5, -5679.0], [-4144.9, -5677.0], [-4140.1, -5673.8], [-4143.2, -5669.3], [-4136.8, -5664.9], [-4135.2, -5663.8], [-4141.4, -5654.8], [-4147.2, -5658.7], [-4142.5, -5665.6], [-4144.6, -5667.0], [-4147.9, -5662.1], [-4154.9, -5666.8]];
const SHED_NENNI = [[-3746.7, -4405.6], [-3747.1, -4406.2], [-3742.1, -4410.1], [-3746.7, -4416.1], [-3722.8, -4434.1], [-3718.8, -4429.0], [-3717.3, -4430.1], [-3719.5, -4432.9], [-3714.8, -4436.5], [-3711.7, -4432.7], [-3694.5, -4410.3], [-3694.3, -4410.1], [-3697.6, -4407.6], [-3729.8, -4383.9], [-3730.6, -4381.9], [-3750.4, -4402.2]];

let MATS = false;
function mats() {
  if (MATS) return; MATS = true; initShared();
  const grain = (g, w, h, n, seed, cols, s = 2) => { const r = RNG(seed); for (let i = 0; i < n; i++) { g.fillStyle = cols[(r() * cols.length) | 0]; g.fillRect(r() * w, r() * h, s, s); } };
  // the Pallone's membrane: white-grey with pale blue diagonal bands (u along the ribs, v up the vault; tile 8 m)
  defMat('ocDome', 128, 128, [8, 8], (g, w, h) => {
    g.fillStyle = '#e4e6e6'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(125,168,205,0.32)'; for (let k = -1; k < 2; k++) { g.beginPath(); g.moveTo(k * w, 0); g.lineTo(k * w + w / 4, 0); g.lineTo(k * w + w / 4 + w, h); g.lineTo(k * w + w, h); g.fill(); }
    g.fillStyle = 'rgba(70,80,90,0.30)'; g.fillRect(0, 0, 1.5, h); g.fillRect(w / 2, 0, 1.5, h);
    grain(g, w, h, 500, 9801, ['rgba(60,60,60,0.06)', 'rgba(255,255,255,0.10)']);
  }, { side: THREE.DoubleSide, roughness: 0.7 });
  defMat('ocSkirt', 64, 64, [4, 2], (g, w, h) => { g.fillStyle = '#8f9496'; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(40,50,55,0.25)'; for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 2, h); grain(g, w, h, 150, 9802, ['rgba(40,40,40,0.1)']); });
  // the Assessorato: pale peach-ochre wall, strong cream piers every bay, white band every two floors, wide window pairs with dark frames, a grey shutter box over each, small pale AC boxes under most
  // (tile 4.8 m x 6.08 m = one bay, two floors of 3.04 m)
  defMat('ocAssess', 256, 256, [4.8, 6.08], (g, w, h) => {
    const mw = w / 4.8, mh = h / 6.08, r = RNG(9803);
    g.fillStyle = '#e9cc9a'; g.fillRect(0, 0, w, h); grain(g, w, h, 700, 9803, ['rgba(140,95,50,0.07)', 'rgba(255,240,200,0.10)'], 2);
    g.fillStyle = '#f6ecd0'; g.fillRect(0, 0, 0.95 * mw, h);                       // the pier (half of it on each side of the tile)
    g.fillStyle = 'rgba(120,90,50,0.35)'; g.fillRect(0.95 * mw, 0, 2, h); g.fillRect(0, 0, 2, h);
    for (let f = 0; f < 2; f++) {
      const y0 = f * 3.04 * mh;
      for (const x0 of [1.3, 3.15]) {
        const x = x0 * mw, y = y0 + 0.95 * mh, ww = 1.6 * mw, hh = 1.75 * mh;
        g.fillStyle = '#8e9296'; g.fillRect(x - 3, y0 + 0.55 * mh, ww + 6, 0.4 * mh);          // roller shutter box
        g.fillStyle = '#2f353c'; g.fillRect(x - 4, y - 3, ww + 8, hh + 6);                     // dark frame
        g.fillStyle = '#7d93a8'; g.fillRect(x, y, ww, hh);
        g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect(x, y, ww * 0.4, hh * 0.4);
        g.fillStyle = '#2f353c'; g.fillRect(x + ww * 0.5 - 1, y, 3, hh);
        g.fillStyle = '#efe6cf'; g.fillRect(x - 6, y + hh + 3, ww + 12, 5);                    // sill
        if (r() < 0.75) { g.fillStyle = '#e9e9e4'; g.fillRect(x + ww * 0.25, y + hh + 9, 0.7 * mw, 0.45 * mh); g.fillStyle = 'rgba(60,60,60,0.4)'; g.fillRect(x + ww * 0.25, y + hh + 9 + 0.45 * mh - 3, 0.7 * mw, 3); }   // an AC box
      }
    }
    g.fillStyle = '#fffdf6'; g.fillRect(0, h - 10, w, 10); g.fillStyle = 'rgba(100,80,50,0.3)'; g.fillRect(0, h - 11, w, 1);   // the white band every two floors
  });
  // ground floor: grey stone, dark glazing between the piers, a canopy line, hedges in pots along the foot (tile 4.8 m x 4 m)
  defMat('ocAssessBase', 128, 64, [4.8, 4], (g, w, h) => {
    g.fillStyle = '#9d9d96'; g.fillRect(0, 0, w, h); grain(g, w, h, 250, 9804, ['rgba(40,40,40,0.14)', 'rgba(255,255,255,0.12)']);
    g.fillStyle = '#f6ecd0'; g.fillRect(0, 0, w * 0.2, h);
    g.fillStyle = '#2b363f'; g.fillRect(w * 0.28, h * 0.28, w * 0.66, h * 0.5); g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(w * 0.28, h * 0.28, w * 0.66, h * 0.1);
    g.fillStyle = '#e9e1cc'; g.fillRect(0, h * 0.14, w, 4);
    const r = RNG(9810); for (let i = 0; i < 9; i++) { g.fillStyle = r() < 0.5 ? '#3f6b35' : '#52803f'; g.beginPath(); g.arc(w * (0.05 + i * 0.11), h * 0.9, h * 0.13, 0, 6.3); g.fill(); }
  });
  // the hospital blocks: pale cream plaster, columns of small windows in groups with blank wall between, a darker band under the parapet (tile 6.4 m x 3.2 m = one bay, one floor)
  defMat('ocHosp', 128, 64, [6.4, 3.2], (g, w, h) => {
    const mw = w / 6.4, mh = h / 3.2;
    g.fillStyle = '#ddd2b9'; g.fillRect(0, 0, w, h); grain(g, w, h, 300, 9811, ['rgba(110,90,60,0.08)', 'rgba(255,250,235,0.12)']);
    for (const x0 of [0.7, 1.9, 3.1]) { g.fillStyle = '#6b7279'; g.fillRect(x0 * mw, 0.9 * mh, 0.85 * mw, 1.1 * mh); g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(x0 * mw, 0.9 * mh, 0.85 * mw, 0.3 * mh); g.fillStyle = '#c9bfa6'; g.fillRect(x0 * mw - 2, 2.0 * mh, 0.85 * mw + 4, 3); }
    g.fillStyle = 'rgba(90,75,55,0.18)'; g.fillRect(0, h - 3, w, 3);
  });
  // the green shed: dark green ribbed panels (tile 3 m), grey-green roof sheet, concrete plinth
  defMat('ocGreen', 64, 64, [3, 3], (g, w, h) => { g.fillStyle = '#3f5a43'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 8) { g.fillStyle = 'rgba(15,30,18,0.35)'; g.fillRect(x, 0, 2, h); g.fillStyle = 'rgba(150,180,150,0.12)'; g.fillRect(x + 3, 0, 1, h); } });
  defMat('ocGreyRoof', 128, 128, [6, 6], (g, w, h) => { g.fillStyle = '#7f8a83'; g.fillRect(0, 0, w, h); for (let x = 0; x < w; x += 6) { g.fillStyle = 'rgba(30,40,35,0.25)'; g.fillRect(x, 0, 2, h); } grain(g, w, h, 300, 9808, ['rgba(255,255,255,0.1)', 'rgba(30,30,30,0.1)']); }, { side: THREE.DoubleSide });
  defMat('ocConcrete', 64, 64, [3, 2], (g, w, h) => { g.fillStyle = '#a59f93'; g.fillRect(0, 0, w, h); grain(g, w, h, 200, 9809, ['rgba(60,55,45,0.15)', 'rgba(255,250,240,0.1)']); });
}

// ---- polygon helpers ----
const edgesOf = (P) => P.map((a, i) => [a, P[(i + 1) % P.length]]);
const area2 = (P) => { let s = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; } return s; };
function clipHalf(P, f, sg) {   // keep the part where sg * f(p) >= 0 (Sutherland-Hodgman, f linear)
  const out = [];
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], fa = sg * f(a), fb = sg * f(b);
    if (fa >= 0) out.push(a);
    if ((fa >= 0) !== (fb >= 0)) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  }
  return out;
}
// a triangle list as a part: tris of [[x,y,z]x3], uv from uvf(p), flat normals
function trisPart(key, tris, uvf, o = {}) {
  const pos = [], uv = [];
  for (const t of tris) for (const p of t) { pos.push(p[0], p[1], p[2]); const u = uvf(p); uv.push(u[0], u[1]); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
  part(key, g, { uv: 'keep', ...o });
}
// a hall under a gable roof whose ridge runs along the footprint's long axis; the walls rise to the roof line (so the gable ends close), eaves flat at eaveH above the mean ground
function gableHall(P, o) {
  const ob = obb(P), ux = ob.ux, uz = ob.uz, vx = ob.vx, vz = ob.vz, cx = ob.cx, cz = ob.cz;
  const vOf = (p) => (p[0] - cx) * vx + (p[1] - cz) * vz, uOf = (p) => (p[0] - cx) * ux + (p[1] - cz) * uz;
  const hw = Math.max(...P.map(p => Math.abs(vOf(p)))) + 0.01;
  let sum = 0; for (const p of P) sum += groundY(p[0], p[1]); const eaveY = sum / P.length + o.eave, lo = Math.min(...P.map(p => groundY(p[0], p[1])));
  const rf = (p) => eaveY + o.rise * (1 - Math.abs(vOf(p)) / hw);
  const ccw = area2(P) > 0;
  // walls: one quad per edge, bottom on the ground (a little under), top on the roof line
  const wt = [], tm = o.wallTile;
  for (const [a, b] of edgesOf(P)) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05) continue;
    const ya = groundY(a[0], a[1]) - 0.5, yb = groundY(b[0], b[1]) - 0.5, ta = rf(a), tb = rf(b);
    const A0 = [a[0], ya, a[1]], B0 = [b[0], yb, b[1]], A1 = [a[0], ta, a[1]], B1 = [b[0], tb, b[1]];
    // outward = to the right of the walking direction for a counter-clockwise ring in (x, z) with z south... decided by the ring's sign
    const q = ccw ? [[A0, A1, B1], [A0, B1, B0]] : [[A0, B1, A1], [A0, B0, B1]];
    wt.push(...q.map(t => t.map(p => { const s = Math.hypot(p[0] - a[0], p[2] - a[1]); return [p[0], p[1], p[2], s]; })));
  }
  trisPart(o.wallKey, wt.map(t => t.map(p => [p[0], p[1], p[2]])), (p) => { let best = 0, bd = 1e9; const s = Math.hypot(p[0], p[2]); best = s; return [(p[0] + p[2]) / tm[0], p[1] / tm[1]]; }, { c: o.wallTint, noao: true });
  // roof: split along the ridge, each half is one plane
  const ridge = (p) => vOf(p);
  for (const sg of [-1, 1]) {
    const H = clipHalf(P, ridge, sg); if (H.length < 3) continue;
    const idx = THREE.ShapeUtils.triangulateShape(H.map(p => new THREE.Vector2(p[0], p[1])), []);
    const tris = idx.map(t => t.map(i => [H[i][0], rf(H[i]), H[i][1]]));
    // make every triangle face up
    for (const t of tris) { const ax = t[1][0] - t[0][0], az = t[1][2] - t[0][2], bx_ = t[2][0] - t[0][0], bz = t[2][2] - t[0][2]; if (ax * bz - az * bx_ > 0) { const x = t[1]; t[1] = t[2]; t[2] = x; } }
    trisPart(o.roofKey, tris, (p) => [uOf([p[0], p[2]]) / o.roofTile[0], Math.abs(vOf([p[0], p[2]])) / o.roofTile[1]], { noao: true, c: o.roofTint });
  }
  return { lo, eaveY };
}

// ---- Il Pallone ----
function buildPallone() {
  mats();
  const ob = obb(PALLONE), nx = ob.vx, nz = ob.vz, gy = PALLONE.reduce((s, p) => Math.min(s, groundY(p[0], p[1])), 1e9);
  begin(gy);
  // frame: local z along the long axis, local x across
  const M = frame(ob.cx, gy - 0.2, ob.cz, ob.ux, ob.uz);
  const a = ob.d / 2 - 0.4, b = 12.5, L = ob.w - 1, e = 9, skirt = 1.4;
  const Z = []; const N = 16; for (let i = 0; i <= N; i++) Z.push(-L / 2 + L * i / N);
  const rows = [];
  for (const z of Z) {
    const d = Math.max(0, Math.abs(z) - (L / 2 - e)) / e, s = Math.sqrt(Math.max(0, 1 - d * d)), row = [];
    for (let k = 0; k <= 14; k++) { const th = PI * k / 14; row.push([Math.cos(th) * a * s, skirt + Math.sin(th) * (b - skirt) * Math.max(s, 0.001) + (s < 0.01 ? 0 : 0), z]); }
    rows.push(row);
  }
  gridMesh('ocDome', rows, (i, j, p) => [Z[i] / 8, j / 14 * PI * a / 8], { M });
  // the low skirt all round
  prism('ocSkirt', PALLONE, gy - 0.5, gy + skirt + 0.2, {});
  const o = end('Il Pallone');
  o.userData.solids = [[PALLONE.flat(), null, gy + b]];
  return o;
}

// ---- Assessorato della Salute ----
function buildAssess() {
  mats();
  const rings = [ASSESS, ASSESS_E]; let lo = 1e9; for (const P of rings) for (const p of P) lo = Math.min(lo, groundY(p[0], p[1]));
  begin(lo);
  const top = lo + 29;
  for (const P of rings) {
    const yb = Math.min(...P.map(p => groundY(p[0], p[1]))) + 4.2;
    prism('ocAssessBase', P, lo - 1, yb, {});
    prism('ocAssess', P, yb, top, {});
    prism('flat', P, top, top + 0.15, { c: '#8f8a82', noao: true });
    // cream parapet band and the stepped caps on top of the piers, along the long outer edges
    for (const [a, b] of edgesOf(P)) {
      const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < 3) continue;
      const sgn = area2(P) > 0 ? 1 : -1, ox = dz / L * sgn, oz = -dx / L * sgn;   // outward normal
      const M = frame((a[0] + b[0]) / 2, top, (a[1] + b[1]) / 2, ox, oz);
      bx('flat', M, -L / 2, L / 2, 0, 0.9, -0.3, 0.05, { c: '#e6d9b4', noao: true });
      if (L > 14) for (let s = -L / 2 + 3.6; s < L / 2 - 2; s += 7.2) bx('flat', M, s - 0.55, s + 0.55, 0.9, 1.8, -0.5, 0.35, { c: '#e6d9b4', noao: true });
      if (L > 14) bx('flat', M, -L / 2 + 0.5, L / 2 - 0.5, yb - top - 0.4, yb - top, 0, 2.8, { c: '#d8d1bd', noao: true });   // a canopy over the ground floor
    }
  }
  const o = end('Assessorato Salute');
  o.userData.solids = rings.map(P => [P.flat(), null, top]);
  return o;
}

// ---- the green shed ----
function buildShedNenni() {
  mats(); begin(Math.min(...SHED_NENNI.map(p => groundY(p[0], p[1]))) - 1);
  gableHall(SHED_NENNI, { eave: 3.6, rise: 2.4, wallKey: 'ocGreen', roofKey: 'ocGreyRoof', wallTile: [3, 3], roofTile: [6, 6] });
  const o = end('Capannone di Via Pietro Nenni');
  o.userData.solids = [[SHED_NENNI.flat(), null, Math.max(...SHED_NENNI.map(p => groundY(p[0], p[1]))) + 10]];
  return o;
}

// ---- Ospedale Cervello: the two hospital blocks (OSM w669391949, w1408271224) ----
function buildHosp() {
  mats();
  const rings = [[HOSP_A, 21.4], [HOSP_B, 15]]; let lo = 1e9; for (const [P] of rings) for (const p of P) lo = Math.min(lo, groundY(p[0], p[1]));
  begin(lo);
  for (const [P, H] of rings) {
    const y0 = Math.min(...P.map(p => groundY(p[0], p[1]))) - 0.5, top = y0 + 0.5 + H;
    prism('ocHosp', P, y0 - 1, top, {});
    prism('flat', P, top, top + 0.15, { c: '#8f8a82', noao: true });
    for (const [a, b] of edgesOf(P)) { const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < 2) continue; const sg = area2(P) > 0 ? 1 : -1; bx('flat', frame((a[0] + b[0]) / 2, top, (a[1] + b[1]) / 2, dz / L * sg, -dx / L * sg), -L / 2, L / 2, 0, 0.8, -0.25, 0.05, { c: '#cfc5ad', noao: true }); }
  }
  const o = end('Ospedale Cervello');
  o.userData.solids = rings.map(([P, H]) => [P.flat(), null, lo + H + 1]);
  return o;
}

const at = (P) => centroid(P);
// Marinas under Monte Pellegrino (12 Dec, coast lane): the Arenella harbour and the Acquasanta marina (Villa Igiea). Their finger pontoons are mapped (OSM 'pier' lines in the tiles) and drawn, but
// no boat lay at any of them. The Esri World Imagery aerial (looked at, not stored) shows every pontoon with white and a few blue or red motor boats and gozzi moored stern-to along both sides, nose out,
// two or three boats to a berth gap. Drawn here: small closed hulls (a pointed deck, a cabin box) at the mapped pontoons, 4.4 m apart, skipping some berths (far fewer than the aerial shows, for the triangle budget), only where the ground is under water.
// Not verified: the real boats, their count or sizes (the aerial only shows white hulls about 6 to 10 m long); the long mole lines (over 110 m) are left bare.
const PIERS = {
  A: [[1257, -3967, 1253, -3958], [1313, -3932, 1299, -3932], [1315, -3973, 1300, -3974], [1318, -4012, 1303, -4013], [1222, -3992, 1248, -4000], [1201, -3908, 1230, -3891], [1308, -3843, 1272, -3846], [1310, -3874, 1274, -3877], [1312, -3907, 1276, -3910], [1182, -3877, 1212, -3855], [1305, -3804, 1268, -3806], [1262, -3753, 1301, -3750], [1220, -3946, 1256, -3931], [1177, -3758, 1224, -3754], [1229, -3979, 1257, -3967, 1267, -3990], [1176, -3805, 1232, -3798], [1164, -3815, 1176, -3812, 1176, -3805, 1171, -3758]],
  Q: [[972, -3238, 989, -3225], [911, -3047, 939, -3036], [900, -3017, 928, -3007], [923, -3083, 952, -3073], [934, -3266, 960, -3247], [855, -3125, 904, -3102], [664, -3128, 701, -3119, 724, -3116, 727, -3116], [827, -3098, 891, -3069], [776, -3000, 854, -2969], [927, -3275, 1000, -3223], [680, -3038, 776, -3000], [892, -2905, 872, -2913, 900, -2994]],
};
const SKIP = { A: 0.82, Q: 0.8 };   // the share of berths left empty: the aerial shows nearly all full, this keeps each harbour near 1,500 to 2,000 triangles
const HULLS = ['#f4f2ec', '#f4f2ec', '#f4f2ec', '#e9e6dc', '#f4f2ec', '#2f5ea8', '#f4f2ec', '#c0392b', '#dcdad2'];
function buildMarina(key, ti, tj) {
  initShared();
  begin(0);
  const r = RNG(9930 + ti * 31 + tj * 7), T = 500;
  const hull = (x, z, nx, nz, L, W, c) => {
    const M = frame(x, 0, z, nx, nz), h = L / 2, w = W / 2;
    prism('flat', [[-w, -h], [w, -h], [w * 0.92, h * 0.1], [w * 0.45, h * 0.72], [0, h], [-w * 0.45, h * 0.72], [-w * 0.92, h * 0.1]], -0.45, 0.55, { M, c });
    bx('flat', M, -w * 0.62, w * 0.62, 0.55, 1.35, -h * 0.35, h * 0.2, { c: '#e9e7e0' });
    bx('flat', M, -w * 0.55, w * 0.55, 0.85, 1.05, h * 0.2, h * 0.22, { c: '#2c3a44' });
  };
  for (const line of PIERS[key]) {
    const p = pairsOf(line);
    for (let i = 0; i < p.length - 1; i++) {
      const [ax, az] = p[i], [bx_, bz] = p[i + 1], len = Math.hypot(bx_ - ax, bz - az), tx = (bx_ - ax) / len, tz = (bz - az) / len;
      for (const side of [1, -1]) {
        const nx = -tz * side, nz = tx * side;
        for (let t = 2.2; t < len - 1.2; t += 4.4) {
          if (r() < SKIP[key]) continue;
          const L = 6.4 + r() * 3.6, W = L * 0.34, x = ax + tx * t + nx * (2.9 + L / 2), z = az + tz * t + nz * (2.9 + L / 2);
          if (Math.floor(x / T) !== ti || Math.floor(z / T) !== tj) continue;
          if (groundY(x, z) > -0.8 || groundY(x + nx * L / 2, z + nz * L / 2) > -0.8 || groundY(x - nx * L / 2, z - nz * L / 2) > -0.6) continue;
          hull(x, z, nx, nz, L, W, HULLS[(r() * HULLS.length) | 0]);
        }
      }
    }
  }
  const G = end('Marina boats ' + key + ' ' + ti + '_' + tj); return G;
}

// The railway (outskirts pass, northern borgate sub-lane). The tiles carry no railway at all, so the Palermo-Trapani line, which runs on the surface from La Malfa station (Via Spadolini) out
// to Tommaso Natale and for a short stretch at the San Lorenzo Colli station and at Resuttana, was bare ground under the station canopies of src/landmarks/lmc-culture.js. Tracks are OSM's
// (src/landmarks/rail-cn-data.js); seen on the Esri aerial as a double track with contact-line masts at La Malfa and Via Cardillo, and in Mapillary 2832122597002482 (the San Lorenzo Colli level
// crossing: ballast, sleepers and rails behind the barrier). Drawn as src/landmarks/lmc-out-sud.js draws the yards: a ballast strip with sleepers and rails painted on it, laid on the ground.
// Not drawn: contact-line masts and wires, platforms and the barriers of the crossing (no photo of their form here), the tunnel stretches.
const RAIL_STEP = 15, RAIL_CELL = 250, RAIL_W = 4.2;
function railMat() {
  mats();
  const r = RNG(9811);
  defMat('ocRail', 128, 96, [RAIL_W, 3], (g, w, h) => {   // 32 px per metre both ways; canvas y runs along the track
    g.clearRect(0, 0, w, h);
    for (let y = 0; y < h; y++) {   // ballast: a ragged edge on each side, mid grey with stones
      const a = 4 + ((y * 37) % 11) * 1.3, b = w - 4 - ((y * 53) % 9) * 1.3;
      g.fillStyle = y % 5 < 2 ? '#a19e95' : '#96938a'; g.fillRect(a, y, b - a, 1);
    }
    for (let i = 0; i < 900; i++) { g.fillStyle = r() < 0.5 ? 'rgba(205,200,188,0.5)' : 'rgba(60,56,50,0.45)'; g.fillRect(8 + r() * (w - 16), r() * h, 1 + r() * 2, 1 + r() * 2); }
    for (let k = 0; k < 5; k++) { const y = k * 19.2 + 4;   // a concrete sleeper every 0.6 m, 2.6 m long and 0.26 m wide
      g.fillStyle = '#bdb9ad'; g.fillRect(22, y, 84, 8); g.fillStyle = 'rgba(40,36,30,0.35)'; g.fillRect(22, y + 7, 84, 1); }
    for (const x of [64 - 23, 64 + 23]) { g.fillStyle = '#3e3b37'; g.fillRect(x - 1.5, 0, 3, h); g.fillStyle = '#a5a29a'; g.fillRect(x - 0.5, 0, 1, h); }   // two rails, 1.435 m apart
    g.fillStyle = 'rgba(110,80,60,0.10)'; g.fillRect(64 - 23 - 2, 0, 5, h); g.fillRect(64 + 23 - 2, 0, 5, h);
  }, { alphaTest: 0.5, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, noShadow: true, side: THREE.DoubleSide });
}
const RAIL_CELLS = new Map();
RAILS_CN.forEach((pl, wi) => {
  let along = 0;
  for (let i = 0; i + 3 < pl.length; i += 2) {
    const ax = pl[i], az = pl[i + 1], bx_ = pl[i + 2], bz = pl[i + 3], L = Math.hypot(bx_ - ax, bz - az), n = Math.max(1, Math.ceil(L / RAIL_STEP));
    for (let k = 0; k < n; k++) {
      const x0 = ax + (bx_ - ax) * k / n, z0 = az + (bz - az) * k / n, x1 = ax + (bx_ - ax) * (k + 1) / n, z1 = az + (bz - az) * (k + 1) / n;
      const key = Math.floor((x0 + x1) / 2 / RAIL_CELL) + ',' + Math.floor((z0 + z1) / 2 / RAIL_CELL);
      let a = RAIL_CELLS.get(key); if (!a) RAIL_CELLS.set(key, a = []);
      a.push([x0, z0, x1, z1, wi, (along + L * k / n) / 3]);
    }
    along += L;
  }
});
function buildRails(key) {
  railMat();
  const pcs = RAIL_CELLS.get(key), pos = [], uv = [], nor = [];
  begin(Math.min(...pcs.map(q => groundY(q[0], q[1]))) - 1);
  for (const [x0, z0, x1, z1, wi, v0] of pcs) {
    const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, nx = -uz * RAIL_W / 2, nz = ux * RAIL_W / 2, e = 0.25;   // a quarter metre of overlap hides the gap at a bend
    const ax = x0 - ux * e, az = z0 - uz * e, bx_ = x1 + ux * e, bz = z1 + uz * e, eps = 0.07 + (wi % 7) * 0.004, v1 = v0 + (L + 2 * e) / 3;
    const c = [[ax + nx, az + nz, 0, v0 - e / 3], [ax - nx, az - nz, 1, v0 - e / 3], [bx_ - nx, bz - nz, 1, v1 - e / 3], [bx_ + nx, bz + nz, 0, v1 - e / 3]];
    for (const i of [0, 2, 1, 0, 3, 2]) { const q = c[i]; pos.push(q[0], groundY(q[0], q[1]) + eps, q[1]); uv.push(q[2], q[3]); nor.push(0, 1, 0); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  part('ocRail', g, { uv: 'keep', noao: true });
  return end('Binari nord ' + key);
}
const RAIL_LM = [...RAIL_CELLS.keys()].map(key => { const [i, j] = key.split(',').map(Number); return { name: 'Binari Trapani-Palermo, riquadro ' + key, x: (i + 0.5) * RAIL_CELL, z: (j + 0.5) * RAIL_CELL, radius: 180, skipIds: [], build: () => buildRails(key) }; });

export const OUT_CENTRO_NORD = [
  ...RAIL_LM,
  { name: 'Ospedale Cervello, padiglioni', x: at(HOSP_A)[0], z: at(HOSP_A)[1], radius: 40, skipIds: ['w669391949', 'w1408271224'], build: buildHosp },
  { name: 'Il Pallone, Viale del Fante', x: at(PALLONE)[0], z: at(PALLONE)[1], radius: 50, skipIds: ['w318106875'], build: buildPallone },
  { name: 'Assessorato Regionale della Salute', x: at(ASSESS)[0], z: at(ASSESS)[1], radius: 40, skipIds: ['w279167816', 'w279167281'], build: buildAssess },
  { name: 'Capannone di Via Pietro Nenni', x: at(SHED_NENNI)[0], z: at(SHED_NENNI)[1], radius: 45, skipIds: ['w280093691'], build: buildShedNenni },
  { name: 'Arenella harbour, moored boats', x: 1250, z: -3880, radius: 200, skipIds: [], build: () => buildMarina('A', 2, -8) },
  { name: 'Acquasanta marina, moored boats (south)', x: 880, z: -3090, radius: 200, skipIds: [], build: () => buildMarina('Q', 1, -7) },
  { name: 'Acquasanta marina, moored boats (north)', x: 880, z: -2960, radius: 120, skipIds: [], build: () => buildMarina('Q', 1, -6) },
];
