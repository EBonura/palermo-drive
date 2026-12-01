import * as THREE from 'three';
import { box, defMat, gridMesh, noiseDots, PI, RNG } from '../lmc-kit.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const area = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[i], r = p[(i + 1) % p.length]; a += q[0] * r[1] - r[0] * q[1]; } return a / 2; };

// A broken wall of rubble along a line of [x, z]: outer face, crest and inner face. o.t thickness, o.y0 foot, o.top(x, z, k) height of the crest at sample k, o.step sample spacing,
// o.closed, o.side (+1 or -1, the outer side of an open line), o.batter [offset at the foot, height where the face turns upright], o.c colour. Open lines get their ends closed.
export function broken(line, o) {
  const closed = !!o.closed, t = o.t || 1, step = o.step || 3, key = o.key || 'g2Rubble';
  const side = o.side || (area(line) > 0 ? 1 : -1);   // outer normal of a stretch (dx, dz): side * (dz, -dx)
  const n = line.length, ns = closed ? n : n - 1;
  const nrm = (i) => { const a = line[i], b = line[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [side * dz / l, -side * dx / l]; };
  const mit = line.map((_, j) => { const a = nrm(closed ? (j + n - 1) % n : Math.max(0, j - 1)), b = nrm(closed ? j : Math.min(ns - 1, j)), k = Math.max(0.35, 1 + a[0] * b[0] + a[1] * b[1]); return [(a[0] + b[0]) / k, (a[1] + b[1]) / k]; });
  const S = [];   // samples: [x, z, nx, nz, s]
  let s = 0;
  for (let i = 0; i < ns; i++) {
    const a = line[i], b = line[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.round(l / step));
    for (let k = 0; k < m; k++) { const f = k / m, q = k ? nrm(i) : mit[i]; S.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, q[0], q[1], s + l * f]); }
    s += l;
  }
  if (!closed) S.push([line[n - 1][0], line[n - 1][1], mit[n - 1][0], mit[n - 1][1], s]);
  const T = S.map((q, k) => o.top(q[0], q[1], k, q[4]));
  const bat = o.batter, at = (q, d, y) => [q[0] + q[2] * d, y, q[1] + q[3] * d];
  const rows = [];
  rows.push(S.map(q => at(q, bat ? bat[0] : 0, o.y0)));
  if (bat) rows.push(S.map(q => at(q, 0, bat[1])));
  rows.push(S.map((q, k) => at(q, 0, T[k])));
  rows.push(S.map((q, k) => at(q, -t, T[k] - 0.15)));
  rows.push(S.map(q => at(q, -t, o.yIn !== undefined ? o.yIn : o.y0)));
  const cols = closed ? [...S, S[0]] : S, U = cols.map((q, j) => (closed && j === S.length ? s : q[4]) / 4);
  const P = rows.map(r => closed ? [...r, r[0]] : r);
  // which way round faces outwards: tested on the first cell of the outer face
  const a = V(...P[0][0]), b = V(...P[0][1]), c = V(...P[1][1]), nn = b.sub(a).cross(c.sub(a)), flip = nn.x * S[0][2] + nn.z * S[0][3] < 0;
  const vv = (i, p) => i === rows.length - 2 ? (p[1] + t) / 4 : p[1] / 4;
  gridMesh(key, P, (i, j, p) => [U[j], vv(i, p)], { flip, c: o.c, noao: true });
  if (closed) return;
  for (const [j, sg] of [[0, -1], [S.length - 1, 1]]) {
    const q = S[j], p0 = at(q, bat ? bat[0] : 0, o.y0), p1 = at(q, 0, T[j]), p2 = at(q, -t, T[j] - 0.15), p3 = at(q, -t, o.y0);
    const dir = j ? [S[j][0] - S[j - 1][0], S[j][1] - S[j - 1][1]] : [S[1][0] - S[0][0], S[1][1] - S[0][1]];
    const e = V(...p1).sub(V(...p0)).cross(V(...p2).sub(V(...p0))), ok = (e.x * dir[0] + e.z * dir[1]) * sg > 0;
    gridMesh(key, ok ? [[p3, p0], [p2, p1]] : [[p0, p3], [p1, p2]], (i, k, p) => [(k * t) / 4, p[1] / 4], { c: o.c, noao: true });
  }
}
// a crest height with a ragged edge, seeded
export const ragged = (base, amp, seed) => { const r = RNG(seed), v = Array.from({ length: 97 }, () => r()); return (x, z, k) => base + (v[k % 97] - 0.5) * 2 * amp; };
// A crag that carries a tower: uneven rings from the foot (y0, radius r0) to a nearly flat top (y1, radius r1), closed, in the kit's rock
function outcrop(cx, cz, y0, y1, r0, r1, seed, c, seg = 11) {
  const r = RNG(seed), levels = [0, 0.42, 0.7, 0.9, 1];
  const P = levels.map((f, i) => Array.from({ length: seg }, (_, j) => {
    const a = (j + (r() - 0.5) * 0.6) / seg * 2 * PI, rr = (r0 + (r1 - r0) * f * f) * (1 + (r() - 0.65) * 0.4);
    return [cx + Math.cos(a) * rr, y0 + (y1 - y0) * f + (i && i < 4 ? (r() - 0.5) * (y1 - y0) * 0.14 : i === 4 ? (r() - 0.7) * 0.35 : 0), cz + Math.sin(a) * rr];
  }));
  P.push(P[0].map(() => [cx, y1, cz]));
  const a = V(...P[0][0]), n = V(...P[0][1]).sub(a).cross(V(...P[1][1]).sub(a));
  gridMesh('rock', P, (i, j, p) => [j * 0.55, (p[1] + i * 0.4) / 6], { wrap: true, flip: n.x * (a.x - cx) + n.z * (a.z - cz) < 0, c, noao: true });
}

