// Outskirts lane "centro-nord", sports grounds (12 Dec 2026). Every mapped pitch of the comune (OSM leisure=pitch with its sport tag, 401 of them, src/landmarks/out-sport-data.js, baked by
// ~/.cache/palermo-drive/outskirts/centro-nord/sport/bake.py) is drawn as a flat surface in the colour the Esri aerial shows at its middle (dark synthetic turf, grass, dust, terracotta clay, blue
// or red hard court), with the white lines of its sport, goals, nets and posts; small-sided pitches, tennis and padel courts get a fence (posts and rails), and a pitch mapped lit=yes gets
// four floodlight masts. One landmark entry per 500 m tile that holds pitches, one merged mesh with vertex colours, one draw call per tile, nothing per frame.
// Looked at: the Esri aerial of Stadio delle Palme, Fondo Patti baseball, Ippodromo, Tommaso Natale, Partanna, Green Prater, Cocco padel, Campi Madonia, CUS Altofonte, Campo Onorato, Zarcone
// and the tennis clubs of Viale del Fante and Fondo Patti (dark turf pitches with white lines, a bare dust pitch at Partanna and the CUS, terracotta and blue courts), and 38 Mapillary street
// photos round those grounds: none shows a pitch (they all stand behind walls and hedges), so the fences, the goals and the nets are the standard shapes of each sport, not read from photos.
// The fence on small-sided pitches is read as the usual caged calcetto of Palermo, not seen at any one of them. Not drawn: stands, changing rooms, the ball-stop nets behind big pitches.
// The grounds with their own models (Barbera, Palme, Velodromo, Ippodromo stand, Palasport, baseball) are left out of the data; the baseball diamond and the hippodrome track are below.
import * as THREE from 'three';
import { groundY } from './lmc-kit.js';
import { TREE_CLEAR } from '../props/tree-clear.js';
import { courtAtlas, COURT_UV } from '../stadium/court-atlas.js';
import { SPORT } from './out-sport-data.js';

const T = 500;
const COL = { T: '#2f5a35', G: '#5f8a47', S: '#bfae86', C: '#a85a3c', R: '#a24336', B: '#31589f', K: '#80827f' };
const WHITE = new THREE.Color('#eeeeea'), FENCE = new THREE.Color('#56625a'), STEEL = new THREE.Color('#8b9094'), NET = new THREE.Color('#d9dcd8');
const SL = 0.04, LL = 0.16;   // surface and line lift over the ground (the material pulls both forward as well)

