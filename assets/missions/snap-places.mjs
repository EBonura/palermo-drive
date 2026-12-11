// Bakes src/events/event-routes.js from src/events/event-places.js and assets/missions/lines.js, using the world tiles (world/tiles/*.json).
//   node assets/missions/snap-places.mjs            (about a minute; prints the resolved places)
// For every event place: the nearest drivable road point (and the road's direction, width and name), the baked taxi routes, the hunt items and the
// hunt items of every food place (ten, close together: the scooter chase was taken out), and the race tracks. Nothing here runs in the game.
import fs from 'fs';
import path from 'path';
import { ROOT, loadNet, snap, nodeNear, route, pts, plen, simplify, simplifyClear, reachTo, proj } from './roadnet.mjs';
import { FOOD_PLACES, TAXI_DESTS, FARE_SPOTS, PULLE_DEST, URGENT, RACES, RAVE, HORNS, DUMP, PENNA } from '../../src/events/event-places.js';
import { DESTS } from './lines.js';
import { stallLen, MARKET_K } from '../../src/guide/market-lanes.js';

const net = loadNet();   // the roads the game builds (assets/missions/roadnet.mjs BUILT): routes run on these
const netAll = loadNet({ built: false });   // every road of the tiles: a place stays where it is (the snap), even when the road it is on is one the game does not build; the check (tools/route-check) then flags it
console.log('network', net.nodes.length, 'nodes', net.edges.length, 'edges');
const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
const hash = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
const rng = seed => { let s = seed || 1; return () => (s = Math.imul(s ^ (s >>> 15), 2246822507) >>> 0, (s & 0xffffff) / 0x1000000); };

const SNAP = {}, ROUTES = {}, HUNT = {}, TRACKS = {}, report = [];
function place(id, lat, lon, name) {
  const [x, z] = proj(lat, lon), s = snap(netAll, x, z, name ? { name } : {});
  SNAP[id] = [r1(s.x), r1(s.z), r2(s.dx), r2(s.dz), s.w, s.n || ''];
  report.push({ id, road: s.n || '(unnamed ' + s.k + ')', off: Math.round(s.d), x: r1(s.x), z: r1(s.z) });
  return s;
}
const flat = P => P.flatMap(p => [r1(p[0]), r1(p[1])]);
const nodeOf = s => nodeNear(net, s);

// ---- food places: snapped point and the hunt items around it, ten of them within about 200 m, in a loop of the neighbourhood
const pointsAround = (cx, cz, r0, r1_) => {
  const out = [];
  for (const e of net.edges) {
    if (!net.main(e.a) || e.r.w < 5) continue;
    const A = net.nodes[e.a], B = net.nodes[e.b], n = Math.max(1, Math.round(e.l / 25));
    for (let k = 0; k <= n; k++) {
      const t = k / n, x = A[0] + (B[0] - A[0]) * t, z = A[1] + (B[1] - A[1]) * t, d = Math.hypot(x - cx, z - cz);
      if (d >= r0 && d <= r1_) out.push({ x, z, d, ang: Math.atan2(z - cz, x - cx), w: e.r.w, e });
    }
  }
  return out;
};
for (const f of FOOD_PLACES) {
  const s = place('food:' + f.id, f.lat, f.lon, f.onStreet);
  const rnd = rng(hash(f.id)), N = 10, back = reachTo(net, nodeNear(net, s)), cands = pointsAround(s.x, s.z, 50, 230).filter(c => back[c.e.b] || (!c.e.one && back[c.e.a])), chosen = [];   // only where the way back to the place exists (one-ways obeyed)
  const near = (c, d) => chosen.every(q => Math.hypot(q.x - c.x, q.z - c.z) >= d);
  const radii = [80, 130, 190];
  for (let k = 0; k < N; k++) {
    const a0 = -Math.PI + (k / N) * 2 * Math.PI, a1 = a0 + 2 * Math.PI / N, want = radii[k % 3];
    const inSec = cands.filter(c => c.ang >= a0 && c.ang < a1 && near(c, 40));
    if (inSec.length) { inSec.sort((p, q) => Math.abs(p.d - want) - Math.abs(q.d - want)); chosen.push(inSec[Math.min(inSec.length - 1, Math.floor(rnd() * 2))]); }
  }
  for (let spacing = 40; chosen.length < N && spacing >= 20; spacing -= 10) {
    const rest = cands.filter(c => near(c, spacing)); rest.sort(() => rnd() - 0.5);
    while (chosen.length < N && rest.length) { const c = rest.pop(); if (near(c, spacing)) chosen.push(c); }
  }
  // the order the items are taken in: nearest neighbour from the place, so the baked list reads as a tour of the quarter
  const tour = []; { let cur = { x: s.x, z: s.z }; const left = chosen.slice(); while (left.length) { let bi = 0, bd = 1e12; left.forEach((c, i) => { const d = Math.hypot(c.x - cur.x, c.z - cur.z); if (d < bd) { bd = d; bi = i; } }); cur = left.splice(bi, 1)[0]; tour.push(cur); } }
  HUNT[f.id] = { hunt: flat(tour.map(c => [c.x, c.z])) };
  console.log(f.id.padEnd(14), 'items', tour.length, 'farthest', Math.round(Math.max(...tour.map(c => Math.hypot(c.x - s.x, c.z - s.z)))), 'm');
}