// the rubble masonry shared by the ruins: pale stones in darker mortar, 4 x 4 m, tinted by each place
function paintRubble(g, w, h) {
  g.fillStyle = '#b6ac9b'; g.fillRect(0, 0, w, h);
  const r = RNG(7201);
  for (let row = 0, y = 0; y < h; row++, y += 7) for (let x = (row % 2) * 4 - 4; x < w;) {
    const sw = 5 + r() * 9, sh = 4.5 + r() * 3.5, yy = y + (r() - 0.5) * 3, k = r();
    const col = k < 0.12 ? '#c4b49a' : k < 0.2 ? '#fbf7ee' : `hsl(${34 + r() * 10},${10 + r() * 14}%,${74 + r() * 16}%)`;
    for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) {
      if (x + dx > w || x + dx + sw < 0 || yy + dy > h || yy + dy + sh < 0) continue;
      g.fillStyle = col; g.beginPath(); g.ellipse(x + dx + sw / 2, yy + dy + sh / 2, sw / 2, sh / 2, (k - 0.5) * 0.7, 0, 2 * PI); g.fill();
    }
    x += sw + 0.8;
  }
  noiseDots(g, w, h, 420, 2, 7202, ['rgba(70,55,38,0.22)', 'rgba(255,250,238,0.22)', 'rgba(120,100,70,0.16)']);
}
export const defRubble = () => defMat('g2Rubble', 128, 128, [4, 4], paintRubble);


function rubbleApron(item, resolve, terrain) {
  const { material, plan, centre, seed, samplesPerEdge, rows: profile, jitter, scatter } = item;
  const peak = resolve(item.top), random = RNG(seed);
  const rows = Array.from({ length: profile.length + 1 }, () => []);
  const lerp = (a, b, amount) => [a[0] + (b[0] - a[0]) * amount, a[1] + (b[1] - a[1]) * amount];
  for (const [index, corner] of plan.entries()) {
    for (let k = 0; k < samplesPerEdge; k++) {
      const point = lerp(corner, plan[(index + 1) % plan.length], k / samplesPerEdge);
      rows[0].push([point[0], terrain(...point) + item.groundOffset, point[1]]);
      for (const [level, [fraction, offset, variation]] of profile.entries()) {
        const [x, z] = lerp(centre, point, fraction + (random() - 0.5) * jitter);
        rows[level + 1].push([x, peak + offset + random() * variation, z]);
      }
    }
  }
  rows.push(rows[0].map(() => [centre[0], peak + item.crown, centre[1]]));
  const a = V(...rows[0][0]), n = V(...rows[0][1]).sub(a).cross(V(...rows[1][1]).sub(a));
  gridMesh(material, rows, (i, j, point) => [j * item.uv[0], i * item.uv[1] + point[1] / item.uv[2]], {
    wrap: true, flip: n.x * (a.x - centre[0]) + n.z * (a.z - centre[1]) < 0, c: item.tint, noao: true,
  });
  for (let i = 0; i < scatter.count; i++) {
    const row = rows[1 + i % scatter.rows];
    const [x, y, z] = row[(i * scatter.stride + scatter.start) % row.length];
    const size = scatter.size[0] + random() * scatter.size[1];
    box(material, size, size * scatter.scale[0], size * scatter.scale[1], {
      p: [x, y + scatter.offset, z], ry: random() * scatter.yaw,
      rz: (random() - 0.5) * scatter.roll, c: scatter.tint, noao: true,
    });
  }
}

export function emitRubblePart(item, resolve, terrain) {
  if (item.kind === 'rubble-apron') {
    rubbleApron(item, resolve, terrain);
    return;
  }
  if (item.kind === 'rock-outcrop') {
    outcrop(...item.centre, resolve(item.bottom), resolve(item.top), ...item.radii, item.seed, item.tint, item.segments);
    return;
  }
  const { top } = item;
  const height = resolve(top.height);
  const crest = top.cycle ? (_x, _z, k) => height + top.cycle[k % top.cycle.length] : ragged(height, top.variation, top.seed);
  const crown = (x, z, k) => {
    const h = crest(x, z, k);
    if (top.slope) {
      const { origin, distance, threshold, drop } = top.slope;
      return h - Math.max(0, -(z - origin) / distance - threshold) * drop;
    }
    if (top.ledge) return h + (z - top.ledge.origin > top.ledge.threshold ? top.ledge.raise : 0);
    return h;
  };
  broken(item.plan, { closed: item.closed, t: item.thickness, step: item.step, c: item.tint, key: item.material, side: item.side,
    y0: resolve(item.bottom), yIn: item.inside && resolve(item.inside),
    batter: item.batter && [item.batter.offset, resolve(item.batter.height)], top: crown });
}
