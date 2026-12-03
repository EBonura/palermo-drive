// The Sicilian Wanderer (the director's job type 'wanderer', docs/missions-director.md): a likeness cameo of a Sicilian creator, a friend of the owner (src/wanderer.js). He stands in Piazza Garraffello,
// in the Vucciria, filming on his phone, and his call says who he is: THE SICILIAN WANDERER, in the call card, over his head, in the HUD and in the result.
//   call: answer it, the route leads to Piazza Garraffello. Stop near him: he gets in. Drive him a good stretch to the Castello della Zisa (about two kilometres), where he gets out and talks to camera
//   ("ciao a tutti amici, oggi vi porto a scoprire..."). Then he looks at the footage: the light was bad, the video did not come out, and he asks to go back to the start to do the shot again.
//   Back at Piazza Garraffello he is happy this time, pays and walks back to his spot, filming again. A bump (a wall, a person, a hard stop) shakes his video: he complains, and the steady-footage bonus shrinks.
//   pay: a taxi ride of both legs (src/event-fares.js basePay: (4 + len / 110) * PAY_X, to the half euro) plus up to 40 percent for steady footage (5 bumps and it is gone). There is no clock, the leash
//   (src/missions.js) is the only way to fail it. Nothing is built while the job is not running except the slot record; the name tag is src/wanderer.js's one sprite.
// He is a scripted pedestrian that src/wanderer.js owns: grab() takes him, give() lets him go. The words are [italian, english] pairs, Palermitan rewritten by me on 23 Nov 2026 to match the spelling of assets/missions/lines.json and the owner's rulings (puaittari, biedda, ccà, Paliaimmu, tuinnari, ntô, ’nu, ’na, grazzi, accura, araciu): still a DRAFT for him to correct.
// setup(X): called once by src/missions.js.
import { randomChoice } from './rng.js';
import { WANDERER_NAME } from './wanderer.js';
import { missionDistance } from './hud.js';
import { createMissionEngine } from './mission-engine.js';
import { esc } from './esc.js';
import economyData from '../assets/gameplay/economy.json' with { type: 'json' };
import profile from '../assets/missions/job-wanderer.json' with { type: 'json' };

const { PAY_X } = economyData;

const {
  channelUrl: CHANNEL, accentColor: COL, destination: DEST,
  roadLengthFactor: ROAD_K, bumpCooldown: BUMP_CD, bumpDeceleration: BUMP_DECEL,
  resultSeconds: DROP_T, missionCooldown: COOL, callLines: CARD,
  greetingLines: GREET, boardingLines: BOARD, ambientLines: AMBIENT,
  bumpLines: BUMP, arrivalLines: ARRIVE, retakeLines: AGAIN,
  returnLines: HOME, labels,
} = profile;
const L = { label: [WANDERER_NAME, WANDERER_NAME], ...labels };


