// Route guidance: the pink line on the minimap and the big arrow over the lapa (src/events/missions.js wires it in).
//
// A route is a flat x,z polyline. Missions give it a baked one (guide.path(pts), src/events/event-routes.js) or just a place (guide.to(x, z), for the
// legs that have no baked route: bringing the food back to the vendor, a ride from anywhere, a delivery; a place beyond the loaded tiles is led towards, part by part). The guide tracks the car along it (s0 = metres driven, d = metres off it),
// and when the car strays it computes a new way from where it is with the traffic graph (src/traffic/traffic-graph.js plan):
//   - destination on a loaded tile: straight to it;
//   - else to the best point of the rest of the baked route that is on loaded tiles (lowest driving time to it plus the time left on the
//     route from there), and on along the baked route from that point. More tiles load as the car goes on; nothing is planned again until it strays again.
// With the city-wide routing graph loaded (src/guide/nav-graph.js, every drivable road of the city), a new way is planned on that instead, all the way to the destination,
// and the steps above are only the fallback (while it downloads, or for a place off its roads such as the dump on Bellolampo). A turn off the route is noticed sooner
// then (TURN_*: off the line and heading away from it), and so is a parallel street (PAR_*), since a new plan is cheap and right.
// Straying is: far from the route for a while, or moving away from it fast, or driving along it the wrong way. A race passes { fixed: true }:
// its racing line is the route, always. In flight other routes point directly to the destination until a road plan is available after landing.
//
// The minimap reads mapRoute (array of [x, z]) plus mapRoute.i0 (first vertex ahead of the car), .px/.pz (the car's projection on the route),
// so only the part ahead is drawn, from the car. Nothing here allocates per frame (a reroute allocates its arrays, at most about once a second).

export const GUIDE = {
  OFF_D: 35,        // m from the route that counts as off it ...
  OFF_T: 2,         // ... for this many seconds
  AWAY_D: 18,       // m off the route from which "driving away" is judged
  AWAY_RATE: 0.3,   // share of the speed that has to go into getting farther away (measured every 0.5 s, twice in a row)
  WRONG_T: 2.5,     // s of driving along the route the wrong way (at more than WRONG_V m/s)
  WRONG_V: 7,
  RATE: 1,          // s between searches at the very least
  HOLD: 3,          // s after a new route before the next one
  RETRY: 3,         // s before trying again when there was no road near the car, or no way
  TOWARD: 5,        // s between the plans towards a place that is beyond the loaded tiles (guide.to)
  V_REF: 11,        // m/s: what the rest of a baked route is worth in driving time
  STEP: 40,         // m between the candidate join points along the rest of the baked route (its own vertices are candidates too)
  MAXC: 140,        // candidates at most
  REACH: 3500,      // m of the rest of the baked route that are looked at
  AHEAD: 32,        // m ahead of the car the arrow points
  // with the city-wide graph (src/guide/nav-graph.js)
  NAV_HOLD: 1.5,    // s after a new route before the next one
  TURN_D: 6,        // m off the route ...
  TURN_ANG: 0.6,    // ... with the car's heading this far from the route's (cosine at most) ...
  TURN_T: 0.6,      // ... for this many seconds, above TURN_V m/s: a turn off the route
  TURN_V: 3,
  PAR_D: 14,        // m off the route, going along it, for PAR_T s: a parallel street
  PAR_T: 3,
  NAV_FAR: 60,      // m: a plan that ends farther than this from the place is not used (the place is off the graph's roads): the steps of the traffic graph then
};

import { navGraph, navRoute, vehicleWidthDm } from './nav-graph.js';

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const mk = () => ({ pts: null, cum: null, len: 0, cursor: 0, s0: 0, d: 0, px: 0, pz: 0, dx: 0, dz: 1 });
const SC = { d: 0, s: 0, i: 0, px: 0, pz: 0, dx: 0, dz: 1 };

