import { hasOwn } from '../engine/assets/validation.js';
// Paint for mapped intersection control points whose approach has been resolved.
const STOP_LETTERS = [
  ['111', '100', '111', '001', '111'],
  ['111', '010', '010', '010', '010'],
  ['111', '101', '101', '101', '111'],
  ['110', '101', '110', '100', '100'],
];
const BUS_LETTERS = [
  ['110', '101', '110', '101', '110'],
  ['101', '101', '101', '101', '111'],
  STOP_LETTERS[0],
];

export function hasCrossingConflict(conflicts, x, z, kind) {
  const clearance = kind === 'give_way' ? 2.2 : 3;
  return conflicts.some(prop => (prop.x - x) ** 2 + (prop.z - z) ** 2 < clearance ** 2);
}

function markingPen(x, z, dx, dz, sampleY, positions) {
  const vertex = (side, forward) => {
    const px = x - dz * side + dx * forward, pz = z + dx * side + dz * forward;
    return [px, sampleY(px, pz), pz];
  };
  const triangle = (a, b, c) => {
    const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (cross < 0) [b, c] = [c, b];
    positions.push(...vertex(...a), ...vertex(...b), ...vertex(...c));
  };
  const rect = (left, right, back, ahead) => {
    triangle([left, back], [left, ahead], [right, ahead]);
    triangle([left, back], [right, ahead], [right, back]);
  };
  const stroke = (a, b, width) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
    if (length < 0.01) return;
    const nx = -dz / length * width / 2, nz = dx / length * width / 2;
    const start1 = [a[0] + nx, a[1] + nz], start2 = [a[0] - nx, a[1] - nz];
    const end1 = [b[0] + nx, b[1] + nz], end2 = [b[0] - nx, b[1] - nz];
    triangle(start1, end1, end2);
    triangle(start1, end2, start2);
  };
  return { triangle, rect, stroke };
}

export function stampLetters(rect, letters, ahead, strokeWidth, rowHeight) {
  const halfColumns = (letters.length * 4 - 1) / 2;
  for (let l = 0; l < letters.length; l++) for (let r = 0; r < 5; r++) for (let c = 0; c < 3; c++) {
    if (letters[l][r][c] !== '1') continue;
    const side = (l * 4 + c - halfColumns) * strokeWidth, forward = ahead - r * rowHeight;
    rect(side, side + strokeWidth, forward - rowHeight, forward);
  }
}

export function controlPaint(controls, sampleY, isConflict) {
  const positions = [];
  let count = 0;
  for (const { k, x, z, dx, dz, width } of controls) {
    if (!['stop', 'give_way'].includes(k) || ![x, z, dx, dz, width].every(Number.isFinite) ||
        width < 1.8 || width > 6 || Math.abs(Math.hypot(dx, dz) - 1) > 0.02 || isConflict(x, z, k)) continue;
    const pending = [];
    const { triangle, rect } = markingPen(x, z, dx, dz, sampleY, pending);
    if (k === 'stop') {
      rect(-width / 2, width / 2, -0.3, 0);
      const unit = Math.min(0.13, (width - 0.3) / 15);
      stampLetters(rect, STOP_LETTERS, -0.92, unit, 0.23);
    } else {
      const teeth = Math.max(3, Math.floor(width / 0.56)), pitch = width / teeth;
      for (let i = 0; i < teeth; i++) {
        const side = (i + 0.5) * pitch - width / 2;
        triangle([side, -0.6], [side - pitch * 0.38, 0], [side + pitch * 0.38, 0]);
      }
    }
    if (!pending.every(Number.isFinite)) continue;
    for (const n of pending) positions.push(n);
    count++;
  }
  return { positions, count };
}