class Mesh {
  constructor() { this.p = []; this.c = []; this.uv = []; this.i = []; this.n = 0; }
  v(x, y, z, c, uv, u, v) {
    this.p.push(x, y, z);
    this.c.push(Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255));
    if (uv) this.uv.push(Math.round((uv[0] + uv[2] * u) * 128), Math.round((uv[1] + uv[3] * v) * 256));
    else this.uv.push(57344, 61440);   // untextured swatch at (448, 240)
    return this.n++;
  }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  // a flat ribbon on the ground from (x0,z0) to (x1,z1), w wide, followed over the ground in steps
  line(x0, z0, x1, z1, w, c, lift = LL) {
    const L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.01) return;
    const ux = (x1 - x0) / L, uz = (z1 - z0) / L, nx = -uz * w / 2, nz = ux * w / 2, k = Math.max(1, Math.ceil(L / 14));
    let prev = null;
    for (let s = 0; s <= k; s++) {
      const x = x0 + ux * L * s / k, z = z0 + uz * L * s / k, y = groundY(x, z) + lift;
      const a = this.v(x - nx, y, z - nz, c), b = this.v(x + nx, y, z + nz, c);
      if (prev) this.quad(prev[0], prev[1], b, a); prev = [a, b];
    }
  }
  // an upright box from the ground (or y0 above it), centred on (x, z), axes along (ux, uz)
  box(x, z, w, d, h, ux, uz, c, y0 = 0) {
    const y = groundY(x, z) + y0, vx = -uz, vz = ux, hw = w / 2, hd = d / 2, C = [];
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) C.push([x + ux * hw * a + vx * hd * b, z + uz * hw * a + vz * hd * b]);
    const lo = C.map(q => this.v(q[0], y, q[1], c)), hi = C.map(q => this.v(q[0], y + h, q[1], c)), cy = y + h / 2;
    const out = (a, b, d, e) => {   // a quad turned so that it faces away from the middle of the box
      const P = this.p, ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2];
      const ux = P[b * 3] - ax, uy = P[b * 3 + 1] - ay, uz = P[b * 3 + 2] - az, wx = P[d * 3] - ax, wy = P[d * 3 + 1] - ay, wz = P[d * 3 + 2] - az;
      const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
      if (nx * (ax - x) + ny * (ay - cy) + nz * (az - z) >= 0) this.quad(a, b, d, e); else this.quad(a, e, d, b);
    };
    for (let k = 0; k < 4; k++) { const k2 = (k + 1) % 4; out(lo[k], lo[k2], hi[k2], hi[k]); }
    out(hi[0], hi[1], hi[2], hi[3]);
  }
  // a thin double-sided upright strip between two points
  strip(x0, z0, x1, z1, y0, h, c) {
    const g0 = groundY(x0, z0), g1 = groundY(x1, z1);
    const net = c === NET ? COURT_UV.net : null;
    const a = this.v(x0, g0 + y0, z0, c, net, 0, 0), b = this.v(x1, g1 + y0, z1, c, net, 1, 0);
    const d = this.v(x1, g1 + y0 + h, z1, c, net, 1, 1), e = this.v(x0, g0 + y0 + h, z0, c, net, 0, 1);
    this.quad(a, b, d, e); this.quad(a, e, d, b);
  }
  // a post as two crossed upright quads
  post(x, z, h, w, c) {
    const g = groundY(x, z), a = this.v(x - w, g, z, c), b = this.v(x + w, g, z, c), d = this.v(x + w, g + h, z, c), e = this.v(x - w, g + h, z, c);
    const f = this.v(x, g, z - w, c), g2 = this.v(x, g, z + w, c), h2 = this.v(x, g + h, z + w, c), i = this.v(x, g + h, z - w, c);
    this.quad(a, b, d, e); this.quad(a, e, d, b); this.quad(f, g2, h2, i); this.quad(f, i, h2, g2);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('color', new THREE.Uint8BufferAttribute(this.c, 3, true));
    g.setAttribute('uv', new THREE.Uint16BufferAttribute(this.uv, 2, true));
    const P = this.p, I = this.i;   // every flat triangle faces up (the ground pieces were written in any order)
    for (let k = 0; k < I.length; k += 3) {
      const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3, ux = P[b] - P[a], uz = P[b + 2] - P[a + 2], wx = P[c] - P[a], wz = P[c + 2] - P[a + 2];
      // Upright strips have zero projected area. Flip both triangles
      // of a ground patch, even when a long diagonal makes it very thin.
      if (uz * wx < ux * wz) { const t = I[k + 1]; I[k + 1] = I[k + 2]; I[k + 2] = t; }
    }
    g.setIndex(I);
    // Lighting already uses +Y everywhere. Avoid computing and overwriting
    // an entire float normal buffer on every tile build.
    const up = new Int8Array(this.n * 3);
    for (let k = 1; k < up.length; k += 3) up[k] = 127;
    g.setAttribute('normal', new THREE.Int8BufferAttribute(up, 3, true));
    g.computeBoundingBox(); g.computeBoundingSphere(); return g;
  }
}

let MAT = null;
const material = () => MAT || (MAT = new THREE.MeshStandardMaterial({ map: courtAtlas(), alphaTest: .65, vertexColors: true, roughness: 0.95, metalness: 0, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));

const tint = (hex, k) => { const c = new THREE.Color(hex); c.multiplyScalar(k); return c; };
const hash = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };

