import { stampLetters } from './controls.js';

const RESERVED_LETTERS = {
  A: ['010', '101', '111', '101', '101'],
  C: ['111', '100', '100', '100', '111'],
  E: ['111', '100', '111', '100', '111'],
  I: ['111', '010', '010', '010', '111'],
  M: ['101', '111', '111', '101', '101'],
  O: ['111', '101', '101', '101', '111'],
  R: ['110', '101', '110', '101', '101'],
  T: ['111', '010', '010', '010', '010'],
  X: ['101', '101', '010', '101', '101'],
};
const RESERVED_LABELS = new Map([
  ['taxi', 'TAXI'], ['motorcycle', 'MOTO'], ['loading', 'MERCI'],
]);

// Baked fits (tools/bake/parking.mjs -> assets/world/parking.json). Whether a bay fits the street depends only on the map, so the answers are worked out once
// with the game's own code and saved per tile: the game replays them in the order it asks for them instead of reading the street surfaces some thirty
// times a bay (a tile's worth took 120 ms in one go, the biggest single cost of a tile in the stutter profiles). Four places ask (the "sites"):
//   a: the parked cars, an inferred bay of the tile, tested 0.45 m in (src/props/props.js)     b: the parked cars, the rows fitted in a lot (props.js)
//   c: the painted lines, the rows fitted in a lot (src/signage/engine.js)                       d: the painted lines, an inferred bay before it is drawn (parkingPaintIter)
// An entry is used only when it was baked with this file as it is (PARK_FIT_VERSION, bumped by hand with any change to the fitting below) and the tile and
// its eight neighbours have the sizes they had then (world/manifest.json); otherwise, and for an answer past the end of the saved ones, the fit is tested live.
// The bake runs the game with ?parkbake, which records the live answers (recordParking); ?parkcheck tests live and counts where the bake disagrees.
export const PARK_FIT_VERSION = 1;
const PB = { tiles: null, manifest: null, rec: null, check: null, used: 0, live: 0 };
export function setParkingBake(json, manifest) {   // manifest: () => world/manifest.json as loaded (null until it is)
  if (json && json.v === PARK_FIT_VERSION && json.tiles && !PB.rec) { PB.tiles = json.tiles; PB.manifest = manifest; }
}
export function recordParking() { PB.rec = new Map(); PB.tiles = null; return PB.rec; }   // the bake: answers by tile and site, as strings of 0 and 1
export function checkParking() { PB.check = { asked: 0, differ: 0, tiles: new Set() }; return PB.check; }
export const parkingBakeStats = () => ({ used: PB.used, live: PB.live, baked: PB.tiles ? Object.keys(PB.tiles).length : 0 });
const NB9 = [[-1, -1], [0, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
export function parkingTileSizes(manifest, key) {   // the sizes the entry of a tile is keyed on
  const [i, j] = key.split('_').map(Number);
  return NB9.map(([di, dj]) => manifest?.tiles?.[`${i + di}_${j + dj}`]?.bytes || 0);
}
function bakedEntry(key) {
  const e = PB.tiles && key != null ? PB.tiles[key] : undefined;
  if (!e) return null;
  if (e.ok === undefined) { const M = PB.manifest?.(); if (!M) return null; const n = parkingTileSizes(M, key); e.ok = Array.isArray(e.n) && e.n.length === 9 && e.n.every((v, k) => v === n[k]); }
  return e.ok ? e : null;
}
// The fit to use at one site of one tile: live(bay) -> boolean is the test as the caller would make it. key: the streamer's tile key ((i + 200) * 1000 + j + 200, src/city/world.js nk) or "i_j".
export function parkingFit(key, site, live) {
  if (typeof key === 'number') key = `${Math.floor(key / 1000) - 200}_${key % 1000 - 200}`;
  if (PB.rec) {
    let k = PB.rec.get(key); if (!k) PB.rec.set(key, k = {});
    k[site] = '';   // a rebuild of the tile starts the site again
    return bay => { const r = !!live(bay); k[site] += r ? '1' : '0'; return r; };
  }
  const bits = bakedEntry(key)?.[site];
  if (typeof bits !== 'string') { PB.live++; return live; }
  PB.used++;
  let i = 0;
  if (PB.check) {
    const C = PB.check;
    return bay => { const r = !!live(bay); C.asked++; if (i >= bits.length || (bits.charCodeAt(i) === 49) !== r) { C.differ++; C.tiles.add(key + site); } i++; return r; };
  }
  return bay => i < bits.length ? bits.charCodeAt(i++) === 49 : live(bay);
}

// Mapped bay outlines and parking poses share the same footprint.
export function parkingBays(records = []) {
  const bays = [];
  for (const record of records || []) {
    if (!record) continue;
    const p = record.p;
    if (!Array.isArray(p) || p.length < 8 || p.length % 2 || !p.every(Number.isFinite)) continue;
    const points = [];
    for (let i = 0; i < p.length; i += 2) {
      if (i === p.length - 2 && p[i] === p[0] && p[i + 1] === p[1]) break;
      points.push([p[i], p[i + 1]]);
    }
    if (points.length < 4) continue;
    let longest = 0, hx = 0, hz = 0;
    for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[(i + 1) % points.length];
      const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
      if (length > longest) { longest = length; hx = dx / length; hz = dz / length; }
    }
    if (!longest) continue;
    const [ox, oz] = points[0];
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const [x, z] of points) {
      const u = (x - ox) * hx + (z - oz) * hz, v = -(x - ox) * hz + (z - oz) * hx;
      u0 = Math.min(u0, u); u1 = Math.max(u1, u);
      v0 = Math.min(v0, v); v1 = Math.max(v1, v);
    }
    const u = (u0 + u1) / 2, v = (v0 + v1) / 2;
    const kind = record.kind || 'general';
    const specialUse = kind === 'accessible' || kind === 'disabled' || kind === 'charging' || RESERVED_LABELS.has(kind);
    const reserved = !['general', 'car', 'marking'].includes(kind) ||
      (record.access != null && !['yes', 'public', 'permissive'].includes(record.access));
    const color = reserved ? (specialUse || record.access === 'reserved' ? 'reserved' : null)
      : record.fee === 'yes' ? 'paid' : record.fee === 'no' ? 'free' : null;
    bays.push({ points, x: ox + u * hx - v * hz, z: oz + u * hz + v * hx,
      hx, hz, length: u1 - u0, width: v1 - v0, kind, reserved, color,
      provenance: record.prov || 'mapped', sourceKind: record.sourceKind, parallel: record.parallel === true });
  }
  return bays;
}

