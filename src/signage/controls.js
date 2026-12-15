// Paint for mapped intersection control points whose approach has been resolved.
// Elongated road lettering. Pairs run across the painted stroke, in a
// 3 by 5 cell measured down from the top of each letter. The two edges meet
// at chamfered corners rather than just touching like bitmap diagonals.
const STEM = [[0, 0, .8, 0], [0, 5, .8, 5]];
const BOWL = [
  [.8, 0, .8, .65], [2.4, 0, 2.08, .65], [3, .55, 2.2, .7],
  [3, 2.25, 2.2, 2.1], [2.4, 2.8, 2.08, 2.15], [.8, 2.8, .8, 2.15],
];
const ROAD_GLYPHS = {
  S: [[
    [3, 1.18, 2.2, 1.18], [3, .55, 2.2, .7], [2.4, 0, 2.08, .65],
    [.6, 0, .92, .65], [0, .55, .8, .7], [0, 2, .8, 1.72],
    [.54, 2.48, 1, 1.87], [2, 3.13, 2.46, 2.52], [2.2, 3.28, 3, 3],
    [2.2, 4.3, 3, 4.45], [2.08, 4.35, 2.4, 5], [.92, 4.35, .6, 5],
    [.8, 4.3, 0, 4.45], [.8, 3.82, 0, 3.82],
  ]],
  T: [[[0, 0, 0, .65], [3, 0, 3, .65]], [[1.1, .65, 1.9, .65], [1.1, 5, 1.9, 5]]],
  O: [[
    [.6, 0, .92, .65], [2.4, 0, 2.08, .65], [3, .55, 2.2, .7],
    [3, 4.45, 2.2, 4.3], [2.4, 5, 2.08, 4.35], [.6, 5, .92, 4.35],
    [0, 4.45, .8, 4.3], [0, .55, .8, .7], [.6, 0, .92, .65],
  ]],
  P: [STEM, BOWL],
  B: [STEM, BOWL, [
    [.8, 5, .8, 4.35], [2.4, 5, 2.08, 4.35], [3, 4.45, 2.2, 4.3],
    [3, 2.91, 2.2, 2.8], [2.7, 2.525, 2.4, 2.8],
  ]],
  U: [[
    [0, 0, .8, 0], [0, 4.45, .8, 4.3], [.6, 5, .92, 4.35],
    [2.4, 5, 2.08, 4.35], [3, 4.45, 2.2, 4.3], [3, 0, 2.2, 0],
  ]],
};

function roadWord(quad, text, ahead, width, height) {
  for (let i = 0; i < text.length; i++) {
    const left = i * 4 - (text.length * 4 - 1) / 2;
    for (const strip of ROAD_GLYPHS[text[i]]) {
      let prevA, prevB;
      for (const [x, y, u, v] of strip) {
        const a = [(left + x) * width, ahead - y * height];
        const b = [(left + u) * width, ahead - v * height];
        if (prevA) quad(prevA, prevB, b, a);
        prevA = a; prevB = b;
      }
    }
  }
}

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
  const quad = (a, b, c, d) => {
    if ((b[0] - a[0]) * (c[1] - a[1]) < (b[1] - a[1]) * (c[0] - a[0])) [b, d] = [d, b];
    const start = vertex(...a), opposite = vertex(...c);
    positions.push(...start, ...vertex(...b), ...opposite, ...start, ...opposite, ...vertex(...d));
  };
  const rect = (left, right, back, ahead) => quad([left, back], [left, ahead], [right, ahead], [right, back]);
  const stroke = (a, b, width) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz);
    if (length < 0.01) return;
    const nx = -dz / length * width / 2, nz = dx / length * width / 2;
    const start1 = [a[0] + nx, a[1] + nz], start2 = [a[0] - nx, a[1] - nz];
    const end1 = [b[0] + nx, b[1] + nz], end2 = [b[0] - nx, b[1] - nz];
    quad(start1, end1, end2, start2);
  };
  return { triangle, rect, quad, stroke };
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
    const { triangle, rect, quad } = markingPen(x, z, dx, dz, sampleY, pending);
    if (k === 'stop') {
      rect(-width / 2, width / 2, -0.3, 0);
      const unit = Math.min(0.13, (width - 0.3) / 15);
      roadWord(quad, 'STOP', -0.92, unit, 0.23);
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
    if (!Object.hasOwn(counts, k) || ![x, z, dx, dz].every(Number.isFinite) ||
        Math.abs(Math.hypot(dx, dz) - 1) > 0.02 || isConflict(x, z)) continue;
    const pending = [], { quad, triangle, stroke } = markingPen(x, z, dx, dz, sampleY, pending);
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
      roadWord(quad, 'BUS', 0.67, 0.17, 0.28);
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
