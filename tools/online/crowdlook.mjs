// A crowd in one street: every player ends up knowing every other player's Autista and paint, and nobody's direct messages go over the relay's limit (2 a second, burst 6, for each sender:
// relay-worker/src/hub.rs on_to). The look and the paint are two direct messages for each player drawn (src/online/appearance.js), a drink, a slap, a bump and every message of a Sciarra
// are direct messages too: what the look takes of the allowance, the others lose.
//   node tools/build/build.mjs --test-relay --out=<dist>;  tools/release/withbrowser.sh node tools/online/crowdlook.mjs --root <dist> [--n 6]
import { start, player, sleep, until, arg } from './lib.mjs';
const N = +arg('n', 6);
let bad = 0; const ok = (label, v, extra = '') => { console.log(label.padEnd(72), v ? 'OK  ' : 'FAIL', extra); if (!v) bad++; };
const h = await start();
try {
  const P = [];
  for (let i = 0; i < N; i++) P.push(await player(h, { name: 'P' + i, x: 160 + (i % 3) * 5, z: -190 + Math.floor(i / 3) * 6, size: [480, 270], isolated: true, extra: 'cloud=off&time=12' }));
  const t0 = Date.now(), r0 = h.relay.stats();
  const known = () => Promise.all(P.map(p => p.page.evaluate(() => [...window.__p2p.peers.values()].filter(q => q.shown && q.look).length)));
  const all = await until(async () => (await known()).every(n => n >= N - 1), 45000, 500);
  ok(`${N} players in one street: each has every other's look`, !!all, JSON.stringify(await known()) + ` after ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  await sleep(35000);   // past the time the looks are sent again
  const r1 = h.relay.stats();
  ok('the relay dropped no direct message for its rate', r1.rateDropped - r0.rateDropped === 0, `${r1.rateDropped - r0.rateDropped} dropped`);
  // a slap now, right after the looks went round again, must still get through
  const [A, B] = P;
  for (const p of [A, B]) await p.page.evaluate(() => window.game.setOnFoot(true));
  await sleep(500);
  const a = await A.page.evaluate(() => [window.game.car.x, window.game.car.z]);
  await B.page.evaluate(([x, z]) => { const c = window.game.car; c.x = x; c.z = z + 1.4; c.th = Math.PI; c.vx = c.vz = 0; }, a);
  await A.page.evaluate(() => { const c = window.game.car; c.th = 0; });
  await sleep(2500);
  const d0 = h.relay.stats().rateDropped;
  await A.page.bringToFront(); await A.page.keyboard.press('KeyF'); await sleep(1500);
  ok('a slap right after: not dropped by the relay', h.relay.stats().rateDropped === d0, `${h.relay.stats().rateDropped - d0} dropped`);
  for (const p of P) ok(p.name + ': no page errors', !p.errs.filter(e => !/ERR_|Failed to load/.test(e)).length, p.errs.join(' | ').slice(0, 200));
} finally { await h.close(); }
process.exit(bad ? 1 : 0);