// ---- fares
const foodDests = DESTS.map(d => ({ id: d.id, name: d.name, lat: d.lat, lon: d.lon }));
for (const d of foodDests) place('dest:' + d.id, d.lat, d.lon);
for (const d of TAXI_DESTS) place('dest:' + d.id, d.lat, d.lon);
// night clients' streets; one that is only a pedestrian way in the tiles (Via Bandiera) is snapped and routed in a network with that street added (dest.ped: a RegExp source)
const netFor = {};
for (const f of FARE_SPOTS) if (f.dest) {
  const d = f.dest, nx = d.ped ? (netFor[d.id] = loadNet({ extra: new RegExp(d.ped) })) : net, na = d.ped ? loadNet({ extra: new RegExp(d.ped), built: false }) : netAll, [x, z] = proj(d.lat, d.lon), s = snap(na, x, z, { name: d.onStreet });
  SNAP['dest:' + d.id] = [r1(s.x), r1(s.z), r2(s.dx), r2(s.dz), s.w, s.n || '']; report.push({ id: 'dest:' + d.id, road: s.n, off: Math.round(s.d), x: r1(s.x), z: r1(s.z) });
}
place('dest:' + PULLE_DEST.id, PULLE_DEST.lat, PULLE_DEST.lon);
const MARKET_MAX = 80;   // a stand does not offer a place whose best line still runs more than this many metres between stalls (the only way in from that side is down the market)
const marketCosts = new Map();   // per network: edge -> how many times its length it counts
const marketCost = nx => { let m = marketCosts.get(nx); if (!m) marketCosts.set(nx, m = new Map()); return e => { let k = m.get(e); if (k === undefined) { const a = nx.nodes[e.a], b = nx.nodes[e.b]; m.set(e, k = e.l > 0 ? 1 + (MARKET_K - 1) * Math.min(1, stallLen(a[0], a[1], b[0], b[1]) / e.l) : 1); } return k; }; };
const bridgeSets = new Map();   // per network: the nodes of its bridge roads
const bridgeNodes = nx => { let b = bridgeSets.get(nx); if (!b) { bridgeSets.set(nx, b = new Set()); for (const e of nx.edges) if (e.r.br) { b.add(e.a); b.add(e.b); } } return b; };
function routeBetween(aId, bId, nx = net) {
  const A = SNAP[aId], B = SNAP[bId];
  const sa = snap(nx, A[0], A[1]), sb = snap(nx, B[0], B[1]);
  // one-way streets are obeyed (the guide's own planner does, and a line that goes the wrong way up a one-way ramp has to turn round on it: the spike at Piazza Tredici Vittime that blocked
  // the lapa), starting from the end of a one-way segment the car leaves by and arriving at the start of the one it arrives on; if that finds no way, the plain shortest way
  const na = sa.e.one ? sa.e.b : nodeNear(nx, sa), nb = sb.e.one ? sb.e.a : nodeNear(nx, sb);
  // a stretch between the stalls of a market counts MARKET_K times its length (src/guide/market-lanes.js), so a ride goes round the market and only enters it where the place
  // itself is inside (a player wrote that every mission through Ballarò failed: the line ran 235 m down the stalls, every stall hit raised the police, and the clock was an open road's)
  const p = route(nx, na, nb, { oneway: true, cost: marketCost(nx) }) || route(nx, nodeNear(nx, sa), nodeNear(nx, sb), { cost: marketCost(nx) }); if (!p) return null;
  // the place is part way along its road: a line that runs that whole stretch to its far end would overshoot the place and come back to it, so it stops at the place
  if (p.length > 1 && ((p[p.length - 1] === sb.e.a && p[p.length - 2] === sb.e.b) || (p[p.length - 1] === sb.e.b && p[p.length - 2] === sb.e.a))) p.pop();
  const P = [[A[0], A[1]], ...pts(nx, p), [B[0], B[1]]];
  // sel: the length of the plain shortest way, markets and all. Which places a stand offers is chosen by it, so that going round a market changes the line and not the list of places
  const p0 = route(nx, na, nb, { oneway: true }) || route(nx, nodeNear(nx, sa), nodeNear(nx, sb));
  let stalls = 0; for (let i = 1; i < P.length; i++) stalls += stallLen(P[i - 1][0], P[i - 1][1], P[i][0], P[i][1]);   // metres of the line that still run between stalls
  // on a bridge the line keeps every point of the road: straightened, it cut the bend of the deck at Piazza Tredici Vittime by 3 m, ran along the deck's edge and the lapa
  // dropped into the Via Crispi underpass beside it (the trench is there since the bridges were built in three levels; a deck is as wide as its road and no wider)
  const S = [], br = bridgeNodes(nx); let from = 0;
  const pin = new Uint8Array(P.length); for (let i = 1; i < P.length - 1; i++) if (br.has(p[i - 1])) pin[i] = 1;
  // ... and the points of the road within 12 m of the bridge: the straight line to the deck's first point crossed the rim of the trench beside it
  for (let i = 1; i < P.length - 1; i++) if (pin[i] === 1) for (const d of [-1, 1]) { let l = 0; for (let j = i + d; j > 0 && j < P.length - 1 && !pin[j]; j += d) { l += Math.hypot(P[j][0] - P[j - d][0], P[j][1] - P[j - d][1]); if (l > 12) break; pin[j] = 2; } }
  for (let i = 1; i < P.length; i++) if (i === P.length - 1 || pin[i]) { const part = simplifyClear(P.slice(from, i + 1), 6, nx.geo); S.push(...(S.length ? part.slice(1) : part)); from = i; }
  return { len: plen(P), sel: p0 ? plen([[A[0], A[1]], ...pts(nx, p0), [B[0], B[1]]]) : plen(P), stalls, pts: S };
}
for (const f of FARE_SPOTS) {
  place('fare:' + f.id, f.lat, f.lon);
  const out = [];
  const pool = f.kind === 'tourist' ? foodDests : f.kind === 'taxi' ? TAXI_DESTS : f.dest ? [f.dest] : [PULLE_DEST];
  const lo = f.kind === 'tourist' ? 300 : f.kind === 'taxi' ? 1200 : 0, hi = f.kind === 'tourist' ? 1700 : f.kind === 'taxi' ? 7000 : 1e9;
  const cs = [];
  for (const d of pool) { const r = routeBetween('fare:' + f.id, 'dest:' + d.id, netFor[d.id] || net); if (r && r.sel >= lo && r.sel <= hi) { if (r.stalls > MARKET_MAX) console.log('fare', f.id, 'does not offer', d.id + ':', Math.round(r.stalls), 'm of its best line run between stalls'); else cs.push({ d, r }); } }
  const mid = f.kind === 'tourist' ? 800 : 3000;
  cs.sort((p, q) => Math.abs(p.r.sel - mid) - Math.abs(q.r.sel - mid));
  for (const c of cs.slice(0, f.kind === 'pulle' ? 1 : 4)) out.push([c.d.id, Math.round(c.r.len), flat(c.r.pts)]);
  ROUTES['fare:' + f.id] = out;
  console.log('fare', f.id.padEnd(14), out.map(o => o[0] + ':' + o[1]).join(' '));
}
for (const u of URGENT) {
  place('urgent:' + u.id, u.from.lat, u.from.lon);
  const r = routeBetween('urgent:' + u.id, 'dest:' + u.to);
  ROUTES['urgent:' + u.id] = r ? [[u.to, Math.round(r.len), flat(r.pts)]] : [];
  console.log('urgent', u.id.padEnd(14), r ? Math.round(r.len) + ' m' : 'NO ROUTE');
}

