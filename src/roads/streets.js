// Street surfaces: asphalt, stone paving, raised sidewalks with curbs, road verges, grass, sand and water, draped on the terrain.
// Moved out of main.js so the centro map (D.streets) and the streamed world tiles (src/city/world.js) build the same way.
// buildStreets(streets, opts) returns a Group; streetsIter is the same thing as a generator that yields every few polygons,
// so the world streamer can spread a tile over several frames.
import { altofonteAsphalt } from './altofonte.js';
import { marketAsphalt } from './peranni-asphalt.js';
import { repairedPaving } from './monreale-paving.js';
import { surfStreet } from '../render/city-surface.js';
import * as THREE from 'three';
import { groundY, FBuf, weldSteps, pairs, canvasTex, rnd, rng, signedArea, speckle, rasterMaskIter, hooks } from '../core/core.js';
import { sliceOver } from '../core/slice.js';
import { paintSlope } from './slope.js';
import { paintLawn } from '../city/lawn.js';
import { gardenDraw, gardenPatch, GARDEN_REGION as GR } from '../city/gardens.js';
import { isFastRoad, isLane, builtAt, fastAt } from './road-class.js';
import { crossingHasPaint, goreChevron, paintedSpan, paintRoadStrip, zebraLengthForRoad } from '../signage/markings.js';
import { zoneAt } from '../city/districts.js';   // (Monreale's old town: see oldTown)

export const CURB = 0.15;

