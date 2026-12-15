// No mission line runs down a market: node tools/tests/market-routes.mjs (no browser, under a second).
// A player wrote that every mission through Ballarò failed (11 Dec 2026). The ride to the Mercato di Ballarò was led 235 m down the stall lanes: every stall hit raises the
// police and the clock is an open road's. tools/route-check had passed it, because there a stall across the line is only a warning (the lapa smashes through) and its drives
// run with no mission on: no clock, no police. This test reads the baked lines and the stalls (src/guide/market-lanes.js) and fails when
//   a baked line (rides, urgent runs, horns, rave, the landfill) has more than MAX_M metres between stalls, or
//   a place a ride ends at has a stall within DROP_M metres.
// The lines the guide plans while driving are checked in the browser by tools/route-check/check.mjs (reason: market).
import assert from 'node:assert/strict';
import { SNAP, ROUTES } from '../../src/events/event-routes.js';
import { MARKETS } from '../../src/streetlife/markets-data.js';
import { nearStall, stallLen, MARKET_K } from '../../src/guide/market-lanes.js';

export const MAX_M = 15, DROP_M = 6;
export const stallMetres = f => { let m = 0; for (let i = 0; i + 3 < f.length; i += 2) m += stallLen(f[i], f[i + 1], f[i + 2], f[i + 3]); return m; };

// the helper itself: a line down the first stalls of Ballarò counts, a line far from any market does not, and a stall behind the end of a stretch adds nothing
for (const market of MARKETS) for (const [x,z] of market.s) {
  assert.ok(nearStall(x,z,2.4));
  assert.ok(nearStall(x-2.3,z,2.4));
}
assert.ok(!nearStall(10000,10000,5.5));
const s0 = MARKETS[0].s[0];
assert.ok(stallLen(s0[0] - 10, s0[1], s0[0] + 10, s0[1]) >= 3, 'a line past a stall counts');
assert.equal(stallLen(5000, 5000, 5100, 5000), 0);
assert.equal(stallLen(s0[0] + 3, s0[1], s0[0] + 30, s0[1]) >= 0, true, 'never negative');
assert.ok(MARKET_K >= 4, 'a lane between stalls costs several times its length');

const bad = [];
for (const [id, list] of Object.entries(ROUTES)) for (const [dest, len, flat] of list) {
  const m = stallMetres(flat); if (m > MAX_M) bad.push(`${id} > ${dest}: ${Math.round(m)} m of its ${len} m run between market stalls (at most ${MAX_M})`);
  const D = SNAP['dest:' + dest]; if (!D) continue;
  // the line ends at the drop: the ring is at the place's road point and the arrows follow the line (the owner, 11 Dec 2026: the drop is where the arrows on the ground end)
  { const e = Math.hypot(flat[flat.length - 2] - D[0], flat[flat.length - 1] - D[1]); if (e > 1.5) bad.push(`${id} > ${dest}: the line ends ${e.toFixed(1)} m from the drop`); }
  let near = Infinity; for (const M of MARKETS) for (const s of M.s) near = Math.min(near, Math.hypot(s[0] - D[0], s[1] - D[1]));
  if (near < DROP_M) bad.push(`${id} > ${dest}: the drop is ${near.toFixed(1)} m from a market stall (at least ${DROP_M})`);
}
assert.deepEqual(bad, [], 'mission lines in the markets:\n' + bad.join('\n'));
console.log('market routes ok:', Object.values(ROUTES).reduce((n, l) => n + l.length, 0), 'baked lines');
