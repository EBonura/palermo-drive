// End-to-end verification of the Menu First startup flow:
// Menu -> Options -> Welcome -> Start Map (zero tiles/WebGL/core.bin before selection)
// -> Selection -> First Playable Frame, plus Welcome -> Autista(Garage) -> Back -> Mondello,
// and touch viewport layout.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';
import { startServer } from '../build/serve.mjs';

const option = name => process.argv.find(arg => arg.startsWith('--' + name + '='))?.split('=').slice(1).join('=');
let tempDir = null;
let root = option('root') ? path.resolve(option('root')) : path.resolve('dist');
const hasMenuFirst = dir => fs.existsSync(path.join(dir, 'index.html'))
  && fs.readFileSync(path.join(dir, 'index.html'), 'utf8').includes('data-game-entry=');

if (!hasMenuFirst(root)) {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pd-menu-first-'));
  const build = spawnSync(process.execPath, [
    path.resolve('tools/build/build.mjs'),
    '--out=' + tempDir,
  ], { cwd: path.resolve('.'), stdio: 'inherit' });
  if (build.status !== 0) {
    fs.rmSync(tempDir, { recursive: true, force: true });
    process.exit(build.status ?? 1);
  }
  root = tempDir;
}

const { server, port } = await startServer(root, '');
const base = 'http://127.0.0.1:' + port;
const wait = { timeout: 60000, polling: 100 };
const isScenery = url => /\/world\/tiles\/|\/assets\/world\/(far|hills)\.bin$/.test(url);
const isCoreBin = url => /\/data\/core\.[^/]+\.bin$/.test(url);
const isFeatureCss = (url, name) => new RegExp(`/css/${name}\\.[^/]+\\.css$`).test(url);

async function attachHooks(page, requests, errors) {
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.setRequestInterception(true);
  page.on('request', req => {
    const u = new URL(req.url());
    requests.push(u.pathname);
    if (u.origin !== base) void req.abort();
    else void req.continue();
  });
  await page.evaluateOnNewDocument(() => {
    const t = window.__mf = { draws: 0, canvasDraws: 0 };
    t.mapListeners = { 'pd-map-drive': 0, 'pd-padmode': 0 };
    const add = window.addEventListener;
    window.addEventListener = function (type, listener, options) {
      if (Object.hasOwn(t.mapListeners, type)) {
        t.mapListeners[type]++;
        options?.signal?.addEventListener('abort', () => { t.mapListeners[type]--; }, { once: true });
      }
      return add.call(this, type, listener, options);
    };
    const gl = WebGL2RenderingContext.prototype;
    const buffers = new WeakMap(), bind = gl.bindFramebuffer;
    gl.bindFramebuffer = function (target, buffer) {
      if (target !== this.READ_FRAMEBUFFER) buffers.set(this, buffer);
      return bind.call(this, target, buffer);
    };
    for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced']) {
      const draw = gl[name];
      gl[name] = function (...args) {
        t.draws++;
        if (!buffers.get(this) && this.canvas.id === 'view') t.canvasDraws++;
        return draw.apply(this, args);
      };
    }
  });
}

