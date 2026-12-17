// tools/release/withbrowser.sh node tools/bench/part-pixels.mjs dist-stg
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';
import { SCENES } from '../perf/drives.mjs';

const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: true,
  args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const { server, port } = await startServer(resolve(process.argv[2]), '');
try {
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(`http://127.0.0.1:${port}/?play&debug&help=0&cloud=off&p2p=off&time=13&weather=clear&at=2024,2878,-2.0056`);
  await page.waitForFunction(() => window.game?.lean && !document.querySelector('#loading:not(.gone)'), { timeout: 90000 });
  for (const name of ['regioneSE','viale','liberta','foroBack','mondello','oreto']) {
    const [x,z,u,v] = name === 'regioneSE' ? [2024,2878,2010,2871] : SCENES[name].line;
    await page.evaluate(([x,z,yaw]) => {
      window.arrived = false;
      game.world.teleport(x,z, () => { game.placeAt(x,z,yaw); window.arrived = true; });
    }, [x,z,Math.atan2(u-x,v-z)]);
    await page.waitForFunction(() => window.arrived && game.world.visiblePending() === 0);
    const check = await page.evaluate(async () => {
      for (let i=0;i<16;i++) await new Promise(requestAnimationFrame);
      const { renderer, scene, camera, lean } = game, gl = renderer.getContext();
      const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
      function sample(linear) {
        lean.linearParts = linear;
        renderer.render(scene, camera);
        const pixels = new Uint8Array(w*h*4);
        gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
        const leaves = lean.debug.leaves();
        let frame = -1;
        for (const leaf of leaves) frame = Math.max(frame, leaf.userData.leanRuns?.frame ?? -1);
        const ranges = [];
        for (const leaf of leaves) {
          const r = leaf.userData.leanRuns;
          if (!r || r.frame !== frame) continue;
          ranges.push(leaf.id, r.n);
          for (let i=0;i<r.n;i++) ranges.push(r.firsts[i],r.counts[i]);
        }
        return { pixels, tris: lean.stats().runTris, ranges:JSON.stringify(ranges) };
      }
      // Synchronous draws between simulation ticks, including a warm-up.
      const now = performance.now(), date = Date.now(), savedDate = Date.now;
      Object.defineProperty(performance, 'now', { value: () => now, configurable: true });
      Date.now = () => date;
      sample(false);
      let a, b, tries = 0;
      // A shadow refresh can finish between two renders. Require identical
      // index ranges on every pair and a pixel-exact pair within four tries.
      do {
        a = sample(true);
        b = sample(false);
        if (a.ranges !== b.ranges || a.tris !== b.tris) throw Error('Static draw ranges changed');
        tries++;
      } while (tries < 4 && !a.pixels.every((x,i) => x === b.pixels[i]));
      delete performance.now;
      Date.now = savedDate;
      let differences = 0;
      for(let i=0;i<a.pixels.length;i++) if(a.pixels[i] !== b.pixels[i]) differences++;
      return { w,h, tries, differences, linear:a.tris, grouped:b.tris, error:gl.getError(),
        valid:a.pixels.some(x => x !== a.pixels[0] && x !== 255) };
    });
    console.log(name, JSON.stringify(check));
    assert.equal(check.error,0);
    assert.ok(check.valid && check.linear > 0);
    assert.equal(check.linear,check.grouped);
    assert.equal(check.differences,0);
  }
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
  server.close();
}
