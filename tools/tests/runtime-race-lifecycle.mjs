import assert from 'node:assert/strict';
import path from 'node:path';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';
import { startServer } from '../build/serve.mjs';
import { readFileSync } from 'node:fs';

const cdnRoot = path.resolve('tools/build/node_modules/three');
const server = await startServer(path.resolve('.'), cdnRoot);
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS,
  defaultViewport: { width: 1280, height: 720 } });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  await page.setRequestInterception(true);
  page.on('request', request => {
    const cdn = request.url().match(/^https:\/\/cdn\.jsdelivr\.net\/npm\/three@[^/]+\/(.*)$/);
    if (!cdn) return request.continue();
    return request.respond({ contentType: 'text/javascript', headers: { 'Access-Control-Allow-Origin': '*' },
      body: readFileSync(path.join(cdnRoot, cdn[1])) });
  });
  await page.goto(`http://127.0.0.1:${server.port}/?play&debug&help=0&p2p=off&fixres&time=12&weather=clear&gfx=low&baking=off`,
    { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.__missions?.races?.slots().length && !document.getElementById('loading'),
    { timeout: 120000, polling: 250 });
  const trace = await page.evaluate(async () => {
    const { X, races, slots, api } = window.__missions;
    const slot = slots.find(item => item.id === 'race:olimpo');
    if (!slot) throw new Error('Olimpo race slot is missing');
    const ended = [];
    const onEnd = event => ended.push(event.detail);
    addEventListener('pd-event-end', onEnd);
    X.start(slot);
    const race = races.R;
    // Allow the production streaming request to reach its nine-second fallback.
    for (let frame = 0; frame < 240 && race.state === 'prep'; frame++) {
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    const startState = race.state;
    if (startState !== 'count') throw new Error(`Race did not reach countdown: ${startState}`);
    for (let frame = 0; frame < 40 && race.state === 'count'; frame++) races.update(0.1, true);
    const raceState = race.state;
    // Sample the real course closely enough for the controller's local projection.
    for (let distance = 0; distance <= race.finishS + 10 && race.state === 'race'; distance += 5) {
      const point = race.trk.at(race.trk.closed ? distance : Math.min(distance, race.finishS));
      Object.assign(X.car, { x: point.x, z: point.z });
      races.update(0.02, true);
    }
    if (race.state !== 'finish' || race.cpi !== race.cps.length - 1) {
      throw new Error(`Race did not complete its checkpoints: ${race.state}, ${race.cpi}/${race.cps.length}, ${race.total}/${race.finishS}`);
    }
    for (let frame = 0; frame < 70 && race.resultT > 0; frame++) races.update(0.1, true);
    for (let frame = 0; frame < 240 && races.active(); frame++) await new Promise(resolve => setTimeout(resolve, 50));
    removeEventListener('pd-event-end', onEnd);
    return { startState, raceState, activeAfterReturn: races.active(), busyAfterReturn: api.busy(), ended };
  });
  assert.deepEqual(trace, { startState: 'count', raceState: 'race', activeAfterReturn: false, busyAfterReturn: false,
    ended: [{ id: 'race:olimpo', ok: true }] });
  await page.waitForFunction(() => window.__missions?.X.kinds.pedalo, { timeout: 15000 });
  const pedalo = await page.evaluate(async () => {
    const { X, api } = window.__missions;
    const race = X.kinds.pedalo;
    const wasFloating = !!X.car.floats;
    X.start(race.slot);
    const run = race.R;
    const wait = async predicate => {
      for (let frame = 0; frame < 300 && !predicate(); frame++) await new Promise(resolve => setTimeout(resolve, 50));
    };
    await wait(() => run.state !== 'prep');
    if (run.state !== 'count') throw new Error('Pedalo did not reach countdown');
    for (let frame = 0; frame < 40 && run.state === 'count'; frame++) race.update(0.1);
    for (let distance = 0; distance <= race.path.L + 5 && run.state === 'race'; distance += 5) {
      const { x, z } = race.path.at(distance);
      Object.assign(X.car, { x, z });
      race.update(0.02);
    }
    if (run.state !== 'finish') throw new Error('Pedalo did not finish via the route');
    for (let frame = 0; frame < 70 && run.resultT > 0; frame++) race.update(0.1);
    await wait(() => !race.R);
    return { checkpoints: run.cpi, idle: !api.busy(), restored: !!X.car.floats === wasFloating };
  });
  assert.equal(pedalo.checkpoints, 5, 'Pedalo advances all buoy checkpoints');
  assert.equal(pedalo.idle, true);
  assert.equal(pedalo.restored, true);
  assert.deepEqual(errors, []);
  console.log('Chromium Olimpo and Pedalo passed: streaming placement, countdown, checkpoints, finish, return and cleanup.');
} finally {
  await browser.close();
  server.server.close();
}
