// Outskirts lane "nord", the coast (12 Dec 2026): the north-west shore of Palermo, built on the Baia del Corallo shore code (src/landmarks/lmc-corallo.js, makeShore).
// Places, with the photos looked at (Mapillary street photos, panoramas cut into views; the Esri aerial; nothing is copied, only shapes and colours read):
//   Via Barcarello east, Sferracavallo to Punta di Barcarello (x -7430 to -6890, z -9500 to -10440): Mapillary 1172796080447434, 536247228865620, 518413574259508, 2051898091892787,
//     1160689338332895, 1781995489331908 (the 2023 seafront promenade: dark grey gravel walk with white lines, a corten steel railing of horizontal slats on square posts, slim black lamp
//     posts, white round planters with dwarf palms; beyond the railing a pale limestone shelf and grey rubble boulders to the sea, no sand). The streamed tiles drew a sand beach with
//     bathers there (OSM natural=beach); the sand areas of tiles -15_-20, -14_-20 and -14_-21 along this stretch were taken out (see the header of tools/coast_fix.py) and the rock mesh
//     of the Corallo shore goes over it. Not verified: the exact railing height (read as about 1.05 m), the lamp spacing (about 27 m), the tip of the Punta (dirt track and scrub, left as is).
//   Sferracavallo harbour (x -7640 to -7430, z -9430 to -9260): Mapillary panoramas 1223182518137997, 832803903998685, 2818454938468802, 806722796613392 (cut into views), Esri aerial at zoom 18
//     and 19. The game drew an open lagoon: the real harbour has a long breakwater on the north (grey concrete quay deck with a rubble armour of pale boulders, its head turning south at the
//     west end), three floating pontoons (OSM piers w54231222, w54231221, w1487544488) with fishing boats and pleasure boats moored stern-in, boats hauled out on the road beside the old
//     Tonnara (OSM w262811344): a big plain building of rough stone and rose-brown plaster, three storeys, small shuttered windows, arched openings below and a crenellated parapet.
//     Positions of the mole and pontoons are read off the aerial (0.47 m a pixel), so they are good to a few metres. Not verified: the boats (count and colours are generic, a handful of
//     white, blue, red and wood hulls), the exact windows and height. The 2023 view from the harbour and a terrace view of the land side show the gable,
//     paired shutters and tiled ridge. See docs/STREET-QA.md for references.
import { MOLE_TOP, MOLE_OUTLINE } from '../city/sferracavallo-mole.js';
import { streamed } from './parts.js';
import * as THREE from 'three';
import { OUT_ADDAURA, ADDAURA_EAST_SHORE } from './lmc-out-nord-addaura.js';
import { makeShore, defMats as shoreMats } from './lmc-corallo.js';
import { gozzo, HULLS, defMats as boatMats } from './lmc-mondello.js';
import { TREE_CLEAR, WEED_CLEAR } from '../props/tree-clear.js';
import { box, prism, panel, pairsOf, extrude, frame, gridMesh, part, begin, end, pauseModel, defMat, groundY, initShared, RNG, ringSegs, noiseDots } from './lmc-kit.js';