// a pitch frame: u along the long side, v across, both in metres from the middle
function frame(p) {
  const [, , x, z, th, L, W] = p, c = Math.cos(th), s = Math.sin(th);
  return { L, W, at: (u, v) => [x + c * u - s * v, z + s * u + c * v], ux: c, uz: s, x, z };
}
function surface(M, f, col, srf) {
  const uv = srf === 'G' ? COURT_UV.grass : srf === 'T' ? COURT_UV.synthetic : srf === 'C' || srf === 'S' ? COURT_UV.dirt : COURT_UV.court;
  col.multiplyScalar(1.13);
  const nu = Math.max(1, Math.ceil(f.L / 20)), nv = Math.max(1, Math.ceil(f.W / 20)), id = [];
  for (let a = 0; a <= nu; a++) for (let b = 0; b <= nv; b++) {
    const [x, z] = f.at(-f.L / 2 + f.L * a / nu, -f.W / 2 + f.W * b / nv); id.push(M.v(x, groundY(x, z) + SL, z, col, uv, a / nu, b / nv));
  }
  for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) { const i = a * (nv + 1) + b; M.quad(id[i], id[i + 1], id[i + nv + 2], id[i + nv + 1]); }
}
const seg = (M, f, u0, v0, u1, v1, w = 0.11) => { const a = f.at(u0, v0), b = f.at(u1, v1); M.line(a[0], a[1], b[0], b[1], w, WHITE); };
const rect = (M, f, u0, v0, u1, v1, w) => { seg(M, f, u0, v0, u1, v0, w); seg(M, f, u1, v0, u1, v1, w); seg(M, f, u1, v1, u0, v1, w); seg(M, f, u0, v1, u0, v0, w); };
const arc = (M, f, cu, cv, r, a0, a1, n, w) => { let pu = cu + r * Math.cos(a0), pv = cv + r * Math.sin(a0); for (let k = 1; k <= n; k++) { const a = a0 + (a1 - a0) * k / n, qu = cu + r * Math.cos(a), qv = cv + r * Math.sin(a); seg(M, f, pu, pv, qu, qv, w); pu = qu; pv = qv; } };

function goal(M, f, u, wid, hgt, dir) {   // posts and crossbar, the frame on the end line
  const hw = wid / 2, [x0, z0] = f.at(u, -hw), [x1, z1] = f.at(u, hw);
  for (const [x, z] of [[x0, z0], [x1, z1]]) M.box(x, z, 0.12, 0.12, hgt, f.ux, f.uz, WHITE);
  M.strip(x0, z0, x1, z1, hgt - 0.12, 0.12, WHITE);
  const bx = dir * Math.min(1.6, hgt), [a0, a1] = [f.at(u + bx, -hw), f.at(u + bx, hw)];   // the back of the net: a faint strip behind, from the crossbar down to nothing
  M.strip(a0[0], a0[1], a1[0], a1[1], 0, hgt * 0.5, NET);
}
function mast(M, x, z, h) {
  M.box(x, z, 0.35, 0.35, h, 1, 0, STEEL); M.box(x, z, 2.6, 0.5, 1.1, 1, 0, new THREE.Color('#c9ccc8'), h - 0.2);
}
function fenceAll(M, f, h, m = 0.5) {
  const hu = f.L / 2 + m, hv = f.W / 2 + m, C = [[-hu, -hv], [hu, -hv], [hu, hv], [-hu, hv]].map(q => f.at(q[0], q[1]));
  for (let k = 0; k < 4; k++) {
    const a = C[k], b = C[(k + 1) % 4], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(L / 7));
    for (let s = 0; s <= n; s++) if (s < n) M.post(a[0] + (b[0] - a[0]) * s / n, a[1] + (b[1] - a[1]) * s / n, h, 0.06, FENCE);
    M.strip(a[0], a[1], b[0], b[1], h - 0.1, 0.1, FENCE); M.strip(a[0], a[1], b[0], b[1], h * 0.5, 0.06, FENCE);
  }
}

