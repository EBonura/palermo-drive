// Exercise the normal keyboard interaction with an actually streamed parked
// two-wheeler. Debug access is used only to locate it and inspect state.
import assert from 'node:assert/strict';
import path from 'node:path';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { startServer } from '../build/serve.mjs';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';

const { server, port } = await startServer(path.resolve('.'), path.resolve('tools/build/node_modules/three'));
let browser;
try {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true,
    args: [...GPU_ARGS, '--no-first-run', '--disable-background-timer-throttling'],
    defaultViewport: { width: 1280, height: 720 } });
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.setRequestInterception(true);
  page.on('request', request => {
    const match = request.url().match(/^https:\/\/cdn\.jsdelivr\.net(\/npm\/.*)$/);
    if (match) request.continue({ url: `http://127.0.0.1:${port}/__cdn${match[1]}` });
    else request.continue();
  });
  await page.goto(`http://127.0.0.1:${port}/?debug&fixres&gfx=low&warm=off&footdebug`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  const ids = ['urban-scooter', 'sport-scooter', 'delivery-scooter', 'naked-moto', 'sport-moto', 'classic-moto',
    'city-bike', 'mountain-bike', 'trekking-bike', 'urban-e-scooter', 'commuter-e-scooter'];
  await page.waitForFunction(() => window.game?.props?.debugFootNear && window.game.world?.manifest, { timeout: 120000 });
  console.log('Waiting for a streamed procedural scooter location');
  await page.waitForFunction(() => {
    let found = false;
    game.props.debugFootNear(game.car.x, game.car.z, 180, (_kind, _x, _z, _h, _l, _w, ref) => {
      if (ref.sp?.kind === 'scooter') found = true;
    });
    return found;
  }, { timeout: 120000, polling: 1000 });
  const source = await page.evaluate(() => {
    let result = null;
    game.props.debugFootNear(game.car.x, game.car.z, 180, (_kind, _x, _z, _h, _l, _w, ref) => {
      if (!result && ref.sp?.kind === 'scooter') result = { x: ref.x, y: ref.y0, z: ref.z };
    });
    return result;
  });
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => game.pedestrianState.onFoot, { timeout: 10000 });
  await page.evaluate(source => Object.assign(game.car, { x: source.x + 2, z: source.z,
    deck: source.y - game.groundY(source.x + 2, source.z), vx: 0, vz: 0 }), source);
  await page.waitForFunction(ids => window.game?.scene?.children.some(o => ids.includes(o.name)), { timeout: 30000, polling: 500 }, ids);
  const candidates = await page.evaluate(ids => game.scene.children.filter(o => ids.includes(o.name))
    .map(o => ({ model: o.name, x: o.position.x, y: o.position.y, z: o.position.z, th: o.rotation.y })), ids);
  let selected = null;
  for (const candidate of candidates) {
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, -0.7]]) {
      await page.evaluate(({ candidate, dx, dz }) => {
        const x = candidate.x + dx, z = candidate.z + dz;
        Object.assign(game.car, { x, z, deck: candidate.y - game.groundY(x, z), vx: 0, vz: 0 });
      }, { candidate, dx, dz });
      try {
        await page.waitForFunction(model => game.pedestrianState.target === 'twoWheeler' &&
          game.pedestrianState.targetInfo?.model === model, { timeout: 1200, polling: 100 }, candidate.model);
        selected = candidate;
        break;
      } catch { /* Try another accessible side or parked vehicle. */ }
    }
    if (selected) break;
  }
  assert.ok(selected, 'a streamed parked two-wheeler must be reachable through the normal prompt');
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => !game.pedestrianState.onFoot, { timeout: 10000 });
  await page.waitForFunction(model => game.scene.children.some(o => o.name === model && o.visible &&
    Math.hypot(o.position.x - game.car.x, o.position.z - game.car.z) < 2), { timeout: 10000 }, selected.model);
  const mounted = await page.evaluate(model => ({ id: game.vehicle.activeVehicleId(), appearance: game.car.appearance,
    rigVisible: game.scene.children.some(o => o.name === model && o.visible && Math.hypot(o.position.x - game.car.x, o.position.z - game.car.z) < 2), x: game.car.x, z: game.car.z }), selected.model);
  assert.ok(mounted.rigVisible, `${selected.model} must be the visible player rig`);
  await page.keyboard.down('KeyW');
  await new Promise(resolve => setTimeout(resolve, 1200));
  await page.keyboard.up('KeyW');
  const driven = await page.evaluate(() => ({ x: game.car.x, z: game.car.z }));
  assert.ok(Math.hypot(driven.x - mounted.x, driven.z - mounted.z) > 0.1, 'mounted vehicle must respond to driving input');
  await page.waitForFunction(() => Math.hypot(game.car.vx, game.car.vz) <= 1, { timeout: 15000 });
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => game.pedestrianState.onFoot, { timeout: 10000 });
  const parked = await page.evaluate(model => ({ pose: game.pedestrianState.current,
    rigVisible: game.scene.children.some(o => o.name === model && o.visible &&
      Math.hypot(o.position.x - game.pedestrianState.current.x, o.position.z - game.pedestrianState.current.z) < 2) }), selected.model);
  assert.ok(parked.pose && parked.rigVisible, 'dismount must leave the same vehicle visible');
  await page.keyboard.press('KeyQ');
  await page.waitForFunction(() => !game.pedestrianState.onFoot, { timeout: 10000 });
  await page.waitForFunction(model => game.scene.children.some(o => o.name === model && o.visible &&
    Math.hypot(o.position.x - game.car.x, o.position.z - game.car.z) < 2), { timeout: 10000 }, selected.model);
  const reentered = await page.evaluate(model => ({ id: game.vehicle.activeVehicleId(), appearance: game.car.appearance,
    rigVisible: game.scene.children.some(o => o.name === model && o.visible && Math.hypot(o.position.x - game.car.x, o.position.z - game.car.z) < 2) }), selected.model);
  assert.equal(reentered.id, mounted.id, 're-entry retains vehicle identity');
  assert.deepEqual(reentered.appearance, mounted.appearance, 're-entry retains appearance');
  assert.ok(reentered.rigVisible, 're-entry retains the model');
  assert.deepEqual(errors, [], 'page JavaScript errors');
  console.log(JSON.stringify({ selected, mounted, driven, parked, reentered, errors }, null, 2));
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
}
