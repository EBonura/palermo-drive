// Reproduce the moving orange wash in Piazza Borgo Vecchio at 23:00.
// node tools/bench/borgo-lights.mjs dist-stg [capture.jpg]
// Follow the start heading at 4 m/s through the square. Script the car pose
// so different pedestrian and furniture collisions cannot change the route.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';
import { startServer } from '../build/serve.mjs';

const [root = 'dist-stg', capture] = process.argv.slice(2);
const pp = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const browser = await pp.launch({ executablePath: CHROME, args: GPU_ARGS });
const { server, port } = await startServer(resolve(root), '');
try {
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewport({ width: 960, height: 500, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  await page.goto('http://127.0.0.1:' + port + '/?play&spot=77&debug&fixres&clean&help=0&time=23&weather=clear&cloud=off&p2p=off');
  await page.waitForFunction(() => window.game?.lean && !document.querySelector('#loading:not(.gone)') &&
    game.world.visiblePending() === 0, { timeout: 90000 });
  await new Promise(done => setTimeout(done, 2200));
  const { report, image } = await page.evaluate(async save => {
    const { car, scene, renderer, proj } = game;
    const lights = scene.children.filter(l => l.isPointLight && l.distance === 38);
    const { x, z, th } = car, [px, pz] = proj(38.1282784, 13.3585433);
    if (Math.hypot(x - px, z - pz) > 45) throw Error('Start pin is no longer Borgo Vecchio');
    const last = lights.map(l => ({ pos: l.position.clone(), on: false }));
    const report = { lights: lights.length, frames: 0, darkMoves: 0, driftingFrames: 0, peakMetres: 0, peakIntensity: 0 };
    const start = performance.now();
    let image;
    return new Promise(done => {
      function frame(now) {
        const distance = Math.min(55, Math.max(0, now - start) * 0.004);
        let movement = 0;
        for (let i = 0; i < lights.length; i++) {
          const { position, intensity } = lights[i], prev = last[i];
          const delta = prev.pos.distanceTo(position);
          if (prev.on && intensity > 0) movement = Math.max(movement, delta);
          else if (delta > 0.001) report.darkMoves++;
          report.peakIntensity = Math.max(report.peakIntensity, intensity);
          prev.pos.copy(position); prev.on = intensity > 0;
        }
        if (movement > 0.001) report.driftingFrames++;
        report.peakMetres = Math.max(report.peakMetres, movement);
        report.frames++;
        if (save && !image && distance >= 17.5) image = renderer.domElement.toDataURL('image/jpeg', .91);
        car.x = x + distance * Math.sin(th);
        car.z = z + distance * Math.cos(th);
        car.th = th;
        car.vx = car.vz = 0;
        if (distance >= 55) done({ report, image });
        else requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
  }, !!capture);
  if (image) writeFileSync(capture, Buffer.from(image.split(',')[1], 'base64'));
  console.log(JSON.stringify(report));
  assert.deepEqual(errors, []);
  assert.equal(report.lights, 2);
  assert.ok(report.frames > 100 && report.peakIntensity > 50, 'Night drive did not run with illuminated fixtures');
  assert.equal(report.driftingFrames, 0, 'A streetlight travelled between fixtures while lit');
  assert.ok(report.darkMoves > 0, 'The drive never exercised a light handoff');
} finally {
  await browser.close();
  server.close();
}
