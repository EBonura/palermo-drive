// Outskirts lane "centro-nord" (12 Dec 2026): north-west of the centre, round Viale Regione Siciliana. Four things the generic builder drew wrong, each laid on its OSM footprint
// (as baked in the tiles) and built with the landmark kit (src/landmarks/lmc-kit.js). Photo sources are Mapillary street photos, looked at and not copied (ids in brackets).
//   Il Pallone (OSM w318106875, "Ex centro stampa Mondiali '90 detto Il Pallone", Viale del Fante by the Favorita): drawn as a 4 m box on an empty lot. The photos (462680005010460,
//     751426108908696, 798661827690538, 971898013606763) show a long barrel-vaulted air hall in white membrane with pale blue diagonal bands, rounded ends, a low grey skirt and a
//     chain-link fence. Not verified: its real height (drawn 12.5 m at the crown, a guess from the photos), the colours of the far side, what the teal-roofed hall behind it is.
//   Assessorato Regionale della Salute (OSM w279167816, Piazza Ottavio Ziino): drawn as a cream block with balconies. The photos (316450023320316, 297473491936320, 478818816777570,
//     740368489991615) show an ochre nine-storey slab, no balconies, window pairs between cream piers that carry small stepped caps above the roof, thin white string courses
//     every two floors, and a lower ground floor with a canopy and glazing. Not verified: the back and the east side (taken as the front repeated), the exact height steps of the wings.
//   The railway shed on Via della Ferrovia a San Lorenzo (OSM w280093572, 17,000 m2): drawn as a 12 m flat slab with a bare pale roof. The photos (851421812121501, 298102148596155)
//     show a tan brick wall about 3 m high and, behind it, a low pitched roof of rusted corrugated sheet. Drawn as a gable on the footprint's long axis; lidar gives the roof median
//     (12.3 m above ground), so the eaves and ridge are set to average that. Not verified: whether it is one hall or several bays, the north end.
//   The green shed on Via Pietro Nenni (OSM w784305265): drawn as an 11 m block with windows. The photos (979913979244442, 793675341536674, 981684020335444) show a long shed clad in
//     dark green corrugated panels over a low concrete plinth, under a grey-green corrugated roof. Drawn as a low gable. Not verified: the height (no lidar here), the far sides.
// No signs, no brands. The generic buildings are left out (skipIds) and their collision walls stay.
import * as THREE from 'three';
import { PI, bx, cyl, defMat, prism, part, frame, groundY, initShared, begin, end, gridMesh, obb, centroid, RNG } from './lmc-kit.js';

