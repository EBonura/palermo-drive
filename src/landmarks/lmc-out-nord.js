// Outskirts lane "nord" (12 Dec 2026): a few recognisable buildings of the north of Palermo that the tiles drew as generic blocks, built with the landmark kit (src/landmarks/lmc-kit.js).
// Footprints are the OSM ones as baked in the tiles. Photos were looked at only for shapes, colours and proportions (Wikimedia Commons unless said), nothing is copied:
//   Chiesa di San Giovanni Battista, Tommaso Natale (OSM w87015595): "Chiesa S. Giovanni Battista a Tommaso Natale.jpg" (the front: pediment over a plain entablature, four pilasters,
//     a big semicircular window over the door, two small arched niches, the clock tower on the left). The front is the short edge towards Piazza Tommaso Natale. Not seen: the sides and
//     the apse (plain plaster here), the door leaves, the interior; the heights are read from the photo and the OSM height (11.8 m).
//   Stazione di Tommaso Natale (w285440179): "Stazione Tommaso Natale - 2021 01.jpg", "Palermo - stazione di Tommaso Natale - 02.jpg" (yellow plaster, pink string courses and pink arched
//     hoods over the doors and the green shuttered windows, a pink eaves band). The lettering on the band is not drawn. Not seen: the platform side and the roof.
//   Torre 1 and torre 2 of Sferracavallo (w699195096, w699195095): no model (a lattice of window ribbons read worse than the generic tower); they only take the cream plaster of Mapillary 219466336349714
//     through src/buildings/out-nord-specs.js.
//   Monument to Santi Cosma e Damiano on the little harbour of Sferracavallo (OSM node monument at -7505.6, -9213.1): "San cosma e san Damiano a Sferracavallo 2012.jpg", "Sferracavallo (8).jpg",
//     "Sferracavallo (40284431924).jpg": a white notched stele with rust coloured steel beams and a lamp bracket, the two bronze saints standing before it, on a stone base inside an iron railing.
//     Not seen: the back of the stele and its inscriptions.
import * as THREE from 'three';
import { paintAssemblyBay, paintAssemblyRoof } from '../buildings/shipyard-walls.js';
import '../buildings/out-nord-specs.js';   // (colours read off street photos, added to PHOTO_COL)
import { TREE_CLEAR, WEED_CLEAR } from '../props/tree-clear.js';
import { HALL_YARDS } from '../city/hall-yards.js';
for (const c of HALL_YARDS) { TREE_CLEAR.push(c); WEED_CLEAR.push(c); }   // the yards of the restyled halls all over the city
// the middle of the two biggest lorry yards, beyond the reach of those cells (Brancaccio; the logistics halls at Uditore): tarmac and trailers on the aerial
for (const c of [[1816, 2941, 38], [-3970, -2322, 40], [-3861, -2389, 25], [-3890, -2400, 25]]) { TREE_CLEAR.push(c); WEED_CLEAR.push(c); }
import { PI, bx, box, cyl, sphere, panel, extrude, prism, gable, begin, end, defMat, frame, groundY, initShared, pairsOf, obb, noiseDots, streaks, RNG, rail, pyramid } from './lmc-kit.js';

const FP_CHURCH = [[-6438.3, -8088.0], [-6423.6, -8101.9], [-6419.3, -8102.8], [-6416.8, -8100.2], [-6416.8, -8097.4], [-6418.4, -8094.0], [-6431.8, -8080.7]];
const FP_STATION = [[-6409.6, -8238.8], [-6398.8, -8227.6], [-6399.6, -8226.9], [-6405.2, -8221.9], [-6415.8, -8232.8]];
const MON = [-7505.6, -9213.1];

const gOf = (P) => { let lo = 1e9, s = 0; for (const p of P) { const y = groundY(p[0], p[1]); lo = Math.min(lo, y); s += y; } return { lo, avg: s / P.length }; };

