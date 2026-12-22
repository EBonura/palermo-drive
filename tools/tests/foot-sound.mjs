// tools/release/withbrowser.sh node tools/tests/foot-sound.mjs <packaged build>
// Muted. Steps are heard as the feet land, faster with the pace and not while standing, a jump ends in a landing, the door opens and shuts, and the engine comes up when the radio is off.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { startServer } from '../build/serve.mjs';
const pp = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const server = await startServer(resolve(process.argv[2] || 'dist'), ''), wait = ms => new Promise(r => setTimeout(r, ms));
const browser = await pp.launch({ executablePath: process.env.PD_CHROME, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
let failed = 0;
try {
  const page = await browser.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.setViewport({ width: 900, height: 500 });
  await page.evaluateOnNewDocument(() => { window.heard = []; window.__sfxTap = (n, k) => heard.push([n, +k.toFixed(2), Math.round(performance.now())]); });
  await page.goto(`http://127.0.0.1:${server.port}/?play&debug&help=0&weather=clear&time=13&cloud=off&p2p=off&veh=calessino&at=-1267.1,-2500,0.47258`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.game?.world && !document.querySelector('#loading:not(.gone)'), { timeout: 90000 });
  await page.keyboard.press('Shift'); await wait(2500);
  const during = async (ms, keys = []) => { await page.evaluate(() => { heard.length = 0; }); for (const k of keys) await page.keyboard.down(k); await wait(ms); for (const k of keys) await page.keyboard.up(k); return page.evaluate(() => heard.slice()); };
  const count = (h, re) => h.filter(x => re.test(x[0])).length;
  const get = await page.evaluate(() => { const E = game.vehicle.audio.a; return { on: !!E.ready, ctx: E.ctx?.state, radio: __pdRadio.enabled }; }); console.log('audio', get);
  const engine = () => page.evaluate(() => +game.vehicle.audio.a.engine.out.gain.value.toFixed(4));
  const with_ = await engine(); await page.evaluate(() => __pdRadio.setEnabled(false, false)); await wait(2500); const without = await engine();
  console.log('engine at idle, radio on', with_, 'off', without); assert.ok(without > with_ * 1.5, 'the engine comes up without music');
  await page.evaluate(() => { heard.length = 0; }); await page.evaluate(() => game.setOnFoot(true)); await wait(2500);
  const out = await page.evaluate(() => heard.slice()); console.log('getting out', JSON.stringify(out)); assert.equal(count(out, /^door-open$/), 1); assert.equal(count(out, /^door-shut$/), 1);
  const still = await during(1500); assert.equal(count(still, /^step/), 0, 'silent while standing');
  const walk = await during(2500, ['w']); await wait(500);
  const run = await during(2500, ['w', 'Shift']); await wait(500);
  console.log('steps in 2.5 s: walking', count(walk, /^step/), 'running', count(run, /^step/), JSON.stringify(run.slice(-2)));
  assert.ok(count(walk, /^step/) >= 4 && count(run, /^step/) >= 4 && count(walk, /^step/) < 14);
  const jump = await during(1500, ['Space']); console.log('jump', JSON.stringify(jump)); assert.equal(count(jump, /^sf-land$/), 1);
  assert.deepEqual(errors, []); console.log('steps, landing, door and engine passed');
} catch (e) { failed = 1; console.error(e.message); }
finally { await browser.close(); }
process.exit(failed);
