// The big map shows everybody online, not only the players the relay sends: with a staged roster followed by the simulator’s real v3 roster, a player we hold is at its exact place,
// the others at their 50 m square, and the map's own call (mapPlayers) is what draws them. Screenshot of the big map to --out.
//   tools/release/withbrowser.sh node tools/online/maproster.mjs --root <dist built with --test-relay> [--out dir]
import { start, player, sleep, arg, rosterBytes } from './lib.mjs';
const out = arg('out', '/private/tmp/claude-501/online'), h = await start();
let bad = 0; const ok = (label, v, extra = '') => { console.log(label.padEnd(66), v ? 'OK  ' : 'FAIL', extra); if (!v) bad++; };
const until = async (fn, ms = 8000) => { for (let t = 0; t < ms; t += 150) { const v = await fn(); if (v) return v; await sleep(150); } return null; };
try {
  const o = { relay: await h.newRelay(), size: [900, 500], isolated: true };
  const A = await player(h, { ...o, name: 'Anna', x: 137, z: -212 }), B = await player(h, { ...o, name: 'Bob', x: 177, z: -190 });
  ok('Anna and Bob meet', await until(() => A.page.evaluate(() => window.__p2p.remotes.size === 1), 90000));
  await sleep(2500);
  const bob = await A.page.evaluate(() => window.__p2p.mapPlayers());
  console.log('   before any roster', JSON.stringify(bob));
  ok('no roster: only the player we hold', bob.length === 1 && bob[0].name === 'Bob');
  const peers = await A.page.evaluate(() => window.__p2p.peerInfo()), bobHandle = peers[0].handle;
  // the roster a v3 relay would send: Bob (one square off his real place, as the relay rounds) and three players far away that we do not hold
  const far = [{ handle: 201, name: 'Carla', x: 3333, z: -4444 }, { handle: 202, name: 'Dino', x: -5120, z: 2740 }, { handle: 203, name: 'Elena', x: 6200, z: 5300 }];
  const bytes = Array.from(rosterBytes(5, [{ handle: bobHandle, name: 'Bob', x: 150, z: -200 }, ...far]));
  await A.page.evaluate(b => window.__p2p.inject([Uint8Array.from(b)]), bytes);
  const list = await A.page.evaluate(() => window.__p2p.mapPlayers()), by = n => list.find(p => p.name === n);
  const real = await A.page.evaluate(() => { const p = window.__p2p.player(window.__p2p.peerInfo()[0].handle); return { x: p.x, z: p.z }; });
  console.log('   with roster', JSON.stringify(list), 'Bob really at', JSON.stringify(real));
  ok('four players on the map', list.length === 4);
  ok('Bob (held) at his exact position, not the square', Math.abs(by('Bob').x - real.x) < 1e-6 && Math.abs(by('Bob').z - real.z) < 1e-6 && (real.x !== 150 || real.z !== -200));
  ok('Carla (roster only) at her 50 m square', by('Carla').x === 3350 && by('Carla').z === -4450);
  ok('Dino (roster only) at his 50 m square', by('Dino').x === -5100 && by('Dino').z === 2750);
  ok('Elena (roster only) at her 50 m square', by('Elena').x === 6200 && by('Elena').z === 5300);
  // a held player the roster left out (it keeps the nearest 40) stays on the map
  await A.page.evaluate(b => window.__p2p.inject([Uint8Array.from(b)]), Array.from(rosterBytes(4, far)));
  ok('a held player missing from the roster is kept', (await A.page.evaluate(() => window.__p2p.mapPlayers())).some(p => p.name === 'Bob'));
  await A.page.evaluate(b => window.__p2p.inject([Uint8Array.from(b)]), bytes);
  // the big map, from the minimap
  await A.page.evaluate(() => document.getElementById('mini').click()); await sleep(6000);
  console.log('   game state', await A.page.evaluate(() => window.__p2p.gameState()));
  // Only Bob is actually connected. The next v3 reply must evict all
  // three synthetic entries before the 15 s stale-roster timeout.
  const refreshed = await A.page.evaluate(() => window.__p2p.mapPlayers());
  ok('open map replaces synthetic entries with the current relay roster', refreshed.length === 1 && refreshed[0].name === 'Bob', JSON.stringify(refreshed));
  await A.page.screenshot({ path: `${out}/maproster-bigmap.png` });
  await A.page.mouse.move(450, 250); for (let i = 0; i < 10; i++) { await A.page.mouse.wheel({ deltaY: 300 }); await sleep(150); } await sleep(1500);   // zoomed out, to see the far ones
  await A.page.screenshot({ path: `${out}/maproster-bigmap-out.png` });
  console.log('   errors', A.errs, B.errs);
} finally { await h.close(); }
process.exit(bad ? 1 : 0);