const BARC_COAST = [[-6888,-10435,-6856,-10447,-6850,-10458,-6856,-10470,-6863,-10477,-6878,-10472,-6897,-10475,-6928,-10518,-6940,-10533,-6947,-10551,-6961,-10565,-6967,-10566,-6976,-10563,-6989,-10564,-6997,-10559,-7002,-10561,-7009,-10559,-7015,-10547,-7025,-10538,-7046,-10523,-7038,-10515,-7029,-10515,-7034,-10507,-7022,-10492,-6998,-10478,-6965,-10452,-6941,-10430,-6945,-10429,-6967,-10443,-6978,-10444,-7009,-10450,-7011,-10445,-6997,-10440,-7003,-10438,-7003,-10434,-7000,-10430,-6984,-10429,-6973,-10424,-6953,-10417,-6958,-10411,-6958,-10401,-6940,-10397,-6923,-10380,-6915,-10361,-6914,-10331,-6920,-10317,-6928,-10320,-6946,-10334,-6954,-10331,-6958,-10318,-6949,-10296,-6943,-10281,-6942,-10256,-6942,-10255,-6947,-10232,-6947,-10232,-6956,-10222,-6955,-10203,-6956,-10182,-6953,-10165,-6945,-10127,-6935,-10105,-6928,-10091,-6939,-10054,-6942,-10000,-6950,-9975,-6954,-9965,-6961,-9957,-6982,-9932,-6985,-9921,-6991,-9919,-7003,-9911,-7016,-9901,-7020,-9894,-7028,-9895,-7035,-9887,-7042,-9883,-7044,-9878,-7050,-9878,-7056,-9878,-7059,-9876,-7064,-9870,-7068,-9871,-7083,-9871,-7086,-9863,-7090,-9859,-7105,-9859,-7111,-9855,-7118,-9844,-7132,-9837,-7143,-9828,-7157,-9810,-7168,-9794,-7178,-9782,-7186,-9772,-7198,-9766,-7206,-9762,-7215,-9759,-7232,-9747,-7234,-9743,-7232,-9740,-7241,-9732,-7245,-9720,-7252,-9716,-7256,-9693,-7268,-9683,-7273,-9683,-7289,-9668,-7311,-9667,-7317,-9658,-7325,-9658,-7326,-9646,-7341,-9634,-7352,-9634,-7358,-9630,-7369,-9627,-7380,-9633,-7384,-9628,-7383,-9615,-7374,-9609,-7384,-9600,-7403,-9587,-7409,-9577,-7421,-9571,-7427,-9565,-7427,-9550,-7420,-9536,-7415,-9535,-7410,-9529,-7410,-9515,-7419,-9508,-7430,-9492,-7445,-9452]];   // OSM coastline w1042857352 from the tip of the Punta di Barcarello to the mole of Sferracavallo harbour
const BARC_ROAD = [-7397,-9496,-7397,-9498,-7397,-9500,-7397,-9502,-7397,-9504,-7397,-9505,-7397,-9507,-7391,-9528,-7386,-9545,-7384,-9551,-7381,-9556,-7379,-9559,-7375,-9564,-7371,-9568,-7352,-9585,-7351,-9586,-7331,-9604,-7153,-9767,-7144,-9773,-7134,-9780,-7120,-9788,-7099,-9799,-7065,-9819,-7048,-9829,-7032,-9841,-7022,-9849,-7012,-9857,-7011,-9858,-7001,-9866,-7000,-9867,-6989,-9877,-6977,-9888,-6967,-9900,-6948,-9920,-6932,-9939,-6925,-9948,-6919,-9957,-6916,-9962,-6914,-9967,-6912,-9974,-6910,-9983,-6909,-9991,-6907,-10007,-6907,-10008,-6905,-10026,-6903,-10042,-6902,-10055,-6901,-10070,-6901,-10083,-6901,-10099,-6901,-10101,-6902,-10111,-6905,-10134,-6906,-10139,-6909,-10169,-6911,-10181,-6912,-10191,-6913,-10203,-6913,-10207,-6912,-10217,-6912,-10229,-6911,-10236,-6910,-10240,-6908,-10256,-6898,-10299,-6893,-10323];   // Via Barcarello (OSM w1565079016 and w286088650), the road the promenade runs beside
const sst = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// nw19. The straight run from (-7331,-9604) to (-7153,-9767) had a 1 m kink
// in the rounded road coordinates. Offsetting that kink swung the railing 9 m inland.
// 22 Dec: the aerial and Mapillary 743935714524501, 543795921340159 show the same two-tone walk from the bend at the west end (x -7397) on past x -7153, where a concrete parapet with a seat takes over from the corten
// railing; from about x -6935 on (810613956542555) the walk is still bare earth, so it stops there. The map's garden walls out on the shelf (three of them, none in the aerial) are taken off.
const clearFences = f => (f || []).filter(o => { for (let i = 0; i < o.p.length; i += 2) if (Math.abs(o.p[i] + 7100) < 60 && o.p[i + 1] < -9806 - (o.p[i] + 7100) * .5) return false; return true; });
const BARCARELLO_EST = makeShore({ seaDir: [-1, -0.3], sideSign: -1, lift: 1.6, name: 'Via Barcarello east shore', COAST: [BARC_COAST], ROAD: BARC_ROAD, SCRUB: [], PROM_IN: 4.6, PROM_W: 7.0, style: 'corten', smooth: true, paved: x => x < -6935, parapet: x => x > -7150 && x < -6935,
  skip: () => false, skipRock: () => false, headland: () => 0, scrubSkip: () => true }).map(m => ({ ...m, clearFences }));

