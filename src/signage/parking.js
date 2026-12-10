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
  const g = parkingLotBaysIter(lots, mappedBays, contains, supports, null); let r;
  while (!(r = g.next()).done);
  return r.value;
}
// The same, as a generator for the streamers (props, signage): over() says the slice of this frame is spent, and it yields between two fits (one fit reads the street surfaces of the tile about thirty times;
// a big lot tries up to five offsets of its rows, which took 130 ms in one go at full speed and half a second at a 4x CPU slowdown)
export function* parkingLotBaysIter(lots, mappedBays, contains, supports, over = null) {
  const bays = [];
  for (const lot of lots || []) {
    if (!['yes', 'no'].includes(lot.fee) || (lot.access && !['yes', 'public', 'permissive'].includes(lot.access))) continue;
    const [bounds] = parkingBays([{ p: lot.p }]);
    if (!bounds || bounds.length < 10 || bounds.length * bounds.width > 8000) continue;
    const { points, hx, hz, x, z, width, length } = bounds;
    if ((mappedBays || []).some(bay => contains(points, bay.x, bay.z))) continue;
    const point = (along, side) => [x + along * hx - side * hz, z + along * hz + side * hx];
    const color = lot.fee === 'yes' ? 'paid' : 'free';
    const append = (target, along, side, corners, directionX, directionZ, length, width, parallel = false) => {
      const [px, pz] = point(along, side);
      if (!corners.every(([cx, cz]) => contains(points, cx, cz)) || !contains(points, px, pz)) return;
      const bay = { points: corners, x: px, z: pz, hx: directionX, hz: directionZ, length, width,
        kind: 'general', reserved: false, color, provenance: 'inferred', parallel };
      if (!supports || parkingBayFits(bay, supports)) target.push(bay);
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
    for (const offset of supports ? [0, 1.25, -1.25, 2.5, -2.5] : [0]) {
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

function appendStroke(vertices, x, z, ex, ez, halfWidth, surfaceY) {
  const dx = ex - x, dz = ez - z, length = Math.hypot(dx, dz);
  if (length < 0.02) return;
  const nx = -dz / length * halfWidth, nz = dx / length * halfWidth;
  const corners = [[x + nx, z + nz], [ex + nx, ez + nz], [ex - nx, ez - nz], [x - nx, z - nz]]
    .map(([px, pz]) => [px, surfaceY(px, pz), pz]);
  if (!corners.every(point => Number.isFinite(point[1]))) return;
  for (const j of [0, 1, 2, 0, 2, 3]) vertices.push(...corners[j]);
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
export function* parkingPaintIter(bays = [], surfaceY, offRoad = null, over = null) {
  const result = new Map();
  const edges = new Set();
  const pointKey = (x, z) => `${Math.round(x * 1000)},${Math.round(z * 1000)}`;
  let count = 0, official = 0;
  for (const bay of bays || []) {
    if (over && over()) yield;
    if (!bay.color) continue;
    if (bay.provenance === 'inferred' && !parkingBayFits(bay, (x, z) => Number.isFinite(surfaceY(x, z)))) continue;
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
      const sections = Math.ceil(Math.hypot(ex - x, ez - z) / 1.25);
      for (let section = 0; section < sections; section++) {
        const from = section / sections, to = (section + 1) / sections;
        appendStroke(vertices, x + (ex - x) * from, z + (ez - z) * from,
          x + (ex - x) * to, z + (ez - z) * to, bay.color === 'paid' ? 0.06 : 0.045, surfaceY);
      }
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
