import { crispiMedian, medianFaces } from './urban-cut.js';
// Bridges, viaducts and tunnels of the world tiles (records `structs` of tools/structures.py, written into every tile they touch).
//
// What it does, per structure (one copy per id, however many tiles hold it):
//   * registers, as soon as a tile's data is parsed (registerStructs, called by src/city/world.js): the deck or tunnel floor as a "level"
//     (levelY: a second ground the car can stand on above the terrain), the terrain trench under a bridge and the cutting at tunnel mouths
//     (carve, applied inside hooks.ground so the terrain mesh, streets, props and the car all agree), and the parapet and tunnel walls
//     in the wall grid (tagged with their height level, so a car under a deck is not stopped by the parapet above it);
//   * builds the meshes while a tile is at full detail (onTileFull / onTileDrop): deck slab, asphalt, pavements, parapets, piers and
//     abutments, the river with its bed, and tunnel walls, ceiling and floor.
// Deck heights are linear between the ground heights at the two ends baked by tools/structures.py (y0, y1), so they do not depend on which
// tiles happen to be loaded. A flyover (ov) climbs RISE m between its ends and ramps; a bridge over water or a valley stays level and the
// terrain below is cut down to the river bed (dep metres under the deck, from the TINITALY DEM).
//
// The one place that has to know about levels besides this file is the sphere driving model (src/player/vehicle-sphere.js): it asks
// hooks.level(x, z, yRef) for the surface the ball stands on. Everything else keeps reading groundY (the terrain), which is what
// props, streets and pedestrians want; the car's height above the terrain simply grows by the deck height (car.lift, car.deck).
//
// Secret spot: LANDMARK_ZONES. Falling off the Ponte Corleone (Viale Regione Siciliana over the Oreto, next to Baby Luna) fires
// window event 'pd-landmark' with { id: 'baby-luna-jump', x, z, fall } once per fall, and calls the listeners of onLandmarkEvent().
import { paintMotorwayDeck } from './a19.js';
import { finishTunnel, linedBore } from './tunnel-finish.js';
import { sliceOver } from '../core/slice.js';
import * as THREE from 'three';
import { Buf, hooks } from '../core/core.js';
import { TEX } from './streets.js';
import { altofonteCrossings } from './altofonte.js';
import { riverStrip } from './river-strip.js';
import { concreteMaterial } from '../walls/wall-tex.js';
import { RED_FOOT, footRed } from './foot-red.js';

export const LANDMARK_ZONES = [
  // OSM ways 81030481 and 81030484 (Viale Regione Siciliana Sud Est, bridge=yes, layer 1), 40 to 50 m from the bar Baby Luna (way 81030476).
  // A fall counts when the car leaves the deck over the parapet (vaulting it at speed, see `jump`) and drops at least `minFall` metres.
  { id: 'baby-luna-jump', structs: ['b81030481', 'b81030484'], minFall: 4, jump: true, label: 'Bbajeccati rû baby luna' },
];
const listeners = new Set();
export const onLandmarkEvent = fn => { listeners.add(fn); return () => listeners.delete(fn); };

const RIVER_DIG = 0.9;                 // metres the river channel is cut under the floor of the valley
const RISE = 5.4, RAMP = 28;           // flyovers: clearance above the road below, and the length of each ramp
const DIP = 2.7, DIP_FLAT = 6, DIP_RAMP = 42;   // a road that passes under a flyover (rec.ud, its line and ground, from the bake) sinks DIP m, level for DIP_FLAT m beyond the deck's edge and back to the ground over DIP_RAMP m: the deck then climbs RISE - DIP, not RISE
const END_OPEN = 12, END_OPEN_RISE = 1.0;   // flyover ends: no parapet collider within END_OPEN m of an end until the deck stands END_OPEN_RISE m above its starting line
const PLATEAU = 9, RAMP_LOCAL = 36;    // a long flyover (rec.oc, the metres along it where roads pass under it) is lifted only this far from each crossing, then falls back over RAMP_LOCAL m to follow the ground
const CLEAR_IN = 12;                   // a long viaduct's clearance over the ground (0.4 m) eases in over this many metres from each end
const SLAB = 0.9, KERB = 0.15, PARAPET_H = 1.0, SIDEWALK = 1.2, PARAPET_W = 0.5;
const CELL = 24;
const hh = (a, b) => Math.hypot(a, b);   // (the point tests below, which run for every wall piece of every bridge and cutting against every segment, take the square root themselves: Math.hypot costs several times as much)

// ---------- registry ----------
let walls = null, rawGround = null, inTiles = () => true;
const S = new Map();                   // id -> structure state
const byTile = new Map();              // tile key -> Set of ids
const hits = m => { m.hit = new Uint16Array(4096); return m; }, hk = (ix, iz) => (ix & 63) | ((iz & 63) << 6);   // per grid, how many filled cells fall on each of 4096 slots: carve() is asked thousands of times a frame, nearly always far from any trench, and a zero here answers without the map
const levelGrid = hits(new Map()), chanGrid = hits(new Map());
const ck = (ix, iz) => ix * 100003 + iz;
function gridAdd(grid, x0, z0, x1, z1, item) {
  for (let ix = Math.floor(Math.min(x0, x1) / CELL); ix <= Math.floor(Math.max(x0, x1) / CELL); ix++)
    for (let iz = Math.floor(Math.min(z0, z1) / CELL); iz <= Math.floor(Math.max(z0, z1) / CELL); iz++) { const k = ck(ix, iz); let a = grid.get(k); if (!a) { grid.set(k, a = []); a.h = hk(ix, iz); grid.hit[a.h]++; } a.push(item); }
}
function gridDel(grid, id) {
  for (const [k, a] of grid) { let w = 0; for (let i = 0; i < a.length; i++) if (a[i].id !== id) a[w++] = a[i]; if (w) a.length = w; else { grid.delete(k); grid.hit[a.h]--; } }
}

// inTiles(x, z): is there a world tile at (x, z)? Beyond the tiles the ground is the coarse far grid and the hills drawn over it, which no structure follows: the
// pieces of a structure built there stood in the air or sank into the hillside (the tunnel t71512408 at 480 m runs out of the tiles at z 8000, and its far
// mouth's portal stood alone on the slope). A deck with a vertex out there is not built, nor are the pieces of a tunnel out there, and a tunnel's cutting is not
// cut out of the ground there (its walls would not be drawn, and the next tile's terrain had a hole where a cutting just beyond its edge reached into it).
let exactGround = () => undefined;   // the ground of a tile that has streamed in, undefined elsewhere (src/city/world.js)
export function initStructs({ wallGrid, ground, hasTile, exact }) { walls = wallGrid; rawGround = ground; if (hasTile) inTiles = hasTile; if (exact) exactGround = exact; }

// y along the centreline (vertex k, cumulative length s)
function profile(st) {
  const r = st.rec, n = r.p.length / 2, cum = new Float32Array(n), ys = new Float32Array(n);
  for (let k = 1; k < n; k++) cum[k] = cum[k - 1] + hh(r.p[2 * k] - r.p[2 * k - 2], r.p[2 * k + 1] - r.p[2 * k - 1]);
  const L = cum[n - 1] || 1, y0 = r.y0, y1 = r.y1;
  for (let k = 0; k < n; k++) {
    const s = cum[k];
    let y = y0 + (y1 - y0) * s / L;
    if (r.k === 'b' && r.pr) y += prAt(r.pr, s, L);   // the baked rise (tools/bridge_profiles.py): ramps at a road's grade, joined decks at one height, a level deck over a trench
    else if (r.k === 'b' && r.ov) {
      const q = Math.min(1, s / Math.min(RAMP, L / 2), (L - s) / Math.min(RAMP, L / 2));   // ramps at both ends (the whole of a short bridge is ramp)
      let rise = q * q * (3 - 2 * q);
      if (r.oc && r.oc.length) {   // the roads below are known: lift only around them (the interchange ramps of Isola delle Femmine were slabs 5 m above the field for 190 m)
        let b = 0; for (const c of r.oc) b = Math.max(b, Math.min(1, Math.max(0, 1 - (Math.abs(s - c) - PLATEAU) / RAMP_LOCAL)));
        rise = Math.min(rise, b * b * (3 - 2 * b));
      }
      y += (r.ud && r.oc && r.ud.length === r.oc.length ? RISE - DIP : RISE) * rise;
    }
    ys[k] = y;
  }
  st.cum = cum; st.ys = ys; st.L = L;
  return st;
}
const PR_STEP = 6;   // rec.pr: a value every PR_STEP m of the deck's length, and at its end (tools/bridge_profiles.py)
function prAt(pr, s, L) {
  const m = pr.length - 1, u = Math.max(0, Math.min(L, s)), k = Math.min(m - 1, Math.floor(u / PR_STEP));
  if (m < 1) return pr[0] || 0;
  const a = k * PR_STEP, b = k + 1 === m ? L : (k + 1) * PR_STEP;
  return pr[k] + (pr[k + 1] - pr[k]) * Math.max(0, Math.min(1, (u - a) / ((b - a) || 1)));
}
const yAt = (st, s) => { // linear along the polyline
  const cum = st.cum, n = cum.length; let k = 1; while (k < n - 1 && cum[k] < s) k++;
  const t = Math.max(0, Math.min(1, (s - cum[k - 1]) / ((cum[k] - cum[k - 1]) || 1))); return st.ys[k - 1] + (st.ys[k] - st.ys[k - 1]) * t;
};

// tunnel floor: level between the portals where the ground above is a hill, dipping where the ground is flat (an underpass), see floorOf
const TUN_H = 5.2, TUN_ROOF = 0.8, TUN_SLOPE = 0.1, TUN_COVER = TUN_H + 0.6;   // ceiling height, roof thickness of a flat underpass, steepest ramp, ground-over-floor that counts as covered
const XC_ALONG = 1.5, XC_MARGIN = 0.5;   // a road over a tunnel (rec.xc): the floor is kept TUN_COVER + XC_MARGIN under its ground (rec.xg) across its width plus XC_ALONG each side

// The roads that cross over a tunnel at ground level (rec.xc, and the lowest ground round each, rec.xg, from the bake). Where the floor is not deep enough under
// one of them, the cutting of the tunnel's mouth takes that road's ground away: a short underpass dips only in its middle, so a road crossing it off centre
// stood over a 5 to 7 m trench (the Viale Regione Siciliana over Via Emily Balch, x -1300, z 3016, and the motorways over the short underpasses of Via De
// Gasperi or Viale Leone). The floor goes down to TUN_COVER + XC_MARGIN under each such road, level across it, climbing back at TUN_SLOPE; where that leaves
// it lower than a mouth, the ramp down to it is on the road outside (rec.ap), as in a real underpass (OSM's tunnel way is the covered part): st.ramp.
function tunnelDip(st) {   // floor: portal grades, plus a dip where the terrain above is not a hill
  const r = st.rec, p = r.p, n = p.length / 2;
  let minG = 1e9;
  if (r.pg) {   // the baked ground along the tunnel: the same whichever tiles have loaded
    // Not over the climb at either end where the ground rises steadily from the mouth until it covers the floor: under a hill that climb is the open cutting,
    // and counted as the lowest ground it sank every hill tunnel 6 m or more under the grade between its mouths (7 to 13 m in eight tunnels, 6.9 m in
    // the Galleria Sferracavallo). A flat underpass never gets that cover, so it still dips under the lowest of all its ground.
    const g = r.pg, m = g.length, grade = k => r.y0 + (r.y1 - r.y0) * k / ((m - 1) || 1), over = k => g[k] - grade(k) >= TUN_COVER + 0.5;
    let i0 = 0, i1 = m - 1;
    while (i0 < m - 1 && !over(i0) && g[i0 + 1] >= g[i0] - 0.1) i0++;
    while (i1 > 0 && !over(i1) && g[i1 - 1] >= g[i1] - 0.1) i1--;
    if (over(i0) && over(i1) && i0 <= i1) {   // a hill: the floor follows the grade, down only where the ground in between does not cover it
      let need = 0; for (let k = i0; k <= i1; k++) need = Math.max(need, grade(k) + TUN_COVER + 0.5 - g[k]);
      minG = (r.y0 + r.y1) / 2 + TUN_COVER + 0.5 - need;
    } else for (const v of g) minG = Math.min(minG, v);
  } else for (let k = 0; k < n; k++) { const g = rawGround(p[2 * k], p[2 * k + 1]); if (g !== undefined) minG = Math.min(minG, g); }   // undefined: that tile has no ground yet
  const base = (r.y0 + r.y1) / 2;
  // (not for a tunnel that climbs a bank steeper than 12 %, under roads that cross it: underRoads keeps it under those and ramps out of the upper mouth, and the dip on top of
  // that made a pit with a 65 % wall in the 50 m of Viale Leone)
  const steep = r.xc && r.xc.length && Math.abs(r.y1 - r.y0) > 0.12 * st.L;
  const dip = steep ? 0 : Math.min(14, Math.max(0, base - (minG - TUN_COVER - 0.5)));   // a flat underpass: the floor sits so that the ground over it is a roof everywhere; a hill covers a level road by itself
  st.dip = dip; const R = dip > 0 ? Math.min(st.L / 2, dip / TUN_SLOPE) : 0; st.R = R;
  for (let k = 0; k < n; k++) { const s = st.cum[k], q = R > 0 ? Math.min(1, s / R, (st.L - s) / R) : 1; st.ys[k] -= dip * Math.max(0, q); }
}
// the first o metres of a line (vertices every 4 m at most, without its first point), and the rest of it from there
function cutLine(f, o) {
  const head = [], rest = []; let acc = 0, k = 2;
  for (; k < f.length; k += 2) {
    const ax = f[k - 2], az = f[k - 1], l = hh(f[k] - ax, f[k + 1] - az);
    if (acc + l >= o) { const t = (o - acc) / (l || 1), x = ax + (f[k] - ax) * t, z = az + (f[k + 1] - az) * t; head.push(...densify([ax, az, x, z], 4).slice(2)); rest.push(x, z, ...f.slice(k)); break; }
    head.push(...densify([ax, az, f[k], f[k + 1]], 4).slice(2)); acc += l;
  }
  if (!rest.length) rest.push(f[f.length - 2], f[f.length - 1], f[f.length - 2] + 1e-3, f[f.length - 1]);
  return [head, rest];
}
function underRoads(st) {
  const r = st.rec, x0 = r.__x0 || 0;   // (__x0: metres a previous registration of this record carried its start on by)
  const need = r.xc.map(([s, w], i) => [s + x0, w / 2 + XC_ALONG, r.xg[i] - TUN_COVER - XC_MARGIN]);   // [metres along, half width, the highest floor that leaves that road its ground]
  const B = s => { let b = Infinity; for (const [c, hc, y] of need) b = Math.min(b, y + TUN_SLOPE * Math.max(0, Math.abs(s - c) - hc)); return b; };
  // a road wider than the tunnel way reaches past a mouth that has to go down (the motorway over Via De Gasperi, 14 m wide 5 m from the mouth): carry the
  // tunnel on under it along the road out of that mouth, or the ramp outside would cut the edge of that road
  if (!r.__ap) {
    const L = st.L, o0 = B(0) < r.y0 - 0.05 ? Math.max(0, ...need.map(([c, hc]) => hc + 1 - c)) : 0, o1 = B(L) < r.y1 - 0.05 ? Math.max(0, ...need.map(([c, hc]) => c + hc + 1 - L)) : 0;
    r.__ap = r.ap.slice(); r.__x0 = 0; r.__x1 = 0;
    if (o0 > 0) { const [h, rest] = cutLine(r.ap[0], o0), pre = []; for (let k = h.length - 2; k >= 0; k -= 2) pre.push(h[k], h[k + 1]); r.p = pre.concat(r.p); r.__ap[0] = rest; r.__x0 = o0; for (const q of need) q[0] += o0; }
    if (o1 > 0) { const [h, rest] = cutLine(r.ap[1], o1); r.p = r.p.concat(h); r.__ap[1] = rest; r.__x1 = o1; }
    if (o0 > 0 || o1 > 0) { profile(st); tunnelDip(st); }
  }
  const n = st.ys.length;
  for (let k = 0; k < n; k++) st.ys[k] = Math.min(st.ys[k], B(st.cum[k]));
  const long = f => { let l = 0; for (let k = 2; k < f.length; k += 2) l += hh(f[k] - f[k - 2], f[k + 1] - f[k - 1]); return l > 2; };   // (a road out that is no road: the mouth of the next tunnel)
  st.ramp = [st.ys[0] < (r.gy0 === undefined ? r.y0 : r.gy0) - 0.05 && long(r.__ap[0]) ? st.ys[0] : null, st.ys[n - 1] < (r.gy1 === undefined ? r.y1 : r.gy1) - 0.05 && long(r.__ap[1]) ? st.ys[n - 1] : null];   // the floor at a mouth that is below the ground there
}

