// Petrol stations (12 Dec 2026, outskirts nord lane). Called from generate() and instantiate() in src/props/props.js, one hook each; nothing here runs per frame.
//
// The baked tiles carry about 140 amenity=fuel points (props.items, am 'fuel') along every main road of the outskirts, and none of them drew anything. Mapillary street photos (looked at, not stored; outskirts/nord/fuel/photos,
// sheets sheet-fuel-*.jpg) and the Esri aerial (aer116, aer119, aer136, 0.24 m/px) show the same station everywhere: a thin flat canopy on square pillars, parallel to the road, about 5 m up, with a coloured fascia band
// and a pale underside, 10 to 27 m long and 7 to 14 m deep; pump islands under it with two pumps each; a one-storey kiosk or shop behind; a price totem on a pole at the kerb; tarmac forecourt open to the road.
// Colours read from the photos: Eni yellow (Via Oreto side road 517,3078; Viale Regione Siciliana 18), Q8 and IP blue, Esso red and white.
// Built here: one generic station per fuel point (points within 40 m are one station), the canopy turned to the nearest road that is not a service lane (its direction over 28 m; for a corner site the crossing road is tried
// too) and set so every pump row stands 5.8 m or more clear of any road's edge; 1 to 4 islands, a kiosk unless a building is mapped behind, a totem at the kerb, a tarmac apron from the kerb to behind the canopy, other
// props kept off by occAdd and generic trees by TREE_CLEAR circles (fuel-nodes.js). The fascia is one of five plain two-colour schemes: the operator's name tag picks the plain colour the photos show for Eni, Q8, IP
// and Esso (no name or logo is drawn), every other station takes a hashed scheme. The tile's stations are ONE merged vertex-coloured mesh (one draw call), drawn within FUEL_FAR of the camera.
// Not placed (about a third of them): where a mapped building, a wall, or a road leaves no spot after smaller canopies and shifts along the road; within 40 m of the Roccella station landmark.
// Not solid: the pillars and pumps have no collision. Not verified: the canopy size of stations other than the three measured on the aerial; the OSM point is taken as the middle of the forecourt.
import * as THREE from 'three';
import { TREE_CLEAR } from './tree-clear.js';
import { MB } from './yard-props.js';
import { FUEL_NODES } from './fuel-nodes.js';

const hh = Math.hypot, TAU = Math.PI * 2;
const hash = (a, b = 0, c = 0) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };
export const FUEL_FAR = 340;   // m: drawn within this (cull loop of props.js)
const NOFUEL = typeof location !== 'undefined' && location.search.includes('nofuel');   // ?nofuel: no stations (for before / now pictures)
// generic trees keep off every forecourt (the circles are added once, before any tile is built; the canopy's half diagonal is about 14 m)
if (!NOFUEL) for (const [x, z] of FUEL_NODES) TREE_CLEAR.push([x, z, 13]);

const rgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };
const K = h => rgb(h).map(v => Math.pow(v, 2.2));
const sh = (c, k) => c.map(v => v * k);
const TARMAC = K('#47484b'), UNDER = K('#bdbfbd'), ROOF = K('#d8d8d4'), PILLAR = K('#dcdcd6'), ISLAND = K('#9b9c98'), LIT = K('#e8b93a'), BLACK = K('#1b1d21'), GLASS = K('#26323b'), POLE = K('#8a8c8f');
const PANEL = K('#e6e6e0'), TAB = [K('#3f8f4a'), K('#d9a21f')];
const KIOSK = ['#d9d4c6', '#c9c4b6', '#e6e2d6', '#b9b4a6'].map(K);
// five plain two-colour fascia schemes: band, stripe (the colours of the Eni, Q8, Esso, Agip, IP canopies of the photos, without a name or a mark)
const SCHEMES = [['#e2b91c', '#f1efe6'], ['#2a5da8', '#f1efe6'], ['#c4302b', '#f1efe6'], ['#2f7d4a', '#f1efe6'], ['#f1efe6', '#e0742a']].map(([a, b]) => [K(a), K(b)]);
// quads facing +z / -z (QZ) and +x / -x (QX); d is the way they face
const QZ = (m, col, z, x0, x1, y0, y1, d) => d > 0 ? m.quad(col, [x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], 1) : m.quad(col, [x1, y0, z], [x0, y0, z], [x0, y1, z], [x1, y1, z], 1);
const QX = (m, col, x, y0, y1, z0, z1, d) => d > 0 ? m.quad(col, [x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1], 1) : m.quad(col, [x, y0, z1], [x, y1, z1], [x, y1, z0], [x, y0, z0], 1);