export function lanePaint(records, sampleY, isConflict) {
  const positions = [], counts = { arrow: 0, cycle: 0, bus: 0 };
  for (const { k, x, z, dx, dz, turns } of records) {
    if (!hasOwn(counts, k) || ![x, z, dx, dz].every(Number.isFinite) ||
        Math.abs(Math.hypot(dx, dz) - 1) > 0.02 || isConflict(x, z)) continue;
    const pending = [], { rect, triangle, stroke } = markingPen(x, z, dx, dz, sampleY, pending);
    if (k === 'arrow') {
      const options = new Set((Array.isArray(turns) ? turns : []).filter(turn => ['left', 'right', 'straight'].includes(turn)));
      if (!options.size) continue;
      stroke([0, -1.35], [0, 0.28], 0.18);
      if (options.has('straight')) {
        stroke([0, 0.28], [0, 0.9], 0.18);
        triangle([-0.25, 0.88], [0.25, 0.88], [0, 1.34]);
      }
      for (const side of [-1, 1]) {
        if (!options.has(side < 0 ? 'left' : 'right')) continue;
        stroke([0, 0.18], [side * 0.63, 0.5], 0.16);
        triangle([side * 0.57, 0.26], [side * 0.66, 0.69], [side * 0.98, 0.63]);
      }
    } else if (k === 'bus') {
      stampLetters(rect, BUS_LETTERS, 0.67, 0.17, 0.28);
    } else {
      const wheel = (side, forward) => {
        const point = i => [side + Math.cos(i * Math.PI / 6) * 0.235, forward + Math.sin(i * Math.PI / 6) * 0.31];
        for (let i = 0; i < 12; i++) stroke(point(i), point(i + 1), 0.066);
      };
      wheel(-0.33, -0.12);
      wheel(0.33, -0.12);
      for (const [a, b] of [
        [[-0.33, -0.12], [0, 0.35]], [[0, 0.35], [0.33, -0.12]], [[-0.33, -0.12], [0.2, 0.15]],
        [[0.33, -0.12], [0.47, 0.48]], [[0.47, 0.48], [0.24, 0.55]], [[0, 0.35], [-0.19, 0.37]],
      ]) stroke(a, b, 0.067);
    }
    if (!pending.every(Number.isFinite)) continue;
    for (const n of pending) positions.push(n);
    counts[k]++;
  }
  return { positions, counts };
}

// Separate OSM cycleways already have tile-clipped centre lines. Infer only the
// symbol locations and leave the underlying roads and surfaces untouched.
export function cyclePathPaint(roads, sampleY, isConflict, existing = []) {
  const positions = [], centers = [];
  for (const { k, p, br, tn } of roads) {
    if (k !== 'cycleway' || br || tn || !Array.isArray(p) || p.length < 4 ||
        p.length % 2 || !p.every(Number.isFinite)) continue;
    let length = 0;
    const segments = [];
    for (let i = 0; i + 3 < p.length; i += 2) {
      const [x, z, ex, ez] = p.slice(i, i + 4);
      const span = Math.hypot(ex - x, ez - z);
      if (span < 0.01) continue;
      segments.push({ x, z, start: length, span, dx: (ex - x) / span, dz: (ez - z) / span });
      length += span;
    }
    if (length < 16) continue;
    const symbols = Math.ceil(length / 56);
    let segment = 0;
    for (let n = 0; n < symbols; n++) {
      const offset = (n + 0.5) * length / symbols;
      while (offset > segments[segment].start + segments[segment].span) segment++;
      const part = segments[segment], distance = offset - part.start;
      const x = part.x + distance * part.dx, z = part.z + distance * part.dz;
      if (existing.some(mark => mark.k === 'cycle' && (mark.x - x) ** 2 + (mark.z - z) ** 2 < 64) ||
          centers.some(mark => (mark.x - x) ** 2 + (mark.z - z) ** 2 < 64)) continue;
      const height = sampleY(x, z);
      if (!Number.isFinite(height)) continue;
      const paint = lanePaint([{ k: 'cycle', x, z, dx: part.dx, dz: part.dz }],
        (px, pz) => sampleY(px, pz, height), isConflict);
      if (paint.counts.cycle) {
        positions.push(...paint.positions);
        centers.push({ x, z });
      }
    }
  }
  return { positions, count: centers.length };
}
