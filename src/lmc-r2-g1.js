// Round 2 landmarks, batch G1: four old city gates and two stretches of the city walls. Registered through src/lmc-r2.js.
// Photos were only looked at, nothing is copied. Positions come from the footprints and the mapped walls of the world tiles, checked on the Regione Siciliana orthophoto (SITR, 15 cm, 2013).
// Heights were read by fitting the camera of a photo to those points, so take them as good to about half a metre (the bastion less, see below).
// Frames: origin on the ground in the middle of the front, +z out of the front, local x to the right as seen from outside.
//
// Porta di Vicari (Porta Sant'Antonino): two facing fronts on the corners of Via Maqueda, no arch. Commons: "Porta di Vicari (Palermo) 20 06 2026 01/02", "14 07 2024 01/02", "Porta Sant'Antonino".
//  Read: ochre plaster; two high pedestals, two Doric columns, an arched niche, a frieze of three carved panels under a deep cornice, a balustraded attic; between the pedestals a grey fountain with a mask
//  over a small and a large basin; a barred window on the west front, a plaque on the east one; a pale wall that rises behind the east attic. Heights from the 2026 photo: columns to 12.4 m, cornice 15.8 m, top 20 m.
//  The house the west front stands against (w279883690) is drawn here too, plain, because the generic facade's balconies came through the columns.
//  Not verified: the backs and sides (plain), the carving of the panels and of the masks, the exact windows of that house (green shutters and balconies as in the photos, their spacing by eye).
// Porta Mazzara (w153619353): the ruined gate wall behind its railing in Via dei Benedettini. Commons: "Porta di Mazzara-1", "Porta Mazzara (Palermo)"; Mapillary 488981212444419 (2015), 817120969177683 (2021).
//  Read: weathered tuff rubble with patches of render, a tall pointed arch with a lower arch inside it, a narrow open doorway on the left and a dark one on the right, two stone brackets with a ledge over the arch,
//  the line of an old stair, a stepped scrap of wall on the crest and a pinnacle at the right end, tufts of grass; lower wall and a low tiled shed to the right; iron railing along the pavement.
//  Not verified: the back of the wall, the north west part behind the shed (drawn plain), the coats of arms.
// Porta dei Leoni (Parco della Favorita): two stone pylons with reclining lionesses and the lodge beside them. Commons "Porta dei Leoni" (2020); the photo on lasiciliainrete.it, page "Porta dei Leoni";
//  Mapillary 656996938465436, 593968801579130 (2017). Read: pale stained stone, sunk panels, REAL TENUTA on the north pylon and LA FAVORITA on the south one, deep mouldings, lions with headdresses;
//  a low weathered lodge with a tiled hip roof against the north pylon. Not verified: the far faces of the pylons, the park side and north side of the lodge, whether the northern way in ever had pylons of its own (none drawn).
// Porta Reale: two tall pilastered fronts on the corners of the street that leaves Piazzetta Porta Reale, no arch. Commons "Porta Reale" (2019), "Porta Reale (Palermo) 24 05 2026 01".
//  Read: stained ochre stone, two flat pilasters with capitals on a plinth, a heavy cornice, an attic with two finials, a white name plaque on the east front. Cornice about 13.5 m, attic about 16.5 m.
//  Not verified: the sides and backs. The curved orange buildings beside them are left to the generic builder.
// Mura delle Cattive: the sea wall of the Passeggiata between Piazza Santo Spirito and Porta Felice. Commons "Palermo-Mura-delle-Cattive-bjs2007-01", "Porta Felice (Palermo) msu2017-0112", "Steri PA 06 04 2019 34",
//  "Passeggiata delle Cattive (Palermo) 21 06 2026 01". Read: golden rusticated stone with a cornice and parapet about 7 m high; beside Porta Felice an open loggia of five flat headed bays between battered piers,
//  stone bollards before it; behind it the broad stair with two carved posts, urns and iron gates. The mapped wall (fences, kind c) stays inside the new skin and keeps its collision; only the stretch where the
//  loggia stands is taken out. The loggia is closed to traffic, as the bollards show. Not verified: the walk on top (it stays at street level, as mapped, so the stair ends in a blank terrace end),
//  the plaques, the small stair at the Santo Spirito end, the shape of the carved posts, the length of the upper flight.
// Mura di Palermo, Corso Alberto Amedeo: the bastion north of Porta Nuova (the one with the garden on top), which the game did not draw. Commons "Palermo mura" (Category:Corso Alberto Amedeo);
//  Mapillary 492531535298991 (2021), 269072581606078 (2018), 482382499701659 (2015). Read: a high battered wall of grey tan rubble stone with a sharp corner to the north, a round moulding under the top, trees and
//  a tall palm over it. Height from a single street frame, about 10 m (rough). Not verified: the garden inside, the east end of the north face, the tree positions. The Wikidata point of "Mura di Palermo" lies on
//  the walls of the Palazzo Reale at Piazza Indipendenza, which the map data already draws; they are unchanged.
import * as THREE from 'three';
import { PI, bx, cyl, sphere, lathe, extrude, part, gridMesh, begin, end, mul, tr, rotY, frame, groundY, initShared, RNG } from './lmc-kit.js';
import { TREE_CLEAR } from './tree-clear.js';
import { landmarkPackage } from './landmarks/package-builder.js';
import { emitArchitecture } from './architecture/generators.js';
import { landmarkPart, landmarkPartSink } from './architecture/landmark-parts.js';

