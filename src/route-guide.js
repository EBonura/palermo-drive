// Route guidance: the pink line on the minimap and the big arrow over the lapa (src/missions.js wires it in).
//
// A route is a flat x,z polyline. Missions give it a baked one (guide.path(pts), assets/missions/event-routes.json) or just a place (guide.to(x, z), for the
// legs that have no baked route: bringing the food back to the vendor, a ride from anywhere, a delivery; a place beyond the loaded tiles is led towards, part by part). The guide tracks the car along it (s0 = metres driven, d = metres off it),
// and when the car strays it computes a new way from where it is with the traffic graph (src/traffic-graph.js plan):
//   - destination on a loaded tile: straight to it;
//   - else to the best point of the rest of the baked route that is on loaded tiles (lowest driving time to it plus the time left on the
//     route from there), and on along the baked route from that point. More tiles load as the car goes on; nothing is planned again until it strays again.
// Straying is: far from the route for a while, or moving away from it fast, or driving along it the wrong way. A race passes { fixed: true }:
// its racing line is the route, always. With no road near the car (off road, flying, afloat) the old route stays and the arrow points at it.
//
// The minimap reads mapRoute (array of [x, z]) plus mapRoute.i0 (first vertex ahead of the car), .px/.pz (the car's projection on the route),
// so only the part ahead is drawn, from the car. Nothing here allocates per frame (a reroute allocates its arrays, at most about once a second).

import { createRouteEncounter, releaseMissionPassengers, setMissionPhase, takeMissionCallers } from './mission-engine.js';
import { clamp } from './math.js';
import { showRaceResult } from './hud.js';
import economyData from '../assets/gameplay/economy.json' with { type: 'json' };

export function showMissionTarget(X, x, z, color) {
  X.destBeacon.set(x, z);
  X.destBeacon.show(true);
  if (color) return X.addMarker(x, z, color, 8, 'target');
}

export function startMissionRouteGuidance(X, x, z, color, points) {
  if (points) X.guide.path(points);
  else X.guide.to(x, z);
  return showMissionTarget(X, x, z, color);
}

export function hideMissionTarget(X, marker, alwaysDrop = false) {
  X.destBeacon.show(false);
  if (marker || alwaysDrop) X.dropMarker(marker);
  return null;
}

export function stopMissionRoute(X, alwaysDrop, owner = X, markerKey = 'destMarker', guideFirst = false) {
  if (guideFirst) X.guide.off();
  owner[markerKey] = hideMissionTarget(X, owner[markerKey], alwaysDrop);
  if (!guideFirst) X.guide.off();
}

// Scripted roadside introductions hand off to the same timed route sequence.
export function createRouteIntroduction(X, mission, { route, pace, margin, caller, duration, target, color, present, departure }) {
  const { car, pedestrians } = X;
  return {
    start(slot) {
      const len = route()[1], limit = len / pace + margin;
      let cit = takeMissionCallers(slot)[0] ?? -1;
      if (cit < 0 || !pedestrians.info(cit)) {
        cit = pedestrians.spawnScripted(caller, car.x + Math.cos(car.th) * 2.6, car.z - Math.sin(car.th) * 2.6);
      }
      if (cit >= 0) {
        pedestrians.face(cit, car.x, car.z);
        pedestrians.setBounce?.(cit, true);
      }
      return { slot, phase: 'give', len, limit, left: limit, t: 0, cit, pay: 0, resultLeft: 0 };
    },
    update(state, dt) {
      state.t += dt;
      if (state.phase !== 'give') return false;
      present(state);
      if (state.t > duration) {
        const { x, z } = target(state);
        state.left = state.limit;
        mission.start(state.limit);
        setMissionPhase(X, state, 'go');
        X.destMarker = startMissionRouteGuidance(X, x, z, color, route()[2]);
        departure();
      }
      return true;
    },
  };
}

