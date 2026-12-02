import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { startServer } from '../build/serve.mjs';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';

const require = createRequire(new URL('../build/package.json', import.meta.url));
const { default: puppeteer } = await import(pathToFileURL(require.resolve('puppeteer-core')).href);
const root = process.cwd();
const { server, port } = await startServer(root, path.resolve('tools/build/node_modules/three'));
let browser;
try {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: [...GPU_ARGS, '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling'] });
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
  await page.setRequestInterception(true);
  page.on('request', request => {
    const match = request.url().match(/^https:\/\/cdn\.jsdelivr\.net(\/npm\/.*)$/);
    if (match) request.continue({ url: `http://127.0.0.1:${port}/__cdn${match[1]}` }); else request.continue();
  });
  await page.goto(`http://127.0.0.1:${port}/?debug&fixres`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.game?.traffic && !document.getElementById('loading'), { timeout: 90000 });
  await page.evaluate(() => { game.vehicle.garage.setVehicle('tascia'); game.vehicle.camState.mode = 1; });
  await page.waitForFunction(() => game.scene.getObjectByName('cockpit-car-cabin')?.visible, { timeout: 10000 });
  const carDetails = await page.evaluate(() => {
    const cabin = game.scene.getObjectByName('cockpit-car-cabin'), pedals = [];
    cabin.traverse(node => { if (node.name === 'cockpit-car-pedal') pedals.push(node); });
    const column = cabin.getObjectByName('cockpit-car-steering-column');
    return { lowerDash: !!cabin.getObjectByName('cockpit-car-lower-dash'), floor: !!cabin.getObjectByName('cockpit-car-floor'),
      pedals: pedals.length, column: !!column, columnOverlay: !!column && !column.material.depthTest && !column.material.depthWrite };
  });
  assert.deepEqual(carDetails, { lowerDash: true, floor: true, pedals: 2, column: true, columnOverlay: true });
  await page.evaluate(() => {
    const [x, z] = game.proj(38.1092, 13.3655);
    return new Promise(resolve => game.world.teleport(x, z, () => { game.placeAt(x, z); resolve(); }));
  });
  await page.waitForFunction(() => game.traffic.vehicles.some(v => !v.dead && !v.fly && ['bus', 'teamBus'].includes(v.ty.model)), { timeout: 60000 });
  await page.evaluate(() => {
    const bus = game.traffic.vehicles.find(v => !v.dead && !v.fly && ['bus', 'teamBus'].includes(v.ty.model));
    game.vehicle.takeStreetVehicle('tascia', game.traffic.takeVehicle(bus));
    game.vehicle.camState.mode = 4;
  });
  await page.waitForFunction(() => game.scene.getObjectByName('cockpit-radio-tablet')?.visible && game.scene.getObjectByName('cockpit-bus-cabin')?.visible, { timeout: 10000 });

  for (const viewport of [{ width: 1280, height: 720 }, { width: 390, height: 844 }]) {
    await page.setViewport({ ...viewport, deviceScaleFactor: 1 });
    for (const mode of [1, 4, 5]) {
      await page.evaluate(mode => { game.vehicle.camState.mode = mode; }, mode);
      await page.waitForFunction(mode => game.vehicle.camState.mode === mode &&
        game.scene.getObjectByName('cockpit-radio-tablet')?.visible === (mode !== 1) &&
        !!game.scene.getObjectByName('cockpit-mirrors')?.visible === (mode === 5), { timeout: 10000 }, mode);
      const result = await page.evaluate(() => {
        const { scene, camera } = game;
        const wheel = scene.getObjectByName('cockpit-bus-wheel');
        const tablet = scene.getObjectByName('cockpit-radio-tablet');
        const phone = scene.getObjectByName('cockpit-navigation-phone');
        const bounds = object => {
          scene.updateMatrixWorld(true);
          const min = { x: Infinity, y: Infinity }, max = { x: -Infinity, y: -Infinity };
          object.traverse(mesh => {
            if (!mesh.isMesh) return;
            const positions = mesh.geometry.attributes.position;
            const p = camera.position.clone();
            for (let i = 0; i < positions.count; i++) {
              p.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld).project(camera);
              min.x = Math.min(min.x, p.x); max.x = Math.max(max.x, p.x);
              min.y = Math.min(min.y, p.y); max.y = Math.max(max.y, p.y);
            }
          });
          return { min, max };
        };
        const original = wheel.rotation.z, wheels = [];
        for (const angle of [-2.2, 0, 2.2]) { wheel.rotation.z = angle; wheels.push(bounds(wheel)); }
        wheel.rotation.z = 0;
        const rim = bounds(wheel.getObjectByName('cockpit-bus-wheel-rim'));
        wheel.rotation.z = original;
        return { wheels, rim, gauge: bounds(scene.getObjectByName('cockpit-bus-instruments')), tablet: bounds(tablet), phone: bounds(phone), phoneVisible: phone.visible,
          mirrors: !!scene.getObjectByName('cockpit-mirrors')?.visible, tabletVisible: tablet.visible };
      });
      assert.ok(result.phoneVisible);
      assert.equal(result.mirrors, mode === 5);
      assert.ok(result.rim.min.y > -1 && result.rim.max.y < 1, JSON.stringify({ viewport, mode, rim: result.rim }));
      assert.ok(result.rim.max.y < result.gauge.min.y, JSON.stringify({ viewport, mode, rim: result.rim, gauge: result.gauge }));
      if (mode !== 1) {
        for (const wheel of result.wheels) assert.ok(wheel.max.x < result.tablet.min.x, JSON.stringify({ viewport, mode, wheel, tablet: result.tablet }));
        assert.ok(result.tablet.max.x < result.phone.min.x, JSON.stringify({ viewport, mode, tablet: result.tablet, phone: result.phone }));
        for (const rect of [result.tablet, result.phone]) assert.ok(rect.min.x > -1 && rect.max.x < 1 && rect.min.y > -1 && rect.max.y < 1, JSON.stringify({ viewport, mode, rect }));
      }
      await page.screenshot({ path: path.join(process.env.TEMP || root, `palermo-cockpit-bus-${viewport.width}-mode-${mode}.png`) });
    }
  }
  assert.deepEqual(errors, []);
  console.log('Bus cockpit display projection verified in three views at desktop and portrait sizes.');
} finally {
  await browser?.close();
  server.close();
}
