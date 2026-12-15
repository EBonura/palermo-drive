// tools/release/withbrowser.sh node tools/bench/billboard-stream.mjs BUILD
// Approximate CPU span from first text to last restore per animation frame.
// Upload submission duration excludes asynchronous GPU work.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';
const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const { server, port } = await startServer(resolve(process.argv[2]), '');
try {
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.evaluateOnNewDocument(() => {
    const groups = window.posterFrames = {};
    let frame = 0;
    requestAnimationFrame(function loop() { frame++; requestAnimationFrame(loop); });
    const canvas = CanvasRenderingContext2D.prototype, gl = WebGL2RenderingContext.prototype;
    for (const [obj, key] of [[canvas, 'fillText'], [canvas, 'restore'], [gl, 'texImage2D'], [gl, 'texSubImage2D']]) {
      const orig = obj[key];
      obj[key] = function (...args) {
        const c = obj === canvas ? this.canvas : args.at(-1);
        if (c?.height !== 3328 || c.width !== 512) return orig.apply(this, args);
        const t = performance.now(), result = orig.apply(this, args), end = performance.now();
        const g = groups[frame] ??= { start: t, span: 0, text: 0, uploads: 0, submit: 0 };
        if (obj === gl) { g.uploads++; g.submit += end - t; }
        else {
          if (key === 'fillText') g.text++;
          g.span = end - g.start;
        }
        return result;
      };
    }
  });
  await page.goto('http://127.0.0.1:' + port + '/?play&clean&debug&help=0&cloud=off&p2p=off&time=13&weather=clear&at=6744,3528,-1.07');
  await page.waitForFunction(() => window.game?.scene && !document.querySelector('#loading:not(.gone)') &&
    game.scene.getObjectByName('prop_billboard') && Object.values(window.posterFrames).some(g => g.uploads));
  await new Promise(r => setTimeout(r, 1250));
  const groups = await page.evaluate(() => Object.values(window.posterFrames));
  console.log(groups);
  assert.deepEqual(errors, []);
  assert.ok(groups.some(g => g.text));
  assert.equal(groups.reduce((n, g) => n + g.uploads, 0), 1);
} finally {
  await browser.close();
  server.close();
}
