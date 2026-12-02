import assert from 'node:assert/strict';
import path from 'node:path';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';
import { startServer } from '../build/serve.mjs';

const legacyRigIds = ['vespa', 'scooterone', 'motorino'];
const models = ['urban-scooter', 'sport-scooter', 'delivery-scooter',
  'naked-moto', 'sport-moto', 'classic-moto', 'city-bike', 'mountain-bike', 'trekking-bike',
  'urban-e-scooter', 'commuter-e-scooter'];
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
  await page.waitForFunction(() => window.game?.vehicle?.takeTwoWheeler && window.game?.traffic?.vehicles, { timeout: 120000 });

  const results = [];
  for (const rigId of legacyRigIds) {
    const ready = await page.evaluate(async id => {
      const game = window.game, vehicle = game.vehicle;
      if (!vehicle.setType?.(id)) return null;
      vehicle.teleport(game.car.x, game.car.z, 0);
      Object.assign(game.car, { wheelie: 0, thr: 0, vf: 0, vx: 0, vz: 0, wet: 0 });
      const profile = (await import('/src/vehicles/two-wheel-dynamics.js')).getWheelieProfile(id);
      return { modelId: id, enabled: profile.enabled, minSpeed: profile.minSpeed };
    }, rigId);
    assert.ok(ready, `${rigId} legacy rig can be selected`);
    await page.keyboard.down('w'); await page.keyboard.down('x');
    await new Promise(resolve => setTimeout(resolve, 1200));
    await page.keyboard.up('x'); await page.keyboard.up('w');
    await new Promise(resolve => setTimeout(resolve, 50));
    const raised = await page.evaluate(() => ({ speed: Math.abs(window.game.car.vf), angle: window.game.car.wheelie }));
    await new Promise(resolve => setTimeout(resolve, 900));
    const settled = await page.evaluate(() => window.game.car.wheelie);
    results.push({ ...ready, raised, settled });
    if (ready.enabled) {
      assert.ok(raised.speed >= ready.minSpeed, `${rigId} reaches its wheelie speed gate`);
      assert.ok(raised.angle > 0.06, `${rigId} responds to W+X`);
      assert.ok(settled < raised.angle, `${rigId} lowers smoothly after release`);
    } else assert.ok(raised.angle < 0.02, `${rigId} is disabled by its JSON profile`);
  }

  for (const modelId of models) {
    const ready = await page.evaluate(async id => {
      const game = window.game, vehicle = game.vehicle;
      const { getTwoWheelModel } = await import('/src/vehicles/two-wheel-builder.js');
      const { generatePlateText } = await import('/src/vehicles/plate-generator.js');
      const model = getTwoWheelModel(id), vehicleId = `wheelie-test:${id}`, plateText = generatePlateText(vehicleId);
      const record = { modelId: id, trafficId: vehicleId, id: vehicleId, options: { vehicleId, plateText, frameColor: model.frameColor }, appearance: { vehicleId, plateText, mainColor: model.frameColor } };
      if (!vehicle.takeTwoWheeler(record)) return null;
      const rig = vehicle.mountTwoWheeler(id, record.options);
      window.__wheelieRig = rig;
      vehicle.teleport(game.car.x, game.car.z, 0);
      Object.assign(game.car, { wheelie: 0, thr: 0, vf: 0, vx: 0, vz: 0, wet: 0 });
      rig.root.updateMatrixWorld(true);
      return { modelId: id, enabled: (await import('/src/vehicles/two-wheel-dynamics.js')).getWheelieProfile(id).enabled,
        startRootY: rig.root.position.y, frontY: rig.frontWheel.matrixWorld.elements[13] - rig.root.position.y,
        rearY: rig.rearWheel.matrixWorld.elements[13] - rig.root.position.y, minSpeed: (await import('/src/vehicles/two-wheel-dynamics.js')).getWheelieProfile(id).minSpeed };
    }, modelId);
    assert.ok(ready, `${modelId} can be mounted by the player controller`);
    await page.keyboard.down('w'); await page.keyboard.down('x');
    await new Promise(resolve => setTimeout(resolve, 1200));
    await page.keyboard.up('x'); await page.keyboard.up('w');
    await new Promise(resolve => setTimeout(resolve, 50));
    const raised = await page.evaluate(() => {
      const game = window.game, rig = window.__wheelieRig;
      rig.root.updateMatrixWorld(true);
      return { speed: Math.abs(game.car.vf), angle: game.car.wheelie,
        frontY: rig.frontWheel.matrixWorld.elements[13] - rig.root.position.y,
        rearY: rig.rearWheel.matrixWorld.elements[13] - rig.root.position.y };
    });
    await new Promise(resolve => setTimeout(resolve, 900));
    const settled = await page.evaluate(() => game.car.wheelie);
    results.push({ ...ready, raised, settled });
    if (ready.enabled) {
      assert.ok(raised.speed >= ready.minSpeed, `${modelId} reaches its wheelie speed gate`);
      assert.ok(raised.angle > 0.06, `${modelId} responds to W+X`);
      assert.ok(raised.frontY > ready.frontY + 0.08, `${modelId} lifts the front wheel`);
      assert.ok(Math.abs(raised.rearY - ready.rearY) < 0.03, `${modelId} holds rear wheel contact`);
      assert.ok(settled < raised.angle, `${modelId} lowers smoothly after release`);
    } else assert.ok(raised.angle < 0.02, `${modelId} is disabled by its JSON profile`);
  }
  console.log(JSON.stringify({ results, errors }, null, 2));
  assert.deepEqual(errors, [], 'wheelie gameplay has no browser exceptions');
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
}