// ---------- the open cutting of a tunnel: retaining walls and portals ----------
// A tunnel is one path for this: the road out of its start mouth where that is a ramp (st.ramp, reversed), the tunnel line, the ramp out of its end mouth.
// Every vertex has a floor (st.ys; a ramp climbs at TUN_SLOPE from the floor at its mouth) and the ground over it from the bake (rec.pg along the tunnel,
// rec.ag along the roads out), so the same cutting comes out whichever tiles have loaded. A stretch of the tunnel line with less than TUN_COVER of ground over
// its floor, and every ramp below the ground, is an open cutting; the rest of the tunnel line is covered, and a portal stands where one meets the other.
// The cutting is walled: within its walls (CUT_T thick, their inner face on the line of the tunnel's lining) the ground is the floor (carve), outside them it is
// the ground as it is. On a 2.5 m terrain grid that step was a band of tilted triangles from the floor to the top, over the tunnel's mouth as well; now the
// terrain mesh is cut along the walls (cutPieces, src/city/world.js) and so are the street layers (src/roads/streets.js), and buildTunnel draws the walls, the floor of
// the ramps and a concrete headwall over every portal.
const PG_STEP = 4;                     // rec.pg: a sample every PG_STEP m of the tunnel's baked line (tools/structures.py)
const CUT_SIDE = 1.3;                  // a road in a trench under a bridge: this much beside its carriageway to the wall
const CUT_T = 0.5, CUT_PAR = 1.0;      // retaining wall thickness; parapet over the ground at the top of a deep cutting (a shallow one gets less)
const cutGrid = hits(new Map());
const lin = (xs, ys, s) => {   // piecewise linear, held at the ends
  const n = xs.length; if (!n) return undefined; if (s <= xs[0]) return ys[0]; if (s >= xs[n - 1]) return ys[n - 1];
  let a = 0, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (xs[m] <= s) a = m; else b = m; }
  return ys[a] + (ys[b] - ys[a]) * (s - xs[a]) / ((xs[b] - xs[a]) || 1);
};
const cumOf = f => { const c = [0]; for (let k = 2; k < f.length; k += 2) c.push(c[c.length - 1] + hh(f[k] - f[k - 2], f[k + 1] - f[k - 1])); return c; };
const parOf = d => Math.max(0.15, Math.min(CUT_PAR, d * 0.4));   // the parapet over the top of a wall d m high
function cutPath(st) {
  const r = st.rec, p = r.p, n = p.length / 2, x0 = r.__x0 || 0, L0 = st.L - x0 - (r.__x1 || 0);
  const pg = r.pg, pgS = pg ? pg.map((_, k) => Math.min(k * PG_STEP, L0)) : null;
  const ag = e => r.ap && r.ap[e] && r.ag && r.ag[e] ? [cumOf(r.ap[e]), r.ag[e]] : null, A = [ag(0), ag(1)];
  const raw = (x, z, f) => { const g = rawGround(x, z); return g === undefined ? f + TUN_COVER : g; };   // (no bake data: the ground as loaded, covered where there is none yet)
  const G = (s, x, z, f) => {   // the ground at metres s along the tunnel line
    const u = s - x0;
    if (u < 0 && A[0]) return lin(A[0][0], A[0][1], -u);
    if (u > L0 && A[1]) return lin(A[1][0], A[1][1], u - L0);
    return pg ? lin(pgS, pg, u) : raw(x, z, f);
  };
  const P = [];
  const ramp = e => {   // the vertices of the ramp out of mouth e, from the mouth outward
    const y = st.ramp ? st.ramp[e] : null; if (y === null || y === undefined) return [];
    const f = densify(r.__ap[e], 4), c = cumOf(f), o = e ? r.__x1 || 0 : x0, out = [];
    for (let k = 1; k < c.length; k++) { const x = f[2 * k], z = f[2 * k + 1], fl = y + TUN_SLOPE * c[k]; out.push({ x, z, f: fl, g: A[e] ? lin(A[e][0], A[e][1], c[k] + o) : raw(x, z, fl), t: 0 }); }
    return out;
  };
  P.push(...ramp(0).reverse());
  for (let k = 0; k < n; k++) P.push({ x: p[2 * k], z: p[2 * k + 1], f: st.ys[k], g: G(st.cum[k], p[2 * k], p[2 * k + 1], st.ys[k]), t: 1 });
  P.push(...ramp(1));
  return cutGeom(P, r.id, r.id, r.w / 2 - 0.3, st);
}
// A walled cutting along the path P ([{ x, z, f: floor, g: ground, t: 1 on a tunnel's own line }]): the tunnels' mouths and ramps, and (cid = the bridge's id + a number) the
// trench of a road that passes under a level bridge (rec.ud[].d, rec.uc, tools/bridge_profiles.py).
function cutGeom(P, id, cid, hw, st) {
  // the points where the depth of the floor under the ground crosses TUN_COVER (a portal) or 0 (where a cutting runs out)
  const Q = [P[0]];
  for (let k = 1; k < P.length; k++) {
    const a = P[k - 1], b = P[k], da = a.g - a.f, db = b.g - b.f, ts = [];
    if (a.t && b.t && (da - TUN_COVER) * (db - TUN_COVER) < 0) ts.push((TUN_COVER - da) / (db - da));
    if (da * db < 0) ts.push(-da / (db - da));
    ts.sort((u, v) => u - v);
    for (const t of ts) if (t > 0.01 && t < 0.99) Q.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, f: a.f + (b.f - a.f) * t, g: a.g + (b.g - a.g) * t, t: a.t && b.t ? 1 : 0 });
    Q.push(b);
  }
  const m = Q.length; if (m < 2) return null;
  for (let k = 0; k < m; k++) {   // mitred left normal, metres along
    const a = Q[Math.max(0, k - 1)], b = Q[Math.min(m - 1, k + 1)], l = hh(b.x - a.x, b.z - a.z) || 1;
    Q[k].nx = -(b.z - a.z) / l; Q[k].nz = (b.x - a.x) / l; Q[k].s = k ? Q[k - 1].s + hh(Q[k].x - Q[k - 1].x, Q[k].z - Q[k - 1].z) : 0;
  }
  // per segment: 2 covered (inside the tunnel, the ground a roof over it), 1 open cutting, 0 at the ground (nothing to cut)
  const seg = new Uint8Array(m - 1);
  for (let k = 0; k + 1 < m; k++) {
    const a = Q[k], b = Q[k + 1], da = a.g - a.f, db = b.g - b.f;
    seg[k] = a.t && b.t && Math.min(da, db) >= TUN_COVER - 1e-3 ? 2 : Math.max(da, db) > 0.02 && Math.min(da, db) > -1e-3 ? 1 : 0;
  }
  const W = hw + CUT_T, quads = [];
  for (let k = 0; k + 1 < m; k++) {
    if (seg[k] !== 1) continue;
    const a = Q[k], b = Q[k + 1];
    let c = [a.x + a.nx * W, a.z + a.nz * W, b.x + b.nx * W, b.z + b.nz * W, b.x - b.nx * W, b.z - b.nz * W, a.x - a.nx * W, a.z - a.nz * W];
    let ar = 0; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; ar += c[2 * i] * c[2 * j + 1] - c[2 * j] * c[2 * i + 1]; }
    if (ar < 0) c = [c[6], c[7], c[4], c[5], c[2], c[3], c[0], c[1]];   // counter-clockwise (x right, z down the screen of the formula)
    const pl = [];   // inside: nx * x + nz * z <= d for each edge
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, ex = c[2 * j] - c[2 * i], ez = c[2 * j + 1] - c[2 * i + 1], l = hh(ex, ez) || 1, nx = ez / l, nz = -ex / l; pl.push(nx, nz, nx * c[2 * i] + nz * c[2 * i + 1]); }
    const xs = [c[0], c[2], c[4], c[6]], zs = [c[1], c[3], c[5], c[7]];
    quads.push({ id, cid, st, k, ax: a.x, az: a.z, dx: b.x - a.x, dz: b.z - a.z, l2: (b.x - a.x) ** 2 + (b.z - a.z) ** 2 || 1, fa: a.f, fb: b.f, hw, c, pl,
      bx0: Math.min(...xs), bz0: Math.min(...zs), bx1: Math.max(...xs), bz1: Math.max(...zs) });
  }
  return { Q, seg, hw, W, quads, cid };
}
// A walled embankment along the line of rec.fl (tools/bridge_profiles.py): the ramp of a flyover on the road at its end, or of a road that joins that ramp. Within its
// walls the ground is the ramp (carve lifts it), outside them it is the ground as it is; the terrain mesh and the street layers are cut along the walls like a cutting's.
function fillGeom(f, id, cid, st) {
  const n = f.p.length / 2, Q = [];
  for (let k = 0; k < n; k++) Q.push({ x: f.p[2 * k], z: f.p[2 * k + 1], g: f.g[k], r: f.r[k], f: f.g[k] + f.r[k] });
  for (let k = 0; k < n; k++) {
    const a = Q[Math.max(0, k - 1)], b = Q[Math.min(n - 1, k + 1)], l = hh(b.x - a.x, b.z - a.z) || 1;
    Q[k].nx = -(b.z - a.z) / l; Q[k].nz = (b.x - a.x) / l; Q[k].s = k ? Q[k - 1].s + hh(Q[k].x - Q[k - 1].x, Q[k].z - Q[k - 1].z) : 0;
  }
  const hw = f.w / 2, quads = [], seg = new Uint8Array(Math.max(0, n - 1));
  for (let k = 0; k + 1 < n; k++) {
    const a = Q[k], b = Q[k + 1];
    if (Math.max(a.r, b.r) < 0.03 || hh(b.x - a.x, b.z - a.z) < 0.05) continue;
    seg[k] = 1;
    let c = [a.x + a.nx * hw, a.z + a.nz * hw, b.x + b.nx * hw, b.z + b.nz * hw, b.x - b.nx * hw, b.z - b.nz * hw, a.x - a.nx * hw, a.z - a.nz * hw];
    let ar = 0; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; ar += c[2 * i] * c[2 * j + 1] - c[2 * j] * c[2 * i + 1]; }
    if (ar < 0) c = [c[6], c[7], c[4], c[5], c[2], c[3], c[0], c[1]];
    const pl = [];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4, ex = c[2 * j] - c[2 * i], ez = c[2 * j + 1] - c[2 * i + 1], l = hh(ex, ez) || 1, nx = ez / l, nz = -ex / l; pl.push(nx, nz, nx * c[2 * i] + nz * c[2 * i + 1]); }
    const xs = [c[0], c[2], c[4], c[6]], zs = [c[1], c[3], c[5], c[7]];
    quads.push({ id, cid, st, k, fill: true, ax: a.x, az: a.z, dx: b.x - a.x, dz: b.z - a.z, l2: (b.x - a.x) ** 2 + (b.z - a.z) ** 2 || 1, fa: a.f, fb: b.f, hw, c, pl,
      bx0: Math.min(...xs), bz0: Math.min(...zs), bx1: Math.max(...xs), bz1: Math.max(...zs) });
  }
  return { Q, seg, hw, quads, cid, e: f.e, w: f.w };
}
const inQuad = (q, x, z) => { const p = q.pl; return p[0] * x + p[1] * z <= p[2] + 1e-6 && p[3] * x + p[4] * z <= p[5] + 1e-6 && p[6] * x + p[7] * z <= p[8] + 1e-6 && p[9] * x + p[10] * z <= p[11] + 1e-6; };
const quadFloor = (q, x, z) => q.fa + (q.fb - q.fa) * Math.max(0, Math.min(1, ((x - q.ax) * q.dx + (z - q.az) * q.dz) / q.l2));
// is (x, z) on the floor of another tunnel's open cutting (the walls of two cuttings side by side, the carriageways of the Viale over Via Emily Balch, stand in each other's road)
function inOtherCut(cid, x, z, fill = false) {
  const a = cutGrid.get(ck(Math.floor(x / CELL), Math.floor(z / CELL))); if (!a) return false;
  for (const q of a) {
    if (q.cid === cid || !q.fill !== !fill || x < q.bx0 || x > q.bx1 || z < q.bz0 || z > q.bz1) continue;
    const t = ((x - q.ax) * q.dx + (z - q.az) * q.dz) / q.l2; if (t < 0 || t > 1) continue;
    if (hh(x - q.ax - q.dx * t, z - q.az - q.dz * t) < q.hw - 0.05) return true;
  }
  return false;
}
// is (x, z) on the road of a bridge or a footbridge where it is at the level of the ground: on the way to its deck (14 m past each end, 6 m for a footbridge) or on a deck less than
// 2.5 m over the ground? No fence stands there (src/walls/fences.js: the walls set beside a street were closed across the stairs of footbridges and the ends of decks)
export function inLane(x, z) {
  for (const st of S.values()) {
    const r = st.rec; if (r.k !== 'b') continue;
    const ext = r.f ? 6 : 14, p = r.p, n = p.length / 2, lim = r.w / 2 + 0.3;
    if (!st.bb) { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let k = 0; k < n; k++) { x0 = Math.min(x0, p[2 * k]); x1 = Math.max(x1, p[2 * k]); z0 = Math.min(z0, p[2 * k + 1]); z1 = Math.max(z1, p[2 * k + 1]); } st.bb = [x0 - ext - lim, z0 - ext - lim, x1 + ext + lim, z1 + ext + lim]; }
    if (x < st.bb[0] || x > st.bb[2] || z < st.bb[1] || z > st.bb[3]) continue;
    for (let k = 0; k + 1 < n; k++) {
      const ax = p[2 * k], az = p[2 * k + 1], dx = p[2 * k + 2] - ax, dz = p[2 * k + 3] - az, l = hh(dx, dz) || 1;
      const t = ((x - ax) * dx + (z - az) * dz) / l, lo = k === 0 ? -ext : 0, hi = k === n - 2 ? l + ext : l;
      if (t < lo || t > hi || Math.abs((x - ax) * dz - (z - az) * dx) / l >= lim) continue;
      if (t < 0 || t > l) return true;
      const g = rawGround(x, z), y = st.ys[k] + (st.ys[k + 1] - st.ys[k]) * t / l;
      if (g === undefined || y - g < 2.5) return true;
    }
  }
  return false;
}
// is (x, z) within the walls of an open cutting?
export function inCut(x, z) {
  const a = cutGrid.size ? cutGrid.get(ck(Math.floor(x / CELL), Math.floor(z / CELL))) : null; if (!a) return false;
  for (const q of a) if (x >= q.bx0 && x <= q.bx1 && z >= q.bz0 && z <= q.bz1 && inQuad(q, x, z)) return true;
  return false;
}
// any cutting within the box?
export function cutTouches(x0, z0, x1, z1) {
  if (!cutGrid.size) return false;
  for (let ix = Math.floor(x0 / CELL); ix <= Math.floor(x1 / CELL); ix++) for (let iz = Math.floor(z0 / CELL); iz <= Math.floor(z1 / CELL); iz++) {
    if (!cutGrid.hit[hk(ix, iz)]) continue;
    const a = cutGrid.get(ck(ix, iz)); if (a) for (const q of a) if (q.bx1 >= x0 && q.bx0 <= x1 && q.bz1 >= z0 && q.bz0 <= z1) return true;
  }
  return false;
}
// Split a convex polygon against one wall. Most walls leave the
// entire polygon on one side. Reuse it in that case. For a crossing,
// emit each intersection in both halves in the original winding order.
const outsideCut = [];
function splitCut(P, nx, nz, d, pieces) {
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < P.length; i += 2) {
    const s = nx * P[i] + nz * P[i + 1] - d;
    lo = Math.min(lo, s); hi = Math.max(hi, s);
  }
  if (hi < 0) return P;
  if (lo > 0) return outsideCut; // no remainder, caller keeps the original
  const inside = [], outside = [];
  let sa = nx * P[0] + nz * P[1] - d;
  for (let i = 0; i < P.length; i += 2) {
    const j = i + 2 === P.length ? 0 : i + 2;
    const ax = P[i], az = P[i + 1], bx = P[j], bz = P[j + 1];
    const sb = nx * bx + nz * bz - d;
    if (sa <= 0) inside.push(ax, az);
    if (sa >= 0) outside.push(ax, az);
    if ((sa < 0 && sb > 0) || (sa > 0 && sb < 0)) {
      const t = sa / (sa - sb), x = ax + (bx - ax) * t, z = az + (bz - az) * t;
      inside.push(x, z); outside.push(x, z);
    }
    sa = sb;
  }
  if (outside.length >= 6 && polyArea(outside) > 1e-4) pieces.push(outside);
  return inside;
}
const polyArea = P => { let a = 0; const n = P.length / 2; for (let i = 0; i < n; i++) { const j = (i + 1) % n; a += P[2 * i] * P[2 * j + 1] - P[2 * j] * P[2 * i + 1]; } return Math.abs(a) / 2; };
// A triangle of a ground-draped mesh, cut along the walls of every open cutting it crosses: null where it crosses none, else { out: polygons outside every
// cutting, in: polygons inside one } (convex, [x, z, ...], the triangle's winding). The terrain keeps `out` only; the street layers drape both.
export function cutPieces(ax, az, bx, bz, cx, cz) {
  if (!cutGrid.size) return null;
  const x0 = Math.min(ax, bx, cx), x1 = Math.max(ax, bx, cx), z0 = Math.min(az, bz, cz), z1 = Math.max(az, bz, cz);
  let qs = null;
  for (let ix = Math.floor(x0 / CELL); ix <= Math.floor(x1 / CELL); ix++) for (let iz = Math.floor(z0 / CELL); iz <= Math.floor(z1 / CELL); iz++) {
    if (!cutGrid.hit[hk(ix, iz)]) continue;
    const a = cutGrid.get(ck(ix, iz)); if (a) for (const q of a) if (q.bx1 >= x0 && q.bx0 <= x1 && q.bz1 >= z0 && q.bz0 <= z1) (qs || (qs = new Set())).add(q);
  }
  if (!qs) return null;
  let out = [[ax, az, bx, bz, cx, cz]], hit = false; const ins = [];
  for (const q of qs) {
    const next = [];
    for (const P of out) {
      const pieces = []; let rest = P;
      for (let i = 0; i < 4 && rest.length >= 6; i++) {
        rest = splitCut(rest, q.pl[3 * i], q.pl[3 * i + 1], q.pl[3 * i + 2], pieces);
      }
      if (rest.length >= 6 && polyArea(rest) > 1e-4) { next.push(...pieces); ins.push(rest); hit = true; }
      else next.push(P);   // (it does not reach into this one: kept whole)
    }
    out = next;
  }
  return hit ? { out, in: ins } : null;
}

function densify(p, step) {
  const out = [p[0], p[1]];
  for (let k = 2; k < p.length; k += 2) {
    const ax = p[k - 2], az = p[k - 1], bx = p[k], bz = p[k + 1], n = Math.max(1, Math.round(hh(bx - ax, bz - az) / step));
    for (let i = 1; i <= n; i++) out.push(ax + (bx - ax) * i / n, az + (bz - az) * i / n);
  }
  return out;
}

// A deck over a trench reaches from wall to wall. The mapped bridge is often shorter than the cutting is wide (two carriageways below, a skew crossing): between the end of
// the deck and the wall the ground is the trench floor, and a car or a walker coming onto the bridge dropped into that gap (Via Pitre over the Viale Regione; Piazza
// Tredici Vittime). The deck's line is carried on, straight, to 0.8 m past the last wall at each end; its heights go on at the deck's own grade.
function spanTrench(rec, list) {
  rec.xt = 1;
  const us = []; for (const o of list) if (o.md === 'T' && o.ud) for (const u of o.ud) if (u.d && Math.max(...u.d) > 0.3) us.push(u);
  if (!us.length) return;
  const inTrench = (x, z) => { for (const u of us) { const q = u.p, lim = u.w / 2 + CUT_SIDE + CUT_T + 0.3; for (let k = 0; k + 3 < q.length; k += 2) { if (Math.max(u.d[k / 2], u.d[k / 2 + 1]) <= 0.3) continue;
    const dx = q[k + 2] - q[k], dz = q[k + 3] - q[k + 1], t = Math.max(0, Math.min(1, ((x - q[k]) * dx + (z - q[k + 1]) * dz) / (dx * dx + dz * dz || 1))); if (hh(x - q[k] - dx * t, z - q[k + 1] - dz * t) < lim) return true; } } return false; };
  const p = rec.p, n = p.length; let L = 0; for (let k = 2; k < n; k += 2) L += hh(p[k] - p[k - 2], p[k + 1] - p[k - 1]);
  const grade = (rec.y1 - rec.y0) / (L || 1), out = p.slice();
  // (across the deck's whole width: a wall on the skew is passed on the centre line while one side of the lane is still over the trench. At Piazza Tredici Vittime the trench
  // reached 2 m into the lane past the deck's end, with nothing over it and no wall, and a lapa turning onto the bridge half a lane tight dropped 5 m into the Via Crispi underpass)
  const hw = (rec.w || 0) / 2, SIDE_MORE = 2.5, side = (x, z, dx, dz) => hw > 0 && (inTrench(x - dz * hw, z + dx * hw) || inTrench(x + dz * hw, z - dx * hw));
  // (no more than SIDE_MORE m past where the centre line leaves the trench: beside the deck's end of Via Strada Ferrata the road below turns and climbs along the deck's line,
  // a side stayed over it for 14 m and the longer deck's parapet stood across that road)
  const reach = (x, z, dx, dz) => { let e = 0; while (e < 24 && inTrench(x + dx * e, z + dz * e)) e += 0.5; if (!(e > 0 && e < 24)) return 0; const c = e; while (e < c + SIDE_MORE && side(x + dx * e, z + dz * e, dx, dz)) e += 0.5; return e + 0.8; };
  { const dx = p[n - 2] - p[n - 4], dz = p[n - 1] - p[n - 3], l = hh(dx, dz) || 1, e = reach(p[n - 2], p[n - 1], dx / l, dz / l); if (e) { out.push(p[n - 2] + dx / l * e, p[n - 1] + dz / l * e); rec.y1 += grade * e; } }
  { const dx = p[0] - p[2], dz = p[1] - p[3], l = hh(dx, dz) || 1, e = reach(p[0], p[1], dx / l, dz / l); if (e) { out.unshift(p[0] + dx / l * e, p[1] + dz / l * e); rec.y0 -= grade * e; } }
  rec.p = out;
}

// A tunnel's mouth on a ledge: the baked floor at the mouth is the ground there, and where the survey has a cliff the road outside lies metres lower 15 m on (Via Monte Ercta:
// 13 m in 16 m). No car climbs that. The mouth comes down to what a 12 % ramp from the road outside reaches; the cutting (cutPath) then opens the ledge.
function easeMouths(rec) {
  rec.xm = 1;
  for (const e of [0, 1]) {
    const ap = rec.ap && rec.ap[e], ag = rec.ag && rec.ag[e]; if (!ap || !ag || ag.length < 3) continue;
    let c = 0, best = Infinity;
    for (let k = 1; k < ag.length && 2 * k + 1 < ap.length; k++) { c += hh(ap[2 * k] - ap[2 * k - 2], ap[2 * k + 1] - ap[2 * k - 1]); if (c > 60) break; best = Math.min(best, ag[k] + 0.12 * c); }
    const y = e ? rec.y1 : rec.y0;
    if (best < y - 1) { if (e) { rec.gy1 = rec.y1; rec.y1 = best; } else { rec.gy0 = rec.y0; rec.y0 = best; } }   // (gy: the ground at the mouth, which the ramp outside is now cut through)
  }
}
// A road that passes under a bridge and then loops round to become the road ON it (a spiral): where it meets the bridge's own road, past the end of the deck, it is at street
// level, not in its trench. The bake ramps the trench the same both ways from the crossing and left it 4 m deep across the bridge's road (Via Strada Ferrata). The depth is held
// under what a 20 % climb from that joint allows.
function loopJoints(rec) {
  rec.xj = 1;
  const p = rec.p, n = p.length;
  const onRoad = (x, z) => { for (const [ax, az, bx, bz] of [[p[0], p[1], p[2], p[3]], [p[n - 2], p[n - 1], p[n - 4], p[n - 3]]]) { const dx = ax - bx, dz = az - bz, l = hh(dx, dz) || 1, t = ((x - ax) * dx + (z - az) * dz) / l;
    if (t > 2 && t < 40 && Math.abs((x - ax) * dz - (z - az) * dx) / l < 3.5) return true; } return false; };
  for (const u of rec.ud) {
    if (!u.d) continue;
    const m = u.d.length, cum = [0]; for (let k = 1; k < m; k++) cum.push(cum[k - 1] + hh(u.p[2 * k] - u.p[2 * k - 2], u.p[2 * k + 1] - u.p[2 * k - 1]));
    for (let j = 0; j < m; j++) if (u.d[j] > 0.3 && onRoad(u.p[2 * j], u.p[2 * j + 1])) for (let k = 0; k < m; k++) u.d[k] = Math.min(u.d[k], 0.2 * Math.abs(cum[k] - cum[j]));
    // ... and where the looping road meets itself again (the lane that comes back from under the bridge joins the street it left, 50 m on): the two are one street there,
    // at one height. One was at street level and the other still 2 m down in its trench beside it, a step with no wall. The depth is held under an 11 % climb from that joint.
    for (let i = 0; i < m; i++) for (let j = i + 4; j + 1 < m; j++) {
      const ax = u.p[2 * j], az = u.p[2 * j + 1], dx = u.p[2 * j + 2] - ax, dz = u.p[2 * j + 3] - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((u.p[2 * i] - ax) * dx + (u.p[2 * i + 1] - az) * dz) / l2));
      if (hh(u.p[2 * i] - ax - dx * t, u.p[2 * i + 1] - az - dz * t) > 3) continue;
      const cj = cum[j] + (cum[j + 1] - cum[j]) * t, dj = Math.min(u.d[i], u.d[j], u.d[j + 1]);
      for (let k = 0; k < m; k++) u.d[k] = Math.min(u.d[k], dj + 0.11 * Math.min(Math.abs(cum[k] - cum[i]), Math.abs(cum[k] - cj)));
    }
  }
}
// A bridge over a river that it crosses on the skew: the channel dug for the water (makeChannel: the river's width and 1.2 m each side) reaches past the ends of the mapped deck,
// and the road fell 2 m into the bed before it (the bridge at -5834, 5014). The deck is carried on, straight, to 1 m past the channel.
function spanRiver(rec) {
  rec.xr = 1;
  const lim = (rec.rw || 4) / 2 + 1.2 + 0.6;
  const inRiver = (x, z) => { for (const q of rec.rv) for (let k = 0; k + 3 < q.length; k += 2) { const dx = q[k + 2] - q[k], dz = q[k + 3] - q[k + 1], t = Math.max(0, Math.min(1, ((x - q[k]) * dx + (z - q[k + 1]) * dz) / (dx * dx + dz * dz || 1))); if (hh(x - q[k] - dx * t, z - q[k + 1] - dz * t) < lim) return true; } return false; };
  const p = rec.p, n = p.length; let L = 0; for (let k = 2; k < n; k += 2) L += hh(p[k] - p[k - 2], p[k + 1] - p[k - 1]);
  const grade = (rec.y1 - rec.y0) / (L || 1), out = p.slice();
  const reach = (x, z, dx, dz) => { let e = 0, last = 0; for (; e <= 20; e += 0.5) if (inRiver(x + dx * e, z + dz * e)) last = e + 0.5; return last > 0 && last < 20 ? last + 1 : 0; };
  { const dx = p[n - 2] - p[n - 4], dz = p[n - 1] - p[n - 3], l = hh(dx, dz) || 1, e = reach(p[n - 2], p[n - 1], dx / l, dz / l); if (e) { out.push(p[n - 2] + dx / l * e, p[n - 1] + dz / l * e); rec.y1 += grade * e; } }
  { const dx = p[0] - p[2], dz = p[1] - p[3], l = hh(dx, dz) || 1, e = reach(p[0], p[1], dx / l, dz / l); if (e) { out.unshift(p[0] + dx / l * e, p[1] + dz / l * e); rec.y0 -= grade * e; } }
  rec.p = out;
}