function soccer(M, f, big) {
  const L = f.L, W = f.W, hl = L / 2, hw = W / 2, k = big ? 1 : Math.min(1, L / 40);
  rect(M, f, -hl + 0.4, -hw + 0.4, hl - 0.4, hw - 0.4); seg(M, f, 0, -hw + 0.4, 0, hw - 0.4);
  const rc = big ? 9.15 : Math.min(3, W / 6); arc(M, f, 0, 0, rc, 0, Math.PI * 2, big ? 20 : 12, 0.11);
  if (big) {
    for (const s of [-1, 1]) {
      const e = s * (hl - 0.4), pa = 16.5, pw = 20.16, ga = 5.5, gw = 9.16;
      seg(M, f, e, -pw, e - s * pa, -pw); seg(M, f, e - s * pa, -pw, e - s * pa, pw); seg(M, f, e - s * pa, pw, e, pw);
      seg(M, f, e, -gw, e - s * ga, -gw); seg(M, f, e - s * ga, -gw, e - s * ga, gw); seg(M, f, e - s * ga, gw, e, gw);
      goal(M, f, s * (hl - 0.4), 7.32, 2.44, s);
    }
  } else {
    for (const s of [-1, 1]) {
      const e = s * (hl - 0.4), r = Math.min(6, W * 0.3);
      arc(M, f, e, 0, r, s > 0 ? Math.PI / 2 : -Math.PI / 2, s > 0 ? Math.PI * 1.5 : Math.PI / 2, 8, 0.11);
      goal(M, f, e, 3, 2, s);
    }
  }
}
function tennis(M, f) {
  const hu = Math.min(11.885, f.L / 2 - 0.6), hv = Math.min(5.485, f.W / 2 - 0.6), sv = hv * 0.75;
  rect(M, f, -hu, -hv, hu, hv, 0.07); seg(M, f, -hu, -sv, hu, -sv, 0.07); seg(M, f, -hu, sv, hu, sv, 0.07);
  const sl = hu * 0.54; seg(M, f, -sl, -sv, -sl, sv, 0.07); seg(M, f, sl, -sv, sl, sv, 0.07); seg(M, f, -sl, 0, sl, 0, 0.07);
  const a = f.at(0, -hv - 0.9), b = f.at(0, hv + 0.9); M.strip(a[0], a[1], b[0], b[1], 0, 0.95, NET);
  for (const q of [a, b]) M.box(q[0], q[1], 0.1, 0.1, 1.07, f.ux, f.uz, STEEL);
}
function padel(M, f) {
  const hu = f.L / 2 - 0.2, hv = f.W / 2 - 0.2; rect(M, f, -hu, -hv, hu, hv, 0.07);
  seg(M, f, -hu * 0.305, -hv, -hu * 0.305, hv, 0.07); seg(M, f, hu * 0.305, -hv, hu * 0.305, hv, 0.07); seg(M, f, -hu * 0.305, 0, hu * 0.305, 0, 0.07);
  const a = f.at(0, -hv), b = f.at(0, hv); M.strip(a[0], a[1], b[0], b[1], 0, 0.88, NET);
}
function basket(M, f) {
  const hl = Math.min(14, f.L / 2 - 0.3), hw = Math.min(7.5, f.W / 2 - 0.3);
  rect(M, f, -hl, -hw, hl, hw, 0.07); seg(M, f, 0, -hw, 0, hw, 0.07); arc(M, f, 0, 0, 1.8, 0, Math.PI * 2, 12, 0.07);
  for (const s of [-1, 1]) {
    rect(M, f, s * hl, -2.45, s * (hl - 5.8), 2.45, 0.07);
    const [x, z] = f.at(s * (hl - 1.2), 0); M.box(x, z, 0.1, 0.1, 3.05, f.ux, f.uz, STEEL); M.box(x, z, 0.06, 1.8, 1.05, f.ux, f.uz, WHITE, 2.7);
  }
}
function volley(M, f) {
  const hl = Math.min(9, f.L / 2 - 0.3), hw = Math.min(4.5, f.W / 2 - 0.3); rect(M, f, -hl, -hw, hl, hw, 0.07);
  seg(M, f, 0, -hw, 0, hw, 0.07); seg(M, f, -hl / 3, -hw, -hl / 3, hw, 0.07); seg(M, f, hl / 3, -hw, hl / 3, hw, 0.07);
  const a = f.at(0, -hw - 0.5), b = f.at(0, hw + 0.5); M.strip(a[0], a[1], b[0], b[1], 2.0, 1.0, NET);
  for (const q of [a, b]) M.box(q[0], q[1], 0.1, 0.1, 2.43, f.ux, f.uz, STEEL);
}