// ---- the rave missions: the centro sociale, the rave site, Via Cipressi; the route between them; the leaves around Via Cipressi
// The dance floor is off the road, in the woods of Monte Pellegrino (src/events/rave-ground.js): its track leaves the forest service road Via Padre Ennio Pintacuda (a branch of Via Pietro
// Bonanno; a service road in the tiles, so not in the plain drivable network: the rave legs use a network that has it added) at RAVE.access (the road point 'rave:mouth', dropped from
// the output) and runs straight to the middle of the floor. The place of the missions, SNAP['rave:site'], is on the floor, 7 m short of its middle on the track's axis, looking along
// the track; the baked routes run on the road to the mouth and then up the track to it.
for (const k of ['karcere', 'leaf']) { const r = RAVE[k]; place('rave:' + k, r.lat, r.lon, r.onStreet); }
const netR = loadNet({ extra: /^Via Padre Ennio Pintacuda$/ });
const raveMouth = (() => { const [x, z] = proj(RAVE.access.lat, RAVE.access.lon), s = snap(netR, x, z, { name: RAVE.access.onStreet }); SNAP['rave:mouth'] = [r1(s.x), r1(s.z), r2(s.dx), r2(s.dz), s.w, s.n || '']; report.push({ id: 'rave:mouth', road: s.n, off: Math.round(s.d), x: r1(s.x), z: r1(s.z) }); return s; })();
const [raveFx, raveFz] = proj(RAVE.site.lat, RAVE.site.lon), raveL = Math.hypot(raveFx - raveMouth.x, raveFz - raveMouth.z), raveUx = (raveFx - raveMouth.x) / raveL, raveUz = (raveFz - raveMouth.z) / raveL;
const raveP = [raveFx - raveUx * 7, raveFz - raveUz * 7];
SNAP['rave:site'] = [r1(raveP[0]), r1(raveP[1]), r2(raveUx), r2(raveUz), 6, raveMouth.n || ''];
report.push({ id: 'rave:site', road: raveMouth.n, off: Math.round(Math.hypot(raveP[0] - raveMouth.x, raveP[1] - raveMouth.z)), x: r1(raveP[0]), z: r1(raveP[1]) });
// the road between a place and the mouth, in the direction of travel (to: place to mouth, else mouth to place); the way back down to the leaves obeys the one-way streets (a lapa sent the wrong way through a one-way
// tunnel, as the leaves road once was at Corso Alberto Amedeo, meets its portal wall; the way up from the centro sociale does not: its first street is one-way against its nearest node): through the end of the mouth's street segment that is on the way (the nearest graph node is often the
// far end, and the arrow would overshoot and double back)
const mouthLeg = (id, to, oneway) => {
  const A = SNAP[id], na = nodeOf(snap(netR, A[0], A[1])); let best = null;
  for (const nb of [raveMouth.e.a, raveMouth.e.b]) {
    const p = to ? route(netR, na, nb, { oneway }) : route(netR, nb, na, { oneway }); if (!p) continue;
    const P = to ? [[A[0], A[1]], ...pts(netR, p), [raveMouth.x, raveMouth.z]] : [[raveMouth.x, raveMouth.z], ...pts(netR, p), [A[0], A[1]]], L = plen(P); if (!best || L < best.L) best = { L, P };
  }
  return best && simplifyClear(best.P, 6, net.geo);
};
for (const [id, from, to] of [['rave:karcere', 'rave:karcere', true], ['rave:leaf', 'rave:leaf', false]]) {
  const leg = mouthLeg(from, to, !to); let out = [];
  if (leg) { const P = to ? [...leg, raveP] : [raveP, ...leg]; out = [[to ? 'site' : 'leaf', Math.round(plen(P)), flat(P)]]; }
  ROUTES[id] = out; console.log(id.padEnd(14), out.length ? out[0][1] + ' m' : 'NO ROUTE');
}
delete SNAP['rave:mouth'];
{
  const s = SNAP['rave:leaf'], cx = s[0], cz = s[1], rnd = rng(hash('leaf')), chosen = [], N = 7;
  const back = reachTo(net, nodeNear(net, snap(net, cx, cz))), cands = pointsAround(cx, cz, 25, 150).filter(c => c.w >= 4 && (back[c.e.b] || (!c.e.one && back[c.e.a])));
  const near = (c, d) => chosen.every(q => Math.hypot(q.x - c.x, q.z - c.z) >= d);
  cands.sort(() => rnd() - 0.5);
  for (const c of cands) { if (chosen.length >= N) break; if (near(c, 38)) chosen.push(c); }
  const tour = []; { let cur = { x: cx, z: cz }; const left = chosen.slice(); while (left.length) { let bi = 0, bd = 1e12; left.forEach((c, i) => { const d = Math.hypot(c.x - cur.x, c.z - cur.z); if (d < bd) { bd = d; bi = i; } }); cur = left.splice(bi, 1)[0]; tour.push(cur); } }
  HUNT.leaf = { hunt: flat(tour.map(c => [c.x, c.z])) };
  console.log('leaf items', tour.length, 'farthest', Math.round(Math.max(...tour.map(c => Math.hypot(c.x - cx, c.z - cz)))), 'm');
}