// Plain-street tunnels: a "tunnel" with no ground over it and no road mapped above (a road under a viaduct that the map calls covered) is not built: the street on the
// ground is that road. PLAIN keeps them, for the decks that meet them at their own height (the ramps of the motorway at Sferracavallo and Tommaso Natale come down to
// the ground where those streets cross): there the deck settles on the street's ground and its parapets leave the street open.
const PLAIN = new Map(), PLAIN_EXT = 12;
function plainPath(t) { if (!t.__pl) { let L = 0; const c = [0]; for (let k = 2; k < t.p.length; k += 2) c.push(L += hh(t.p[k] - t.p[k - 2], t.p[k + 1] - t.p[k - 1])); t.__pl = c; } return t.__pl; }
function plainAt(t, x, z) {   // [distance to the street's line, its baked ground there]
  const p = t.p, c = plainPath(t), L = c[c.length - 1] || 1; let bd = 1e9, bs = 0;
  for (let k = 0; k + 3 < p.length; k += 2) { const dx = p[k + 2] - p[k], dz = p[k + 3] - p[k + 1], l2 = dx * dx + dz * dz || 1, e = PLAIN_EXT / Math.sqrt(l2);   // (the line is carried on PLAIN_EXT m past each end: a deck that crosses on the skew is still over the street there)
    const u = Math.max(k === 0 ? -e : 0, Math.min(k + 4 === p.length ? 1 + e : 1, ((x - p[k]) * dx + (z - p[k + 1]) * dz) / l2)), d = hh(x - p[k] - dx * u, z - p[k + 1] - dz * u);
    if (d < bd) { bd = d; bs = c[k / 2] + Math.sqrt(l2) * u; } }
  const g = t.pg, m = g.length - 1, q = Math.max(0, Math.min(m, bs / L * m)), i = Math.min(m - 1, Math.floor(q));
  return [bd, m < 1 ? g[0] : g[i] + (g[i + 1] - g[i]) * (q - i)];
}
// is the tunnel rec under a bridge whose road below was put in a trench (see registerStructs)?
const underDeck = (rec, list) => list.some(o => o.md === 'T' && o.ud && o.ud.some(u => { const mx = (rec.p[0] + rec.p[rec.p.length - 2]) / 2, mz = (rec.p[1] + rec.p[rec.p.length - 1]) / 2;
      for (let k = 0; k + 3 < u.p.length; k += 2) { const dx = u.p[k + 2] - u.p[k], dz = u.p[k + 3] - u.p[k + 1], t = Math.max(0, Math.min(1, ((mx - u.p[k]) * dx + (mz - u.p[k + 1]) * dz) / (dx * dx + dz * dz || 1)));
        if (hh(mx - u.p[k] - dx * t, mz - u.p[k + 1] - dz * t) < u.w / 2 + 3 && (u.d ? u.d[k / 2] : 0) > 1.5) return true; }
      return false; }));
// OSM tunnels whose road the photos show open and at ground level (Mapillary, Esri aerial; the owner, 9 Dec 2026), under a flyover that the map does not give as a bridge: the road is a plain street.
// A tunnel under a road that crosses over it at ground level (xc) is dug TUN_COVER + XC_MARGIN under that road, and over the whole length of a ramp at 10 %: the two pieces of Via Pietro Calandra at the
// Raccordo per Via Belgio (Tommaso Natale, x -7000 to -6960, z -8360 to -8300) were a trench 7.8 m deep and 80 m long, walled, where the real road runs level beside the Viale Regione in a cutting under 1 m
// (the loop ramps of the interchange are the flyovers). Same id list in tools/structures.py (rec.pl) for the next bake; tools/check-sunken-roads.mjs lists the tunnels still dug that have not been checked.
const AT_GRADE = new Set(['t54177510', 't54177511', 't666947969']);   // (t666947969: Viale Regione Siciliana Sud Est under the Via Giafar branch, Mapillary 158356852963816, 948050748185345, 1172519726544993: open road with guard rails and pines, no trench)
function isPlain(rec, list) {
  if (rec.k === 't' && (rec.pl || AT_GRADE.has(rec.id)) && !rec.f && rec.pg && rec.y0 !== undefined) return true;
  if (rec.k !== 't' || rec.f || !rec.pg || (rec.xc && rec.xc.length) || rec.y0 === undefined) return false;
  if (underDeck(rec, list)) return false;   // the trench and the deck over it are that underpass: no street at ground level there (as a plain street it opened the deck's parapets over the trench, Piazza Tredici Vittime)
  const m = rec.pg.length, grade = k => rec.y0 + (rec.y1 - rec.y0) * k / ((m - 1) || 1);
  if (!rec.pg.every((g, k) => g - grade(k) < 1.5)) return false;
  const c = plainPath(rec), L = c[c.length - 1];
  if (L < 30) return true;   // too short to go down for cover and come back up: a pit 5 m deep in 25 m (Via Spadolini, the Raccordo per Via Belgio)
  return list.some(o => {   // a bridge's road comes to it, or crosses it, at its own height
    if (o.k !== 'b' || o.f || o.y0 === undefined) return false;
    for (const [x, z, y] of [[o.p[0], o.p[1], o.y0], [o.p[o.p.length - 2], o.p[o.p.length - 1], o.y1]]) if (Math.abs(y - (rec.y0 + rec.y1) / 2) < 2.5 && distSegs(rec.p, x, z) < 18) return true;
    if (o.pr && Math.max(...o.pr) > 0.1) return false;
    let oL = 0; for (let k = 2; k < o.p.length; k += 2) oL += hh(o.p[k] - o.p[k - 2], o.p[k + 1] - o.p[k - 1]);
    let acc = 0;
    for (let k = 0; k + 3 < o.p.length; k += 2) { const l = hh(o.p[k + 2] - o.p[k], o.p[k + 3] - o.p[k + 1]), nn = Math.max(1, Math.ceil(l / 3));
      for (let i = 0; i <= nn; i++) { const x = o.p[k] + (o.p[k + 2] - o.p[k]) * i / nn, z = o.p[k + 1] + (o.p[k + 3] - o.p[k + 1]) * i / nn, [d, g] = plainAt(rec, x, z);
        if (d < 2 && Math.abs(o.y0 + (o.y1 - o.y0) * (acc + l * i / nn) / (oL || 1) - g) < 2.5) return true; }
      acc += l; }
    return false; });
}
const inPlain = (x, z, y) => { for (const t of PLAIN.values()) { const [d, g] = plainAt(t, x, z); if (d < t.w / 2 + 0.5 && Math.abs(y - g) < 2.6) return true; } return false; };
const unbuild = id => { const o = S.get(id); if (!o) return; S.delete(id); gridDel(levelGrid, id); gridDel(chanGrid, id); gridDel(cutGrid, id); if (walls) walls.removeTile('s' + id); disposeMeshes(o); };
// A short level deck with nothing mapped under it that a plain street crosses: a crossing of two streets on the ground, no structure. Kept as a deck it was a flat slab
// across a street that climbs (the two motorway carriageways over the Viale Regione at Tommaso Natale: a lip of 0.8 m each side of the slab on a 17 % street).
function onPlain(rec) {
  if (rec.k !== 'b' || rec.f || rec.rv || rec.md !== 'F' || (rec.ud && rec.ud.length) || (rec.pr && Math.max(...rec.pr) > 0.1) || rec.y0 === undefined) return false;
  const p = rec.p; let L = 0; for (let k = 2; k < p.length; k += 2) L += hh(p[k] - p[k - 2], p[k + 1] - p[k - 1]);
  if (L > 40) return false;
  for (const t of PLAIN.values()) for (let k = 0; k + 3 < p.length; k += 2) { const l = hh(p[k + 2] - p[k], p[k + 3] - p[k + 1]), nn = Math.max(1, Math.ceil(l / 2));
    for (let i = 0; i <= nn; i++) { const x = p[k] + (p[k + 2] - p[k]) * i / nn, z = p[k + 1] + (p[k + 3] - p[k + 1]) * i / nn, [d, g] = plainAt(t, x, z); if (d < 2 && Math.abs(rec.y0 + (rec.y1 - rec.y0) * 0.5 - g) < 3.5) return true; } }
  return false;
}
function settle(st) {   // a level deck where a plain street crosses it: on that street's ground, easing back to its own line at 10 %
  const r = st.rec, p = r.p, n = p.length / 2;
  for (const t of PLAIN.values()) for (let k = 0; k < n; k++) {
    const [d, g] = plainAt(t, p[2 * k], p[2 * k + 1]), lim = t.w / 2 + 1; if (d > lim + 30 || Math.abs(st.ys[k] - g) > 3.5) continue;
    const dev = 0.1 * Math.max(0, d - lim); st.ys[k] = Math.max(g - dev, Math.min(g + dev, st.ys[k]));
  }
}
// The heights of a deck beyond its baked profile. A long viaduct crosses hills as well as valleys: never under the ground. The two ends keep the baked height (the ground
// the road arrives on) and the clearance eases in over CLEAR_IN m: lifted to the ground + 0.4 there, 23 deck ends stood 0.4 to 2 m above their approach. Only the ground of
// a tile that has streamed in counts (exactGround): the coarse far grid stands in for a tile that has not, metres off, and a deck registered from the far end of its line
// kept a 5 m hump over the part whose tile came later (the motorway ramp at Tommaso Natale, x -6560, z -8500: on the ground or 5 m up, by the order the tiles arrived).
// Called again as each of its tiles fills (onTileFull). Returns whether a height changed.
function heights(st) {
  const r = st.rec, p = r.p, n = p.length / 2, ys = Float32Array.from(st.ys0), old = st.ys;
  if (st.L > 150 && (!r.ov || r.oc)) for (let k = 1; k < n - 1; k++) {
    const g = exactGround(p[2 * k], p[2 * k + 1]); if (g !== undefined) ys[k] = Math.max(ys[k], g + 0.4 * Math.min(1, st.cum[k] / CLEAR_IN, (st.L - st.cum[k]) / CLEAR_IN));
  }
  st.ys = ys;
  if (r.md === 'F' && !r.f && PLAIN.size && !(r.pr && Math.max(...r.pr) > 0.1)) settle(st);
  let ch = false; for (let k = 0; k < n; k++) if (Math.abs(ys[k] - old[k]) > 0.02) { ch = true; break; }
  if (st.ents) for (let k = 0; k + 1 < n && k < st.ents.length; k++) { st.ents[k].y0 = ys[k]; st.ents[k].y1 = ys[k + 1]; }
  return ch;
}
const NO_BRIDGE = new Set(['b338007453']);
export function registerStructs(d, key) {
  const list = d && d.structs; if (!list) return;
  const mine = new Set(), fresh = [];
  let newPlain = false; for (const rec of list) if (!PLAIN.has(rec.id) && isPlain(rec, list)) { PLAIN.set(rec.id, rec); newPlain = true; unbuild(rec.id); }   // (registered as a tunnel from a tile that did not hold the bridge: undone)
  if (newPlain) for (const st of [...S.values()]) if (st.ys0) { if (onPlain(st.rec)) { for (const k of st.tiles) grounded(st.rec, k); unbuild(st.id); } else reheight(st); }   // the decks that were here before this street was known settle on it now
  for (const rec of list) {
    if (PLAIN.has(rec.id) || (PLAIN.size && onPlain(rec))) { grounded(rec, key); continue; }
    // footbridges in OSM over nothing at all (no road, water or rail under them, a level deck on flat ground): the path runs on the ground. The campus park's (way 338007453, tile -4_3) is not there (the owner, 8 Dec 2026)
    if (NO_BRIDGE.has(rec.id)) { grounded(rec, key); continue; }
    // a footway underpass is a short tunnel that cannot get its 5.8 m of cover where the road above lies in a hollow: it would stay an open trench across the road (the sprint's line at Viale Regione, x -2790, z 263) and nobody drives through it
    if (rec.k === 't' && rec.f) continue;
    // a car park's aisle mapped as a tunnel (service=parking_aisle): it runs inside the garage under a piazza and surfaces nowhere that the map shows, but drawn as a road it was dipped 7 m and
    // given a cutting with its walls and ramps across the Piazza Vittorio Emanuele Orlando (way 288643770, 'accesso parking sotterraneo', x -790 to -890, z -380 to -410), beside the one real underpass (Corso Alberto Amedeo). The owner, 9 Dec 2026
    if (rec.k === 't' && /parking|parcheggio/i.test(rec.n || '')) continue;
    // a short tunnel mapped under a bridge whose road below was put in a trench (tools/bridge_profiles.py, md 'T'): the trench and the bridge's deck are that underpass already. Drawn as well, the
    // tunnel laid its own road, walls and portal at street level across the trench (Via Crispi under Piazza Tredici Vittime: a block in the cutting, sky through the gaps beside it)
    if (rec.k === 't' && underDeck(rec, list)) continue;
    if (rec.id === 'b699377602') continue;   // Ponte dell'Ammiraglio: the stone landmark is the bridge (src/landmarks/lmc-g.js), a generic deck would show through its arches
    mine.add(rec.id);
    let st = S.get(rec.id);
    if (st) { st.tiles.add(key); continue; }
    if (rec.y0 === undefined) continue;
    if (rec.k === 'b' && !rec.md && rec.ly >= 1 && !rec.rv && !rec.ov && Math.abs(rec.y1 - rec.y0) < 2.5) {   // a flat layer-1 bridge that is not over water and is short: a flyover whose road below was not flagged (tools/structures.py misses it when the road under it is split at the crossing). Left flat its deck lay on the ground and its parapets walled the road off (Viale Regione at Piazza Einstein, the sprint's line)
      let L = 0; for (let k = 2; k < rec.p.length; k += 2) L += hh(rec.p[k] - rec.p[k - 2], rec.p[k + 1] - rec.p[k - 1]);
      if (L >= 25 && L <= 260) rec.ov = 1;
    }
    if (rec.k === 't' && rec.ag && !rec.xm) easeMouths(rec);
    if (rec.k === 'b' && rec.md === 'T' && rec.ud && !rec.xj) loopJoints(rec);
    if (rec.k === 'b' && (rec.md === 'T' || rec.f) && !rec.xt) spanTrench(rec, list);
    if (rec.k === 'b' && rec.rv && !rec.md && !rec.xr) spanRiver(rec);
    rec.p = densify(rec.p, rec.k === 't' ? 4 : 6);   // the profile (ramps, a dip) needs vertices
    st = profile({ id: rec.id, rec, tiles: new Set([key]), meshes: null, full: new Set() });
    const r = rec;
    if (r.k === 't') { tunnelDip(st); if (r.xc && r.xg && r.ap) underRoads(st); }   // (underRoads may carry the tunnel on past a mouth: p is read after it)
    const p = r.p, n = p.length / 2;
    if (r.k === 'b') { st.ys0 = Float32Array.from(st.ys); heights(st); }
    S.set(rec.id, st);
    // level surface (levelY): one entry per centreline segment
    for (let k = 0; k + 1 < n; k++) {
      const e = { id: rec.id, x0: p[2 * k], z0: p[2 * k + 1], x1: p[2 * k + 2], z1: p[2 * k + 3], y0: st.ys[k], y1: st.ys[k + 1], hw: r.w / 2 - PARAPET_W - 0.1, st, tun: r.k === 't' };
      e.dx = e.x1 - e.x0; e.dz = e.z1 - e.z0; e.l2 = e.dx * e.dx + e.dz * e.dz || 1; e.len = Math.sqrt(e.l2); e.j0 = k > 0; e.j1 = k + 2 < n;
      gridAdd(levelGrid, Math.min(e.x0, e.x1) - e.hw - JOINT, Math.min(e.z0, e.z1) - e.hw - JOINT, Math.max(e.x0, e.x1) + e.hw + JOINT, Math.max(e.z0, e.z1) + e.hw + JOINT, e);
      (st.ents || (st.ents = [])).push(e);
    }
    // terrain: river trench under a bridge, cutting at a tunnel's mouths
    const chans = [];
    if (r.k === 'b' && r.rv) {
      const depth = r.dep || 5, bed = (r.y0 + r.y1) / 2 - SLAB - depth;
      if (!r.rf) r.rv = r.rv.map(v => densify(v, 8));   // (the bake cuts the lines into pieces and measures the floor under each vertex: rf)
      r.rv.forEach((rv, li) => chans.push(makeChannel(r.id, rv, r.rw, bed, null, Infinity, 'river', r, r.rf ? r.rf[li] : null)));
      st.bed = Math.min(...chans.map(c => c.bedY[c.si]));
    } else if (r.k === 't' && (st.cut = cutPath(st))) for (const q of st.cut.quads) {   // the open cutting at its mouths, walled (not beyond the tiles, where no wall is drawn: see initStructs)
      if (!inTiles(q.ax, q.az) || !inTiles(q.ax + q.dx, q.az + q.dz)) continue;
      st.carve = true; gridAdd(cutGrid, q.bx0, q.bz0, q.bx1, q.bz1, q);
    }
    if (r.k === 'b' && r.md) {   // baked (tools/bridge_profiles.py): the trench of each road under a level bridge and of the roads that join it, the embankments of a flyover's ramps
      st.cuts = []; st.fills = [];
      st.median = crispiMedian(r);
      const lows = (r.ud || []).filter(u => u.d).concat(r.uc || []);
      lows.forEach((u, i) => {
        const P = []; for (let k = 0; k < u.d.length; k++) P.push({ x: u.p[2 * k], z: u.p[2 * k + 1], g: u.f[k], f: u.f[k] - u.d[k], t: 0 });
        let a = 0, b = P.length - 1; while (a + 1 < b && u.d[a + 1] <= 0) a++; while (b - 1 > a && u.d[b - 1] <= 0) b--;
        if (u.o && u.o[0] && a === 0) P[0].open = true; if (u.o && u.o[1] && b === P.length - 1) P[b].open = true;
        const cut = cutGeom(P.slice(a, b + 1), r.id, r.id + ':c' + i, u.w / 2 + CUT_SIDE, st); if (cut) st.cuts.push(cut);
      });
      (r.fl || []).forEach((f, i) => st.fills.push(fillGeom(f, r.id, r.id + ':f' + i, st)));
      for (const c of st.cuts.concat(st.fills)) for (const q of c.quads) {
        if (!inTiles(q.ax, q.az) || !inTiles(q.ax + q.dx, q.az + q.dz)) continue;
        st.carve = true; st.fine = true; gridAdd(cutGrid, q.bx0, q.bz0, q.bx1, q.bz1, q);
      }
    } else if (r.k === 'b' && r.ov && r.ud && r.oc && r.ud.length === r.oc.length) for (const u of r.ud) chans.push(makeChannel(r.id, u.p, u.w, 0, null, Infinity, 'dip', r, u.f, u));
    st.chans = chans;
    for (const c of chans) { st.carve = true; gridAdd(chanGrid, c.bx0, c.bz0, c.bx1, c.bz1, c); }
    fresh.push(st);
  }
  for (const st of fresh) addWalls(st);   // after every deck of the tile is a level, so that a parapet can tell when it stands in another deck's lane
  byTile.set(key, mine);
}

export const tileCarved = key => { const m = byTile.get(key); if (!m) return 0; let r = 0; for (const id of m) { const st = S.get(id); if (st && st.carve) r = Math.max(r, st.rec.k === 't' || st.fine ? 2 : 1); } return r; };   // 0 none, 1 river trench (5 m cells), 2 tunnel cutting (2.5 m cells)   // the terrain mesh of this tile needs fine cells

export function unregisterStructs(key) {
  groundLeave(key);
  const mine = byTile.get(key); if (!mine) return;
  byTile.delete(key);
  for (const id of mine) {
    const st = S.get(id); if (!st) continue;
    st.tiles.delete(key);
    if (st.tiles.size) continue;
    S.delete(id); gridDel(levelGrid, id); gridDel(chanGrid, id); gridDel(cutGrid, id);
    if (walls) walls.removeTile('s' + id);
    disposeMeshes(st);
  }
}

