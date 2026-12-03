// Fares of the free-roam events: tourists (hungry, centro), regular taxi rides, "a pulle" (Viale Diana, day and night) and the urgent long runs.
// A person on the kerb hailed the lapa (src/event-calls.js); this module takes over once the lapa stops: board, ride along the baked route
// (assets/missions/event-routes.json) before the clock runs out, drop. Pay = fare by distance + a tip that grows with speed (time left) + small tips for
// drifts, two wheels and close calls. Hitting pedestrians or cars costs nothing. Pay goes to the Garage wallet through 'pd-fare' (src/garage.js).
// createFares(X) -> { start(slot), update(dt), stop(), active(), stigghiola() }; X is the context built in src/missions.js.
import { randomBetween, randomChoice } from './rng.js';
import { clamp } from './math.js';
import { esc } from './esc.js';
import { formatClock, missionDistance } from './hud.js';
import missionLinesData from '../assets/missions/lines.json' with { type: 'json' };
import economyData from '../assets/gameplay/economy.json' with { type: 'json' };

const { TOURIST, DRIVER, FAVORITA, NIGHT_CLIENTS, PULLE, URGENT_LINES, NATIONS, FRIEND, STORIES, FAVORITA_VARIANTS } = missionLinesData;
const favoritaFor = id => FAVORITA_VARIANTS[id] ? { ...FAVORITA, client: { ...FAVORITA.client, ...FAVORITA_VARIANTS[id] } } : FAVORITA;
const { PAY_X } = economyData;

const TOURIST_POOL = ['tourist', 'tourist2', 'tourist', 'tourist2', 'borsa', 'signora2', 'teen2', 'suit2', 'kid2', 'teen'];
const fmtTpl = (tpl, d) => tpl.replace('{place}', d.name).replace('{food_en}', d.food_en || '').replace('{food_de}', d.food_de || '').replace('{food_fr}', d.food_fr || '');