// The operator's name tag only picks one of the plain schemes, where the photos show the colour of that canopy (Eni yellow in st18 and st116, Q8 blue in st16 and st136, IP blue totem in st11, Esso red and white in
// st87); no name is drawn. Every other operator, and the unnamed, take a hashed scheme.
const BRAND_SCHEME = n => /^(eni|agip)\b/i.test(n) ? 0 : /^q8/i.test(n) || /^ip\b/i.test(n) ? 1 : /^esso/i.test(n) ? 2 : null;

// Stations that differ clearly from the kit, keyed by the first fuel point of the tile (rounded "x,z"): L and D (canopy length and depth, m), I (islands).
// From the Esri aerial (0.24 m/px) and the street photos: the Eni of Via Oreto-side road at 517,3078 has a canopy about 19 by 14 m over three pump lines (aer116); the Q8 at 848,-3698 and the one at 3323,1610 have a
// small canopy of about 10 by 7 m over one island, next to the street (aer119, aer136).
const OVERRIDE = { '517,3078': { L: 19, D: 13.1, I: 3 }, '848,-3698': { L: 10, D: 7.5, I: 1 }, '3323,1611': { L: 10, D: 7.5, I: 1 } };

// One station around the origin: local +x along the road, +z away from it, y up.
function station(m, o) {
  const { L, D, I, H, band, stripe, kiosk, ks, ncol } = o;
  const x0 = -L / 2, x1 = L / 2, z0 = -D / 2, z1 = D / 2;
  // the canopy: fascia band, stripe, grey roof and pale underside
  m.frust(H - 0.42, [x0, z0, x1, z1], H + 0.2, [x0, z0, x1, z1], band, 0.85, 1);
  m.frust(H - 0.08, [x0 - 0.02, z0 - 0.02, x1 + 0.02, z1 + 0.02], H + 0.08, [x0 - 0.02, z0 - 0.02, x1 + 0.02, z1 + 0.02], stripe, 0.9, 1);
  m.frust(H + 0.2, [x0 + 0.1, z0 + 0.1, x1 - 0.1, z1 - 0.1], H + 0.27, [x0 + 0.1, z0 + 0.1, x1 - 0.1, z1 - 0.1], ROOF, 0.9, 1);
  m.quad(UNDER, [x0, H - 0.41, z0], [x1, H - 0.41, z0], [x1, H - 0.41, z1], [x0, H - 0.41, z1], 1);
  // islands (along the road), a pair of pumps on each
  const iz = []; for (let i = 0; i < I; i++) iz.push(-D / 2 + (i + 0.5) * D / I);
  const il = L / 2 - 1.5;
  for (const z of iz) {
    m.frust(0, [-il, z - 0.55, il, z + 0.55], 0.17, [-il, z - 0.55, il, z + 0.55], ISLAND, 0.8, 1);
    for (const px of I > 3 ? [0] : [-L * 0.2, L * 0.2]) {   // one box in the band colour, a lit display on each long face
      m.box(px - 0.3, 0.17, z - 0.22, px + 0.3, 1.75, z + 0.22, sh(band, 0.9), 0.85, 1);
      for (const s of [-1, 1]) QZ(m, LIT, z + s * 0.2225, px - 0.18, px + 0.18, 1.3, 1.6, s);
    }
  }
  // pillars on the outer islands: two or three on each
  const cz = iz.length > 1 ? [iz[0], iz[iz.length - 1]] : iz, cx = ncol >= 6 && I < 3 ? [x0 + 3, 0, x1 - 3] : [x0 + 3, x1 - 3];
  for (const z of cz) for (const x of cx) m.frust(0.17, [x - 0.4, z - 0.55, x + 0.4, z + 0.55], H - 0.42, [x - 0.4, z - 0.55, x + 0.4, z + 0.55], PILLAR, 0.82, 1);
  // the kiosk behind the canopy
  if (kiosk) {
    const { x, z, w, d } = ks, kh = 3.1, r = [x - w / 2, z - d / 2, x + w / 2, z + d / 2], zf = z - d / 2 - 0.01;
    m.frust(0, r, kh, r, ks.col, 0.8, 1);
    const ro = [r[0] - 0.25, r[1] - 0.25, r[2] + 0.25, r[3] + 0.25]; m.frust(kh, ro, kh + 0.3, ro, band, 0.85, 1);
    QZ(m, GLASS, zf, x - w / 2 + 0.6, x + w / 2 - 1.8, 0.9, 2.4, -1);   // the glazed front toward the canopy, a door beside it
    QZ(m, BLACK, zf, x + w / 2 - 1.6, x + w / 2 - 0.7, 0, 2.2, -1);
  }
}

