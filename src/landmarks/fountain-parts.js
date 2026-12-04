import * as THREE from 'three';
import { frame, mul, tr, rotY } from '../lmc-kit.js';

const PI = Math.PI, TWO = 2 * PI;
const marbleOffset = index => [(index * 0.37) % 1, 0.64];

export function emitRadialFountain(model, kit, terrain, onlyGroup) {
  const { quadSet, box, cyl, lathe, part, geo, taper, blob, flushStamps, wallQuad, bins } = kit;
  const config = model.fountain, C = model.centre, PM = config.palette;
  const figureP = (matrix, height, options) => kit.figureP(matrix, height, { ...options, palette: PM });
  const groups = Object.fromEntries(model.groups.map(group => [group.name, group]));
  const { terraces, basins, stairs, rivers, shaft, herms, precinct } = groups;
  const draw = name => onlyGroup === undefined || onlyGroup === name;
  const angles = stairs.angles.map(degrees => degrees * PI / 180);
  const A = terrain(...C) + config.walkElevation, T = A + config.terraceRise, WY = A + config.waterRise;
  const lean = (x, z) => {
    const dx = x - C[0], dz = z - C[1], [start, end] = config.gradeBlend;
    const weight = THREE.MathUtils.clamp((Math.hypot(dx, dz) - start) / (end - start), 0, 1);
    return weight * (config.grade[0] * dx + config.grade[1] * dz);
  };
  function carve(name, root, seed) {
    for (const recipe of config.carvings[name]) {
      const { offset, yaw, tint, scale } = recipe;
      let matrix = offset ? mul(root, tr(...offset)) : root;
      if (yaw) matrix = mul(matrix, rotY(yaw));
      const color = PM[tint] ?? tint ?? PM.white;
      if (recipe.kind === 'limb') {
        taper('pret', matrix, recipe.from, recipe.to, ...recipe.radii, recipe.segments, color, {
          kz: recipe.depthScale, cap: recipe.cap, uvo: recipe.marbleOffset ?? marbleOffset(seed),
        });
      } else if (recipe.kind === 'ellipsoid') {
        blob(matrix, recipe.at, recipe.radius, color, { key: 'pret', fine: recipe.smooth, kx: scale?.[0], ky: scale?.[1], kz: scale?.[2] });
      } else if (recipe.kind === 'profile') {
        lathe('pret', recipe.profile, recipe.segments, { M: matrix, c: color, noao: true, s: scale,
          uv: recipe.uvScale && 'keep', uvk: recipe.uvScale, uvo: recipe.uvOffset });
      } else {
        figureP(matrix, recipe.height, { i: recipe.variation, far: recipe.smallFigure, al: recipe.leftArm, ar: recipe.rightArm, c: color });
      }
    }
  }
  const Q = quadSet('pret');
  const P = (r, a, y) => [C[0] + r * Math.cos(a), y, C[1] + r * Math.sin(a)];
  const arc = (a0, a1, n, f) => { for (let k = 0; k < n; k++) f(a0 + (a1 - a0) * k / n, a0 + (a1 - a0) * (k + 1) / n); };
  const ring = (col, r0, r1, y, a0, a1, n) => arc(a0, a1, n, (p, q) => Q.q(col, [0, 1, 0], P(r0, p, y), P(r1, p, y), P(r1, q, y), P(r0, q, y)));
  const wall = (col, r, y0, y1, a0, a1, n, out = 1) => arc(a0, a1, n, (p, q) => Q.q(col, [out * Math.cos((p + q) / 2), 0, out * Math.sin((p + q) / 2)], P(r, p, y0), P(r, q, y0), P(r, q, y1), P(r, p, y1)));
  const endCap = (col, r0, r1, y0, y1, a, dir) => Q.q(col, [-Math.sin(a) * dir, 0, Math.cos(a) * dir], P(r0, a, y0), P(r1, a, y0), P(r1, a, y1), P(r0, a, y1));
  // a curved bar of stone: top, both faces, both ends
  const curb = (col, side, r0, r1, y0, y1, a0, a1, n) => { ring(col, r0, r1, y1, a0, a1, n); wall(side, r1, y0, y1, a0, a1, n, 1); wall(side, r0, y0, y1, a0, a1, n, -1); endCap(side, r0, r1, y0, y1, a0, -1); endCap(side, r0, r1, y0, y1, a1, 1); };
  const balu = geo('balu', () => { const g = new THREE.LatheGeometry([[0.55, 0], [1, 0.3], [0.45, 1]].map(p => new THREE.Vector2(p[0], p[1])), 4).toNonIndexed(); g.computeVertexNormals(); return g; });
  const baluster = (p, h, r = 0.11) => part('pret', balu, { p, s: [r, h, r], ry: PI / 4, c: PM.white, noao: true });

  const { radius: RW, count: NS, run: RUN, rise: RISE, segments } = terraces.steps;
  const RS = RW + NS * RUN, YS = A - NS * RISE;
  if (draw('terraces')) {
    for (let i = 0; i < NS; i++) {
      const r0 = RW + i * RUN, y = A - (i + 1) * RISE;
      ring('#bdb4a1', r0, r0 + RUN, y, 0, TWO, segments); wall('#8f8674', r0, y, y + RISE, 0, TWO, segments);
    }
    // the walk: bands of grey and rose marble with white joints between them
    terraces.pavement.forEach(([r0, r1, col], j) => {
      for (let k = 0; k < 24; k++) { const a = angles[0] + k * TWO / 24; ring((k + j) % 2 && r1 - r0 > 0.7 ? '#9d988f' : col, r0, r1, A + 0.004 * (j % 2), a, a + TWO / 24, 2); }
    });
    // the balustrade round the walk, open at the four entrances (the angles of each pair of herms)
    const hang = herms.placements.map(({ at: h }) => Math.atan2(h[1] - C[1], h[0] - C[0]));
    const gaps = [0, 1, 2, 3].map(k => { let a = hang[2 * k], b = hang[2 * k + 1]; if (Math.abs(a - b) > PI) { if (a < b) a += TWO; else b += TWO; } return [Math.min(a, b) - 0.035, Math.max(a, b) + 0.035]; })
      .map(([a, b]) => { const m = (a + b) / 2, w = ((m % TWO) + TWO) % TWO; return [w - (b - a) / 2, w + (b - a) / 2]; }).sort((p, q) => p[0] - q[0]);
    for (let k = 0; k < 4; k++) {
      const a0 = gaps[k][1], a1 = k < 3 ? gaps[k + 1][0] : gaps[0][0] + TWO; if (a1 - a0 < 0.1) continue;
      const R = terraces.balustradeRadius, n = Math.ceil((a1 - a0) * R / 1.8);
      curb(PM.stone, '#c4bba7', R - 0.17, R + 0.17, A, A + 0.14, a0, a1, n);
      curb(PM.white, PM.drape, R - 0.2, R + 0.2, A + 0.74, A + 0.92, a0, a1, n);
      const m = Math.max(2, Math.round((a1 - a0) * R / 0.5));
      for (let i = 0; i < m; i++) baluster(P(R, a0 + (a1 - a0) * (i + 0.5) / m, A + 0.14), 0.6);
      for (const a of [a0, a1]) { const p = P(R, a, A); box('pret', 0.46, 1.04, 0.46, { p, ry: -a, c: PM.stone, noao: true }); blob(tr(p[0], A + 1.2, p[2]), [0, 0, 0], 0.17, PM.white, { key: 'pret' }); }
    }

  }
  const SW = stairs.halfWidth, RO = basins.outerRadius, Rin = phi => basins.terraceRadius - basins.lobeDepth * Math.cos(4 * phi);   // half width of a stair; the pool's outer edge; the terrace edge, 7.4 m at the stairs and 8.5 m on the diagonals
  const dA = (r) => Math.asin(SW / r), TH0 = angles[0];
  if (draw('basins')) {
    for (let k = 0; k < 4; k++) {
      const th = angles[k], n = 12;
      // inner and outer edge of the pool at step u of the sector: both stop on the straight flanks of the stairs
      const inner = (u) => { let a = th + dA(7.7) + (PI / 2 - 2 * dA(7.7)) * u; const r = Rin(a - TH0); a = th + dA(r) + (PI / 2 - 2 * dA(r)) * u; return [Rin(a - TH0), a]; };
      const outer = (u) => [RO, th + dA(RO) + (PI / 2 - 2 * dA(RO)) * u];
      for (let i = 0; i < n; i++) {
        const [r0, a0] = inner(i / n), [r1, a1] = inner((i + 1) / n), [, b0] = outer(i / n), [, b1] = outer((i + 1) / n);
        Q.q(PM.water, [0, 1, 0], P(r0, a0, WY), P(RO, b0, WY), P(RO, b1, WY), P(r1, a1, WY));
        // the niche wall: six niches in the quarter, from under the water to the cornice
        const am = (a0 + a1) / 2, u0 = i / n * 6, u1 = (i + 1) / n * 6;
        Q.q('#ffffff', [Math.cos(am), 0, Math.sin(am)], P(r0, a0, A), P(r1, a1, A), P(r1, a1, T - 0.22), P(r0, a0, T - 0.22), [[u0, 0.103], [u1, 0.103], [u1, 0.597], [u0, 0.597]]);
        Q.q(PM.white, [Math.cos(am), 0, Math.sin(am)], P(r0 + 0.16, a0, T - 0.22), P(r1 + 0.16, a1, T - 0.22), P(r1 + 0.16, a1, T + 0.06), P(r0 + 0.16, a0, T + 0.06));
        Q.q(PM.dim, [0, -1, 0], P(r0, a0, T - 0.22), P(r1, a1, T - 0.22), P(r1 + 0.16, a1, T - 0.22), P(r0 + 0.16, a0, T - 0.22));
        Q.q(PM.stone, [0, 1, 0], P(r0 - 0.35, a0, T + 0.06), P(r1 - 0.35, a1, T + 0.06), P(r1 + 0.16, a1, T + 0.06), P(r0 + 0.16, a0, T + 0.06));
        // the rail over the cornice, on its small supports
        const y0 = T + 0.5, y1 = T + 0.64;
        Q.q(PM.white, [0, 1, 0], P(r0 - 0.22, a0, y1), P(r1 - 0.22, a1, y1), P(r1 + 0.02, a1, y1), P(r0 + 0.02, a0, y1));
        for (const [d, out] of [[0.02, 1], [-0.22, -1]]) Q.q(PM.drape, [out * Math.cos(am), 0, out * Math.sin(am)], P(r0 + d, a0, y0), P(r1 + d, a1, y0), P(r1 + d, a1, y1), P(r0 + d, a0, y1));
      }
      for (let i = 0; i <= 8; i++) { const [r, a] = inner(i / 8); baluster(P(r - 0.1, a, T + 0.06), 0.45, 0.12); }
      for (let j = 0; j < 6; j++) {   // an animal's head in each niche, spouting over the pool
        const [r, a] = inner((j + 0.5) / 6), M = frame(...P(r, a, A + 0.72), Math.cos(a), Math.sin(a));
        carve(basins.spouts[k][j], M, j);
      }
      const o0 = outer(0)[1], o1 = outer(1)[1];
      curb(PM.white, PM.stone, RO - 0.08, RO + 0.7, A, A + 0.5, o0, o1, 14);
    }
    // ---- the terrace and the round basin
    for (let k = 0; k < 48; k++) {
      const a = TH0 + k * TWO / 48, b = a + TWO / 48, ra = Rin(a - TH0), rb = Rin(b - TH0);
      Q.q(k % 2 ? '#aaa294' : '#a19a8d', [0, 1, 0], P(5.5, a, T), P(ra - 0.1, a, T), P(rb - 0.1, b, T), P(5.5, b, T));
      Q.q('#c6bdac', [0, 1, 0], P(4.4, a, T + 0.003), P(5.5, a, T + 0.003), P(5.5, b, T + 0.003), P(4.4, b, T + 0.003));
    }
    lathe('pret', basins.basinProfile, 36, { M: tr(C[0], T, C[1]), c: PM.stone, noao: true });
    ring('#73a184', 0, 4.0, T + 0.62, 0, TWO, 36);

  }
  const ZB = stairs.outerRadius, ZT = stairs.innerRadius, NR = stairs.risers;
  let fi = draw('stairs') ? 0 : 16;
  const statueP = (M, h, o = {}) => { const j = fi++, k = stairs.poses[(j * 3) % stairs.poses.length]; figureP(M, h, { i: j, al: k[0], ar: k[1], skirt: !!k[2] && j % 2 === 0, beard: j % 5 === 2, pet: j % 3 === 1, ...o }); };
  const pedestal = (M, x, z, y0, h) => { box('pret', 0.72, h - 0.14, 0.72, { M, p: [x, y0, z], c: PM.stone, noao: true }); box('pret', 0.86, 0.14, 0.86, { M, p: [x, y0 + h - 0.14, z], c: PM.white, noao: true }); };
  const tub = (M, x, y, z, r, kz) => { part('pret', geo('tub', () => new THREE.LatheGeometry([[0.45, 0], [0.9, 0.4], [1.05, 1], [0.84, 1], [0.8, 0.82]].map(p => new THREE.Vector2(p[0], p[1])), 10)), { M, p: [x, y, z], s: [r, 0.55, r * kz], c: PM.stone, noao: true }); part('pret', geo('disc', () => { const g = new THREE.CircleGeometry(1, 10); g.rotateX(-PI / 2); return g; }), { M, p: [x, y + 0.47, z], s: [r * 0.84, 1, r * kz * 0.84], c: PM.water, noao: true }); };
  if (draw('stairs')) for (let k = 0; k < 4; k++) {
    const th = angles[k], M = frame(C[0], 0, C[1], Math.cos(th), Math.sin(th)), run = (ZB - ZT) / NR;
    for (let i = 0; i < NR; i++) box('pret', 2 * SW, 0.3 + (T - A) * (NR - i) / NR, run, { M, p: [0, A - 0.3, ZT + (i + 0.5) * run], c: i % 2 ? '#bcb3a0' : '#c3baa7', noao: true });
    const flat = ZB - 0.2 - ZT, slope = Math.atan2(T - A, flat), len = Math.hypot(T - A, flat), zm = ZT + flat / 2;
    for (const sg of [-1, 1]) {
      const x = sg * (SW + 0.02), W = (xx, y, z) => new THREE.Vector3(xx, y, z).applyMatrix4(M).toArray();
      for (const out of [-1, 1]) Q.q(PM.white, [-Math.sin(th) * out * sg, 0, Math.cos(th) * out * sg].map(v => -v), W(x + out * sg * 0.17, A, ZT), W(x + out * sg * 0.17, A, ZB - 0.2), W(x + out * sg * 0.17, A + 0.3, ZB - 0.2), W(x + out * sg * 0.17, T + 0.3, ZT));
      box('pret', 0.4, 0.14, len, { M, p: [x, (T + A) / 2 + 0.2, zm], rx: slope, c: PM.stone, noao: true });
      box('pret', 0.42, 0.17, len, { M, p: [x, (T + A) / 2 + 0.92, zm], rx: slope, c: PM.white, noao: true });
      for (let i = 0; i < 8; i++) { const z = ZT + 0.4 + (ZB - ZT - 0.75) * i / 7.4; baluster(W(x, A + 0.3 + (T - A) * (ZB - 0.2 - z) / flat, z), 0.66); }
      pedestal(M, x, ZB + 0.1, A, 1.05); statueP(mul(M, tr(x, A + 1.05, ZB + 0.1)), 1.9);
      pedestal(M, x, ZT - 0.05, T, 1.05); statueP(mul(M, tr(x, T + 1.05, ZT - 0.05)), 1.8);
      tub(M, x, A, ZB + 0.95, 0.56, 0.85);
    }
  }

  if (draw('rivers')) rivers.placements.forEach(({ at: [x, z], carvings }, k) => {
    const a = Math.atan2(z - C[1], x - C[0]), M = frame(x, A, z, Math.cos(a), Math.sin(a));
    box('pret', 2.7, 0.45, 1.25, { M, p: [0, 0, 0.1], c: PM.stone, noao: true });
    for (const carving of carvings) carve(carving, M, k + 3);
    for (const side of [-1, 1]) {
      pedestal(M, side * 1.98, -0.45, 0, 0.9);
      statueP(mul(M, tr(side * 1.98, 0.9, -0.45)), 1.9, { pet: false });
    }
    tub(M, 0, 0, 1.55, 1.15, 0.66);
  });
  if (draw('shaft')) carve(shaft.carving, tr(C[0], T, C[1]), 2);
  Q.flush(); flushStamps();
  for (const g of bins.pret) { const p = g.attributes.position.array; for (let i = 0; i < p.length; i += 3) p[i + 1] += lean(p[i], p[i + 2]); }
  // what stands on the real ground is built after the shear: the footing under the lowest step, and the herms
  if (draw('terraces')) for (let i = 0; i < segments; i++) {
    const [p, q] = [i, i + 1].map(k => [C[0] + RS * Math.cos(k * TWO / segments), C[1] + RS * Math.sin(k * TWO / segments)]), top = YS + Math.max(lean(p[0], p[1]), lean(q[0], q[1])) + 0.02, low = Math.min(terrain(p[0], p[1]), terrain(q[0], q[1])) - 0.3;
    if (low < top) wallQuad('pret', q, p, low, top, [0, 0, 0, 0], '#a39a87', { noao: true });
  }
  if (draw('herms')) herms.placements.forEach(({ at: [x, z], carving }, k) => {
    const gy = terrain(x, z), a = Math.atan2(z - C[1], x - C[0]), M = frame(x, gy, z, Math.cos(a), Math.sin(a)), t = Math.max(2.0, A + lean(x, z) + 0.45 - gy);
    box('pret', 1.3, 0.65, 1.05, { M, p: [0, -0.25, 0], c: PM.stone, noao: true });
    box('pret', 0.94, t - 0.4, 0.8, { M, p: [0, 0.4, 0], c: PM.drape, noao: true });
    box('pret', 1.1, 0.14, 0.92, { M, p: [0, t - 0.12, 0], c: PM.white, noao: true });
    blob(M, [0, t - 0.52, 0.4], 0.2, PM.white, { key: 'pret', fine: true, ky: 1.2, kz: 0.55 }); blob(M, [0, t - 0.74, 0.4], 0.13, PM.shade, { key: 'pret', ky: 1.5, kz: 0.6 });
    for (const sg of [-1, 1]) { part('pret', geo('scroll', () => new THREE.CylinderGeometry(1, 1, 1, 9)), { M, p: [sg * 0.55, 0.74, 0], rx: PI / 2, s: [0.33, 0.55, 0.33], c: PM.white, noao: true }); blob(M, [sg * 0.55, 0.74, 0.3], 0.1, PM.shade, { key: 'pret', kz: 0.5 }); }
    carve(carving, mul(M, tr(0, t, 0)), k);
  });
  flushStamps();
  // ---- the iron railing on the precinct, its posts (a small figure on every other one), and a lamp beside each pair of herms
  if (draw('precinct')) {
    const F = precinct.fence, iron = '#303238'; let post = 0;
    for (let i = 0; i < F.length; i++) {
      const p = F[i], q = F[(i + 1) % F.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(L / precinct.postSpacing));
      for (let k = 0; k < n; k++) {
        const a = [p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n], b = [p[0] + (q[0] - p[0]) * (k + 1) / n, p[1] + (q[1] - p[1]) * (k + 1) / n];
        const ya = terrain(a[0], a[1]), yb = terrain(b[0], b[1]);
        // a panel that follows the ground: its foot on the two posts
        wallQuad('pretrail', a, b, 0, 1, [0, 0, L / n / 1.28, 1], '#ffffff', { noao: true });
        const g = bins.pretrail[bins.pretrail.length - 1].attributes.position;
        for (let v = 0; v < g.count; v++) { const top = g.getY(v) > 0.5, atA = Math.hypot(g.getX(v) - a[0], g.getZ(v) - a[1]) < 0.01; g.setY(v, (atA ? ya : yb) + (top ? precinct.height : 0.02)); }
        box('dark', 0.13, 1.92, 0.13, { p: [a[0], ya - 0.05, a[1]], c: iron, noao: true });
        if (!(post++ % 2)) { blob(tr(a[0], ya + 2.0, a[1]), [0, 0, 0], 0.12, iron, { key: 'dark' }); blob(tr(a[0], ya + 2.17, a[1]), [0, 0, 0], 0.075, iron, { key: 'dark' }); }
      }
    }
    for (const [x, z] of precinct.lampPosts.map(i => F[i])) {
      const y = terrain(x, z);
      cyl('dark', 0.07, 0.17, 3.3, 6, { p: [x, y, z], c: iron, noao: true });
      cyl('pret', 0.26, 0.17, 0.44, 6, { p: [x, y + 3.3, z], c: '#d9cfa6', noao: true, uv: 'world' });
      cyl('dark', 0.03, 0.33, 0.24, 6, { p: [x, y + 3.74, z], c: iron, noao: true });
    }
  }
  flushStamps();   // the finials of the posts
}
