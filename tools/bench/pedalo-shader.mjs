// tools/release/withbrowser.sh node tools/bench/pedalo-shader.mjs dist-stg
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';
const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const { server, port } = await startServer(resolve(process.argv[2]), '');
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(`http://127.0.0.1:${port}/?play&debug&help=0&cloud=off&p2p=off&time=13&weather=clear&at=-2682,-9072,0`);
  await page.waitForFunction(() => window.game?.warm && !document.querySelector('#loading:not(.gone)'), { timeout: 90000 });
  await page.evaluate(() => {
    window.before = new Set(game.renderer.info.programs);
    game.placeAt(-3050, -9680, 1);
  });
  await page.waitForFunction(() => game.scene.children.filter(m => m.geometry?.attributes.aTint && m.instanceColor).length === 3,
    { timeout: 45000 });
  const result = await page.evaluate(() => {
    const { renderer, scene, camera } = game;
    renderer.render(scene, camera);
    const meshes = scene.children.filter(m => m.geometry?.attributes.aTint && m.instanceColor);
    const program = renderer.properties.get(meshes[0].material).currentProgram;
    return { counts: meshes.map(m => m.count).sort((a, b) => a - b),
      warm: window.before.has(program),
      late: renderer.info.programs.filter(p => !window.before.has(p) && p.cacheKey.includes('aTint')).length };
  });
  console.log(result);
  assert.deepEqual(result, { counts: [3, 5, 7], warm: true, late: 0 });
} finally { await browser.close(); server.close(); }