let browser;
try {
  browser = await puppeteer.launch({
    executablePath: CHROME, headless: true, pipe: true,
    args: GPU_ARGS, defaultViewport: { width: 1280, height: 720 },
  });

  // Case 1: Desktop Menu -> Options -> Welcome -> 2D Start Map -> Quattro Canti -> Playable
  {
    const page = await browser.newPage(), requests = [], errors = [];
    try {
      await attachHooks(page, requests, errors);
      const tNav = performance.now();
      await page.goto(base + '/?fixres&p2p=off', { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForSelector('.pd-s-menu.on [data-do=drive]', wait);
      const menuMs = Math.round(performance.now() - tNav);

      assert.deepEqual(requests.filter(isCoreBin), [], 'Menu does not fetch core.bin');
      assert.deepEqual(requests.filter(isScenery), [], 'Menu does not fetch world tiles or far terrain');
      assert.deepEqual(requests.filter(u => isFeatureCss(u, 'garage') || isFeatureCss(u, 'runtime') || isFeatureCss(u, 'online')), [], 'Menu does not fetch lazy CSS');
      assert.equal(await page.evaluate(() => window.__mf.draws), 0, 'Menu performs zero WebGL draws');

      // Options round-trip
      await page.focus('[data-do=options]');
      await page.keyboard.press('Enter');
      await page.waitForSelector('.pd-s-options.on [data-do=back]', wait);
      await page.click('.pd-s-options [data-do=back]');
      await page.waitForSelector('.pd-s-menu.on [data-do=drive]', wait);

      // Guida -> Lightweight Welcome
      const tWel = performance.now();
      await page.click('[data-do=drive]');
      await page.waitForSelector('.pd-s-welcome.pd-wel-standalone.on [data-do=welGo]', wait);
      const welMs = Math.round(performance.now() - tWel);
      assert.deepEqual(requests.filter(isCoreBin), [], 'Welcome does not fetch core.bin');
      assert.deepEqual(requests.filter(isScenery), [], 'Welcome does not fetch world tiles');
      assert.deepEqual(requests.filter(u => isFeatureCss(u, 'garage') || isFeatureCss(u, 'runtime')), [], 'Welcome does not fetch garage/runtime CSS');
      assert.equal(await page.evaluate(() => window.__mf.draws), 0, 'Welcome performs zero WebGL draws');
      await page.click('.pd-welst3 [data-st=lamiera] span');
      assert.equal(await page.$eval('.pd-welst3 [data-st=lamiera]', button => button.getAttribute('aria-pressed')), 'true', 'Nested radio label clicks select the station');
      await page.focus('.pd-welst3 [data-st=abbanniata]');
      await page.keyboard.press('Enter');
      assert.equal(await page.$eval('.pd-welst3 [data-st=abbanniata]', button => button.getAttribute('aria-pressed')), 'true', 'Keyboard activation selects the station');

      // Parti -> Lightweight 2D Start Map
      const tMap = performance.now();
      await page.click('[data-wnet=off]');
      await page.click('[data-do=welGo]');
      await page.waitForSelector('.pd-s-start.on .pd-mp-cv.is-painted', wait);
      const mapMs = Math.round(performance.now() - tMap);
      assert.deepEqual(await page.evaluate(() => window.__mf.mapListeners), { 'pd-map-drive': 1, 'pd-padmode': 1 });
      for (let cycle = 0; cycle < 2; cycle++) {
        await page.click('.pd-s-start [data-do=back]');
        await page.waitForSelector('.pd-s-welcome.on [data-do=back]', wait);
        await page.click('.pd-s-welcome [data-do=back]');
        await page.waitForSelector('.pd-s-menu.on [data-do=drive]', wait);
        assert.deepEqual(await page.evaluate(() => window.__mf.mapListeners), { 'pd-map-drive': 0, 'pd-padmode': 0 }, 'Closing Welcome releases map listeners');
        await page.click('[data-do=drive]');
        await page.waitForSelector('.pd-s-welcome.on [data-do=welGo]', wait);
        await page.click('[data-wnet=off]');
        await page.click('[data-do=welGo]');
        await page.waitForSelector('.pd-s-start.on .pd-mp-cv.is-painted', wait);
        assert.deepEqual(await page.evaluate(() => window.__mf.mapListeners), { 'pd-map-drive': 1, 'pd-padmode': 1 }, 'Reopening creates only one active map');
      }

      // Verify all 47 start spots exist in the list view and switch back to map
      await page.click('[data-do=viewList]');
      const spotCount = await page.evaluate(() => document.querySelectorAll('.pd-startlist [data-pt^="s:"]').length);
      assert.equal(spotCount, 47, 'Startup picker exposes all 47 start spots');
      await page.click('[data-do=viewMap]');
      await page.waitForSelector('.pd-s-start.on .pd-mp-cv.is-painted', wait);

      assert.deepEqual(requests.filter(isCoreBin), [], '2D Start Map does not fetch core.bin before selection');
      assert.deepEqual(requests.filter(isScenery), [], '2D Start Map does not fetch world tiles before selection');
      assert.deepEqual(requests.filter(u => isFeatureCss(u, 'runtime')), [], '2D Start Map does not fetch runtime CSS before selection');
      assert.equal(await page.evaluate(() => window.__mf.draws), 0, '2D Start Map performs zero WebGL draws before selection');

      // Select Quattro Canti -> Playable
      await page.click('[data-do=viewList]');
      const tSel = performance.now();
      await page.evaluate(() => {
        const btn = [...document.querySelectorAll('.pd-startlist [data-pt^="s:"]')]
          .find(el => el.textContent.trim() === 'Quattro Canti');
        if (!btn) throw new Error('Quattro Canti spot button missing');
        btn.click();
      });
      await page.waitForFunction(() => document.getElementById('pd-ui')?.dataset.st === 'play'
        && !document.getElementById('loading') && window.__mf.canvasDraws > 0, wait);
      const selToPlayMs = Math.round(performance.now() - tSel);
      assert.ok(requests.some(u => isFeatureCss(u, 'runtime')), 'Gameplay loads runtime CSS');
      assert.ok(requests.some(isCoreBin), 'Gameplay loads core.bin');
      assert.ok(requests.some(u => /\/world\/tiles\//.test(u)), 'Gameplay fetches destination tiles after selection');
      assert.deepEqual(errors, [], 'No console or page errors in Case 1');
      console.log(`Menu First Case 1 (Quattro Canti): menu=${menuMs}ms welcome=${welMs}ms map=${mapMs}ms select->play=${selToPlayMs}ms`);
    } finally {
      await page.close();
    }
  }

  // Case 2: Welcome -> Autista(Standalone Garage) -> Back -> Start Map -> Mondello
  {
    const page = await browser.newPage(), requests = [], errors = [];
    try {
      await attachHooks(page, requests, errors);
      await page.goto(base + '/?fixres&p2p=off', { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForSelector('.pd-s-menu.on [data-do=drive]', wait);
      await page.click('[data-do=drive]');
      await page.waitForSelector('.pd-s-welcome.on [data-do=welDriver]', wait);

      const tGar = performance.now();
      await page.click('[data-do=welDriver]');
      await page.waitForFunction(() => document.getElementById('pd-ui')?.dataset.screen === 'garage'
        && !!document.querySelector('.pd-s-garage.on [data-gx^="dtab:"]')
        && !document.querySelector('.pd-tr.on') && window.__mf.draws > 0, wait);
      const garMs = Math.round(performance.now() - tGar);
      assert.ok(requests.some(u => isFeatureCss(u, 'garage')), 'Garage loads garage CSS');
      assert.deepEqual(requests.filter(isCoreBin), [], 'Standalone Garage from Welcome does not load core.bin');
      assert.deepEqual(requests.filter(isScenery), [], 'Standalone Garage from Welcome does not load world tiles');
      await page.focus('.pd-s-garage [data-gx="dtab:body"]');
      await page.keyboard.press('ArrowRight');
      assert.equal(await page.evaluate(() => document.activeElement?.dataset.gx), 'dtab:hair', 'Garage keyboard navigation moves between driver tabs');

      // Back from Driver tab -> step 1 -> Back to Welcome
      await page.keyboard.press('Escape');
      await page.waitForSelector('.pd-s-garage.on .gx-m1:not([hidden]) [data-gx^="base:"]', wait);
      const statsReused = await page.evaluate(() => {
        const segment = document.querySelector('.pd-s-garage .gx-bar i');
        for (const id of ['vespa', 'calessino']) document.querySelector(`[data-gx="base:${id}"]`).dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' }));
        return segment === document.querySelector('.pd-s-garage .gx-bar i');
      });
      assert.equal(statsReused, true, 'Vehicle preview reuses the existing stat segments');
      const paints = await page.evaluate(() => {
        const head = document.querySelector('.pd-s-garage .gx-head');
        const observer = new MutationObserver(() => {});
        observer.observe(head, { childList: true });
        const run = selector => {
          const button = document.querySelector(selector);
          if (!button) throw new Error('Garage control missing: ' + selector);
          button.click();
          return observer.takeRecords().length;
        };
        const enter = run('.pd-s-garage [data-gx=next]');
        const tab = document.querySelector('.pd-s-garage .gx-tabs [data-gx]');
        const swatch = run('.pd-s-garage .gx-chip');
        const random = run('.pd-s-garage [data-gx=rndlook]');
        const tabsReused = tab === document.querySelector('.pd-s-garage .gx-tabs [data-gx]');
        const before = head.querySelector('.gx-cash').textContent;
        window.dispatchEvent(new CustomEvent('pd-fare', { detail: { amount: 7 } }));
        const external = observer.takeRecords().length;
        const cashChanged = head.querySelector('.gx-cash').textContent !== before;
        observer.disconnect();
        return { enter, swatch, random, external, cashChanged, tabsReused };
      });
      assert.deepEqual(paints, { enter: 0, swatch: 0, random: 0, external: 0, cashChanged: true, tabsReused: true }, 'Garage updates retain header and tab nodes while external fares update cash immediately');
      await page.keyboard.press('Escape');
      await page.waitForSelector('.pd-s-garage.on .gx-m1:not([hidden]) [data-gx^="base:"]', wait);
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !!document.querySelector('.pd-s-welcome.on [data-do=welGo]')
        && !document.querySelector('.pd-tr.on'), wait);

      // Select Mondello -> Playable
      await page.click('[data-wnet=off]');
      await page.click('[data-do=welGo]');
      await page.waitForSelector('.pd-s-start.on .pd-mp-cv.is-painted', wait);
      await page.click('[data-do=viewList]');
      const tSel = performance.now();
      await page.evaluate(() => {
        const btn = [...document.querySelectorAll('.pd-startlist [data-pt^="s:"]')]
          .find(el => el.textContent.includes('Mondello'));
        if (!btn) throw new Error('Mondello spot button missing');
        btn.click();
      });
      await page.waitForFunction(() => document.getElementById('pd-ui')?.dataset.st === 'play'
        && !document.getElementById('loading') && window.__mf.canvasDraws > 0, wait);
      const selToPlayMs = Math.round(performance.now() - tSel);
      assert.deepEqual(errors, [], 'No console or page errors in Case 2');
      console.log(`Menu First Case 2 (Autista->Mondello): garage=${garMs}ms select->play=${selToPlayMs}ms`);
    } finally {
      await page.close();
    }
  }

  // Case 3: Mobile touch viewport (844x390 landscape) Menu -> Welcome -> Start Map
  {
    const page = await browser.newPage(), requests = [], errors = [];
    try {
      await page.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
      await attachHooks(page, requests, errors);
      await page.goto(base + '/?fixres&touch&p2p=off', { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForSelector('.pd-s-menu.on [data-do=drive]', wait);
      await page.tap('[data-do=drive]');
      await page.waitForSelector('.pd-s-welcome.on [data-do=welGo]', wait);
      const welRect = await page.$eval('.pd-s-welcome [data-do=welGo]', el => el.getBoundingClientRect().toJSON());
      assert.ok(welRect.top >= 0 && welRect.bottom <= 391 && welRect.left >= 0 && welRect.right <= 845, 'Welcome Parti button fits inside mobile landscape viewport');
      await page.tap('[data-wnet=off]');
      await page.tap('[data-do=welGo]');
      await page.waitForSelector('.pd-s-start.on .pd-mp-cv.is-painted', wait);
      assert.deepEqual(requests.filter(isCoreBin), [], 'Mobile Start Map does not fetch core.bin');
      assert.deepEqual(requests.filter(isScenery), [], 'Mobile Start Map does not fetch world tiles');
      assert.equal(await page.evaluate(() => window.__mf.draws), 0, 'Mobile Start Map performs zero WebGL draws');
      assert.deepEqual(errors, [], 'No console or page errors in Case 3');
      console.log('Menu First Case 3 (Mobile 844x390): Menu -> Welcome -> Start Map OK');
    } finally {
      await page.close();
    }
  }
} finally {
  await browser?.close();
  server.close();
  if (tempDir) fs.rmSync(tempDir, { recursive: true, force: true });
}