// ---------- the terrain trench ----------
function makeChannel(id, flat, width, bed, st, thr, kind, rec, rf, dip) {
  const n = flat.length / 2, cum = new Float32Array(n), bedY = new Float32Array(n), bedOld = new Float32Array(n);
  for (let k = 1; k < n; k++) cum[k] = cum[k - 1] + hh(flat[2 * k] - flat[2 * k - 2], flat[2 * k + 1] - flat[2 * k - 1]);
  const hw = kind === 'river' ? width / 2 + 1.2 : kind === 'dip' ? width / 2 + 2.5 : width / 2 + 0.6;
  let sc = 0;
  if (kind === 'dip') {   // the lower road under a flyover: the baked ground under every vertex, minus DIP where the road is under the deck and a little beyond it
    const half = rec.w / 2 + DIP_FLAT;
    for (let k = 0; k < n; k++) { const t = Math.max(0, Math.abs(cum[k] - dip.c) - half) / DIP_RAMP, f = Math.max(0, 1 - t); bedY[k] = rf[k] - DIP * f * f * (3 - 2 * f); bedOld[k] = bedY[k]; }
  }
  if (kind === 'river') { // the crossing: where the river line passes the deck centreline
    let best = 1e9; const rp = rec.p;
    for (let k = 0; k < n; k++) { const dd = distSegs(rp, flat[2 * k], flat[2 * k + 1]); if (dd < best) { best = dd; sc = cum[k]; } }
    // bed: dug RIVER_DIG under the floor of the ground as it is (the DEM has its own valley since t8, and the river runs along its bottom), and never
    // above the old rule: DEP under the deck at the crossing, shallowing out slowly and closing at the ends of the window (where the ground is a plain
    // or a lidar DTM that lost the valley under the deck, this is what makes the trench)
    for (let k = 0; k < n; k++) {
      const d = Math.abs(cum[k] - sc), a = flat[2 * Math.max(0, k - 1)], b = flat[2 * Math.min(n - 1, k + 1)], c = flat[2 * Math.max(0, k - 1) + 1], e = flat[2 * Math.min(n - 1, k + 1) + 1];
      const l = hh(b - a, e - c) || 1, nx = -(e - c) / l, nz = (b - a) / l, x = flat[2 * k], z = flat[2 * k + 1], o = Math.max(2, width / 2);
      const floor = rf ? rf[k] : Math.min(...[rawGround(x, z), rawGround(x + nx * o, z + nz * o), rawGround(x - nx * o, z - nz * o)].filter(v => v !== undefined));   // no ground yet at all: Infinity, and the old rule below takes over
      bedOld[k] = bed + Math.max(0, d - 30) * 0.05 + Math.max(0, d - 150) * 0.3;
      bedY[k] = Math.min(floor - RIVER_DIG, bedOld[k]);
    }
  }
  const m = hw + 30;
  let bx0 = 1e9, bz0 = 1e9, bx1 = -1e9, bz1 = -1e9;
  for (let k = 0; k < n; k++) { bx0 = Math.min(bx0, flat[2 * k]); bx1 = Math.max(bx1, flat[2 * k]); bz0 = Math.min(bz0, flat[2 * k + 1]); bz1 = Math.max(bz1, flat[2 * k + 1]); }
  let si = 0; if (kind === 'river') for (let k = 0; k < n; k++) if (Math.abs(cum[k] - sc) < Math.abs(cum[si] - sc)) si = k;
  return { id, kind, pts: flat, n, cum, bedY, bedOld, hw, thr, st, bx0: bx0 - m, bz0: bz0 - m, bx1: bx1 + m, bz1: bz1 + m, sc, si };
}
function distSegs(flat, x, z) {
  let best = 1e9;
  for (let k = 0; k + 3 < flat.length; k += 2) {
    const ax = flat[k], az = flat[k + 1], dx = flat[k + 2] - ax, dz = flat[k + 3] - az, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)); best = Math.min(best, hh(x - ax - dx * t, z - az - dz * t));
  }
  return best;
}
// nearest point of a channel's line: [distance, bed height there]
function nearest(c, x, z) {
  let best = 1e9, bh = 0;
  for (let k = 0; k + 1 < c.n; k++) {
    const ax = c.pts[2 * k], az = c.pts[2 * k + 1], dx = c.pts[2 * k + 2] - ax, dz = c.pts[2 * k + 3] - az, l2 = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), ex = x - ax - dx * t, ez = z - az - dz * t, d = Math.sqrt(ex * ex + ez * ez);   // (no Math.hypot: this runs for every terrain sample near a river trench or a flyover)
    if (d < best) { best = d; bh = c.bedY[k] + (c.bedY[k + 1] - c.bedY[k]) * t; }
  }
  c.d = best; return bh;
}
// noCut: leave the tunnels' open cuttings out (the terrain mesh of a full detail tile, which is cut away there instead: src/city/world.js)
export function carve(x, z, y, noCut) {
  const ix = Math.floor(x / CELL), iz = Math.floor(z / CELL), h = hk(ix, iz), ch = chanGrid.hit[h] !== 0, cu = !noCut && cutGrid.hit[h] !== 0;
  if (!ch && !cu) return y;
  const cell = ck(ix, iz);
  const a = ch ? chanGrid.get(cell) : null;
  if (a) for (const c of a) {
    if (x < c.bx0 || x > c.bx1 || z < c.bz0 || z > c.bz1) continue;
    const bh = nearest(c, x, z), w = Math.max(0, c.d - c.hw) * 0.9;
    if (bh + w < y) y = bh + w;
  }
  const q = cu ? cutGrid.get(cell) : null; let up = -Infinity, cut = false;
  if (q) for (const c of q) {   // a tunnel's open cutting: the floor within its walls, the ground untouched outside them
    if (x < c.bx0 || x > c.bx1 || z < c.bz0 || z > c.bz1 || !inQuad(c, x, z)) continue;
    const f = quadFloor(c, x, z);
    if (c.fill) { if (f > up) up = f; } else if (f < y) { y = f; cut = true; }
  }
  return up > y && !cut ? up : y;   // (an embankment lifts the ground; a cutting through it wins)
}

// ---------- the level the car stands on ----------
// yRef: where the car is now (its ball height); the answer is the highest deck or tunnel floor not more than a step above it, or NaN.
const JOINT = 1.0;
export function levelY(x, z, yRef, tyreMargin = 0) {
  if (levelGrid.size === 0) return NaN;
  const a = levelGrid.get(ck(Math.floor(x / CELL), Math.floor(z / CELL))); if (!a) return NaN;
  let best = NaN;
  for (let pass = 0; pass < 2 && !(best === best); pass++) for (const e of a) {   // (the slack past a joint only where no segment holds the point: on stairs the next flight, a metre early, was a step too high to walk up)
    const t = ((x - e.x0) * e.dx + (z - e.z0) * e.dz) / e.l2;
    // (past a joint inside the deck a segment still counts for JOINT m: on the outside of a bend, however slight, neither neighbour's 0..1 held the wedge between
    // them, a hole in the deck 62 m long bridges had every 6 m. A wheel over one read the trench floor and the car dipped and stuck: Via Pitre, x -2760)
    if (pass ? t < (e.j0 ? -JOINT / e.len : -0.002) || t > (e.j1 ? 1 + JOINT / e.len : 1.002) : t < -0.002 || t > 1.002) continue;
    const px = e.x0 + e.dx * t, pz = e.z0 + e.dz * t;
    // A tyre probe can reach past the lining while the centre is still in
    // the lane. Only those probes may use the extra horizontal margin.
    if (hh(x - px, z - pz) > e.hw + (e.tun ? tyreMargin : 0)) continue;
    const y = e.y0 + (e.y1 - e.y0) * Math.max(0, Math.min(1, t));
    if (e.tun && yRef > y + TUN_H && yRef < 1e8) continue;   // a car above the tunnel's ceiling is on the road over it (every car driving over a covered tunnel fell to its floor); topY (1e9) still gets the floor
    if (y <= yRef + 1.2 && !(y <= best)) best = y;
  }
  return best;
}
// the highest deck at a point whatever the caller's height (traffic on a bridge road)
export const topY = (x, z) => levelY(x, z, 1e9);

// ---------- walls (parapets, tunnel lining) ----------
// is (x, z) inside the lane of another deck within 2.6 m of the height y (the level tolerance of a parapet, src/player/vehicle-sphere.js)?
// (road: the wall is a road deck's. A footbridge beside it is no lane of its: the parapet of the Piazza Tredici Vittime deck was left out where the footbridge runs along
// it, and a car that went straight on where the deck bends drove off its side into the trench, 5 m down)
function inOtherLane(id, x, z, y, road) {
  const a = levelGrid.get(ck(Math.floor(x / CELL), Math.floor(z / CELL))); if (!a) return false;
  for (const e of a) {
    if (e.id === id || (road && e.st.rec.f)) continue;
    const t = Math.max(0, Math.min(1, ((x - e.x0) * e.dx + (z - e.z0) * e.dz) / e.l2));
    if (hh(x - e.x0 - e.dx * t, z - e.z0 - e.dz * t) < e.hw - 0.3 && Math.abs(e.y0 + (e.y1 - e.y0) * t - y) < 2.6) return true;
  }
  return false;
}
// the deck of a bridge (not a tunnel's floor) over or under (x, z), within its whole width: its height there, or NaN
function deckAt(x, z) {
  const a = levelGrid.get(ck(Math.floor(x / CELL), Math.floor(z / CELL))); if (!a) return NaN;
  let best = NaN;
  for (const e of a) {
    if (e.tun) continue;
    const t = ((x - e.x0) * e.dx + (z - e.z0) * e.dz) / e.l2; if (t < -0.002 || t > 1.002) continue;
    if (hh(x - e.x0 - e.dx * t, z - e.z0 - e.dz * t) > e.st.rec.w / 2 + 0.2) continue;
    const y = e.y0 + (e.y1 - e.y0) * Math.max(0, Math.min(1, t)); if (!(y <= best)) best = y;
  }
  return best;
}
// Does the deck of a baked bridge (rec.md) get a parapet on side sg of segment k? Where it stands 0.6 m or more over what is beside it: on its ramp, over the trench
// of the road below, over a valley. A level deck on the ground has none (the roundabout of Piazza Einstein is a street, with the Viale in its trench under two short spans).
const PAR_MIN = 0.6;
function parOn(st, k, sg) {
  const r = st.rec, p = r.p, mx = (p[2 * k] + p[2 * k + 2]) / 2, mz = (p[2 * k + 1] + p[2 * k + 3]) / 2, dx = p[2 * k + 2] - p[2 * k], dz = p[2 * k + 3] - p[2 * k + 1], l = hh(dx, dz) || 1;
  const y = (st.ys[k] + st.ys[k + 1]) / 2;
  for (const o of [r.w / 2 - 0.25, r.w / 2 + 0.7, r.w / 2 + 2.2]) {   // (the edge itself too: where a trench wall runs under the deck's corner on the skew, the ground is just beside an edge that is still over the trench)
    const x = mx - dz / l * o * sg, z = mz + dx / l * o * sg;
    if (inCutOnly(x, z)) return true;
    const g = rawGround(x, z); if (g !== undefined && y - carve(x, z, g) >= PAR_MIN) return true;
  }
  if (r.pr && prAt(r.pr, (st.cum[k] + st.cum[k + 1]) / 2, st.L) >= PAR_MIN) return true;
  return false;
}
// No tree, lamp or parked car stands here (src/props/props.js): in a cutting or within r of its walls (the things of the street stood on the trench floor against the wall),
// and for the tall ones (trees, tall = true) in or beside an embankment and under or beside a deck, where a crown came up through the road.
export function propBlocked(x, z, r = 1.6, tall = false) {
  const R = tall ? Math.max(r, 3) : r;
  const ix0 = Math.floor((x - R) / CELL), ix1 = Math.floor((x + R) / CELL), iz0 = Math.floor((z - R) / CELL), iz1 = Math.floor((z + R) / CELL);
  for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
    const a = cutGrid.size ? cutGrid.get(ck(ix, iz)) : null;
    if (a) for (const q of a) {
      if (q.fill && !tall) continue;
      const m = q.fill ? R : r; if (x < q.bx0 - m || x > q.bx1 + m || z < q.bz0 - m || z > q.bz1 + m) continue;
      const t = Math.max(0, Math.min(1, ((x - q.ax) * q.dx + (z - q.az) * q.dz) / q.l2));
      if (hh(x - q.ax - q.dx * t, z - q.az - q.dz * t) < q.hw + m) return true;
    }
    if (!tall) continue;
    const b = levelGrid.get(ck(ix, iz));
    if (b) for (const e of b) {
      if (e.tun) continue;
      const t = Math.max(0, Math.min(1, ((x - e.x0) * e.dx + (z - e.z0) * e.dz) / e.l2));
      if (hh(x - e.x0 - e.dx * t, z - e.z0 - e.dz * t) < e.st.rec.w / 2 + (e.st.rec.f ? 2.2 : R)) return true;
    }
  }
  return false;
}
export const inOpenCut = (x, z) => inCutOnly(x, z);
// within the walls of a cutting (not of an embankment)?
function inCutOnly(x, z) {
  const a = cutGrid.size ? cutGrid.get(ck(Math.floor(x / CELL), Math.floor(z / CELL))) : null; if (!a) return false;
  for (const q of a) if (!q.fill && x >= q.bx0 && x <= q.bx1 && z >= q.bz0 && z <= q.bz1 && inQuad(q, x, z)) return true;
  return false;
}
// The walls of a cutting and of an embankment stop a car on both of their levels: the one in the trench (or beside the embankment) cannot drive up through the wall onto
// the ground above it, the one on the ground (or on the ramp) is kept by the parapet. Tagged with their level like a deck's parapets (src/player/vehicle-sphere.js).
// is (x, z) on the road that comes to the deck of bridge r (its line carried on 14 m past each end)?
function approachOf(r, x, z) {
  if (r.k !== 'b') return false;
  const p = r.p, n = p.length / 2, lim = r.f ? r.w / 2 : r.w / 2 + 1.5;   // (a footbridge: no wider than its deck, the rim beside its first metres stood open and a walker a step off its line dropped into the trench)
  for (let k = 0; k + 1 < n; k++) {
    const ax = p[2 * k], az = p[2 * k + 1], dx = p[2 * k + 2] - ax, dz = p[2 * k + 3] - az, l = Math.sqrt(dx * dx + dz * dz) || 1;
    const t = ((x - ax) * dx + (z - az) * dz) / l, lo = k === 0 ? -14 : 0, hi = k === n - 2 ? l + 14 : l;
    if (t >= lo && t <= hi && Math.abs((x - ax) * dz - (z - az) * dx) / l < lim) return true;
  }
  return false;
}
// ... of any bridge that is loaded (a trench wall of one bridge closed the road onto its neighbour's deck, and the footbridges over a road bridge's trench)
function onAnyApproach(x, z) { for (const st of S.values()) if (st.rec.k === 'b' && approachOf(st.rec, x, z)) return true; return false; }
// is (x, z) in the lane of the deck of st, carried on 3 m past each end, or on another of its embankments than F?
function inOwnLane(st, F, x, z) {
  const r = st.rec, p = r.p, n = p.length / 2, lim = r.w / 2 - PARAPET_W - 0.1;
  for (let k = 0; k + 1 < n; k++) {
    const ax = p[2 * k], az = p[2 * k + 1], dx = p[2 * k + 2] - ax, dz = p[2 * k + 3] - az, l = Math.sqrt(dx * dx + dz * dz) || 1;
    const t = ((x - ax) * dx + (z - az) * dz) / l, lo = k === 0 ? -3 : 0, hi = k === n - 2 ? l + 3 : l;
    if (t >= lo && t <= hi && Math.abs((x - ax) * dz - (z - az) * dx) / l < lim) return true;
  }
  for (const G of st.fills || []) { if (G === F) continue; const Q = G.Q, lim = G.hw - PARAPET_W - 0.1;
    for (let k = 0; k + 1 < Q.length; k++) { const dx = Q[k + 1].x - Q[k].x, dz = Q[k + 1].z - Q[k].z, l = Math.sqrt(dx * dx + dz * dz) || 1, t = ((x - Q[k].x) * dx + (z - Q[k].z) * dz) / l;
      if (t >= 0 && t <= l && Math.abs((x - Q[k].x) * dz - (z - Q[k].z) * dx) / l < lim) return true; } }
  return false;
}
// is (x, z) on the floor of another stretch of the same cutting than segment k0 (a road that loops back beside itself: the spiral of Via Strada Ferrata)?
function inOwnCut(cut, k0, x, z) {
  const Q = cut.Q, lim = cut.hw - 0.4;
  for (let k = 0; k + 1 < Q.length; k++) {
    if (Math.abs(k - k0) < 3 || cut.seg[k] !== 1) continue;
    const dx = Q[k + 1].x - Q[k].x, dz = Q[k + 1].z - Q[k].z, l = Math.sqrt(dx * dx + dz * dz) || 1, t = ((x - Q[k].x) * dx + (z - Q[k].z) * dz) / l;
    if (t >= 0 && t <= l && Math.abs((x - Q[k].x) * dz - (z - Q[k].z) * dx) / l < lim) return true;
  }
  return false;
}
function addCutWalls(st, cut, ramps) {
  const { Q, seg, hw } = cut, tk = 's' + st.rec.id;
  for (let k = 0; k + 1 < Q.length; k++) {
    if (seg[k] !== 1) continue;
    const a = Q[k], b = Q[k + 1];
    if (ramps && a.t && b.t) continue;   // (a tunnel's own line has its lining's walls already)
    if (!cut.quads.length) continue;
    for (const sg of cut.fill ? [] : [1, -1]) {
      const x0 = a.x + a.nx * hw * sg, z0 = a.z + a.nz * hw * sg, x1 = b.x + b.nx * hw * sg, z1 = b.z + b.nz * hw * sg, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      if (inOtherCut(cut.cid, mx, mz) || inOwnCut(cut, k, mx, mz)) continue;
      const dep = (a.g - a.f + b.g - b.f) / 2;
      if (dep < 0.45) continue;   // where the trench runs out it is a kerb's height: no wall (it stood across the roads that join there)
      if (dep <= 1.6) {   // a shallow end of the trench: its wall in pieces, none across the road that comes to a deck (the neighbour's trench closed the bridge of Via Pitre's side road)
        const np = Math.max(1, Math.ceil(hh(x1 - x0, z1 - z0) / 2));
        for (let i = 0; i < np; i++) {
          const ax = x0 + (x1 - x0) * i / np, az = z0 + (z1 - z0) * i / np, bx = x0 + (x1 - x0) * (i + 1) / np, bz = z0 + (z1 - z0) * (i + 1) / np;
          if (onAnyApproach((ax + bx) / 2, (az + bz) / 2)) continue;
          const lo = [ax, az, bx, bz]; lo.lv = (a.f + b.f) / 2; walls.addSeg(tk, lo, ax, az, bx, bz);
        }
        continue;
      }
      const lo = [x0, z0, x1, z1]; lo.lv = (a.f + b.f) / 2; walls.addSeg(tk, lo, x0, z0, x1, z1);
      {   // the wall at street level, in pieces of 2 m or so: none under a deck or across the road that comes to one (a whole 8 m segment judged at its middle closed the road on the bridge)
        const np = Math.max(1, Math.ceil(hh(x1 - x0, z1 - z0) / 2));
        for (let i = 0; i < np; i++) {
          const ax = x0 + (x1 - x0) * i / np, az = z0 + (z1 - z0) * i / np, bx = x0 + (x1 - x0) * (i + 1) / np, bz = z0 + (z1 - z0) * (i + 1) / np, cx = (ax + bx) / 2, cz = (az + bz) / 2, dk = deckAt(cx, cz);
          if (dk === dk || onAnyApproach(cx, cz)) continue;
          const hi = [ax, az, bx, bz]; hi.lv = (a.g + b.g) / 2; walls.addSeg(tk, hi, ax, az, bx, bz);
        }
      }
    }
  }
}
// is (x, z) in the lane of another segment of the same deck than k (the inside of a corner)?
function inOwnBend(r, k0, x, z) {
  const p = r.p, n = p.length / 2, lim = r.w / 2 - PARAPET_W - 0.15;
  for (let k = Math.max(0, k0 - 3); k + 1 < n && k <= k0 + 3; k++) {
    if (k === k0) continue;
    const ax = p[2 * k], az = p[2 * k + 1], dx = p[2 * k + 2] - ax, dz = p[2 * k + 3] - az, l = hh(dx, dz) || 1, t = ((x - ax) * dx + (z - az) * dz) / l;
    if (t >= 0 && t <= l && Math.abs((x - ax) * dz - (z - az) * dx) / l < lim) return true;
  }
  return false;
}
function addFillWalls(st, F) {
  const { Q, seg, hw } = F, tk = 's' + st.rec.id, off = hw - PARAPET_W * 0.5;
  for (let k = 0; k + 1 < Q.length; k++) {
    if (seg[k] !== 1) continue;
    const a = Q[k], b = Q[k + 1], rise = (a.r + b.r) / 2;
    if (rise < FILL_PAR) continue;   // the foot of the ramp is open: a kerb's height
    for (const sg of [1, -1]) {
      const x0 = a.x + a.nx * off * sg, z0 = a.z + a.nz * off * sg, x1 = b.x + b.nx * off * sg, z1 = b.z + b.nz * off * sg;
      if (inOtherCut(F.cid, (x0 + x1) / 2 + a.nx * sg * 0.3, (z0 + z1) / 2 + a.nz * sg * 0.3, true)) continue;   // where a road joins the ramp
      const np = Math.max(1, Math.ceil(hh(x1 - x0, z1 - z0) / 2));   // in pieces: none across the deck the ramp comes to, nor across a ramp that joins this one (Via Mater Dolorosa: the side road's wall closed the bridge)
      for (let i = 0; i < np; i++) {
        const ax = x0 + (x1 - x0) * i / np, az = z0 + (z1 - z0) * i / np, bx = x0 + (x1 - x0) * (i + 1) / np, bz = z0 + (z1 - z0) * (i + 1) / np;
        if (inOwnLane(st, F, (ax + bx) / 2, (az + bz) / 2)) continue;
        const hi = [ax, az, bx, bz]; hi.lv = (a.f + b.f) / 2; walls.addSeg(tk, hi, ax, az, bx, bz);
        if (rise > 1.6) { const lo = [ax, az, bx, bz]; lo.lv = (a.g + b.g) / 2; walls.addSeg(tk, lo, ax, az, bx, bz); }
      }
    }
  }
}
const FILL_PAR = 0.45;   // an embankment gets its parapet (and its collider) from this height
// the floor of the cutting at (x, z), or Infinity outside one
function quadFloorAt(x, z) {
  const a = cutGrid.size ? cutGrid.get(ck(Math.floor(x / CELL), Math.floor(z / CELL))) : null; if (!a) return Infinity;
  let y = Infinity; for (const q of a) if (!q.fill && x >= q.bx0 && x <= q.bx1 && z >= q.bz0 && z <= q.bz1 && inQuad(q, x, z)) y = Math.min(y, quadFloor(q, x, z));
  return y;
}
function addWalls(st) {
  if (!walls) return;
  const r = st.rec, p = r.p, n = p.length / 2, off = r.w / 2 - PARAPET_W * 0.5, jump = r.k === 'b' && LANDMARK_ZONES.some(z => z.jump && z.structs.includes(r.id));
  if (st.cut) addCutWalls(st, st.cut, true);
  for(let i=1;i<(st.median?.length || 0);i++){
    const a=st.median[i-1], b=st.median[i];
    const edge=[a.x,a.z,b.x,b.z];
    edge.lv=(a.y+b.y)/2;
    walls.addSeg('s'+r.id,edge,...edge);
  }
  for (const c of st.cuts || []) addCutWalls(st, c, false);
  for (const f of st.fills || []) addFillWalls(st, f);
  for (let k = 0; k + 1 < n; k++) {
    if (r.md) { for (const sg of [1, -1]) {
      const on = parOn(st, k, sg);
      const dx = p[2 * k + 2] - p[2 * k], dz = p[2 * k + 3] - p[2 * k + 1], l = hh(dx, dz) || 1, nx = -dz / l, nz = dx / l;
      const a = [p[2 * k] + nx * off * sg, p[2 * k + 1] + nz * off * sg, p[2 * k + 2] + nx * off * sg, p[2 * k + 3] + nz * off * sg];
      a.lv = (st.ys[k] + st.ys[k + 1]) / 2;
      if (inOtherLane(r.id, (a[0] + a[2]) / 2, (a[1] + a[3]) / 2, a.lv, !r.f)) continue;
      const np = Math.max(1, Math.ceil(hh(a[2] - a[0], a[3] - a[1]) / 2));   // in pieces: open where a plain street crosses at the deck's height, and closed over a cutting even where the segment as a whole has no parapet
      for (let i = 0; i < np; i++) {
        const q = [a[0] + (a[2] - a[0]) * i / np, a[1] + (a[3] - a[1]) * i / np, a[0] + (a[2] - a[0]) * (i + 1) / np, a[1] + (a[3] - a[1]) * (i + 1) / np];
        const mx = (q[0] + q[2]) / 2, mz = (q[1] + q[3]) / 2;
        if (!on && !(inCutOnly(mx, mz) && a.lv - quadFloorAt(mx, mz) > 1.2)) continue;
        if (PLAIN.size && inPlain(mx, mz, a.lv)) continue;
        q.lv = a.lv; walls.addSeg('s' + r.id, q, q[0], q[1], q[2], q[3]);
      }
    } continue; }
    if (r.ov && Math.min(st.cum[k], st.L - st.cum[k + 1]) < END_OPEN) {   // where a flyover starts, the deck is still on the ground and roads join it from the side (the ring of Piazza Einstein): a wall there closes the junction, so no wall until the deck is a metre up
      const m = (st.cum[k] + st.cum[k + 1]) / 2; if ((st.ys[k] + st.ys[k + 1]) / 2 - (r.y0 + (r.y1 - r.y0) * m / st.L) < END_OPEN_RISE) continue;
    }
    const dx = p[2 * k + 2] - p[2 * k], dz = p[2 * k + 3] - p[2 * k + 1], l = hh(dx, dz) || 1, nx = -dz / l, nz = dx / l;
    for (const sg of [1, -1]) {
      const a = [p[2 * k] + nx * off * sg, p[2 * k + 1] + nz * off * sg, p[2 * k + 2] + nx * off * sg, p[2 * k + 3] + nz * off * sg];
      a.lv = (st.ys[k] + st.ys[k + 1]) / 2; if (jump) a.jump = true;
      if (inOtherLane(r.id, (a[0] + a[2]) / 2, (a[1] + a[3]) / 2, a.lv, !r.f)) continue;   // where two ramps merge or part, one's parapet would stand across the other's lane
      const np = Math.max(1, Math.ceil(hh(a[2] - a[0], a[3] - a[1])));   // in pieces of a metre: inside a sharp corner (a footbridge's stairs that turn) the parapet of one leg crossed the lane of the other
      for (let i = 0; i < np; i++) {
        const q = [a[0] + (a[2] - a[0]) * i / np, a[1] + (a[3] - a[1]) * i / np, a[0] + (a[2] - a[0]) * (i + 1) / np, a[1] + (a[3] - a[1]) * (i + 1) / np];
        if (inOwnBend(r, k, (q[0] + q[2]) / 2, (q[1] + q[3]) / 2)) continue;
        q.lv = a.lv; if (a.jump) q.jump = true; walls.addSeg('s' + r.id, q, q[0], q[1], q[2], q[3]);
      }
    }
  }
}