function setPts(o, pts) {
  const n = pts.length >> 1, c = new Float64Array(n);
  for (let i = 1; i < n; i++) c[i] = c[i - 1] + Math.hypot(pts[i * 2] - pts[i * 2 - 2], pts[i * 2 + 1] - pts[i * 2 - 1]);
  o.pts = pts; o.cum = c; o.len = c[n - 1]; o.cursor = 0; o.s0 = 0; o.d = 0;
}
// nearest point of segments [i0, i1) of o to (x, z), ignoring those that end before arc length minS; result in SC
function scan(o, x, z, i0, i1, minS) {
  const pts = o.pts, c = o.cum; let bd = 1e18;
  for (let i = i0; i < i1; i++) {
    if (c[i + 1] < minS) continue;
    const ax = pts[i * 2], az = pts[i * 2 + 1], dx = pts[i * 2 + 2] - ax, dz = pts[i * 2 + 3] - az, l2 = dx * dx + dz * dz;
    const u = l2 ? clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1) : 0, qx = ax + dx * u, qz = az + dz * u, d2 = (x - qx) * (x - qx) + (z - qz) * (z - qz);
    if (d2 < bd) { bd = d2; SC.i = i; SC.px = qx; SC.pz = qz; SC.s = c[i] + u * Math.sqrt(l2); const l = Math.sqrt(l2) || 1; SC.dx = dx / l; SC.dz = dz / l; }
  }
  SC.d = Math.sqrt(bd);
}
function scanAround(o, x, z, minS) {
  const n = o.cum.length - 1;
  scan(o, x, z, Math.max(0, o.cursor - 6), Math.min(n, o.cursor + 40), minS);
  if (SC.d > 60) scan(o, x, z, 0, n, minS);
}
// the point at arc length s of o, into out (cursor is only a hint)
function at(o, s, out) {
  const c = o.cum, pts = o.pts; let i = clamp(o.cursor, 0, c.length - 2);
  while (i > 0 && c[i] > s) i--;
  while (i < c.length - 2 && c[i + 1] < s) i++;
  const seg = c[i + 1] - c[i] || 1, u = clamp((s - c[i]) / seg, 0, 1);
  out.x = pts[i * 2] + (pts[i * 2 + 2] - pts[i * 2]) * u; out.z = pts[i * 2 + 1] + (pts[i * 2 + 3] - pts[i * 2 + 1]) * u;
  return out;
}

