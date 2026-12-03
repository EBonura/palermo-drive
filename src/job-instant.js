import { dangerAt, areaAt } from './danger.js';
import { createMissionSlot } from './event-calls.js';
import { createMissionObjectives, createInstantTimedJob } from './mission-engine.js';
import { showMissionTarget, hideMissionTarget } from './route-guide.js';

function createInstantSlot(kind, name, radius) {
  const slot = createMissionSlot({
    id: kind + ':1', kind, sub: kind, name, x: 0, z: 0, dx: 0, dz: 1, w: 6,
  }, {
    ox: 0, oz: 0,
    leash: () => ({ a: [slot.ox, slot.oz], b: [slot.tx ?? slot.ox, slot.tz ?? slot.oz], r: radius }),
  });
  return slot;
}

const MIN_N = 5, MAX_N = 10;            // people to knock over
const PER_PERSON = 6, MARGIN = 10, JITTER = 0.2;   // seconds each, seconds on top, and how much the per-person time may wander (+-)
const BASE = 10, PER_HEAD = 5;          // euro: 35 for five people, 60 for ten
const CROWD_R = 60, CROWD_MIN = 8;      // metres and people: the crowd round the lapa that makes it a place for this job
const HIT_LEASH_R = 3000;                   // metres from where it started: effectively never (the time limit is the end of it)
const LOW_T = 10;                      // seconds left when the clock turns red

export function setupHit(X) {
  const { car, T, hud, eur } = X;
  const slot = createInstantSlot('hit', 'Lavoretto', HIT_LEASH_R);
  const hudO = { label: '', title: '', sub: '', time: '', low: false, frac: 0, target: null }, rnd = (a, b) => a + Math.random() * (b - a);
  let controller;

  function render(e, remaining) {
    const left = Math.max(0, Math.ceil(remaining)), got = controller.engine.getObjectiveProgress('knock-targets');
    if (left !== e.shownT || got !== e.shownN) {
      e.shownT = left; e.shownN = got;
      hudO.label = T('Travagghieddu', 'Job');
      hudO.title = T('Pigghiali ri piattu', 'Knock them over');
      hudO.sub = `${got} / ${e.n}  ·  ${eur(e.pay)}`;
      hudO.time = left + ' s';
    }
    hudO.low = remaining < LOW_T; hudO.frac = remaining / e.secs;
    hud.set(hudO);
  }

  function result(e, ok, _reason, hold) {
    if (ok) {
      hud.result(T('Fattu!', 'Done!'), [[T('Cristiani nterra', 'People down'), e.n], [T('Picciuli', 'Pay'), eur(e.pay), true]], hold);
      hud.burst();
    } else hud.result(T('Truappu lientu', 'Too slow'), [[T('Cristiani nterra', 'People down'), `${controller.engine.getObjectiveProgress('knock-targets')} / ${e.n}`], [T('Nino un paga', 'Nino does not pay'), '']], hold);
  }

  controller = createInstantTimedJob(X, 'job-hit', {
    kind: 'hit', order: 3, slot, render, result,
    events: { 'pd-chaos'(_run, ev) {
      if (ev.detail?.kind === 'knock') controller.engine.recordEvent('collect', { itemId: 'knock' });
    } },
    find() {
      if (!X.pedestrians.near || X.pedestrians.near(car.x, car.z, CROWD_R) < CROWD_MIN) return null;
      const n = MIN_N + ((Math.random() * (MAX_N - MIN_N + 1)) | 0), secs = Math.round(n * PER_PERSON * rnd(1 - JITTER, 1 + JITTER) + MARGIN), pay = BASE + n * PER_HEAD;
      return {
        data: { n, secs, pay },
        offer: { ped: 'tuta', col: '#ff5a4a', tag: T('Travagghieddu', 'Job'), pay, who: 'Nino',
          line: T(`Pigghia ri piattu ${n} cristiani nta ${secs} sicunni. Nianti dumanni.`, `Knock ${n} people over in ${secs} seconds. No questions.`),
          note: T('si ci a fai', 'if you make it'), where: T('uora uora', 'right now') },
      };
    },
    start(s, data) {
      const j = data || { n: MIN_N, secs: 45, pay: BASE + MIN_N * PER_HEAD };   // started without a call (a test): the smallest one
      s.ox = car.x; s.oz = car.z;
      controller.start({ ...j, shownT: -1, shownN: -1 }, {
        titleIt: T('Pigghiali ri piattu', 'Knock them over'), titleEn: 'Knock them over',
        objective: createMissionObjectives('hit', [{ count: j.n }])[0],
      });
      hud.toast(T(`${j.n} cristiani, ${j.secs} sicunni`, `${j.n} people, ${j.secs} seconds`), T('Amunì!', 'Go!'));
    },
  });
}