export function finishRouteEncounter(X, state, ok, hold, { failure, success }) {
  setMissionPhase(X, state, 'done');
  stopMissionRoute(X);
  state.resultLeft = ok ? hold : 3.6;
  if (!ok) {
    failure();
    return;
  }
  success();
  X.hud.burst();
}

export function creditRouteEncounter(X, state, base, timedBonus, extra = 0) {
  const { PAY_X } = economyData;
  base *= PAY_X;
  const bonus = timedBonus ? Math.round(6 * PAY_X * clamp(state.left / state.limit, 0, 1) * 2) / 2 : 0;
  state.pay = base + bonus + extra;
  X.addFare(state.pay, 'food');
  return { base, bonus, total: state.pay };
}

// Keep the route and passenger teardown in the same order for both ride types.
export function finishPassengerRide(X, ride, ok, { phase = 'drop', clearAim = false } = {}) {
  ride.phase = 'drop';
  ride.resultLeft = ok ? 5.5 : 4;
  X.setPhase(phase);
  stopMissionRoute(X, true);
  if (clearAim) X.aim(0, 0, false);
  releaseMissionPassengers(X.pedestrians, ride.chars, X.car, ride.dest, ok);
}

export function createPassengerRoute(X, id, onOutcome) {
  const mission = createRouteEncounter({ id, onOutcome });
  return {
    start(ride, publishPhase = true) {
      mission.start(ride.limit, ride.dest.name);
      if (publishPhase) setMissionPhase(X, ride, 'ride');
      else ride.phase = 'ride';
      X.calls.hideBeacon();
      X.destMarker = startMissionRouteGuidance(X, ride.dest.x, ride.dest.z, '#ffd24a', ride.pts);
    },
    update(ride, dt, present, speed) {
      ride.left = mission.remainingAfter(dt);
      const distance = present(dt, speed);
      if (distance < X.destBeacon.R && (speed ?? X.speed()) < 2) mission.arrive();
      else mission.step(dt);
    },
    stop(ride, beforeRouteCleanup) {
      mission.stop();
      for (const { id } of ride.chars) {
        X.pedestrians.detach(id);
        X.pedestrians.remove(id);
      }
      beforeRouteCleanup?.();
      stopMissionRoute(X, true);
    },
    fail: mission.fail,
  };
}

export function createRacePhases({ hud, vehicle, T }, { moveRivals, checkFinish, leave }) {
  return (state, dt, rivals) => {
    if (state.state === 'count') {
      const count = 3 - Math.floor(state.t - 0.3);
      if (state.t > 0.3 && count !== state.lastCount) {
        state.lastCount = count;
        if (count > 0) hud.count(String(count), T('Pronti', 'Ready'));
      }
      moveRivals(dt, false);
      if (state.t >= 3.3) {
        state.state = 'race';
        state.t = 0;
        vehicle.holdSim(false);
        hud.count(T('VIA!', 'GO!'));
      }
      return;
    }
    moveRivals(dt, true);
    if (state.state === 'race') {
      let rank = 1;
      for (const rival of rivals) if (rival.done || rival.total > state.total) rank++;
      state.rank = rank;
      checkFinish(state);
    } else if (state.state === 'finish' && (state.resultT -= dt) <= 0) leave();
  };
}

export function updateRacePosition(state, track, car, hint, maxDistance) {
  const progress = track.project(car.x, car.z, hint, 70, maxDistance);
  if (!(progress >= 0)) return;
  let delta = progress - state.prevS;
  if (track.closed) {
    if (delta > track.L / 2) delta -= track.L;
    else if (delta < -track.L / 2) delta += track.L;
  }
  state.total += delta;
  state.prevS = progress;
}

export function advanceRaceCheckpoints(state, distances, count, onPassed) {
  while (state.cpi < count && state.total >= distances[state.cpi]) {
    onPassed(state, ++state.cpi);
  }
}