// ---------- meshes ----------
const CONC = new THREE.Color('#b4afa3'), CONC2 = new THREE.Color('#9d988c'), PAVE = new THREE.Color('#c4c1b6'), DARK = new THREE.Color('#58564f'), WHITE = new THREE.Color(1, 1, 1);
const APRON = 1.5, APRON_DEEP = 0.35, APRON_MAX = 0.6;   // deck ends: the apron's length, how far under the ground it ends, the most the deck may stand off the ground for one
let matConc = null, matAsph = null;
function mats() {
  if (matConc) return;
  matConc = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  matAsph = new THREE.MeshStandardMaterial({ map: TEX.asphalt, vertexColors: true, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
}
// All structure surfaces are quads. Keep the four distinct corners local
// to each face (hard normals and concrete data can differ across a seam).
// Generate indices at final size, promoting to 32-bit only for large spans.
class DeckBuf extends Buf {
  flipped = [];
  mesh(mat) {
    const m = super.mesh(mat), count = m.geometry.attributes.position.count;
    const Index = count > 65535 ? Uint32Array : Uint16Array;
    const indices = new Index(count / 4 * 6);
    for (let v = 0, i = 0; v < count; v += 4, i += 6) {
      indices[i] = v; indices[i + 1] = v + 1; indices[i + 2] = v + 2;
      indices[i + 3] = v; indices[i + 4] = v + 2; indices[i + 5] = v + 3;
    }
    // Reversing only the winding preserves the original diagonal on bends.
    for (const v of this.flipped) {
      const i = v / 4 * 6;
      indices[i + 1] = v + 2; indices[i + 2] = v + 1;
      indices[i + 4] = v + 3; indices[i + 5] = v + 2;
    }
    m.geometry.setIndex(new THREE.BufferAttribute(indices, 1));
    return m;
  }
}

const ZERO_UV = [0, 0, 0, 0, 0, 0, 0, 0];
function quad(b, a, bb, c, d, nx, ny, nz, col, uv = null, k = 1) { // a b c d counter-clockwise seen from the normal side
  const u = uv || [0, 0, 1, 0, 1, 1, 0, 1];
  b.v(a[0], a[1], a[2], nx, ny, nz, col, u[0], u[1], k); b.v(bb[0], bb[1], bb[2], nx, ny, nz, col, u[2], u[3], k); b.v(c[0], c[1], c[2], nx, ny, nz, col, u[4], u[5], k);
  b.v(d[0], d[1], d[2], nx, ny, nz, col, u[6], u[7], k);
}

// ---------- the road bridge ----------
// A deck on girders: the slab's edge beam (fascia) and a cantilever each side, the girders under it, piers of one or two columns under a cap, a parapet where the deck stands
// over something (a New Jersey barrier on the fast roads, a kerb with an iron railing on the streets), and the same road carried on over the walled embankments of its ramps.
const GIRDER = 1.4, FASCIA = 0.55, CANT = 0.9, JERSEY_H = 0.85, UPSTAND = 0.3, RAIL_H = 1.05;
let matMetal = null;
const concBuf = () => { const b = new DeckBuf(); b.cc = []; return b; };
const facing = (p0, p1, p2, nx, ny, nz) => ((p1[1] - p0[1]) * (p2[2] - p0[2]) - (p1[2] - p0[2]) * (p2[1] - p0[1])) * nx + ((p1[2] - p0[2]) * (p2[0] - p0[0]) - (p1[0] - p0[0]) * (p2[2] - p0[2])) * ny + ((p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0])) * nz >= 0;
// a quad of the textured concrete (src/walls/wall-tex.js): u = [metres along, above the foot, below the top, dirt] at each corner; wound to face its normal
function cquad(b, p0, p1, p2, p3, nx, ny, nz, col, u0, u1, u2, u3, k = 1) {
  if (!facing(p0, p1, p2, nx, ny, nz)) b.flipped.push(b.p.length / 3);
  quad(b, p0, p1, p2, p3, nx, ny, nz, col, ZERO_UV, k);
  b.cc.push(...u0, ...u1, ...u2, ...u3);
}
function fquad(b, p0, p1, p2, p3, nx, ny, nz, col, uv = null, k = 1) {   // quad(), wound to face its normal
  if (facing(p0, p1, p2, nx, ny, nz)) quad(b, p0, p1, p2, p3, nx, ny, nz, col, uv, k); else quad(b, p0, p3, p2, p1, nx, ny, nz, col, uv ? [uv[0], uv[1], uv[6], uv[7], uv[4], uv[5], uv[2], uv[3]] : null, k);
}
const TOPS_U = 6, NOTOP_U = 9;   // a horizontal face of the concrete: up the layer clear of the foot, no streaks (as in buildTunnel)
// The cross-section of the road swept along V = [{ x, z, y, nx, nz, s }] (left normal, metres along), segments k0..k1.
// o: { cw, po, fill, on(k): draw this segment, par(k, sg): parapet on that side, foot(v, sg): the ground beside an embankment, jersey, tone, B: { conc, asph, metal } }
function ribbon(V, o) {
  const { cw, po, B } = o, ph = cw / 2 + SIDEWALK, M = TEX.asphalt.metres, tone = o.tone || 1;
  const cC = CONC.clone().multiplyScalar(tone * 1.12), cF = new THREE.Color('#cfcac0').multiplyScalar(tone), cD = new THREE.Color('#77736a').multiplyScalar(tone), cP = PAVE.clone().multiplyScalar(tone);
  const pt = (v, off, dy) => [v.x + v.nx * off, v.y + dy, v.z + v.nz * off];
  const U = (v, y, h, d = 0.5) => [v.s + (o.u0 || 0), y, h - y, d];   // on a face h high, y above its foot
  for (let k = 0; k + 1 < V.length; k++) {
    if (o.on && !o.on(k)) continue;
    const a = V[k], b = V[k + 1], seg = b.s - a.s;
    const top = (o0, o1, dy, col, buf = B.conc) => {
      const a0 = pt(a, o0, dy), a1 = pt(a, o1, dy), b1 = pt(b, o1, dy), b0 = pt(b, o0, dy);
      if (buf === B.asph) fquad(buf, a0, a1, b1, b0, 0, 1, 0, col, [o0 / M, a.s / M, o1 / M, a.s / M, o1 / M, b.s / M, o0 / M, b.s / M]);
      else cquad(buf, a0, a1, b1, b0, 0, 1, 0, col, [a.s, TOPS_U + o0, NOTOP_U, 0.3], [a.s, TOPS_U + o1, NOTOP_U, 0.3], [b.s, TOPS_U + o1, NOTOP_U, 0.3], [b.s, TOPS_U + o0, NOTOP_U, 0.3]);
    };
    const under = (o0, o1, dy, col) => cquad(B.conc, pt(a, o0, dy), pt(a, o1, dy), pt(b, o1, dy), pt(b, o0, dy), 0, -1, 0, col, [a.s, TOPS_U, NOTOP_U, 0.2], [a.s, TOPS_U + 1, NOTOP_U, 0.2], [b.s, TOPS_U + 1, NOTOP_U, 0.2], [b.s, TOPS_U, NOTOP_U, 0.2], 0.8);
    // a face at lateral offset off from dy0 up to dy1 (a's and b's own feet for an embankment), its normal to side sn (+1 left)
    const face = (off, ya0, ya1, yb0, yb1, sn, col, d = 0.5, k2 = 0.95) => {
      const nx = (a.nx + b.nx) / 2 * sn, nz = (a.nz + b.nz) / 2 * sn, ha = ya1 - ya0, hb = yb1 - yb0;
      cquad(B.conc, [a.x + a.nx * off, ya0, a.z + a.nz * off], [b.x + b.nx * off, yb0, b.z + b.nz * off], [b.x + b.nx * off, yb1, b.z + b.nz * off], [a.x + a.nx * off, ya1, a.z + a.nz * off], nx, 0, nz, col,
        [a.s + (o.u0 || 0), 0, ha, d], [b.s + (o.u0 || 0), 0, hb, d], [b.s + (o.u0 || 0), hb, 0, d], [a.s + (o.u0 || 0), ha, 0, d], k2);
    };
    const F = (off, dy0, dy1, sn, col, d, k2) => face(off, a.y + dy0, a.y + dy1, b.y + dy0, b.y + dy1, sn, col, d, k2);
    top(-cw / 2, cw / 2, o.fill ? -0.02 : 0, WHITE, B.asph);
    for (const sg of [1, -1]) {
      const par = o.par(k, sg), tp = KERB + (par ? (o.jersey ? JERSEY_H : UPSTAND) : 0);
      F(sg * cw / 2, 0, KERB, -sg, cP, 0.2);                                         // kerb
      sg > 0 ? top(cw / 2, par ? ph : po, KERB, cP) : top(-(par ? ph : po), -cw / 2, KERB, cP);   // pavement
      if (par && o.jersey) {   // New Jersey barrier: a foot, a sloped face, a narrow top
        F(sg * ph, KERB, KERB + 0.22, -sg, cF, 0.35);
        const i0 = sg * ph, i1 = sg * (ph + 0.16), nx = -(a.nx + b.nx) / 2 * sg * 0.95, nz = -(a.nz + b.nz) / 2 * sg * 0.95;
        cquad(B.conc, pt(a, i0, KERB + 0.22), pt(b, i0, KERB + 0.22), pt(b, i1, tp), pt(a, i1, tp), nx, 0.3, nz, cF, U(a, 0.2, 0.9, 0.35), U(b, 0.2, 0.9, 0.35), U(b, 0.85, 0.9, 0.35), U(a, 0.85, 0.9, 0.35));
        sg > 0 ? top(ph + 0.16, po, tp, cF) : top(-po, -(ph + 0.16), tp, cF);
      } else if (par) {        // a kerb's upstand with an iron railing on it
        F(sg * ph, KERB, tp, -sg, cF, 0.3);
        sg > 0 ? top(ph, po, tp, cF) : top(-po, -ph, tp, cF);
        const ro = sg * (ph + po) / 2, mc = o.metal, y0 = tp, y1 = tp + RAIL_H - UPSTAND;
        const rail = (ya, yb2) => fquad(B.metal, pt(a, ro, ya), pt(b, ro, ya), pt(b, ro, yb2), pt(a, ro, yb2), -a.nx * sg, 0, -a.nz * sg, mc);
        rail(y1 - 0.09, y1); rail(y0 + (y1 - y0) * 0.5 - 0.03, y0 + (y1 - y0) * 0.5 + 0.03); rail(y0 + 0.1, y0 + 0.15);
        fquad(B.metal, pt(a, ro - 0.05, y1), pt(a, ro + 0.05, y1), pt(b, ro + 0.05, y1), pt(b, ro - 0.05, y1), 0, 1, 0, mc, null, 1.15);
        const np = Math.max(1, Math.round(seg / 2));
        for (let i = 0; i < np; i++) {   // posts
          const t = (i + 0.5) / np, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, y = a.y + (b.y - a.y) * t, nx = a.nx + (b.nx - a.nx) * t, nz = a.nz + (b.nz - a.nz) * t, tx = nz, tz = -nx;
          const c = (al, ac, yy) => [x + nx * (ro + ac) + tx * al, y + yy, z + nz * (ro + ac) + tz * al];
          fquad(B.metal, c(-0.04, 0, y0), c(0.04, 0, y0), c(0.04, 0, y1), c(-0.04, 0, y1), -nx * sg, 0, -nz * sg, mc, null, 0.9);
          fquad(B.metal, c(0, -0.04, y0), c(0, 0.04, y0), c(0, 0.04, y1), c(0, -0.04, y1), tx, 0, tz, mc, null, 0.8);
        }
      }
      if (o.fill) {            // the retaining wall of the embankment, from under the ground beside it
        const fa = o.foot(a, sg) - 0.6, fb = o.foot(b, sg) - 0.6;
        if (o.wall(k, sg)) face(sg * po, Math.min(fa, a.y + tp - 0.1), a.y + tp, Math.min(fb, b.y + tp - 0.1), b.y + tp, sg, cC, 0.8, 1);
      } else {                 // the edge beam, the cantilever's soffit, the outer girder
        F(sg * po, -FASCIA, tp, sg, cF, 0.6, 1);
        sg > 0 ? under(po - CANT, po, -FASCIA, cC) : under(-po, -(po - CANT), -FASCIA, cC);
        F(sg * (po - CANT), -GIRDER, -FASCIA, sg, cC, 0.7, 0.82);
      }
    }
    if (!o.fill) under(-(po - CANT), po - CANT, -GIRDER, cD);
  }
}
// An open spandrel deck arch under a deck. a: { span: metres, ribs, rise: the most }. Returns [s0, s1], the stretch it carries.
const ARCHES = { b81030481: { span: 92, ribs: 3, rise: 15 }, b81030484: { span: 92, ribs: 3, rise: 15 } };
function archUnder(st, V, B, a, tone) {
  const r = st.rec, po = r.w / 2, mid = st.chans && st.chans.length ? (() => { let best = st.L / 2, bd = 1e9; const c = st.chans[0]; for (let k = 0; k < V.length; k++) { const d = hh(V[k].x - c.pts[2 * c.si], V[k].z - c.pts[2 * c.si + 1]); if (d < bd) { bd = d; best = V[k].s; } } return best; })() : st.L / 2;
  const half = Math.min(a.span / 2, mid - 8, st.L - mid - 8); if (half < 15) return null;
  const P = s => { let k = 1; while (k < V.length - 1 && V[k].s < s) k++; const u = V[k - 1], v = V[k], t = Math.max(0, Math.min(1, (s - u.s) / ((v.s - u.s) || 1))); return { x: u.x + (v.x - u.x) * t, z: u.z + (v.z - u.z) * t, y: u.y + (v.y - u.y) * t, nx: v.nx, nz: v.nz }; };
  const gnd = s => { const q = P(s), g0 = rawGround(q.x, q.z); return g0 === undefined ? q.y - 8 : carve(q.x, q.z, g0); };
  const crown = P(mid).y - GIRDER - 0.35, rise = Math.max(6, Math.min(a.rise, crown - Math.min(gnd(mid - half), gnd(mid + half)) + 1.5));
  const yA = s => crown - rise * ((s - mid) / half) ** 2;   // the rib's top
  const cR = new THREE.Color('#bdb8ac').multiplyScalar(tone), cS = new THREE.Color('#c9c4b8').multiplyScalar(tone), RW = 0.75, RD = 1.15, N = 14;
  const offs = []; for (let i = 0; i < a.ribs; i++) offs.push(a.ribs === 1 ? 0 : -(po - 1.6) + 2 * (po - 1.6) * i / (a.ribs - 1));
  const box = (q0, q1, y0a, y1a, y0b, y1b, o2, hw2, col, u) => {   // a bar between two stations, hw2 half its width across, from y0 to y1 at each end
    const c = (q, ac, y) => [q.x + q.nx * (o2 + ac), y, q.z + q.nz * (o2 + ac)], tx = q1.x - q0.x, tz = q1.z - q0.z, l = hh(tx, tz) || 1, H = y1a - y0a;
    for (const sg of [1, -1]) cquad(B.conc, c(q0, sg * hw2, y0a), c(q1, sg * hw2, y0b), c(q1, sg * hw2, y1b), c(q0, sg * hw2, y1a), q0.nx * sg, 0, q0.nz * sg, col, [u, 0, H, 0.7], [u + l, 0, H, 0.7], [u + l, H, 0, 0.7], [u, H, 0, 0.7]);
    cquad(B.conc, c(q0, -hw2, y0a), c(q0, hw2, y0a), c(q1, hw2, y0b), c(q1, -hw2, y0b), 0, -1, 0, col, [u, TOPS_U, NOTOP_U, 0.2], [u, TOPS_U + 1, NOTOP_U, 0.2], [u + l, TOPS_U + 1, NOTOP_U, 0.2], [u + l, TOPS_U, NOTOP_U, 0.2], 0.75);
    cquad(B.conc, c(q0, -hw2, y1a), c(q0, hw2, y1a), c(q1, hw2, y1b), c(q1, -hw2, y1b), 0, 1, 0, col, [u, TOPS_U, NOTOP_U, 0.3], [u, TOPS_U + 1, NOTOP_U, 0.3], [u + l, TOPS_U + 1, NOTOP_U, 0.3], [u + l, TOPS_U, NOTOP_U, 0.3]);
  };
  for (let i = 0; i < N; i++) {
    const s0 = mid - half + 2 * half * i / N, s1 = mid - half + 2 * half * (i + 1) / N, q0 = P(s0), q1 = P(s1);
    for (const o2 of offs) box(q0, q1, yA(s0) - RD, yA(s0), yA(s1) - RD, yA(s1), o2, RW / 2, cR, s0);
  }
  // the columns on the ribs (none near the crown, where the rib meets the deck), a cross beam on each row; and the abutment blocks at the springings
  const nc = Math.max(2, Math.round(2 * half / 8));
  for (let i = 0; i <= nc; i++) {
    const s = mid - half + 2 * half * i / nc, q = P(s), top = q.y - GIRDER, bot = yA(s) - 0.1, tx = q.nz, tz = -q.nx;
    if (top - bot < 0.9) continue;
    const c = (al, ac, y) => [q.x + tx * al + q.nx * ac, y, q.z + tz * al + q.nz * ac], H = top - bot, w = 0.28;
    for (const o2 of offs) for (let f = 0; f < 4; f++) {
      const crn = [[-w, -w], [w, -w], [w, w], [-w, w]], A = crn[f], Bq = crn[(f + 1) % 4], nn = [[0, -1], [1, 0], [0, 1], [-1, 0]][f];
      cquad(B.conc, c(A[0], o2 + A[1], bot), c(Bq[0], o2 + Bq[1], bot), c(Bq[0], o2 + Bq[1], top), c(A[0], o2 + A[1], top), tx * nn[0] + q.nx * nn[1], 0, tz * nn[0] + q.nz * nn[1], cS, [s + f, 0, H, 0.6], [s + f + 0.56, 0, H, 0.6], [s + f + 0.56, H, 0, 0.6], [s + f, H, 0, 0.6]);
    }
    const y0 = top - 0.5, e = po - 1.0;   // cross beam
    for (const al of [-0.3, 0.3]) cquad(B.conc, c(al, -e, y0), c(al, e, y0), c(al, e, top), c(al, -e, top), tx * Math.sign(al), 0, tz * Math.sign(al), cS, [0, 0, 0.5, 0.5], [2 * e, 0, 0.5, 0.5], [2 * e, 0.5, 0, 0.5], [0, 0.5, 0, 0.5]);
    cquad(B.conc, c(-0.3, -e, y0), c(0.3, -e, y0), c(0.3, e, y0), c(-0.3, e, y0), 0, -1, 0, cS, [0, TOPS_U, NOTOP_U, 0.2], [0.6, TOPS_U, NOTOP_U, 0.2], [0.6, TOPS_U + 1, NOTOP_U, 0.2], [0, TOPS_U + 1, NOTOP_U, 0.2], 0.75);
  }
  for (const sg of [-1, 1]) {
    const s = mid + sg * half, q = P(s), tx = q.nz, tz = -q.nx, top = yA(s) + 0.6, bot = Math.min(gnd(s), top - RD - 1.5) - 1.5, e = po - 0.8, H = top - bot;
    const c = (al, ac, y) => [q.x + tx * al + q.nx * ac, y, q.z + tz * al + q.nz * ac];
    const crn = [[-2.2, -e], [2.2, -e], [2.2, e], [-2.2, e]], nn = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    for (let f = 0; f < 4; f++) { const A = crn[f], Bq = crn[(f + 1) % 4], l = f % 2 ? 2 * e : 4.4; cquad(B.conc, c(A[0], A[1], bot), c(Bq[0], Bq[1], bot), c(Bq[0], Bq[1], top), c(A[0], A[1], top), tx * nn[f][0] + q.nx * nn[f][1], 0, tz * nn[f][0] + q.nz * nn[f][1], cR, [f * 9, 0, H, 0.8], [f * 9 + l, 0, H, 0.8], [f * 9 + l, H, 0, 0.8], [f * 9, H, 0, 0.8]); }
    cquad(B.conc, c(-2.2, -e, top), c(2.2, -e, top), c(2.2, e, top), c(-2.2, e, top), 0, 1, 0, cR, [0, TOPS_U, NOTOP_U, 0.3], [4.4, TOPS_U, NOTOP_U, 0.3], [4.4, TOPS_U + 1, NOTOP_U, 0.3], [0, TOPS_U + 1, NOTOP_U, 0.3]);
  }
  return [mid - half, mid + half];
}
// The Ponte Bailey on Via Guadagna (Mapillary 1142762901267755, 1393613262570983, 155920483317671: two olive-green steel panel trusses along the roadway, a heavy chord at deck level and one at the top, uprights and one diagonal
// in every 3 m panel; about 2.5 m clear above the deck). Flat bars in the plane of each truss, on the metal buffer (about 100 triangles). Not verified: the exact truss height, the cross girders under the deck.
function baileyTruss(V, B, cw) {
  const L = V[V.length - 1].s, np = Math.max(2, Math.round(L / 3.05)), col = new THREE.Color('#566050'), H = 3.0, MID = 1.5, OFF = cw / 2 + SIDEWALK - 0.2;
  const P = s => { let k = 1; while (k < V.length - 1 && V[k].s < s) k++; const u = V[k - 1], v = V[k], t = Math.max(0, Math.min(1, (s - u.s) / ((v.s - u.s) || 1))); return { x: u.x + (v.x - u.x) * t, z: u.z + (v.z - u.z) * t, y: u.y + (v.y - u.y) * t, nx: v.nx, nz: v.nz }; };
  for (const sg of [1, -1]) for (const off0 of [OFF, OFF - 0.55]) {   // two planes, 0.55 m apart: the panel's depth
    const pt = (s, dy) => { const q = P(s); return [q.x + q.nx * sg * off0, q.y + KERB + dy, q.z + q.nz * sg * off0]; }, q0 = P(0), nx = q0.nx * sg, nz = q0.nz * sg;
    const bar = (sa, ya, sb, yb, w) => fquad(B.metal, pt(sa, ya - w / 2), pt(sb, yb - w / 2), pt(sb, yb + w / 2), pt(sa, ya + w / 2), nx, 0, nz, col, null, 1);
    const vbar = (s, w, y0, y1) => fquad(B.metal, pt(s - w / 2, y0), pt(s + w / 2, y0), pt(s + w / 2, y1), pt(s - w / 2, y1), nx, 0, nz, col, null, 1);
    bar(0, 0.25, L, 0.25, 0.5);       // the chord at deck level
    bar(0, MID, L, MID, 0.16);        // the chord between the two stacked panels
    bar(0, H, L, H, 0.34);            // the top chord
    for (let i = 0; i <= np; i++) vbar(Math.min(L - 0.12, Math.max(0.12, L * i / np)), 0.24, 0.4, H);
    for (let i = 0; i < np; i++) {
      const a = L * i / np, b = L * (i + 1) / np, m = (a + b) / 2;
      vbar(m, 0.12, 0.4, MID); vbar(m, 0.12, MID, H - 0.1);
      if (i % 2) { bar(a, 0.4, b, MID, 0.14); bar(b, MID, a, H - 0.15, 0.14); } else { bar(b, 0.4, a, MID, 0.14); bar(a, MID, b, H - 0.15, 0.14); }
    }
  }
  for (const sg of [1, -1]) {   // the flat top of each truss
    const t = (s, off) => { const q = P(s); return [q.x + q.nx * sg * off, q.y + KERB + H + 0.17, q.z + q.nz * sg * off]; };
    fquad(B.metal, t(0, OFF - 0.55), t(L, OFF - 0.55), t(L, OFF), t(0, OFF), 0, 1, 0, col, null, 1);
  }
}
function buildRoadDeck(st) {
  const r = st.rec, p = r.p, n = p.length / 2;
  for (let k = 0; k < n; k++) if (!inTiles(p[2 * k], p[2 * k + 1])) return null;   // (see initStructs)
  const g = new THREE.Group(); g.name = 'struct_' + r.id;
  const ys = st.ys, cw = r.cw, po = r.w / 2, h0 = idHash(r.id), h1 = idHash(r.id + ':m'), tone = 0.94 + 0.1 * h0;
  const B = { conc: concBuf(), asph: new DeckBuf(), metal: new DeckBuf() }, M = TEX.asphalt.metres;
  const jersey = /^(motorway|trunk|primary)/.test(r.hw) && !ARCHES[r.id];
  const metal = new THREE.Color(r.id === 'b828370088' ? '#d2a31e' : h1 < 0.4 ? '#4f6157' : h1 < 0.7 ? '#6a6f73' : '#7a5a44');   // (Via Oreto's bridge over the Oreto has yellow painted steel railings: Mapillary 1185733151887486, 313156593705687, 925776924661959)   // railings: green, grey, or rust brown
  const V = [];
  for (let k = 0; k < n; k++) {
    const a = Math.max(0, k - 1), b = Math.min(n - 1, k + 1); let dx = p[2 * b] - p[2 * a], dz = p[2 * b + 1] - p[2 * a + 1]; const l = hh(dx, dz) || 1;
    V.push({ x: p[2 * k], z: p[2 * k + 1], y: ys[k], nx: -dz / l, nz: dx / l, s: st.cum[k] });
  }
  const parK = [1, -1].map(sg => { const o = []; for (let k = 0; k + 1 < n; k++) o.push(r.md ? parOn(st, k, sg) : true); return o; });
  ribbon(V, { cw, po, B, jersey, metal, tone, u0: h0 * 131, par: (k, sg) => parK[sg > 0 ? 0 : 1][k] });
  if (r.n === 'Ponte Bailey') baileyTruss(V, B, cw);
  // lane paint: edge lines, and a dashed centre line on two-way decks
  const ln = new THREE.Color('#d9d6cb'), at = (v, off, dy) => [v.x + v.nx * off, v.y + dy, v.z + v.nz * off];
  if (!paintMotorwayDeck(r, V, B.asph, fquad, ln)) for (let k = 0; k + 1 < n; k++) {
    const a = V[k], b = V[k + 1], seg = b.s - a.s; if (seg < 2) continue;
    for (const off of [-cw / 2 + 0.25, cw / 2 - 0.25]) fquad(B.asph, at(a, off - 0.07, 0.012), at(a, off + 0.07, 0.012), at(b, off + 0.07, 0.012), at(b, off - 0.07, 0.012), 0, 1, 0, ln, [0, 0, 0, 0, 0, 0, 0, 0]);
    if (!r.ow && cw >= 6 && k % 2 === 0) {
      const t1 = Math.min(1, 3 / seg), q = (o2, t) => [a.x + (b.x - a.x) * t + a.nx * o2, a.y + (b.y - a.y) * t + 0.014, a.z + (b.z - a.z) * t + a.nz * o2];
      fquad(B.asph, q(-0.08, 0), q(0.08, 0), q(0.08, t1), q(-0.08, t1), 0, 1, 0, ln, [0, 0, 0, 0, 0, 0, 0, 0]);
    }
  }
  // the embankments of its ramps, and of the roads that join them
  const fillAt = [false, false];
  for (const F of st.fills || []) {
    if (!F.quads.length) continue;
    if (F.e === 0 || F.e === 1) fillAt[F.e] = true;
    const W = F.Q.map(q => ({ x: q.x, z: q.z, y: q.f, nx: q.nx, nz: q.nz, s: q.s, r: q.r, g: q.g })), hw = F.hw, fcw = Math.max(3, F.w - 2 * (SIDEWALK + PARAPET_W));
    const mid = (k, sg, o2) => [(W[k].x + W[k + 1].x) / 2 + W[k].nx * sg * o2, (W[k].z + W[k + 1].z) / 2 + W[k].nz * sg * o2];
    ribbon(W, { cw: fcw, po: hw, B, jersey, metal, tone, fill: true, u0: h0 * 131 + 40, on: k => F.seg[k] === 1 && IN2(W[k]) && IN2(W[k + 1]),
      par: (k, sg) => (W[k].r + W[k + 1].r) / 2 >= FILL_PAR && !inOtherCut(F.cid, ...mid(k, sg, hw - 0.05), true) && !inOwnLane(st, F, ...mid(k, sg, hw - 0.3)),
      wall: (k, sg) => !inOtherCut(F.cid, ...mid(k, sg, hw + 0.05), true) && !inOwnLane(st, F, ...mid(k, sg, hw - 0.3)),
      foot: (v, sg) => { const t = rawGround(v.x + v.nx * sg * (hw + 0.4), v.z + v.nz * sg * (hw + 0.4)); return t === undefined ? v.g : Math.min(t, v.y); } });
  }
  // ends: the slab's cross-section and the abutment down to the ground, where no embankment carries the road on
  const cA = CONC.clone().multiplyScalar(tone * 1.1);
  for (const end of [0, n - 1]) {
    if (fillAt[end ? 1 : 0]) continue;
    const v = V[end], sg = end ? 1 : -1, fx = v.nz * sg, fz = -v.nx * sg, gr = rawGround(v.x, v.z), gy = Math.min(gr === undefined ? v.y : carve(v.x, v.z, gr), v.y) - 0.5, h = v.y - gy;
    const L = at(v, po, 0), R = at(v, -po, 0);
    cquad(B.conc, [L[0], gy, L[2]], [R[0], gy, R[2]], [R[0], v.y, R[2]], [L[0], v.y, L[2]], fx, 0, fz, cA, [0, 0, h, 0.6], [2 * po, 0, h, 0.6], [2 * po, h, 0, 0.6], [0, h, 0, 0.6], 0.9);
  }
  // the approach apron (see buildDeck): from an end at the ground, the deck's asphalt runs on under the street layers
  for (const end of [0, n - 1]) {
    if (fillAt[end ? 1 : 0]) continue;
    const v = V[end], sg = end ? 1 : -1, ox = v.nz * sg, oz = -v.nx * sg;
    const pts = [-po, -cw / 2, cw / 2, po].map(o => { const a = at(v, o, 0), x = a[0] + ox * APRON, z = a[2] + oz * APRON, g0 = rawGround(x, z), gq = g0 === undefined ? NaN : carve(x, z, g0); return { o, a, b: [x, gq - APRON_DEEP, z], g: gq }; });
    if (!pts.every(q => Math.abs(v.y - q.g) <= APRON_MAX)) continue;
    for (let i = 0; i + 1 < pts.length; i++) {
      const road = i === 1, p0 = pts[i], p1 = pts[i + 1];
      if (road) fquad(B.asph, p0.a, p1.a, p1.b, p0.b, 0, 1, 0, WHITE, [p0.o / M, v.s / M, p1.o / M, v.s / M, p1.o / M, (v.s + sg * APRON) / M, p0.o / M, (v.s + sg * APRON) / M]);
      else cquad(B.conc, p0.a, p1.a, p1.b, p0.b, 0, 1, 0, cA, [0, TOPS_U, NOTOP_U, 0.3], [1, TOPS_U, NOTOP_U, 0.3], [1, TOPS_U + 1, NOTOP_U, 0.3], [0, TOPS_U + 1, NOTOP_U, 0.3]);
    }
  }
  // Ponte Corleone: each deck stands on a flat concrete arch of parallel ribs, thin columns from the ribs up to the deck (the 1962 bridge over the Oreto)
  const arch = ARCHES[r.id] ? archUnder(st, V, B, ARCHES[r.id], tone) : null;
  // piers: every 24 to 32 m, one column under a hammerhead cap or two on a wide deck; never on a road below, in its trench, or where the deck is low
  if (st.L > 34) {
    const bed = r.rv && st.bed !== undefined ? st.bed : null, np = Math.max(1, Math.round(st.L / 28));
    const cP = CONC.clone().multiplyScalar(tone * 1.05), cCap = new THREE.Color('#c6c1b6').multiplyScalar(tone);
    const crossings = r.oc || altofonteCrossings(r.id) || [];
    let lastPier = -99;
    for (let i = 1; i < np; i++) {
      let s = st.L * i / np;
      const blocked = (q, m = 3.2) => crossings.some((c, j) => Math.abs(q - c) < ((r.ud && r.ud[j] ? r.ud[j].w : 8) / 2 + m));
      if (arch && s > arch[0] - 5 && s < arch[1] + 5) continue;
      if (blocked(s)) {   // ... it moves to the nearest verge or median between the roads below, down to a strip 3.4 m wide (the 85 m of Via Basile over six carriageways of the Viale had no pier at all)
        let ok = false;
        for (const m of [3.2, 1.7]) { for (let d = 0.5; d <= 14 && !ok; d += 0.5) for (const e of [d, -d]) if (!blocked(s + e, m) && s + e > 6 && s + e < st.L - 6 && Math.abs(s + e - lastPier) > 9) { s += e; ok = true; break; } if (ok) break; }
        if (!ok) continue;
      }
      lastPier = s;
      const k = (() => { let q = 1; while (q < n - 1 && st.cum[q] < s) q++; return q; })();
      const t = (s - st.cum[k - 1]) / ((st.cum[k] - st.cum[k - 1]) || 1), x = p[2 * k - 2] + (p[2 * k] - p[2 * k - 2]) * t, z = p[2 * k - 1] + (p[2 * k + 1] - p[2 * k - 1]) * t;
      const nx = V[k].nx, nz = V[k].nz, tx = nz, tz = -nx, soff = yAt(st, s) - GIRDER, CAPH = 1.1, cols = po > 5.4 ? [-po * 0.48, po * 0.48] : [0], R = po > 5.4 ? 0.7 : 0.95;
      const gAt = o2 => { const gx = x + nx * o2, gz = z + nz * o2, g0 = rawGround(gx, gz); return bed !== null ? Math.min(bed, g0 === undefined ? bed : carve(gx, gz, g0)) : g0 === undefined ? NaN : carve(gx, gz, g0); };
      const feet = cols.map(gAt); if (feet.some(f => !(f === f)) || soff - Math.max(...feet) < 2.2) continue;
      if (cols.some(o2 => inCut(x + nx * o2, z + nz * o2))) continue;
      // the cap: a beam across under the girders, its underside cut back towards the columns
      const cw2 = po - CANT + 0.15, cb = cols.length > 1 ? cw2 : Math.min(cw2, R + 0.9), c = (al, ac, y) => [x + tx * al + nx * ac, y, z + tz * al + nz * ac], y1 = soff, y0 = soff - CAPH, ym = soff - 0.45;
      for (const al of [-0.85, 0.85]) {
        const fn = Math.sign(al);
        cquad(B.conc, c(al, -cw2, ym), c(al, cw2, ym), c(al, cw2, y1), c(al, -cw2, y1), tx * fn, 0, tz * fn, cCap, [0, 0.65, 0.45, 0.7], [2 * cw2, 0.65, 0.45, 0.7], [2 * cw2, 1.1, 0, 0.7], [0, 1.1, 0, 0.7]);
        cquad(B.conc, c(al, -cb, y0), c(al, cb, y0), c(al, cw2, ym), c(al, -cw2, ym), tx * fn, 0, tz * fn, cCap, [cw2 - cb, 0, 1.1, 0.7], [cw2 + cb, 0, 1.1, 0.7], [2 * cw2, 0.65, 0.45, 0.7], [0, 0.65, 0.45, 0.7]);
      }
      for (const sg of [1, -1]) {
        cquad(B.conc, c(-0.85, sg * cw2, ym), c(0.85, sg * cw2, ym), c(0.85, sg * cw2, y1), c(-0.85, sg * cw2, y1), nx * sg, 0, nz * sg, cCap, [0, 0.65, 0.45, 0.7], [1.7, 0.65, 0.45, 0.7], [1.7, 1.1, 0, 0.7], [0, 1.1, 0, 0.7]);
        cquad(B.conc, c(-0.85, sg * cb, y0), c(0.85, sg * cb, y0), c(0.85, sg * cw2, ym), c(-0.85, sg * cw2, ym), nx * sg * 0.6, -0.8, nz * sg * 0.6, cCap, [0, 0, 1.1, 0.5], [1.7, 0, 1.1, 0.5], [1.7, 0.65, 0.45, 0.5], [0, 0.65, 0.45, 0.5], 0.85);
      }
      cquad(B.conc, c(-0.85, -cb, y0), c(0.85, -cb, y0), c(0.85, cb, y0), c(-0.85, cb, y0), 0, -1, 0, cCap, [0, TOPS_U, NOTOP_U, 0.2], [1.7, TOPS_U, NOTOP_U, 0.2], [1.7, TOPS_U + 1, NOTOP_U, 0.2], [0, TOPS_U + 1, NOTOP_U, 0.2], 0.75);
      cols.forEach((o2, ci) => {   // the columns: octagons
        const foot = feet[ci] - 0.4, H = y0 - foot;
        for (let q = 0; q < 8; q++) {
          const a0 = q * Math.PI / 4 + Math.PI / 8, a1 = a0 + Math.PI / 4, am = (a0 + a1) / 2, P = an => [x + nx * o2 + (tx * Math.cos(an) + nx * Math.sin(an)) * R, z + nz * o2 + (tz * Math.cos(an) + nz * Math.sin(an)) * R];
          const A = P(a0), Bq = P(a1), fnx = tx * Math.cos(am) + nx * Math.sin(am), fnz = tz * Math.cos(am) + nz * Math.sin(am), u = q * 0.6 + h0 * 50 + i * 7;
          cquad(B.conc, [A[0], foot, A[1]], [Bq[0], foot, Bq[1]], [Bq[0], y0, Bq[1]], [A[0], y0, A[1]], fnx, 0, fnz, cP, [u, 0, H, 0.8], [u + 0.6, 0, H, 0.8], [u + 0.6, H, 0, 0.8], [u, H, 0, 0.8]);
        }
      });
    }
  }
  mats();
  if (!matMetal) matMetal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.25, side: THREE.DoubleSide });
  if (st.median?.length) {
    const palette=['#615a51','#c5bdae','#a99f91','#ddd8c7','#edaa36'].map(c=>new THREE.Color(c));
    medianFaces(st.median,(a,b,c,d,nx,ny,nz,color)=>{
      // The two ramps do not descend together. Follow the carved road under
      // each corner of the edging and lane dashes, not the central crest.
      if (color === 3) for (const v of [a,b,c,d]) {
        const y = rawGround(v[0],v[2]);
        if (Number.isFinite(y)) v[1] = carve(v[0],v[2],y) + .043;
      }
      quad(B.metal,a,b,c,d,nx,ny,nz,palette[color]);
    });
  }
  const mc = B.conc.mesh(concreteMaterial()), ma = B.asph.mesh(matAsph);
  mc.geometry.setAttribute('aConc', new THREE.BufferAttribute(new Float32Array(B.conc.cc), 4));
  mc.castShadow = true; mc.receiveShadow = true; ma.receiveShadow = true;
  g.add(mc, ma);
  if (B.metal.p.length) { const mm = B.metal.mesh(matMetal); mm.castShadow = true; g.add(mm); }
  // the trench of the road below: its retaining walls (the abutments under the deck) and floor, built like a tunnel's open cutting
  for (const c of st.cuts || []) { if (!c.quads.length) continue; try { const t = buildTunnel(st, c); if (t) g.add(t); } catch (e) { console.error('[bridges] trench', r.id, e); } }
  addRiver(st, g);
  return g;
}
const IN2 = q => inTiles(q.x, q.z);
// The steel of a footbridge, white like the passerelle of the Viale Regione: a railing of posts and three rails each side; over a raised span (rec.pr, 5 m over the
// road) a truss each side with an arched top chord, posts and diagonals; the ramps at its ends become flights of steps, and a column stands under each stair head.
const FOOT_UP = 0.12, FOOT_RAIL = 1.1, FOOT_END = 12, STEEL = new THREE.Color('#e9e8e2'), STEEL_D = new THREE.Color('#b9bbb8');
function footSteel(st, B, po) {
  const r = st.rec, p = r.p, n = p.length / 2, L = st.L;
  const P = s => {   // the centreline at arc length s: x, z, left normal, height
    s = Math.max(0, Math.min(L, s)); let k = 1; while (k < n - 1 && st.cum[k] < s) k++;
    const t = (s - st.cum[k - 1]) / ((st.cum[k] - st.cum[k - 1]) || 1), dx = p[2 * k] - p[2 * k - 2], dz = p[2 * k + 1] - p[2 * k - 1], l = hh(dx, dz) || 1;
    return { x: p[2 * k - 2] + dx * t, z: p[2 * k - 1] + dz * t, nx: -dz / l, nz: dx / l, y: yAt(st, s) };
  };
  // a flat bar from a to b in the plane of one side (seen from both sides), w wide
  const bar = (a, b, w, nx, nz, col) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz) || 1;
    let ex = nz * dy / l, ey = (nx * dz - nz * dx) / l, ez = -nx * dy / l; const el = Math.hypot(ex, ey, ez) || 1; ex *= w / 2 / el; ey *= w / 2 / el; ez *= w / 2 / el;
    const q = [[a[0] - ex, a[1] - ey, a[2] - ez], [b[0] - ex, b[1] - ey, b[2] - ez], [b[0] + ex, b[1] + ey, b[2] + ez], [a[0] + ex, a[1] + ey, a[2] + ez]];
    quad(B, q[0], q[1], q[2], q[3], nx, 0, nz, col, null, 1); quad(B, q[3], q[2], q[1], q[0], -nx, 0, -nz, col, null, 0.86);
  };
  const rise = r.pr ? Math.max(...r.pr) : 0, end = Math.min(FOOT_END, L / 3), raised = rise >= 2 && L - 2 * end > 6;
  if (raised && RED_FOOT.has(r.id)) { footRed({ id: r.id, B, quad, fquad, po, L, end, P, bar, ground: rawGround }); return; }   // the passerelle of Viale Regione Siciliana (src/roads/foot-red.js)
  for (const sg of [1, -1]) {
    const o = sg * (po - FOOT_UP / 2), S = s => { const q = P(s); return [q.x + q.nx * o, q.y + FOOT_UP, q.z + q.nz * o, q.nx * sg, q.nz * sg]; };
    // the railing: a post every 2 m, three rails
    const m = Math.max(1, Math.round(L / 2));
    for (let i = 0; i < m; i++) {
      const a = S(L * i / m), b = S(L * (i + 1) / m);
      for (const h of [FOOT_RAIL, FOOT_RAIL * 0.62, FOOT_RAIL * 0.28]) bar([a[0], a[1] + h, a[2]], [b[0], b[1] + h, b[2]], h === FOOT_RAIL ? 0.08 : 0.045, a[3], a[4], STEEL);
      bar([a[0], a[1], a[2]], [a[0], a[1] + FOOT_RAIL, a[2]], 0.06, a[3], a[4], STEEL);
      if (i === m - 1) bar([b[0], b[1], b[2]], [b[0], b[1] + FOOT_RAIL, b[2]], 0.06, b[3], b[4], STEEL);
    }
    if (!raised) continue;
    // the truss of the raised span
    const s0 = end, s1 = L - end, span = s1 - s0, bays = Math.max(4, 2 * Math.round(span / 6)), top = u => 1.5 + 2.1 * Math.sin(Math.PI * u);
    for (let i = 0; i < bays; i++) {
      const u0 = i / bays, u1 = (i + 1) / bays, a = S(s0 + span * u0), b = S(s0 + span * u1), ta = [a[0], a[1] + top(u0), a[2]], tb = [b[0], b[1] + top(u1), b[2]];
      bar(ta, tb, 0.26, a[3], a[4], STEEL);                                   // top chord
      bar([a[0], a[1] - 0.3, a[2]], [b[0], b[1] - 0.3, b[2]], 0.3, a[3], a[4], STEEL);   // bottom chord, along the deck's edge
      bar([a[0], a[1], a[2]], ta, 0.14, a[3], a[4], STEEL);                   // post
      if (i === bays - 1) bar([b[0], b[1], b[2]], tb, 0.14, b[3], b[4], STEEL);
      i < bays / 2 ? bar([a[0], a[1], a[2]], tb, 0.11, a[3], a[4], STEEL) : bar(ta, [b[0], b[1], b[2]], 0.11, a[3], a[4], STEEL);   // diagonals, towards the middle
    }
  }
  if (!raised) return;
  // the flights of steps over the two ramps
  for (const [sa, sb] of [[0, end], [L, L - end]]) {
    const ya = P(sa).y, yb = P(sb).y, nst = Math.max(2, Math.round(Math.abs(yb - ya) / 0.17)), w = po - FOOT_UP;
    for (let i = 0; i < nst; i++) {
      const a = P(sa + (sb - sa) * i / nst), b = P(sa + (sb - sa) * (i + 1) / nst), y = b.y + 0.02, A = (q, o, yy) => [q.x + q.nx * o, yy, q.z + q.nz * o];
      const tx = (b.x - a.x), tz = (b.z - a.z), tl = hh(tx, tz) || 1, flip = (sb > sa) ? 1 : -1;
      if (flip > 0) quad(B, A(a, w, y), A(b, w, y), A(b, -w, y), A(a, -w, y), 0, 1, 0, PAVE); else quad(B, A(a, -w, y), A(b, -w, y), A(b, w, y), A(a, w, y), 0, 1, 0, PAVE);
      if (flip > 0) quad(B, A(a, w, a.y), A(a, w, y), A(a, -w, y), A(a, -w, a.y), -tx / tl, 0, -tz / tl, STEEL_D, null, 0.8); else quad(B, A(a, -w, a.y), A(a, -w, y), A(a, w, y), A(a, w, a.y), -tx / tl, 0, -tz / tl, STEEL_D, null, 0.8);
    }
  }
  // a column under each stair head
  for (const s of [end, L - end]) {
    const q = P(s), g0 = rawGround(q.x, q.z); if (g0 === undefined) continue;
    const bot = carve(q.x, q.z, g0) - 0.3, top = q.y - SLAB * 0.6, h = 0.3; if (top - bot < 2) continue;
    for (const o of [-(po - 0.5), po - 0.5]) {
      const cx = q.x + q.nx * o, cz = q.z + q.nz * o, tx = q.nz, tz = -q.nx;
      const c = [[cx - tx * h - q.nx * h, cz - tz * h - q.nz * h], [cx + tx * h - q.nx * h, cz + tz * h - q.nz * h], [cx + tx * h + q.nx * h, cz + tz * h + q.nz * h], [cx - tx * h + q.nx * h, cz - tz * h + q.nz * h]];
      for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4], ex = b[0] - a[0], ez = b[1] - a[1], l = hh(ex, ez) || 1; quad(B, [b[0], bot, b[1]], [a[0], bot, a[1]], [a[0], top, a[1]], [b[0], top, b[1]], ez / l, 0, -ex / l, STEEL_D, null, 0.9); quad(B, [a[0], bot, a[1]], [b[0], bot, b[1]], [b[0], top, b[1]], [a[0], top, a[1]], -ez / l, 0, ex / l, STEEL_D, null, 0.9); }
    }
    for (const sgn of [1, -1]) { const o = po - 0.5, a = [q.x + q.nx * o, top - 0.5, q.z + q.nz * o], b = [q.x - q.nx * o, top - 0.5, q.z - q.nz * o]; bar(a, b, 0.5, q.nz * sgn, -q.nx * sgn, STEEL_D); }
  }
}
function buildDeck(st) {
  if (!st.rec.f) return buildRoadDeck(st);
  const r = st.rec, p = r.p, n = p.length / 2;
  for (let k = 0; k < n; k++) if (!inTiles(p[2 * k], p[2 * k + 1])) return null;   // (see initStructs)
  const g = new THREE.Group(); g.name = 'struct_' + r.id;
  const ys = st.ys, cw = r.f ? 0 : r.cw, ph = cw / 2 + (r.f ? 0 : SIDEWALK), po = r.w / 2;
  const conc = new DeckBuf(), asph = new DeckBuf(), M = TEX.asphalt.metres;
  const T = [], N = [];
  for (let k = 0; k < n; k++) { // tangent and left normal per vertex (mitred)
    const a = Math.max(0, k - 1), b = Math.min(n - 1, k + 1);
    let dx = p[2 * b] - p[2 * a], dz = p[2 * b + 1] - p[2 * a + 1]; const l = hh(dx, dz) || 1; dx /= l; dz /= l;
    T.push([dx, dz]); N.push([-dz, dx]);
  }
  const at = (k, off, y) => [p[2 * k] + N[k][0] * off, y, p[2 * k + 1] + N[k][1] * off];
  for (let k = 0; k + 1 < n; k++) {
    const y0 = ys[k], y1 = ys[k + 1], seg = hh(p[2 * k + 2] - p[2 * k], p[2 * k + 3] - p[2 * k + 1]);
    const A = (off, dy0, dy1 = dy0) => [at(k, off, y0 + dy0), at(k + 1, off, y1 + dy1)];
    const strip = (o0, o1, dy, col, up = true, buf = conc, uvm = 4) => { // horizontal strip between lateral offsets
      const [a0, a1] = A(o0, dy), [b0, b1] = A(o1, dy);
      const v0 = st.cum[k] / uvm, v1 = st.cum[k + 1] / uvm;
      if (up) quad(buf, a0, b0, b1, a1, 0, 1, 0, col, [o0 / uvm, v0, o0 / uvm, v1, o1 / uvm, v1, o1 / uvm, v0]);
      else quad(buf, a0, a1, b1, b0, 0, -1, 0, col);
    };
    const wall = (off, dy0, dy1, col, outward) => { // vertical face at lateral offset, normal outward (+1 left, -1 right) or inward
      const [t0, t1] = A(off, dy0), [h0, h1] = A(off, dy1), s = Math.sign(off) * outward;
      const nx = N[k][0] * s, nz = N[k][1] * s;
      if (s > 0) quad(conc, t0, t1, h1, h0, nx, 0, nz, col, null, 0.92); else quad(conc, t1, t0, h0, h1, nx, 0, nz, col, null, 0.92);
    };
    if (!r.f) {
      strip(-cw / 2, cw / 2, 0, new THREE.Color(1, 1, 1), true, asph, M);
      for (const sg of [1, -1]) {
        wall(sg * cw / 2, 0, KERB, PAVE, -1);                               // kerb face towards the road
        sg > 0 ? strip(cw / 2, ph, KERB, PAVE) : strip(-ph, -cw / 2, KERB, PAVE);
        wall(sg * ph, KERB, KERB + PARAPET_H, CONC, -1);                    // parapet inner face
        sg > 0 ? strip(ph, po, KERB + PARAPET_H, CONC2) : strip(-po, -ph, KERB + PARAPET_H, CONC2);   // cap
        wall(sg * po, -SLAB, KERB + PARAPET_H, CONC, 1);                    // outer face down to the underside of the slab
      }
    } else {
      // a footbridge: a thin deck with a low upstand each side; its steel (railings, the truss of a raised span, the steps) is added below
      strip(-po + FOOT_UP, po - FOOT_UP, 0, PAVE);
      for (const sg of [1, -1]) {
        wall(sg * (po - FOOT_UP), 0, FOOT_UP, CONC, -1);
        sg > 0 ? strip(po - FOOT_UP, po, FOOT_UP, CONC2) : strip(-po, -po + FOOT_UP, FOOT_UP, CONC2);
        wall(sg * po, -SLAB * 0.6, FOOT_UP, CONC, 1);
      }
    }
    strip(-po, po, -SLAB, CONC2, false);                                       // underside
    if (seg > 14 && !r.f) { // lane paint: edge lines, and a dashed centre line on two-way decks
      const ln = new THREE.Color('#d9d6cb');
      for (const off of [-cw / 2 + 0.25, cw / 2 - 0.25]) {
        const [a0, a1] = A(off - 0.07, 0.012), [b0, b1] = A(off + 0.07, 0.012);
        quad(asph, a0, b0, b1, a1, 0, 1, 0, ln, [0, 0, 0, 0, 0, 0, 0, 0], 1);
      }
      if (!r.ow && cw >= 6) for (let s = 1; s + 3 < seg; s += 8) {
        const t0 = s / seg, t1 = (s + 3) / seg, lerp = (a, b, t) => a + (b - a) * t;
        const px = o => at(k, o, 0), qx = o => at(k + 1, o, 0);
        const pt = (o, t) => { const a = px(o), b = qx(o); return [lerp(a[0], b[0], t), lerp(y0, y1, t) + 0.014, lerp(a[2], b[2], t)]; };
        quad(asph, pt(-0.08, t0), pt(0.08, t0), pt(0.08, t1), pt(-0.08, t1), 0, 1, 0, ln, [0, 0, 0, 0, 0, 0, 0, 0], 1);
      }
    }
  }
  // ends: the slab's cross-section and the abutment walls down to the ground, and the ends of the pavements and parapets. Only the parapets rise above the road: a face
  // across the whole width up to the parapet top stood 1.15 m above the deck where the road runs on, and from the approach every bridge read as a grey wall with the
  // lane paint showing through it (Via Palmerino, b81531217, viewpoint su17)
  for (const end of [0, n - 1]) {
    const k = end, y = ys[k];
    const gy = Math.min(rawGround(p[2 * k], p[2 * k + 1]), y) - 0.5;
    const face = (o0, o1, ya, yb) => { // both sides: seen from the approach and, for the parapet ends, from the deck
      const L = at(k, o0, 0), Rr = at(k, o1, 0), s = Math.sign(o0 - o1), fx = T[k][0] * s, fz = T[k][1] * s;   // (the first winding faces along the tangent when o0 > o1)
      quad(conc, [L[0], ya, L[2]], [Rr[0], ya, Rr[2]], [Rr[0], yb, Rr[2]], [L[0], yb, L[2]], fx, 0, fz, CONC, null, 0.85);
      quad(conc, [Rr[0], ya, Rr[2]], [L[0], ya, L[2]], [L[0], yb, L[2]], [Rr[0], yb, Rr[2]], -fx, 0, -fz, CONC, null, 0.85);
    };
    face(po, -po, gy, y);   // the slab and the abutment from the deck down to below the ground (hidden inside the embankment)
    if (!r.f) for (const sg of [1, -1]) {
      face(sg * po, sg * cw / 2, y, y + KERB);                    // pavement
      face(sg * po, sg * ph, y + KERB, y + KERB + PARAPET_H);     // parapet
    } else for (const sg of [1, -1]) face(sg * po, sg * (po - FOOT_UP), y, y + FOOT_UP);
  }
  // the approach: from each end an apron at the deck's height slopes down under the ground APRON m out, asphalt across the carriageway and concrete beyond it. The
  // terrain is drawn 0.2 m under the ground, so the slab's end stood as a thin grey edge between the approach and the deck (su17, Viadotto Argonauti); where a
  // street layer covers the approach the apron is under it. An end that stands more than APRON_MAX m off the ground beside it keeps its abutment face.
  for (const end of [0, n - 1]) {
    const k = end, y = ys[k], sg = end === 0 ? -1 : 1, ox = T[k][0] * sg, oz = T[k][1] * sg, s0 = st.cum[k], s1 = s0 + sg * APRON;
    const pts = (r.f ? [-po, po] : [-po, -cw / 2, cw / 2, po]).map(o => {
      const a = at(k, o, y), x = a[0] + ox * APRON, z = a[2] + oz * APRON, g0 = rawGround(x, z), g = g0 === undefined ? NaN : carve(x, z, g0);
      return { o, a, b: [x, g - APRON_DEEP, z], g };
    });
    if (!pts.every(q => Math.abs(y - q.g) <= APRON_MAX)) continue;   // (NaN: no ground there yet)
    for (let i = 0; i + 1 < pts.length; i++) {
      const road = !r.f && i === 1, p0 = pts[i], p1 = pts[i + 1], uv = (o, s) => [o / M, s / M];
      if (end) quad(road ? asph : conc, p0.a, p1.a, p1.b, p0.b, 0, 1, 0, road ? WHITE : CONC, road ? [...uv(p0.o, s0), ...uv(p1.o, s0), ...uv(p1.o, s1), ...uv(p0.o, s1)] : null);
      else quad(road ? asph : conc, p0.b, p1.b, p1.a, p0.a, 0, 1, 0, road ? WHITE : CONC, road ? [...uv(p0.o, s1), ...uv(p1.o, s1), ...uv(p1.o, s0), ...uv(p0.o, s0)] : null);
    }
  }
  // piers
  if (r.k === 'b' && !r.f && st.L > 40 && (!r.ov || r.oc)) {
    const bed = r.rv && st.bed !== undefined ? st.bed : null, np = Math.max(1, Math.round(st.L / 30)) ;
    for (let i = 1; i < np + 0; i++) {
      const s = st.L * i / np, k = (() => { let q = 1; while (q < n - 1 && st.cum[q] < s) q++; return q; })();
      const t = (s - st.cum[k - 1]) / ((st.cum[k] - st.cum[k - 1]) || 1), x = p[2 * k - 2] + (p[2 * k] - p[2 * k - 2]) * t, z = p[2 * k - 1] + (p[2 * k + 1] - p[2 * k - 1]) * t;
      const top = yAt(st, s) - SLAB, bot = bed !== null ? bed - 0.3 : rawGround(x, z) - 0.3;
      if (top - bot < 1.5) continue;
      if (r.oc && r.oc.some(c => Math.abs(s - c) < PLATEAU + 6)) continue;   // a pier never stands on the road that passes under a flyover
      const tx = T[k][0], tz = T[k][1], nx = -tz, nz = tx, hl = 0.8, hn = po - 0.8;
      const c = (a, b) => [x + tx * a + nx * b, 0, z + tz * a + nz * b];
      const crn = [c(-hl, -hn), c(hl, -hn), c(hl, hn), c(-hl, hn)];
      for (let q = 0; q < 4; q++) {
        const a = crn[q], b = crn[(q + 1) % 4], ex = b[0] - a[0], ez = b[2] - a[2], l = hh(ex, ez), pnx = ez / l, pnz = -ex / l;
        quad(conc, [a[0], bot, a[2]], [b[0], bot, b[2]], [b[0], top, b[2]], [a[0], top, a[2]], pnx, 0, pnz, CONC2, null, 0.9);
      }
    }
  }
  if (r.f) footSteel(st, conc, po);
  mats();
  const mc = conc.mesh(matConc), ma = asph.mesh(matAsph);
  mc.castShadow = true; mc.receiveShadow = true; ma.receiveShadow = true;
  g.add(mc, ma);
  addRiver(st, g);
  return g;
}
function addRiver(st, g) {
  const r = st.rec;
  // the river: a bed strip and the water, under the deck
  if (r.rv) {
    const water = riverStrip(), bedb = riverStrip();
    for (const rv of r.rv) {
      const m = rv.length / 2, on = new Uint8Array(m), he = r.rw / 2 + 1, hw = r.rw * .4;
      const bed = st.chans?.find(q => q.pts === rv)?.bedY;
      for (let k = 0; k + 1 < m; k++) {
        const ax = rv[2 * k], az = rv[2 * k + 1], bx = rv[2 * k + 2], bz = rv[2 * k + 3], l = hh(bx - ax, bz - az) || 1, nx = -(bz - az) / l, nz = (bx - ax) / l;
        const ca = bed?.[k] ?? 0, cb = bed?.[k+1] ?? 0;
        if (waterHangs(ax, az, ca) || waterHangs(bx, bz, cb)) continue;   // past the end of the trench the water would hang in the air
        // ... and so would its edges where the valley side falls away below the bed (the pool of the Oreto under Ponte Corleone ended as a slab in the air)
        if (waterHangs(ax + nx * he, az + nz * he, ca - 0.6) || waterHangs(ax - nx * he, az - nz * he, ca - 0.6) || waterHangs(bx + nx * he, bz + nz * he, cb - 0.6) || waterHangs(bx - nx * he, bz - nz * he, cb - 0.6)) continue;
        on[k] = 1;
      }
      // the water and its bed narrow to a point over the last two stretches of each run: the pool ended in a blunt rectangle on the valley floor
      const fac = k => { let f = 1; for (const d of [1, 2]) { if (!(k - d >= 0 && on[k - d])) f = Math.min(f, (d - 1) / 2); if (!(k + d - 1 < m - 1 && on[k + d - 1])) f = Math.min(f, (d - 1) / 2); } return f; };
      // Share each cross-section between consecutive visible spans.
      // UVs follow distance along the stream, independent of sample spacing.
      let distance = 0;
      for (let k = 0; k < m; k++) {
        const x = rv[2*k], z = rv[2*k+1];
        if (k) distance += hh(x - rv[2*k-2], z - rv[2*k-1]);
        if (!on[k-1] && !on[k]) continue;
        const a = 2 * Math.max(0,k-1), b = 2 * Math.min(m-1,k+1);
        const dx = rv[b] - rv[a], dz = rv[b+1] - rv[a+1], len = hh(dx,dz) || 1;
        const scale = fac(k), nx = -dz / len, nz = dx / len, y = bed?.[k] ?? 0;
        water.section(x,z,nx*hw*scale,nz*hw*scale,y+WATER_UP,distance/18,!on[k-1]);
        bedb.section(x,z,nx*he*scale,nz*he*scale,y+.04,distance/9,!on[k-1]);
      }
    }
    const mw = water.mesh(true), mb = bedb.mesh(false);
    mw.renderOrder = 2;
    mb.receiveShadow = true;
    g.add(mb, mw);
  }
}
let matLamp = null;
const idHash = s => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return (h >>> 0) / 4294967296; };
function buildTunnel(st, cut = st.cut) {
  const r = st.rec, g = new THREE.Group(); g.name = 'struct_' + r.id;
  const { Q, seg, hw, W } = cut, m = Q.length, buf = new DeckBuf(), road = new DeckBuf(), lamps = new DeckBuf(), M = TEX.asphalt.metres;
  // the concrete (src/walls/wall-tex.js, concreteMaterial): a warm grey, a little warmer or cooler, lighter or darker from tunnel to tunnel; the texture darkens it to about the old flat grey
  const h0 = idHash(r.id), h1 = idHash(r.id + ':s'), tone = 0.95 + 0.1 * h0;
  const conc = (hex) => new THREE.Color(hex).lerp(new THREE.Color(hex).offsetHSL(-0.02, -0.03, 0), h1).multiplyScalar(tone);
  const white = new THREE.Color(1, 1, 1), wallC = conc('#d6d2c8'), portC = conc('#dedad1'), capC = conc('#c8c4ba'), band = conc('#aaa69b'), ceil = conc('#9c988f'), lampC = new THREE.Color('#ffe2a8');
  const A = (q, o, y) => [q.x + q.nx * o, y, q.z + q.nz * o];
  // Match the exposed infill between Crispi's independently meshed lanes to the road.
  const infill = st.median?.length ? new THREE.Color(.39,.44,.5) : white;
  const rawAt = (x, z, q) => { const v = rawGround(x, z); return v === undefined ? q.g : v; };   // (a tile not loaded yet: the baked ground)
  const flat = (b, a0, a1, b1, b0, col) => quad(b, a0, a1, b1, b0, 0, 1, 0, col, [a0[0] / M, a0[2] / M, a1[0] / M, a1[2] / M, b1[0] / M, b1[2] / M, b0[0] / M, b0[2] / M]);   // (world uvs: two floors that overlap match)
  // the concrete's coordinates at every vertex of buf, in metres: [along the wall, above its foot, below its top, dirt] (the foot is 0.3 m under the road, so the road meets a wall at 0.3)
  const cc = [];
  const cq = (a, b, c, d, nx, ny, nz, col, ua, ub, uc, ud, k = 1) => {   // quad() with the concrete's coordinates at its corners
    quad(buf, a, b, c, d, nx, ny, nz, col, ZERO_UV, k);
    cc.push(...ua, ...ub, ...uc, ...ud);
  };
  const TOPS = 6, NOTOP = 9;   // horizontal faces: up the layer, clear of the foot; and no streaks
  const sideU = sg => (sg > 0 ? 0 : 211.7) + h0 * 97;   // the two walls of a cutting, and two tunnels, are not the same stretch of the texture
  // the top of the wall on side sg at vertex q: the ground just outside it, plus the parapet
  // (under a bridge's deck the wall is its abutment: it stops under the girders)
  // (... and where the bridge's own road comes to the deck the wall has no parapet: its coping lay across the road at both ends of the deck, Piazza Tredici Vittime)
  const onApproach = (x, z) => onAnyApproach(x, z);
  const topAt = (q, sg) => { const x = q.x + q.nx * sg * (W + 0.3), z = q.z + q.nz * sg * (W + 0.3), t = rawAt(x, z, q), dk = r.k === 'b' ? deckAt(q.x + q.nx * sg * hw, q.z + q.nz * sg * hw) : NaN; return dk === dk ? [Math.max(q.f + 1, Math.min(t + parOf(t - q.f), dk - GIRDER)), t] : onApproach(q.x + q.nx * sg * W, q.z + q.nz * sg * W) ? [t - 0.04, t] : [t + parOf(t - q.f), t]; };
  // A parallel cutting can suppress just one side. Track the built faces so
  // their end caps cannot stand alone in the neighbouring carriageway.
  const wallSides = new Uint8Array(m - 1);
  let nextLamp = 6;
  const IN = q => inTiles(q.x, q.z);   // (see initStructs)
  for (let k = 0; k + 1 < m; k++) {
    const a = Q[k], b = Q[k + 1], s = seg[k];
    if (!IN(a) || !IN(b)) continue;
    const fw = s === 1 ? W + 0.05 : hw;   // (an open cutting's floor runs under its walls: where the cutting is too shallow for a wall the strip under it was a hole to the sky)
    // The A29 lining includes a marked floor. A second, depth-biased road
    // surface covered that paint from about 25 metres ahead of a driver.
    if (a.t && b.t && linedBore(r)) { /* supplied by finishTunnel */ }
    else if (a.t && b.t) flat(road, A(a, -fw, a.f + 0.01), A(a, fw, a.f + 0.01), A(b, fw, b.f + 0.01), A(b, -fw, b.f + 0.01), white);   // the tunnel's road, covered or open
    else if (s === 1) for (const [o0, o1] of [[-fw, 0], [0, fw]]) {   // the floor of a ramp's cutting, under the street layers (carved ground: what the car drives on)
      const y = (q, o0) => { const o = Math.max(-hw + 0.1, Math.min(hw - 0.1, o0)), x = q.x + q.nx * o, z = q.z + q.nz * o; return carve(x, z, rawAt(x, z, q)) - 0.02; };   // (heights from inside the cutting: past the wall the carve is the street above)
      flat(road, A(a, o0, y(a, o0)), A(a, o1, y(a, o1)), A(b, o1, y(b, o1)), A(b, o0, y(b, o0)), infill);
    }
    if (s === 2) {   // covered: lining, ceiling, lamps
      for (const sg of [1, -1]) {
        const o = hw * sg, ua = a.s + sideU(sg), ub = b.s + sideU(sg), L = (u, y) => [u, y + 0.3, TUN_H - y, 0.5];
        cq(A(a, o, a.f), A(b, o, b.f), A(b, o, b.f + TUN_H), A(a, o, a.f + TUN_H), -a.nx * sg, 0, -a.nz * sg, wallC, L(ua, 0), L(ub, 0), L(ub, TUN_H), L(ua, TUN_H), 0.95);
        cq(A(a, o, a.f + 0.9), A(b, o, b.f + 0.9), A(b, o, b.f + 1.15), A(a, o, a.f + 1.15), -a.nx * sg, 0, -a.nz * sg, band, L(ua, 0.9), L(ub, 0.9), L(ub, 1.15), L(ua, 1.15), 0.9);
      }
      const C = (u, o) => [u + h0 * 97, TOPS + o + hw, NOTOP, 0.3];
      cq(A(a, -hw, a.f + TUN_H), A(a, hw, a.f + TUN_H), A(b, hw, b.f + TUN_H), A(b, -hw, b.f + TUN_H), 0, -1, 0, ceil, C(a.s, -hw), C(a.s, hw), C(b.s, hw), C(b.s, -hw), 0.8);
      while (nextLamp < a.s) nextLamp += 12;
      for (; nextLamp <= b.s; nextLamp += 12) {   // lamps every 12 m, two rows
        const t = (nextLamp - a.s) / ((b.s - a.s) || 1), x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, y = a.f + (b.f - a.f) * t + TUN_H - 0.05, tx = a.nz, tz = -a.nx;
        for (const o of [-hw * 0.45, hw * 0.45]) {
          const c = (a2, b2) => [x + a.nx * (o + a2) + tx * b2, y, z + a.nz * (o + a2) + tz * b2];
          quad(lamps, c(-0.25, -0.5), c(0.25, -0.5), c(0.25, 0.5), c(-0.25, 0.5), 0, -1, 0, lampC, null, 1);
        }
      }
    } else if (s === 0 && a.t && b.t) for (const sg of [1, -1]) {   // the tunnel's line at or over the ground: a low wall, where its lining stops a car
      const o = hw * sg, ua = a.s + sideU(sg), ub = b.s + sideU(sg);
      cq(A(a, o, a.f - 0.3), A(b, o, b.f - 0.3), A(b, o, b.f + 0.6), A(a, o, a.f + 0.6), -a.nx * sg, 0, -a.nz * sg, wallC, [ua, 0, 0.9, 1], [ub, 0, 0.9, 1], [ub, 0.9, 0, 1], [ua, 0.9, 0, 1], 0.95);
    } else if (s === 1) for (const sg of [1, -1]) {   // open cutting: a retaining wall each side, its coping a parapet over the ground beside it
      const mx = (a.x + b.x) / 2 + (a.nx + b.nx) / 2 * sg * hw, mz = (a.z + b.z) / 2 + (a.nz + b.nz) / 2 * sg * hw;
      if (inOtherCut(cut.cid, mx, mz)) continue;   // inside the next carriageway's cutting
      wallSides[k] |= sg > 0 ? 1 : 2;
      const [ta, ga] = topAt(a, sg), [tb, gb] = topAt(b, sg), o = hw * sg, O = W * sg, nx = a.nx * sg, nz = a.nz * sg, ua = a.s + sideU(sg), ub = b.s + sideU(sg);
      const ha = ta - (a.f - 0.3), hb = tb - (b.f - 0.3);   // the wall's height from its foot
      cq(A(a, o, a.f - 0.3), A(b, o, b.f - 0.3), A(b, o, tb), A(a, o, ta), -nx, 0, -nz, wallC, [ua, 0, ha, 1], [ub, 0, hb, 1], [ub, hb, 0, 1], [ua, ha, 0, 1]);
      cq(A(a, o, ta), A(b, o, tb), A(b, O, tb), A(a, O, ta), 0, 1, 0, capC, [ua, TOPS, NOTOP, 0.3], [ub, TOPS, NOTOP, 0.3], [ub, TOPS + 0.5, NOTOP, 0.3], [ua, TOPS + 0.5, NOTOP, 0.3]);
      // Deep urban cuts have a raised toe, drainage channel and a coping
      // reveal. Fold all three into the wall's existing textured batch.
      if (r.k === 'b' && !/^(motorway|trunk)/.test(r.hw) && hw >= 3.5 && Math.min(ha,hb)>1.6) {
        const strip=(p,v,l,h,color,shade,up=false,top=false)=>{
          const aa=top?ta:a.f,bb=top?tb:b.f;
          cq(A(a,o-p*sg,aa+v),A(b,o-p*sg,bb+v),A(b,o-l*sg,bb+h),A(a,o-l*sg,aa+h),
            up?0:-nx,up?1:0,up?0:-nz,color,[ua,1,3,.65],[ub,1,3,.65],[ub,1.3,3,.65],[ua,1.3,3,.65],shade);
        };
        strip(.35,-.25,.35,.22,band,.64);
        strip(.35,.22,0,.28,capC,1,true);
        strip(.012,.30,.012,.43,band,.41);
        strip(.048,-.25,.048,-.16,band,.55,false,true);
        strip(.052,-.16,.052,-.008,capC,1.12,false,true);
      }
      const oa = ta - ga + 0.6, ob = tb - gb + 0.6;   // the outer face, from 0.6 m under the ground beside the cutting: its foot band at the ground
      cq(A(a, O, ga - 0.6), A(b, O, gb - 0.6), A(b, O, tb), A(a, O, ta), nx, 0, nz, wallC, [ua + 0.5, 0.3, oa, 0.7], [ub + 0.5, 0.3, ob, 0.7], [ub + 0.5, ob + 0.3, 0, 0.7], [ua + 0.5, oa + 0.3, 0, 0.7], 0.95);
      if (ta < ga - 0.05 || tb < gb - 0.05) cq(A(a, O, Math.min(ta, ga)), A(b, O, Math.min(tb, gb)), A(b, O, gb), A(a, O, ga), -nx, 0, -nz, wallC, [ua, 0, 0.5, 1], [ub, 0, 0.5, 1], [ub, 0.5, 0, 1], [ua, 0.5, 0, 1], 0.9);   // an abutment's top is under the girders, below the ground behind it: the earth's face over it, or the strip beside a narrow deck was open
    }
  }
  // the ends of the walls where a cutting runs out at the ground
  for (let k = 0; k < m; k++) {
    const before = k > 0 ? seg[k - 1] : -1, after = k + 1 < m ? seg[k] : -1;
    if ((before === 1) === (after === 1) || before === 2 || after === 2 || !IN(Q[k])) continue;
    if (Q[k].open) continue;   // the cutting goes on as the next bridge's (tools/bridge_profiles.py)
    const q = Q[k], tx = q.nz, tz = -q.nx;
    for (const sg of [1, -1]) {
      if (!(wallSides[before === 1 ? k - 1 : k] & (sg > 0 ? 1 : 2))) continue;
      const [t] = topAt(q, sg), u = q.s + sideU(sg), h = t - (q.f - 0.3);
      cq(A(q, hw * sg, q.f - 0.3), A(q, W * sg, q.f - 0.3), A(q, W * sg, t), A(q, hw * sg, t), before === 1 ? tx : -tx, 0, before === 1 ? tz : -tz, wallC, [u, 0, h, 1], [u + 0.5, 0, h, 1], [u + 0.5, h, 0, 1], [u, h, 0, 1], 0.95);
    }
  }
  // portals: where the cutting meets the covered tunnel, two piers and a lintel, and over them a concrete headwall up to the ground and its parapet; the same concrete as the walls, a little cleaner
  for (let k = 0; k < m; k++) {
    const before = k > 0 ? seg[k - 1] : -1, after = k + 1 < m ? seg[k] : -1;
    if ((before === 2) === (after === 2) || !IN(Q[k])) continue;
    const q = Q[k], nb = after === 2 ? 1 : -1, fx = q.nz * nb, fz = -q.nx * nb;   // from the portal into the tunnel
    const c = (o, y, d) => [q.x + q.nx * o + fx * d, y, q.z + q.nz * o + fz * d];
    const yl = q.f + TUN_H, yh = yl + 1.1, foot = q.f - 0.3;
    const N = 4, os = [], ts = [], gs = [];
    for (let i = 0; i <= N; i++) { const o = -W + 2 * W * i / N, p = c(o, 0, 0.5), t = rawAt(p[0], p[2], q); os.push(o); gs.push(t); ts.push(Math.max(yh, t + CUT_PAR)); }
    const pu = o => o * nb + W + h0 * 53;   // across the face, the same way whichever end
    const P = (o, y, d = 0.55) => [pu(o), y - foot, lin(os, ts, o) - y, d];   // a point of the face: streaks from the headwall's coping run down over the lintel
    const T = (o, d) => [pu(o), TOPS + d, NOTOP, 0.3];
    const box = (x0, x1, y0, y1) => { // a slab across the width between lateral offsets x0..x1 and heights y0..y1, 0.9 m deep
      cq(c(x0, y0, 0), c(x1, y0, 0), c(x1, y1, 0), c(x0, y1, 0), -fx, 0, -fz, portC, P(x0, y0), P(x1, y0), P(x1, y1), P(x0, y1));
      cq(c(x0, y1, 0), c(x1, y1, 0), c(x1, y1, 0.9), c(x0, y1, 0.9), 0, 1, 0, capC, T(x0, 0), T(x1, 0), T(x1, 0.9), T(x0, 0.9));
    };
    box(-W, -hw + 0.1, q.f, yh); box(hw - 0.1, W, q.f, yh);   // piers
    box(-W, W, yl, yh);                                        // lintel
    for (let i = 0; i < N; i++) {
      const o0 = os[i], o1 = os[i + 1], mid = c((o0 + o1) / 2, 0, 0.45);
      if (ts[i] <= yh + 0.01 && ts[i + 1] <= yh + 0.01) continue;
      if (inOtherCut(cut.cid, mid[0], mid[2])) continue;
      cq(c(o0, yh, 0), c(o1, yh, 0), c(o1, ts[i + 1], 0), c(o0, ts[i], 0), -fx, 0, -fz, portC, P(o0, yh), P(o1, yh), P(o1, ts[i + 1]), P(o0, ts[i]), 0.95);   // face
      cq(c(o0, ts[i], 0), c(o1, ts[i + 1], 0), c(o1, ts[i + 1], 0.9), c(o0, ts[i], 0.9), 0, 1, 0, capC, T(o0, 0), T(o1, 0), T(o1, 0.9), T(o0, 0.9));       // coping
      const b0 = Math.min(yh, gs[i] - 0.6), b1 = Math.min(yh, gs[i + 1] - 0.6);
      cq(c(o0, b0, 0.9), c(o1, b1, 0.9), c(o1, ts[i + 1], 0.9), c(o0, ts[i], 0.9), fx, 0, fz, portC, P(o0, b0, 0.7), P(o1, b1, 0.7), P(o1, ts[i + 1], 0.7), P(o0, ts[i], 0.7), 0.95);   // back (its parapet shows from above)
    }
    for (const [i, sg] of [[0, -1], [N, 1]]) {   // its ends
      const u = pu(os[i]), y0 = gs[i] - 0.6, E = (d, y) => [u + d, y - foot, ts[i] - y, 0.55];
      cq(c(os[i], y0, 0), c(os[i], y0, 0.9), c(os[i], ts[i], 0.9), c(os[i], ts[i], 0), q.nx * sg, 0, q.nz * sg, portC, E(0, y0), E(0.9, y0), E(0.9, ts[i]), E(0, ts[i]), 0.95);
    }
  }
  if (!matLamp) matLamp = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mats();
  const mt = buf.mesh(concreteMaterial()), mr = road.mesh(matAsph); mt.castShadow = true; mt.receiveShadow = true; mr.receiveShadow = true;
  mt.geometry.setAttribute('aConc', new THREE.BufferAttribute(new Float32Array(cc), 4));
  g.add(mt, mr);
  if (linedBore(r)) finishTunnel(g, cut, r);
  else if (lamps.p.length) g.add(lamps.mesh(matLamp));
  return g;
}