// ---- the horns mission: the citizen in Piazza Pretoria, the arch (a road point just inside the arch of Via Chiappara al Carmine and the direction of travel towards Ballarò), the route.
// Via Maqueda is a pedestrian way in the tiles (not in the drivable network), so this uses its own network with Via Maqueda added; the other bakes are not touched.
{
  const netH = loadNet({ extra: /^Via Maqueda$/ }), netHAll = loadNet({ extra: /^Via Maqueda$/, built: false }), put = (id, lat, lon, name) => { const [x, z] = proj(lat, lon), s = snap(netHAll, x, z, name ? { name } : {}); SNAP[id] = [r1(s.x), r1(s.z), r2(s.dx), r2(s.dz), s.w, s.n || '']; report.push({ id, road: s.n, off: Math.round(s.d), x: r1(s.x), z: r1(s.z) }); return s; };
  const a = put('horns:start', HORNS.start.lat, HORNS.start.lon, HORNS.start.onStreet);
  const g = put('horns:arch', HORNS.arch.lat, HORNS.arch.lon, HORNS.arch.onStreet), [tx, tz] = proj(HORNS.arch.toLat, HORNS.arch.toLon);
  const fwd = g.dx * (tx - g.x) + g.dz * (tz - g.z) >= 0, dx = fwd ? g.dx : -g.dx, dz = fwd ? g.dz : -g.dz;   // towards Ballarò
  SNAP['horns:arch'] = [r1(g.x), r1(g.z), r2(dx), r2(dz), g.w, g.n || ''];
  const na = nodeNear(netH, snap(netH, a.x, a.z)), nb = nodeNear(netH, snap(netH, g.x, g.z)), p = route(netH, na, nb);
  if (p) { const P = [[a.x, a.z], ...pts(netH, p), [g.x, g.z]]; ROUTES['horns'] = [['arch', Math.round(plen(P)), flat(simplifyClear(P, 4, netH.geo))]]; console.log('horns route', Math.round(plen(P)), 'm; gate', SNAP['horns:arch'].join(' '), 'start', SNAP['horns:start'].join(' ')); }
  else { ROUTES['horns'] = []; console.log('horns NO ROUTE'); }
}