// ---- shared helpers
const shapeOf = (p) => { const s = new THREE.Shape(); p.forEach((q, i) => i ? s.lineTo(q[0], q[1]) : s.moveTo(q[0], q[1])); s.closePath(); return s; };
// the outline of a thing standing before a frame, as wall segments in world metres
const wallsOf = (M, L) => { const P = L.map(([x, z]) => new THREE.Vector3(x, 0, z).applyMatrix4(M)); return P.slice(1).map((b, i) => [P[i].x, P[i].z, b.x, b.z]); };
const pathWalls = (P) => P.slice(1).map((b, i) => [P[i][0], P[i][1], b[0], b[1]]);
// the unit outer normal of each stretch of a line of [x, z] (side +1 or -1 picks the side), and at each corner the mitre that a unit offset moves along
function mitres(line, side) {
  const seg = line.slice(1).map((b, i) => { const dx = b[0] - line[i][0], dz = b[1] - line[i][1], l = Math.hypot(dx, dz) || 1; return [side * dz / l, -side * dx / l, dx / l, dz / l]; });
  const at = line.map((p, j) => { const a = seg[Math.max(0, j - 1)], b = seg[Math.min(seg.length - 1, j)], k = 1 + a[0] * b[0] + a[1] * b[1]; return [(a[0] + b[0]) / k, (a[1] + b[1]) / k]; });
  return { seg, at };
}
const offsetLine = (line, side, d) => { const m = mitres(line, side).at; return line.map((p, j) => [p[0] + m[j][0] * d, p[1] + m[j][1] * d]); };
// A long wall along a line of [x, z]: the profile [[offset to the outer side, height over `top`]] is swept along it with mitred corners, so a wall costs two triangles per face and stretch.
// side +1 or -1 picks the outer side. The first and last profile points are the foot: they follow the ground of each corner.
function ribbon(key, line, prof, top, side, o = {}) {
  const { seg: segN, at: mit } = mitres(line, side);
  const S = [0]; for (let j = 1; j < line.length; j++) S.push(S[j - 1] + Math.hypot(line[j][0] - line[j - 1][0], line[j][1] - line[j - 1][1]));
  const n = prof.length, foot = i => !o.band && (i === 0 || i === n - 1);
  const P = prof.map((q, i) => line.map((p, j) => [p[0] + mit[j][0] * q[0], foot(i) ? Math.min(groundY(p[0], p[1]), top) + q[1] : top + q[1], p[1] + mit[j][1] * q[0]]));
  const V = [0]; for (let i = 1; i < n; i++) V.push(V[i - 1] + Math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]));
  const T = o.tm || [3.3, 3.3];
  gridMesh(key, P, (i, j) => [S[j] / T[0], V[i] / T[1]], { flip: side > 0, c: o.c, noao: o.noao });
  if (o.band) return;
  // the two ends, closed
  for (const [j, sg] of [[0, -1], [line.length - 1, 1]]) {
    const pts = P.map(r => r[j]), tri = THREE.ShapeUtils.triangulateShape(prof.map((q, i) => new THREE.Vector2(q[0], pts[i][1])), []);
    const t = segN[sg < 0 ? 0 : segN.length - 1], pos = [], uv = [];
    for (const f of tri) {
      const [a, b, c] = f.map(i => new THREE.Vector3(...pts[i])), nn = b.clone().sub(a).cross(c.clone().sub(a)), ok = (nn.x * t[2] + nn.z * t[3]) * sg > 0;
      for (const i of ok ? f : [f[0], f[2], f[1]]) { pos.push(...pts[i]); uv.push(prof[i][0] / T[0], pts[i][1] / T[1]); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
    part(key, g, { uv: 'keep', c: o.c, noao: o.noao });
  }
}
// an iron gate or railing drawn as bars (shared flat material)
function bars(M, x0, x1, y0, y1, z, step = 0.22, c = '#26242a') {
  for (let x = x0; x <= x1 + 0.01; x += step) bx('flat', M, x - 0.025, x + 0.025, y0, y1, z - 0.02, z + 0.02, { c, noao: true });
  for (const y of [y0 + 0.15, y1 - 0.3]) bx('flat', M, x0, x1, y, y + 0.06, z - 0.03, z + 0.03, { c, noao: true });
}

// =====================================================================================================
// Mura delle Cattive
// =====================================================================================================
const CW = [[880.1, -392.1], [887.9, -379.0], [900.7, -357.5], [951.1, -267.6], [972.1, -231.5], [998.6, -192.0], [993.6, -189.4]];
const CG = 3.3, GOLD = '#d2bb95';
// the skin over the mapped wall (1.3 m thick, 6.4 m high, which stays inside it): plinth, face, cornice, parapet, coping
const CPROF = [[0.92, -1.0], [0.92, 0.75], [0.73, 0.85], [0.71, 5.35], [0.71, 6.75], [0.84, 6.8], [0.84, 6.97], [-0.74, 6.97], [-0.74, -1.0]];
// the loggia: pier spans in z (north end last), the faces in x
const LOG = { e: 882.25, w: 878.6, piers: [[-394.9, -392.1], [-399.0, -397.5], [-403.1, -401.6], [-407.2, -405.7], [-411.3, -409.8], [-416.7, -413.4]] };
// the stair behind it: O the middle of the line of the two posts, U up the stair, V across (towards the wall)
const ST = { O: [874.95, -388.7], U: [0.49, 0.872] };
const loggiaStairs = landmarkPart('stairs-cattive-loggia');
function buildLoggia(y) {
  for (const [z0, z1] of LOG.piers) extrude('tufa', shapeOf([[LOG.w, -1], [LOG.e + 0.05, -1], [LOG.e + 0.05, 0.55], [LOG.e - 0.08, 0.65], [LOG.e - 0.42, 4.0], [LOG.w, 4.0]]), z1 - z0, { p: [0, y, z0], c: GOLD, uv: 'world' });
  const z0 = LOG.piers[5][0], z1 = LOG.piers[0][1], I = new THREE.Matrix4();
  bx('tufa', I, LOG.w, LOG.e - 0.42, y + 4.0, y + 5.35, z0, z1, { c: GOLD });
  bx('tufa', I, LOG.w - 0.25, LOG.e - 0.02, y + 5.35, y + 5.75, z0 - 0.02, z1 + 0.2, { c: '#c8b08a', noao: true });
  bx('tufa', I, LOG.w + 0.12, LOG.e - 0.37, y + 5.75, y + 6.55, z0, z1, { c: GOLD, noao: true });
  bx('tufa', I, LOG.w, LOG.e - 0.25, y + 6.55, y + 6.72, z0 - 0.05, z1 + 0.1, { c: '#bfa882', noao: true });
  for (let i = 0; i < 5; i++) {
    const a = LOG.piers[i + 1][1], b = LOG.piers[i][0], zc = (a + b) / 2, hw = (b - a) / 2;
    for (const [x, nx] of [[LOG.e - 0.42, 1], [LOG.w, -1]]) {
      const M = frame(x, y, zc, nx, 0);
      for (let k = 0; k < 5; k++) { const u0 = -hw - 0.12 + k * (2 * hw + 0.24) / 5, u1 = u0 + (2 * hw + 0.24) / 5 - 0.05; extrude('tufa', shapeOf([[u0, 4.0], [u1, 4.0], [u1 * 1.3, 5.05], [u0 * 1.3, 5.05]]), 0.07, { M, p: [0, 0, -0.02], c: k % 2 ? '#dbc6a0' : '#bca37c', noao: true }); }
    }
    cyl('flat', 0.15, 0.23, 0.85, 4, { p: [LOG.e + 0.9, y - 0.05, zc], t0: PI / 4, c: '#cfc9ba', noao: true });
  }
}
function buildStair(y) {
  const M = frame(ST.O[0], y, ST.O[1], -ST.U[0], -ST.U[1]);   // local z runs down the stair, local x away from the wall
  emitArchitecture(loggiaStairs, landmarkPartSink(M));
  // where the flight stops, over the mapped walk: closed in the wall's stone, as the end of a terrace
  bx('tufa', M, -6.4, 4.0, -0.5, 5.5, -14.05, -13.78, { c: GOLD }); bx('tufa', M, -6.4, 4.1, 5.5, 5.8, -14.15, -13.7, { c: '#c6af89', noao: true });
  for (const x of [-4.5, 4.45]) {
    const c = '#c4a779';
    bx('tufa', M, x - 0.65, x + 0.65, -0.4, 1.75, -0.65, 0.65, { c }); bx('flat', M, x - 0.55, x + 0.55, 1.75, 2.05, -0.55, 0.55, { c: '#bfa578', noao: true });
    cyl('flat', 0.44, 0.52, 2.75, 4, { M, p: [x, 2.05, 0], t0: PI / 4, c: '#b89d70', noao: true });
    bx('flat', M, x - 0.52, x + 0.52, 4.8, 5.05, -0.52, 0.52, { c: '#c2a97c', noao: true }); sphere('flat', 0.3, { M, p: [x, 5.35, 0], seg: 6, c: '#a89068', noao: true });
    lathe('flat', [[0.2, 0], [0.12, 0.2], [0.38, 0.55], [0.42, 0.68], [0, 0.7]], 8, { M: mul(M, tr(x, 5.55, 0)), c: '#bba175', noao: true });
  }
  bars(M, -3.95, -1.7, 1.32, 3.9, 0); bars(M, 1.65, 3.9, 1.32, 3.9, 0);
}
function buildCattive() {
  initShared();
  const y = groundY(884, -405);
  begin(CG);
  ribbon('tufa', CW, CPROF, CG, 1, { c: GOLD });
  ribbon('tufa', CW, [[0.7, 5.35], [0.99, 5.45], [0.99, 5.74], [0.7, 5.84]], CG, 1, { band: true, c: '#c6af89', noao: true });
  ribbon('tufa', [[985.6, -188.4], [986.8, -186.2]], CPROF, CG, 1, { c: GOLD });
  buildLoggia(y);
  buildStair(y);
  return end('Mura delle Cattive');
}
const cattiveWalls = () => [
  ...pathWalls(offsetLine(CW, 1, 0.8)),   // the face of the skin (the mapped wall's own segment is along its middle, which let a car sink into it)
  ...pathWalls([[880.1, -392.1], [LOG.e, -392.6], [LOG.e, LOG.piers[5][0]], [LOG.w, LOG.piers[5][0]], [LOG.w, -392.6], [880.1, -392.1]]),
  ...wallsOf(frame(ST.O[0], 0, ST.O[1], -ST.U[0], -ST.U[1]), [[-7.0, 5.7], [5.15, 5.7], [5.15, -0.7], [4.0, -0.7], [4.1, -14.15], [-6.5, -14.15]]),
];
// the mapped city wall runs through the loggia: its first stretch (from Porta Felice to the bend) is left out, the loggia brings its own collision
const cattiveFences = (list) => list && list.map(f => f.k === 'c' && f.p.length === 6 && Math.hypot(f.p[0] - 878.7, f.p[1] + 416.6) < 1.5 ? { ...f, p: f.p.slice(2) } : f);

// =====================================================================================================
// The bastion on Corso Alberto Amedeo
// =====================================================================================================
const BL = [[-895.6, -150.3], [-907.2, -155.4], [-921.5, -110.7], [-912.3, -91.9]];
const BG = 28.0;
const BPROF = [[1.5, -2.0], [1.38, 0], [0.74, 8.4], [0.73, 9.85], [0.9, 9.9], [0.9, 10.15], [-0.95, 10.15], [-0.95, -2.0]];
const CROWNS = [[-902.5, -146.5, 12.8, 2.5], [-908.5, -135.5, 12.2, 2.9], [-913.5, -121.5, 12.6, 2.6], [-911.0, -105.5, 11.8, 2.8], [-906.0, -96.5, 11.6, 2.2]];
function buildBastion() {
  initShared();
  const r = RNG(5601);
  begin(BG);
  ribbon('stone', BL, BPROF, BG, -1, { c: '#f4e2c0' });
  ribbon('stone', BL, [[0.74, 8.35], [1.02, 8.48], [1.07, 8.65], [1.0, 8.82], [0.73, 8.95]], BG, -1, { band: true, c: '#fff0d2', noao: true });
  // the garden over the wall: crowns on their trunks, the tall palm by the corner
  for (const [x, z, h, s] of CROWNS) {
    const g = groundY(x, z);
    cyl('flat', 0.22, 0.34, BG + h - g, 5, { p: [x, g - 0.2, z], c: '#6a5840', open: true, noao: true });
    for (let i = 0; i < 4; i++) sphere('flat', s * (0.65 + r() * 0.35), { p: [x + (r() - 0.5) * s * 1.7, BG + h + (r() - 0.35) * s, z + (r() - 0.5) * s * 1.7], seg: 7, ky: 0.7, ry: r() * 3, c: ['#3f5a2e', '#4b6a36', '#35502a', '#56723a'][i], noao: true });
  }
  const px = -906.2, pz = -150.5, g = groundY(px, pz), top = BG + 18.5;
  cyl('flat', 0.22, 0.34, top - g, 6, { p: [px, g - 0.2, pz], c: '#7a6a50', open: true, noao: true });
  cyl('flat', 0.55, 0.35, 3.2, 7, { p: [px, top - 3.4, pz], c: '#77603c', noao: true });
  for (let i = 0; i < 11; i++) { const M = mul(tr(px, top - 0.2, pz), rotY(i / 11 * 2 * PI)), t = -0.45 + (i % 3) * 0.35; extrude('flat', shapeOf([[0, 0], [0.9, 0.55 + t], [1.9, 0.35 + t * 1.3], [2.5, -0.35 + t], [1.5, 0.0 + t * 0.6], [0.7, 0.1 + t * 0.4]]), 0.07, { M, c: i % 2 ? '#587238' : '#476230', noao: true }); }
  return end('Mura di Palermo, Corso Alberto Amedeo');
}
function bastionWalls() {
  // along the foot of the outer face, and a small square round each trunk
  const foot = offsetLine(BL, -1, 1.4);
  const trunks = [...CROWNS.map(c => [c[0], c[1]]), [-906.2, -150.5]].flatMap(([x, z]) => pathWalls([[x - 0.3, z - 0.3], [x + 0.3, z - 0.3], [x + 0.3, z + 0.3], [x - 0.3, z + 0.3], [x - 0.3, z - 0.3]]));
  return [...pathWalls([BL[0], ...foot, BL[BL.length - 1]]), ...trunks];
}

TREE_CLEAR.push([880.5, -396.5, 3.5], [880.5, -403, 3.8], [880.5, -410, 3.8], [880.5, -415, 3], [875.5, -388.5, 6], [880.5, -381, 4]);   // nothing grows through the loggia or on the stair

export const R2_G1 = [
  landmarkPackage('landmark-porta-di-vicari'),
  landmarkPackage('landmark-porta-mazzara'),
  landmarkPackage('landmark-porta-dei-leoni'),
  landmarkPackage('landmark-porta-reale'),
  { name: 'Mura delle Cattive', x: 940, z: -300, radius: 140, skipIds: [], build: buildCattive, walls: cattiveWalls(), clearFences: cattiveFences },
  { name: 'Mura di Palermo, Corso Alberto Amedeo', x: -912, z: -128, radius: 50, skipIds: [], build: buildBastion, walls: bastionWalls() },
];
