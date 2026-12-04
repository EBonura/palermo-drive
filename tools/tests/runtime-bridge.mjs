// Local browser smoke on the streamed Baby Luna bridge over the Oreto.
import assert from 'node:assert/strict';
import path from 'node:path';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { startServer } from '../build/serve.mjs';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';

const { server, port } = await startServer(process.cwd(), path.resolve('tools/build/node_modules/three'));
let browser;
try {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS });
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.setRequestInterception(true);
  page.on('request', req => {
    const cdn = req.url().match(/^https:\/\/cdn\.jsdelivr\.net(\/npm\/.*)$/);
    if (cdn) req.continue({ url: `http://127.0.0.1:${port}/__cdn${cdn[1]}` });
    else req.continue();
  });
  const x = -1467.7, z = 2844.35, heading = Math.atan2(-108.2, -98.5);
  await page.goto(`http://127.0.0.1:${port}/?debug&fixres&at=${x},${z},${heading}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(({ x, z }) => {
    const g = window.game;
    return g?.world?.manifest && !document.getElementById('loading') &&
      Math.hypot(g.car.x - x, g.car.z - z) < 3 && g.car.deck > 3;
  }, { timeout: 90000 }, { x, z });
  const read = () => page.evaluate(() => {
    const { car, groundY, pedestrianState, hooks } = game;
    const { x, z, deck } = car, terrain = groundY(x, z);
    return { x, z, deck, floor: terrain + deck, deckY: hooks.level(x, z, 1e9), heading: car.th, onFoot: pedestrianState.onFoot };
  });
  const started = await read();
  await page.keyboard.press('KeyE');
  await page.waitForFunction(() => game.pedestrianState.onFoot, { timeout: 5000 });
  const exited = await read();
  await page.keyboard.down('KeyW');
  try {
    await page.waitForFunction(({ x, z }) => Math.hypot(game.car.x - x, game.car.z - z) >= 0.65, { timeout: 5000 }, exited);
  } finally { await page.keyboard.up('KeyW'); }
  const walked = await read();
  const distance = Math.hypot(walked.x - exited.x, walked.z - exited.z);
  assert.ok(distance > 0.6, `pedestrian moved on the bridge: ${JSON.stringify({ started, exited, walked, distance })}`);
  for (const sample of [started, exited, walked]) {
    assert.ok(sample.deck > 3 && Math.abs(sample.floor - sample.deckY) < 0.16, 'actor is on the bridge deck');
  }
  await page.evaluate(() => { game.car.deck = 0; game.car.vx = game.car.vz = 0; });
  await page.keyboard.press('KeyQ');
  assert.ok((await read()).onFoot, 'cannot enter the same car from the lower level');
  await page.evaluate(({ x, z, deck }) => { Object.assign(game.car, { x, z, deck, vx: 0, vz: 0 }); }, walked);
  await page.keyboard.press('KeyQ');
  await page.waitForFunction(() => !game.pedestrianState.onFoot, { timeout: 5000 });
  const boarded = await read();
  assert.ok(boarded.deck > 3 && Math.hypot(boarded.x - started.x, boarded.z - started.z) < 0.2);
  await page.keyboard.down('KeyW');
  try {
    await page.waitForFunction(() => game.car.x < -1500.5, { timeout: 18000 });
  } finally { await page.keyboard.up('KeyW'); }
  const crossed = await read();
  assert.notEqual(Math.floor(boarded.x / 500), Math.floor(crossed.x / 500), 'car crossed the tile boundary');
  assert.ok(crossed.deck > 3 && Math.abs(crossed.floor - crossed.deckY) < 0.35, 'car stayed on the bridge through the tile boundary');
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ started, exited, walked, distance, boarded, crossed, errors }, null, 2));
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
}