// ---------------------------------------------------------------------------------------------------------------------------
// Named grounds drawn from the aerial (Esri, read at 0.23 to 0.47 m a pixel): positions are good to a few metres.
// A stadium-shaped path (two straights and two half circles) in the frame of a pitch: u along the axis, v across. Returns points with their outward normal.
function stadium(f, a, R) {
  const P = [], st = (u0, u1, v, nv) => { const n = Math.max(1, Math.ceil(Math.abs(u1 - u0) / 12)); for (let k = 0; k < n; k++) P.push([u0 + (u1 - u0) * k / n, v, 0, nv]); };
  const ar = (cu, a0, a1) => { const n = 14; for (let k = 0; k < n; k++) { const t = a0 + (a1 - a0) * k / n; P.push([cu + R * Math.cos(t), R * Math.sin(t), Math.cos(t), Math.sin(t)]); } };
  st(-a, a, -R, -1); ar(a, -Math.PI / 2, Math.PI / 2); st(a, -a, R, 1); ar(-a, Math.PI / 2, Math.PI * 1.5);
  return P;
}
// a ring of width w (w >= R fills the stadium)
function ring(M, f, a, R, w, col, lift) {
  const P = stadium(f, a, R), id = [];
  const field = w >= R, uv = col === WHITE ? null : field ? COURT_UV.dirt : COURT_UV.track;
  if (uv) col.multiplyScalar(field ? 1.13 : 1.18);
  for (const q of P) {
    const vertex = t => {
      const u = q[0] - t * q[2] * Math.min(w, R), v = q[1] - t * q[3] * Math.min(w, R);
      const [x, z] = f.at(u, v);
      return M.v(x, groundY(x, z) + lift, z, col, uv,
        field ? .5 + .5 * u / (a + R) : id.length % 2, field ? .5 + .5 * v / R : t);
    };
    id.push([vertex(0), vertex(1)]);
  }
  for (let k = 0; k < id.length; k++) { const A = id[k], B = id[(k + 1) % id.length]; M.quad(A[0], A[1], B[1], B[0]); }
}
const fanPoly = (M, pts0, col, lift, coarse) => {
  const pts = []; for (let i = 0; i < pts0.length; i++) { const a = pts0[i], b = pts0[(i + 1) % pts0.length], n = coarse ? 1 : Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 9)); for (let k = 0; k < n; k++) pts.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); }   // a star-shaped ground piece from its middle outwards in rings of about 10 m, so it follows the ground like the rest
  let cx = 0, cz = 0; for (const p of pts) { cx += p[0] / pts.length; cz += p[1] / pts.length; }
  let R = 0; for (const p of pts) R = Math.max(R, Math.hypot(p[0] - cx, p[1] - cz));
  col.multiplyScalar(1.13);
  const n = coarse ? 1 : Math.max(1, Math.ceil(R / 10)), c = M.v(cx, groundY(cx, cz) + lift, cz, col, COURT_UV.dirt, .5, .5); let prev = null;
  for (let r = 1; r <= n; r++) {
    const t = r / n, cur = pts.map(p => { const x = cx + (p[0] - cx) * t, z = cz + (p[1] - cz) * t; return M.v(x, groundY(x, z) + lift, z, col, COURT_UV.dirt, .5 + .5 * (x - cx) / R, .5 + .5 * (z - cz) / R); });
    for (let k = 0; k < cur.length; k++) { const k2 = (k + 1) % cur.length; if (prev) M.quad(prev[k], prev[k2], cur[k2], cur[k]); else M.tri(c, cur[k], cur[k2]); }
    prev = cur;
  }
};

const FRAME = (x, z, th) => { const c = Math.cos(th), s = Math.sin(th); return { ux: c, uz: s, at: (u, v) => [x + c * u - s * v, z + s * u + c * v] }; };