// ---- the landfill mission (docs/discarica.md): the caller on Via Bellolampo, the road up to the landfill, the gate, the track to the rim of the pit.
// The landfill's roads are unnamed service roads of the tiles (not in the plain drivable network, but with street polygons under them, so the game builds them): the bake uses a network that
// has the service roads of the landfill added (extraFn). The track from the service road to the pit is the game's own (src/events/discarica-ground.js TRACK): the baked line runs on the road to the mouth
// (DUMP.access, the bend of the service road the track leaves, SNAP['dump:mouth'] with the direction of travel back down the road, for the lift that takes the lapa out of the pit) and then straight
// along the track to a point 6 m short of the rim (SNAP['dump:rim']).
{
  const inBox = r => r.k === 'service' && r.p.some((v, i) => i % 2 === 0 && v > -7820 && v < -7090 && r.p[i + 1] > -3320 && r.p[i + 1] < -2690);
  const netL = loadNet({ extraFn: inBox }), netLAll = loadNet({ extraFn: inBox, built: false });
  const a = (() => { const [x, z] = proj(DUMP.start.lat, DUMP.start.lon), s = snap(netLAll, x, z, { name: DUMP.start.onStreet, anyComp: true }); SNAP['dump:start'] = [r1(s.x), r1(s.z), r2(s.dx), r2(s.dz), s.w, s.n || '']; report.push({ id: 'dump:start', road: s.n, off: Math.round(s.d), x: r1(s.x), z: r1(s.z) }); return s; })();
  const [mx, mz] = proj(DUMP.access.lat, DUMP.access.lon), m = snap(netL, mx, mz, { anyComp: true }), [cx, cz] = proj(DUMP.site.lat, DUMP.site.lon);
  const na = nodeNear(netL, snap(netL, a.x, a.z, { anyComp: true })), nb = nodeNear(netL, m), p = route(netL, na, nb);
  const rimP = [cx - 42 - 6, cz];   // HA = 42 in src/events/discarica-ground.js
  if (p) {
    const R = pts(netL, p), P = [[a.x, a.z], ...R, [m.x, m.z], rimP], L = plen(P), prev = R.length > 1 ? R[R.length - 2] : [a.x, a.z], tx = prev[0] - m.x, tz = prev[1] - m.z, tl = Math.hypot(tx, tz) || 1;
    { const q = P[1], l = Math.hypot(q[0] - a.x, q[1] - a.z) || 1; SNAP['dump:start'][2] = r2((q[0] - a.x) / l); SNAP['dump:start'][3] = r2((q[1] - a.z) / l); }   // the lapa stands facing the way of the route
    SNAP['dump:mouth'] = [r1(m.x), r1(m.z), r2(tx / tl), r2(tz / tl), m.w, m.n || ''];
    SNAP['dump:rim'] = [r1(rimP[0]), r1(rimP[1]), 1, 0, 6, m.n || ''];
    ROUTES['dump'] = [['rim', Math.round(L), flat(simplifyClear(P, 4, netL.geo))]];
    report.push({ id: 'dump:mouth', road: m.n || '(' + m.k + ')', off: Math.round(Math.hypot(m.x - mx, m.z - mz)), x: r1(m.x), z: r1(m.z) });
    console.log('dump route', Math.round(L), 'm; start', SNAP['dump:start'].join(' '), 'mouth', SNAP['dump:mouth'].join(' '), 'rim', SNAP['dump:rim'].join(' '), 'cut segs', netL.cut.segs);
  } else { ROUTES['dump'] = []; console.log('dump NO ROUTE'); }
}

