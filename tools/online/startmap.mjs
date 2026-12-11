// The first start map shows who is playing: a player who said yes joins the relay while the start map is open (before there is a car in the world) and asks for the roster; a player who said no, or has not answered, never opens a socket.
// Before the first drive only HELLO (name, vehicle, livery) and ROSTER asks go out: no state, so the relay holds no position for the player. Pictures of the first start map with a staged roster to --out.
//   node tools/build/build.mjs --test-relay --out <dist>;  tools/release/withbrowser.sh node tools/online/startmap.mjs --root <dist> [--out dir]
import { start, startBot, sleep, arg, rosterBytes } from './lib.mjs';
const out = arg('out', '/private/tmp/claude-501/online'), h = await start();
let bad = 0; const ok = (label, v, extra = '') => { console.log(label.padEnd(70), v ? 'OK  ' : 'FAIL', extra); if (!v) bad++; };
const until = async (fn, ms = 8000) => { for (let t = 0; t < ms; t += 150) { const v = await fn(); if (v) return v; await sleep(150); } return null; };
const conns = async url => (await fetch(url.replace(/^ws/, 'http').replace(/\/r$/, '/stats')).then(r => r.json())).connected;
// a first visit: the name is saved from an earlier visit, the answer never is (the card asks on every page open), the title and the start map as a player meets them
async function visit({ relay, size = [1280, 720], phone = false }) {
  const ctx = await h.browser.createBrowserContext(), page = await ctx.newPage(), errs = [];
  page.on('pageerror', e => errs.push(e.message.slice(0, 200)));
  if (phone) await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); else await page.setViewport({ width: size[0], height: size[1] });
  await page.evaluateOnNewDocument(() => { try { localStorage.setItem('palermoDrive.net.v1', JSON.stringify({ name: 'Tizio' })); } catch (e) { /* none */ } });
  await page.goto(`http://127.0.0.1:${h.port}/?help=0&ui=start&idlems=4000${phone ? '&touch' : ''}&relay=${encodeURIComponent(relay)}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__p2p && !document.querySelector('#loading:not(.gone)'), { timeout: 300000, polling: 250 });
  return { page, errs, ctx };
}
const answer = (v, yes) => v.page.evaluate(yes => dispatchEvent(new CustomEvent('pd-net-mode', { detail: yes })), yes);
const state = v => v.page.evaluate(() => ({ ...window.__p2p.relay(), tx: window.__p2p.stats.tx, screen: document.getElementById('pd-ui').dataset.screen }));
try {
  // 1. no answer yet: the start map is open and nothing connects
  const relay1 = await h.newRelay(); let v = await visit({ relay: relay1 }); await sleep(5000);
  let s = await state(v);
  ok('not answered: start map open, no socket', s.screen === 'start' && s.state === 'idle' && (await conns(relay1)) === 0, JSON.stringify(s));
  ok('not answered: the map asks nobody and shows nobody', (await v.page.evaluate(() => window.__p2p.mapPlayers())).length === 0);
  // 2. solo by choice
  await answer(v, false); await sleep(5000); s = await state(v);
  ok('answered no: still no socket', s.state === 'idle' && (await conns(relay1)) === 0, JSON.stringify(s));
  // 3. online by choice, with the start map open
  await answer(v, true);
  ok('answered yes: joins the relay from the start map', await until(async () => (await state(v)).ready, 20000));
  await sleep(1500); s = await state(v);
  ok('and the relay counts one connection', (await conns(relay1)) === 1);
  ok('only HELLO and a ROSTER ask went out (no state, no position)', s.tx === 2, 'tx ' + s.tx);
  // a neighbour that is playing: the relay must not have been told where we are, so it does not introduce us to him
  const bot = await startBot(relay1, { name: 'Anna', x: 137, z: -212 }); bot.state({ x: 137, z: -212 }); await sleep(2500);
  ok('a player who is driving is not told about us (we have no position)', bot.entered.size === 0, 'entered ' + bot.entered.size);
  // the roster a v3 relay sends: the map draws it
  const roster = Array.from(rosterBytes(3, [{ handle: bot.handle || 201, name: 'Anna', x: 137, z: -212 }, { handle: 202, name: 'Bob', x: 1800, z: 700 }, { handle: 203, name: 'Carla', x: -3300, z: 2100 }, { handle: 204, name: 'Dino', x: 600, z: -1400 }]));
  await v.page.evaluate(b => window.__p2p.inject([Uint8Array.from(b)]), roster);
  const mp = await v.page.evaluate(() => window.__p2p.mapPlayers());
  ok('the roster reaches the start map', mp.length === 4 && mp.some(p => p.name === 'Anna'), JSON.stringify(mp.map(p => p.name)));
  await sleep(1200);
  await v.page.screenshot({ path: `${out}/startmap-online-desktop.png` });
  // the start map counts as active: well past idlems (4 s) the socket is still up
  await sleep(9000); s = await state(v);
  ok('9 s past the idle limit on the start map: still connected', s.state === 'open' && s.ready, JSON.stringify(s));
  ok('and still nothing but HELLO and roster asks', s.tx <= 1 + 4, 'tx ' + s.tx);
  // out of the map (Back): the idle limit lets go
  await v.page.evaluate(() => document.querySelector('.pd-s-start [data-do=back]').click());
  ok('leaving the map: the socket is let go after the idle limit', await until(async () => (await state(v)).state === 'idle', 20000), JSON.stringify(await state(v)));
  ok('no page errors', v.errs.length === 0, v.errs.join(' | '));
  bot.close();
  // 4. the phone
  const relay2 = await h.newRelay(); const p = await visit({ relay: relay2, phone: true });
  await answer(p, true); await until(async () => (await state(p)).ready, 20000);
  await p.page.evaluate(b => window.__p2p.inject([Uint8Array.from(b)]), roster); await sleep(1500);
  await p.page.screenshot({ path: `${out}/startmap-online-phone.png` });
  ok('phone: online and ready on the start map', (await state(p)).ready);
} finally { await h.close(); }
console.log(bad ? `FAILED: ${bad}` : 'ALL PASSED');
process.exit(bad ? 1 : 0);