// For lots with an explicit tariff but no stall positions, reserve access
// space and fit rows inside the mapped boundary. These poses are inferred.
export function parkingLotBays(lots, mappedBays, contains, supports) {
  const g = parkingLotBaysIter(lots, mappedBays, contains, supports && (bay => parkingBayFits(bay, supports)), null); let r;
  while (!(r = g.next()).done);
  return r.value;
}
// The same, as a generator for the streamers (props, signage): over() says the slice of this frame is spent, and it yields between two fits (one fit reads the street surfaces of the tile about thirty times;
// a big lot tries up to five offsets of its rows, which took 130 ms in one go at full speed and half a second at a 4x CPU slowdown)
// fit: bay -> whether it stands on the street (parkingFit, or parkingBayFits with the street test), or null to keep every row of the first offset
export function* parkingLotBaysIter(lots, mappedBays, contains, fit, over = null) {
  const bays = [];
  for (const lot of lots || []) {
    if (!['yes', 'no'].includes(lot.fee) || (lot.access && !['yes', 'public', 'permissive'].includes(lot.access))) continue;
    const [bounds] = parkingBays([{ p: lot.p }]);
    if (!bounds || bounds.length < 10 || bounds.length * bounds.width > 8000) continue;
    const { points, hx, hz, x, z, width, length } = bounds;
    if ((mappedBays || []).some(bay => contains(points, bay.x, bay.z))) continue;
    // Piazzale Ungheria. The enclosing OSM lot spans the portici and
    // both service lanes. Its long central island splits the usable kerb.
    // This is the only lot on this tile, so no subsequent baked fits shift.
    if (lot.oid === 66422225) {
      const outline=bounds.points;
      const hx=2/Math.sqrt(5), hz=-hx/2;
      const at=(u,v)=>[-530.6+hx*u-hz*v,-636.1+hz*u+hx*v];
      // Leave openings at Maiorana, the pedestrian passages and the U-turn.
      for (const [start,n,v] of [[54,5,-3.45],[99,6,-3.45],[148,2,-3.45],[44,8,-9.85],[94,7,-9.85],[140,4,-9.85]]) {
        for (let i=0;i<n;i++) {
          const u=start+i*5.25;
          const [x,z]=at(u,v);
          const points=[at(u-2.625,v-1.03),at(u+2.625,v-1.03),
            at(u+2.625,v+1.03),at(u-2.625,v+1.03)];
          if (points.every(([px,pz])=>contains(outline,px,pz)))
            bays.push({points,x,z,hx,hz,length:5.25,width:2.06,kind:'general',
              reserved:false,color:'paid',provenance:'inferred',parallel:true});
        }
      }
      continue;
    }
    const point = (along, side) => [x + along * hx - side * hz, z + along * hz + side * hx];
    const color = lot.fee === 'yes' ? 'paid' : 'free';
    const append = (target, along, side, corners, directionX, directionZ, length, width, parallel = false) => {
      const [px, pz] = point(along, side);
      if (!corners.every(([cx, cz]) => contains(points, cx, cz)) || !contains(points, px, pz)) return;
      const bay = { points: corners, x: px, z: pz, hx: directionX, hz: directionZ, length, width,
        kind: 'general', reserved: false, color, provenance: 'inferred', parallel };
      if (!fit || fit(bay)) target.push(bay);
    };
    if (width >= 2.1 && width <= 4.5 && length >= width * 3.5) {
      const halfWidth = Math.min(1.16, width / 2 - 0.1);
      for (let along = -length / 2 + 3; along < length / 2 - 2.8; along += 5.3) {
        if (over && over()) yield;
        append(bays, along, 0, [point(along - 2.65, -halfWidth), point(along + 2.65, -halfWidth),
          point(along + 2.65, halfWidth), point(along - 2.65, halfWidth)], hx, hz, 5.3, halfWidth * 2, true);
      }
      continue;
    }
    if (width < 11.5 || length < 12) continue;
    const rows = width >= 17 ? [[-3.1, -8.15], [3.1, 8.15]] : [[width / 2 - 5.3, width / 2 - 0.25]];
    let best = [];
    for (const offset of fit ? [0, 1.25, -1.25, 2.5, -2.5] : [0]) {
      const candidate = [];
      for (const [rowInner, rowOuter] of rows) {
        const inner = rowInner + offset, outer = rowOuter + offset;
        const side = Math.sign(outer - inner);
        for (let along = -length / 2 + 3.8; along < length / 2 - 3.8; along += 2.48) {
          if (over && over()) yield;
          const corners = [point(along - 1.24, inner), point(along + 1.24, inner),
            point(along + 1.24, outer), point(along - 1.24, outer)];
          append(candidate, along, (inner + outer) / 2, corners, -hz * side, hx * side, 5.05, 2.48);
        }
      }
      if (candidate.length > best.length) best = candidate;
    }
    bays.push(...best);
  }
  return bays;
}