// the price totem: a pole, a blank coloured panel with a stripe, and a pale panel with two price rows (a coloured tab and three dark digit blocks); both faces look along the road (+x and -x)
function totem(m, x, z, band, stripe) {
  m.box(x - 0.12, 0, z - 0.12, x + 0.12, 5.4, z + 0.12, POLE, 0.8, 1);
  m.box(x - 0.1, 4.4, z - 0.8, x + 0.1, 5.6, z + 0.8, band, 0.85, 1);
  m.box(x - 0.11, 4.4, z - 0.8, x + 0.11, 4.5, z + 0.8, stripe, 0.85, 1);
  m.box(x - 0.1, 3.0, z - 0.8, x + 0.1, 4.3, z + 0.8, PANEL, 0.85, 1);
  for (const s of [-1, 1]) for (let r = 0; r < 2; r++) {
    const y = 3.7 - r * 0.55; QX(m, TAB[r], x + s * 0.111, y, y + 0.36, z - 0.7, z - 0.4, s);
    for (let d = 0; d < 3; d++) { const zz = z - 0.28 + d * 0.32; QX(m, BLACK, x + s * 0.111, y, y + 0.36, zz, zz + 0.2, s); }
  }
}

export function* fuelSet(env, items, over) {
  if (NOFUEL) return null;
  const all = items.filter(i => i.am === 'fuel');
  if (!all.length) return null;
  const cl = [];   // one station per 40 m cluster
  for (const it of all) { const c = cl.find(q => hh(q.x - it.x, q.z - it.z) < 40); if (!c) cl.push({ x: it.x, z: it.z, n: it.n || '', key: Math.round(it.x) + ',' + Math.round(it.z) }); else if (!c.n && it.n) c.n = it.n; }
  const fseg = []; for (const f of env.S.fences || []) { if (f.k !== 'w' && f.k !== 'f' && f.k !== 'r') continue; const q = f.p; if (!q) continue; for (let i = 0; i + 3 < q.length; i += 2) fseg.push(q[i], q[i + 1], q[i + 2], q[i + 3]); }
  const nearFence = (x, z, d) => { for (let i = 0; i < fseg.length; i += 4) { const ax = fseg[i], az = fseg[i + 1], dx = fseg[i + 2] - ax, dz = fseg[i + 3] - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); if (hh(x - ax - dx * t, z - az - dz * t) < d) return true; } return false; };
  const out = new MB(); let placed = 0;
  const main = r => r.k !== 'service' && !r.br && !r.tn && r.k !== 'motorway' && r.k !== 'motorway_link' && r.k !== 'trunk';
  const edgeOf = (x, z) => { const nr = env.nearRoad(x, z, 30, main); return nr ? nr.d - (nr.road.w || 6) / 2 : 99; };
  for (const c of cl) {
    if (over()) yield;
    if (hh(c.x - 4067, c.z - 3141) < 40 || !env.inBounds(c.x, c.z)) continue;
    const seed = c.x * 0.113 + c.z * 0.071, ov = OVERRIDE[c.key] || {};
    const ref0 = env.nearRoad(c.x, c.z, 70, main) || env.nearRoad(c.x, c.z, 70);
    if (!ref0) continue;
    // the nearest road, and for a corner site the other road that crosses it
    const refs = [ref0], ref2 = main(ref0.road) && env.nearRoad(c.x, c.z, 40, r => main(r) && r !== ref0.road);
    if (ref2 && Math.abs(ref2.tx * ref0.tx + ref2.tz * ref0.tz) < 0.8) refs.push(ref2);
    const I0 = ov.I || (hash(seed, 1.3) < 0.5 ? 2 : hash(seed, 1.7) < 0.7 ? 3 : 4), L0 = ov.L || 15 + Math.floor(hash(seed, 2.1) * 13), H = 4.9 + hash(seed, 3.1) * 0.5;
    const sc = SCHEMES[BRAND_SCHEME(c.n) ?? Math.floor(hash(seed, 4.1) * SCHEMES.length)];
    let ok = null;
    for (const ref of refs) {
    const hw = (ref.road.w || 6) / 2, isMain = main(ref.road);
    // n: from the road to the station, exactly across it
    // (the road's direction over 28 m, not of the one segment under the point: bends and junctions)
    let tx = ref.tx, tz = ref.tz; const pa = env.nearRoad(ref.px + tx * 14, ref.pz + tz * 14, 6, r => r === ref.road), pb = env.nearRoad(ref.px - tx * 14, ref.pz - tz * 14, 6, r => r === ref.road);
    if (pa && pb) { const dx = pa.px - pb.px, dz = pa.pz - pb.pz, dl = hh(dx, dz); if (dl > 10) { tx = dx / dl; tz = dz / dl; } }
    let nx = -tz, nz = tx; if (nx * (c.x - ref.px) + nz * (c.z - ref.pz) < 0) { nx = -nx; nz = -nz; }
    const e0 = isMain ? Math.max(0, ref.d - hw) : 0;
    const sN = nx, cN = nz;   // local (lx, lz) -> world: x = cx + lx cN + lz sN, z = cz - lx sN + lz cN (so +lz = n, +lx along the road)
    // the kit's size first, then smaller ones where a building or a wall is in the way
    for (const [fl, fi] of ov.L ? [[1, I0]] : [[1, I0], [0.8, I0], [0.65, Math.min(I0, 2)], [0.5, 2]]) {
      const I = fi, L = Math.max(11, Math.round(L0 * fl)), D = ov.D || I * 4.1 + 0.8, qmin = 6.3 + D / 2;   // pumps stand 6 m clear of the road's edge
      for (const dq of [0, 3, 6, 9]) {
        for (const dt of [0, 7, -7, 14, -14]) {
          let q = Math.max(e0, qmin) + dq;   // centre: q from the road's edge, outward
          if (!isMain) q = dq * 0.5;
          const cxw0 = isMain ? ref.px + nx * (hw + q) : c.x, czw0 = isMain ? ref.pz + nz * (hw + q) : c.z;
          const cxw = cxw0 + dt * cN, czw = czw0 - dt * sN;
          const W = (lx, lz) => [cxw + lx * cN + lz * sN, czw - lx * sN + lz * cN];
          const pts = []; for (const lx of [-L / 2 - 1, -L / 4, 0, L / 4, L / 2 + 1]) for (const lz of [-D / 2 - 3, -D / 2, 0, D / 2 + 1]) pts.push([lx, lz]);
          let good = true, g0 = 1e9, g1 = -1e9;
          for (const [lx, lz] of pts) {
            const [wx, wz] = W(lx, lz);
            // (the kerb row, 3 m ahead of the pumps, only has to be clear of buildings and walls; the back row only off the carriageway; the pumps' own rows 5.8 m from a road's edge)
            if (env.inB(wx, wz) || env.nearWall(wx, wz, 1.2) || nearFence(wx, wz, 1.0) || (lz > -D / 2 - 1 && env.occHit(wx, wz, 1.5)) || edgeOf(wx, wz) < (lz > D / 2 || lz < -D / 2 - 1 ? 1.5 : 5.8)) { good = false; break; }
            const g = env.gy(wx, wz); g0 = Math.min(g0, g); g1 = Math.max(g1, g);
          }
          if (!good || g1 - g0 > 0.9 || g0 < 0.4) continue;
          // the kiosk behind, unless a building is mapped there already
          const kw = 6 + Math.floor(hash(seed, 5.1) * 4), kd = 4 + Math.floor(hash(seed, 5.7) * 2), kx = (hash(seed, 6.1) - 0.5) * (L - kw - 2), kz = D / 2 + 2.6 + kd / 2;
          let kiosk = true;
          for (const [lx, lz] of [[kx - kw / 2, kz - kd / 2], [kx + kw / 2, kz - kd / 2], [kx - kw / 2, kz + kd / 2], [kx + kw / 2, kz + kd / 2], [kx, kz]]) { const [wx, wz] = W(lx, lz); if (env.inB(wx, wz) || env.nearWall(wx, wz, 1.2) || env.occHit(wx, wz, 1.0) || edgeOf(wx, wz) < 2) kiosk = false; }
          for (const lz of [D / 2 + 4, D / 2 + 8, D / 2 + 12]) for (const lx of [-L / 3, 0, L / 3]) { const [wx, wz] = W(lx, lz); if (env.inB(wx, wz)) kiosk = false; }
          ok = { cxw, czw, W, kiosk, kw, kd, kx, kz, q, L, D, I, isMain, sN, cN, ref }; break;
        }
        if (ok) break;
      }
      if (ok) break;
    }
    if (ok) break;
    }
    if (!ok) continue;
    const { cxw, czw, W, kiosk, kw, kd, kx, kz, L, D, I, isMain, sN, cN } = ok, ncol = L > 21 ? 6 : 4, base = env.gy(cxw, czw), sub = new MB();
    station(sub, { L, D, I, H, band: sc[0], stripe: sc[1], kiosk, ks: { x: kx, z: kz, w: kw, d: kd, col: KIOSK[Math.floor(hash(seed, 7.1) * KIOSK.length)] }, ncol });
    // the totem at the kerb, beside the canopy's end, only where it stands clear
    const tx = (hash(seed, 8.1) < 0.5 ? -1 : 1) * (L / 2 + 1.5), tz = Math.max(isMain ? -ok.q + 3.4 : -D / 2 - 4, -D / 2 - 7), tw = W(tx, tz);
    if (env.inBounds(tw[0], tw[1]) && !env.inB(tw[0], tw[1]) && !env.nearWall(tw[0], tw[1], 0.8) && edgeOf(tw[0], tw[1]) > 2.4 && !env.occHit(tw[0], tw[1], 0.6)) totem(sub, tx, tz, sc[0], sc[1]);
    for (let i = 0; i < sub.p.length; i += 3) { const lx = sub.p[i], lz = sub.p[i + 2]; out.p.push(cxw + lx * cN + lz * sN, base + sub.p[i + 1], czw - lx * sN + lz * cN); }
    out.c.push(...sub.c);
    // a tarmac apron from the kerb to behind the canopy where it is clear and level
    const clear = (lz0, lz1, hx) => { let gm = -1e9, gn = 1e9; for (const lx of [-hx, 0, hx]) for (const lz of [lz0, (lz0 + lz1) / 2, lz1]) { const [wx, wz] = W(lx, lz); if (!env.inBounds(wx, wz) || env.inB(wx, wz)) return false; const g = env.gy(wx, wz); gm = Math.max(gm, g); gn = Math.min(gn, g); } return gm - gn < 0.35; };
    const back = D / 2 + 3.5; let ap = null;
    for (const [lz0, hx] of isMain ? [[-ok.q + 2.4, L / 2 + 5], [-D / 2 - 2.5, L / 2 + 3]] : [[-D / 2 - 2.5, L / 2 + 3]]) if (clear(lz0, back, hx)) { ap = [lz0, hx]; break; }
    if (ap) { const q4 = [[-ap[1], ap[0]], [ap[1], ap[0]], [ap[1], back], [-ap[1], back]].map(([lx, lz]) => { const w = W(lx, lz); return [w[0], base + 0.045, w[1]]; }); out.quad(TARMAC, q4[0], q4[3], q4[2], q4[1], 1); }
    // other props keep off the canopy and the kiosk
    for (let lx = -L / 2; lx <= L / 2 + 0.1; lx += 4.5) for (const lz of [-D / 2, 0, D / 2]) { const w = W(lx, lz); env.occAdd(w[0], w[1], 3); }
    if (kiosk) { const w = W(kx, kz); env.occAdd(w[0], w[1], kw / 2 + 1); }
    placed++;
  }
  if (!out.p.length) return null;
  return { geo: out.geo(), n: placed };
}

export function fuelMeshes(set, parent, mat) {
  const g = set.geo; g.computeBoundingSphere();
  const m = new THREE.Mesh(g, mat); m.name = 'prop_fuel'; m.matrixAutoUpdate = false; m.castShadow = true; m.receiveShadow = true; m.boundingSphere = g.boundingSphere;
  m.userData.kind = 'fuel'; m.userData.maxd = FUEL_FAR; m.userData.shadowd = 60; parent.add(m);
  return { meshes: [m], geos: [g], tris: g.attributes.position.count / 3 };
}
