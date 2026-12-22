// What drawing one frame costs the processor in two or more builds, on a machine that is busy with other things.
//   tools/release/withbrowser.sh node tools/perf/drawpair.mjs --builds <dist>,<dist>[,<dist>] [--spots qc,ballaro] [--rounds 20] [--frames 40] [--time 12]
// All the builds are open at once at the same place with their loops stopped, and take turns at drawing a short burst of frames while the camera pans a little, so the load of the
// machine falls on each alike. Per build: the median over the rounds of the burst's median frame, and how its frame compares with the first build's in the same round (median ratio, and in
// how many rounds it was faster). It is renderer.render alone, shadow pass included: no game code, and nothing about the graphics chip. No slowdown is set: read the ratios, not the ms.
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { SCENES } from './drives.mjs';
import { startServer } from '../build/serve.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url)), require = createRequire(path.join(HERE, '../build/package.json')), puppeteer = require('puppeteer-core');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const BUILDS = arg('builds').split(',').map(p => path.resolve(p)), SPOTS = arg('spots', 'qc').split(','), ROUNDS = +arg('rounds', 20), FRAMES = +arg('frames', 40), TIME = arg('time', '12');
const med = a => [...a].sort((x, y) => x - y)[a.length >> 1], wait = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: 'new', args: ['--mute-audio', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
for (const spot of SPOTS) {
  const at = SCENES[spot].at || [SCENES[spot].line[0], SCENES[spot].line[1], 0], pages = [];
  for (const root of BUILDS) {
    const { port } = await startServer(root, ''), page = await browser.newPage(); page.on('pageerror', e => console.log('page error', e.message.slice(0, 200)));
    await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
    await page.goto(`http://127.0.0.1:${port}/?cloud=off&p2p=off&help=0&play&fixres&debug&time=${TIME}&at=${at.join(',')}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction(() => window.game && !document.querySelector('#loading:not(.gone)'), { timeout: 300000, polling: 250 });
    await wait(15000); await page.evaluate(() => window.game.renderer.setAnimationLoop(null)); pages.push(page);
  }
  const burst = n => { const { renderer: r, scene: s, camera: c } = window.game, y = c.rotation.y, t = []; for (let i = 0; i < n; i++) { c.rotation.y = y + Math.sin(i / 6) * .05; c.updateMatrixWorld(); const a = performance.now(); r.render(s, c); t.push(performance.now() - a); } c.rotation.y = y; t.sort((a, b) => a - b); return [t[n >> 1], r.info.render.calls, r.info.render.triangles]; };
  for (const p of pages) await p.evaluate(burst, 150);   // the browser's compiler gets to its final code first
  const R = pages.map(() => []);
  for (let k = 0; k < ROUNDS; k++) for (let j = 0; j < pages.length; j++) { const i = (j + k) % pages.length; R[i][k] = await pages[i].evaluate(burst, FRAMES); }
  R.forEach((r, i) => { const ratio = r.map((x, k) => x[0] / R[0][k][0]); console.log(`${spot} ${BUILDS[i].split('/').slice(-2).join('/')}: ${med(r.map(x => x[0])).toFixed(3)} ms a frame, x${med(ratio).toFixed(3)} of the first, faster in ${ratio.filter(x => x < 1).length} of ${ROUNDS} | ${r[0][1]} draws, ${Math.round(r[0][2] / 1000)}k triangles`); });
  for (const p of pages) await p.close();
}
await browser.close(); process.exit(0);