const PALLONE = [[-1710.7, -3941.0], [-1672.8, -3959.9], [-1644.4, -3903.6], [-1682.4, -3884.8]];
const ASSESS = [[-2074.3, -1704.7], [-2064.2, -1673.0], [-2081.8, -1667.5], [-2085.1, -1677.2], [-2079.3, -1679.0], [-2082.3, -1689.9], [-2081.8, -1690.0], [-2082.3, -1691.6], [-2083.1, -1694.1], [-2091.4, -1693.9], [-2091.4, -1700.9], [-2091.4, -1704.3]];
const ASSESS_E = [[-2072.5, -1707.7], [-2070.3, -1700.8], [-2068.0, -1693.3], [-2067.2, -1691.0], [-2065.0, -1683.8], [-2061.0, -1671.3], [-2081.0, -1665.2], [-2081.8, -1667.5], [-2064.2, -1673.0], [-2074.3, -1704.7], [-2091.4, -1704.3], [-2091.4, -1706.9]];
const SHED_FERR = [[-3912.3, -5164.4], [-3887.5, -5110.0], [-3865.8, -5119.8], [-3855.7, -5097.7], [-3851.2, -5099.7], [-3846.4, -5089.1], [-3844.6, -5089.9], [-3839.4, -5078.6], [-3846.1, -5075.5], [-3787.5, -4947.0], [-3783.4, -4938.0], [-3805.8, -4927.8], [-3810.7, -4938.6], [-3854.9, -4918.6], [-3900.0, -5017.6], [-3904.1, -5026.5], [-3957.6, -5143.8]];
const SHED_NENNI = [[-3632.5, -4422.0], [-3549.7, -4484.6], [-3508.2, -4430.5], [-3591.0, -4367.9]];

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
  // the Assessorato: ochre wall, cream piers every 7.2 m, two windows per bay and floor, a thin white band every two floors (tile 7.2 m x 6.08 m = two floors of 3.04 m)
  defMat('ocAssess', 256, 256, [7.2, 6.08], (g, w, h) => {
    const mw = w / 7.2, mh = h / 6.08;
    g.fillStyle = '#e2c07a'; g.fillRect(0, 0, w, h); grain(g, w, h, 900, 9803, ['rgba(120,80,30,0.07)', 'rgba(255,235,170,0.08)'], 2);
    g.fillStyle = '#efdfb2'; g.fillRect(0, 0, 0.55 * mw, h); g.fillRect(w - 0.55 * mw, 0, 0.55 * mw, h); g.fillStyle = 'rgba(150,110,50,0.25)'; g.fillRect(0.55 * mw, 0, 2, h); g.fillRect(w - 0.55 * mw - 2, 0, 2, h);
    for (let f = 0; f < 2; f++) {
      const y0 = f * 3.04 * mh;
      for (const x0 of [1.45, 4.3]) {
        const x = x0 * mw, y = y0 + 0.75 * mh, ww = 1.3 * mw, hh = 1.2 * mh;
        g.fillStyle = '#f0e9d6'; g.fillRect(x - 3, y - 3, ww + 6, hh + 6);   // frame
        g.fillStyle = '#5d7690'; g.fillRect(x, y, ww, hh);                  // glass
        g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(x, y, ww * 0.45, hh * 0.35);
        g.fillStyle = '#c9c1ad'; g.fillRect(x + ww * 0.48, y, 2, hh);       // mullion
        g.fillStyle = '#efe8d4'; g.fillRect(x - 6, y + hh + 3, ww + 12, 4);  // sill
        if (f === 1) { g.fillStyle = '#d8d3c4'; g.fillRect(x - 2, y - 1, ww + 4, 0.3 * mh); }   // a roller shutter box here and there
      }
    }
    g.fillStyle = '#fbf8ee'; g.fillRect(0, h - 9, w, 9);
  });
  // ground floor: grey stone base with dark glazing between the piers (tile 7.2 m x 4 m)
  defMat('ocAssessBase', 128, 64, [7.2, 4], (g, w, h) => {
    g.fillStyle = '#a7a79f'; g.fillRect(0, 0, w, h); grain(g, w, h, 250, 9804, ['rgba(40,40,40,0.12)', 'rgba(255,255,255,0.12)']);
    g.fillStyle = '#e6cf94'; g.fillRect(0, 0, w * 0.1, h);
    g.fillStyle = '#34444f'; g.fillRect(w * 0.16, h * 0.3, w * 0.76, h * 0.55); g.fillStyle = 'rgba(255,255,255,0.2)'; g.fillRect(w * 0.16, h * 0.3, w * 0.76, h * 0.12);
    g.fillStyle = '#f0e9d6'; g.fillRect(0, h * 0.18, w, 3);   // the canopy line
  });
  // the railway shed: tan brick (tile 4 m), rusted corrugated sheet with streaks of paler sheet (tile 6 m, ribs every 0.4 m running down the slope)
  defMat('ocBrick', 128, 128, [4, 4], (g, w, h) => {
    g.fillStyle = '#b39e6f'; g.fillRect(0, 0, w, h); const r = RNG(9805);
    for (let y = 0; y < h; y += 8) for (let x = (y / 8) % 2 ? 0 : 8; x < w; x += 16) { g.fillStyle = `rgba(${r() < 0.5 ? '90,70,40' : '230,210,160'},0.14)`; g.fillRect(x + 1, y + 1, 14, 6); }
    g.fillStyle = 'rgba(70,55,30,0.35)'; for (let y = 0; y < h; y += 8) g.fillRect(0, y, w, 1);
  });
  defMat('ocRust', 128, 128, [6, 6], (g, w, h) => {
    g.fillStyle = '#6f3a2b'; g.fillRect(0, 0, w, h); const r = RNG(9806);
    for (let x = 0; x < w; x += 4) { g.fillStyle = `rgba(${r() < 0.3 ? '200,170,140' : '60,25,15'},${0.1 + r() * 0.25})`; g.fillRect(x, 0, 2, h); }
    for (let i = 0; i < 5; i++) { g.fillStyle = 'rgba(196,160,128,0.28)'; g.fillRect(r() * w, 0, 3 + r() * 5, h); }
    grain(g, w, h, 300, 9807, ['rgba(40,15,10,0.18)']);
  }, { side: THREE.DoubleSide });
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
      if (L > 14) bx('flat', M, -L / 2 + 0.5, L / 2 - 0.5, yb - top - 0.2, yb - top, 0, 2.4, { c: '#d8d1bd', noao: true });   // a canopy over the ground floor
    }
  }
  const o = end('Assessorato Salute');
  o.userData.solids = rings.map(P => [P.flat(), null, top]);
  return o;
}

// ---- the railway shed ----
function buildShedFerr() {
  mats(); begin(Math.min(...SHED_FERR.map(p => groundY(p[0], p[1]))) - 1);
  gableHall(SHED_FERR, { eave: 8.5, rise: 5.5, wallKey: 'ocBrick', roofKey: 'ocRust', wallTile: [4, 4], roofTile: [6, 6] });
  const o = end('Capannone di Via della Ferrovia a San Lorenzo');
  o.userData.solids = [[SHED_FERR.flat(), null, Math.max(...SHED_FERR.map(p => groundY(p[0], p[1]))) + 12]];
  return o;
}
// ---- the green shed ----
function buildShedNenni() {
  mats(); begin(Math.min(...SHED_NENNI.map(p => groundY(p[0], p[1]))) - 1);
  gableHall(SHED_NENNI, { eave: 6, rise: 4, wallKey: 'ocGreen', roofKey: 'ocGreyRoof', wallTile: [3, 3], roofTile: [6, 6] });
  const o = end('Capannone di Via Pietro Nenni');
  o.userData.solids = [[SHED_NENNI.flat(), null, Math.max(...SHED_NENNI.map(p => groundY(p[0], p[1]))) + 10]];
  return o;
}

const at = (P) => centroid(P);
export const OUT_CENTRO_NORD = [
  { name: 'Il Pallone, Viale del Fante', x: at(PALLONE)[0], z: at(PALLONE)[1], radius: 50, skipIds: ['w318106875'], build: buildPallone },
  { name: 'Assessorato Regionale della Salute', x: at(ASSESS)[0], z: at(ASSESS)[1], radius: 40, skipIds: ['w279167816', 'w279167281'], build: buildAssess },
  { name: 'Capannone di Via della Ferrovia a San Lorenzo', x: at(SHED_FERR)[0], z: at(SHED_FERR)[1], radius: 150, skipIds: ['w280093572'], build: buildShedFerr },
  { name: 'Capannone di Via Pietro Nenni', x: at(SHED_NENNI)[0], z: at(SHED_NENNI)[1], radius: 70, skipIds: ['w784305265'], build: buildShedNenni },
];