export function createFares(X) {
  const { car, pedestrians, T, hud, eur, speed, say, driverPos, seatPos, seatFn, toast } = X;
  let f = null, lastDest = null, pedHits = 0, prevScrape = 0, prevSpeed = 0, clockT = 0, removePedKnock = null;
  const clearPedKnock = () => { removePedKnock?.(); removePedKnock = null; };
  const watchPedKnocks = () => { clearPedKnock(); pedHits = 0; removePedKnock = pedestrians.onKnock?.(() => { pedHits++; }) || null; };
  const natPick = () => { let r = Math.random() * NATIONS.reduce((a, n) => a + n[1], 0); for (const [k, w] of NATIONS) if ((r -= w) <= 0) return k; return 'en'; };
  const tline = (key, delay = 0) => {
    if (!f) return;
    const SL = f.story && f.story[key];   // a fare with a story (STORIES in assets/missions/lines.json): its lines replace the usual ones for that key; 'ambient' ones come in order, then the usual random ones
    if (SL) {
      const L = Array.isArray(SL) ? SL : SL[f.nat] || SL.en;
      if (key !== 'ambient') { say(randomChoice(L), seatPos, delay); return; }
      if (f.storyN < L.length) { say(L[f.storyN++], seatPos, delay); return; }
    }
    const L = f.friend ? (FRIEND[f.friend][key] || null) : f.cl ? (f.cl.client[key] || f.cl.client.ambient) : f.urgent ? (URGENT_LINES[key] || []) : f.sub === 'tourist' || f.sub === 'pulle' ? (TOURIST[key] && (TOURIST[key][f.nat] || TOURIST[key].en)) : null;
    if (key === 'ambient' && f.cl && f.cl.seq) { if (f.seqN < L.length) say(L[f.seqN++], seatPos, delay); else f.seqDone = true; return; }   // a client whose lines come in order (U cuinnutu): none left, none said
    if (L && L.length) say(randomChoice(L), seatPos, delay);
  };
  const dline = (key, delay = 1.4) => {
    if (key === 'ambient' && f && f.seqDone) return;   // his lines are over, so is the driver's answer
    if (f && f.story && f.sub === 'taxi' && (key === 'ambient' || key === 'arrive')) return;   // the usual driver lines are about a meal: a taxi passenger with a story is not going to one
    const L = f && f.cl ? f.cl.driver[key] : f && f.urgent && key === 'board' ? URGENT_LINES.driver : null;
    const src = L || DRIVER[key]; if (src) say(randomChoice(src), driverPos, delay);
  };
  function tip(amount, label) { amount *= PAY_X; f.tips += amount; toast('+' + eur(amount), label); }

  const routesOf = slot => (X.ROUTES[slot.key] || []).filter(r => r[0] !== lastDest || X.ROUTES[slot.key].length < 2);
  const basePay = (slot, len) => Math.round((slot.kind === 'urgent' ? 8 + len / 90 : slot.sub === 'pulle' || slot.sub === 'nightc' ? 9 + len / 70 : 4 + len / 110) * PAY_X * 2) / 2;
  // quote(slot): the ride is chosen before the passenger is met, so that a call (src/mission-director.js) can say where it goes and what it pays; start() then takes that very ride
  function quote(slot) {
    if (slot.street) { if (!slot.ride) return null; slot.quoted = slot.ride; }   // a ride from anywhere (src/fare-street.js): its destination and length are chosen there, and it has no baked route
    else { const opts = routesOf(slot); if (!opts.length) return null; slot.quoted = randomChoice(opts); }
    return { pay: basePay(slot, slot.quoted[1]), dest: X.destInfo(slot.quoted[0]).name };
  }
  function start(slot) {
    const sub = slot.sub, urgent = slot.kind === 'urgent', night = X.isNight();
    const opts = routesOf(slot);
    if (!slot.quoted && !opts.length) { X.endEvent(false); return; }
    const [destId, len, flat] = slot.quoted || randomChoice(opts); lastDest = destId; slot.quoted = null;
    const dest = X.destInfo(destId);
    const pts = flat;
    f = { slot, sub, urgent, friend: slot.friend || null, nat: natPick(), pulleNight: sub === 'pulle' && night, cl: slot.nc ? NIGHT_CLIENTS[slot.nc] : sub === 'pulle' && night ? favoritaFor(slot.id) : null, story: slot.kind === 'fare' && !slot.friend ? STORIES[slot.id.slice(5)] || null : null, storyN: 0, dest, len, pts, chars: slot.callers.slice().map((id, i) => ({ id, seated: false, slot: i, next: 0 })), phase: 'board', doorT: 0,
      base: 0, tips: 0, limit: 0, left: 0, ev: {}, wantsStig: sub === 'tourist' && Math.random() < 0.45, stigDone: false, sniffed: false, lateSaid: false, glam: null, discretion: 0, seqN: 0, said: {} };
    watchPedKnocks();
    slot.callers = [];
    // a second tourist sometimes
    if (sub === 'tourist' && f.chars.length === 1 && Math.random() < 0.4) {
      const i0 = pedestrians.info(f.chars[0].id);
      if (i0) { const id = pedestrians.spawnScripted(randomChoice(TOURIST_POOL), i0.x + 0.8, i0.z + 0.4); if (id >= 0) f.chars.push({ id, seated: false, slot: 1, next: 0 }); }
    }
    // pay and clock
    f.base = basePay(slot, len);
    if (!pts) f.leashR = Math.max(520, 0.35 * Math.hypot(dest.x - slot.x, dest.z - slot.z) + 250);   // no baked route to measure: the corridor src/missions.js allows round the straight line
    if (urgent) f.limit = f.left = len / (17.5 * (X.URGENT_TIGHT[slot.id] || 1)) + 18;
    else if (sub === 'pulle' || sub === 'nightc') f.limit = f.left = len / 8.4 + 30;
    else f.limit = f.left = len / 8.4 + 22;
    hud.toast(urgent ? T('Curri!', 'Hurry!') : T('Si paiti!', 'Off we go!'), dest.name);
    X.setPhase('board');
  }

  function startRide() {
    f.phase = 'ride'; X.setPhase('ride');
    X.calls.hideBeacon();
    if (f.pts) X.guide.path(f.pts); else X.guide.to(f.dest.x, f.dest.z);   // no baked route (a ride from anywhere): the guide finds the way
    X.destBeacon.set(f.dest.x, f.dest.z); X.destBeacon.show(true); X.destMarker = X.addMarker(f.dest.x, f.dest.z, '#ffd24a', 8, 'target');
    if (f.urgent) { say(randomChoice(X.URGENT_DEF[f.slot.id].say), seatPos, 0.2); tline('board', 2.2); dline('board', 3.6); }
    else if (f.sub === 'pulle' || f.sub === 'nightc') {
      if (f.cl) { say(randomChoice(f.cl.client.ask), seatPos, 0.2); say(randomChoice(f.cl.driver.ask), driverPos, 2.6); say(randomChoice(f.cl.driver.depart), driverPos, 5); }
      else { say(randomChoice(PULLE.ask), seatPos, 0.2); say(randomChoice(PULLE.driver), driverPos, 2.8); }
    } else if (f.sub === 'tourist') {
      say(fmtTpl(randomChoice(TOURIST.ask[f.nat] || TOURIST.ask.en), f.dest), seatPos, 0.2, 9);
      say(randomChoice(f.dest.meusa ? DRIVER.askMeusa : DRIVER.ask), driverPos, 1.8); say(randomChoice(DRIVER.depart), driverPos, 3.6);
    } else { say(T('Mi puaitti a ' + f.dest.name + ', per favore.', 'Take me to ' + f.dest.name + ', please.'), seatPos, 0.2, 9); say(randomChoice(DRIVER.depart), driverPos, 2); }
  }

  function updateBoard(dt) {
    const sp = speed(), sn = Math.sin(car.th), cs = Math.cos(car.th);
    for (const c of f.chars) {
      if (c.seated) continue;
      const info = pedestrians.info(c.id); if (!info) continue;
      const side = ((info.x - car.x) * cs - (info.z - car.z) * sn) >= 0 ? 1 : -1;
      const tx = car.x + sn * -1.0 + cs * side * 1.0, tz = car.z + cs * -1.0 - sn * side * 1.0;
      c.next -= dt;
      if (c.next <= 0) { pedestrians.walkTo(c.id, tx, tz, 2.8); c.next = 0.25; }
      if (Math.hypot(info.x - tx, info.z - tz) < 0.6) {
        c.seated = true; pedestrians.attachTo(c.id, seatFn(c.slot), { seated: true, blend: 0.4 });
        if (c.slot === 0) { tline('board'); if (f.sub !== 'taxi') dline('board', 1.6); }
      }
    }
    const all = f.chars.length && f.chars.every(c => c.seated);
    if (all) { f.doorT += dt; if (f.doorT > 0.3) startRide(); return; }
    // pulling away before everyone is in: whoever is aboard is the fare
    if (sp > 3.5 && Math.hypot(car.x - f.slot.x, car.z - f.slot.z) > 12) {
      if (f.chars.some(c => c.seated)) { for (const c of f.chars.filter(c => !c.seated)) pedestrians.remove(c.id); f.chars = f.chars.filter(c => c.seated); startRide(); }
      else { X.endEvent(false, true); return; }
    }
  }

  function updateRide(dt) {
    const sp = speed(), ev = f.ev;
    if (f.sub === 'pulle' && !f.glam && Math.hypot(car.x - f.dest.x, car.z - f.dest.z) < 450) spawnGlam();
    f.left -= dt;
    for (const k in ev) if (ev[k] > 0) ev[k] = Math.max(0, ev[k] - dt);
    ev.drift = ev.drift || 0; ev.wheels = ev.wheels || 0; ev.miss = ev.miss || 0; ev.wall = ev.wall || 0; ev.ped = ev.ped || 0; ev.fast = ev.fast || 0; ev.chat = ev.chat === undefined ? (f.story ? randomBetween(16, 22) : randomBetween(10, 18)) : ev.chat;   // a story's first line comes after the ask; this timer is counted down twice as fast (the loop over ev above takes it too), so 8 to 11 s
    // small tips
    f.driftAcc = (car.drift > 0.55 && sp > 7) ? (f.driftAcc || 0) + dt : Math.max(0, (f.driftAcc || 0) - dt * 2);
    if (f.driftAcc >= 1) { f.driftAcc = 0; tip(1.5, T('Sciddicata!', 'Drift!')); if (Math.random() < 0.5) { tline('drift'); dline('drift'); } }
    f.wheelAcc = (car.tip > 0.55 && sp > 7) ? (f.wheelAcc || 0) + dt : 0;
    if (f.wheelAcc >= 0.6 && ev.wheels <= 0) { ev.wheels = 3; f.wheelAcc = 0; tip(2, T('Supra dui ruoti!', 'Two wheels!')); tline('wheels'); dline('wheels'); }
    f.speedAcc = sp > 21 ? (f.speedAcc || 0) + dt : 0;
    if (f.speedAcc >= 4) { f.speedAcc = 0; tip(1, T('Pidali a tavuliatta', 'Pedal to the metal')); if (ev.fast <= 0) { ev.fast = 20; tline('fast'); dline('fast'); } }
    if (sp > 8 && ev.miss <= 0) {
      let hit = false;
      const ag = X.traffic && X.traffic.agents ? X.traffic.agents() || [] : [];
      for (const a of ag) { const d = Math.hypot(a.x - car.x, a.z - car.z) - (a.r || 1.2); if (d > 0.55 && d < 1.2) { hit = true; break; } }
      if (!hit && pedestrians.near && pedestrians.near(car.x + car.vx * 0.25, car.z + car.vz * 0.25, 1.5) > 0) hit = true;
      if (hit) { ev.miss = 1.6; tip(1, T('Pi nu pilu!', 'Close call!')); if (Math.random() < 0.5) { tline('miss'); dline('miss'); } }
    }
    // walls and people only make the passengers talk, they cost nothing
    if (car.scrape > 5 && prevScrape <= 5 && ev.wall <= 0 && prevSpeed > 5) { ev.wall = 1.2; tline('hitWall'); dline('hitWall'); }
    prevScrape = car.scrape; prevSpeed = sp;
    if (pedHits > 0) { pedHits = 0; if (ev.ped <= 0) { ev.ped = 1.0; tline('hitPed'); dline('hitPed', 1.8); } }
    ev.chat -= dt;
    if (ev.chat <= 0) { ev.chat = f.cl && f.cl.seq ? randomBetween(28, 44) : randomBetween(14, 24); if (!f.urgent) { tline('ambient'); dline('ambient', 1.8); } }
    if (f.wantsStig && !f.sniffed) for (const v of X.vendors) if (v.kind === 'stigghiola' && v.cd <= 0 && Math.hypot(v.x - car.x, v.z - car.z) < 55) { f.sniffed = true; tline('smell'); toast(T('Chi prufumu!', 'What a smell!'), T('I turisti vonnu na stigghiola', 'The tourists want a stigghiola')); break; }
    if (f.left < 12 && !f.lateSaid) { f.lateSaid = true; tline('late'); dline('late'); }
    const d = Math.hypot(car.x - f.dest.x, car.z - f.dest.z);
    if (f.cl && f.cl.stages) for (const [r, k] of f.cl.stages) if (d < r && !f.said[k]) { f.said[k] = 1; tline(k); dline(k, 2.2); }   // lines said once, this far from the destination
    if (d < X.destBeacon.R && sp < 2.0) return finish(true);
    if (f.left <= 0) return finish(false);
  }

  // the glam night folk of Viale Diana: fully clothed, cheerful, and in on the joke (the old A Favorita mission)
  function spawnGlam() {
    f.glam = [];
    const nx = -f.dest.dz, nz = f.dest.dx, ids = ['glam1', 'glam2', 'glam3', 'glam3', 'glam1', 'glam2'], along = [-60, -42, -25, 18, 34, 56];
    ids.forEach((v, k) => {
      const sd = k % 2 ? -1 : 1, off = 5.8 + (k % 3) * 0.7, x = f.dest.x + f.dest.dx * along[k] + nx * sd * off, z = f.dest.z + f.dest.dz * along[k] + nz * sd * off;
      const id = pedestrians.spawnScripted(v, x, z); if (id < 0) return;
      pedestrians.face(id, f.dest.x + f.dest.dx * along[k], f.dest.z + f.dest.dz * along[k]); f.glam.push({ id, along: along[k] });
    });
  }

  function finish(ok) {
    clearPedKnock();
    f.phase = 'drop'; f.dropT = ok ? 5.5 : 4; X.setPhase('drop');
    X.destBeacon.show(false); X.dropMarker(X.destMarker); X.destMarker = null; X.guide.off();
    const d = f.dest, dx = d.vx - d.x, dz = d.vz - d.z, dl = Math.hypot(dx, dz) || 1, step = ok ? Math.min(dl, 7) : 9;
    f.chars.forEach((c, i) => {
      pedestrians.detach(c.id); c.seated = false;
      const tx = ok ? d.x + dx / dl * step + i * 0.8 : car.x + Math.sin(car.th + 1.2 + i) * 9, tz = ok ? d.z + dz / dl * step : car.z + Math.cos(car.th + 1.2 + i) * 9;
      pedestrians.walkTo(c.id, tx, tz, ok ? 2.2 : 3.2);
    });
    if (!ok) {
      tline('fail'); dline('fail', 2.0);
      if (f.sub === 'pulle' && !f.pulleNight) say(randomChoice(PULLE.fail), seatPos, 0.5);
      hud.result(`<h3>${T('Tiempu scadutu!', 'Time is up!')}</h3><div class="row"><span>${T('I passiggeri scinnunu e un pàganu', 'The passengers get out and do not pay')}</span></div>`, 3);
      f.total = 0; return;
    }
    // tip by speed: the more of the clock is left, the bigger it is; a streak of small tips came on the way
    const frac = clamp(f.left / f.limit, 0, 1), speedTip = Math.round(f.base * (f.urgent ? 1.4 : 0.9) * frac * 2) / 2;
    let discretion = 0;
    if (f.sub === 'pulle' || f.sub === 'nightc') discretion = Math.round(f.base * 0.4 * 2) / 2;
    const total = f.base + f.tips + speedTip + discretion;
    f.total = total; X.addFare(total);
    tline('arrive'); dline('arrive', 2.0);
    if (f.sub === 'pulle') {
      say(randomChoice(f.pulleNight ? f.cl.client.arrive : PULLE.arrive), seatPos, 0.8);
      const sorted = (f.glam || []).slice().sort((a, b) => Math.abs(a.along) - Math.abs(b.along));
      sorted.slice(0, 3).forEach((g, i) => say(FAVORITA.chorus[(i + (Math.random() < 0.5 ? 0 : 1)) % FAVORITA.chorus.length], X.charHead(g.id), 3.6 + i * 1.5));
      if (f.pulleNight && sorted.length && f.chars[0]) say(randomChoice(FAVORITA.client.caught), X.charHead(f.chars[0].id), 8);
    }
    hud.result(`<h3>${esc(d.name)}</h3>
      <div class="row"><span>${T('Cuoisa', 'Fare')}</span><span>${eur(f.base)}</span></div>
      <div class="row"><span>${T('Mancia lesta', 'Speed tip')}</span><span>+ ${eur(speedTip)}</span></div>
      <div class="row"><span>${T('Manci', 'Tips')}</span><span>+ ${eur(f.tips)}</span></div>
      ${discretion ? `<div class="row"><span>${T('Silenziu (a palora)', 'Discretion (your word)')}</span><span>+ ${eur(discretion)}</span></div>` : ''}
      <div class="row tot"><span>${T('Tutali', 'Total')}</span><span>${eur(total)}</span></div>`, 4.2);
    if (total >= f.base * 1.4) hud.burst();
  }


  function update(dt) {
    if (!f) return;
    clockT += dt;
    if (f.phase === 'board') updateBoard(dt);
    else if (f.phase === 'ride') updateRide(dt);
    else if (f.phase === 'drop') { f.dropT -= dt; if (f.dropT <= 0) { X.endEvent(f.total > 0); return; } }
    if (!f) return;
    // hud
    const tgt = f.phase === 'ride' ? f.dest : f.slot, dist = Math.hypot(tgt.x - car.x, tgt.z - car.z), ds = missionDistance(dist);
    if (f.phase === 'ride') {
      const m = Math.max(0, f.left);
      hud.set({ label: f.slot.title || (f.urgent ? T('Uiginti!', 'Urgent!') : f.sub === 'tourist' ? T('Puaittali a manciari', 'Take them to eat') : f.sub === 'pulle' ? T('A pulle', 'A pulle') : f.sub === 'nightc' ? (f.cl && f.cl.label ? T(f.cl.label[0], f.cl.label[1]) : T('Cliente ri nuttata', 'Night client')) : T('Cuoisa in taxi', 'Taxi ride')),
        title: f.dest.name, sub: (f.dest.addr ? f.dest.addr + '  ·  ' : '') + ds, time: formatClock(m), low: m < 12, frac: f.left / f.limit,
        target: f.dest, ledger: [T('Cuoisa ', 'Fare ') + eur(f.base + f.tips), T('Ncassu ', 'Total ') + eur(X.earned())] });
      X.aim(f.dest.x, f.dest.z, true);
    } else if (f.phase === 'board') { hud.set({ label: f.slot.title || T('Acchianunu', 'Boarding'), title: f.dest.name, sub: '', time: '', frac: null, target: null }); X.aim(0, 0, false); }
    else { hud.set({ label: f.slot.title || T('Ni viremu', 'Goodbye'), title: f.dest.name, sub: '', time: '', frac: null, target: null }); X.aim(0, 0, false); }
  }

  function stop(why) {
    clearPedKnock();
    if (!f) return;
    for (const c of f.chars) { pedestrians.detach(c.id); pedestrians.remove(c.id); }
    if (f.glam) for (const g of f.glam) pedestrians.remove(g.id);
    X.destBeacon.show(false); X.dropMarker(X.destMarker); X.destMarker = null; X.guide.off();
    f = null;
  }
  // the stigghiola vendor (src/missions.js) fed the tourists
  function stigghiola() { if (f && f.phase === 'ride' && f.wantsStig && !f.stigDone) { f.stigDone = true; tip(6, T('Stigghiola pê turisti', 'Stigghiola for the tourists')); tline('eat'); } }
  // sea: ends the ride like running out of time
  function drowned() { if (f && f.phase === 'ride') finish(false); }
  return { start, quote, update, stop, active: () => !!f, stigghiola, drowned, get state() { return f; } };
}
