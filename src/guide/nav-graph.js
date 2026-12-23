// The city-wide routing graph of the guide (src/guide/route-guide.js): every drivable road of Palermo at once, baked from the world tiles by tools/nav/bake-nav.mjs into
// assets/nav/nav.bin (format there). The traffic graph only knows the tiles drawn in full detail (one or two in the centro), so before this the guide could only plan
// inside that patch and led towards anything farther part by part; with this a route is planned once, from the car to the place, wherever both are.
// Loaded once, on the first request (navGraph() returns null until it has arrived; it starts the download). About 430 KB over the wire, about 1 MB of typed arrays.
//
// Planning (route): A* on distance, the shortest way in metres (the owner, 8 Dec 2026: "use shortest distance, not fastest"; it used to be driving time by road class).
// The car starts on the road segment under it, the way it is heading (the other way after a U-turn, which costs a few tens of metres); one-ways are ignored except
// roundabouts (see decode); a change of direction at a junction costs a few metres, only enough to break ties so a route keeps to the road it is on instead of
// zigzagging through the alleys for the same length; a pedestrian street that traffic uses still counts several times its length, so it is taken only when there is
// no other way. The route ends at the point of the destination's road nearest the place. Every cost below is in metres (the names WRONG_S, UTURN, secs are older).
// Closures (block / unblock): a street shut for works (src/jobs/job-roadworks.js) is left out until it opens again.
// Markets (navMarkets): while the stalls are up a metre between them counts as several (src/guide/market-lanes.js), so a route goes round Ballarò, the Vucciria and the Capo
// and enters one only where the place is inside; at night, with the stalls packed away, the lanes are streets like the others.
const CLASS_V = [22, 19, 14, 12.5, 11, 9, 8, 5, 12, 12, 12, 11, 10];   // m/s by class: motorway trunk primary secondary tertiary unclassified residential living_street, the links
const V_MAX = 1, UTURN = 40, SNAP_CAR = 45, SNAP_DEST = 160, CELL = 64;   // the costs are metres, so the A* heuristic is the straight-line distance (V_MAX 1); a U-turn counts as 40 m
const TURN = [[30, 0], [60, 3], [120, 6], [181, 12]];   // [degrees of change at a junction, metres]: a tie-breaker, small next to any real detour
const WRONG_K = 0.3, WRONG_S = 30;   // a one-way driven the wrong way: at this share of the speed, plus these seconds (only where the data leaves no legal way: the baked routes ignore one-ways there altogether)

import { stallLen, MARKET_K } from './market-lanes.js';
import { FlatGrid } from '../core/flat-grid.js';

let G = null, loading = null, stalls = true;
export const navMarkets = on => { stalls = !!on; };   // src/streetlife/markets.js says when the stalls are up
export function navGraph() {
  if (!G && !loading) loading = fetch(new URL('assets/nav/nav.bin', document.baseURI)).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
    .then(b => { G = decode(b); }).catch(e => { console.warn('nav graph', e); setTimeout(() => { loading = null; }, 20000); });
  return G;
}
export const navReady = () => !!G;

