import assert from 'node:assert/strict';
import path from 'node:path';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { startServer } from '../build/serve.mjs';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';

const root = path.resolve('.'), cdn = path.resolve('tools/build/node_modules/three');
const { server, port } = await startServer(root, cdn);
let browser;
try {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: [...GPU_ARGS, '--no-first-run'], defaultViewport: { width: 1280, height: 720 } });
  const page = await browser.newPage(), errors = [];
  await page.evaluateOnNewDocument(() => {
    const original = AudioParam.prototype.setTargetAtTime;
    window.__invalidAudioTargets = [];
    AudioParam.prototype.setTargetAtTime = function (value, time, constant) {
      if (!Number.isFinite(value) || !Number.isFinite(time) || !Number.isFinite(constant)) {
        window.__invalidAudioTargets.push({ value, time, constant, stack: new Error().stack });
      }
      return original.call(this, value, time, constant);
    };
  });
  page.on('pageerror', error => { if (errors.length < 2) errors.push({ message: String(error), stack: error.stack }); });
  await page.setRequestInterception(true);
  page.on('request', request => {
    const match = request.url().match(/^https:\/\/cdn\.jsdelivr\.net(\/npm\/.*)$/);
    if (match) request.continue({ url: `http://127.0.0.1:${port}/__cdn${match[1]}` }); else request.continue();
  });
  await page.goto(`http://127.0.0.1:${port}/?play&debug&fixres&gfx=low&warm=off`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.game?.traffic?.vehicles?.length && window.game?.pedestrians && window.game?.pedestrianState, { timeout: 120000 });
  await page.keyboard.press('e');
  await page.waitForFunction(() => window.game?.pedestrianState?.onFoot, { timeout: 10000 });
  const before = await page.evaluate(() => {
    const { car, traffic, pedestrians } = game;
    const vehicle = traffic.vehicles.find(item => !item.dead && !item.fly && Math.abs(item.v || 0) > 0.5);
    return {
      x: car.x, z: car.z,
      audioInputs: { rpm: car.rpm, thr: car.thr, nosAmt: car.nosAmt, vf: car.vf, slip: car.slip, drift: car.drift, scrape: car.scrape },
      trafficId: vehicle?.id, trafficX: vehicle?.x, trafficZ: vehicle?.z,
      pedestrianCount: pedestrians.stats.count,
      tick: performance.now(),
    };
  });
  await page.keyboard.down('w');
  await new Promise(resolve => setTimeout(resolve, 1300));
  await page.keyboard.up('w');
  await new Promise(resolve => setTimeout(resolve, 1200));
  const after = await page.evaluate(id => {
    const { car, traffic, pedestrians } = game;
    const vehicle = traffic.vehicles.find(item => item.id === id);
    return {
      onFoot: game.pedestrianState.onFoot,
      x: car.x, z: car.z,
      audioInputs: { rpm: car.rpm, thr: car.thr, nosAmt: car.nosAmt, vf: car.vf, slip: car.slip, drift: car.drift, scrape: car.scrape },
      trafficX: vehicle?.x, trafficZ: vehicle?.z,
      pedestrianCount: pedestrians.stats.count,
      tick: performance.now(),
    };
  }, before.trafficId);
  const invalidAudioTargets = await page.evaluate(() => window.__invalidAudioTargets?.slice(0, 8) || []);
  console.log(JSON.stringify({ before, after, errors, invalidAudioTargets }, null, 2));
  assert.equal(errors.length, 0, 'page runtime errors');
  assert.equal(after.onFoot, true);
  assert.ok(Math.hypot(after.x - before.x, after.z - before.z) > 0.1, 'player walk input advances even when exiting near an obstacle');
  assert.ok(after.tick - before.tick > 2000, 'browser continued rendering');
  assert.ok(after.trafficX !== before.trafficX || after.trafficZ !== before.trafficZ, 'traffic continues simulating on foot');
  assert.ok(after.pedestrianCount > 0, 'pedestrian simulation remains active on foot');
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
}