export function advanceRaceRival(rival, state, dt, go, finish, acceleration, brake, coast, track) {
  if (!go) { rival.v = 0; return false; }
  if (rival.done) {
    rival.v = Math.max(0, rival.v - coast * dt);
  } else {
    const gap = rival.total - state.total;
    const pace = rival.vmax * (gap < -60 ? 1.08 : gap > 70 ? 0.93 : 1);
    const limit = track ? Math.min(pace, track.at(rival.s + 14).cap * 1.05) : pace;
    const speed = limit * (0.96 + 0.04 * Math.sin(state.t * 0.8 + rival.wob));
    rival.v += clamp(speed - rival.v, -brake * dt, acceleration * dt);
  }
  rival.total += rival.v * dt;
  rival.s = rival.total;
  if (rival.done || !(rival.total >= finish)) return false;
  rival.done = true;
  return true;
}

export function completeRace(X, state, finished, rivals, prizes, multiplier, id, label, afterCredit) {
  state.state = 'finish'; state.resultT = 6; X.setPhase('finish');
  const ahead = rivals.filter(rival => rival.done).length;
  state.place = finished ? ahead + 1 : rivals.length + 1;
  state.prize = finished ? (prizes[state.place - 1] || 0) * multiplier : 0;
  if (state.prize > 0) {
    X.vehicle.garage.credit(state.prize);
    afterCredit?.();
  }
  X.addRaceResult(id, finished && state.place === 1);
  showRaceResult(state, label(), finished, X.T, X.hud);
}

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
};

const mk = () => ({ pts: null, cum: null, len: 0, cursor: 0, s0: 0, d: 0, px: 0, pz: 0, dx: 0, dz: 1 });
const SC = { d: 0, s: 0, i: 0, px: 0, pz: 0, dx: 0, dz: 1 };

function cumulativeLengths(pts) {
  const n = pts.length >> 1, c = new Float64Array(n);
  for (let i = 1; i < n; i++) c[i] = c[i - 1] + Math.hypot(pts[i * 2] - pts[i * 2 - 2], pts[i * 2 + 1] - pts[i * 2 - 1]);
  return c;
}

function setPts(o, pts) {
  const c = cumulativeLengths(pts);
  o.pts = pts; o.cum = c; o.len = c[c.length - 1]; o.cursor = 0; o.s0 = 0; o.d = 0;
}