function decode(buf) {
  const dv = new DataView(buf), td = new TextDecoder();
  if (td.decode(new Uint8Array(buf, 0, 4)) !== 'PDN1') throw new Error('not a nav graph');
  const nN = dv.getUint32(4, true), nE = dv.getUint32(8, true), nP = dv.getUint32(12, true);
  let o = 16;
  const NX = new Float32Array(nN), NZ = new Float32Array(nN);
  for (let i = 0; i < nN; i++) { NX[i] = dv.getInt32(o, true) / 10; NZ[i] = dv.getInt32(o + 4, true) / 10; o += 8; }
  const EA = new Uint32Array(nE), EB = new Uint32Array(nE), EL = new Float32Array(nE), EC = new Uint8Array(nE), EF = new Uint8Array(nE), EN = new Uint16Array(nE), EP = new Uint32Array(nE), EK = new Uint16Array(nE);
  for (let e = 0; e < nE; e++) { EA[e] = dv.getUint32(o, true); EB[e] = dv.getUint32(o + 4, true); EL[e] = dv.getFloat32(o + 8, true); EC[e] = dv.getUint8(o + 12); EF[e] = dv.getUint8(o + 13); EN[e] = dv.getUint16(o + 14, true); EP[e] = dv.getUint32(o + 16, true); EK[e] = dv.getUint16(o + 20, true); o += 22; }
  // One-way streets are ignored: this is a game, and a guide that refuses to cut down a one-way street to take the short way reads as a bug, not as realism. The baked flag 1
  // is cleared on every edge except roundabouts (flag 16), which stay one-way so a route never drives against the circulation of a roundabout, which would look plainly
  // wrong. Clearing it here, at load, means every later place that looks at flag 1 (the move list below, the start edge, the end edges) sees a two-way street and the
  // WRONG_K / WRONG_S detour costs never apply to a plain street. The bake itself (tools/nav/bake-nav.mjs) is untouched, so this can be switched back by deleting this loop.
  for (let e = 0; e < nE; e++) if (!(EF[e] & 16)) EF[e] &= ~1;
  const PX = new Float32Array(nP), PZ = new Float32Array(nP);
  const pBase = 16 + nN * 8 + nE * 22;
  for (let e = 0; e < nE; e++) {
    let x = Math.round(NX[EA[e]] * 10), z = Math.round(NZ[EA[e]] * 10);
    for (let k = 0; k < EK[e]; k++) { const j = EP[e] + k; x += dv.getInt16(pBase + j * 4, true); z += dv.getInt16(pBase + j * 4 + 2, true); PX[j] = x / 10; PZ[j] = z / 10; }
  }
  o = pBase + nP * 4; const nl = dv.getUint32(o, true); const names = JSON.parse(td.decode(new Uint8Array(buf, o + 4, nl)));
  // outgoing moves: [edge, +1 a to b | -1 b to a], as CSR
  // PDN1 files baked before clearance measurements only flag roads narrower than 5 m.
  const start = o + 4 + nl;
  const width = buf.byteLength >= start + nE ? new Uint8Array(buf, start, nE) : EF.map(f => f & 8 ? 40 : 80);
  const cnt = new Uint32Array(nN + 1);
  for (let e = 0; e < nE; e++) { cnt[EA[e]]++; cnt[EB[e]]++; }   // a one-way also gets its wrong way (OD -2), dear: for the data's one-way pockets with no legal way out
  const OFF = new Uint32Array(nN + 1); for (let i = 0; i < nN; i++) OFF[i + 1] = OFF[i] + cnt[i];
  const OE = new Uint32Array(OFF[nN]), OD = new Int8Array(OFF[nN]), fill = OFF.slice(0, nN);
  for (let e = 0; e < nE; e++) { OE[fill[EA[e]]] = e; OD[fill[EA[e]]++] = 1; OE[fill[EB[e]]] = e; OD[fill[EB[e]]++] = EF[e] & 1 ? -2 : -1; }
  // the shape of an edge as point indices: -1 node a, then shape points, then -2 node b; helpers below read x, z of the k-th point of edge e
  const g = { width, nN, nE, NX, NZ, EA, EB, EL, EC, EF, EN, EP, EK, PX, PZ, OFF, OE, OD, names, blocked: new Uint8Array(nE), grid: null };
  // how many times its length an edge counts while the markets are open: 1, or more by the share of it that runs between the stalls
  const MW = g.MW = new Float32Array(nE).fill(1);
  for (let e = 0; e < nE; e++) { let m = 0; for (let k = 0, n = EK[e] + 1; k < n; k++) m += stallLen(px(g, e, k), pz(g, e, k), px(g, e, k + 1), pz(g, e, k + 1)); if (m > 0 && EL[e] > 0) MW[e] = 1 + (MARKET_K - 1) * Math.min(1, m / EL[e]); }
  // spatial grid of segments for snapping: key -> [e, k, e, k, ...] (segment k from point k to k+1 of the edge)
  g.grid = new FlatGrid(add => { for (let e = 0; e < nE; e++) {
    const n = EK[e] + 2;
    for (let k = 0; k + 1 < n; k++) {
      const ax = px(g, e, k), az = pz(g, e, k), bx = px(g, e, k + 1), bz = pz(g, e, k + 1);
      for (let cx = Math.floor(Math.min(ax, bx) / CELL); cx <= Math.floor(Math.max(ax, bx) / CELL); cx++)
        for (let cz = Math.floor(Math.min(az, bz) / CELL); cz <= Math.floor(Math.max(az, bz) / CELL); cz++) {
          const key = cx * 100003 + cz; add(key, e); add(key, k);
        }
    }
  } });
  const n2 = g.nN; g.dist = new Float64Array(n2); g.prevE = new Int32Array(n2); g.prevD = new Int8Array(n2); g.seen = new Uint32Array(n2); g.stamp = 0;
  g.heap = []; g.hv = [];
  return g;
}
// the k-th point of edge e, from a (k = 0) to b (k = EK + 1)
const px = (g, e, k) => k === 0 ? g.NX[g.EA[e]] : k === g.EK[e] + 1 ? g.NX[g.EB[e]] : g.PX[g.EP[e] + k - 1];
const pz = (g, e, k) => k === 0 ? g.NZ[g.EA[e]] : k === g.EK[e] + 1 ? g.NZ[g.EB[e]] : g.PZ[g.EP[e] + k - 1];
// the planner divides a length by this, so 1 makes the cost plain metres; a pedestrian street that traffic uses (Via Maqueda) counts four times its length: only when there is no
// other way. CLASS_V (driving time by road class) is no longer used by the planner and stays only for reference, should the owner want the fastest way back.
// other way; a lane between the stalls of a market that is open counts up to eight times (MW, see decode).
const speed = (g, e) => (g.EF[e] & 32 ? 0.25 : 1) / (stalls ? g.MW[e] : 1);

