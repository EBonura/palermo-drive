import assert from 'node:assert/strict';
import path from 'node:path';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';
import { startServer } from '../build/serve.mjs';

const models = new Set([
  'urban-scooter', 'sport-scooter', 'delivery-scooter', 'naked-moto', 'sport-moto', 'classic-moto',
  'city-bike', 'mountain-bike', 'trekking-bike', 'urban-e-scooter', 'commuter-e-scooter',
]);
const { server, port } = await startServer(path.resolve('.'), path.resolve('tools/build/node_modules/three'));
let browser;
try {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true,
    args: [...GPU_ARGS, '--no-first-run', '--disable-background-timer-throttling'],
    defaultViewport: { width: 1280, height: 720 } });
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setRequestInterception(true);
  page.on('request', request => {
    const match = request.url().match(/^https:\/\/cdn\.jsdelivr\.net(\/npm\/.*)$/);
    if (match) request.continue({ url: `http://127.0.0.1:${port}/__cdn${match[1]}` });
    else request.continue();
  });
  await page.goto(`http://127.0.0.1:${port}/?debug&play&fixres&gfx=low&warm=off&p2p=off&help=0`,
    { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.game?.traffic?.vehicles && window.game?.world?.manifest,
    { timeout: 120000, polling: 200 });
  await page.waitForFunction(modelIds => game.traffic.vehicles.some(v => modelIds.includes(v.ty.model) && !v.dead && v.v > 0.5),
    { timeout: 180000, polling: 250 }, [...models]);
  await page.waitForFunction(() => game.traffic.debug?.plateBatches?.some(batch => batch.mesh.count > 0), { timeout: 10000 });

  const initial = await page.evaluate(modelIds => {
    const v = game.traffic.vehicles.find(agent => modelIds.includes(agent.ty.model) && !agent.dead && agent.v > 0.5);
    const body = game.scene.getObjectByName(`traffic_${v.ty.model}`);
    const riders = game.scene.getObjectByName('traffic_two_wheel_riders');
    return {
      model: v.ty.model, id: v.id, x: v.x, z: v.z, speed: v.v, cls: v.ty.cls,
      length: v.ty.L, width: v.ty.W, mass: v.ty.mass, circles: v.ty.circ,
      route: v.route.map(edge => ({ roadClass: edge.roadClass, fast: edge.fast })),
      bodyPool: !!body?.isInstancedMesh && !!body.geometry.attributes.wheelSpin,
      riderPool: !!riders?.isInstancedMesh,
      appearance: v.appearance,
      plateText: v.appearance?.plateText || v.plateText,
      plateBatches: game.traffic.debug.plateBatches.map(batch => ({ count: batch.mesh.count, rows: batch.index.count, geometry: batch.mesh.geometry.attributes.plateIndex?.count })),
    };
  }, [...models]);
  assert.ok(initial.bodyPool, `${initial.model} must use the live instanced body and wheel animation pool`);
  assert.ok(initial.riderPool, 'live traffic must register the shared rider sprite batch');
  assert.ok(initial.plateText && initial.plateBatches.some(batch => batch.count > 0 && batch.geometry > 0), 'live traffic must use the shared fictional plate atlas and instance rows');
  assert.ok(initial.route.length > 0 && initial.speed > 0, 'the two-wheeler should be driving a live route');
  assert.ok(initial.length > 0 && initial.width > 0 && initial.mass > 0 && initial.circles.length === 2 &&
    initial.circles.every(([offset, radius]) => Number.isFinite(offset) && radius > 0), 'live two-wheel agents need bounded collision footprints');
  if (initial.cls === 4 || initial.cls === 5) {
    assert.ok(initial.route.every(edge => edge.roadClass === 'cycleway' || (!edge.fast && !edge.roadClass.endsWith('_link'))),
      `${initial.model} must not use incompatible roads`);
  }

  await new Promise(resolve => setTimeout(resolve, 900));
  const moved = await page.evaluate(({ id, x, z }) => {
    const v = game.traffic.vehicles.find(agent => agent.id === id);
    return v ? Math.hypot(v.x - x, v.z - z) : 0;
  }, { id: initial.id, x: initial.x, z: initial.z });
  assert.ok(moved > 0.03, 'the spawned two-wheeler should advance in the traffic simulation');

  const takeover = await page.evaluate(id => {
    const v = game.traffic.vehicles.find(agent => agent.id === id);
    if (!v) return null;
    return game.traffic.takeVehicle(v);
  }, initial.id);
  assert.ok(takeover?.twoWheeler, 'traffic takeover should include the two-wheeler mount record');
  assert.equal(takeover.id, initial.id);
  assert.equal(takeover.trafficId, initial.id);
  assert.equal(takeover.twoWheeler.id, initial.id);
  assert.equal(takeover.twoWheeler.modelId, initial.model);
  assert.equal(takeover.length, initial.length);
  assert.equal(takeover.width, initial.width);
  assert.deepEqual(takeover.appearance, initial.appearance, 'takeover should retain generated appearance identity');
  assert.equal(takeover.plateText, initial.plateText, 'traffic takeover keeps its plate identity');
  assert.deepEqual(errors, [], 'page JavaScript errors');
  console.log(JSON.stringify({ ...initial, moved, takeoverId: takeover.id, errors }, null, 2));
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
}
