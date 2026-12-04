import assert from 'node:assert/strict';
import path from 'node:path';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';
import { startServer } from '../build/serve.mjs';

const { server, port } = await startServer(path.resolve('.'), '');
let browser;
try {
  browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS });
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${port}/src/achievements.js`);
  await page.setContent(`<script type="importmap">{"imports":{"three":"/tools/build/node_modules/three/build/three.module.js"}}</script><div id="hud"><div class="hz-moment"></div></div>`);
  const result = await page.evaluate(async () => {
    localStorage.removeItem('palermoDrive.secrets.v1');
    const timers = []; window.setTimeout = fn => (timers.push(fn), timers.length);
    const { createAchievements, SECRETS } = await import('/src/achievements.js');
    SECRETS[0].title[0] = '<img src=x>';
    const achievements = createAchievements({ game: {}, car: {}, groundY: () => 0 });
    const box = document.querySelector('.pd-secret');
    const nodes = [...box.children];
    achievements.unlock(SECRETS[0].id);
    const first = { text: box.querySelector('b').textContent, images: box.querySelectorAll('img').length, sparks: box.querySelectorAll('i').length, on: box.classList.contains('on') };
    achievements.unlock(SECRETS[1].id);
    timers.shift()(); timers.shift()();
    return { first, sameNodes: nodes.every((node, i) => box.children[i] === node), second: box.querySelector('b').textContent, on: box.classList.contains('on') };
  });
  assert.deepEqual(result.first, { text: '<img src=x>', images: 0, sparks: 14, on: true });
  assert.equal(result.sameNodes, true);
  assert.equal(result.second, 'Bbaieccati ru baby luna');
  assert.equal(result.on, true);
  console.log('Achievement banners reuse nodes, preserve queued animation and render text safely.');
} finally {
  await browser?.close();
  server.close();
}