// nearest segment of a usable edge to (x, z) within r: { e, k, t (metres from a along the edge), d, dx, dz (the segment's direction a to b) }
function snap(g, x, z, r, out, need) {
  let bd = r * r, found = false;
  for (let cx = Math.floor((x - r) / CELL); cx <= Math.floor((x + r) / CELL); cx++)
    for (let cz = Math.floor((z - r) / CELL); cz <= Math.floor((z + r) / CELL); cz++) {
      const c = g.grid.cell(cx * 100003 + cz); if (c < 0) continue;
      const { at, items: a } = g.grid;
      for (let i = at[c], end = at[c + 1]; i < end; i += 2) {
        const e = a[i], k = a[i + 1]; if (g.blocked[e] || g.width[e] < need) continue;
        const ax = px(g, e, k), az = pz(g, e, k), dx = px(g, e, k + 1) - ax, dz = pz(g, e, k + 1) - az, l2 = dx * dx + dz * dz;
        const u = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0, qx = ax + dx * u, qz = az + dz * u, d2 = (x - qx) ** 2 + (z - qz) ** 2;
        if (d2 < bd) { bd = d2; found = true; const l = Math.sqrt(l2) || 1; out.e = e; out.k = k; out.u = u; out.x = qx; out.z = qz; out.dx = dx / l; out.dz = dz / l; out.d = Math.sqrt(d2); }
      }
    }
  if (!found) return false;
  let t = 0; for (let k = 0; k < out.k; k++) t += Math.hypot(px(g, out.e, k + 1) - px(g, out.e, k), pz(g, out.e, k + 1) - pz(g, out.e, k));
  out.t = t + out.u * Math.hypot(px(g, out.e, out.k + 1) - px(g, out.e, out.k), pz(g, out.e, out.k + 1) - pz(g, out.e, out.k));
  return true;
}
// every usable edge with a segment within r of (x, z), its nearest point on each, sorted by distance; only those within SLACK m of the nearest, at most `max`
const SLACK = 35;
function snapMany(g, x, z, r, max, need) {
  const byE = new Map();
  for (let cx = Math.floor((x - r) / CELL); cx <= Math.floor((x + r) / CELL); cx++)
    for (let cz = Math.floor((z - r) / CELL); cz <= Math.floor((z + r) / CELL); cz++) {
      const c = g.grid.cell(cx * 100003 + cz); if (c < 0) continue;
      const { at, items: a } = g.grid;
      for (let i = at[c], end = at[c + 1]; i < end; i += 2) {
        const e = a[i], k = a[i + 1]; if (g.blocked[e] || g.width[e] < need) continue;
        const ax = px(g, e, k), az = pz(g, e, k), dx = px(g, e, k + 1) - ax, dz = pz(g, e, k + 1) - az, l2 = dx * dx + dz * dz;
        const u = l2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)) : 0, qx = ax + dx * u, qz = az + dz * u, d = Math.hypot(x - qx, z - qz);
        if (d > r) continue; const o = byE.get(e); if (!o || d < o.d) byE.set(e, { e, k, u, x: qx, z: qz, d });
      }
    }
  const list = [...byE.values()].sort((p, q) => p.d - q.d); if (!list.length) return list;
  const lim = list[0].d + SLACK, out = [];
  for (const c of list) { if (c.d > lim || out.length >= max) break; let t = 0; for (let k = 0; k < c.k; k++) t += Math.hypot(px(g, c.e, k + 1) - px(g, c.e, k), pz(g, c.e, k + 1) - pz(g, c.e, k)); c.t = t + c.u * Math.hypot(px(g, c.e, c.k + 1) - px(g, c.e, c.k), pz(g, c.e, c.k + 1) - pz(g, c.e, c.k)); out.push(c); }
  return out;
}
// direction of travel leaving node at the start of a move (edge e, dir d), and arriving at its end
function startDir(g, e, d, out) { const n = g.EK[e] + 1, k0 = d > 0 ? 0 : n, k1 = d > 0 ? 1 : n - 1, dx = px(g, e, k1) - px(g, e, k0), dz = pz(g, e, k1) - pz(g, e, k0), l = Math.hypot(dx, dz) || 1; out[0] = dx / l; out[1] = dz / l; }
function endDir(g, e, d, out) { const n = g.EK[e] + 1, k0 = d > 0 ? n - 1 : 1, k1 = d > 0 ? n : 0, dx = px(g, e, k1) - px(g, e, k0), dz = pz(g, e, k1) - pz(g, e, k0), l = Math.hypot(dx, dz) || 1; out[0] = dx / l; out[1] = dz / l; }
function turnCost(ax, az, bx, bz) {
  const ang = Math.acos(Math.max(-1, Math.min(1, ax * bx + az * bz))) * 180 / Math.PI;
  for (const [lim, s] of TURN) if (ang < lim) return s;
  return TURN[TURN.length - 1][1];
}

