// The Garage parts of a player travel to the others (as their own frames, [7] and [14], once the relay said CAP_PARTS: src/online/wire.js, relay-worker/src/proto.rs): a remote rig wears them, a change in the Garage reaches them, and a page from before
// (main as it was) and a page that sends no parts still work. Two pages on a relay of this machine, and the wire format checked in Node against the info frames of the old page.
//   node tools/build/build.mjs --test-relay --out <dist>;  tools/release/withbrowser.sh node tools/online/parts.mjs --root <dist> [--shots <dir>]
import { start, player, sleep, until, arg } from './lib.mjs';
const shots = arg('shots', ''), tag = arg('tag', 'after'), shotOnly = process.argv.includes('--shot-only'), h = await start();
let bad = 0; const ok = (label, v, extra = '') => { console.log(label.padEnd(70), v ? 'OK  ' : 'FAIL', extra); if (!v) bad++; };

// ---- the wire, in Node ----
if (!shotOnly) {
  const { partsFrame, parseFrame, IN, OUT } = await import('../../src/online/wire.js');
  ok('[7] carries the codes and nothing else', [...partsFrame([8, 33, 127])].join() === '7,8,33,127' && [...partsFrame([])].join() === '7');
  const f = parseFrame(Uint8Array.from([14, 5, 0, 8, 127])); ok('[14][handle][codes] parses', f && f.type === IN.PARTS && f.handle === 5 && f.codes.join() === '8,127');
  ok('[14] with no codes parses (all taken off)', parseFrame(Uint8Array.from([14, 5, 0])).codes.length === 0);
  ok('a handle 0, a code of 128 or 17 codes are refused', !parseFrame(Uint8Array.from([14, 0, 0, 1])) && !parseFrame(Uint8Array.from([14, 5, 0, 128])) && !parseFrame(Uint8Array.from([14, 5, 0, ...new Array(17).fill(1)])));
  ok('CAPS says parts with bit 1 and the roster with bit 0', parseFrame(Uint8Array.from([12, 3])).parts && parseFrame(Uint8Array.from([12, 3])).rosterLong && !parseFrame(Uint8Array.from([12, 1])).parts);
  // the wire of the page from before (origin/main as it was, copied out of git): it must read the relay's new CAPS and know nothing of the rest
  const { execFileSync } = await import('node:child_process'), fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-oldwire-')), root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
  for (const f of ['wire.js', 'phrases.js']) fs.writeFileSync(path.join(dir, f), execFileSync('git', ['show', 'origin/main:src/online/' + f], { cwd: root }));
  const old = await import(path.join(dir, 'wire.js'));
  const oc = old.parseFrame(Uint8Array.from([12, 3])); ok('a page from before reads CAPS [12,3] as before (bit 0 only)', oc && oc.type === old.IN.CAPS && oc.rosterLong === true);
  ok('and the info it sends and reads is untouched: name only, 16 characters whole', old.readInfo(old.packInfo(3, 2, 'abcdefghijklmnop'), 0).name === 'abcdefghijklmnop');
  fs.rmSync(dir, { recursive: true });
}

// ---- two pages ----
const rigOf = (P, id) => P.page.evaluate(id => { const r = window.__p2p.remotes.get(id); return r && { pk: r.pk, type: r.type, far: r.far, has: !!r.model }; }, id);
const partsOn = (P, id) => P.page.evaluate(id => window.__p2p.peerParts(id), id);
try {
  const A = await player(h, { name: 'AnnaBellaVespa16', x: 137, z: -212, extra: 'veh=calessino&liv=bianco&parts=spoiler:gt,exhaust:doppio,fly:ali,neon:rosa', size: [900, 500], isolated: true });
  const B = await player(h, { name: 'Bob', x: 137, z: -192, th: Math.PI, size: [900, 500], isolated: true });
  if (shotOnly) {   // a build from before has no hooks: only the picture (Bob drives up behind Anna, a little to the side)
    await sleep(8000); await B.page.evaluate(() => { const c = window.game.car; c.x = 142.5; c.z = -219; c.th = 0.12; c.vx = c.vz = 0; });
    await sleep(3000); await B.page.screenshot({ path: shots + '/' + tag + '-bob-sees-anna.png' }); await h.close(); process.exit(0);
  }
  const hid = await A.page.evaluate(() => Object.keys(window.__p2p.garage.partsOf()).sort().join());
  ok('Anna wears her parts', hid === 'exhaust,fly,neon,spoiler', hid);
  ok('they meet', await until(async () => (await B.page.evaluate(() => window.__p2p.peerInfo().find(p => p.name === 'AnnaBellaVespa16' && p.shown))), 90000));
  const hA = await B.page.evaluate(() => window.__p2p.peerInfo().find(p => p.name === 'AnnaBellaVespa16').handle);
  const p1 = await partsOn(B, hA); ok('Bob knows Anna\'s parts', Object.keys(p1 || {}).sort().map(k => k + p1[k]).join() === 'exhaustdoppio,flyali,neonrosa,spoilergt', JSON.stringify(p1));
  const r1 = await rigOf(B, hA); ok('and her rig on Bob\'s page is built with them', r1 && r1.has && r1.pk.includes('spoilergt') && r1.pk.includes('flyali'), JSON.stringify(r1));
  const nm = await B.page.evaluate(() => window.__p2p.peerInfo().find(p => p.handle).name); ok('her 16 character name is whole', nm === 'AnnaBellaVespa16', nm);
  // Anna's camera on Bob: Bob sees Anna from behind
  await B.page.evaluate(() => { const c = window.game.car; c.x = 142.5; c.z = -219; c.th = 0.12; c.vx = c.vz = 0; });
  if (shots) { await sleep(2500); await B.page.screenshot({ path: shots + '/' + tag + '-bob-sees-anna.png' }); }
  // a change in the Garage while online
  // (taking a part off: fitting one needs its node of the Garage tree owned, which a test page does not have)
  const p0 = await partsOn(B, hA); await A.page.evaluate(() => { const g = window.__p2p.garage; g.setPart('neon', ''); g.setPart('exhaust', ''); });
  ok('Anna changes her parts: Bob sees the change', !!p0.neon && !!p0.exhaust && await until(async () => { const p = await partsOn(B, hA); return p && !p.neon && !p.exhaust && p.swim === p0.swim; }, 15000), JSON.stringify([p0, await partsOn(B, hA)]));
  const r2 = await rigOf(B, hA); ok('and the rig is rebuilt', !r2.pk.includes('neon') && !r2.pk.includes('exhaust'), r2.pk);
  if (shots) { await sleep(1500); await B.page.screenshot({ path: shots + '/' + tag + '-bob-sees-anna-changed.png' }); }
  await A.page.evaluate(() => { const g = window.__p2p.garage; for (const p of ['spoiler', 'exhaust', 'neon', 'swim', 'fly']) g.setPart(p, ''); });
  ok('everything taken off: Bob sees a bare lapa again', await until(async () => { const r = await rigOf(B, hA); return r && r.pk === ''; }, 15000), JSON.stringify(await rigOf(B, hA)));
  ok('no page errors', !A.errs.length && !B.errs.length, JSON.stringify([...A.errs, ...B.errs]));
} finally { await h.close(); }
console.log(bad ? `FAILED: ${bad}` : 'ALL PASSED');
process.exit(bad ? 1 : 0);