// inset (m): the outline is tested that far in toward the bay's middle. A bay laid along the kerb from the AMAT orders has its kerb edge on the kerb line, which the
// asphalt raster puts a few tens of cm either side, so without it whole streets of painted bays (Mondello, Sferracavallo) were judged off the road and left empty.
export function parkingBayFits(bay, supports, inset = 0) {
  if (!supports(bay.x, bay.z)) return false;
  const pts = inset > 0 ? bay.points.map(([x, z]) => { const dx = bay.x - x, dz = bay.z - z, d = Math.hypot(dx, dz) || 1, k = Math.min(inset, d * 0.5) / d; return [x + dx * k, z + dz * k]; }) : bay.points;
  for (let i = 0; i < pts.length; i++) {
    const [x, z] = pts[i], [ex, ez] = pts[(i + 1) % pts.length];
    const steps = Math.ceil(Math.hypot(ex - x, ez - z) / 1.25);
    for (let j = 0; j < steps; j++) {
      const px = x + (ex - x) * j / steps, pz = z + (ez - z) * j / steps;
      if (!supports(px, pz) || !supports((px + bay.x) / 2, (pz + bay.z) / 2)) return false;
    }
  }
  return true;
}

// A long edge is sampled in sections so paint follows the road. Adjacent
// sections share both corners, including the result of each surface query.
function appendStroke(vertices, x, z, ex, ez, halfWidth, surfaceY, subdivide = false) {
  const dx = ex - x, dz = ez - z, length = Math.hypot(dx, dz);
  if (length < 0.02) return;
  const sections = subdivide ? Math.ceil(length / 1.25) : 1;
  const nx = -dz / length * halfWidth, nz = dx / length * halfWidth;
  let ax = x + nx, az = z + nz, ay = surfaceY(ax, az);
  let bx = x - nx, bz = z - nz, by = surfaceY(bx, bz);
  for (let section = 1; section <= sections; section++) {
    const t = section / sections, px = x + dx * t, pz = z + dz * t;
    const cx = px + nx, cz = pz + nz, cy = surfaceY(cx, cz);
    const dx2 = px - nx, dz2 = pz - nz, dy2 = surfaceY(dx2, dz2);
    if (Number.isFinite(ay) && Number.isFinite(by) && Number.isFinite(cy) && Number.isFinite(dy2)) {
      vertices.push(ax, ay, az, cx, cy, cz, dx2, dy2, dz2, ax, ay, az, dx2, dy2, dz2, bx, by, bz);
    }
    ax = cx; ay = cy; az = cz;
    bx = dx2; by = dy2; bz = dz2;
  }
}