// ---- Fratelli La Penna (src/events/event-penna.js): the brothers' spot in front of the Teatro Massimo, no route (the chase is on foot, wherever the lapa goes)
// The paving in front of the steps is a pedestrian way in the tiles: it is snapped in a network with the ways of that name added.
{ const netP = loadNet({ extra: new RegExp('^' + PENNA.onStreet + '$'), built: false }), [x, z] = proj(PENNA.lat, PENNA.lon), s = snap(netP, x, z, { name: PENNA.onStreet }); SNAP['penna:' + PENNA.id] = [r1(s.x), r1(s.z), r2(s.dx), r2(s.dz), s.w, s.n || '']; report.push({ id: 'penna:' + PENNA.id, road: s.n, off: Math.round(s.d), x: r1(s.x), z: r1(s.z) }); }

// ---- race tracks
function follow(start, name, len, hint) {
  const path = [start]; let cur = start, total = 0, last = null;
  while (total < len) {
    let best = null, bs = -Infinity;
    for (const { to, e, fwd } of net.adj[cur]) {
      if (!(e.r.n || '').includes(name) || (e.one && !fwd) || path.includes(to)) continue;
      const A = net.nodes[cur], B = net.nodes[to], dx = B[0] - A[0], dz = B[1] - A[1], l = Math.hypot(dx, dz) || 1;
      const sc = last ? (dx * last[0] + dz * last[1]) / l / Math.hypot(last[0], last[1]) : hint ? (dx * hint[0] + dz * hint[1]) / l : 0;
      if (sc > bs) { bs = sc; best = { to, l, v: [dx, dz] }; }
    }
    if (!best) break; path.push(best.to); total += best.l; last = best.v; cur = best.to;
  }
  return path;
}
const widthOf = path => { const w = []; for (let i = 1; i < path.length; i++) w.push(net.adj[path[i - 1]].find(a => a.to === path[i]).e.r.w); w.sort((a, b) => a - b); return w[w.length >> 1] || 8; };
for (const r of RACES) {
  let P, closed = false, w = 8, nodesPath = null;
  if (r.track) {
    P = r.track.map(p => p.slice()); w = 9;
    if (r.via) {   // go on from the last hand point through the `via` places on the roads, one-ways obeyed, each in the direction of travel (never on the other carriageway)
      const ahead = (x, z, tx, tz) => {   // the edge near (x, z) that runs towards (tx, tz): { head, tail } node ids of the way it is driven
        let best = null, tl = Math.hypot(tx, tz) || 1;
        for (const e of net.edges) {
          if (!net.main(e.a)) continue;
          for (const [a, b, ok] of [[e.a, e.b, true], [e.b, e.a, !e.one]]) {
            if (!ok) continue; const A = net.nodes[a], B = net.nodes[b], dx = B[0] - A[0], dz = B[1] - A[1], l2 = dx * dx + dz * dz, t = l2 ? Math.max(0, Math.min(1, ((x - A[0]) * dx + (z - A[1]) * dz) / l2)) : 0;
            const d = Math.hypot(x - A[0] - dx * t, z - A[1] - dz * t) + (e.r.n ? 0 : 40);
            if ((dx * tx + dz * tz) / (Math.sqrt(l2) * tl || 1) < 0.2) continue;
            if (!best || d < best.d) best = { d, tail: a, head: b };
          }
        }
        return best;
      };
      let at = P[P.length - 1], cur = null;
      for (const v of r.via) {
        const tx = v[0] - at[0], tz = v[1] - at[1], to = ahead(v[0], v[1], tx, tz);
        if (!cur) cur = ahead(at[0], at[1], tx, tz).head;
        const p = route(net, cur, to.tail, { oneway: true }); if (!p) { console.log('NO WAY to', v, 'for', r.id); break; }
        for (const q of pts(net, p).concat([net.nodes[to.head]])) P.push(q.slice());
        cur = to.head; at = v;
      }
      if (r.finish) {   // cut the line at its point nearest to `finish`
        let bi = 0, bd = 1e9, bq = null;
        for (let i = 0; i + 1 < P.length; i++) { const A = P[i], B = P[i + 1], dx = B[0] - A[0], dz = B[1] - A[1], l2 = dx * dx + dz * dz, t = l2 ? Math.max(0, Math.min(1, ((r.finish[0] - A[0]) * dx + (r.finish[1] - A[1]) * dz) / l2)) : 0, qx = A[0] + dx * t, qz = A[1] + dz * t, d = Math.hypot(r.finish[0] - qx, r.finish[1] - qz); if (d < bd) { bd = d; bi = i; bq = [qx, qz]; } }
        P = P.slice(0, bi + 1).concat([bq]);
      }
    }
  }
  else if (r.kind === 'sprint') {
    // the carriageway that runs in `dir`: try every node of that road near `near`, keep the longest straight run
    let bestP = [];
    for (let i = 0; i < net.nodes.length; i++) {
      if (Math.hypot(net.nodes[i][0] - r.near[0], net.nodes[i][1] - r.near[1]) > 250 || !net.adj[i].some(a => (a.e.r.n || '').includes(r.road))) continue;
      const p = follow(i, r.road, r.len, r.dir); if (p.length > 1) { const L = plen(pts(net, p)); if (L > (bestP.L || 0)) { bestP = p; bestP.L = L; } }
    }
    nodesPath = bestP; P = pts(net, nodesPath); w = widthOf(nodesPath);
  } else {
    const A = nodeOf(snap(net, r.loopA[0], r.loopA[1], { name: r.road })), B = nodeOf(snap(net, r.loopB[0], r.loopB[1], { name: r.road }));
    const p1 = route(net, A, B, { oneway: true }), p2 = route(net, B, A, { oneway: true });
    if (!p1 || !p2) { console.log('NO LOOP', r.id); continue; }
    let cyc = p1.concat(p2.slice(1, -1));
    // rotate so that index 0 is the vertex nearest to r.start
    let bi = 0, bd = Infinity; cyc.forEach((n, i) => { const d = Math.hypot(net.nodes[n][0] - r.start[0], net.nodes[n][1] - r.start[1]); if (d < bd) { bd = d; bi = i; } });
    cyc = cyc.slice(bi).concat(cyc.slice(0, bi)); nodesPath = cyc.concat([cyc[0]]);
    P = pts(net, nodesPath); closed = true; w = widthOf(nodesPath);
  }
  const S = simplifyClear(P, 1.2, net.geo), L = plen(S);
  TRACKS[r.id] = { closed, w, len: Math.round(L), pts: flat(S) };
  console.log('track', r.id.padEnd(10), Math.round(L), 'm', S.length, 'pts', closed ? 'loop' : 'A-B', 'w', w, 'from', S[0].map(Math.round), 'to', S[S.length - 1].map(Math.round));
  SNAP['race:' + r.id] = [r1(S[0][0]), r1(S[0][1]), r2((S[1][0] - S[0][0]) / Math.hypot(S[1][0] - S[0][0], S[1][1] - S[0][1])), r2((S[1][1] - S[0][1]) / Math.hypot(S[1][0] - S[0][0], S[1][1] - S[0][1])), w, r.road || 'Viale delle Scienze'];
}

const out = `// GENERATED by assets/missions/snap-places.mjs from src/events/event-places.js and the world tiles. Do not edit by hand: edit event-places.js and run the script again.
// SNAP[id] = [x, z, dx, dz, width, road name]: the drivable road point of a place, with the road direction.
// ROUTES[id] = [[destination id, length m, flat x,z polyline], ...]: baked taxi routes (the guide arrow follows them).
// HUNT[food id] = { hunt: flat x,z of the lost items }.
// TRACKS[race id] = { closed, w, len, pts: flat x,z of the racing line }.
export const SNAP = ${JSON.stringify(SNAP)};
export const ROUTES = ${JSON.stringify(ROUTES)};
export const HUNT = ${JSON.stringify(HUNT)};
export const TRACKS = ${JSON.stringify(TRACKS)};
`;
fs.writeFileSync(path.join(ROOT, 'src/events/event-routes.js'), out);
fs.writeFileSync('/private/tmp/claude-501/palermo-events/resolved.json', JSON.stringify(report, null, 1));
console.log('wrote src/events/event-routes.js', (out.length / 1024).toFixed(0) + ' KB');
