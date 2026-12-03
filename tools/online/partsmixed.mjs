// A page from before the parts and a page with them in the same room, on one relay that has them (wrangler dev of relay-worker/, or the simulator once it does):
// the old page sees every vehicle as a plain one and has no errors; the new page sees the old page's vehicle normally and a new page's parts.
//   tools/release/withbrowser.sh node tools/online/partsmixed.mjs --old <dist of origin/main built with --test-relay> --new <dist of this branch> --relay ws://127.0.0.1:8799/r [--shots <dir>]
import { start, player, sleep, until, arg } from './lib.mjs';
const shots = arg('shots', ''), oldH = await start({ root: arg('old') }), newH = await start({ root: arg('new') });
let bad = 0; const ok = (label, v, extra = '') => { console.log(label.padEnd(70), v ? 'OK  ' : 'FAIL', extra); if (!v) bad++; };
const peer = (P, name) => P.page.evaluate(n => { const p = window.__p2p.peerInfo().find(q => q.name === n); if (!p) return null; const r = window.__p2p.remotes.get(p.handle); return { handle: p.handle, shown: p.shown, rig: r && { has: !!r.model, type: r.type, pk: r.pk } }; }, name);
try {
  const parts = 'veh=calessino&liv=bianco&parts=spoiler:gt,exhaust:doppio,fly:ali,neon:rosa,swim:galleggianti';
  const A = await player(newH, { name: 'AnnaNew', x: 137, z: -212, extra: parts, size: [900, 500], isolated: true });   // new page, wears parts
  const B = await player(oldH, { name: 'BobOld', x: 142.5, z: -219, th: 0.12, extra: 'veh=vespa&liv=rosso', size: [900, 500], isolated: true });   // old page
  const C = await player(newH, { name: 'CaraNew', x: 142.5, z: -219, th: 0.12, size: [900, 500], isolated: true });   // new page
  ok('the old page sees AnnaNew', await until(async () => (await peer(B, 'AnnaNew'))?.rig?.has, 90000), JSON.stringify(await peer(B, 'AnnaNew')));
  ok('the new page sees AnnaNew with her parts', await until(async () => (await peer(C, 'AnnaNew'))?.rig?.pk, 30000), JSON.stringify(await peer(C, 'AnnaNew')));
  ok('the new page sees the old page\'s vespa as a plain vespa', await until(async () => { const r = (await peer(C, 'BobOld'))?.rig; return r && r.has && r.type === 'vespa' && r.pk === ''; }, 30000), JSON.stringify(await peer(C, 'BobOld')));
  ok('the old page sees the new page\'s lapa', await until(async () => (await peer(B, 'CaraNew'))?.rig?.has, 30000));
  await sleep(2500);
  const rb = (await peer(B, 'AnnaNew')).rig; ok('on the old page AnnaNew is a bare calessino', rb.type === 'calessino' && rb.pk === undefined, JSON.stringify(rb));
  if (shots) { await B.page.screenshot({ path: shots + '/old-page-sees-parts.png' }); await C.page.screenshot({ path: shots + '/new-page-sees-parts.png' }); }
  // she changes them; nothing breaks on the old page
  await A.page.evaluate(() => { const g = window.__p2p.garage; g.setPart('spoiler', 'biplano'); g.setPart('fly', ''); });
  ok('a change reaches the new page', await until(async () => (await peer(C, 'AnnaNew')).rig.pk.includes('spoilerbiplano'), 15000));
  await sleep(1500);
  ok('no errors, no bad frames, on any page', ![A, B, C].some(P => P.errs.length), JSON.stringify([A, B, C].map(P => P.errs)));
  for (const [n, P] of [['old', B], ['new', C]]) { const st = await P.page.evaluate(() => window.__p2p.stats); ok(n + ' page counted no bad frame', st.rxBad === 0, 'rxBad ' + st.rxBad); }
} finally { await oldH.close(); await newH.close(); }
console.log(bad ? `FAILED: ${bad}` : 'ALL PASSED');
process.exit(bad ? 1 : 0);