export default function setup(X) {
  const { car, T, hud, eur, speed, say, pedestrians, groundAt } = X;
  const tx = a => T(a[0], a[1]);
  let dest = null, home = null;   // road points, found once
  const roads = () => {
    if (!dest) { const [vx, vz] = X.proj(DEST.lat, DEST.lon), sn = X.snapRoad(vx, vz); dest = { name: DEST.name, x: sn.x, z: sn.z }; }
    if (!home && X.wanderer) { const sn = X.snapRoad(X.wanderer.x, X.wanderer.z); home = { name: 'Piazza Garraffello', x: sn.x, z: sn.z }; }
  };
  let run = null, hits = 0;
  let removePedKnock = null;
  const clearPedKnock = () => { removePedKnock?.(); removePedKnock = null; };
  const watchPedKnocks = () => { clearPedKnock(); hits = 0; removePedKnock = pedestrians.onKnock?.(() => { hits++; }) || null; };
  const slot = { id: 'wanderer:garraffello', kind: 'wanderer', sub: 'wanderer', name: WANDERER_NAME, x: 0, z: 0, dx: 0, dz: 1, w: 6, callers: [], coolUntil: 0, shoutT: 0, holdT: 0, kerb: null, marker: null, cool: COOL,
    leash: () => { const r = run; if (!r) return { a: [car.x, car.z], b: [car.x, car.z], r: 520 }; return r.leg === 0 ? { a: r.s0, b: [home.x, home.z], r: 520 } : { a: [home.x, home.z], b: [dest.x, dest.z], r: Math.max(520, r.d * 0.35 + 250) }; } };
  const quote = () => { const len = run ? run.len : (roads(), Math.hypot(dest.x - home.x, dest.z - home.z) * ROAD_K); return Math.round((4 + 2 * len / 110) * PAY_X * 2) / 2; };

  X.director.add('wanderer', far => {
    const w = X.wanderer; if (!w || X.now() < slot.coolUntil) return null;
    if (Math.hypot(car.x - w.x, car.z - w.z) > far) return null;
    roads(); if (!dest || !home) return null;
    slot.x = home.x; slot.z = home.z;
    return { slot, instant: true, ped: 'wanderer', col: COL, tag: tx(L.tag), who: WANDERER_NAME, line: tx(randomChoice(CARD)), pay: quote(), note: tx(L.note), where: '→ ' + DEST.name, drop: () => {} };
  });

  const hudO = { label: '', title: '', sub: '', time: '', low: false, frac: null, target: null, ledger: null };
  const head = X.charHead;
  const mark = (r, p) => { X.destBeacon.set(p.x, p.z); X.destBeacon.show(true); r.marker = X.addMarker(p.x, p.z, COL, 8, 'target'); };
  const unmark = r => { X.destBeacon.show(false); if (r.marker) { X.dropMarker(r.marker); r.marker = null; } };
  const target = r => r.leg === 0 ? home : r.leg === 1 ? dest : home;

  const missionEngine = createMissionEngine({
    wallet: {
      add: baseAmount => {
        if (!run) return;
        const bonus = Math.round(baseAmount * 0.4 * Math.max(0, 1 - run.bumps / 5) * 2) / 2;
        run.bonus = bonus;
        run.total = baseAmount + bonus;
        X.addFare(run.total);
      },
    },
    onObjectiveComplete: ({ objective }) => {
      if (!run || objective.id !== 'drive-to-castle' || run.phase !== 'ride' || run.leg !== 1) return;
      arriveCastle(run);
    },
    onOutcome: ({ ok }) => {
      if (!run) return;
      if (ok && run.phase !== 'drop') finishSuccess(run);
      else if (!ok) { clearPedKnock(); X.endEvent(false); }
    },
  });

  X.kinds.wanderer = {
    engine: missionEngine,
    state: () => run, points: () => ({ dest, home }), slot,   // for the tests
    start() {
      roads(); const len = Math.hypot(dest.x - home.x, dest.z - home.z) * ROAD_K;
      run = { phase: 'goto', leg: 0, t: 0, s0: [car.x, car.z], id: -1, len, d: len / ROAD_K, base: 0, bumps: 0, bumpCd: 0, prevSp: 0, prevScr: 0, chat: 12, hold: 0, marker: null, script: null, homed: false, bonus: 0, total: 0, ok: false, drop: 0 };
      run.base = quote(); watchPedKnocks();
      missionEngine.registerMission({
        id: 'job-wanderer',
        titleIt: WANDERER_NAME,
        titleEn: WANDERER_NAME,
        reward: run.base,
        startPosition: { x: home.x, z: home.z },
        objectives: [
          { id: 'pickup-wanderer', type: 'complete-interaction', interactionId: 'pickup-wanderer', target: { x: home.x, z: home.z }, labelIt: tx(L.goto), labelEn: L.goto[1] },
          { id: 'drive-to-castle', type: 'reach-location', target: { x: dest.x, z: dest.z }, distanceThreshold: X.destBeacon.R, labelIt: DEST.name, labelEn: DEST.name },
          { id: 'return-to-garraffello', type: 'return-to-start', target: { x: home.x, z: home.z }, distanceThreshold: X.destBeacon.R, labelIt: tx(L.back), labelEn: L.back[1] },
        ],
      });
      missionEngine.start('job-wanderer');
      X.calls.hideBeacon(); X.setPhase('goto'); X.guide.to(home.x, home.z); mark(run, home);
      hud.toast(WANDERER_NAME, tx(L.goto));
    },
    update(dt) {
      const r = run; if (!r) return; r.t += dt;
      const w = X.wanderer, tgt = target(r), d = Math.hypot(car.x - tgt.x, car.z - tgt.z);
      hudO.label = WANDERER_NAME; hudO.target = null; hudO.time = ''; hudO.frac = null; hudO.low = false; hudO.ledger = null;
      if (r.phase === 'goto') {
        missionEngine.step(dt, {});
        const i = w.id() >= 0 ? pedestrians.info(w.id()) : null, dh = i ? Math.hypot(car.x - i.x, car.z - i.z) : d;
        hudO.title = tx(L.goto); hudO.sub = missionDistance(dh); hudO.target = home; hud.set(hudO); X.aim(home.x, home.z, true);
        if (i && dh < 14 && speed() < 2.2) { r.hold += dt; if (r.hold > 0.35) { r.id = w.grab(); r.phase = 'board'; r.t = 0; X.setPhase('board'); X.guide.off(); unmark(r); X.aim(0, 0, false); pedestrians.face(r.id, car.x, car.z); say(tx(randomChoice(GREET)), head(r.id), 0.2); } } else r.hold = 0;
        return;
      }
      if (r.phase === 'board') { missionEngine.step(dt, {}); board(r, dt); return; }
      if (r.phase === 'ride') {
        ride(r, dt); hudO.title = tgt.name; hudO.sub = (r.leg === 2 ? tx(L.back) + '  ·  ' : '') + missionDistance(d); hudO.target = tgt; hud.set(hudO); X.aim(tgt.x, tgt.z, true);
        missionEngine.step(dt, d < X.destBeacon.R && speed() < 2.0 ? { position: { x: car.x, z: car.z } } : {});
        return;
      }
      if (r.phase === 'out') {   // at the castle: he is out, talking to camera, and the shot did not come out
        missionEngine.step(dt, {});
        hudO.title = tgt.name; hudO.sub = ''; hud.set(hudO); X.aim(0, 0, false);
        while (r.script.length && r.t >= r.script[0][0]) r.script.shift()[1]();
        return;
      }
      if (r.phase === 'drop') { hudO.title = tx(L.bye); hudO.sub = ''; hud.set(hudO); if ((r.drop -= dt) <= 0) X.endEvent(r.ok); }
    },
    stop() {
      clearPedKnock();
      missionEngine.cancel('stopped');
      const r = run; if (!r) return; run = null;
      unmark(r); X.guide.off();
      if (r.id >= 0 && !r.homed) { pedestrians.detach(r.id); pedestrians.remove(r.id); X.wanderer.give(false); }   // not at home: he goes, and comes back to his spot with the crowd system
    },
  };
  addEventListener('pd-drowned', () => { if (run && (run.phase === 'ride' || run.phase === 'board')) missionEngine.fail('drowned'); });

  // he walks to the lapa and sits down (the same as the passengers of src/event-fares.js)
  function board(r, dt) {
    const i = pedestrians.info(r.id); if (!i) { missionEngine.fail('missing-pedestrian'); return; }
    hudO.title = tx(L.goto); hudO.sub = ''; hud.set(hudO); X.aim(0, 0, false);
    const sn = Math.sin(car.th), cs = Math.cos(car.th), side = ((i.x - car.x) * cs - (i.z - car.z) * sn) >= 0 ? 1 : -1, tx2 = car.x + sn * -1.0 + cs * side * 1.0, tz2 = car.z + cs * -1.0 - sn * side * 1.0;
    r.nx = (r.nx || 0) - dt; if (r.nx <= 0) { pedestrians.walkTo(r.id, tx2, tz2, 2.8); r.nx = 0.25; }
    if (Math.hypot(i.x - tx2, i.z - tz2) < 0.6) {
      pedestrians.attachTo(r.id, X.seatFn(0), { seated: true, blend: 0.4 });
      r.leg = r.leg === 0 ? 1 : 2; r.phase = 'ride'; X.setPhase('ride'); r.chat = 10; r.nx = 0;
      const p = target(r); X.guide.to(p.x, p.z); mark(r, p);
      if (r.leg === 1) { missionEngine.recordEvent('interact', { interactionId: 'pickup-wanderer' }); say(tx(BOARD[0]), X.seatPos, 0.3, 9); hud.toast(tx(L.toast), DEST.name); } else say(tx(randomChoice(AGAIN)), X.seatPos, 0.3, 9);
      r.prevSp = speed();
    }
  }
  // a bump shakes his video: a wall, a person, a hard stop
  function ride(r, dt) {
    const sp = speed(); r.bumpCd -= dt; r.chat -= dt;
    const wall = car.scrape > 5 && r.prevScr <= 5 && r.prevSp > 5, hard = dt > 0 && r.prevSp > 6 && (r.prevSp - sp) / dt > BUMP_DECEL, ped = hits > 0;
    r.prevSp = sp; r.prevScr = car.scrape; hits = 0;
    if ((wall || hard || ped) && r.bumpCd <= 0) { r.bumpCd = BUMP_CD; r.bumps++; say(tx(randomChoice(BUMP)), X.seatPos, 0.15); hud.toast(tx(L.shaky), r.bumps + ' / 5'); }
    if (r.chat <= 0) { r.chat = 16 + Math.random() * 10; say(tx(randomChoice(AMBIENT)), X.seatPos, 0); }
  }
  function arriveCastle(r) {   // the castle: out, to camera, the light is bad
    unmark(r); X.guide.off();
    r.phase = 'out'; r.t = 0; X.setPhase('speech');
    const sn = Math.sin(car.th), cs = Math.cos(car.th);
    pedestrians.detach(r.id); pedestrians.walkTo(r.id, car.x + cs * 3.2 - sn * 1.0, car.z - sn * 3.2 - cs * 1.0, 2.2);
    const s = (t, f) => [t, f];
    r.script = [s(1.6, () => { pedestrians.face(r.id, car.x - cs * 8, car.z + sn * 8); say(tx(ARRIVE[0]), head(r.id), 0); }), s(5.4, () => say(tx(ARRIVE[1]), head(r.id), 0)),
      s(8.6, () => say(tx(ARRIVE[2]), head(r.id), 0)), s(12.4, () => { say(tx(ARRIVE[3]), head(r.id), 0); hud.toast(WANDERER_NAME, tx(L.back)); }),
      s(15.8, () => { r.phase = 'board'; X.setPhase('board'); r.nx = 0; })];
  }
  function finishSuccess(r) {   // back at the start: it came out well this time
    clearPedKnock();
    unmark(r); X.guide.off();
    r.phase = 'drop'; X.setPhase('drop');
    pedestrians.detach(r.id); r.homed = true; X.wanderer.give(true);
    say(tx(HOME[0]), head(r.id), 0.5); say(tx(HOME[1]), head(r.id), 4.2);
    r.ok = true; r.drop = DROP_T;
    hud.result(`<h3>${esc(WANDERER_NAME)}</h3>
      <div class="row"><span>${esc(tx(L.base))}</span><span>${eur(r.base)}</span></div>
      <div class="row"><span>${esc(tx(L.bonus))}</span><span>+ ${eur(r.bonus)}</span></div>
      <div class="row tot"><span>${esc(tx(L.total))}</span><span>${eur(r.total)}</span></div>
      <div class="row"><a href="${CHANNEL}" target="_blank" rel="noopener noreferrer" style="pointer-events:auto;color:#f5a9c9;text-decoration:none;margin:6px auto 0;letter-spacing:.1em">▶ ${esc(tx(L.channel))}</a></div>`, DROP_T);
    if (r.bonus >= r.base * 0.25) hud.burst();
  }
}
