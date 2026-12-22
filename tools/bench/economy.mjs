// node tools/bench/economy.mjs
// What the jobs pay a minute and how long everything in the shops takes, from the game's own numbers.
// SPEED and WON come from the play log of 13 to 22 December 2026 (7,800 visits): the median driving speed, and jobs finished out of those finished or failed.
import fs from 'node:fs';
globalThis.location = { search: '' }; globalThis.addEventListener = () => {}; globalThis.dispatchEvent = () => {};
globalThis.localStorage = { getItem: () => null, setItem() {} };
const { ridePay, URGENT_RIDE_PAY, TIER_PRICE } = await import('../../src/progress/economy.js');
const { fareClock } = await import('../../src/events/fare-clock.js');
const { ROUTES } = await import('../../src/events/event-routes.js');
const { TREES, VEHICLES } = await import('../../src/garage/garage.js');
const { PRICE, STATS } = await import('../../src/sciarra/skills.js');
const { UNLOCK } = await import('../../src/sciarra/mossi.js');
const SPEED = 13, SETUP = 60;   // m/s; seconds to be rung, reach the caller and board, and for the result card
const WON = { fare: 0.79, urgent: 0.78 }, PLAYED = { median: 12.5, mean: 16.7 }, RISE = 1.1;   // PLAYED: euro of missions a minute in the 610 visits of 30 minutes and more, free roaming included, as logged before the rebalance. RISE: an estimate of what the rebalance adds (about 7% from the pay of the rides, the rest from jobs that no longer fail so often)
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const ride = (kind, tip, opts, urgent) => {
  const rows = Object.entries(ROUTES).filter(([k]) => k.startsWith(kind + ':')).flatMap(([, r]) => r.map(x => x[1]));
  const at = len => { const t = len / SPEED, lim = fareClock(len, { urgent }), base = ridePay(len, opts); return t > lim ? 0 : (base + base * tip * (1 - t / lim)) * WON[kind] / (t + SETUP) * 60; };
  const fast = len => { const v = 17, t = len / v, lim = fareClock(len, { urgent }), base = ridePay(len, opts); return t > lim ? 0 : (base + base * tip * (1 - t / lim)) * WON[kind] / (t + SETUP) * 60; };
  console.log(kind.padEnd(8), `${rows.length} routes, euro a minute at ${SPEED} m/s`, mean(rows.map(at)).toFixed(1), 'at 17 m/s', mean(rows.map(fast)).toFixed(1), '| shortest', ridePay(Math.min(...rows), opts), 'longest', ridePay(Math.max(...rows), opts));
};
ride('fare', 0.9); ride('urgent', 1, URGENT_RIDE_PAY, true);
const parts = Object.values(TREES).flatMap(t => t.nodes).reduce((n, x) => n + (TIER_PRICE[x.tier] || 0), 0);
const cost = { vehicles: VEHICLES.reduce((n, v) => n + v.price, 0), parts, puteri: 1800, stats: STATS.length * PRICE.reduce((a, b) => a + b), moves: Object.values(UNLOCK).reduce((n, u) => n + u.eur, 0) };
const goals = [...fs.readFileSync(new URL('../../src/progress/goals.js', import.meta.url), 'utf8').matchAll(/^  g\(.*?', (\d+), /gm)].reduce((n, m) => n + +m[1], 0);
const all = Object.values(cost).reduce((a, b) => a + b);
const hours = eur => Object.entries(PLAYED).map(([k, v]) => `${k} ${(eur / v / RISE / 60).toFixed(1)}`).join(', ');   // fines and food are not in the log, so not in here
console.log(cost, 'all', all, 'goal prizes', goals, '| hours to buy everything:', hours(all - goals), '| hours to the wings alone:', hours(cost.puteri));
const upTo = lv => STATS.length * PRICE.slice(1, lv).reduce((a, b) => a + b, 0);
console.log('five stats to level 4, 6, 9, 10:', [4, 6, 9, 10].map(upTo).join(', '));