function accessibilityMark(vertices, bay, surfaceY) {
  const scale = Math.min(1, bay.width / 2);
  const point = (side, forward) => [bay.x + (forward * bay.hx - side * bay.hz) * scale,
    bay.z + (forward * bay.hz + side * bay.hx) * scale];
  const stroke = (a, b, width = 0.045) => appendStroke(vertices, ...point(...a), ...point(...b), width * scale, surfaceY);
  const arc = (x, z, radius, from, to, steps, width) => {
    const at = i => { const angle = from + (to - from) * i / steps; return [x + Math.cos(angle) * radius, z + Math.sin(angle) * radius]; };
    for (let i = 0; i < steps; i++) stroke(at(i), at(i + 1), width);
  };
  arc(-0.15, -0.18, 0.36, Math.PI * 0.23, Math.PI * 1.99, 14, 0.044);
  arc(-0.24, 0.48, 0.058, 0, Math.PI * 2, 8, 0.055);
  stroke([-0.24, 0.33], [-0.17, -0.05], 0.06);
  stroke([-0.17, -0.05], [0.23, -0.05], 0.06);
  stroke([0.23, -0.05], [0.47, -0.43]);
  stroke([0.47, -0.43], [0.59, -0.4]);
}

function chargingMark(vertices, bay, surfaceY) {
  const scale = Math.min(1, bay.width / 1.45, bay.length / 2.2);
  const point = ([side, forward]) => [bay.x + (forward * bay.hx - side * bay.hz) * scale,
    bay.z + (forward * bay.hz + side * bay.hx) * scale];
  for (const [a, b] of [
    [[-0.31, 0.37], [0.31, 0.37]], [[-0.27, 0.37], [-0.27, 0.01]],
    [[0.27, 0.37], [0.27, 0.01]], [[-0.27, 0.01], [0, -0.17]], [[0.27, 0.01], [0, -0.17]],
    [[-0.13, 0.37], [-0.13, 0.70]], [[0.13, 0.37], [0.13, 0.70]],
    [[0, -0.17], [0, -0.52]], [[0, -0.52], [-0.13, -0.65]], [[-0.13, -0.65], [-0.37, -0.65]],
  ]) appendStroke(vertices, ...point(a), ...point(b), 0.046 * scale, surfaceY);
}