const WATER_UP = 0.4;
const waterHangs = (x, z, bedY) => !(rawGround(x, z) >= bedY + 0.15);   // the ground is not above the bed here: the river is not dug into anything
function disposeMeshes(st) {
  if (!st.meshes) return;
  st.meshes.parent && st.meshes.parent.remove(st.meshes);
  st.meshes.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  st.meshes = null;
}

let root = null;
export function setStructRoot(r) { root = r; }
// the ground is undefined where a near tile is still loading, and every mesh below reads it (abutments, piers, tunnel roofs): a struct that is built over
// such a point gets NaN vertices (three.js then warns "Computed radius is NaN"). It waits until its whole line has ground; its other tiles call onTileFull too.
const groundReady = st => { const p = st.rec.p; for (let k = 0; k < p.length; k += 2) if (rawGround(p[k], p[k + 1]) === undefined) return false; return true; };
// ---------- streets on the ground that the map calls a tunnel or a bridge ----------
// The street layer (src/roads/streets.js) leaves tunnels and bridges to this file. A plain street (PLAIN) and a deck taken off at a crossing (onPlain) are neither any more:
// their asphalt is laid here, a strip draped on the ground of the tiles that have streamed in.
const GROUND = new Map();   // id -> { rec, tiles, mesh }
function grounded(rec, key) { let o = GROUND.get(rec.id); if (!o) GROUND.set(rec.id, o = { rec, tiles: new Set(), mesh: null }); o.tiles.add(key); }
function groundStrip(o) {
  const r = o.rec, p = densify(r.p, 2), n = p.length / 2, hw = (r.cw || Math.max(3, r.w - 3.4)) / 2 + 0.4, M = TEX.asphalt.metres, L = [], R = [];
  let s = 0; const S2 = [];
  for (let k = 0; k < n; k++) {
    const a = Math.max(0, k - 1), b = Math.min(n - 1, k + 1), dx = p[2 * b] - p[2 * a], dz = p[2 * b + 1] - p[2 * a + 1], l = hh(dx, dz) || 1, nx = -dz / l, nz = dx / l;
    if (k) s += hh(p[2 * k] - p[2 * k - 2], p[2 * k + 1] - p[2 * k - 1]);
    const lx = p[2 * k] + nx * hw, lz = p[2 * k + 1] + nz * hw, rx = p[2 * k] - nx * hw, rz = p[2 * k + 1] - nz * hw, gl = exactGround(lx, lz), gr = exactGround(rx, rz);
    if (gl === undefined || gr === undefined) return null;   // a tile of its line is not in yet
    L.push([lx, gl + 0.07, lz]); R.push([rx, gr + 0.07, rz]); S2.push(s);
  }
  mats(); const buf = new DeckBuf();
  for (let k = 0; k + 1 < n; k++) fquad(buf, L[k], R[k], R[k + 1], L[k + 1], 0, 1, 0, WHITE, [hw / M, S2[k] / M, -hw / M, S2[k] / M, -hw / M, S2[k + 1] / M, hw / M, S2[k + 1] / M]);
  const m = buf.mesh(matAsph); m.receiveShadow = true; m.name = 'plain_' + r.id; return m;
}
function groundStrips() { if (!root) return; for (const o of GROUND.values()) if (!o.mesh) { try { o.mesh = groundStrip(o); if (o.mesh) { hooks.prep?.(o.mesh); root.add(o.mesh); } } catch (e) { console.error('[bridges] strip', o.rec.id, e); } } }
function groundLeave(key) { for (const [id, o] of GROUND) { if (!o.tiles.delete(key) || o.tiles.size) continue; if (o.mesh) { o.mesh.parent && o.mesh.parent.remove(o.mesh); o.mesh.geometry && o.mesh.geometry.dispose(); } GROUND.delete(id); PLAIN.delete(id); } }
function buildMesh(st, attach = true) {
  try {
    const mesh = st.rec.k === 'b' ? buildDeck(st) : st.cut ? buildTunnel(st) : null;
    if (!mesh) return;
    hooks.prep?.(mesh);
    st.meshes = mesh;
    if (attach) root.add(mesh);
  } catch (e) { console.error('[bridges]', st.id, e); }
}
// Share detached geometry across tiles. Only onTileFull can reveal it,
// in the same frame as the terrain cut. A neighbour may get there first.
export function* prepareTileStructures(key) {
  const mine = byTile.get(key); if (!mine || !root) return;
  for (const id of mine) {
    if (sliceOver()) yield;
    const st = S.get(id);
    if (!st || st.meshes || !(st.cut || groundReady(st))) continue;
    if (st.ys0) reheight(st);
    buildMesh(st, false);
  }
  if (sliceOver()) yield;
}
// a deck whose heights changed after it was registered (heights): its walls and its mesh again
function reheight(st) {
  if (!heights(st)) return;
  if (walls) { walls.removeTile('s' + st.id); addWalls(st); }
  if (st.meshes) {
    const attached = !!st.meshes.parent;
    disposeMeshes(st);
    if (attached && root) buildMesh(st);
  }
}
export function onTileFull(key) {
  groundStrips();
  const mine = byTile.get(key); if (!mine || !root) return;
  for (const id of mine) {
    const st = S.get(id); if (!st) continue;
    st.full.add(key);
    if (st.ys0) reheight(st);   // this tile's ground is in: the deck's clearance over it
    if (st.meshes && !st.meshes.parent) root.add(st.meshes);
    else if (!st.meshes && (st.cut || groundReady(st))) buildMesh(st);
  }
}
export function onTileDrop(key) {
  const mine = byTile.get(key); if (!mine) return;
  for (const id of mine) { const st = S.get(id); if (!st) continue; st.full.delete(key); if (!st.full.size) disposeMeshes(st); }
}