export function createGuide({ car, mapRoute, graph, pin = false }) {   // graph: () => traffic.graph (or nothing: then the route is never recalculated)
  navGraph();   // the city-wide graph starts downloading now (about 430 KB), so the first route of the drive is already a whole one
  const R = mk(), B = mk();            // R: the route followed now; B: the baked route it came from (null for guide.to)
  let mode = 0, fixed = false, rIsB = false, dest = null, bS = 0, bMax = 0;
  let clk = 0, hold = 0, nextTry = 0, since = 99, offT = 0, awayN = 0, awayT = 0, lastOff = 0, wrongT = 0, turnT = 0, parT = 0;
  const st = { plans: 0, fails: 0, why: '', reason: '', ms: 0, worstMs: 0, expanded: 0, worstExp: 0, cost: 0, kind: '', lastAt: -1 };
  const opt = { max: 5000 }, DE = { e: null, t: 0, d: 0 }, P = { x: 0, z: 0 }, tg = [], ts = [];   // opt.max: node expansions per search at most (about 1 ms per thousand; the resident graph has about 1400 nodes)

  // Never mutate a baked route or a road plan. Reuse the two flight points
  // across frames, including while the landing tile is still loading.
  const line = [0, 0, 0, 0], origin = [0, 0], target = [0, 0];
  const direct = () => R.pts === line;
  // A pin beyond the last road has a separate straight-line approach.
  // Keep it out of the road polyline so the driver never snaps to it.
  let approach = null, waitingForCity = false, plannedWidth = 0;
  function directLine() {
    if (!direct()) {
      reset();
      rIsB = false;
      R.pts = line;
      R.cursor = R.s0 = R.d = 0;
      mapRoute.length = 0;
      mapRoute.push(origin, target);
      mapRoute.i0 = 1;
      mapRoute.direct = true; mapRoute.tail = null;
    }
    line[0] = origin[0] = mapRoute.px = car.x;
    line[1] = origin[1] = mapRoute.pz = car.z;
    line[2] = target[0] = dest.x;
    line[3] = target[1] = dest.z;
    R.len = Math.hypot(dest.x - car.x, dest.z - car.z);
  }
  function fillMap() {
    mapRoute.direct = false;
    mapRoute.tail = null;
    mapRoute.length = 0;
    const p = R.pts; for (let i = 0; i < p.length; i += 2) mapRoute.push([p[i], p[i + 1]]);
    mapRoute.i0 = 1; mapRoute.px = p[0]; mapRoute.pz = p[1];
  }
  function reset() { offT = awayN = awayT = wrongT = turnT = parT = 0; lastOff = 0; since = 0; }
  function off() {
    approach = mapRoute.tail = null;
    R.pts = B.pts = null; mode = 0; fixed = false; rIsB = false; dest = null; bS = bMax = 0; nextTry = 0;
    mapRoute.length = 0; mapRoute.direct = false; mapRoute.i0 = 0; reset();
  }
  function path(pts, o) {
    off(); navGraph(); plannedWidth = vehicleWidthDm(car);
    if (!pts || pts.length < 4) return;
    setPts(B, pts); R.pts = B.pts; R.cum = B.cum; R.len = B.len; R.cursor = R.s0 = R.d = 0; rIsB = true;
    mode = 1; fixed = !!(o && o.fixed); dest = { x: pts[pts.length - 2], z: pts[pts.length - 1] };
    if (car.flying && !fixed) directLine();
    else { fillMap(); reset(); hold = clk + 2; }
  }
  function to(x, z, options) {   // no baked route: the way from the car to (x, z), found on the graph (or none yet: the arrow points straight)
    off(); navGraph(); plannedWidth = vehicleWidthDm(car); mode = 2; dest = { x, z };
    if (options?.direct) dest.offRoad = true;
    if (dest.offRoad || car.flying || !replan('start')) directLine();
  }

  // ---- the new route
  function install(pts, kind) {
    setPts(R, pts); rIsB = false; fillMap(); reset(); hold = clk + (kind === 'nav' ? GUIDE.NAV_HOLD : GUIDE.HOLD); st.kind = kind;
    waitingForCity = kind === 'toward' && !navGraph();
    approach = null;
    if (pin) {
      const x = pts[pts.length - 2], z = pts[pts.length - 1];
      const gap = Math.hypot(x - dest.x, z - dest.z);
      if (gap > 2) {
        mapRoute.tail = dest;
        if (kind === 'nav') approach = { x, z, gap };
      }
    }
    scanAround(R, car.x, car.z, -1); R.s0 = SC.s; R.d = SC.d;
  }
  function candidates(sFrom, g) {   // points of the rest of the baked route on loaded tiles: [x, z, time left from there] into tg, their arc lengths into ts
    tg.length = ts.length = 0;
    const pts = B.pts, c = B.cum, n = c.length, sMax = Math.min(B.len, sFrom + GUIDE.REACH);
    const add = (x, z, s) => { if (tg.length / 3 < GUIDE.MAXC && g.tileLoaded(x, z)) { tg.push(x, z, (B.len - s) / GUIDE.V_REF); ts.push(s); } };
    let i = 0; while (i < n - 2 && c[i + 1] < sFrom) i++;
    let s = sFrom;
    for (; s < sMax; s += GUIDE.STEP) {
      while (i < n - 2 && c[i + 1] < s) i++;
      const seg = c[i + 1] - c[i] || 1, u = clamp((s - c[i]) / seg, 0, 1);
      add(pts[i * 2] + (pts[i * 2 + 2] - pts[i * 2]) * u, pts[i * 2 + 1] + (pts[i * 2 + 3] - pts[i * 2 + 1]) * u, s);
    }
    for (let k = 0; k < n; k++) if (c[k] > sFrom && c[k] < sMax) add(pts[k * 2], pts[k * 2 + 1], c[k]);
    add(pts[(n - 1) * 2], pts[(n - 1) * 2 + 1], B.len);
  }
  function replan(why) {
    if (fixed || !dest || dest.offRoad) return false;
    const g = graph && graph(); since = 0;
    if (car.flying || (car.wet || 0) > 0.3) { nextTry = clk + GUIDE.RETRY; return false; }
    const sp = Math.hypot(car.vx, car.vz), hx = sp > 2.5 ? car.vx / sp : Math.sin(car.th), hz = sp > 2.5 ? car.vz / sp : Math.cos(car.th);
    const t0 = performance.now(); let res = null, kind = '';
    st.reason = why;
    if (dest && navGraph()) {   // the whole city: straight to the place
      const r = navRoute(car.x, car.z, hx, hz, dest.x, dest.z, { pin, widthDm: vehicleWidthDm(car) });
      if (r && r.pts.length >= 4) {
        const p = r.pts, ex = dest.x - p[p.length - 2], ez = dest.z - p[p.length - 1], far = ex * ex + ez * ez;
        const close = far < GUIDE.NAV_FAR * GUIDE.NAV_FAR;
        if (close || pin) {
          if (!pin && close && far > 4) p.push(dest.x, dest.z);
          res = { pts: p, cost: r.secs }; kind = 'nav'; opt.expanded = r.expanded;
        }
      }
    }
    // A second search in the tile graph cannot enforce street clearance.
    if (pin && !res && navGraph()) { nextTry = clk + GUIDE.RETRY; return false; }
    if (!res && (!g || !g.plan)) { nextTry = clk + GUIDE.RETRY; st.fails++; st.why = 'no graph'; return false; }
    if (!res && dest && g.tileLoaded(dest.x, dest.z)) {   // the destination is here: straight to it
      // The destination is a point on a road, not a node of the graph. Aim for the ends of the road segment it is on and finish along that segment (a one-way segment only from
      // the end it can be entered from), so the last stretch of the line is the road. Seeding the nodes near the point and closing with a straight line (as the first version did)
      // drew the last 20 to 70 m across whatever stood between the nearest node and the door: houses, in the old town.
      tg.length = 0;
      if (g.edgeFor(dest.x, dest.z, 0, 0, 40, DE)) {
        const e = DE.e, v = Math.max(2, e.v), A = g.nodePos(e.a), B = g.nodePos(e.b);
        tg.push(A[0], A[1], DE.t / v); if (e.rev >= 0) tg.push(B[0], B[1], (e.len - DE.t) / v);
        opt.seeds = 1; opt.seedR = 2; kind = 'direct';
      } else { tg.push(dest.x, dest.z, 0); opt.seeds = 12; opt.seedR = 70; kind = 'direct'; }   // not near any road segment: seed it from many nodes, as before
      res = g.plan(car.x, car.z, hx, hz, tg, opt);
      if (res) { const p = res.pts, ex = dest.x - p[p.length - 2], ez = dest.z - p[p.length - 1]; if (ex * ex + ez * ez > 4) p.push(dest.x, dest.z); }
    }
    if (!res && mode === 2 && dest && g.path) {   // a place with no baked route, beyond the loaded tiles (a ride from anywhere, a delivery): the way towards it as far as the roads here go
      // (the graph's own search ends at the node it can reach that is nearest the place); update() asks again every TOWARD seconds, and as the tiles load the line grows until the place itself is here
      const r = g.path(car.x, car.z, dest.x, dest.z, 20000);
      if (r && r.pts.length >= 4 && r.len > 40) { res = { pts: r.pts, cost: 0 }; kind = 'toward'; }
    }
    if (!res && mode === 1) {   // else to the best point of the rest of the baked route that is here, and on along it
      let sFrom = bS; if (!rIsB) { scan(B, car.x, car.z, 0, B.cum.length - 1, bMax - 100); if (SC.d < 60) sFrom = Math.max(bS, SC.s); }
      candidates(sFrom, g);
      if (tg.length) {
        opt.seeds = 3; opt.seedR = 30;
        res = g.plan(car.x, car.z, hx, hz, tg, opt); kind = 'join';
        if (res) {
          const p = res.pts, s = ts[res.ti], c = B.cum, bp = B.pts; let j = 0; while (j < c.length - 1 && c[j] <= s + 0.5) j++;
          for (; j < c.length; j++) p.push(bp[j * 2], bp[j * 2 + 1]);
        }
      }
    }
    const ms = performance.now() - t0, ex = opt.expanded | 0;
    st.ms = ms; if (ms > st.worstMs) st.worstMs = ms; st.expanded = ex; if (ex > st.worstExp) st.worstExp = ex;
    if (!res) { st.fails++; st.why = opt.why || 'none'; nextTry = clk + GUIDE.RETRY; return false; }
    // the same way as the one shown (the car is off the graph's roads, on a square or a pavement, so it looks off the line while it is on the way): keep the line that is
    // there, so the marks do not jump, and look again a little later
    if (why !== 'vehicle' && kind === 'nav' && R.pts && !direct() && st.kind === 'nav' && same(res.pts)) { st.same = (st.same || 0) + 1; hold = clk + GUIDE.HOLD; reset(); return true; }
    st.plans++; st.cost = res.cost; st.lastAt = clk; st.why = '';
    install(res.pts, kind);
    return true;
  }

  // is the new line the rest of the one shown: about as long as what is left of it, and its end, middle and start on it
  function same(p) {
    let len = 0; for (let i = 2; i < p.length; i += 2) len += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
    if (Math.abs(len - (R.len - R.s0)) > Math.max(20, 0.04 * len)) return false;
    const on = i => { scan(R, p[i], p[i + 1], 0, R.cum.length - 1, R.s0 - 30); return SC.d < 6; };
    const n = p.length >> 1;
    // it must start on the shown line, going its way: a plan from a side street, or one that turns back to the line, is a new way to show
    let ok = n >= 2 && on(0); if (ok) { const k = Math.min(n - 1, 1) * 2, dx = p[k] - p[0], dz = p[k + 1] - p[1], l = Math.hypot(dx, dz) || 1; ok = (dx * SC.dx + dz * SC.dz) / l > 0.7; }
    ok = ok && on(Math.min(n - 1, 2) * 2) && on((n >> 1) * 2) && on((n - 1) * 2);
    scanAround(R, car.x, car.z, -1); R.cursor = SC.i;   // (scan moved the shared result: put the car's place back)
    return ok;
  }

  // ---- every frame
  function update(dt, movingTarget) {
    clk += dt; since += dt;
    if (dest && !fixed && !dest.offRoad && plannedWidth !== vehicleWidthDm(car)) {
      plannedWidth = vehicleWidthDm(car);
      approach = mapRoute.tail = null;
      if (car.flying || !replan('vehicle')) directLine();
    }
    if (approach && car.flying) approach = null;
    if (approach && !direct() && Math.hypot(car.x - approach.x, car.z - approach.z) < 25) directLine();
    if (dest && !fixed && (car.flying || direct())) {
      if (movingTarget) { dest.x = movingTarget.x; dest.z = movingTarget.z; }
      directLine();
      if (dest.offRoad) return;
      if (approach) {
        // Stay on the final bearing, but resume roads if we drive away.
        if (R.len <= approach.gap + 45) return;
        approach = null;
        nextTry = clk;
      }
      if (car.flying) { nextTry = clk; return; }
      if (clk < nextTry || !replan('resume')) return;
    }
    if (!R.pts) return;
    scanAround(R, car.x, car.z, -1);
    R.cursor = SC.i; R.s0 = SC.s; R.d = SC.d; R.px = SC.px; R.pz = SC.pz; R.dx = SC.dx; R.dz = SC.dz;
    mapRoute.i0 = SC.i + 1; mapRoute.px = SC.px; mapRoute.pz = SC.pz;
    if (B.pts) {   // where the car is on the baked route (kept apart from R: R is a detour after a reroute)
      if (rIsB) { bS = R.s0; B.cursor = R.cursor; if (bS > bMax) bMax = bS; }
      else { scan(B, car.x, car.z, Math.max(0, B.cursor - 6), Math.min(B.cum.length - 1, B.cursor + 40), bMax - 80); if (SC.d < 30) { B.cursor = SC.i; bS = SC.s; if (bS > bMax) bMax = bS; } }
    }
    if (fixed || !graph) return;
    if (mode === 2 && st.kind === 'toward') {
      const end = R.len - R.s0 < 40;
      if (clk >= nextTry && (since >= GUIDE.TOWARD || (end && since >= GUIDE.RATE) || (waitingForCity && navGraph()))) {
        if (!replan('toward') && end) directLine();
        return;
      }
    }   // only part of the way so far: the next part, now that the lapa has moved on
    const sp = Math.hypot(car.vx, car.vz), arriving = R.len - R.s0 < 30 && Math.hypot(car.x - dest.x, car.z - dest.z) < 30;
    if (car.flying || (car.wet || 0) > 0.3 || arriving) { offT = awayN = wrongT = 0; return; }
    // 1. far from the route for a while
    if (R.d > GUIDE.OFF_D) offT += dt; else offT = Math.max(0, offT - 2 * dt);
    // 2. moving away from it: how far it is has grown by a good share of the distance driven, in two checks in a row
    awayT += dt;
    if (awayT >= 0.5) {
      const grow = R.d - lastOff; lastOff = R.d;
      if (R.d > GUIDE.AWAY_D && sp > 4 && grow > GUIDE.AWAY_RATE * sp * awayT) awayN++; else awayN = 0;
      awayT = 0;
    }
    // 3. along the route, the wrong way
    if (R.d < GUIDE.AWAY_D && sp > GUIDE.WRONG_V && (car.vx * R.dx + car.vz * R.dz) / sp < -0.5) wrongT += dt; else wrongT = Math.max(0, wrongT - dt);
    // 4. (with the city-wide graph) off the line and heading away from it: a turn the route does not take; or along it on a parallel street
    if (navGraph()) {
      const cosR = sp > 0.1 ? (car.vx * R.dx + car.vz * R.dz) / sp : 1;
      if (R.d > GUIDE.TURN_D && sp > GUIDE.TURN_V && cosR < GUIDE.TURN_ANG) turnT += dt; else turnT = Math.max(0, turnT - 2 * dt);
      if (R.d > GUIDE.PAR_D && sp > GUIDE.TURN_V && cosR > 0.8) parT += dt; else parT = Math.max(0, parT - dt);
    }
    const why = offT >= GUIDE.OFF_T ? 'off' : awayN >= 2 ? 'away' : wrongT >= GUIDE.WRONG_T ? 'wrong' : turnT >= GUIDE.TURN_T ? 'turn' : parT >= GUIDE.PAR_T ? 'parallel' : '';
    if (why && clk >= hold && clk >= nextTry && since >= GUIDE.RATE) replan(why);
  }

  // where the arrow points: AHEAD m on from the car's place on the route, less of it the farther off the route the car is (far off: at the route)
  function ahead(dist) {
    if (direct()) { P.x = dest.x; P.z = dest.z; return P; }
    if (!R.pts || R.len <= 0) return null;
    return at(R, Math.min(R.len, R.s0 + dist * clamp(1 - (R.d - 25) / 40, 0, 1)), P);
  }
  // metres still to drive to (x, z), for the mission cards: along the route when it ends there (so a card and the turn sign say the same), else in a straight line
  function left(x, z) {
    if (direct() || (car.flying && !fixed)) return Math.hypot(x - car.x, z - car.z);
    if (approach) return Math.max(0, R.len - R.s0) + approach.gap;
    const p = R.pts, n = p ? p.length : 0;
    return n && Math.hypot(p[n - 2] - x, p[n - 1] - z) < GUIDE.NAV_FAR ? Math.max(0, R.len - R.s0) : Math.hypot(x - car.x, z - car.z);
  }
  // Missions check progress before the guide's frame update. Use the
  // live position, including on the very first frame after takeoff.
  function progressLeft() {
    if (!dest) return null;
    if (!fixed && (car.flying || direct())) return Math.hypot(dest.x - car.x, dest.z - car.z);
    return R.pts && R.d < 30 ? R.len - R.s0 : null;
  }
  const state = () => ({ direct: direct(), mode, fixed, dest, rIsB, bS, bMax, s0: R.s0, d: R.d, len: R.len, pts: R.pts ? R.pts.length / 2 : 0, mapN: mapRoute.length, i0: mapRoute.i0, offT, awayN, wrongT, turnT, parT, hold, clk, nav: !!navGraph(), ...st });
  return { path, to, off, update, ahead, left, progressLeft, direct, state, has: () => !!R.pts, replan, route: () => R.pts, base: () => B.pts };
}