// metres a candidate road costs per metre it is farther from the place than the nearest one. It was half a metre: a road 40 m off across a block of houses beat the place's
// own street whenever that saved 20 m of driving, and the line's last stretch went straight through the houses (the ways back to Zunino and Gattopardo, where the lapa stuck)
const FAR_K = 2;
const S = {}, D = {}, d1 = [0, 0], d2 = [0, 0];
// A route from the car at (x, z), heading (hx, hz), to the place (tx, tz): { pts (flat x, z), len, secs, names: [[arc length, name index]...] } or null.
// opts.max: node expansions at most.
export const vehicleWidthDm = car => car.onFoot ? 0 : car.navWidthDm ?? 22;
export function navRoute(x, z, hx, hz, tx, tz, opts = {}) {
  const g = G; if (!g) return null;
  const need = opts.widthDm ?? 22;
  // Prefer room to turn, but keep tight, passable access roads for local destinations.
  const pace = e => speed(g, e) * (need && g.width[e] < need + 20 ? 0.45 + 0.0275 * (g.width[e] - need) : 1);
  if (!snap(g, x, z, SNAP_CAR, S, need) && !snap(g, x, z, SNAP_CAR * 3, S, need)) return null;   // the car is placed on the nearest road of the game, which may be a square or a lane the routing graph leaves out
  let DC = snapMany(g, tx, tz, SNAP_DEST, 6, need);
  // Free pins can be on the beach, a pier or a trail. Only expand the
  // destination lookup on a miss, never the road under the driver.
  if (!DC.length && opts.pin) DC = snapMany(g, tx, tz, 1000, 6, need);
  if (!DC.length) return null;
  D.x = tx; D.z = tz;
  const d0 = DC[0].d, hSlack = DC[DC.length - 1].d;
  const st = ++g.stamp, dist = g.dist, prevE = g.prevE, prevD = g.prevD, seen = g.seen, heap = g.heap, hv = g.hv; heap.length = hv.length = 0;
  const push = (f, n) => { heap.push(n); hv.push(f); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (hv[p] <= hv[i]) break; [hv[p], hv[i]] = [hv[i], hv[p]]; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
  const pop = () => { const n = heap[0], lastN = heap.pop(), lastF = hv.pop(); if (heap.length) { heap[0] = lastN; hv[0] = lastF; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < heap.length && hv[l] < hv[m]) m = l; if (r < heap.length && hv[r] < hv[m]) m = r; if (m === i) break; [hv[m], hv[i]] = [hv[i], hv[m]]; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return n; };
  const hOf = n => Math.max(0, Math.hypot(g.NX[n] - D.x, g.NZ[n] - D.z) - hSlack) / V_MAX;
  const relax = (n, c, pe, pd) => { if (seen[n] !== st || c < dist[n]) { seen[n] = st; dist[n] = c; prevE[n] = pe; prevD[n] = pd; push(c + hOf(n), n); } };
  // the start: along the car's edge to either end, the way the car heads (the other way on a two-way road, after a U-turn)
  const se = S.e, sl = g.EL[se], sv = pace(se), fwd = hx * S.dx + hz * S.dz >= 0, oneWay = g.EF[se] & 1;
  const aheadB = (sl - S.t) / sv, aheadA = S.t / sv;
  if (fwd) { relax(g.EB[se], aheadB, -1, 1); relax(g.EA[se], oneWay ? S.t / (sv * WRONG_K) + WRONG_S + UTURN : aheadA + UTURN, -1, -1); }
  else { relax(g.EA[se], oneWay ? S.t / (sv * WRONG_K) + WRONG_S : aheadA, -1, -1); relax(g.EB[se], aheadB + UTURN, -1, 1); }   // on a one-way the wrong way round: turn and go with it (or, dearly, carry on)
  // the end: each candidate road of the place, from either end it can be entered from; a farther road from the place costs a little (half a metre a metre)
  const ends = new Map();   // node -> [[cost from the node to the place, candidate, 1 entered at a | -1 at b]]
  const addEnd = (n, c, ci, d) => { let l = ends.get(n); if (!l) ends.set(n, l = []); l.push([c, ci, d]); };
  DC.forEach((c, ci) => { const v = pace(c.e), pen = (c.d - d0) * FAR_K; addEnd(g.EA[c.e], c.t / v + pen, ci, 1); addEnd(g.EB[c.e], g.EF[c.e] & 1 ? (g.EL[c.e] - c.t) / (v * WRONG_K) + WRONG_S + pen : (g.EL[c.e] - c.t) / v + pen, ci, -1); });
  let best = Infinity, bestEnd = -1, bestC = 0, bestD = 1;
  // a candidate on the car's own edge, ahead of it the right way: no search needed
  DC.forEach((c, ci) => { if (c.e !== se) return; const pen = (c.d - d0) * FAR_K;
    if (fwd && c.t >= S.t && (c.t - S.t) / sv + pen < best) { best = (c.t - S.t) / sv + pen; bestEnd = -2; bestC = ci; }
    else if (!fwd && !oneWay && c.t <= S.t && (S.t - c.t) / sv + pen < best) { best = (S.t - c.t) / sv + pen; bestEnd = -3; bestC = ci; } });
  const max = opts.max || 60000; let exp = 0;
  while (heap.length) {
    const f = hv[0]; if (f >= best) break;
    const u = pop(); if (f - hOf(u) > dist[u] + 1e-6) continue;
    if (++exp > max) break;
    // reaching the place from u along the destination edge
    const en = ends.get(u); if (en) for (const [c, ci, d] of en) if (dist[u] + c < best) { best = dist[u] + c; bestEnd = u; bestC = ci; bestD = d; }
    const pe = prevE[u], pd = prevD[u];
    if (pe >= 0) endDir(g, pe, pd, d1); else { d1[0] = pd > 0 ? S.dx : -S.dx; d1[1] = pd > 0 ? S.dz : -S.dz; }   // a start node: the way the car goes along its edge (after the U-turn, if any)
    for (let i = g.OFF[u]; i < g.OFF[u + 1]; i++) {
      const e = g.OE[i], dd = g.OD[i]; if (g.blocked[e] || g.width[e] < need) continue;
      const d = dd > 0 ? 1 : -1, wrong = dd === -2;
      startDir(g, e, d, d2);
      const v = d > 0 ? g.EB[e] : g.EA[e];
      relax(v, dist[u] + (wrong ? g.EL[e] / (pace(e) * WRONG_K) + WRONG_S : g.EL[e] / pace(e)) + turnCost(d1[0], d1[1], d2[0], d2[1]), e, d);
    }
  }
  if (bestEnd === -1) return null;
  // the line: car point, along its edge to the first node, the edges, along the destination edge to the place
  const pts = [S.x, S.z], segs = [];
  const pushEdge = (e, d, from, to) => {   // points of edge e strictly after arc length `from` and up to `to` (along the direction d), then the point at `to`
    const n = g.EK[e] + 1; let s = 0; const L = g.EL[e];
    const idx = [], arc = []; for (let k = 0; k <= n; k++) { if (k) s += Math.hypot(px(g, e, k) - px(g, e, k - 1), pz(g, e, k) - pz(g, e, k - 1)); idx.push(k); arc.push(s); }
    const sc = arc[n] > 0 ? L / arc[n] : 1;
    const A = d > 0 ? from : L - from, B = d > 0 ? to : L - to;   // in a-to-b arc length
    const lo = Math.min(A, B), hi = Math.max(A, B), list = [];
    for (let k = 0; k <= n; k++) { const s2 = arc[k] * sc; if (s2 > lo + 0.3 && s2 < hi - 0.3) list.push(k); }
    if (d < 0) list.reverse();
    for (const k of list) pts.push(px(g, e, k), pz(g, e, k));
    const end = pointAt(g, e, B); pts.push(end[0], end[1]);
  };
  const C = DC[bestC], de = C.e, dl = g.EL[de];
  if (bestEnd === -2 || bestEnd === -3) { pushEdge(se, bestEnd === -2 ? 1 : -1, bestEnd === -2 ? S.t : sl - S.t, bestEnd === -2 ? C.t : sl - C.t); }
  else {
    const chain = []; for (let n = bestEnd; prevE[n] >= 0; n = prevD[n] > 0 ? g.EA[prevE[n]] : g.EB[prevE[n]]) chain.push([prevE[n], prevD[n]]);
    chain.reverse();
    const first = chain.length ? (chain[0][1] > 0 ? g.EA[chain[0][0]] : g.EB[chain[0][0]]) : bestEnd;
    const sd = first === g.EB[se] ? 1 : -1;   // which end of the start edge the car drives to
    if (sd > 0) pushEdge(se, 1, S.t, sl); else pushEdge(se, -1, sl - S.t, sl);
    segs.push([0, g.EN[se]]);
    for (const [e, d] of chain) { segs.push([pts.length / 2 - 1, g.EN[e]]); pushEdge(e, d, 0, g.EL[e]); }
    segs.push([pts.length / 2 - 1, g.EN[de]]);
    if (bestD > 0) pushEdge(de, 1, 0, C.t); else pushEdge(de, -1, 0, dl - C.t);
  }
  let len = 0; for (let i = 2; i < pts.length; i += 2) len += Math.hypot(pts[i] - pts[i - 2], pts[i + 1] - pts[i - 1]);
  return { pts, len, secs: best, expanded: exp, names: segs };
}
function pointAt(g, e, s) {   // the point at arc length s from a along edge e
  const n = g.EK[e] + 1; let acc = 0;
  for (let k = 0; k < n; k++) {
    const ax = px(g, e, k), az = pz(g, e, k), bx = px(g, e, k + 1), bz = pz(g, e, k + 1), l = Math.hypot(bx - ax, bz - az);
    if (acc + l >= s || k === n - 1) { const u = l ? Math.max(0, Math.min(1, (s - acc) / l)) : 0; return [ax + (bx - ax) * u, az + (bz - az) * u]; }
    acc += l;
  }
  return [g.NX[g.EB[e]], g.NZ[g.EB[e]]];
}

// Closures: the edges within r m of (x, z) whose direction is along (dx, dz) (0, 0: any) are left out until unblock(token)
let tokens = 0; const closed = new Map();
export function navBlock(x, z, r, dx = 0, dz = 0) {
  const g = navGraph(); if (!g) return 0;
  const list = [], seenE = new Set();
  for (let cx = Math.floor((x - r) / CELL); cx <= Math.floor((x + r) / CELL); cx++)
    for (let cz = Math.floor((z - r) / CELL); cz <= Math.floor((z + r) / CELL); cz++) {
      const c = g.grid.cell(cx * 100003 + cz); if (c < 0) continue;
      const { at, items: a } = g.grid;
      for (let i = at[c], end = at[c + 1]; i < end; i += 2) {
        const e = a[i], k = a[i + 1]; if (seenE.has(e)) continue;
        const ax = px(g, e, k), az = pz(g, e, k), sx = px(g, e, k + 1) - ax, sz = pz(g, e, k + 1) - az, l2 = sx * sx + sz * sz;
        const u = l2 ? Math.max(0, Math.min(1, ((x - ax) * sx + (z - az) * sz) / l2)) : 0;
        if ((x - ax - sx * u) ** 2 + (z - az - sz * u) ** 2 > r * r) continue;
        if ((dx || dz) && Math.abs(sx * dx + sz * dz) / (Math.sqrt(l2) || 1) < 0.7) continue;   // a cross street at the works is not shut
        seenE.add(e); list.push(e); g.blocked[e]++;
      }
    }
  if (!list.length) return 0;
  const t = ++tokens; closed.set(t, list); return t;
}
export function navUnblock(t) { const g = G, list = closed.get(t); if (!g || !list) return; for (const e of list) if (g.blocked[e]) g.blocked[e]--; closed.delete(t); }
export const navDebug = () => G && { nodes: G.nN, edges: G.nE, points: G.PX.length, closed: closed.size };