// Race controllers supply their own course, guards and speed limits. The
// sampled line owns distance, tangents and projections for both land and water.
export function createRacingLine(points, spacing, { closed, speedCaps = false } = {}) {
  const cum = cumulativeLengths(points), length = cum[cum.length - 1];
  const segments = Math.max(8, Math.round(length / spacing)), ds = length / segments;
  const N = closed ? segments : segments + 1;
  const x = new Float32Array(N), z = new Float32Array(N);
  const tx = new Float32Array(N), tz = new Float32Array(N);
  const vcap = speedCaps ? new Float32Array(N) : null;
  const sample = { x: 0, z: 0, tx: 0, tz: 1 };
  if (vcap) sample.cap = 60;
  const indexAt = closed ? i => (i % N + N) % N : i => clamp(i, 0, N - 1);
  let segment = 0;
  for (let i = 0; i < N; i++) {
    const s = i * ds;
    while (segment < cum.length - 2 && cum[segment + 1] < s) segment++;
    const l = cum[segment + 1] - cum[segment] || 1, u = clamp((s - cum[segment]) / l, 0, 1);
    const j = segment * 2, dx = points[j + 2] - points[j], dz = points[j + 3] - points[j + 1];
    x[i] = points[j] + dx * u;
    z[i] = points[j + 1] + dz * u;
    tx[i] = dx / l;
    tz[i] = dz / l;
  }

  function at(s) {
    if (closed) s = ((s % length) + length) % length;
    else if (s <= 0 || s >= length) {
      const i = s <= 0 ? 0 : N - 1, offset = i === 0 ? s : s - length;
      sample.tx = tx[i]; sample.tz = tz[i];
      sample.x = x[i] + tx[i] * offset;
      sample.z = z[i] + tz[i] * offset;
      if (vcap) sample.cap = vcap[i];
      return sample;
    }
    const f = s / ds, raw = Math.floor(f), u = f - raw, i = indexAt(raw), j = indexAt(raw + 1);
    sample.x = x[i] + (x[j] - x[i]) * u;
    sample.z = z[i] + (z[j] - z[i]) * u;
    const a = tx[i] + (tx[j] - tx[i]) * u, b = tz[i] + (tz[j] - tz[i]) * u;
    const l = Math.hypot(a, b) || 1;
    sample.tx = a / l; sample.tz = b / l;
    if (vcap) sample.cap = Math.min(vcap[i], vcap[j]);
    return sample;
  }

  function closestSample(px, pz, center, first, last, limitSquared) {
    let best = 1e12, selected = -1;
    for (let k = first; k <= last; k++) {
      const sampleIndex = center + k, i = closed ? indexAt(sampleIndex) : sampleIndex;
      if (i < 0 || i >= N) continue;
      const d = (x[i] - px) ** 2 + (z[i] - pz) ** 2;
      if (d < best) { best = d; selected = sampleIndex; }
    }
    return best > limitSquared ? -1 : selected;
  }

  // Keep the historical forward segment and lap index at the closest sample.
  function project(px, pz, hint, window, maxDistance) {
    const center = Math.round(hint / ds), radius = Math.ceil(window / ds);
    const selected = closestSample(px, pz, center, -radius, radius, maxDistance * maxDistance);
    if (selected < 0) return -1;
    const i = indexAt(selected), j = indexAt(selected + 1);
    const dx = x[j] - x[i], dz = z[j] - z[i], l2 = dx * dx + dz * dz;
    const u = l2 ? clamp(((px - x[i]) * dx + (pz - z[i]) * dz) / l2, 0, 1) : 0;
    return (selected + u) * ds;
  }

  function nearest(px, pz) {
    return Math.max(0, closestSample(px, pz, 0, 0, N - 1, Infinity)) * ds;
  }

  return { L: length, N, ds, closed, x, z, tx, tz, vcap, indexAt, at, project, nearest };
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

export function createGuide({ car, mapRoute, graph }) {   // graph: () => traffic.graph (or nothing: then the route is never recalculated)
  const R = mk(), B = mk();            // R: the route followed now; B: the baked route it came from (null for guide.to)
  let mode = 0, fixed = false, rIsB = false, dest = null, bS = 0, bMax = 0;
  let clk = 0, hold = 0, nextTry = 0, since = 99, offT = 0, awayN = 0, awayT = 0, lastOff = 0, wrongT = 0;
  const st = { plans: 0, fails: 0, why: '', reason: '', ms: 0, worstMs: 0, expanded: 0, worstExp: 0, cost: 0, kind: '', lastAt: -1 };
  const opt = { max: 5000 }, DE = { e: null, t: 0, d: 0 }, P = { x: 0, z: 0 }, tg = [], ts = [];   // opt.max: node expansions per search at most (about 1 ms per thousand; the resident graph has about 1400 nodes)

  function fillMap() {
    mapRoute.length = 0;
    const p = R.pts; for (let i = 0; i < p.length; i += 2) mapRoute.push([p[i], p[i + 1]]);
    mapRoute.i0 = 1; mapRoute.px = p[0]; mapRoute.pz = p[1];
  }
  function reset() { offT = awayN = awayT = wrongT = 0; lastOff = 0; since = 0; }
  function off() {
    R.pts = B.pts = null; mode = 0; fixed = false; rIsB = false; dest = null; bS = bMax = 0; nextTry = 0;
    mapRoute.length = 0; mapRoute.i0 = 0; reset();
  }
  function path(pts, o) {
    off();
    if (!pts || pts.length < 4) return;
    setPts(B, pts); R.pts = B.pts; R.cum = B.cum; R.len = B.len; R.cursor = R.s0 = R.d = 0; rIsB = true;
    mode = 1; fixed = !!(o && o.fixed); dest = { x: pts[pts.length - 2], z: pts[pts.length - 1] };
    fillMap(); reset(); hold = clk + 2;
  }
  function to(x, z) {   // no baked route: the way from the car to (x, z), found on the graph (or none yet: the arrow points straight)
    off(); mode = 2; dest = { x, z }; replan('start');
  }

  // ---- the new route
  function install(pts, kind) {
    setPts(R, pts); rIsB = false; fillMap(); reset(); hold = clk + GUIDE.HOLD; st.kind = kind;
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
    const g = graph && graph(); since = 0;
    if (!g || !g.plan || car.flying || (car.wet || 0) > 0.3) { nextTry = clk + GUIDE.RETRY; return false; }
    const sp = Math.hypot(car.vx, car.vz), hx = sp > 2.5 ? car.vx / sp : Math.sin(car.th), hz = sp > 2.5 ? car.vz / sp : Math.cos(car.th);
    const t0 = performance.now(); let res = null, kind = '';
    st.reason = why;
    if (dest && g.tileLoaded(dest.x, dest.z)) {   // the destination is here: straight to it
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
    st.plans++; st.cost = res.cost; st.lastAt = clk; st.why = '';
    install(res.pts, kind);
    return true;
  }

  // ---- every frame
  function update(dt) {
    clk += dt; since += dt;
    if (!R.pts) { if (mode === 2 && clk >= nextTry) replan('retry'); return; }
    scanAround(R, car.x, car.z, -1);
    R.cursor = SC.i; R.s0 = SC.s; R.d = SC.d; R.px = SC.px; R.pz = SC.pz; R.dx = SC.dx; R.dz = SC.dz;
    mapRoute.i0 = SC.i + 1; mapRoute.px = SC.px; mapRoute.pz = SC.pz;
    if (B.pts) {   // where the car is on the baked route (kept apart from R: R is a detour after a reroute)
      if (rIsB) { bS = R.s0; B.cursor = R.cursor; if (bS > bMax) bMax = bS; }
      else { scan(B, car.x, car.z, Math.max(0, B.cursor - 6), Math.min(B.cum.length - 1, B.cursor + 40), bMax - 80); if (SC.d < 30) { B.cursor = SC.i; bS = SC.s; if (bS > bMax) bMax = bS; } }
    }
    if (fixed || !graph) return;
    if (mode === 2 && st.kind === 'toward' && since >= GUIDE.TOWARD) { replan('toward'); return; }   // only part of the way so far: the next part, now that the lapa has moved on
    const sp = Math.hypot(car.vx, car.vz), arriving = R.len - R.s0 < 30;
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
    const why = offT >= GUIDE.OFF_T ? 'off' : awayN >= 2 ? 'away' : wrongT >= GUIDE.WRONG_T ? 'wrong' : '';
    if (why && clk >= hold && clk >= nextTry && since >= GUIDE.RATE) replan(why);
  }

  // where the arrow points: AHEAD m on from the car's place on the route, less of it the farther off the route the car is (far off: at the route)
  function ahead(dist) {
    if (!R.pts || R.len <= 0) return null;
    return at(R, Math.min(R.len, R.s0 + dist * clamp(1 - (R.d - 25) / 40, 0, 1)), P);
  }
  const state = () => ({ mode, fixed, dest, rIsB, bS, bMax, s0: R.s0, d: R.d, len: R.len, pts: R.pts ? R.pts.length / 2 : 0, mapN: mapRoute.length, i0: mapRoute.i0, offT, awayN, wrongT, hold, clk, ...st });
  return { path, to, off, update, ahead, state, has: () => !!R.pts, replan, route: () => R.pts, base: () => B.pts };
}
