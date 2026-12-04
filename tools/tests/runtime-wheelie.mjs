import assert from 'node:assert/strict';
import path from 'node:path';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';
import { startServer } from '../build/serve.mjs';

const legacyRigIds = ['vespa', 'scooterone', 'motorino'];
const { server, port } = await startServer(path.resolve('.'), path.resolve('tools/build/node_modules/three'));
let browser;
try {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: [...GPU_ARGS, '--no-first-run'], defaultViewport: { width: 1280, height: 720 } });
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  await page.setRequestInterception(true);
  page.on('request', request => {
    const match = request.url().match(/^https:\/\/cdn\.jsdelivr\.net(\/npm\/.*)$/);
    if (match) request.continue({ url: `http://127.0.0.1:${port}/__cdn${match[1]}` }); else request.continue();
  });
  await page.goto(`http://127.0.0.1:${port}/?play&debug&fixres&gfx=low&warm=off&p2p=off`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.game?.traffic && game.world?.manifest && !document.getElementById('loading'), { timeout: 120000 });

  const results = await page.evaluate(async legacyIds => {
    const { vehicle, car } = game;
    const setKey = (code, pressed) => window.dispatchEvent(new KeyboardEvent(pressed ? 'keydown' : 'keyup', { code, bubbles: true }));
    const { listTwoWheelModels } = await import('/src/vehicles/two-wheel-builder.js');
    const { x, z, th } = car;
    const reset = () => {
      vehicle.teleport(x, z, th);
      Object.assign(car, { thr: 0, wet: 0 });
      setKey('KeyW', false); setKey('KeyX', false);
    };
    // Step the live controller at its fixed rate so host frame timing does not set the result.
    const run = frames => {
      const dt = 1 / 120;
      for (let i = 0; i < frames; i++) {
        vehicle.physics(dt);
        vehicle.updateVisual(dt);
      }
    };
    const legacy = [];
    for (const id of legacyIds) {
      const mounted = vehicle.takeStreetVehicle(id);
      reset();
      setKey('KeyW', true); setKey('KeyX', true);
      run(72);
      const raised = car.wheelie, speed = car.vf;
      setKey('KeyW', false); setKey('KeyX', false);
      run(96);
      legacy.push({ id, mounted, speed, raised, settled: car.wheelie });
    }
    const procedural = [];
    // The catalog rigs animate wheels and pedals through their own pose controller.
    for (const model of listTwoWheelModels()) {
      const mounted = vehicle.takeTwoWheeler({ modelId: model.id });
      const rig = game.scene.children.find(node => node.name === model.id);
      const front = rig?.getObjectByName('frontWheel'), rear = rig?.getObjectByName('rearWheel');
      const crank = rig?.getObjectByName('crankset');
      reset();
      setKey('KeyW', true);
      run(36);
      setKey('KeyW', false);
      procedural.push({ id: model.id, mounted, speed: car.vf, frontSpin: front?.rotation.x, rearSpin: rear?.rotation.x,
        crankSpin: crank?.rotation.x, pedaling: model.capabilities.supportsPedaling });
    }
    return { legacy, procedural };
  }, legacyRigIds);
  for (const { id, mounted, speed, raised, settled } of results.legacy) {
    assert.ok(mounted, `${id} legacy rig can be selected`);
    assert.ok(speed > 0.1, `${id} advances past the manual wheelie gate`);
    assert.ok(raised > 0.06, `${id} responds to W+X`);
    assert.ok(settled < raised, `${id} lowers after release`);
  }
  for (const { id, mounted, speed, frontSpin, rearSpin, crankSpin, pedaling } of results.procedural) {
    assert.ok(mounted && speed > 0.1, `${id} can be mounted and driven`);
    assert.ok(frontSpin > 0 && rearSpin > 0, `${id} advances both wheels`);
    if (pedaling) assert.ok(crankSpin > 0, `${id} advances the crankset`);
  }
  console.log(JSON.stringify({ results, errors }, null, 2));
  assert.deepEqual(errors, [], 'vehicle runtime has no browser exceptions');
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
}
