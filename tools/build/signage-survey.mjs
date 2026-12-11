// Matched gameplay screenshots for the published signage overlays.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { CHROME, GPU_ARGS } from './browser.mjs';
import { startServer } from './serve.mjs';

const [root, output] = process.argv.slice(2);
if (!root || !output) throw new Error('Usage: node tools/build/signage-survey.mjs <built-game> <output-directory>');

const places = [
  ['dante', -638, -971.3, -1.289, 12],
  ['lolli', -1092, -846, -1.279, 12],
  ['liberta', -598.6, -1237.8, -2.665, 12],
  ['mondello', -3033.1, -10177.4, -1.07, 12],
  ['mondello-night', -3033.1, -10177.4, -1.07, 23],
  ['sferracavallo', -6889.5, -10330.8, 2.4, 12],
];
await fs.mkdir(output, { recursive: true });
const { server, port } = await startServer(path.resolve(root));
const results = [];
let browser;
try {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS });
  for (const [label, x, z, yaw, hour] of places) {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
      await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
      await page.goto(`http://127.0.0.1:${port}/?debug&fixres&play&p2p=off&time=${hour}&weather=clear&at=${x},${z},${yaw}`,
        { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForFunction(() => window.game && !document.querySelector('#loading:not(.gone)'), { timeout: 60000 });
      const capture = async mode => {
        await page.evaluate(() => new Promise(resolve => setTimeout(resolve, 600)));
        await page.screenshot({ path: path.join(output, `${label}-${mode}.png`) });
      };
      await capture('chase');
      const current = await page.evaluate(() => game.vehicle.camState.mode);
      await page.keyboard.press('KeyC');
      await page.waitForFunction(mode => game.vehicle.camState.mode !== mode, {}, current);
      const camera = await page.evaluate(() => game.vehicle.camState.mode);
      await capture('alternate');
      await page.keyboard.press('KeyE');
      await page.waitForFunction(() => game.pedestrianState.onFoot);
      await capture('on-foot');
      const step = await page.evaluate(() => [game.car.x, game.car.z]);
      await page.keyboard.down('KeyW');
      try {
        await page.waitForFunction(([x, z]) => Math.hypot(game.car.x - x, game.car.z - z) > 0.35,
          { timeout: 5000 }, step);
      } finally {
        await page.keyboard.up('KeyW');
      }
      await page.keyboard.press('KeyQ');
      await page.waitForFunction(() => !game.pedestrianState.onFoot);
      const start = await page.evaluate(() => [game.car.x, game.car.z]);
      await page.keyboard.down('ArrowUp');
      try {
        await page.waitForFunction(([x, z]) => Math.hypot(game.car.x - x, game.car.z - z) > 1, { timeout: 10000 }, start);
      } finally {
        await page.keyboard.up('ArrowUp');
      }
      const result = await page.evaluate(() => ({
        tileErrors: game.world.stats().errors, signage: game.signage.stats(), player: [game.car.x, game.car.z],
      }));
      assert.equal(result.tileErrors, 0, label);
      assert.deepEqual(errors, [], label);
      results.push({ label, camera, ...result });
      console.log(label, JSON.stringify(results.at(-1)));
    } finally {
      await page.close();
    }
  }
} finally {
  await browser?.close();
  server.close();
  await fs.writeFile(path.join(output, 'survey.json'), JSON.stringify(results, null, 2));
}