// ---------- tiled ground materials (procedural, world-space UVs) ----------
export const TEX = {
  asphalt: canvasTex(512, (g, S) => {
    // Palermo asphalt is sun-bleached, never black (style guide: base #7e7c76). Repair patches and cracks are not painted here: this tile repeats every 6 m, so anything
    // drawn on it comes back as a grid of equal shapes (src/roads/roadwear.js lays the patches and cracks, each in its own place).
    g.fillStyle = '#7e7c76'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 12; i++) { // stains
      g.fillStyle = `rgba(${Math.random() < 0.6 ? '70,68,64' : '150,147,138'},${rnd(0.08, 0.2)})`;
      g.beginPath(); g.ellipse(rnd(0, S), rnd(0, S), rnd(20, 90), rnd(15, 60), rnd(0, 3), 0, 7); g.fill();
    }
    speckle(g, S, 9000, ['#8c8a83', '#6c6a65', '#9a978f', '#74726c'], 1, 3);
  }, 6),
  balate: canvasTex(512, (g, S) => { // worn limestone slabs in running courses of irregular length
    g.fillStyle = '#4f4a43'; g.fillRect(0, 0, S, S);
    const rows = 5, h = S / rows;
    for (let r = 0; r < rows; r++) {
      let x = -rnd(0, 120);
      while (x < S) {
        const w = rnd(110, 230), v = rnd(-0.08, 0.08), base = [166, 158, 146].map(c => Math.round(c * (1 + v)));
        g.fillStyle = `rgb(${base})`;
        for (const dx of [0, S]) g.fillRect(x + 2 - dx, r * h + 2, w - 4, h - 4); // wraps horizontally
        if (Math.random() < 0.2) { // cracked through
          g.strokeStyle = 'rgba(60,55,50,0.6)'; g.lineWidth = 1.2; g.beginPath();
          g.moveTo(x + rnd(10, w - 10), r * h + 2); g.lineTo(x + rnd(10, w - 10), r * h + h - 2); g.stroke();
        }
        x += w;
      }
    }
    speckle(g, S, 5000, ['rgba(255,255,255,0.10)', 'rgba(0,0,0,0.09)'], 1, 3);
    for (let i = 0; i < 5; i++) { g.fillStyle = `rgba(60,55,48,${rnd(0.06, 0.14)})`; g.beginPath(); g.ellipse(rnd(0, S), rnd(0, S), rnd(10, 35), rnd(8, 25), 0, 0, 7); g.fill(); }
  }, 3),
  sidewalk: canvasTex(512, (g, S) => {
    // Worn grey stone slabs in running courses, as on the city's real pavements (billiemi and lava stone, patched with asphalt, stained): mid grey, never pale or clean
    g.fillStyle = '#55554f'; g.fillRect(0, 0, S, S);
    const rows = 4, h = S / rows;
    for (let j = 0; j < rows; j++) {
      const cuts = []; let x = 0; while (x < S - 70) { x += rnd(80, 190); if (x < S - 60) cuts.push(x); }
      let x0 = 0; for (const x1 of [...cuts, S]) {
        const patch = Math.random() < 0.04, v = rnd(-13, 13), c = patch ? [101, 100, 96] : [131 + rnd(-3, 5), 129, 121];
        g.fillStyle = `rgb(${c.map(q => Math.round(q + v))})`; g.fillRect(x0 + 1.5, j * h + 1.5, x1 - x0 - 3, h - 3);
        if (!patch && Math.random() < 0.3) { g.fillStyle = `rgba(60,58,52,${rnd(0.08, 0.2)})`; g.fillRect(x0 + 1.5, j * h + 1.5, x1 - x0 - 3, h - 3); }   // a slab weathered darker
        // Worn bevel and chipped corners confined to paving stones.
        if (!patch) {
          const l = x0 + 2, t = j * h + 2, w = x1 - x0 - 4;
          g.fillStyle = '#fff5d92e';
          g.fillRect(l, t, w, 2); g.fillRect(l, t, 2, h - 4);
          g.fillStyle = '#28282138';
          g.fillRect(l, t + h - 6, w, 2); g.fillRect(l + w - 2, t, 2, h - 4);
          if ((x1 | 0) % 3 === j % 3) {
            g.fillStyle = '#55554f';
            g.beginPath(); g.moveTo(l, t); g.lineTo(l + 9, t); g.lineTo(l, t + 6); g.fill();
          }
        }
        x0 = x1;
      }
    }
    speckle(g, S, 9000, ['rgba(0,0,0,0.13)', 'rgba(255,255,255,0.08)'], 1, 2);
    g.strokeStyle = 'rgba(30,30,28,0.3)'; g.lineWidth = 1.2;
    for (let i = 0; i < 3; i++) { g.beginPath(); let x = rnd(0, S), y = rnd(0, S); g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += rnd(-35, 35); y += rnd(10, 40); g.lineTo(x, y); } g.stroke(); }   // cracked slabs
    for (let i = 0; i < 10; i++) { g.fillStyle = `rgba(25,22,20,${rnd(0.07, 0.17)})`; g.beginPath(); g.ellipse(rnd(0, S), rnd(0, S), rnd(8, 42), rnd(6, 30), rnd(0, 3), 0, 7); g.fill(); }   // stains
    for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(20,20,20,0.35)'; g.beginPath(); g.arc(rnd(0, S), rnd(0, S), rnd(1.2, 2.6), 0, 7); g.fill(); }   // old gum
  }, 2),
  median: canvasTex(256, (g, S) => { // the concrete strip between the two roadways of a dual carriageway: cast slabs, grey, not a pavement
    g.fillStyle = '#6f706b'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const v = rnd(-7, 7); g.fillStyle = `rgb(${[132, 133, 128].map(c => Math.round(c + v))})`; g.fillRect(i * (S / 4) + 2, j * (S / 2) + 2, S / 4 - 4, S / 2 - 4); }
    speckle(g, S, 5000, ['rgba(0,0,0,0.14)', 'rgba(255,255,255,0.07)'], 1, 2);
    for (let i = 0; i < 5; i++) { g.fillStyle = `rgba(30,28,25,${rnd(0.06, 0.14)})`; g.beginPath(); g.ellipse(rnd(0, S), rnd(0, S), rnd(10, 36), rnd(6, 20), 0, 0, 7); g.fill(); }
  }, 2),
  verge: canvasTex(256, (g, S) => { // the strip between kerb-less asphalt and the fields: trodden dry grass, grit and dust
    g.fillStyle = '#8a8372'; g.fillRect(0, 0, S, S);   // dusty grey-brown urban dirt, not beach sand-yellow: it reads as the trodden ground beside a kerb
    for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '104,98,84' : '140,131,112'},${rnd(0.12, 0.3)})`; g.beginPath(); g.ellipse(rnd(0, S), rnd(0, S), rnd(14, 46), rnd(8, 28), rnd(0, 3), 0, 7); g.fill(); }
    speckle(g, S, 7000, ['#9a937f', '#736c5a', '#a39c88', '#675f4e', '#8a8370'], 1, 3);
  }, 3),
  yard: canvasTex(512, (g, S) => { // forecourts, lots and wide verges of the outskirts: cracked sun-bleached asphalt, packed dirt, dust, tufts of dry weeds (seamless: every blob is drawn at its nine wrapped positions)
    const all = fn => { for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { g.save(); g.translate(dx, dy); fn(); g.restore(); } };
    g.fillStyle = '#a19e92'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 46; i++) { // big soft patches: asphalt grey, bare earth, pale dust
      const x = rnd(0, S), y = rnd(0, S), rx = rnd(40, 150), ry = rnd(30, 110), a = rnd(0, 3), c = Math.random(), col = c < 0.58 ? '128,126,118' : c < 0.76 ? '178,166,138' : '198,193,178';
      g.fillStyle = `rgba(${col},${rnd(0.18, 0.4)})`; all(() => { g.beginPath(); g.ellipse(x, y, rx, ry, a, 0, 7); g.fill(); });
    }
    for (let i = 0; i < 4; i++) { // an asphalt patch with a ragged edge, and a repair slab inside it
      const x = rnd(0, S), y = rnd(0, S), w = rnd(110, 230), h = rnd(70, 150), a = rnd(-0.3, 0.3);
      all(() => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = 'rgba(112,110,105,0.5)'; g.beginPath(); g.moveTo(0, 0);
        for (let k = 1; k <= 10; k++) g.lineTo(w * k / 10, rnd(-5, 5)); for (let k = 1; k <= 7; k++) g.lineTo(w + rnd(-6, 6), h * k / 7); for (let k = 9; k >= 0; k--) g.lineTo(w * k / 10, h + rnd(-5, 5)); for (let k = 6; k >= 1; k--) g.lineTo(rnd(-6, 6), h * k / 7);
        g.closePath(); g.fill(); g.strokeStyle = 'rgba(64,62,58,0.4)'; g.lineWidth = 1.5; g.stroke();
        g.fillStyle = 'rgba(122,120,115,0.45)'; g.fillRect(w * 0.15, h * 0.2, w * 0.4, h * 0.45); g.restore(); });
    }
    const weeds = [];
    for (let i = 0; i < 16; i++) { // cracks wander across; tufts grow out of them
      let x = rnd(0, S), y = rnd(0, S), a = rnd(0, 6.28); const pts = [[x, y]];
      for (let k = 0; k < 14; k++) { a += rnd(-0.7, 0.7); x += Math.cos(a) * rnd(8, 22); y += Math.sin(a) * rnd(8, 22); pts.push([x, y]); if (Math.random() < 0.25) weeds.push([x, y]); }
      g.strokeStyle = `rgba(70,68,62,${rnd(0.3, 0.5)})`; g.lineWidth = rnd(1, 2); all(() => { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (const p of pts) g.lineTo(p[0], p[1]); g.stroke(); });
    }
    for (let i = 0; i < 26; i++) weeds.push([rnd(0, S), rnd(0, S)]);
    const hay = ['#8a8a50', '#a89d5e', '#6f7442', '#bbae78', '#5f6a3a'];
    for (const [x, y] of weeds) { // a tuft: a fan of thin blades in dry greens and straw
      const n = 7 + ((Math.random() * 8) | 0), cols = []; for (let k = 0; k < n; k++) cols.push([hay[(Math.random() * hay.length) | 0], rnd(-1.1, 1.1), rnd(7, 18)]);
      all(() => { for (const [c, a, l] of cols) { g.strokeStyle = c; g.lineWidth = rnd(0.8, 1.6); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.sin(a) * l, y - Math.cos(a) * l); g.stroke(); } });
    }
    for (let i = 0; i < 7; i++) { g.fillStyle = `rgba(50,46,40,${rnd(0.05, 0.1)})`; const x = rnd(0, S), y = rnd(0, S), r = rnd(10, 40), a = rnd(0, 3); all(() => { g.beginPath(); g.ellipse(x, y, r, r * 0.5, a, 0, 7); g.fill(); }); } // oil
    for (let i = 0; i < 9000; i++) { g.fillStyle = ['#a39d8c', '#827e72', '#aaa493', '#8f897a', '#b3ac98'][i % 5]; const r = rnd(1, 3), x = rnd(0, S), y = rnd(0, S); g.fillRect(x, y, r, r); if (x > S - 3) g.fillRect(x - S, y, r, r); if (y > S - 3) g.fillRect(x, y - S, r, r); }
  }, 12),
  grass: canvasTex(256, paintLawn, 3),
  sand: canvasTex(256, (g, S) => { // beaches of the world tiles (Mondello: pale, fine, slightly rippled sand)
    g.fillStyle = '#ddd3b9'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 26; i++) { // wind ripples and footprints-sized dimples
      g.fillStyle = `rgba(${Math.random() < 0.5 ? '190,172,132' : '236,226,196'},${rnd(0.08, 0.2)})`;
      g.beginPath(); g.ellipse(rnd(0, S), rnd(0, S), rnd(14, 46), rnd(3, 8), rnd(-0.3, 0.3), 0, 7); g.fill();
    }
    speckle(g, S, 3600, ['#e6dab6', '#c9ba90', '#d3c49a', '#ece2c2', '#bfae84'], 1, 2);
  }, 6),
  terrain: canvasTex(512, paintSlope, 48),
};

// ---------- the historic centre keeps its slabs, the rest of the city does not ----------
// The Comune's pavement and plaza polygons are wide in the outskirts where a pavement is really a hard shoulder, a forecourt, a car park or a lot (photos at Via Messina Marine, Via Ciaculli, Via Oreto: rough asphalt,
// dirt and weeds, never a pale slab plain). The terrain's inferred ground (src/city/world.js) keeps its slabs inside HIST_R0 of the Quattro Canti (the old town, the 19th century grid, Politeama, Via della Liberta, Notarbartolo) and fades to yard by HIST_R1.
// A raised polygon of the streets beyond OLD_R is drawn with TEX.yard when all of this holds: its mean width (2 area / perimeter, the cuts along the 62.5 m chunk grid not counted) is YARD_WIDTH.raised or more (a paving
// polygon: YARD_WIDTH.paving), few walls stand within 45 m of it (opts.density: a wide pavement in front of a row of buildings is a pavement), and it is not a kerbed island between two carriageways (kerbs all round it
// and under ISLAND_WIDTH wide: the median of Viale Regione Siciliana, su09). Mondello (the garden region, src/city/gardens.js) is left alone: its piazza and promenade are real. The terrain does the same with its own inferred paving (src/city/world.js).
export const HIST_R0 = 2200, HIST_R1 = 3000;
export const histW = (x, z) => { const t = Math.min(1, Math.max(0, (Math.hypot(x, z) - HIST_R0) / (HIST_R1 - HIST_R0))); return 1 - t * t * (3 - 2 * t); };
const YARD_WIDTH = { raised: 4.6, paving: 9 }, ISLAND_WIDTH = 6.5, SPARSE = 0.10, OLD_R = 1800;   // OLD_R: inside it every polygon keeps its slabs
const PORT = { x0: 0, x1: 1500, z0: -3500, z1: 0 };   // the port's quays keep their slabs: few walls stand near them, so the density test would make yards of them, piece by piece
const CHUNK_M = 62.5;
function curbIndex(curbs) {   // the kerb lines as points every 1.5 m in 2 m cells
  const g = new Map();
  for (const flat of curbs || []) for (let i = 0; i + 3 < flat.length; i += 2) {
    const ax = flat[i], az = flat[i + 1], bx = flat[i + 2], bz = flat[i + 3], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 1.5));
    for (let q = 0; q <= n; q++) { const x = ax + (bx - ax) * q / n, z = az + (bz - az) * q / n, k = Math.floor(x / 2) * 100003 + Math.floor(z / 2); const a = g.get(k); if (a) a.push(x, z); else g.set(k, [x, z]); }
  }
  return g;
}
function nearCurb(g, x, z) {
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = g.get((Math.floor(x / 2) + i) * 100003 + Math.floor(z / 2) + j); if (a) for (let q = 0; q < a.length; q += 2) if (Math.hypot(a[q] - x, a[q + 1] - z) < 1.2) return true; }
  return false;
}
const isCut = (ax, az, bx, bz) => (Math.abs(ax - bx) < 0.2 && Math.abs(ax - Math.round(ax / CHUNK_M) * CHUNK_M) < 0.2) || (Math.abs(az - bz) < 0.2 && Math.abs(az - Math.round(az / CHUNK_M) * CHUNK_M) < 0.2);
// A pavement polygon (its outer ring) along a fast road (src/roads/expressway.js fastIndex): half of its corners within FAST_PAVE m of the carriageway's edge and nearer to it than to any other road
const FAST_PAVE = 9;
const besideFast = (fi, ring) => {
  const n = ring.length >> 1, st = Math.max(1, Math.floor(n / 16)); let k = 0, hit = 0;
  for (let i = 0; i < n; i += st) { const x = ring[2 * i], z = ring[2 * i + 1], f = fi.fast(x, z); k++; if (f < FAST_PAVE && fi.other(x, z) > f + 4) hit++; }
  return hit * 2 >= k;
};
function isYard(poly, minWidth, ctx) {
  const r0 = poly[0], x0 = r0[0], z0 = r0[1];
  if (Math.hypot(x0, z0) < OLD_R || (x0 > GR.x0 && x0 < GR.x1 && z0 > GR.z0 && z0 < GR.z1) || (x0 > PORT.x0 && x0 < PORT.x1 && z0 > PORT.z0 && z0 < PORT.z1)) return false;
  if (ctx.fast && besideFast(ctx.fast, r0)) return true;   // along a fast road (a lane only where nothing is built beside it, src/roads/road-class.js) the pavement is a hard shoulder of the real ground, never slabs
  let a = 0, per = 0;
  for (let k = 0; k < poly.length; k++) {
    const r = poly[k], n = r.length >> 1; let s = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = r[2 * i], az = r[2 * i + 1], bx = r[2 * j], bz = r[2 * j + 1];
      s += ax * bz - bx * az;
      if (!isCut(ax, az, bx, bz)) per += Math.hypot(bx - ax, bz - az);
    }
    a += (k ? -1 : 1) * Math.abs(s) / 2;
  }
  if (!(a > 40 && per > 0)) return false;
  const mw = 2 * a / per;
  if (mw < minWidth) return false;
  if (ctx.density) { let cx = 0, cz = 0; const m = r0.length >> 1; for (let i = 0; i < m; i++) { cx += r0[2 * i]; cz += r0[2 * i + 1]; } if (ctx.density(cx / m, cz / m) >= SPARSE) return false; }   // walls all round: the pavement of a street
  if (mw < ISLAND_WIDTH && ctx.lines?.length) {   // kerbs along nearly all of its edge: an island or median, not a lay-by
    // Most tiles never reach this test. The paving pass cannot reach it
    // at all because its minimum yard width exceeds ISLAND_WIDTH.
    ctx.curbs ||= curbIndex(ctx.lines);
    let tot = 0, hit = 0;
    const r = r0, n = r.length >> 1;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, ax = r[2 * i], az = r[2 * i + 1], bx = r[2 * j], bz = r[2 * j + 1];
      if (isCut(ax, az, bx, bz)) continue;
      const len = Math.hypot(bx - ax, bz - az), m = Math.max(1, Math.floor(len / 3));
      for (let q = 0; q < m; q++) { tot += len / m; if (nearCurb(ctx.curbs, ax + (bx - ax) * (q + 0.5) / m, az + (bz - az) * (q + 0.5) / m)) hit += len / m; }
    }
    if (tot > 0 && hit / tot > 0.8) return false;
  }
  return true;
}

// ---------- street geometry ----------
// Triangulated street polygons have long triangles that would cut through the terrain between
// their corners; split them until every edge is short enough to follow the lidar ground.
const DRAPE_MAX = 5;
// Only split a ground triangle when the ground under it actually bends (measured by the perf work: 2.33M -> 1.25M visible
// triangles at Quattro Canti for a 0.05-0.08% pixel difference); very long triangles are split anyway.
const FLAT_TOL = 0.04, SPLIT_ANYWAY = 40;
// On benched hill tiles (opts.fine) a triangle over 5 m is split as soon as the ground under it is more than 10 cm off its plane, whatever the
// 18 m cap says: a road that climbs and turns (a hairpin, a gully crossing) otherwise gets a long triangle that cuts across the bench, banked
// by metres and hanging off the ground the car drives on. Everywhere else the gate above is unchanged.
const FINE_MIN = 5, FINE_TOL = 0.1;
let GROUND = groundY, FINE = false;   // set per streetsIter call: the ground to drape on (a tile's own, see src/city/world.js groundFor) and the fine split above
function bends(a, b, c, tol = FLAT_TOL) {
  const ga = GROUND(a.x, a.y), gb = GROUND(b.x, b.y), gc = GROUND(c.x, c.y);
  return Math.abs(GROUND((a.x + b.x) / 2, (a.y + b.y) / 2) - (ga + gb) / 2) > tol
    || Math.abs(GROUND((b.x + c.x) / 2, (b.y + c.y) / 2) - (gb + gc) / 2) > tol
    || Math.abs(GROUND((c.x + a.x) / 2, (c.y + a.y) / 2) - (gc + ga) / 2) > tol
    || Math.abs(GROUND((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3) - (ga + gb + gc) / 3) > tol;
}
function drape(buf, a, b, c, lift, col, m, max, depth = 0) {
  const ab = a.distanceTo(b), bc = b.distanceTo(c), ca = c.distanceTo(a), longest = Math.max(ab, bc, ca);
  if (depth < 8 && ((longest > max && (longest > SPLIT_ANYWAY || bends(a, b, c))) || (FINE && longest > FINE_MIN && bends(a, b, c, FINE_TOL)))) {
    // split the longest edge; winding is preserved in both halves
    if (longest === ab) { const d = a.clone().lerp(b, 0.5); drape(buf, a, d, c, lift, col, m, max, depth + 1); drape(buf, d, b, c, lift, col, m, max, depth + 1); }
    else if (longest === bc) { const d = b.clone().lerp(c, 0.5); drape(buf, a, b, d, lift, col, m, max, depth + 1); drape(buf, a, d, c, lift, col, m, max, depth + 1); }
    else { const d = c.clone().lerp(a, 0.5); drape(buf, a, b, d, lift, col, m, max, depth + 1); drape(buf, d, b, c, lift, col, m, max, depth + 1); }
    return;
  }
  if (NUDGE) {   // a piece cut along a tunnel's cutting: its corners on the wall line read the ground on their own side of it (a hair towards the middle)
    const cx = (a.x + b.x + c.x) / 3, cy = (a.y + b.y + c.y) / 3;
    for (const p of [a, b, c]) buf.v(p.x, GROUND(p.x + (cx - p.x) * 0.02, p.y + (cy - p.y) * 0.02) + lift, p.y, 0, 1, 0, TINT ? TINT(p.x, p.y) : col, ROT ? (ROT[0] * p.x + ROT[1] * p.y) / m : p.x / m, ROT ? (ROT[0] * p.y - ROT[1] * p.x) / m : p.y / m);
    return;
  }
  for (const p of [a, b, c]) buf.v(p.x, GROUND(p.x, p.y) + lift, p.y, 0, 1, 0, TINT ? TINT(p.x, p.y) : col, ROT ? (ROT[0] * p.x + ROT[1] * p.y) / m : p.x / m, ROT ? (ROT[0] * p.y - ROT[1] * p.x) / m : p.y / m);
}
let NUDGE = false;
// drape a triangle, split first along the walls of any tunnel cutting it crosses (src/roads/bridges.js cutPieces): draped whole it hung from the top of the wall to the floor
function drapeCut(buf, a, b, c, lift, col, m, max, layer) {
  const pc = hooks.cutPieces ? hooks.cutPieces(a.x, a.y, b.x, b.y, c.x, c.y) : null;
  if (!pc) { drape(buf, a, b, c, lift, col, m, max); return; }
  NUDGE = true;
  // Surface planting belongs above the underpass. Projecting it onto the
  // ramp leaves green stripes across both lanes at Viale Regione.
  const pieces = layer === 'green' || layer === 'verge' ? pc.out : pc.out.concat(pc.in);
  for (const P of pieces) for (let q = 2; q + 3 < P.length; q += 2) drape(buf, new THREE.Vector2(P[0], P[1]), new THREE.Vector2(P[q], P[q + 1]), new THREE.Vector2(P[q + 2], P[q + 3]), lift, col, m, max);
  NUDGE = false;
}
// The pavement's slabs lie square to the road: a raised triangle's uvs are turned to the direction of the kerb nearest its middle (ROT: cos, sin of that turn;
// a square grid, so the turn is taken within a quarter turn, in steps of 5 degrees so that neighbours along a straight kerb agree). src/render/city-surface.js reads the slabs' picture with these uvs.
let ROT = null;
function kerbDirs(curbs) {   // the kerb lines' segments in 6 m cells: [ax, az, bx, bz]
  const g = new Map();
  for (const flat of curbs || []) for (let i = 0; i + 3 < flat.length; i += 2) {
    const ax = flat[i], az = flat[i + 1], bx = flat[i + 2], bz = flat[i + 3], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 3));
    for (let q = 0; q <= n; q++) { const k = Math.floor((ax + (bx - ax) * q / n) / 6) * 100003 + Math.floor((az + (bz - az) * q / n) / 6); let a = g.get(k); if (!a) g.set(k, a = []); if (a[a.length - 4] !== ax || a[a.length - 3] !== az) a.push(ax, az, bx, bz); }
  }
  return g;
}
function kerbTurn(g, x, z, period = Math.PI / 2) {   // period: a quarter turn for the square slabs, a half turn for the road, whose picture has a grain (it runs with the kerb)
  let best = 324, th = 0;
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) { const a = g.get((Math.floor(x / 6) + i) * 100003 + Math.floor(z / 6) + j); if (!a) continue;
    for (let q = 0; q < a.length; q += 4) { const dx = a[q + 2] - a[q], dz = a[q + 3] - a[q + 1], l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[q]) * dx + (z - a[q + 1]) * dz) / l2)), ex = a[q] + dx * t - x, ez = a[q + 1] + dz * t - z, d = ex * ex + ez * ez;
      if (d < best && l2 > 1) { best = d; th = Math.atan2(dz, dx); } } }
  const Q = period, S5 = Math.PI / 36; th = Math.round((((th % Q) + Q) % Q) / S5) * S5;
  return th ? [Math.cos(th), Math.sin(th)] : null;
}
let TINT = null;   // opts.tint(layer) -> (x, z) -> THREE.Color: the colours of the orthophotos relative to the layer's own texture (tile.gt, src/city/world.js)
export const LAYERS = { asphalt: 0.0, paving: 0.01, sand: 0.005, verge: 0.004, water: -0.25, raised: CURB, median: CURB, green: CURB + 0.01 };
// World tiles are seen from far away: pull each layer towards the camera in depth so 0.15 m of lift doesn't z-fight at 1 km.
const POLY_OFFSET = { asphalt: [-2, -2], sand: [-1, -1], verge: [-1, -1], paving: [-3, -3], water: [0, 0], raised: [-4, -4], median: [-4, -4], green: [-5, -5], yard: [-4, -4] };

const matCache = new Map();
export function raisedMaterial(gardens) { return layerMaterial('raised', true, gardens); }
function layerMaterial(layer, offset, gardens) {
  const masked = offset && layer === 'raised' && gardens;
  const key = layer + (masked ? '+garden' : offset ? '+' : '');
  let mat = matCache.get(key);
  if (mat) return mat;
  const tex = { asphalt: TEX.asphalt, paving: TEX.balate, raised: TEX.sidewalk, median: TEX.median, green: TEX.grass, sand: TEX.sand, verge: TEX.verge, yard: TEX.yard }[layer];
  mat = layer === 'water'
    ? new THREE.MeshStandardMaterial({ color: '#2a6f8c', roughness: 0.1 })
    : new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: layer === 'asphalt' ? 0.77 : 0.95 });
  // Sunlit asphalt still reads grey beside warm paving. Keep the ortho
  // variation, and the balate and footway materials on their own palettes.
  if (layer === 'asphalt') mat.color.setRGB(.77, .81, .88);
  if (layer === 'yard') mat.color.setRGB(1.34, 1.32, 1.27);   // the texture is drawn dark so it can hold dark cracks; this brings the dust and asphalt to the grey of the photos
  if (masked) gardenPatch(mat, TEX.grass);   // Mondello's villa yards are gardens, see src/city/gardens.js
  if (['asphalt', 'paving', 'raised'].includes(layer)) mat.userData.cassaro = layer;
  surfStreet(mat, layer, tex && tex.metres);   // patches, slabs and polished balate (src/render/city-surface.js)
  if (offset) { const [f, u] = POLY_OFFSET[layer]; mat.polygonOffset = true; mat.polygonOffsetFactor = f; mat.polygonOffsetUnits = u; }
  matCache.set(key, mat);
  return mat;
}
let curbMat = null;
const WHITE = new THREE.Color(1, 1, 1);

const asphaltRepairs = (x, z) => marketAsphalt(x, z) || altofonteAsphalt(x, z);

// opts: layers (names to build, default all of LAYERS), curbs (default true), offset (depth offset for streamed tiles).
export function* streetsIter(streets, group, opts = {}) {
  const layers = opts.layers || Object.keys(LAYERS), offset = !!opts.offset, dmax = opts.drape || DRAPE_MAX, chunk = opts.chunk === undefined ? 250 : opts.chunk; // opts.drape: longest triangle edge (m); streamed tiles use more
  let tris = 0;
  const yctx = { density: opts.density, lines: streets.curbs, curbs: null, fast: offset ? opts.fast : null };
  const g0 = opts.ground || groundY, f0 = !!opts.fine;   // (set again after every yield: another tile's build may have run in between)
  GROUND = g0; FINE = f0;
  const gardens = opts.gardens !== false;
  if (offset && gardens) gardenDraw(streets, opts.renderer);
  for (const layer of layers) {
    // Repair only the rendered surface in its original material pass.
    // The raster inputs drive deterministic furniture, trees and traffic.
    const patch = layer === 'paving' ? repairedPaving : layer === 'asphalt' ? asphaltRepairs : null;
    const extra = patch && streets.aoi && patch(streets.aoi[0], streets.aoi[1]);
    const polys = extra ? (streets[layer] || []).concat(extra) : streets[layer];
    if (!polys || !polys.length) continue;
    const tex = { asphalt: TEX.asphalt, paving: TEX.balate, raised: TEX.sidewalk, median: TEX.median, green: TEX.grass, sand: TEX.sand, verge: TEX.verge }[layer];
    const m = tex ? tex.metres : 1, lift = LAYERS[layer], bufs = new Map(), ybufs = new Map(), ym = TEX.yard.metres, yw = offset && YARD_WIDTH[layer];
    TINT = opts.tint ? opts.tint(layer) : null;
    const kd = (layer === 'raised' || layer === 'asphalt') && streets.curbs && streets.curbs.length ? kerbDirs(streets.curbs) : null;
    for (const poly of polys) {
      const repair = extra && extra.includes(poly);
      // one mesh per chunk (opts.chunk metres, default 250; 0 = a single mesh, as the streamed world tiles want) so frustum culling helps
      const ck = chunk ? Math.floor(poly[0][0] / chunk) * 100003 + Math.floor(poly[0][1] / chunk) : 0;
      const yard = yw && isYard(poly, yw, yctx), bm = yard ? ybufs : bufs;
      let buf = bm.get(ck); if (!buf) bm.set(ck, buf = new FBuf());
      const contour = pairs(poly[0]).map(p => new THREE.Vector2(p[0], p[1]));
      const holes = poly.slice(1).map(h => pairs(h).map(p => new THREE.Vector2(p[0], p[1])));
      let tris3;
      try { tris3 = THREE.ShapeUtils.triangulateShape(contour, holes); } catch (e) { continue; }
      const all = contour.concat(...holes);
      for (const t of tris3) {
        let [a, b, c] = t.map(i => all[i]);
        if ((b.y - a.y) * (c.x - a.x) - (b.x - a.x) * (c.y - a.y) < 0) [b, c] = [c, b];
        ROT = kd && !yard ? kerbTurn(kd, (a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3, layer === 'asphalt' ? Math.PI : Math.PI / 2) : null;
        drapeCut(buf, a, b, c, lift, WHITE, yard ? ym : m, repair && layer === 'paving' ? Math.min(4, dmax) : dmax, layer); ROT = null;
        if (sliceOver()) { const tt = TINT; yield; GROUND = g0; FINE = f0; TINT = tt; }
      }
    }
    for (const [bm, ly] of [[bufs, layer], [ybufs, 'yard']]) for (const buf of bm.values()) {
      if (!buf.n) continue;
      const mesh = buf.mesh(layerMaterial(ly, offset, gardens));
      yield* weldSteps(mesh.geometry);
      mesh.receiveShadow = true;
      mesh.name = 'street_' + ly;
      tris += buf.n / 3;
      group.add(mesh);
    }
    yield; GROUND = g0; FINE = f0;
  }
  TINT = null; FINE = false;
  // Curbs: the road is on the left of each line. Vertical face plus a stone top strip.
  if (opts.curbs !== false && streets.curbs && streets.curbs.length) {
    const curb = new FBuf(), stone = new THREE.Color('#d6d1cb'), TOP = 0.28;
    for (const flat of streets.curbs) {
      const p = pairs(flat); let run = 0;   // run: metres along the kerb line, for the stones' picture (u: 2 m to a repeat; v: 0 the pavement's side of the top, 0.5 the road's edge, 1 the gutter)
      for (let i = 0; i < p.length - 1; i++) {
        const a = p[i], b = p[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
        if (len < 0.01) continue;
        const ua = run / 2, ub = (run += len) / 2;
        const nx = -dz / len, nz = dx / len; // towards the road
        const ga = GROUND(a[0], a[1]), gb = GROUND(b[0], b[1]);
        if (Math.abs(ga - gb) > 1.2 && Math.abs(ga - gb) > len * 0.6) continue;   // a kerb that crosses the wall of a cutting: one end on the street, one on the trench floor, it stood as a pale blade up the wall
        const A0 = [a[0], ga, a[1]], B0 = [b[0], gb, b[1]], A1 = [a[0], ga + CURB + 0.005, a[1]], B1 = [b[0], gb + CURB + 0.005, b[1]];
        [[A0, ua, 1], [B0, ub, 1], [A1, ua, 0.5], [B0, ub, 1], [B1, ub, 0.5], [A1, ua, 0.5]].forEach(([q, u, w]) => curb.v(q[0], q[1], q[2], nx, 0, nz, stone, u, w, w === 1 ? .39 : .79));
        const Ai = [a[0] - nx * TOP, ga + CURB + 0.005, a[1] - nz * TOP], Bi = [b[0] - nx * TOP, gb + CURB + 0.005, b[1] - nz * TOP];
        [[A1, ua, 0.5], [B1, ub, 0.5], [Ai, ua, 0], [B1, ub, 0.5], [Bi, ub, 0], [Ai, ua, 0]].forEach(([q, u, w]) => curb.v(q[0], q[1], q[2], 0, 1, 0, stone, u, w));
      }
      if (sliceOver()) { yield; GROUND = g0; }
    }
    if (curb.n) {
      curbMat = curbMat || new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
      curbMat.userData.detailLayer = 8;   // the kerb stones' picture (src/render/detail-tex.js DL.kerb)
      curbMat.polygonOffset = true; curbMat.polygonOffsetFactor = -6; curbMat.polygonOffsetUnits = -6;   // the stone's top shows as a band of its own between the pavement's slabs and the road (the raised layer is pulled -4)
      const curbMesh = curb.mesh(curbMat);
      yield* weldSteps(curbMesh.geometry);
      curbMesh.receiveShadow = true;
      curbMesh.name = 'street_curbs';
      tris += curb.n / 3;
      group.add(curbMesh);
    }
  }
  GROUND = groundY;
  group.userData.tris = (group.userData.tris || 0) + tris;
  return group;
}

export function buildStreets(streets, opts) {
  const group = new THREE.Group();
  const it = streetsIter(streets, group, opts);
  while (!it.next().done);
  return group;
}

// ---------- road paint outside the centro: lane lines, edge lines, approach lines, stop lines, gore hatching and zebra crossings (world tiles) ----------
// Palermo's surfaced roads outside the centro storico carry white paint (worn, never fresh). Roads under 5.5 m wide (vicoli, service roads) get none. What it is built from:
//   * the pattern of Palermo's dashed lines, measured on the photographs: a 2.2 m dash every 6 m (the game used 3 m every 9);
//   * the OSM class, width (cw), lanes (l), one-way (o), maxspeed (ms) and junction of the baked road; the traffic signals of the tile's props (a stop line before each);
//   * on the fast roads (motorway, trunk, the primary carriageways of Viale Regione Siciliana, their slip roads) the edge of the real asphalt (an exact raster of the tile's asphalt,
//     like src/roads/roadwear.js uses): the edge lines stand 1.3 m inside it and the lanes divide what is between, so the paint follows a road the baked width understates;
//   * the dashes stop where another road crosses or joins (junctions stay clear); the last 15 m of a dashed centre line before one is solid (the approach line).
// Design values, not data: the 1.3 m shoulder, the 15 m approach, the 6.5 m stop line setback, the hatching of the gores. Not in the tiles, so not painted: cycle lanes, bus lanes and
// parking bays (OSM tags them on a few dozen ways here, mostly as "no"), stop signs (props do not carry highway=stop), the hatched areas beside the tram (no polygon for them).
const CAR_W = { motorway: 8, motorway_link: 4.5, trunk: 9, trunk_link: 4.5, primary: 10, primary_link: 4.5, secondary: 9, secondary_link: 4.5,
  tertiary: 8, tertiary_link: 4.5, unclassified: 6, residential: 5.5, living_street: 4.5, service: 3.5 };
const EDGE_LINED = new Set(['motorway', 'trunk', 'primary', 'motorway_link', 'trunk_link', 'primary_link', 'secondary', 'secondary_link']);
const EDGE_IF_FAST = new Set(['tertiary', 'tertiary_link', 'unclassified']);   // these too when OSM gives them a limit of 50 or more
const BUS_PAINT = new THREE.Color('#e9ac38');
const PAINT = new THREE.Color('#dedbd0');
const CENTRO_MAIN = new Set(['primary', 'secondary', 'tertiary']);
const TOWNS = new Set(['villabate', 'belmonte', 'capaci']);   // towns outside Palermo inside the map (see oldTown)
const UNLINED = new Set(['residential', 'living_street']);   // no lane paint unless OSM maps lanes (see bareStreet)
const DASH = 2.2, PERIOD = 5.9, SAMPLE = 1.2, APPROACH = 15, STOP_BACK = 6.5, ARROW_BACK = 9, SHOULDER_IN = 1.3, THIN = 4.8;
const NOEXP = typeof location !== 'undefined' && new URLSearchParams(location.search).has('noexpressway');
const fastRoad = isFastRoad;   // (src/roads/road-class.js: the motorways, the expressways and their slip roads, and the Viale's carriageways whatever the data says their class is)
let paintMat = null;

// The zebra across the mouth of a side street on a main road (zw18, Via Bronte at Via Castellana; the survey's "a zebra at the corner" all over the west), just past the flare of
// its mouth. Decided here, before the paint, so the paint leaves it clear and puts the side street's stop line beside it; src/props/props.js draws the stripes (tile.sideZebras).
// A side street that ends on a main road running through is a junction of two ways and three arms. Its own random stream, seeded by the tile, so these change nothing else.
// tile: { streets, buildings, crossings (the tile's OSM crossing items), raised(x, z), seed }. Returns [{ x, z, tx, tz, e1, e2, jx, jz, ri, inbound, oneway }]: the centre,
// (tx, tz) along the side street away from the junction, e1 / e2 the asphalt either side ((-tz, tx) and back), the junction, the road, and whether traffic arrives along it.
const ZB_MAIN = new Set(['primary', 'secondary', 'tertiary']), ZB_SIDE = new Set(['residential', 'unclassified', 'living_street']);
const ZB_DRIVE = new Set(['primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service']);
export function* sideZebrasIter(roads, tile) {
  const st = tile && tile.streets, out = [];
  if (!st || !st.aoi || !st.asphalt || !st.asphalt.length) return out;
  const road = yield* rasterMaskIter([st.asphalt], st.aoi, 2);   // (the mask the paint and src/props/props.js use: made once)
  const [x0, z0, x1, z1] = st.aoi, inBounds = (x, z) => x >= x0 && x < x1 && z >= z0 && z < z1, hyp = (a, b) => Math.sqrt(a * a + b * b);
  const march = (cx, cz, nx, nz, maxd) => { let d = 0; for (let s = 0.3; s <= maxd; s += 0.3) { if (!road(cx + nx * s, cz + nz * s)) break; d = s; } return d; };
  // how built-up a spot is (src/props/props.js builtUp: the share of the 120 m square round it covered by the tile's buildings)
  const BU = 40, bCov = new Map();
  for (const b of tile.buildings || []) {
    const q = pairs(b.p); let a0 = 1e9, a1 = -1e9, c0 = 1e9, c1 = -1e9;
    for (const [x, z] of q) { if (x < a0) a0 = x; if (x > a1) a1 = x; if (z < c0) c0 = z; if (z > c1) c1 = z; }
    const k = Math.floor((a0 + a1) / 2 / BU) * 4096 + Math.floor((c0 + c1) / 2 / BU); bCov.set(k, (bCov.get(k) || 0) + Math.abs(signedArea(q)));
  }
  const builtUp = (x, z) => {
    const ci = Math.floor(x / BU), cj = Math.floor(z / BU); let a = 0;
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) a += bCov.get(i * 4096 + j) || 0;
    const fx = (Math.min((ci + 2) * BU, x1 + 6) - Math.max((ci - 1) * BU, x0 - 6)) / (3 * BU), fz = (Math.min((cj + 2) * BU, z1 + 6) - Math.max((cj - 1) * BU, z0 - 6)) / (3 * BU);
    return Math.max(0, Math.min(1, (a / (9 * BU * BU * Math.max(0.35, fx * fz)) - 0.05) / 0.1));
  };
  const raised = tile.raised || (() => false);
  // the junctions, in the order src/props/props.js finds them
  const juncs = new Map();
  roads.forEach((r, ri) => {
    if (!ZB_DRIVE.has(r.k)) return;
    const p = pairs(r.p);
    for (const v of [p[0], p[p.length - 1], ...p.slice(1, -1)]) {
      const key = Math.round(v[0] * 10) + ',' + Math.round(v[1] * 10); let j = juncs.get(key);
      if (!j) juncs.set(key, j = { x: v[0], z: v[1], roads: new Set(), n: 0 });
      j.roads.add(ri); j.n++;
    }
  });
  yield;
  const done = (tile.crossings || []).map(c => [c.x, c.z]); // preserve both marked and explicitly unmarked crossings
  const zr = rng(tile.seed || 0);
  for (const j of juncs.values()) {
    if (j.roads.size < 2 && j.n < 3) continue;
    let arms = 0, main = false;
    for (const ri of j.roads) { const r = roads[ri], q = r.p, last = q.length - 2; let ix = -1; for (let i = 0; i < q.length; i += 2) if (Math.abs(q[i] - j.x) < 0.2 && Math.abs(q[i + 1] - j.z) < 0.2) { ix = i; break; } arms += ix === 0 || ix === last ? 1 : 2; if (ZB_MAIN.has(r.k)) main = true; }
    if (!main || arms < 3) continue;
    for (const ri of j.roads) {
      const r = roads[ri]; if (!ZB_SIDE.has(r.k) || r.br || r.tn) continue;
      const p = pairs(r.p), idx = p.findIndex(v => Math.abs(v[0] - j.x) < 0.2 && Math.abs(v[1] - j.z) < 0.2); if (idx !== 0 && idx !== p.length - 1) continue;   // (the street has to end here)
      const o = idx === 0 ? p[1] : p[p.length - 2], L = hyp(o[0] - j.x, o[1] - j.z), pick = zr(); if (L < 9) continue;
      const tx = (o[0] - j.x) / L, tz = (o[1] - j.z) / L, wAt = d => { const x = j.x + tx * d, z = j.z + tz * d; return march(x, z, -tz, tx, 9) + march(x, z, tz, -tx, 9); };
      const wref = Math.min(15, wAt(Math.min(L - 1, 30)));   // the street's own width, well in
      let cx = 0, cz = 0, ok = false;
      for (let d = 4; d <= Math.min(24, L - 3); d += 0.5) {   // past the flare of the mouth (a street meeting the main road at a slant is wide there, zw18 for 20 m): the first spot where it is its own width, and a step further
        const w = wAt(d);
        if (w >= 4.5 && w <= wref + 1.5) { cx = j.x + tx * (d + 1.2); cz = j.z + tz * (d + 1.2); ok = true; break; }
      }
      // a town street (houses round it, or a pavement within 3 m of its asphalt) always has its crossing; a country lane one time in two
      const town = ok && (builtUp(cx, cz) >= 0.4 || [1, -1].some(sg => { const e = march(cx, cz, -tz * sg, tx * sg, 9); for (let q = 0.6; q <= 3; q += 0.6) if (raised(cx - tz * sg * (e + q), cz + tx * sg * (e + q))) return true; return false; }));
      if (!ok || (!town && pick > 0.5) || done.some(d => hyp(d[0] - cx, d[1] - cz) < 9) || !road(cx, cz) || !inBounds(cx, cz) || fastAt(r, cx, cz)) continue;
      const e1 = march(cx, cz, -tz, tx, 9), e2 = march(cx, cz, tz, -tx, 9);
      if (e1 + e2 < 4.5 || e1 + e2 > 16) continue;
      // traffic arrives at the junction along it unless it is one way out of the junction (o 1: along the line's own order)
      const inbound = !(r.o === 1 && idx === 0) && !(r.o === -1 && idx === p.length - 1);
      out.push({ x: cx, z: cz, tx, tz, e1, e2, jx: j.x, jz: j.z, ri, inbound, oneway: !!r.o });
      done.push([cx, cz]);
    }
  }
  return out;
}

// roads: tile roads[]; crossings: tile props items (k 'crossing', x, z); skip(x, z) -> true where something else already paints the road (the centro, src/roads/roadwear.js);
// tile: { streets, signals, zebras } for the asphalt raster, the traffic signals and the side-street zebras (sideZebrasIter) (all optional). Returns a Group (or null when there is nothing to paint).
export function* roadMarksIter(roads, crossings, skip, tile) {
  const cell = 24, grid = new Map(), segs = [];
  const cw = r => r.cw || CAR_W[r.k] || 0;
  roads.forEach((r, id) => {
    const w = cw(r); if (!w || r.tn) return;
    const p = r.p;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const sg = { x0: p[i], z0: p[i + 1], x1: p[i + 2], z1: p[i + 3], hw: w / 2, id };
      segs.push(sg);
      for (let ix = Math.floor(Math.min(sg.x0, sg.x1) / cell); ix <= Math.floor(Math.max(sg.x0, sg.x1) / cell); ix++)
        for (let iz = Math.floor(Math.min(sg.z0, sg.z1) / cell); iz <= Math.floor(Math.max(sg.z0, sg.z1) / cell); iz++) {
          const k = ix * 100003 + iz; let a = grid.get(k); if (!a) grid.set(k, a = []); a.push(sg);
        }
    }
  });
  const distSeg = (x, z, s) => {
    const dx = s.x1 - s.x0, dz = s.z1 - s.z0, l2 = dx * dx + dz * dz;
    const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - s.x0) * dx + (z - s.z0) * dz) / l2)) : 0, qx = s.x0 + dx * t - x, qz = s.z0 + dz * t - z;
    return Math.sqrt(qx * qx + qz * qz);
  };
  const clear = (x, z, id, extra) => { // true when no other road overlaps this spot
    const a = grid.get(Math.floor(x / cell) * 100003 + Math.floor(z / cell)); if (!a) return true;
    for (const s of a) if (s.id !== id && distSeg(x, z, s) < s.hw + extra) return false;
    return true;
  };
  const P = [], N = [], Cc = [], indices = [];
  const quad = (x0, z0, x1, z1, hw, shade, color = PAINT) => paintRoadStrip(x0, z0, x1, z1, hw, groundY, 0.035, corners => {
    // Both triangles have the same paint and normal. Share the diagonal
    // vertices without welding neighbouring strokes of different wear.
    const i = P.length / 3;
    for (const p of corners) {
      P.push(...p);
      N.push(0, 1, 0);
      // Fade ordinary lane paint at existing vertices. Stable world-space
      // values keep shared ends continuous and leave reserved lanes alone.
      const wear = color === PAINT && hw <= .095 ? .62 + .26 * ((Math.imul(Math.floor(p[0]*2), 73856093) ^
        Math.imul(Math.floor(p[2]*2), 19349663)) >>> 0) / 4294967296 : 1;
      const k = shade * wear;
      Cc.push(color.r * k, color.g * k, color.b * k);
    }
    indices.push(i, i+1, i+2, i, i+2, i+3);
  });
  // a filled triangle of paint (x, z pairs), draped like the strips
  const tri = (a, b, c, shade) => {
    const e = 0.035, cr = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    const i = P.length / 3;
    indices.push(i, i+1, i+2);
    for (const q of cr < 0 ? [a, b, c] : [a, c, b]) { P.push(q[0], groundY(q[0], q[1]) + e, q[1]); N.push(0, 1, 0); Cc.push(PAINT.r * shade, PAINT.g * shade, PAINT.b * shade); }
  };
  // a lane arrow at (x, z) for traffic along (ax, az): turns holds 0 (straight), 1 (right), -1 (left). 4.5 m long, the urban size of the Codice della Strada figures.
  const arrowAt = (x, z, ax, az, turns, shade) => {
    const rx = -az, rz = ax, Q = (f, l) => [x + ax * f + rx * l, z + az * f + rz * l];
    const strip = (f0, l0, f1, l1, hw) => { const a = Q(f0, l0), b = Q(f1, l1); quad(a[0], a[1], b[0], b[1], hw, shade); };
    strip(-2.25, 0, turns.includes(0) ? 0.85 : 0.1, 0, 0.08);
    if (turns.includes(0)) tri(Q(0.8, -0.3), Q(0.8, 0.3), Q(2.25, 0), shade);
    for (const sd of [1, -1]) {
      if (!turns.includes(sd)) continue;
      strip(-0.2, 0, 0.55, sd * 0.55, 0.075);
      tri(Q(0.25, sd * 0.42), Q(1.0, sd * 0.42), Q(0.72, sd * 1.05), shade);
    }
  };
  const mappedArrow = (x, z) => ((tile && tile.laneMarks) || []).some(m => m.k === 'arrow' && Math.hypot(m.x - x, m.z - z) < 40);
  const mask = tile && tile.streets && tile.streets.aoi && !NOEXP && roads.some(fastRoad) ? yield* rasterMaskIter([tile.streets.asphalt || []], tile.streets.aoi, 2) : null;
  // the same asphalt mask (src/props/props.js asks for it next, so it is made once) for the width of the ordinary streets: see `thin` below
  const amask = mask || (tile && tile.streets && tile.streets.aoi && tile.streets.asphalt && tile.streets.asphalt.length ? yield* rasterMaskIter([tile.streets.asphalt], tile.streets.aoi, 2) : null);
  let seed = 12345; const rng = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  // The zebras on the tile's roads: mapped crossings and the side streets' (tile.zebras), all painted by the props tile stage. No line runs through one: the lines stop
  // ZB_CLEAR m short of its middle, so a solid approach line ends at it as it does at a junction, and a stop line is put beside it, never on it.
  const ZB_CLEAR = 2.2, zgrid = new Map();
  const addZ = z => { const k = Math.floor(z.x / cell) * 100003 + Math.floor(z.z / cell); let a = zgrid.get(k); if (!a) zgrid.set(k, a = []); a.push(z); };
  for (const c of crossings || []) {   // zebra crossings at OSM crossing nodes, snapped onto the nearest road's centre line
    if (!crossingHasPaint(c)) continue;
    let best = null, bd = 6;
    const ci = Math.floor(c.x / cell), cj = Math.floor(c.z / cell);
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
      for (const s of grid.get(i * 100003 + j) || []) { const d = distSeg(c.x, c.z, s); if (d < bd && s.hw >= 2.5 && !(roads[s.id].br || roads[s.id].j === 'roundabout')) { bd = d; best = s; } }
    }
    if (!best || fastAt(roads[best.id], c.x, c.z) || (skip && skip(c.x, c.z))) continue;   // (a fast road has no zebra in the middle of its carriageway)
    const dx = best.x1 - best.x0, dz = best.z1 - best.z0, L = Math.sqrt(dx * dx + dz * dz) || 1, tx = dx / L, tz = dz / L;
    const t0 = Math.max(0, Math.min(L, (c.x - best.x0) * tx + (c.z - best.z0) * tz));
    const z = { x: best.x0 + tx * t0, z: best.z0 + tz * t0, tx, tz, e1: best.hw, e2: best.hw,
      extraClearance: Math.max(0, zebraLengthForRoad(roads[best.id]) / 2 - 1.6) };
    addZ(z);
  }
  for (const z of (tile && tile.zebras) || []) addZ(z);
  const zebraAt = (x, z, along = ZB_CLEAR) => {   // the zebra this spot is on (within `along` m of its middle along its road, across it to its edges and a little), or null
    const ci = Math.floor(x / cell), cj = Math.floor(z / cell);
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (const q of zgrid.get(i * 100003 + j) || []) {
      const dx = x - q.x, dz = z - q.z, u = dx * q.tx + dz * q.tz, v = -dx * q.tz + dz * q.tx;
      if (Math.abs(u) < along + (q.extraClearance || 0) && v < q.e1 + 0.6 && v > -q.e2 - 0.6) return q;
    }
    return null;
  };
  let n = 0;
  for (let id = 0; id < roads.length; id++) {
    const r = roads[id], w = cw(r);
    // Maqueda's two faded strips border the pedestrian corridor. Keep the
    // paint on asphalt and leave the Quattro Canti crossing clear.
    if (amask && !r.tn && !r.br && r.n === 'Via Maqueda' && r.k === 'pedestrian') {
      const p = r.p;
      let a = 0;
      for (let j = 2; j < p.length; j += 2) {
        const dx = p[j] - p[j - 2], dz = p[j + 1] - p[j - 1], len = Math.hypot(dx, dz);
        if (!len) continue;
        const tx = dx / len, tz = dz / len;
        for (; a < len; a += 2.6) {
          const x = p[j - 2] + tx * a, z = p[j - 1] + tz * a;
          if (Math.abs(z) < 35 || Math.abs(z) > 460 || !clear(x, z, id, 1)) continue;
          for (const off of [-1.9, 1.9]) {
            const u = x - tz * off, v = z + tx * off, endX = u + tx * 1.3, endZ = v + tz * 1.3;
            if (amask(u, v) && amask(endX, endZ)) quad(u, v, endX, endZ, 0.065, 0.62);
          }
        }
        a -= len;
      }
      if (sliceOver()) yield;
      continue;
    }
    const roundabout = r.j === 'roundabout';
    const markedRing = roundabout && r.o && r.l >= 2 && r.l <= 4;
    if (!w || r.tn || r.br || (roundabout && !markedRing) || w < 5.5 || r.p.length < 4) continue;
    // samples every SAMPLE m along the line: position, direction, arc length, blocked (a junction here, or the centro) and the offsets of the left and right edge lines
    const S = []; let base = 0, at = 0;
    for (let i = 0; i + 3 < r.p.length; i += 2) {
      const ax = r.p[i], az = r.p[i + 1], bx = r.p[i + 2], bz = r.p[i + 3], L = Math.hypot(bx - ax, bz - az); if (L < 0.05) continue;
      const tx = (bx - ax) / L, tz = (bz - az) / L;
      for (; at < base + L; at += SAMPLE) S.push({ x: ax + tx * (at - base), z: az + tz * (at - base), tx, tz, a: at });
      base += L;
    }
    if (S.length < 3) continue;
    const m = S.length, hwr = w / 2, lane = isLane(r), fastOpen = lane ? S.map(s => !builtAt(s.x, s.z)) : null;   // fastOpen: where a lane is a fast road (nothing built beside it)
    // the centro is left to src/roads/roadwear.js, except its through roads (Via Roma, Via Maqueda's car stretch, Corso Tukory, Via Lincoln: a 2014-2026 photo of Via Roma shows dashed
    // white lane lines and edge lines, which roadwear never paints), so a main road at least 7.5 m wide keeps its lines there
    const centroMain = CENTRO_MAIN.has(r.k) && (r.cw || r.w || 0) >= 7.5;
    // A19: the Giafar viaduct and its fills carry their own elevated deck.
    // A motorway main line keeps its dividers through ramps, way splits and
    // overpasses. Only the shoulder line must open for merging traffic.
    const giafar = r.k === 'motorway' && r.o && (r.n === 'Diramazione per Via Giafar' || r.n === 'Autostrada Palermo-Catania');
    const blocked = S.map(s => (skip && !centroMain && skip(s.x, s.z)) || !clear(s.x, s.z, id, hwr + 2.2) || zebraAt(s.x, s.z) !== null);   // (a junction, the centro or a zebra)
    const near = new Array(m).fill(1e9);   // metres of arc to the nearest blocked sample
    for (let i = 0, d = 1e9; i < m; i++) { d = blocked[i] ? 0 : d + SAMPLE; near[i] = d; }
    for (let i = m - 1, d = 1e9; i >= 0; i--) { d = blocked[i] ? 0 : d + SAMPLE; if (d < near[i]) near[i] = d; }
    // the edge line offsets (left positive): the mapped half width, or on a fast road the asphalt's own edge less a shoulder
    const Lx = new Array(m).fill(hwr - 0.3), Rx = new Array(m).fill(-(hwr - 0.3));
    if (mask && fastRoad(r)) {
      const probe = (s, side) => { const nx = -s.tz * side, nz = s.tx * side; let e = hwr; if (mask(s.x + nx * e, s.z + nz * e)) while (e < hwr + 8 && mask(s.x + nx * e, s.z + nz * e)) e += 0.5; return e < hwr + 6.5 ? e : -1; };
      const eL = S.map(s => probe(s, 1)), eR = S.map(s => probe(s, -1));
      const sm = (E, i, d) => { let t = 0, k = 0; for (let j = Math.max(0, i - 4); j <= Math.min(m - 1, i + 4); j++) if (E[j] >= 0) { t += E[j]; k++; } return k >= 5 ? t / k : d; };
      for (let i = 0; i < m; i++) { const l = sm(eL, i, -1), rr = sm(eR, i, -1); if (l > 0 && rr > 0 && l + rr > 2 * hwr * 0.9 && (!fastOpen || fastOpen[i])) { Lx[i] = l - SHOULDER_IN; Rx[i] = -(rr - SHOULDER_IN); } }
    }
    const lanes = Math.max(1, r.l || Math.round((Lx[0] - Rx[0]) / 3.2)), wide = (mask && fastRoad(r)) ? Math.min(4, Math.max(lanes, Math.round((Lx[Math.floor(m / 2)] - Rx[Math.floor(m / 2)]) / 3.6))) : lanes;
    // Extra asphalt at a slip road isn't a new through lane. Keep spacing
    // stable across tile boundaries, and centre paint on the surveyed axis.
    if (giafar) {
      const half = (r.l || lanes) * 1.8;
      for (let i = 0; i < m; i++) {
        Lx[i] = Math.min(half, Math.max(hwr - 0.15, Lx[i]));
        Rx[i] = -Math.min(half, Math.max(hwr - 0.15, -Rx[i]));
      }
    }
    const offAt = (i, f) => Lx[i] + (Rx[i] - Lx[i]) * f;   // f: 0 the left edge line, 1 the right
    const pos = (a, f, lateral = 0) => { // the point at arc a, fraction f across the carriageway
      const i = Math.min(m - 2, Math.max(0, Math.floor((a - S[0].a) / SAMPLE))), s0 = S[i], s1 = S[i + 1], u = Math.min(1, Math.max(0, (a - s0.a) / SAMPLE));
      const o = offAt(i, f) * (1 - u) + offAt(i + 1, f) * u + lateral;
      const tx = s0.tx + (s1.tx - s0.tx) * u, tz = s0.tz + (s1.tz - s0.tz) * u, l = Math.hypot(tx, tz) || 1;
      return [s0.x + (s1.x - s0.x) * u - tz / l * o, s0.z + (s1.z - s0.z) * u + tx / l * o];
    };
    // A lane narrower than THIN m of asphalt has no centre line and no lane dividers (zw22, Via Cannolicchio: 4.4 m of asphalt between two walls, painted as a two-lane
    // road because OSM gives every residential street the same 5.5 m). The width is measured across the asphalt at each sample (0.5 m cells, so a 5.5 m street reads 5 to 5.5)
    // and averaged over 7 samples; where the centre line is off the asphalt nothing is measured and the mapped width stands.
    let thin = null;
    if (amask && !fastRoad(r)) {
      const wd = S.map(s => {
        if (!amask(s.x, s.z)) return -1;
        const nx = -s.tz, nz = s.tx; let a = 0, b = 0;
        while (a < 7 && amask(s.x + nx * (a + 0.5), s.z + nz * (a + 0.5))) a += 0.5;
        while (b < 7 && amask(s.x - nx * (b + 0.5), s.z - nz * (b + 0.5))) b += 0.5;
        return a + b + 0.5;
      });
      thin = S.map((s, i) => { let t = 0, k = 0; for (let j = Math.max(0, i - 3); j <= Math.min(m - 1, i + 3); j++) if (wd[j] >= 0) { t += wd[j]; k++; } return k >= 3 && t / k < THIN; });
      if (!thin.some(Boolean)) thin = null;
    }
    // where no asphalt lies anywhere across the carriageway there is no paint (a road over a paved square, or one in a closed area that the street layers leave as ground);
    // a sample within a metre of the tile's edge counts as paved, so a line does not break at the border
    let bare = null;
    if (amask) {
      const ao = tile.streets.aoi, offs = [0, w / 4, -w / 4, w / 2 - 0.3, 0.3 - w / 2];
      bare = S.map(s => s.x > ao[0] + 1 && s.x < ao[2] - 1 && s.z > ao[1] + 1 && s.z < ao[3] - 1 && !offs.some(o => amask(s.x - s.tz * o, s.z + s.tx * o)));
      if (!bare.some(Boolean)) bare = null;
    }
    // pt11, two lanes but no centre paint between the parked rows.
    if (r.n === 'Via Imperatore Federico' && !r.o)
      bare = S.map((s,i) => bare?.[i] || (s.x > -951 && s.x < -839));
    const bareAt = a => bare !== null && bare[Math.min(m - 1, Math.max(0, Math.round((a - S[0].a) / SAMPLE)))];
    const freeAt = a => { const i = Math.min(m - 1, Math.max(0, Math.round((a - S[0].a) / SAMPLE))); return !blocked[i]; };
    // f across the carriageway; mode 'dash' | 'solid' | 'centre' (dashed, solid for the last APPROACH m before a junction)
    const openAt = a => !fastOpen || fastOpen[Math.min(m - 1, Math.max(0, Math.round((a - S[0].a) / SAMPLE)))];
    const line = (f, mode, hw, onlyOpen, lateral = 0, shade, color) => {   // onlyOpen: a solid line only where a lane is a fast road
      const a0 = S[0].a, a1 = S[m - 1].a;
      if (mode === 'solid') {   // continuous in 3 m pieces so solid lines follow curves and slopes cleanly
        for (let a = a0; a < a1 - 0.6; a += 3) {
          const b = Math.min(a1, a + 3); if (!(freeAt(a) && freeAt((a + b) / 2) && freeAt(b))) continue;
          if (onlyOpen && !(openAt(a) && openAt(b))) continue;
          if (bareAt((a + b) / 2)) continue;
          const p = pos(a, f, lateral), q = pos(b, f, lateral);
          quad(p[0], p[1], q[0], q[1], hw, shade ?? (0.8 + 0.2 * rng()), color);
        }
        return;
      }
      for (let k = Math.floor(a0 / PERIOD); k * PERIOD < a1; k++) {   // a pattern laid on the arc length, so the dashes run on round bends
        const d0 = Math.max(a0, k * PERIOD), d1 = Math.min(a1, k * PERIOD + DASH); if (d1 - d0 < 0.6) continue;
        const dm = (d0 + d1) / 2, i = Math.min(m - 1, Math.max(0, Math.round((dm - a0) / SAMPLE)));
        if (giafar) {
          if (S[i].x > 5453 && S[i].x < 5498) continue;
        } else if (blocked[i] || !freeAt(d0) || !freeAt(d1)) continue;
        if (thin && f > 0 && f < 1 && thin[i]) continue;   // a lane too narrow for two
        if (bare && bare[i]) continue;
        if (mode === 'centre' && near[i] < APPROACH) continue;   // the approach line paints here instead
        if (rng() < 0.07) continue;   // a few dashes have worn away
        const p = pos(d0, f), q = pos(d1, f);
        quad(p[0], p[1], q[0], q[1], hw, 0.78 + 0.22 * rng());
      }
      if (mode === 'centre') {   // the approach: solid from the junction back APPROACH m
        for (let i = 0; i + 1 < m;) {
          if (blocked[i] || near[i] >= APPROACH || (thin && thin[i]) || (bare && bare[i])) { i++; continue; }
          let j = i; while (j + 1 < m && !blocked[j + 1] && near[j + 1] < APPROACH && !(thin && thin[j + 1]) && !(bare && bare[j + 1]) && S[j + 1].a - S[i].a < 3.6) j++;
          if (j > i) { const p = pos(S[i].a, f), q = pos(S[j].a, f); quad(p[0], p[1], q[0], q[1], hw, 0.8 + 0.2 * rng()); }
          i = j > i ? j : i + 1;
        }
      }
    };
    // a residential street has no lane paint unless OSM maps its lanes (a lanes tag is put where lines are painted): the photos of the ZEN, Borgo Nuovo, Mondello and the
    // other quarters show bare asphalt between two rows of parked cars, and Via Cannolicchio (zw22) the same
    // Monreale's old town (Via Venero, Via Roma, Via Palermo up to the Duomo) is the same: narrow one-way streets, cars along one kerb, no lane divider in
    // the photos (Via Venero keeps its edge line, so the edge lines below stay)
    // and the narrow one-way streets of the towns round the edge (Villabate, Belmonte Mezzagno, Capaci): one lane between parked cars in the photos, never two
    const pm = (r.p.length >> 2) << 1, zn = zoneAt(r.p[pm], r.p[pm + 1], r.n || '', 0);
    const oldTown = zn === 'monrealeOld' || (!!r.o && (r.w || 0) <= 8 && TOWNS.has(zn));
    const bareStreet = (UNLINED.has(r.k) || oldTown) && !r.l && !markedRing;
    if (bareStreet) { /* no centre line, no dividers */ }
    else if (!roundabout && r.o && r.n === 'Via della Libertà' && r.k === 'tertiary' && wide === 3 && r.p[1] >= -1500 && r.p[1] < -1050) {
      // Central carriageway towards Politeama. The yellow stripe runs
      // outside the white, at a fixed separation even as the lanes widen.
      for (const side of [-1, 1]) {
        const f = 0.5 + side / 6;
        line(f, 'solid', 0.066, false, 0, 0.72);
        line(f, 'solid', 0.13, false, -side * 0.28, 0.82, BUS_PAINT);
      }
    } else if (r.o) {
      const count = markedRing ? r.l : giafar ? lanes : wide;
      for (let i = 1; i < count; i++) line(i / count, 'dash', 0.075);
    } else if (w >= 11 && r.l >= 4 && r.l <= 8 && r.l % 2 === 0) {
      // Reconstruct a symmetric two-way carriageway only when the mapped lane count supports it.
      // Two 15 cm stripes with a 15 cm gap. See D.P.R. 495/1992, art. 139.
      line(0.5, 'solid', 0.075, false, -0.15);
      line(0.5, 'solid', 0.075, false, 0.15);
      for (let lane = 1; lane < r.l; lane++) if (lane !== r.l / 2) line(lane / r.l, 'dash', 0.075);
    } else if (w >= 11) {
      line(0.5, 'solid', 0.09);
      line(0.25, 'dash', 0.075); line(0.75, 'dash', 0.075);
    } else if (r.n === 'Via Principe di Scalea' && r.p[1] < -9000 && r.p[1] > -9300) {
      // Twin lines along the villas, one stripe more weathered.
      line(0.5, 'solid', 0.065, false, 0.15, 0.46);
      line(0.5, 'solid', 0.065, false, -0.15, 0.8);
    } else {
      line(0.5, 'centre', 0.075);   // two lanes: dashed white centre line, solid on the way to a junction
    }
    const edgeOld = EDGE_LINED.has(r.k) || (EDGE_IF_FAST.has(r.k) && (r.ms || 0) >= 50 && !r.pk);
    // (a lane has them only where it is a fast road). A fast road's lines are put at the asphalt it really has (the mask above), so a carriageway the data gives 6 m (the A29
    // at Isola, two lanes and a shoulder: nw13) has them too; before, anything under 7 m mapped had none.
    if (!roundabout && (w >= 7 || (mask && fastRoad(r))) && (edgeOld || isFastRoad(r))) { line(0, 'solid', 0.06, !edgeOld); line(1, 'solid', 0.06, !edgeOld); }
    if (sliceOver()) yield;
  }
  // stop lines: a bar across the lanes that approach a traffic signal, STOP_BACK m before it, on every road that meets it
  for (const sg of (tile && tile.signals) || []) {
    if (skip && skip(sg.x, sg.z)) continue;
    const seen = new Set();
    const ci = Math.floor(sg.x / cell), cj = Math.floor(sg.z / cell);
    for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) for (const s of grid.get(i * 100003 + j) || []) {
      const r = roads[s.id]; if (seen.has(s.id) || r.br || r.j === 'roundabout' || cw(r) < 5.5 || distSeg(sg.x, sg.z, s) > 5) continue;
      seen.add(s.id);
      const p = r.p, hwr = cw(r) / 2;
      let bi = -1, bd = 1e9; for (let i = 0; i + 3 < p.length; i += 2) { const d = distSeg(sg.x, sg.z, { x0: p[i], z0: p[i + 1], x1: p[i + 2], z1: p[i + 3] }); if (d < bd) { bd = d; bi = i; } }
      for (const dir of [1, -1]) {   // leave the node along the road in each direction; the traffic comes the other way
        if (r.o === 1 && dir === 1 || r.o === -1 && dir === -1) continue;   // a one-way road: only the leg the traffic arrives along (it travels toward the node)
        let x = 0, z = 0, ok = false, tx = 0, tz = 0;
        const walk = back => {   // the point `back` m from the node along this leg
          let rem = back, i = dir > 0 ? bi + 2 : bi; x = sg.x; z = sg.z; ok = false;
          for (let guard = 0; guard < 30; guard++) {
            if (i < 0 || i + 1 >= p.length) break;
            const nx = p[i], nz = p[i + 1], L = Math.hypot(nx - x, nz - z);
            if (L >= rem) { tx = (nx - x) / (L || 1); tz = (nz - z) / (L || 1); x += tx * rem; z += tz * rem; ok = true; break; }
            rem -= L; x = nx; z = nz; i += dir * 2;
          }
        };
        // a zebra on the leg near the line (one at the mouth of a side street, an OSM crossing): the line goes back to a metre before it, where the traffic waits off the crossing
        for (let back = STOP_BACK; back < STOP_BACK + 8; back += 0.5) { walk(back); if (!ok || !zebraAt(x, z, ZB_CLEAR + 0.4)) break; }
        if (!ok || zebraAt(x, z, ZB_CLEAR + 0.4) || (skip && skip(x, z))) continue;
        let free = true; for (const o of grid.get(Math.floor(x / cell) * 100003 + Math.floor(z / cell)) || []) if (o.id !== s.id && distSeg(sg.x, sg.z, o) > 8 && distSeg(x, z, o) < o.hw + 1.5) { free = false; break; }   // another road, not the ones at the signal itself
        if (!free) continue;
        // (tx, tz) points away from the node; the traffic travels along (-tx, -tz); its right is (tz, -tx) ... in game metres (x east, z south) the right of travel (a, b) is (-b, a)
        const ax = -tx, az = -tz, rx = -az, rz = ax;
        let c0 = r.o ? -hwr + 0.3 : 0.3, c1 = hwr - 0.3;   // a two-way road: the right half only
        if (amask) {
          // Keep the entire stroke in the connected portion of asphalt at the approach.
          const paved = lateral => {
            const px = x + lateral * rx, pz = z + lateral * rz;
            return amask(px - tx * 0.2, pz - tz * 0.2) && amask(px + tx * 0.2, pz + tz * 0.2);
          };
          const center = r.o ? 0 : c0;
          if (!paved(center)) continue;
          c0 = center;
          while (r.o && c0 - 0.2 >= -hwr + 0.3 && paved(c0 - 0.2)) c0 -= 0.2;
          let edge = center;
          while (edge + 0.2 <= c1 && paved(edge + 0.2)) edge += 0.2;
          c1 = edge;
        }
        if (c1 - c0 < 1) continue;
        quad(x + rx * c0, z + rz * c0, x + rx * c1, z + rz * c1, 0.2, 0.85 + 0.15 * rng());
        n++;
        // lane arrows before the line, as on the Viale Regione Siciliana side lanes and the big streets of Palermo (photos): one in each lane of a road with two or more
        // lanes toward the signal, ARROW_BACK m before the line. The outer lanes turn where a road leaves on that side; a lane goes straight where the way goes on.
        const lanes = r.o ? (r.l || Math.round(cw(r) / 3.3)) : (r.l ? Math.floor(r.l / 2) : Math.round(hwr / 3.3)), lw = Math.min(3.4, (c1 - c0) / Math.max(1, lanes));
        // the lanes of a two-way road start at its centre line; a one-way road's sit in the middle of the asphalt (a parked row may take either edge)
        const l0 = r.o ? (c0 + c1) / 2 - lw * lanes / 2 : c0;
        if (lanes >= 2 && lw >= 2.6 && !mappedArrow(x, z)) {
          const sx = x, sz = z, back0 = Math.hypot(sx - sg.x, sz - sg.z);
          walk(back0 + ARROW_BACK);
          if (ok && !zebraAt(x, z, 4) && !(skip && skip(x, z))) {
            let left = false, right = false, straight = false;
            for (let i2 = ci - 1; i2 <= ci + 1; i2++) for (let j2 = cj - 1; j2 <= cj + 1; j2++) for (const o of grid.get(i2 * 100003 + j2) || []) {
              if (distSeg(sg.x, sg.z, o) > 6) continue;
              for (const [ex, ez] of [[o.x0, o.z0], [o.x1, o.z1]]) {   // the far end of each piece at the node: the way it leaves
                const vx = ex - sg.x, vz = ez - sg.z, L = Math.hypot(vx, vz); if (L < 4) continue;
                if (o.id === s.id && vx * tx + vz * tz > 0) continue;   // the leg this traffic comes along
                const ro = roads[o.id]; if (ro.o && o.id !== s.id && ((ro.o === 1) === (Math.hypot(o.x0 - sg.x, o.z0 - sg.z) > Math.hypot(o.x1 - sg.x, o.z1 - sg.z)))) continue;   // a one-way leg the traffic can't enter
                const f = (vx * ax + vz * az) / L, sd = (vx * rx + vz * rz) / L;
                if (f > 0.8) straight = true; else if (sd > 0.5) right = true; else if (sd < -0.5) left = true;
              }
            }
            if (!straight && !left && !right) straight = true;
            for (let k = 0; k < lanes; k++) {
              const lat = l0 + lw * (k + 0.5), px = x + rx * lat, pz = z + rz * lat;
              if (amask && !(amask(px - tx * 2.4, pz - tz * 2.4) && amask(px + tx * 2.4, pz + tz * 2.4))) continue;
              const turns = [];
              if (straight || (k > 0 && k < lanes - 1)) turns.push(0);
              if (k === lanes - 1 && right) turns.push(1);
              if (k === 0 && left && (r.o || lanes >= 2)) turns.push(-1);
              if (!turns.length) turns.push(k === lanes - 1 ? 1 : k === 0 ? -1 : 0);
              arrowAt(px, pz, ax, az, turns, 0.85 + 0.15 * rng());
            }
          }
        }
      }
    }
    if (sliceOver()) yield;
  }
  // the stop line of a side street with a zebra at its mouth, as at zw18 (Via Bronte): a bar across the lane that arrives, between the zebra and the main road, where the side
  // street is still clear of the main road's carriageway. A signal's own line (above) stands instead where there is one.
  if (amask) for (const zc of (tile && tile.zebras) || []) {
    if (!zc.inbound || (skip && skip(zc.x, zc.z)) || ((tile && tile.signals) || []).some(sg => Math.hypot(sg.x - zc.jx, sg.z - zc.jz) < 25)) continue;
    const { tx, tz } = zc, rx = tz, rz = -tx;   // the traffic travels along (-tx, -tz), toward the junction; its right is (tz, -tx), the zebra's e2 side
    for (const back of [3.6, 3.0]) {
      const x = zc.x - tx * back, z = zc.z - tz * back;
      if (!amask(x, z) || !clear(x, z, zc.ri, 1)) continue;
      let eR = 0, eL = 0; for (let s = 0.3; s <= 9 && amask(x + rx * s, z + rz * s); s += 0.3) eR = s; for (let s = 0.3; s <= 9 && amask(x - rx * s, z - rz * s); s += 0.3) eL = s;
      const c1 = Math.min(eR, zc.e2 + 0.5) - 0.3, c0 = zc.oneway ? -(Math.min(eL, zc.e1 + 0.5) - 0.3) : 0.3;
      if (c1 - c0 < 1) break;
      quad(x + rx * c0, z + rz * c0, x + rx * c1, z + rz * c1, 0.2, 0.85 + 0.15 * rng());
      n++; break;
    }
  }
  // give way where a side street meets a main road with no signal and no mapped stop or give-way (the photos of the outskirts and the borgate: a dashed line across the lane
  // that arrives, often faded, and the painted triangle before it). Only the arriving half of a two-way street; a one-way street only where it arrives.
  if (amask) {
    const MAJOR = new Set(['primary', 'secondary', 'tertiary', 'primary_link', 'secondary_link']), MINOR = new Set(['residential', 'unclassified', 'living_street']);
    const ctrls = (tile && tile.controls) || [], sigs = (tile && tile.signals) || [];
    for (let id = 0; id < roads.length; id++) {
      const r = roads[id]; if (!MINOR.has(r.k) || r.br || r.tn || r.j === 'roundabout' || cw(r) < THIN) continue;
      const p = r.p; if (p.length < 4) continue;
      for (const end of [0, 1]) {
        if (r.o === 1 && end === 0 || r.o === -1 && end === 1) continue;   // a one-way street leaving the junction here
        const ex = end ? p[p.length - 2] : p[0], ez = end ? p[p.length - 1] : p[1];
        if (skip && skip(ex, ez)) continue;
        let main = null; for (const sg of grid.get(Math.floor(ex / cell) * 100003 + Math.floor(ez / cell)) || []) { const m = roads[sg.id]; if (sg.id !== id && MAJOR.has(m.k) && !m.br && !m.tn && distSeg(ex, ez, sg) < sg.hw + 1.5) { main = sg; break; } }
        if (!main || sigs.some(q => Math.hypot(q.x - ex, q.z - ez) < 30) || ctrls.some(q => Math.hypot(q.x - ex, q.z - ez) < 18)) continue;
        // walk back up the side street to just clear of the main road's carriageway
        const ix = end ? p.length - 4 : 2, iz = ix + 1, dx0 = p[ix] - ex, dz0 = p[iz] - ez, L0 = Math.hypot(dx0, dz0); if (L0 < 6) continue;
        const tx = dx0 / L0, tz = dz0 / L0, ax = -tx, az = -tz, rx = -az, rz = ax;   // (tx, tz) up the side street; the traffic arrives along (ax, az), its right (rx, rz)
        let back = main.hw + 1.2; while (back < Math.min(L0 - 1, main.hw + 6) && !clear(ex + tx * back, ez + tz * back, id, 0.6)) back += 0.4;
        const x = ex + tx * back, z = ez + tz * back;
        if (back >= L0 - 1 || !clear(x, z, id, 0.6) || !amask(x, z) || zebraAt(x, z, ZB_CLEAR + 1)) continue;
        let eR = 0, eL = 0; for (let q = 0.3; q <= 6 && amask(x + rx * q, z + rz * q); q += 0.3) eR = q; for (let q = 0.3; q <= 6 && amask(x - rx * q, z - rz * q); q += 0.3) eL = q;
        const c0 = r.o ? -Math.min(eL, cw(r) / 2) + 0.3 : 0.3, c1 = Math.min(eR, cw(r) / 2) - 0.3;
        if (c1 - c0 < 1.6) continue;
        const shade = 0.7 + 0.3 * rng();   // faded more often than not
        for (let q = c0; q + 0.5 <= c1; q += 1.0) quad(x + rx * q, z + rz * q, x + rx * (q + 0.5), z + rz * (q + 0.5), 0.15, shade);   // the dashes, 50 cm on, 50 off
        const m = (c0 + c1) / 2, f = 2.6;   // the triangle, its point toward the driver, 2.6 m before the line
        if (L0 > back + f + 3 && amask(x + tx * (f + 2.2) + rx * m, z + tz * (f + 2.2) + rz * m) && ![0, 1.2, 2.5].some(fw => zebraAt(x + tx * (f + fw) + rx * m, z + tz * (f + fw) + rz * m, ZB_CLEAR + 1))) {   // (never on a zebra)
          const P0 = (fw, l) => [x + tx * fw + rx * (m + l), z + tz * fw + rz * (m + l)];
          const A = P0(f, -0.5), B = P0(f, 0.5), C = P0(f + 2.5, 0);   // long and narrow, an outline as on the Italian roads (photo ref), not a filled wedge
          for (const [a, b] of [[A, B], [B, C], [C, A]]) quad(a[0], a[1], b[0], b[1], 0.07, shade);
        }
        n++;
      }
      if ((id & 31) === 31 && sliceOver()) yield;
    }
  }
  // Paired chevrons bounded by two white lines along the paved wedge.
  if (mask) for (let id = 0; id < roads.length; id++) {
    const lk = roads[id]; if (!(lk.k === 'motorway_link' || lk.k === 'trunk_link' || lk.k === 'primary_link') || lk.tn || lk.br || lk.p.length < 4) continue;
    for (const end of [0, 1]) {
      const p = lk.p, ex = end ? p[p.length - 2] : p[0], ez = end ? p[p.length - 1] : p[1];
      let main = null, bd = 9;
      for (const s of grid.get(Math.floor(ex / cell) * 100003 + Math.floor(ez / cell)) || []) { const r = roads[s.id]; if (s.id === id || !fastRoad(r) || r.k.endsWith('_link')) continue; const d = distSeg(ex, ez, s); if (d < bd) { bd = d; main = s; } }
      if (!main) continue;
      const lhw = cw(lk) / 2, trunk = segs.filter(s => s.id === main.id);
      let last = null, joined = false;
      const paint = g => {
        const shade = .82 + .18*rng();
        quad(g.ax, g.az, g.mx, g.mz, .21, shade);
        quad(g.mx, g.mz, g.bx, g.bz, .21, shade);
      };
      // Walk along the slip road away from the join, every 3 m.
      const pts = []; for (let i = 0; i < p.length; i += 2) pts.push([p[i], p[i + 1]]); if (end) pts.reverse();
      let acc = 0, nextAt = 2, bars = 0;
      for (let i = 0; i + 1 < pts.length && acc < 70 && bars < 22; i++) {
        const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05) continue;
        for (; nextAt <= Math.min(70, acc + L) && bars < 22; nextAt += 3) {
          const u = (nextAt - acc) / L, x = a[0] + (b[0] - a[0]) * u, z = a[1] + (b[1] - a[1]) * u;
          // nearest point on the fast road and the gap between the two edges
          let bm = null, dm = 1e9;
          for (const s of trunk) {
            const d = distSeg(x, z, s);
            if (d < dm) { dm = d; bm = s; }
          }
          const g = bm && goreChevron(x, z, b[0]-a[0], b[1]-a[1], bm, lhw, mask);
          // Only paint connected runs. Missing samples break both lines.
          if (g && last && paintedSpan(last.ax,last.az,g.ax,g.az,mask) && paintedSpan(last.bx,last.bz,g.bx,g.bz,mask)) {
            if (!joined) paint(last);
            paint(g);
            quad(last.ax,last.az,g.ax,g.az,.09,.9);
            quad(last.bx,last.bz,g.bx,g.bz,.09,.9);
            joined = true;
            bars++;
          } else joined = false;
          last = g;
        }
        acc += L;
      }
    }
    if (sliceOver()) yield;
  }
  if (!indices.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Cc), 3));
  geo.setIndex(indices);
  paintMat = paintMat || new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  const m = new THREE.Mesh(geo, paintMat); m.name = 'road_paint'; m.castShadow = false; m.receiveShadow = true; m.renderOrder = 2;
  const g = new THREE.Group(); g.add(m); g.userData.tris = indices.length / 3;
  return g;
}