// no street trees on the sea side of Via Barcarello (the photos show planters with dwarf palms, drawn by the shore code, and the rock shelf; the street-tree pass put ficus on the walk once the old
// beach and walls were gone): circles in TREE_CLEAR every 12 m, 8 m seaward of the road, 9 m wide
for (let i = 0; i < BARC_ROAD.length - 2; i += 2) {
  const ax = BARC_ROAD[i], az = BARC_ROAD[i + 1], bx = BARC_ROAD[i + 2], bz = BARC_ROAD[i + 3], L = Math.hypot(bx - ax, bz - az); if (L < 0.5) continue;
  const tx = (bx - ax) / L, tz = (bz - az) / L; let nx = -tz, nz = tx; if (nx * -1 + nz * -0.3 < 0) { nx = -nx; nz = -nz; }
  if (ax < -6935) {
    for (let t = 0; t < L; t += 8) WEED_CLEAR.push([ax + tx*t + nx*8, az + tz*t + nz*8, 6.6]);
  }
  for (let t = 0; t < L; t += 12) TREE_CLEAR.push([ax + tx * t + nx * 8, az + tz * t + nz * 8, 9]);
}

// ---------------------------------------------------------------------------------------------------------------------------
// Sferracavallo harbour
// ---------------------------------------------------------------------------------------------------------------------------
const FP_TON = [[-7426.1, -9402.8], [-7439.5, -9381.1], [-7429.7, -9375.1], [-7416.2, -9396.8]];
// Keep the gable thresholds and paved mole clear of generic planting.
for (const circle of [[-7436, -9376, 4.1], [-7419.5, -9401.8, 3.6]]) {
  TREE_CLEAR.push(circle); WEED_CLEAR.push(circle);
}
for (let x = -7641; x <= -7465; x += 8) {
  TREE_CLEAR.push([x, -9405, 8.2]); WEED_CLEAR.push([x, -9405, 8.2]);
}
const SEAL = -0.2;   // the sea's level (as in lmc-corallo.js)
let HM = false;
function harbourMats() {
  if (HM) return; HM = true; initShared(); shoreMats(); boatMats();   // (bcLime, the weathered limestone, is the Corallo shore's)
  // Worn limewash over exposed courses. The second texture holds the timber
  // openings only, so the two gables do not repeat a cropped long facade.
  defMat('tonStone', 128, 128, [4, 4], (g, w, h) => {
    const r = RNG(7301);
    g.fillStyle = '#d6b6a1'; g.fillRect(0, 0, w, h);
    for (let row = 0; row < 14; row++) for (let col = -1; col < 8; col++) {
      const x = col * 17 + (row % 2) * 9, y = row * 9;
      if (Math.cos(x * .1) + Math.sin(y * .12) + r() > 1.25) {
        g.fillStyle = '#ac8b74'; g.fillRect(x, y, 17, 9);
        g.fillStyle = r() < .54 ? '#c3a98e' : '#b9a087'; g.fillRect(x, y, 16, 8);
      }
    }
    noiseDots(g, w, h, 1250, 2.3, 7303, ['#45342936', '#f7e8ce42', '#774f392e']);
  });
  defMat('tonBay', 256, 512, [1, 1], g => {
    const rect = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    rect('#30271f', 0, 0, 256, 512);
    // Two colours of inset, louvred shutters on the upper half.
    for (const x of [0, 128]) {
      rect('#af927a', x, 0, 128, 256);
      rect('#352c27', x + 6, 7, 116, 244);
      for (const l of [x + 12, x + 66]) {
        rect(x ? '#595344' : '#475657', l, 18, 50, 226);
        for (let y = 25; y < 235; y += 9) {
          rect(x ? '#39332e' : '#253336', l + 5, y, 40, 4);
          rect('#fff4db33', l + 5, y + 4, 40, 2);
        }
      }
    }
    // Heavy double door behind a stone arch, with studs and iron straps.
    for (let j = 0; j < 14; j++) rect(j % 3 ? '#624637' : '#715242', j * 18 + 3, 256, 16, 256);
    rect('#201c1b', 126, 256, 4, 256);
    for (const y of [363, 463]) for (const x of [0, 163]) {
      rect('#201f20', x, y, 94, 9);
      for (let k = 0; k < 3; k++) rect('#a3907b', x + 14 + k * 28, y + 3, 3, 3);
    }
    for (const x of [107, 148]) {
      g.beginPath(); g.arc(x, 411, 7, 0, Math.PI * 2);
      g.strokeStyle = '#241f1e'; g.lineWidth = 5; g.stroke();
    }
    noiseDots(g, 256, 512, 2600, 2, 7308, ['#21161340', '#f4d3aa26']);
  });
}
function buildTonnara() {
  harbourMats();
  const P = FP_TON, ys = P.map(p => groundY(...p)), lo = Math.min(...ys);
  const base = ys.reduce((a, b) => a + b, 0) / 4, top = base + 10.4;
  begin(lo);
  prism('tonStone', P, lo - .45, top);
  const door = (M, x, foot, width, h) => {
    const r = width / 2, spring = foot + h - r;
    const leaf = new THREE.Shape();
    leaf.moveTo(x - r, foot); leaf.lineTo(x - r, spring);
    leaf.absarc(x, spring, r, Math.PI, 0, true); leaf.lineTo(x + r, foot);
    // UVs select the lower half of the joinery sheet.
    part('tonBay', new THREE.ShapeGeometry(leaf, 6), {
      M, p: [0, 0, .032], uv: 'keep', uvk: [.99 / width, .49 / h],
      uvo: [.5 - x * .99 / width, .005 - foot * .49 / h], noao: true });
    for (const side of [-1, 1]) box('tonStone', .24, h - r, .24, {
      M, p: [x + side * (r + .12), foot, .065], c: '#e0d6cc' });
    const arc = radius => Array.from({ length: 13 }, (_, j) => {
      const t = j * Math.PI / 12;
      return [x + Math.cos(t) * radius, spring + Math.sin(t) * radius, .18];
    });
    gridMesh('tonStone', [arc(r + .24), arc(r)], (i, j) => [j / 11, i * .08], { M, c: '#e0d6cc' });
    gridMesh('tonStone', [arc(r), arc(r).map(([u,v]) => [u,v,0])], (i,j) => [j / 11, i * .06], { M, c: '#8d8279' });
    box('tonStone', .31, .38, .3, { M, p: [x, foot + h - .04, .1], c: '#fff2d8' });
  };
  for (let i = 0; i < 4; i++) {
    const A = P[i], B = P[(i + 1) % 4], L = Math.hypot(B[0] - A[0], B[1] - A[1]);
    const nx = (A[1] - B[1]) / L, nz = (B[0] - A[0]) / L;
    const mx = (A[0] + B[0]) / 2, mz = (A[1] + B[1]) / 2;
    const F = frame(mx, base, mz, nx, nz), short = i % 2 === 1;
    // Narrow trim is built from the two visible faces. Avoid indexing
    // hundreds of buried box faces as collision edges on this street.
    const trim = (x, y, w, h, d, c) => {
      panel('tonStone', w, h, { M: F, p: [x, y, d], uvk: [w / 4, h / 4], c });
      if (d > .1) panel('tonStone', w, d, { M: F, p: [x, y + h, d], rx: -Math.PI / 2, uvk: [w / 4, d / 4], c });
    };
    const shutter = (x, y, height, alt) => {
      panel('tonBay', 1.15, height, { M: F, p: [x, y, .035], uvk: [.492, .49], uvo: [alt ? .504 : .004, .505] });
      trim(x, y - .11, 1.34, .12, .17, '#f5e8d7');
    };
    trim(0, -.76, L, .87, .042, '#9c8e81');
    for (const end of [-1, 1]) trim(end * (L / 2 - .27), -.4, .54, 10.85, .05, '#cabcad');
    if (short) {
      for (const side of [-1, 1]) {
        for (const y of [3.58, 7.06]) shutter(side * 2.75, y, 1.57, i === 3);
        trim(side * 2.85, 10.18, .4, .28, .06, '#463c34');
      }
      const step = groundY(mx, mz) - base;
      door(F, 0, step + .39, 2.23, 3.22);
      // Two low limestone treads following local grade at each gable.
      for (let j = 0; j < 2; j++) box('tonStone', 3.15 - j * .34, .19, 1.32 - j * .58,
        { M: F, p: [0, step + j * .19, .66 - j * .29], c: '#efe6d8', noao: true });
    } else {
      trim(0, 10.11, L, .27, .18, '#a38d79');
      for (const x of [-9.6, -3.2, 3.2, 9.6]) {
        shutter(x, 3.54, i === 0 ? 1.87 : 2.12, x > 0);
        if (i === 2 || Math.abs(x) > 8) shutter(x, 7.04, 1.61, i === 0);
        if (i === 0) door(F, x, groundY(mx + x * nz, mz - x * nx) - base - .04, 1.86, 2.87);
        else shutter(x, .6, 1.66, true);
      }
      // Only the waterside parapet carries the row of short teeth.
      if (i === 0) for (let j = 0; j < 34; j++) {
        const height = j < 8 || j > 25 ? .57 : .32;
        trim((j - 16.5) * L / 34, 10.35, .4, height, .19, '#dacbbb');
      }
    }
  }
  const cx = P.reduce((a,p) => a + p[0],0) / 4, cz = P.reduce((a,p) => a + p[1],0) / 4;
  const roof = frame(cx, base, cz, -13.45, 21.7);
  // Courses run down to the gutters on both slopes, even though the
  // footprint is rotated relative to the city grid.
  const gable = new THREE.Shape();
  gable.moveTo(-5.77, 0); gable.lineTo(5.77, 0); gable.lineTo(0, 1.62); gable.closePath();
  for (const side of [-1, 1]) {
    extrude('tonStone', gable, .24, { M: roof, p: [0, 10.38, side < 0 ? -12.78 : 12.54] });
    const slope = [[side * 6, 10.22], [side * 6, 10.4], [0, 12.07]];
    gridMesh('tile', slope.map(([x,y]) => [[x,y,-13],[x,y,13]]),
      (i,j) => [j * 10, [0,.08,2.7][i]], { M: roof, flip: side > 0, c: '#d4cbbd', noao: true });
  }
  box('tonStone', .51, 1.85, .55, { M: roof, p: [-1.4, 11.31, -.4], c: '#ae9e8f' });
  const o = end('Tonnara di Sferracavallo'); o.userData.solids = [[P.flat(), null, top]]; return o;
}
// the breakwater, from the aerial: deck x -7637 to -7465, z -9412 to -9398, rubble armour 15 m wide on its north and a hook of rubble turning south at the west head
const MOLE_DECK = pairsOf(MOLE_OUTLINE);
const MOLE_RUBBLE = [[-7468, -9412], [-7636, -9412], [-7645, -9405], [-7645, -9384]];   // the outer edge of the deck and the hook, west then south
function buildMole() {
  harbourMats();
  const r = RNG(7311); begin(SEAL);
  const top = MOLE_TOP;
  prism('bcLime', MOLE_DECK, -3, top, { c: '#bdbbb4' });
  // the rubble armour: a slope from the deck's outer edge into the sea, ragged, in 3 rows
  const G = [];
  for (let i = 0; i < MOLE_RUBBLE.length - 1; i++) {
    const [ax, az] = MOLE_RUBBLE[i], [bx, bz] = MOLE_RUBBLE[i + 1], L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L;
    for (let t = 0; t < L; t += 3) G.push({ x: ax + tx * t, z: az + tz * t, nx: -tz, nz: tx });   // the outward side: north along the deck, west along the hook
  }
  const P = G.map(o => [0, 6.5, 14].map((d, j) => [o.x + o.nx * d + (r() - 0.5) * (j ? 1.6 : 0), j === 0 ? top : j === 1 ? top * 0.3 + r() * 0.7 : -1.8 + r() * 0.5, o.z + o.nz * d + (r() - 0.5) * (j ? 1.6 : 0)]));
  gridMesh('bcLime', P, (i, j, q) => [q[0] / 4 + q[2] / 4, q[1] / 4], { c: '#c9c7c0' });
  const n = Math.min(26, G.length);
  for (let k = 0; k < n; k++) { const o = G[Math.floor(r() * G.length)], d = 2 + r() * 10, s = 0.9 + r() * 1.1, x = o.x + o.nx * d, z = o.z + o.nz * d, y = (d < 6 ? top - d * top * 0.1 : top * 0.4 - (d - 6) * 0.35) + 0.1;
    part('bcLime', new THREE.IcosahedronGeometry(1, 0), { p: [x, y, z], s: [s * (1 + r() * 0.5), s * 0.75, s * (1 + r() * 0.5)], ry: r() * 6, c: ['#d4d2cb', '#c4c2bb', '#b8b6af'][k % 3] }); }
  for (let x = -7630; x < -7468; x += 18) box('flat', 0.5, 0.45, 0.5, { p: [x, top, -9399.5], c: '#4a4d50' });   // bollards along the quay edge
  return end('Sferracavallo harbour mole');
}
// boats: Mondello's gozzi (wooden hulls with a sheer line, bow at +z there), moored or hauled out
function boat(r, x, z, yaw, L, y, cab) {
  gozzo(x, y + (y > 1 ? 0 : 0.1), z, Math.PI / 2 - yaw, L, HULLS[Math.floor(r() * HULLS.length)], { cabin: cab });
}
const PONT = [[[-7556, -9353], [-7475, -9358], 9], [[-7520, -9324], [-7467, -9296], 6], [[-7545, -9300], [-7478, -9273], 6]];   // pontoons: from, to, boats a side
function* buildBoats() {
  harbourMats();
  const r = RNG(7321); begin(SEAL);
  for (const [[ax, az], [bx, bz], n] of PONT) {
    const L = Math.hypot(bx - ax, bz - az), tx = (bx - ax) / L, tz = (bz - az) / L, yaw = Math.atan2(tz, tx);
    const nx = -tz, nz = tx;
    box('flat', 1.4, 0.35, L, { p: [(ax + bx) / 2, SEAL - 0.1, (az + bz) / 2], ry: Math.atan2(tx, tz), c: '#9aa0a4' });   // the floating pontoon
    for (const side of [-1, 1]) for (let k = 0; k < n; k++) {
      if (r() < 0.12) continue; const u = (k + 0.5) * L / n, len = 4.6 + r() * 3, d = 0.7 + len / 2;
      yield* pauseModel();
      boat(r, ax + tx * u + nx * side * d, az + tz * u + nz * side * d, Math.atan2(nz * side, nx * side), len, SEAL, r() < 0.3);
    }
  }
  yield* pauseModel();
  for (let k = 0; k < 12; k++) { const x = -7575 + k * 7.9, len = 5 + r() * 2.5; if (r() < 0.1) continue; boat(r, x, -9398 + 0.5 + len / 2 + 0.4, -Math.PI / 2, len, SEAL, r() < 0.3); }   // along the inside of the quay, bows to it
  yield* pauseModel();
  // Keep the boats on cradles parallel to the quay. With only 25.5 m
  // available the former row of five 5–7 m boats overlapped nose to stern.
  const [A, B] = FP_TON, L = Math.hypot(B[0] - A[0], B[1] - A[1]);
  const tx = (B[0] - A[0]) / L, tz = (B[1] - A[1]) / L;
  for (let k = 0; k < 4; k++) {
    const u = (k + .5) * L / 4, len = 4.65 + r() * .7;
    const x = A[0] + tx * u - tz * 3.45, z = A[1] + tz * u + tx * 3.45;
    const y = groundY(x, z), M = frame(x, y, z, tx, tz);
    boat(r, x, z, Math.atan2(tz, tx), len, y + .67, k === 2);
    for (const side of [-1, 1]) box('mnHull', 1.6, .65, .29, { M, p: [0, -.27, side * 1.31], c: '#6a5040' });
    if (k % 2 === 0) box('mnHull', .067, 4.6 + k * .4, .067, { M, p: [0, 1.18, .46], c: '#e3dbca' });
  }
  yield* pauseModel();
  return end('Sferracavallo harbour boats');
}
const HARBOUR = [
  { name: 'Tonnara di Sferracavallo', x: -7428, z: -9389, radius: 30, skipIds: ['w262811344'], walls: ringSegs(FP_TON), build: buildTonnara },
  { name: 'Sferracavallo harbour mole', x: -7552, z: -9405, radius: 120, skipIds: [], build: buildMole },
  { name: 'Sferracavallo harbour boats', x: -7510, z: -9335, radius: 110, skipIds: [], ...streamed(buildBoats) },
];

export const OUT_NORD_COAST = [...BARCARELLO_EST, ...HARBOUR, ...OUT_ADDAURA, ...ADDAURA_EAST_SHORE];