// ---------- falling off a jump bridge ----------
const track = { zone: null, on: 0, y: 0, fired: false };
export function carTick(car, ball) { // called by the sphere model every step with the ball state
  const deck = car.deck || 0;
  if (deck > 2) { // on a deck: which one?
    for (const z of LANDMARK_ZONES) for (const id of z.structs) { const st = S.get(id); if (!st) continue; const y = levelY(car.x, car.z, ball.y + 0.5); if (y === y && Math.abs(y - ball.y) < 1.5 && distSegs(st.rec.p, car.x, car.z) < st.rec.w) { track.zone = z; track.y = y; track.on = performance.now(); track.fired = false; } }
  }
  if (track.zone && !track.fired) {
    const now = performance.now();
    if (ball.air && track.y - ball.y >= track.zone.minFall && now - track.on < 6000) {
      track.fired = true;
      const detail = { id: track.zone.id, label: track.zone.label, x: car.x, z: car.z, y: ball.y, fall: track.y - ball.y };
      window.dispatchEvent(new CustomEvent('pd-landmark', { detail }));
      for (const fn of listeners) { try { fn(detail); } catch (e) { console.error(e); } }
    } else if (now - track.on > 6000) track.zone = null;
  }
}

export const structStats = () => ({ n: S.size, levels: levelGrid.size, chans: chanGrid.size });
export const dbgStruct = id => S.get(id);

// debug: per loaded river bridge, how many of its water segments near the deck would be drawn (rule 'new' = this file, 'old' = before t8)
export const waterReport = rule => { const out = []; for (const [id, st] of S) { if (!st.chans || !st.rec.rv) continue; let n = 0, tot = 0; for (const c of st.chans) for (let k = 0; k + 1 < c.n; k++) { const mx = (c.pts[2 * k] + c.pts[2 * k + 2]) / 2, mz = (c.pts[2 * k + 1] + c.pts[2 * k + 3]) / 2; if (distSegs(st.rec.p, mx, mz) > 25) continue; tot++; const hang = rule === 'old' ? (rawGround(c.pts[2 * k], c.pts[2 * k + 1]) < c.bedOld[k] + 1.2 || rawGround(c.pts[2 * k + 2], c.pts[2 * k + 3]) < c.bedOld[k + 1] + 1.2) : (waterHangs(c.pts[2 * k], c.pts[2 * k + 1], c.bedY[k]) || waterHangs(c.pts[2 * k + 2], c.pts[2 * k + 3], c.bedY[k + 1])); if (!hang) n++; } out.push({ id, n, tot }); } return out; };
