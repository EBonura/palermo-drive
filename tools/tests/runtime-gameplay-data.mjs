import assert from 'node:assert/strict';
import path from 'node:path';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';
import { startServer } from '../build/serve.mjs';
import { readFileSync } from 'node:fs';
import eventPlaces from '../../assets/missions/event-places.json' with { type: 'json' };
import lines from '../../assets/missions/lines.json' with { type: 'json' };
import economy from '../../assets/gameplay/economy.json' with { type: 'json' };

const sourceUrl = process.env.PD_TEST_SOURCE_URL;
const requested = process.argv[2];
const modes = requested ? [requested] : ['source', 'production'];
const sourceDataPaths = [
  '/assets/gameplay/danger-zones.json', '/assets/gameplay/economy.json', '/assets/gameplay/stadium-lines.json',
  '/assets/missions/event-places.json', '/assets/missions/friend-places.json', '/assets/missions/job-delivery.json',
  '/assets/missions/job-wanderer.json', '/assets/missions/lines.json', '/assets/missions/pub-places.json',
  '/assets/online/endpoints.json', '/assets/online/phrases.json',
];
const cdnRoot = path.resolve('tools/build/node_modules/three');
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS,
  defaultViewport: { width: 1280, height: 720 } });

try {
  for (const mode of modes) {
    assert.ok(['source', 'production'].includes(mode), 'expected source or production');
    const serving = mode === 'source' && sourceUrl ? null : await startServer(path.resolve(mode === 'source' ? '.' : 'dist'), cdnRoot);
    const base = serving ? new URL('http://127.0.0.1:' + serving.port) : new URL(sourceUrl);
    let page;
    const errors = [], dataResponses = [];
    try {
      page = await browser.newPage();
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
      page.on('response', response => {
        const url = new URL(response.url());
        if (/^\/assets\/(?:gameplay|missions|online)\/.*\.json$/.test(url.pathname)) {
          dataResponses.push({ path: url.pathname, status: response.status(), type: response.headers()['content-type'] });
        }
      });
      await page.setRequestInterception(true);
      page.on('request', request => {
        const cdn = request.url().match(/^https:\/\/cdn\.jsdelivr\.net\/npm\/three@[^/]+\/(.*)$/);
        if (!cdn) return request.continue();
        return request.respond({ contentType: 'text/javascript', headers: { 'Access-Control-Allow-Origin': '*' },
          body: readFileSync(path.join(cdnRoot, cdn[1])) });
      });
      base.search = 'play&debug&help=0&p2p=off&fixres&time=12&weather=clear&gfx=low';
      await page.goto(base.href, { waitUntil: 'domcontentloaded', timeout: 120000 });
      await page.waitForFunction(() => window.__missions?.slots?.length > 0 && !document.getElementById('loading'), { timeout: 120000, polling: 250 });
      if (mode === 'source') await page.evaluate(async () => { await import('/src/online/wire.js'); });
      await page.waitForFunction(() => {
        const kinds = window.__missions?.X?.kinds;
        return kinds?.delivery && kinds?.wanderer;
      }, { timeout: 15000 });
      const state = await page.evaluate(() => {
        const missions = window.__missions;
        const slot = missions.slots.find(item => item.id === 'fare:qc');
        const quote = missions.fares.quote(slot);
        const [destinationId, routeLength] = slot.quoted;
        const progress = missions.api.progress();
        const pickups = missions.slots.filter(item => item.kind === 'fare' && !item.street).map(item => item.id);
        return { title: slot.title, pickups, quote, destinationId, routeLength, foodTotal: progress.food.total,
          pubTotal: missions.pubs.slots.length, friendStops: missions.friend.stops.length, stadium: Boolean(window.__stadium) };
      });
      const pickup = eventPlaces.FARE_SPOTS.find(item => item.id === 'qc');
      const publicFares = eventPlaces.FARE_SPOTS.filter(item => item.kind !== 'pulle' &&
        (item.kind !== 'nightc' || item.nc === 'cuinnutu'));
      assert.equal(state.title, pickup.title);
      assert.deepEqual(state.pickups, publicFares.map(entry => 'fare:' + entry.id));
      assert.equal(state.foodTotal, eventPlaces.HUNT_PLACES.length);
      assert.ok(state.pubTotal > 0 && state.friendStops > 0 && state.stadium);
      assert.equal(state.quote.dest, lines.DESTS.find(entry => entry.id === state.destinationId)?.name);
      assert.equal(state.quote.pay, Math.round((4 + state.routeLength / 110) * economy.PAY_X * 2) / 2);
      assert.deepEqual(errors, []);
      if (mode === 'source') {
        assert.deepEqual(dataResponses.map(entry => entry.path).sort(), sourceDataPaths);
        assert.ok(dataResponses.every(entry => entry.status === 200 && entry.type?.startsWith('application/json')));
      } else {
        assert.deepEqual(dataResponses, [], 'production embeds gameplay JSON in the bundle');
      }
      console.log(mode, JSON.stringify(state), dataResponses.length, 'gameplay JSON files requested');
    } catch (error) {
      console.error(mode, JSON.stringify({ errors, dataResponses }));
      throw error;
    } finally {
      if (page) await page.close();
      if (serving) serving.server.close();
    }
  }
} finally {
  await browser.close();
}