// Campo di baseball, Fondo Patti (OSM w262811291): the whole mapped field is bare orange dirt with a paler arc round the infield and a small diamond in its south end (home plate south, the field
// opens to the north-east). The aerial shows no grass at all, no fence line to the outfield and no scoreboard; none is drawn.
const BASEBALL = [[-4100.1,-8364.1],[-4088.5,-8308.2],[-4072.2,-8270.8],[-4063.8,-8264.6],[-4057.4,-8263.3],[-4050.9,-8264.3],[-4011.1,-8281.3],[-3968.8,-8314.7],[-3967.8,-8322.6],[-3967.6,-8331.3],[-3968.2,-8338.9],[-3969.6,-8346.0],[-3972.1,-8353.2],[-3976.9,-8362.3],[-3982.8,-8370.8],[-3990.4,-8378.7],[-3997.3,-8384.4],[-4005.1,-8389.1],[-4013.0,-8392.9],[-4020.1,-8395.4],[-4027.9,-8396.7],[-4035.2,-8397.5],[-4047.0,-8397.2],[-4058.6,-8395.2],[-4070.8,-8390.2],[-4080.8,-8384.2],[-4088.7,-8377.6],[-4096.3,-8369.9]];
function drawBaseball(M) {
  fanPoly(M, BASEBALL, new THREE.Color('#b78a63'), 0.3, true);   // (0.3 m up, coarse: finer ground samples fell under the rendered ground of this slope; the mapped sand of the infield is a street layer that would show through)
  const cx = -4049, cz = -8297.4, f = FRAME(cx, cz, 0);   // u east, v south
  const disc = []; for (let k = 0; k < 28; k++) { const t = k / 28 * Math.PI * 2; disc.push([cx + 26 * Math.cos(t), cz + 26 * Math.sin(t)]); }
  fanPoly(M, disc, new THREE.Color('#d9b88f'), 0.9, true);
  const s = 10.6, B = [[0, s], [s, 0], [0, -s], [-s, 0]].map(q => [cx + q[0], cz + q[1]]);   // home, first, second, third
  for (let k = 0; k < 4; k++) M.line(B[k][0], B[k][1], B[(k + 1) % 4][0], B[(k + 1) % 4][1], 0.3, WHITE, 1.0);
  for (const b of B) M.box(b[0], b[1], 0.7, 0.7, 0.1, 1, 0, WHITE, 0.96);
}
// Ippodromo della Favorita (OSM w1185730115, the stand is lmc-r2-x2.js): the aerial shows an oval ring of pale sand (about 12 m wide, 122 m across the outside, about 330 m long) inside the grey
// service road, round a dry brown grass field. Drawn as sand ring plus the brown infield; the road ring is the map's own.
function drawIppodromo(M) {
  const th = -1.949, f = FRAME(-1399 + 0.93 * 3, -4003 - 0.37 * 3, th);
  ring(M, f, 104, 61, 61, new THREE.Color('#8f7650'), SL);
  ring(M, f, 104, 61, 12, new THREE.Color('#cdb98e'), SL + 0.06);
  ring(M, f, 104, 77, 11, new THREE.Color('#8d8f8c'), SL + 0.02); ring(M, f, 104, 105.6, 21, new THREE.Color('#8d8f8c'), SL + 0.02);   // the two grey service lanes round the track
}
// an athletics oval (CUS Altofonte, OSM w399363029): a ring of pale dust round the field, the way the aerial shows it, with the field in its own colour
function drawOval(M, p) {
  const f = frame(p), R = Math.min(f.W, f.L * 0.7) / 2, a = Math.max(0, f.L / 2 - R);
  ring(M, f, a, R, R, tint(COL[p[1]] || COL.S, 0.9), SL); ring(M, f, a, R, 7.5, new THREE.Color('#d6c7a2'), SL + 0.06);
  ring(M, f, a, R - 0.1, 0.12, WHITE, SL + 0.06); ring(M, f, a, R - 7.5, 0.12, WHITE, SL + 0.06);
}

// the court cell (long, short) of a sport: a mapped area much bigger than one court is several courts side by side, so it is cut into cells, whichever way round fits better
const CELL = { t: [36, 18], p: [20.5, 10.3], b: [30, 16], v: [20, 10] }, BIG = { t: 900, p: 300, b: 700, v: 400 };
function cells(p) {
  const [kind, srf, , , th, L, W] = p, [cl, cw] = CELL[kind], fit = (a, b) => { const n = Math.max(1, Math.round(L / a)), m = Math.max(1, Math.round(W / b)); return [n, m, Math.abs(L / a - n) + Math.abs(W / b - m)]; };
  const A = fit(cl, cw), B = fit(cw, cl), rot = B[2] < A[2], [n, m] = rot ? B : A, cu = rot ? cw : cl, cv = rot ? cl : cw, w = L / n, d = W / m, f0 = frame(p), out = [];
  for (let k = 0; k < n; k++) for (let l = 0; l < m; l++) {
    const q = [kind, srf, ...f0.at(-L / 2 + w * (k + 0.5), -W / 2 + d * (l + 0.5)), th + (rot ? Math.PI / 2 : 0), rot ? d : w, rot ? w : d, p[7], p[8]];
    if (rot) { q[5] = d; q[6] = w; }   // (the cell's long side runs across the area)
    out.push(q);
  }
  return out;
}
function drawPitch(M, p) {
  const [kind, srf, x, z, , L, W, lit, nofence] = p;
  const fence = nofence ? () => {} : fenceAll;   // (a fence that would run into a building or a road is left out)
  if (kind === 'a') return drawOval(M, p);
  if (BIG[kind] && L * W > BIG[kind]) {   // several courts mapped as one area: each cell its own surface, lines and fence, with a gap of bare ground between them
    for (const q of cells(p)) {
      q[5] -= 0.8; q[6] -= 0.8; const f = frame(q), alt = kind === 'p' && srf !== 'K' ? ((Math.round(q[2] * 0.7 + q[3] * 1.3)) & 1 ? '#a24336' : '#31589f') : COL[srf];
      surface(M, f, tint(alt || COL.G, 0.94 + 0.12 * hash(q[2], q[3])), srf);
      if (kind === 't') { tennis(M, f); fence(M, f, 3.6, 0.4); } else if (kind === 'p') { padel(M, f); fence(M, f, 4, 0.4); } else if (kind === 'b') basket(M, f); else volley(M, f);
    }
    return;
  }
  const f = frame(p);
  surface(M, f, tint(COL[srf] || COL.G, 0.94 + 0.12 * hash(x, z)), srf);
  if (kind === 'F') soccer(M, f, true);
  else if (kind === 'f') { soccer(M, f, false); fence(M, f, 4.5); }
  else if (kind === 't') { tennis(M, f); fence(M, f, 3.6); }
  else if (kind === 'p') { padel(M, f); fence(M, f, 4); }
  else if (kind === 'b') basket(M, f);
  else if (kind === 'v') volley(M, f);
  if (lit) {
    const h = kind === 'F' ? 16 : 8, du = f.L / 2 + 3, dv = f.W / 2 + 3;
    for (const [a, b] of kind === 'F' ? [[-1, -1], [1, -1], [1, 1], [-1, 1]] : [[-1, 0], [1, 0]]) { const q = f.at(a * du, b * dv); mast(M, q[0], q[1], h); }
  }
}