let MATS = false;
function mats() {
  if (MATS) return; MATS = true; initShared();
  const grain = (g, w, h, n, seed, a = 0.07) => { const r = RNG(seed); for (let i = 0; i < n; i++) { g.fillStyle = r() < 0.5 ? `rgba(70,50,25,${a})` : `rgba(255,250,235,${a})`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); } };
  // ---- the church of Tommaso Natale ----
  defMat('onSand', 128, 128, [4, 4], (g, w, h) => { g.fillStyle = '#e0c68e'; g.fillRect(0, 0, w, h); grain(g, w, h, 500, 9801); });
  defMat('onCream', 64, 64, [3, 3], (g, w, h) => { g.fillStyle = '#efdcae'; g.fillRect(0, 0, w, h); grain(g, w, h, 150, 9804, 0.05); });
  const SAND = '#e0c68e', CREAM = '#efdcae', SHADE = 'rgba(80,55,25,0.3)';
  const archP = (g, X, Y, k, cx, y0, wd, hh, fill) => { g.beginPath(); g.moveTo(X(cx - wd / 2), Y(y0)); g.lineTo(X(cx - wd / 2), Y(y0 + hh - wd / 2)); g.arc(X(cx), Y(y0 + hh - wd / 2), wd / 2 * k, PI, 0); g.lineTo(X(cx + wd / 2), Y(y0)); g.closePath(); g.fillStyle = fill; g.fill(); };
  // the lower storey of the front, 9.8 m x 5.0 m: six pilasters, a strong entablature, the door in its surround, two niches with a white statue
  defMat('onChLow', 512, 262, [9.8, 5.0], (g, w, h) => {
    const k = w / 9.8, Y = (m) => h - m * k, X = (u) => u * k;
    g.fillStyle = SAND; g.fillRect(0, 0, w, h); grain(g, w, h, 1400, 9802);
    g.fillStyle = 'rgba(90,65,30,0.10)'; for (let m = 0.5; m < 4.0; m += 0.42) g.fillRect(0, Y(m), w, 1);   // faint ashlar courses
    g.fillStyle = '#c9ad74'; g.fillRect(0, Y(0.6), w, 0.6 * k);                                                // plinth
    for (const u of [0.25, 2.6, 3.8, 6.0, 7.2, 9.55]) { g.fillStyle = CREAM; g.fillRect(X(u - 0.25), Y(3.9), 0.5 * k, 3.3 * k); g.fillStyle = SHADE; g.fillRect(X(u + 0.25), Y(3.9), 2, 3.3 * k); g.fillStyle = '#d9c28e'; g.fillRect(X(u - 0.33), Y(3.95), 0.66 * k, 0.16 * k); }
    // entablature: architrave, frieze and a deep cornice
    g.fillStyle = CREAM; g.fillRect(0, Y(4.2), w, 0.3 * k); g.fillStyle = SAND; g.fillRect(0, Y(4.55), w, 0.35 * k); g.fillStyle = '#f2e3b8'; g.fillRect(0, Y(5.0), w, 0.45 * k);
    g.fillStyle = 'rgba(60,40,15,0.55)'; g.fillRect(0, Y(4.55) - 3, w, 4); g.fillStyle = SHADE; g.fillRect(0, Y(4.2), w, 2);
    // the door: a plain surround with a lintel, dark bronze leaves
    g.fillStyle = CREAM; g.fillRect(X(4.9 - 0.8), Y(3.0), 1.6 * k, 2.4 * k); g.fillRect(X(4.9 - 1.0), Y(3.25), 2.0 * k, 0.28 * k);
    g.fillStyle = '#394038'; g.fillRect(X(4.9 - 0.58), Y(2.85), 1.16 * k, 2.25 * k); g.fillStyle = 'rgba(150,170,120,0.25)'; g.fillRect(X(4.9 - 0.45), Y(2.6), 0.9 * k, 0.12 * k); g.fillRect(X(4.9 - 0.45), Y(1.6), 0.9 * k, 0.12 * k);
    g.fillStyle = '#2b2b2b'; for (const u of [3.95, 5.85]) g.fillRect(X(u) - 3, Y(2.1), 6, 0.5 * k);                  // the two lamps on brackets
    for (const u of [1.43, 8.37]) { archP(g, X, Y, k, u, 0.9, 1.0, 1.9, CREAM); archP(g, X, Y, k, u, 0.95, 0.72, 1.72, '#cfc8b6'); g.fillStyle = '#f1eee4'; g.fillRect(X(u) - 4, Y(2.2), 8, 1.1 * k); g.beginPath(); g.arc(X(u), Y(2.3), 5, 0, 7); g.fill(); }   // the niches
    streaks(g, w, h, 20, 9803, 0.09, 90);
  });
  // the upper tier, 5.0 m x 2.1 m: a plain wall with the big segmental window under the pediment
  defMat('onChUp', 256, 108, [5.0, 2.1], (g, w, h) => {
    const k = w / 5.0, Y = (m) => h - m * k, X = (u) => u * k;
    g.fillStyle = SAND; g.fillRect(0, 0, w, h); grain(g, w, h, 500, 9814);
    g.fillStyle = 'rgba(90,65,30,0.10)'; for (let m = 0.2; m < 2.1; m += 0.42) g.fillRect(0, Y(m), w, 1);
    g.fillStyle = CREAM; g.fillRect(0, Y(0.28), w, 0.1 * k);
    const lun = (rx, ry, fill) => { g.beginPath(); g.ellipse(X(2.5), Y(0.38), rx * k, ry * k, 0, PI, 0); g.closePath(); g.fillStyle = fill; g.fill(); };
    lun(1.46, 1.2, CREAM); lun(1.26, 1.0, '#2f393b');
    g.strokeStyle = 'rgba(200,210,205,0.4)'; g.lineWidth = 1.5; for (let a = 1; a < 8; a++) { g.beginPath(); g.moveTo(X(2.5), Y(0.38)); g.lineTo(X(2.5 + Math.cos(PI * a / 8) * 1.26), Y(0.38 + Math.sin(PI * a / 8) * 1.0)); g.stroke(); }
    g.beginPath(); g.ellipse(X(2.5), Y(0.38), 0.7 * k, 0.55 * k, 0, PI, 0); g.stroke();
    streaks(g, w, h, 8, 9815, 0.08, 40);
  });
  // the little tower on the left: the clock on its lower stage, a belfry opening above, a flat cap (1.9 m x 2.9 m)
  defMat('onChTow', 96, 146, [1.9, 2.9], (g, w, h) => {
    const k = w / 1.9, Y = (m) => h - m * k, X = (u) => u * k;
    g.fillStyle = SAND; g.fillRect(0, 0, w, h); grain(g, w, h, 160, 9816);
    g.fillStyle = CREAM; g.fillRect(0, Y(1.5), w, 0.14 * k); g.fillRect(0, Y(2.9), w, 0.2 * k); g.fillRect(0, 0, 0.12 * k, h);
    g.fillStyle = '#f2efe4'; g.beginPath(); g.arc(X(0.95), Y(0.78), 0.4 * k, 0, 7); g.fill(); g.strokeStyle = '#3a3530'; g.lineWidth = 2; g.stroke();
    g.lineWidth = 1.5; g.beginPath(); g.moveTo(X(0.95), Y(0.78)); g.lineTo(X(0.95), Y(1.08)); g.moveTo(X(0.95), Y(0.78)); g.lineTo(X(1.2), Y(0.66)); g.stroke();
    archP(g, X, Y, k, 0.95, 1.7, 0.75, 1.0, '#2d2a24'); g.fillStyle = '#6b5a3c'; g.beginPath(); g.arc(X(0.95), Y(2.0), 0.14 * k, 0, 7); g.fill();
  });
  // ---- the station: pale yellow plaster, pink brick hoods, quoins and eaves, grey doors on the ground floor, green shuttered windows above, the blue lettering between the floors ----
  const yel = '#ebd79e', pink = '#d69a9b', pinkD = '#b97a7e', grn = '#2e6b4a';
  defMat('onStPlain', 64, 64, [3, 3], (g, w, h) => { g.fillStyle = yel; g.fillRect(0, 0, w, h); grain(g, w, h, 120, 9805, 0.05); });
  defMat('onPink', 32, 32, [2, 2], (g, w, h) => { g.fillStyle = pink; g.fillRect(0, 0, w, h); grain(g, w, h, 40, 9807, 0.06); });
  // a segmental hood of pink bricks: springing at y, outer half span s, rise r (outer), thickness t, lines every voussoir
  const hood = (g, Y, X, k, cx, ys, s, r, t) => {
    const R = (s * s + r * r) / (2 * r), cy = Y(ys + r - R), a = Math.asin(s / R);
    g.fillStyle = pink; g.beginPath(); g.arc(X(cx), cy, R * k, -PI / 2 - a, -PI / 2 + a); g.arc(X(cx), cy, (R - t) * k, -PI / 2 + a, -PI / 2 - a, true); g.closePath(); g.fill();
    g.strokeStyle = pinkD; g.lineWidth = 1; for (let i = -4; i <= 4; i++) { const an = -PI / 2 + i * a / 4.4; g.beginPath(); g.moveTo(X(cx) + Math.cos(an) * R * k, cy + Math.sin(an) * R * k); g.lineTo(X(cx) + Math.cos(an) * (R - t) * k, cy + Math.sin(an) * (R - t) * k); g.stroke(); }
  };
  const quoins = (g, Y, X, k, u0, u1, y0, y1) => { let i = 0; for (let m = y0; m < y1; m += 0.42, i++) { const wd = i % 2 ? 0.3 : 0.5; g.fillStyle = pink; g.fillRect(u0 < 5 ? X(u0) : X(u1 - wd), Y(Math.min(m + 0.4, y1)), wd * k, 0.4 * k); g.fillStyle = pinkD; g.fillRect(u0 < 5 ? X(u0) : X(u1 - wd), Y(m), wd * k, 1); } };
  const PITCH = 3.85, CX = (i) => 1.925 + PITCH * i;
  // ground floor and the wing, 15.4 m x 5.0 m (40 px a metre); flip draws it from the other end, for the platform side
  const stGround = (flip, letters) => (g, w, h) => {
    if (flip) { g.translate(w, 0); g.scale(-1, 1); }
    const k = w / 15.4, Y = (m) => h - m * k, X = (u) => u * k;
    g.fillStyle = yel; g.fillRect(0, 0, w, h); grain(g, w, h, 900, 9817);
    g.fillStyle = pink; g.fillRect(0, Y(0.4), w, 0.4 * k);                                       // low plinth
    g.fillRect(0, Y(4.3), w, 0.38 * k); g.fillStyle = pinkD; g.fillRect(0, Y(4.3), w, 1);        // the string course
    g.fillStyle = pink; g.fillRect(0, Y(5.05), w, 0.1 * k);                                        // the thin line above the lettering
    for (let i = 0; i < 4; i++) {
      const c = CX(i);
      if (i === 0) { hood(g, Y, X, k, c, 2.5, 0.95, 0.5, 0.38); g.fillStyle = grn; g.beginPath(); g.moveTo(X(c - 0.45), Y(0.4)); g.lineTo(X(c - 0.45), Y(2.1)); g.arc(X(c), Y(2.1), 0.45 * k, PI, 0); g.lineTo(X(c + 0.45), Y(0.4)); g.fill(); }
      else { hood(g, Y, X, k, c, 2.65, 1.25, 0.5, 0.38); g.fillStyle = '#c9ced0'; g.fillRect(X(c - 0.65), Y(2.65), 1.3 * k, 2.25 * k); g.fillStyle = 'rgba(60,70,75,0.5)'; g.fillRect(X(c) - 1, Y(2.65), 2, 2.25 * k); g.fillRect(X(c - 0.65), Y(2.65), 1, 2.25 * k); g.fillRect(X(c + 0.65) - 1, Y(2.65), 1, 2.25 * k); }
    }
    quoins(g, Y, X, k, 0, 0.5, 0.4, 5.0); quoins(g, Y, X, k, 14.9, 15.4, 0.4, 5.0);
    if (letters && !flip) {
      const cx = 5.78 * k; g.fillStyle = '#1f4f9c'; g.font = `bold ${Math.round(0.5 * k)}px Arial, Helvetica, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText('Tommaso Natale', cx, Y(4.5));
      g.fillStyle = '#2d8f8a'; const fx = X(8.55), fy = Y(4.45); g.beginPath(); g.moveTo(fx, fy); g.lineTo(fx + 0.55 * k, fy - 0.0 * k); g.lineTo(fx + 0.72 * k, fy - 0.42 * k); g.lineTo(fx + 0.3 * k, fy - 0.42 * k); g.lineTo(fx + 0.25 * k, fy - 0.3 * k); g.lineTo(fx + 0.6 * k, fy - 0.3 * k); g.lineTo(fx + 0.62 * k, fy - 0.2 * k); g.lineTo(fx + 0.15 * k, fy - 0.2 * k); g.closePath(); g.fill();
    }
    streaks(g, w, h, 14, 9818, 0.08, 70);
  };
  // the upper floor of the three-bay block, 11.55 m x 3.1 m: three green shuttered windows under pink hoods, the pink eaves
  const stUpper = (flip) => (g, w, h) => {
    if (flip) { g.translate(w, 0); g.scale(-1, 1); }
    const k = w / 11.55, Y = (m) => h - m * k, X = (u) => u * k;
    g.fillStyle = yel; g.fillRect(0, 0, w, h); grain(g, w, h, 500, 9819);
    for (let i = 0; i < 3; i++) {
      const c = CX(i); hood(g, Y, X, k, c, 1.75, 0.95, 0.5, 0.38);
      g.fillStyle = '#d8d4c8'; g.fillRect(X(c - 0.52), Y(0.4), 1.04 * k, 0.1 * k);                 // sill
      g.fillStyle = grn; g.fillRect(X(c - 0.42), Y(1.8), 0.84 * k, 1.4 * k); g.fillStyle = 'rgba(0,0,0,0.3)'; for (let m = 0.5; m < 1.75; m += 0.11) g.fillRect(X(c - 0.42), Y(m), 0.84 * k, 1);
      g.fillStyle = '#2b2d2c'; g.fillRect(X(c - 0.42), Y(0.5), 0.84 * k, 0.1 * k);
    }
    g.fillStyle = pink; g.fillRect(0, Y(3.1), w, 0.55 * k); g.fillStyle = pinkD; g.fillRect(0, Y(2.55), w, 2);   // the eaves band
    quoins(g, Y, X, k, 0, 0.5, 0, 2.5); quoins(g, Y, X, k, 11.05, 11.55, 0, 2.5);
    streaks(g, w, h, 10, 9820, 0.08, 50);
  };
  defMat('onStG', 616, 200, [15.4, 5.0], stGround(false, true));
  defMat('onStGf', 616, 200, [15.4, 5.0], stGround(true, false));
  defMat('onStU', 462, 124, [11.55, 3.1], stUpper(false));
  defMat('onStUf', 462, 124, [11.55, 3.1], stUpper(true));
  // ---- the monument of Santi Cosma e Damiano ----
  defMat('onStele', 128, 128, [4, 4], (g, w, h) => { g.fillStyle = '#e8e4d8'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 300, 2, 9810, ['rgba(110,100,85,0.12)', 'rgba(255,255,250,0.15)']); streaks(g, w, h, 8, 9811, 0.08, 50); });
  defMat('onRust', 64, 64, [2, 2], (g, w, h) => { g.fillStyle = '#7e4a34'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 200, 2, 9812, ['rgba(40,20,10,0.25)', 'rgba(170,100,60,0.2)']); });
  defMat('onBronze', 32, 32, [1, 1], (g, w, h) => { g.fillStyle = '#7b4a2e'; g.fillRect(0, 0, w, h); noiseDots(g, w, h, 60, 1.5, 9813, ['rgba(30,15,5,0.3)', 'rgba(190,120,70,0.25)']); });
}

// ---------------------------------------------------------------------------------------------
// Chiesa di San Giovanni Battista
// ---------------------------------------------------------------------------------------------
function buildChurch() {
  mats();
  const P = FP_CHURCH, g = gOf(P), y0 = g.lo - 0.4, base = g.avg;
  begin(g.lo);
  // the front edge P6 -> P0 (9.8 m), the outward normal towards the piazza; frame F: x to the right of a viewer in the piazza, z outwards, y up from the average ground
  const a = P[6], b = P[0], nx = -0.747, nz = 0.665, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, F = frame(mx, base, mz, nx, nz), half = 4.9, L = 19;
  prism('onSand', P, y0, base + 5.0);                                                            // the lower body, up to the cornice of the front
  panel('onChLow', 9.8, 5.0, { M: F, p: [0, 0, 0.03], uvk: [1, 1] });                            // the front, lower storey: six pilasters, the entablature, the door
  bx('onCream', F, -half - 0.05, half + 0.05, 4.72, 5.05, 0, 0.3, { noao: true });             // the cornice stands out
  // the upper tier, narrower (5 m), with the big window under the pediment
  bx('onSand', F, -2.5, 2.5, 5.0, 7.1, -L, 0);
  panel('onChUp', 5.0, 2.1, { M: F, p: [0, 5.0, 0.03], uvk: [1, 1] });
  const Mr = frame(mx - nx * L / 2, base + 7.1, mz - nz * L / 2, nx, nz), rise = 1.0;
  gable('tile', 'onSand', Mr, 5.0, L, 0, rise, { ov: 0.35, wc: '#e6d0a0' });
  for (const sg of [-1, 1]) { const run = 2.5 + 0.35, len = Math.hypot(run, rise), ang = Math.atan2(rise, run); box('onCream', len, 0.26, 0.4, { M: Mr, p: [sg * run / 2, rise / 2, L / 2 + 0.1], rz: -sg * ang, noao: true }); }
  bx('onCream', Mr, -2.9, 2.9, -0.12, 0.14, L / 2 - 0.05, L / 2 + 0.45, { noao: true });       // the horizontal cornice of the pediment
  bx('onCream', Mr, -0.28, 0.28, rise, rise + 0.5, L / 2 - 0.2, L / 2 + 0.05, { noao: true });  // the block under the cross
  bx('onCream', Mr, -0.05, 0.05, rise + 0.5, rise + 1.7, L / 2 - 0.15, L / 2 - 0.05, { noao: true }); bx('onCream', Mr, -0.4, 0.4, rise + 1.2, rise + 1.3, L / 2 - 0.15, L / 2 - 0.05, { noao: true });
  // the small tower on the left: its top is hardly above the pediment's base, the clock on its lower stage
  bx('onSand', F, -4.6, -2.5, 5.0, 7.9, -1.9, 0);
  panel('onChTow', 1.9, 2.9, { M: F, p: [-3.55, 5.0, 0.03], uvk: [1, 1] }); bx('onCream', F, -4.7, -2.4, 7.9, 8.1, -2.0, 0.1, { noao: true });
  rail(F, 9.2, 1.2, { p: [0, 0, 1.3] });                                                          // the iron railing in front
  const o = end('Chiesa di San Giovanni Battista (Tommaso Natale)');
  o.userData.solids = [[P.flat(), null, base + 8.2]];
  return o;
}

// ---------------------------------------------------------------------------------------------
// Stazione di Tommaso Natale
// ---------------------------------------------------------------------------------------------
function buildStation() {
  mats();
  const P = FP_STATION, g = gOf(P), y0 = g.lo - 0.4, base = g.avg;
  begin(g.lo);
  // the street side is P4 -> P3 (towards the road), the platform side P1 -> P0; the three-bay upper block sits at the SW end, a one-storey wing at the NE end
  const edge = (A, B) => { const L = Math.hypot(B[0] - A[0], B[1] - A[1]), tx = (B[0] - A[0]) / L, tz = (B[1] - A[1]) / L; return { L, tx, tz, nx: -tz, nz: tx, mx: (A[0] + B[0]) / 2, mz: (A[1] + B[1]) / 2 }; };
  const s = edge(P[4], P[3]), p = edge(P[1], P[0]);
  const S = frame(s.mx, base, s.mz, s.nx, s.nz), Q = frame(p.mx, base, p.mz, p.nx, p.nz);
  const dep = Math.min(...[P[0], P[1]].map(q => -((q[0] - s.mx) * s.nx + (q[1] - s.mz) * s.nz))) - 0.02, half = s.L / 2, UW = 11.55, yW = 8.1;
  prism('onStPlain', P, y0, base + 5.0);
  const x0 = -half, x1 = -half + UW;
  bx('onStPlain', S, x0, x1, 5.0, yW, -dep, 0);                                                   // the upper block
  bx('onPink',S,x0,x1,4.83,5.06,-.05,.27,{noao:true});
  bx('onPink',Q,-x1,-x0,4.83,5.06,-.05,.27,{noao:true});
  panel('onStG', s.L, 5.0, { M: S, p: [0, 0, 0.03], uvk: [1, 1] });
  panel('onStU', UW, 3.1, { M: S, p: [(x0 + x1) / 2, 5.0, 0.03], uvk: [1, 1] });
  panel('onStGf', p.L, 5.0, { M: Q, p: [0, 0, 0.03], uvk: [1, 1] });
  panel('onStUf', UW, 3.1, { M: Q, p: [-(-half + UW / 2) * 1 + 0, 5.0, 0.03], uvk: [1, 1] });
  bx('onPink', S, x0 - 0.25, x1 + 0.25, yW - 0.1, yW + 0.3, -dep - 0.25, 0.25, { noao: true });  // the eaves
  bx('onPink', S, x1, half + 0.15, 4.8, 5.1, -dep - 0.15, 0.2, { noao: true });          // the cornice of the wing and the string at the foot of the upper block
  const R = frame(s.mx + s.tx * (x0 + x1) / 2 - s.nx * dep / 2, base + yW + 0.3, s.mz + s.tz * (x0 + x1) / 2 - s.nz * dep / 2, s.tx, s.tz);
  gable('tile', 'onStPlain', R, dep + 0.2, UW + 0.4, 0, 0.8, { ov: 0.1, wc: '#ebd79e' });
  const o = end('Stazione di Tommaso Natale');
  o.userData.solids = [[P.flat(), null, base + 9.2]];
  return o;
}

// ---------------------------------------------------------------------------------------------
// The monument of Santi Cosma e Damiano
// ---------------------------------------------------------------------------------------------
function buildMonument() {
  mats();
  const gy = groundY(MON[0], MON[1]);
  begin(gy);
  const nx = 0.3, nz = 0.954, F = frame(MON[0], gy, MON[1], nx, nz);
  bx('stone', F, -2.3, 2.3, -0.5, 0.7, -1.6, 1.6, { c: '#b8b0a2' });   // the base
  // the stele: two stepped towers either side of a notch with the star-cross, in white
  const S = (x0, x1, y1) => bx('onStele', F, x0, x1, 0.7, y1, -0.5, 0.5);
  S(-1.6, 1.3, 3.6); S(-1.6, -0.9, 5.6); S(-0.9, -0.3, 5.0); S(-0.1, 1.3, 5.2); S(0.5, 1.3, 6.2); S(0.9, 1.3, 6.5);
  bx('onRust', F, -2.1, -1.0, 3.9, 4.2, -0.2, 0.9); bx('onRust', F, -2.1, -1.0, 2.9, 3.2, -0.2, 0.9);   // the rust beams that stand out on the left, with the lamp
  bx('onRust', F, 0.8, 1.9, 4.0, 4.3, -0.2, 0.9); bx('onRust', F, 1.7, 2.0, 2.4, 5.3, 0.0, 0.5);
  bx('flat', F, -1.35, -1.15, 2.2, 2.7, 0.5, 0.75, { c: '#2a2a2a' });
  // the cross in the notch
  bx('onRust', F, -0.04, 0.04, 3.9, 5.1, 0.5, 0.55); bx('onRust', F, -0.6, 0.6, 4.5, 4.58, 0.5, 0.55);
  // the two bronze saints: robed figures about 2.2 m high
  for (const x of [-.7,.64]) {
    for (const side of [-1,1]) cyl('onBronze',.13,.085,.85,6,{M:F,p:[x+side*.36,1.43,1.01],rz:side*.14,c:'#543b31'});
    cyl('onBronze', 0.3, 0.45, 1.5, 8, { M: F, p: [x, 0.7, 0.95], c: '#6a4a38' }); cyl('onBronze', 0.3, 0.3, 0.25, 8, { M: F, p: [x, 2.1, 0.95], c: '#6a4a38' }); sphere('onBronze', 0.26, { M: F, p: [x, 2.55, 0.95], seg: 8, c: '#6a4a38' }); }
  // the iron railing in front: posts every 1.6 m with a top rail
  for (let x = -2.2; x <= 2.21; x += 1.1) cyl('flat', 0.03, 0.03, 1.15, 5, { M: F, p: [x, 0.0, 1.9], c: '#2c2c2c', noao: true });
  bx('flat', F, -2.25, 2.25, 1.05, 1.12, 1.87, 1.93, { c: '#2c2c2c', noao: true });
  const o = end('Monumento ai Santi Cosma e Damiano (Sferracavallo)');
  return o;
}

// ---------------------------------------------------------------------------------------------
// Round 2 (12 Dec 2026). Photos and aerials looked at only for shapes, colours and proportions:
//   Cantieri Navali di Palermo, Acquasanta (OSM w278803248 and the halls beside it: w278802131, w278801443, x44938, w278475677): Esri World Imagery aerial of the yard (the long hall with a tan roof
//     and rows of skylights, a second hall at its south-east end, two more along the quay on the north-east, the cranes on the quay) and Commons "Cantieri navali palermo.jpg" (the cranes seen from the
//     hill) and "Cantieri navali palermo2.jpg" (a shed with a low gabled steel roof and light panels). No Mapillary coverage exists. The metal siding is illustrated: the wall colour,
//     the doors and the lettering are not verified, and the OSM heights (32 m for the big hall) are taken as given. The cranes (three, placed on the aerial) are simple lattice towers.
//   Cimitero di Santa Maria dei Rotoli, the entrance building (OSM r17874286.0, a ring of arcaded galleries round a courtyard): Mapillary 1228510494271483, 139261281529010, 466305407995437,
//     1192064557911141 (a long ochre sandstone wall under a strong cornice with a row of small arched windows with louvred shutters high up, the big arched gate on the Via Pian dei Lanzi side, a
//     rough ashlar boundary wall on the south side) and the Esri aerial (red tile roofs round the courtyard). Not seen: the inside of the courtyard, the gate leaves, the inner walls.
// ---------------------------------------------------------------------------------------------
let MATS2 = false;
function mats2() {
  if (MATS2) return; MATS2 = true; initShared();
  const grain = (g, w, h, n, seed, a = 0.07) => { const r = RNG(seed); for (let i = 0; i < n; i++) { g.fillStyle = r() < 0.5 ? `rgba(60,45,25,${a})` : `rgba(255,250,235,${a})`; g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); } };
  // Keep the same 16,384 wall texels, with the full height of one bay
  // mapped from slab to eave. The two roof colours share the skylight layout.
  defMat('onClad', 128, 128, [24, 24], paintAssemblyBay);
  defMat('onShedRoof', 128, 128, [12, 12], g => paintAssemblyRoof(g, false));
  defMat('onShedRoofW', 128, 128, [12, 12], g => paintAssemblyRoof(g, true));
  defMat('onCrane', 32, 32, [2, 2], (g, w, h) => { g.fillStyle = '#d9d5c6'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(70,70,70,0.5)'; g.lineWidth = 1; g.strokeRect(1, 1, w - 2, h - 2); g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h); g.stroke(); });
  defMat('onCraneY', 32, 32, [2, 2], (g, w, h) => { g.fillStyle = '#d4aa22'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(70,50,10,0.5)'; g.lineWidth = 1; g.strokeRect(1, 1, w - 2, h - 2); g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h); g.stroke(); });
  // ---- the cemetery building: ochre sandstone, 5 m a bay and 6.7 m high; the bay has a small arched window with louvred shutters under a string course, a cornice on top ----
  defMat('onRotWall', 160, 214, [5.0, 6.7], (g, w, h) => {
    const k = w / 5.0, Y = (m) => h - m * k, X = (u) => u * k;
    g.fillStyle = '#cdae7c'; g.fillRect(0, 0, w, h); grain(g, w, h, 900, 9832, 0.06);
    g.fillStyle = 'rgba(80,60,30,0.16)'; for (let m = 0.45; m < 6.2; m += 0.45) g.fillRect(0, Y(m), w, 1);          // ashlar courses
    for (let m = 0.45, i = 0; m < 6.2; m += 0.45, i++) for (let u = (i % 2) * 0.55; u < 5.0; u += 1.1) g.fillRect(X(u), Y(m), 1, 0.45 * k);
    g.fillStyle = '#b99a68'; g.fillRect(0, Y(0.9), w, 0.9 * k);                                                      // the rusticated foot
    g.fillStyle = '#dcc08e'; g.fillRect(0, Y(2.1), w, 0.14 * k); g.fillStyle = 'rgba(60,40,15,0.4)'; g.fillRect(0, Y(2.1) + 0.14 * k, w, 2);   // string course
    const cx = 2.5, y0 = 2.9, ww = 1.1, hh = 1.7;                                                                    // the window
    g.fillStyle = '#e3cb9c'; g.beginPath(); g.moveTo(X(cx - ww / 2 - 0.15), Y(y0 - 0.1)); g.lineTo(X(cx - ww / 2 - 0.15), Y(y0 + hh - ww / 2)); g.arc(X(cx), Y(y0 + hh - ww / 2), (ww / 2 + 0.15) * k, PI, 0); g.lineTo(X(cx + ww / 2 + 0.15), Y(y0 - 0.1)); g.fill();
    g.fillStyle = '#5a4a36'; g.beginPath(); g.moveTo(X(cx - ww / 2), Y(y0)); g.lineTo(X(cx - ww / 2), Y(y0 + hh - ww / 2)); g.arc(X(cx), Y(y0 + hh - ww / 2), ww / 2 * k, PI, 0); g.lineTo(X(cx + ww / 2), Y(y0)); g.fill();
    g.strokeStyle = 'rgba(210,190,150,0.55)'; g.lineWidth = 1; for (let m = y0 + 0.1; m < y0 + hh - ww / 2; m += 0.1) { g.beginPath(); g.moveTo(X(cx - ww / 2), Y(m)); g.lineTo(X(cx + ww / 2), Y(m)); g.stroke(); }
    g.fillStyle = '#dcc08e'; g.fillRect(0, Y(6.7), w, 0.5 * k); g.fillStyle = 'rgba(60,40,15,0.45)'; g.fillRect(0, Y(6.2) - 1, w, 3);   // the cornice
    streaks(g, w, h, 12, 9833, 0.1, 80);
  });
  // the gate: a 7 m x 7 m face, rough ashlar round a deep arched opening
  defMat('onRotGate', 224, 224, [7, 7], (g, w, h) => {
    const k = w / 7, Y = (m) => h - m * k, X = (u) => u * k;
    g.fillStyle = '#d3b583'; g.fillRect(0, 0, w, h); grain(g, w, h, 700, 9834, 0.06);
    g.fillStyle = 'rgba(80,60,30,0.2)'; for (let m = 0.4; m < 7; m += 0.4) g.fillRect(0, Y(m), w, 1);
    const arch = (cx, y0, wd, hh, fill) => { g.beginPath(); g.moveTo(X(cx - wd / 2), Y(y0)); g.lineTo(X(cx - wd / 2), Y(y0 + hh - wd / 2)); g.arc(X(cx), Y(y0 + hh - wd / 2), wd / 2 * k, PI, 0); g.lineTo(X(cx + wd / 2), Y(y0)); g.closePath(); g.fillStyle = fill; g.fill(); };
    arch(3.5, 0, 5.0, 6.2, '#e2c898'); arch(3.5, 0, 4.0, 5.4, '#7c6444'); arch(3.5, 0, 3.6, 5.0, '#1d1812');
    g.fillStyle = '#c9ab78'; g.fillRect(X(3.5) - 12, Y(6.4), 24, 0.7 * k);                                          // the keystone
  });
}

// The yard spans two world tiles and a landmark hides its skipIds only in the tile its centre falls in, so the halls are two landmarks: north of z = -2500 and south of it.
// (As one landmark the two southern halls were drawn twice, the model and the generic building in the same walls, which flickered.)
const CANT = [
  { id: 'w278803248', h: 32.2, roof: true, P: [[621.2, -2460.4], [766.8, -2295.7], [734.8, -2267.5], [732.4, -2270.3], [690.8, -2317.5], [589.2, -2432.3]] },
  { id: 'w278802131', h: 14.8, P: [[690.8, -2317.5], [732.4, -2270.3], [712.8, -2253.0], [671.1, -2300.2]] },
  { id: 'w278475677', h: 14.0, P: [[754.3, -2454.0], [717.8, -2494.5], [736.5, -2511.0], [755.3, -2490.1], [758.7, -2486.3], [759.4, -2485.5], [763.7, -2480.8], [766.4, -2477.7], [770.4, -2473.4], [772.8, -2470.6]] },
];
// the southern halls (tile 1_-6). w278801011 is the long hall with a white roof and rows of skylights on the Esri aerial; the generic pass drew it as a nine-storey block of flats.
const CANT_S = [
  { id: 'w278801011', h: 29.4, roof: 'onShedRoofW', P: [[659.1, -2605.1], [711.4, -2547.0], [685.9, -2523.8], [633.4, -2582.0]] },
  { id: 'w278801443', h: 29.4, P: [[711.4, -2547.0], [723.6, -2533.5], [697.6, -2510.8], [685.9, -2523.8]] },
  { id: 'x44938', h: 15.6, P: [[736.7, -2511.2], [740.6, -2514.6], [723.8, -2533.2], [697.8, -2510.5], [714.7, -2491.8], [717.6, -2494.3], [717.6, -2494.8], [736.3, -2511.2]] },
];
// no palms along the white hall's quay side: the aerial shows the yard's concrete and a red-roofed shed there, no planting
for (let t = 4; t < 78; t += 12) TREE_CLEAR.push([659.1 + 0.669 * t + 0.743 * 9, -2605.1 + 0.743 * t - 0.669 * 9, 11]);
// the dry docks, their walls, the outer mole and the yard north of them are bare concrete on the aerial: no tree, palm or weed there (a few big circles, see the note on cost in tree-clear.js)
for (const x of [810, 950, 1090, 1230]) for (const z of [-2810, -2670, -2530, -2390]) { TREE_CLEAR.push([x, z, 100]); WEED_CLEAR.push([x, z, 100]); }
for (const x of [940, 1050]) { TREE_CLEAR.push([x, -2950, 100]); WEED_CLEAR.push([x, -2950, 100]); }
// the same for the yard along the long hall's quay side, and for the commercial port south of it: the trailer lots, the quay strip and the two ferry piers are tarmac and concrete on the aerial
// (the trees along the port's fence on Via Crispi, west of x = 50, are real and stay)
for (const c of [[690, -2400, 60], [640, -2470, 40],
  [115, -2060, 55], [115, -1990, 55], [109, -1905, 62], [109, -1815, 62], [90, -1715, 55], [90, -1650, 55], [145, -1560, 55], [150, -1750, 40], [150, -1460, 50],
  [210, -1630, 68], [290, -1630, 68], [370, -1630, 68], [215, -1442, 70], [300, -1442, 70], [385, -1442, 70], [470, -1442, 70]]) { TREE_CLEAR.push(c); WEED_CLEAR.push(c); }
// the breakwater of the Acquasanta marina and the mole south of it: rock and concrete, nothing grows on them
for (const c of [[910, -3310, 28], [945, -3287, 28], [980, -3264, 28], [1010, -3243, 28], [1022, -3215, 28], [1035, -3190, 28], [957, -3165, 28]]) { TREE_CLEAR.push(c); WEED_CLEAR.push(c); }
// the port's outer breakwater, its spurs and the mole at its south end: concrete and rock on the aerial, where the generic planting had put rows of trees and palms.
// Cells of 40 m read off the quays and piers of the world tiles (x, z in cells), each a circle of 40 m.
{ const Q = [14,-32,14,-31,15,-50,15,-47,15,-32,15,-31,16,-50,16,-47,17,-48,17,-47,18,-50,18,-49,18,-48,18,-47,19,-48,19,-47,19,-46,19,-45,19,-44,19,-43,19,-42,20,-50,20,-49,20,-48,20,-47,20,-46,20,-45,20,-43,20,-42,20,-41,21,-49,21,-48,21,-47,21,-46,21,-45,21,-44,21,-43,21,-42,21,-41,22,-49,22,-48,22,-47,22,-42,22,-41,23,-49,23,-48,23,-47,24,-49,24,-48,24,-47,24,-25,24,-24,24,-23,24,-22,24,-21,24,-20,24,-19,24,-18,24,-17,25,-75,25,-74,25,-69,25,-68,25,-49,25,-48,25,-47,25,-46,25,-45,25,-23,25,-22,25,-21,25,-20,25,-19,25,-18,26,-75,26,-74,26,-73,26,-72,26,-71,26,-70,26,-69,26,-68,26,-49,26,-48,26,-47,26,-46,26,-45,26,-44,26,-43,26,-42,27,-72,27,-71,27,-70,27,-69,27,-68,27,-46,27,-45,27,-44,27,-43,27,-42,27,-41,27,-40,27,-39,27,-38,28,-69,28,-68,28,-67,28,-66,28,-65,28,-43,28,-42,28,-41,28,-40,28,-39,28,-38,28,-37,28,-36,28,-35,29,-67,29,-66,29,-65,29,-64,29,-63,29,-62,29,-40,29,-39,29,-38,29,-37,29,-36,29,-35,29,-34,29,-33,29,-32,30,-63,30,-62,30,-61,30,-60,30,-59,30,-36,30,-35,30,-34,30,-33,30,-32,30,-31,30,-30,30,-29,31,-60,31,-59,31,-58,31,-57,31,-56,31,-55,31,-33,31,-32,31,-31,31,-30,31,-29,32,-58,32,-57,32,-56,32,-55,32,-54,32,-53,32,-30,32,-29,32,-28]; for (let i = 0; i < Q.length; i += 2) { const c = [Q[i] * 40, Q[i + 1] * 40, 40]; TREE_CLEAR.push(c); WEED_CLEAR.push(c); } }
// the detached outer breakwater east of it (not in the quay data): the same
for (let t = 0; t <= 8; t++) { const c = [1300 + 130 * t / 8, -2130 + 290 * t / 8, 45]; TREE_CLEAR.push(c); WEED_CLEAR.push(c); }
// the breakwater of the Arenella marina: rock armour and a quay road on the aerial, no trees
for (const [x, z] of [[1250, -4066], [1290, -4060], [1330, -4055]]) { const c = [x, z, 28]; TREE_CLEAR.push(c); WEED_CLEAR.push(c); }
for (let z = -4040; z <= -3640; z += 35) { const c = [1347, z, 30]; TREE_CLEAR.push(c); WEED_CLEAR.push(c); }
// the cranes on the quay: [x, z, height, yellow?, jib bearing in degrees from +x towards +z]
const CRANES = [[646, -2467, 44, false, 300], [766, -2329, 36, false, 330], [836, -2356, 32, true, 20]];

function buildCantieri(L = CANT, cranes = CRANES, name = 'Cantieri Navali di Palermo (Acquasanta)') {
  mats2();
  let lo = 1e9; for (const b of L) lo = Math.min(lo, gOf(b.P).lo);
  begin(lo);
  const sol = [];
  for (const b of L) {
    const g = gOf(b.P), top = g.avg + b.h, eave = top - (b.roof ? 3.0 : 1.2);
    // One panel per surveyed edge. Keep each door whole, and use a
    // slice of cladding on the small returns where a door cannot fit.
    const P = b.P, base = g.lo - .4, height = eave - base;
    let area = 0;
    for (let i = 0; i < P.length; i++) {
      const [x,z] = P[i], [X,Z] = P[(i+1)%P.length];
      area += x*Z - z*X;
    }
    for (let i = 0; i < P.length; i++) {
      const [x,z] = P[i], [X,Z] = P[(i+1)%P.length];
      const dx = X-x, dz = Z-z, len = Math.hypot(dx,dz);
      if (len < .01) continue;
      const k = Math.sign(area) / len;
      const M = frame((x+X)/2, base, (z+Z)/2, dz*k, -dx*k);
      const bays = len < 13 ? Math.min(.24, len/24) : Math.max(1, Math.round(len / Math.max(20, height)));
      panel('onClad', len, height, { M, uvk: [bays,.988], uvo: [0,.006], noao: false });
    }
    if (b.roof) {
      const ob = obb(b.P), M = frame(ob.cx, eave, ob.cz, ob.ux, ob.uz);
      gable(b.roof === true ? 'onShedRoof' : b.roof, 'onShedRoof', M, ob.d, ob.w + .2, 0, 3.0, { ov: 0, wc: '#d6d2c4' });
    } else prism('onShedRoof', b.P, eave, top);
    sol.push([b.P.flat(), null, top]);
  }
  for (const [x, z, h, yel, brg] of cranes) {
    const y = groundY(x, z), a = brg * PI / 180, M = frame(x, y, z, Math.cos(a), Math.sin(a)), key = yel ? 'onCraneY' : 'onCrane';
    bx(key, M, -1.2, 1.2, 0, h, -1.2, 1.2);                                                         // the mast
    bx(key, M, -2.2, 2.2, h, h + 3.0, -2.2, 2.2);                                                    // the machinery house
    box(key, 1.1, 1.1, 38, { M, p: [0, h + 14.2, 15.5], rx: -0.62, noao: true });                       // the jib, raised (a long box leaning out along the bearing)
    bx(key, M, -1.5, 1.5, h + 0.5, h + 3.0, -9, -4.5, { noao: true });                               // the counterweight
  }
  const o = end(name);
  o.userData.solids = sol;
  return o;
}

// ---------------------------------------------------------------------------------------------
// Cimitero di Santa Maria dei Rotoli, the entrance building
// ---------------------------------------------------------------------------------------------
const FP_ROT = [[849.4, -4845.0], [862.9, -4871.2], [891.3, -4882.4], [901.9, -4853.8], [879.3, -4804.7], [850.0, -4795.0], [839.2, -4824.1]];
const HOLE_ROT = [[855.7, -4841.9], [858.5, -4841.0], [861.2, -4846.6], [858.9, -4847.7], [866.9, -4865.6], [886.5, -4873.7], [894.5, -4854.2], [885.8, -4834.8], [883.5, -4835.9], [880.9, -4831.4], [883.8, -4830.1], [874.4, -4810.8], [854.1, -4804.2], [846.4, -4823.9]];
function buildRotoli() {
  mats2();
  const P = FP_ROT, g = gOf(P), H = 6.7, yE = g.avg + H;
  begin(g.lo);
  prism('onRotWall', P, g.lo - 0.4, yE - 0.6, { holes: [HOLE_ROT], uvo: [0, -g.avg / 6.7] });
  prism('tile', P, yE - 0.6, yE, { holes: [HOLE_ROT] });                                           // the red tile roofs of the ring, seen from afar
  // the gate on the east side: edge (901.9,-4853.8) -> (879.3,-4804.7), the centre 33.8 m along it
  const gx = 887.8, gz = -4823.1, nx = 0.908, nz = 0.418, gy = groundY(gx, gz), F = frame(gx, gy, gz, nx, nz);
  panel('onRotGate', 7.0, 7.0, { M: F, p: [0, 0, 0.05], uvk: [1, 1] });
  const o = end('Cimitero dei Rotoli, ingresso');
  o.userData.solids = [[P.flat(), [HOLE_ROT.flat()], yE]];
  return o;
}

// Esri World Imagery z19, 281621–2 / 201994–5. The gap between
// the outer revetment and the service road is pale concrete, not lawn.
// Follow the two mapped quay outlines. Only tint the existing ground.
const portAprons = [
  [[1000,-1968],[1027,-1975],[1081,-1794],[1165,-1500],[1242,-1227],[1264,-1203],
   [1265,-1186],[1211,-1170],[1111,-1500],[1045,-1719],[1000,-1870]],
  [[1072,-2843],[1105,-2777],[1193,-2500],[1231,-2381],[1300,-2218],
   [1260,-2255],[1211,-2373],[1170,-2500],[1112,-2678],[1070,-2785]],
];

export const OUT_NORD = [
  { name: 'Chiesa di San Giovanni Battista (Tommaso Natale)', x: -6428, z: -8091, radius: 40, skipIds: ['w87015595'], build: buildChurch },
  { name: 'Stazione di Tommaso Natale', x: -6407, z: -8230, radius: 30, skipIds: ['w285440179'], build: buildStation },
  { name: 'Cantieri Navali di Palermo (Acquasanta)', x: 690, z: -2370, radius: 170, pave: portAprons, skipIds: CANT.map(b => b.id), build: () => buildCantieri() },
  { name: 'Cantieri Navali, capannoni sud', x: 690, z: -2555, radius: 80, skipIds: CANT_S.map(b => b.id), build: () => buildCantieri(CANT_S, [], 'Cantieri Navali, capannoni sud') },
  { name: 'Cimitero dei Rotoli, ingresso', x: 870, z: -4838, radius: 60, skipIds: ['r17874286.0'], build: buildRotoli },
  { name: 'Monumento ai Santi Cosma e Damiano (Sferracavallo)', x: MON[0], z: MON[1], radius: 20, skipIds: [], build: buildMonument },
];
