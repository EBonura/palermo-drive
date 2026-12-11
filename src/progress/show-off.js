// Showing off pays (the owner's pick for Style, 5 December 2026): a drift, a ride on two wheels, a jump off a ramp or a close call, ended with people
// within 25 m to see it, brings a little cash, more for every Style tick of the vehicle (its own and its parts', src/garage/garage.js styleTicks).
// The detections are the ones the fares already use for their tips (src/events/event-fares.js: car.drift, car.tip, the traffic gap, pedestrians.near)
// and the jump that src/player/vehicle.js announces on landing ('pd-stunt'). While a passenger rides, the fare's own tips pay instead, so nothing pays twice.
// Pay goes to the Garage wallet through 'pd-fare', like every other payout.
// createShowOff(X) -> { update(dt, riding) }; X is the context built in src/events/missions.js.
import { garage } from '../garage/garage.js';
import { SHOW_CAP } from './economy.js';
import { nearAlbero } from '../landmarks/albero-falcone.js';

const SEEN_R = 25;                  // metres: someone must be this close to see it
const GAP = 2, CAP = SHOW_CAP, WINDOW = 60;   // one payout every 2 s at most, SHOW_CAP in any minute (src/progress/economy.js)
// base pay in euro at Style 0, before the Style factor; a good drift near people at Style 1 is about a tenth of an ordinary fare
const BASE = { drift: 2, wheels: 2.5, jump: 3, miss: 1.5 };
const LINE = { drift: ['Talìa chi stili! Sciḍḍicata', 'What style! Drift'], wheels: ['Talìa chi stili! Su’ ru ruati', 'What style! Two wheels'], jump: ['Talìa chi stili! Zumpu', 'What style! Jump'], miss: ['Talìa chi stili! Ppì nu pilu', 'What style! Close call'] };

export function createShowOff(X) {
  const { car, pedestrians, traffic, toast, eur, speed, T } = X;
  let clock = 0, lastPay = -99, paid = [], driftT = 0, wheelT = 0, missCool = 0, jump = null;
  addEventListener('pd-stunt', e => { if (e.detail && e.detail.kind === 'jump') jump = e.detail.t; });

  const seen = () => !!pedestrians.near && pedestrians.near(car.x, car.z, SEEN_R) > 0;
  function pay(kind, size = 1) {
    paid = paid.filter(t => clock - t < WINDOW);
    if (clock - lastPay < GAP || paid.length >= CAP || !seen()) return;
    const amount = Math.round(BASE[kind] * size * (1 + 0.08 * garage.styleTicks()) * 2) / 2;
    if (amount <= 0) return;
    lastPay = clock; paid.push(clock);
    dispatchEvent(new CustomEvent('pd-fare', { detail: { amount } }));
    toast('+' + eur(amount), T(...LINE[kind]));
  }

  function update(dt, riding) {
    clock += dt; missCool = Math.max(0, missCool - dt);
    if (riding || car.onFoot || car.flying || nearAlbero(car.x, car.z)) { driftT = 0; wheelT = 0; jump = null; return; }   // no showing off at the Albero Falcone (src/landmarks/albero-falcone.js)
    const sp = speed();
    // a drift pays when it ends, after a second or more of it: 1 s is the base, up to twice that for 3 s and longer
    if (car.drift > 0.55 && sp > 7) driftT += dt;
    else { if (driftT >= 1) pay('drift', Math.min(2, 0.5 + driftT / 2)); driftT = 0; }
    // two wheels (a bike's wheelie, a lapa on its side) pays when it ends, after 0.6 s
    if (car.tip > 0.55 && sp > 7) wheelT += dt;
    else { if (wheelT >= 0.6) pay('wheels'); wheelT = 0; }
    if (jump !== null) { pay('jump', Math.min(2, 0.5 + jump)); jump = null; }
    // a close call: a car passed within a hand's breadth at speed
    if (sp > 8 && missCool <= 0) {
      const ag = traffic && traffic.agents ? traffic.agents() || [] : [];
      for (const a of ag) { const d = Math.hypot(a.x - car.x, a.z - car.z) - (a.r || 1.2); if (d > 0.55 && d < 1.2) { missCool = 1.6; pay('miss'); break; } }
    }
  }
  return { update };
}