function reservedLabel(vertices, bay, label, surfaceY) {
  const width = Math.min(0.13, (bay.width - 0.2) / (label.length * 4 - 1));
  const height = Math.min(0.17, (bay.length - 0.2) / 5);
  if (width <= 0.025 || height <= 0.025) return;
  const point = (side, forward) => [bay.x + forward * bay.hx - side * bay.hz, bay.z + forward * bay.hz + side * bay.hx];
  const rect = (left, right, back, ahead) => {
    const forward = (back + ahead) / 2;
    appendStroke(vertices, ...point(left, forward), ...point(right, forward), height / 2, surfaceY);
  };
  stampLetters(rect, [...label].map(letter => RESERVED_LETTERS[letter]), 2.5 * height, width, height);
}

// offRoad(x, z): true off the carriageway (a pavement, a kerb). A paid kerb bay leaves its kerb side unpainted, as the strisce blu of the photos do (Via Liberta,
// Via Sammartino): the line along the lane and the ticks between the bays, nothing along the kerb itself. The blue is 12 cm wide, the white and yellow 9 cm.
export function parkingPaint(bays = [], surfaceY, offRoad = null) {
  const g = parkingPaintIter(bays, surfaceY, offRoad, null); let r;
  while (!(r = g.next()).done);
  return r.value;
}
// The same, as a generator for the streamer (src/city/world.js): over() says the slice of this frame is spent, and it yields between two bays (each reads the street surfaces of the tile)
// fit: bay -> whether an inferred bay is drawn (parkingFit); left out, the bay must have the surface under its outline
export function* parkingPaintIter(bays = [], surfaceY, offRoad = null, over = null, fit = null) {
  const result = new Map();
  const edges = new Set();
  const pointKey = (x, z) => `${Math.round(x * 1000)},${Math.round(z * 1000)}`;
  let count = 0, official = 0;
  for (const bay of bays || []) {
    if (over && over()) yield;
    if (!bay.color) continue;
    if (bay.provenance === 'inferred' && !(fit ? fit(bay) : parkingBayFits(bay, (x, z) => Number.isFinite(surfaceY(x, z))))) continue;
    let vertices = result.get(bay.color);
    if (!vertices) result.set(bay.color, vertices = []);
    const start = vertices.length;
    const { points } = bay;
    for (let i = 0; i < points.length; i++) {
      const [x, z] = points[i], [ex, ez] = points[(i + 1) % points.length];
      const a = pointKey(x, z), b = pointKey(ex, ez);
      const key = `${bay.color}:${a < b ? a + ':' + b : b + ':' + a}`;
      if (edges.has(key)) continue;
      if (offRoad && bay.color === 'paid') {   // the kerb side: just beyond this edge, away from the middle of the bay, there is no road
        const mx = (x + ex) / 2, mz = (z + ez) / 2, ox = mx - bay.x, oz = mz - bay.z, ol = Math.hypot(ox, oz) || 1;
        if (offRoad(mx + ox / ol * 0.45, mz + oz / ol * 0.45)) continue;
      }
      const before = vertices.length;
      appendStroke(vertices, x, z, ex, ez, bay.color === 'paid' ? 0.06 : 0.045, surfaceY, true);
      if (vertices.length !== before) edges.add(key);
    }
    if (vertices.length === start) continue;
    count++;
    if (bay.sourceKind === 'amat-curb') official++;
    if (bay.kind === 'accessible' || bay.kind === 'disabled') accessibilityMark(vertices, bay, surfaceY);
    if (bay.kind === 'charging') chargingMark(vertices, bay, surfaceY);
    const label = RESERVED_LABELS.get(bay.kind);
    if (label) reservedLabel(vertices, bay, label, surfaceY);
  }
  return { batches: result, count, official };
}