if (!(typeof location !== 'undefined' && location.search.includes('nosport'))) {   // no trees on the hippodrome's infield or track (the generic scatter put a wood there)
  const f = FRAME(-1399 + 0.93 * 3, -4003 - 0.37 * 3, -1.949);
  for (let u = -104; u <= 104; u += 36) { const [x, z] = f.at(u, 0); TREE_CLEAR.push([x, z, 52]); }
  for (const e of [-1, 1]) { const [x, z] = f.at(e * 104, 0); TREE_CLEAR.push([x, z, 60]); }
}
const EXTRA = [[-4034, -8339, drawBaseball], [-1399, -4003, drawIppodromo]];
// ---------------------------------------------------------------------------------------------------------------------------
const byTile = new Map();
for (const p of SPORT) { const k = Math.floor(p[2] / T) + '_' + Math.floor(p[3] / T); (byTile.get(k) || byTile.set(k, []).get(k)).push(p); }

const tk = (x, z) => Math.floor(x / T) + '_' + Math.floor(z / T), byX = new Map();
for (const e of EXTRA) { const k = tk(e[0], e[1]); (byX.get(k) || byX.set(k, []).get(k)).push(e); if (!byTile.has(k)) byTile.set(k, []); }
const OFF = typeof location !== 'undefined' && location.search.includes('nosport');   // (before pictures)
export const OUT_SPORT = OFF ? [] : [...byTile].map(([k, list]) => {
  let cx = 0, cz = 0; for (const p of list) { cx += p[2] / list.length; cz += p[3] / list.length; } for (const e of byX.get(k) || []) { cx = list.length ? cx : e[0]; cz = list.length ? cz : e[1]; }
  const [i, j] = k.split('_').map(Number); cx = Math.min((i + 1) * T - 1, Math.max(i * T + 1, cx)); cz = Math.min((j + 1) * T - 1, Math.max(j * T + 1, cz));
  let r = 20; for (const p of list) r = Math.max(r, Math.hypot(p[2] - cx, p[3] - cz) + p[5] / 2);
  for (const e of byX.get(k) || []) r = Math.max(r, Math.hypot(e[0] - cx, e[1] - cz) + 180);
  return {
    name: 'Sports pitches ' + k, x: cx, z: cz, radius: Math.min(r, 400), skipIds: [],
    build() {
      const M = new Mesh(); for (const p of list) drawPitch(M, p); for (const e of byX.get(k) || []) e[2](M);
      const g = new THREE.Group(); g.name = 'Sports pitches ' + k; g.userData.lm = true; g.userData.tris = M.i.length / 3;
      const m = new THREE.Mesh(M.geometry(), material()); m.name = g.name + ':mesh'; m.receiveShadow = true; g.add(m); return g;
    },
  };
});