const NEAR_R = 900, GRID = 100;                     // metres: how far an area of level 4 or 5 may be for the call, and the step of the search for a place in one
const MIN_D = 400, MAX_D = 900;                     // metres: how far the place is from the lapa
const QUIET_V = 30 / 3.6;                           // m/s, 30 km/h: any faster is noise
const RATE_V = 0.14, HORN = 0.12, NITRO = 0.6, HIT = 0.5, SCRAPE = 0.2, SCRAPE_V = 2.5, DRAIN = 0.035;   // the meter, per second or per event
const HOLD = 0.8, PAY_BASE = 60, PAY_PER_M = 10, LIMIT_BASE = 40, LIMIT_PER_M = 0.2, LEASH_R = 450;
const WAKE_AMT = 4;                                // the chaos amount that wakes the quarter

export function setupQuiet(X) {
  const { car, T, hud, eur, speed } = X;
  const slot = createInstantSlot('quiet', 'Consegna silenziosa', LEASH_R);
  const hudO = { label: '', title: '', sub: '', time: '', low: false, frac: 0, target: { x: 0, z: 0 } };
  let controller;

  // the place: a road point 400 to 900 m away whose own cell is of level 4 or 5. The cells are looked at on a coarse grid round the lapa, in a random order, and the first that gives a good
  // road point wins. Two road sources: the traffic graph (the roads of the tiles at full detail, which is where the lapa is; the outer quarters like Brancaccio have no other) and X.snapRoad
  // (the baked roads of the old centre, enough for Zisa), tried in that order.
  const sx = [], sz = [];
  function findPlace() {
    const G = X.traffic && X.traffic.graph;
    sx.length = sz.length = 0;
    for (let x = -MAX_D; x <= MAX_D; x += GRID) for (let z = -MAX_D; z <= MAX_D; z += GRID) { const d = Math.hypot(x, z); if (d >= MIN_D - 50 && d <= MAX_D + 50 && dangerAt(car.x + x, car.z + z) >= 4) { sx.push(car.x + x); sz.push(car.z + z); } }
    for (let n = Math.min(sx.length, 16); n > 0; n--) {
      const i = (Math.random() * sx.length) | 0, qx = sx[i] + (Math.random() - 0.5) * GRID, qz = sz[i] + (Math.random() - 0.5) * GRID;
      sx[i] = sx[sx.length - 1]; sz[i] = sz[sz.length - 1]; sx.length--; sz.length--;
      let px = 0, pz = 0, ok = false;
      const nn = G ? G.nearestNode(qx, qz, 60, true) : -1;
      if (nn >= 0) { const q = G.nodePos(nn); px = q[0]; pz = q[1]; ok = true; }
      else { const sn = X.snapRoad(qx, qz); if (sn.d < 60) { px = sn.x; pz = sn.z; ok = true; } }
      const d = Math.hypot(px - car.x, pz - car.z);
      if (ok && d >= MIN_D && d <= MAX_D && dangerAt(px, pz) >= 4) return { x: px, z: pz, d };
    }
    return null;
  }
  // is the lapa in or near such an area: the lapa's own cell, then a ring of points at 150 m steps out to NEAR_R
  function near() {
    if (dangerAt(car.x, car.z) >= 4) return true;
    for (let r = 150; r <= NEAR_R; r += 150) for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; if (dangerAt(car.x + Math.cos(a) * r, car.z + Math.sin(a) * r) >= 4) return true; }
    return false;
  }

  function findOffer() {
    if (!X.isNight() || !near()) return null;
    const p = findPlace(); if (!p) return null;
    const pay = Math.round((PAY_BASE + p.d / PAY_PER_M) / 5) * 5, secs = Math.round(LIMIT_BASE + p.d * LIMIT_PER_M), area = areaAt(p.x, p.z);
    const data = { x: p.x, z: p.z, d: p.d, pay, secs, area };
    return { data, offer: { ped: 'nightboy', col: '#7d8cff', tag: T('Mutu e araciu', 'Quiet job'), pay, who: 'Gaetano',
      line: T('Puaitta sta busta rintra ô quaittiari. Araciu araciu, sienza fari scrusciu: un s’avi a arruspigghiari nuddu.', 'Take this envelope into the quarter. Slowly, no noise: nobody must wake up.'),
      note: T('araciu araciu', 'nice and slow'),
      where: area || T('quaittiari', 'quarter') } };
  }

  function render(e, remaining) {
    const noise = Math.min(100, Math.round(e.m * 100)), left = Math.max(0, Math.ceil(remaining)), d = Math.round(Math.hypot(car.x - e.x, car.z - e.z) / 10) * 10;
    if (noise !== e.shownN || left !== e.shownT || d !== e.shownD) {
      e.shownN = noise; e.shownT = left; e.shownD = d;
      hudO.label = T('Mutu e araciu', 'Quiet delivery');
      hudO.title = e.area || T('Quaittiari', 'Quarter');
      hudO.sub = `${d} m  ·  ${eur(e.pay)}  ·  ${T('scrusciu', 'noise')} ${noise}%`;
      hudO.time = left + ' s';
    }
    hudO.low = e.m > 0.7; hudO.frac = e.m;   // the bar is the noise: it turns red when the quarter is about to wake
    hud.set(hudO);
  }

  function result(e, ok, reason, hold) {
    hideMissionTarget(X); X.aim(0, 0, false);
    if (ok) {
      hud.result(T('Cunsignata, un s?arruspigghi? nuddu', 'Delivered, nobody woke up'), [[e.area || '', ''], [T('Picciuli', 'Pay'), eur(e.pay), true]], hold);
      hud.burst();
    } else if (reason === 'noise') hud.result(T('U quaittiari s?arruspigghi?!', 'The quarter woke up!'), [[T('Truappu scrusciu. Scappa!', 'Too much noise. Run!'), '']], hold);
    else hud.result(T('Truappu taiddu', 'Too late'), [[T('Gaetano un paga', 'Gaetano does not pay'), '']], hold);
  }

  function advance(e, dt) {
    const v = speed();
    if (v > QUIET_V) e.m += (v - QUIET_V) / QUIET_V * RATE_V * dt;
    else e.m -= DRAIN * dt;
    if (car.nosOn) e.m += NITRO * dt;
    if (car.scrape > SCRAPE_V) e.m += SCRAPE * dt;
    if (e.m < 0) e.m = 0;
    X.aim(e.x, e.z, true);
    const d = Math.hypot(car.x - e.x, car.z - e.z);
    e.still = d < X.destBeacon.R && v < 1.2 ? e.still + dt : 0;
    if (e.m >= 1) { e.m = 1; controller.engine.fail('noise'); return false; }
    if (e.still >= HOLD) { controller.engine.recordEvent('interact', { interactionId: 'quiet-deliver' }); return false; }
  }

  controller = createInstantTimedJob(X, 'job-quiet', {
    kind: 'quiet', order: 4, slot, find: findOffer, advance, render, result,
    events: { 'pd-horn': e => { e.m += HORN; }, 'pd-chaos': e => { e.m += HIT; } },
    afterResult(reason) {
      if (reason === 'noise') dispatchEvent(new CustomEvent('pd-chaos', { detail: { kind: 'wall', amt: WAKE_AMT } }));
    },
    start(s, j) {
      if (!j) { X.endEvent(false); return; }   // no call, no place: nothing to do
      s.ox = car.x; s.oz = car.z; s.tx = j.x; s.tz = j.z;
      controller.start({ ...j, m: 0, still: 0, shownN: -1, shownT: -1, shownD: -1 }, {
        titleIt: j.area || T('Quaittiari', 'Quarter'), titleEn: j.area || 'Quarter',
        objective: createMissionObjectives('quiet', [{ target: { x: j.x, z: j.z } }])[0],
      });
      showMissionTarget(X, j.x, j.z); X.guide.to(j.x, j.z); hudO.target.x = j.x; hudO.target.z = j.z;
      hud.toast(T('Araciu araciu', 'Nice and slow'), T('Sutta i trenta all’ura, nianti clacson', 'Under 30 km/h, no horn'));
    },
  });
}
