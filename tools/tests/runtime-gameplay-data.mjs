import assert from 'node:assert/strict';
import path from 'node:path';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';
import { startServer } from '../build/serve.mjs';
import { readFileSync } from 'node:fs';
import eventPlaces from '../../assets/missions/event-places.json' with { type: 'json' };
import lines from '../../assets/missions/lines.json' with { type: 'json' };
import economy from '../../assets/gameplay/economy.json' with { type: 'json' };
import huntRules from '../../assets/missions/collect-hunts.json' with { type: 'json' };

const sourceUrl = process.env.PD_TEST_SOURCE_URL;
const requested = process.argv[2];
const modes = requested ? [requested] : ['source', 'production'];
const sourceDataPaths = [
  '/assets/gameplay/arrotino-routes.json', '/assets/gameplay/danger-zones.json', '/assets/gameplay/economy.json',
  '/assets/gameplay/interactions.json', '/assets/gameplay/mission-objectives.json',
  '/assets/gameplay/stadium-lines.json', '/assets/gameplay/start-points.json',
  '/assets/missions/collect-hunts.json',
  '/assets/missions/event-places.json', '/assets/missions/event-routes.json',
  '/assets/missions/friend-places.json', '/assets/missions/hunt-geometry.json', '/assets/missions/job-delivery.json',
  '/assets/missions/job-wanderer.json', '/assets/missions/lines.json', '/assets/missions/pub-places.json',
  '/assets/missions/pub-routes.json', '/assets/missions/tapes.json',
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
    const errors = [], failedResponses = [], dataResponses = [];
    try {
      page = await browser.newPage();
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
      page.on('response', response => {
        const url = new URL(response.url());
        if (response.status() >= 400) failedResponses.push({ url: response.url(), status: response.status() });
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
      base.search = 'play&debug&help=0&p2p=off&fixres&time=12&weather=clear&gfx=low&baking=off';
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

      const hunts = await page.evaluate(() => {
        const { X, api, slots, food, pubs } = window.__missions;
        const completed = [], rewards = [];
        const end = event => completed.push(event.detail);
        const reward = event => rewards.push(event.detail.amount);
        addEventListener('pd-event-end', end);
        addEventListener('pd-fare', reward);
        const benny = slots.find(slot => slot.id === 'food:benny');
        const krust = pubs.slots.find(slot => slot.id === 'pub:krust');
        const { x, z, vx, vz } = X.car;
        const before = api.progress();
        const place = target => Object.assign(X.car, { x: target.x, z: target.z, vx: 0, vz: 0 });
        try {
          benny.kerb = X.sideSpot(benny, benny.w / 2 + 1.5);
          place(benny);
          X.start(benny);
          const firstPhase = food.state.phase;
          for (const item of food.items) { place(item); food.update(0.1); }
          const returnPhase = food.state.phase;
          place(benny);
          food.update(0.1);
          const resultPhase = food.state.phase;
          food.update(6);
          const firstCleanup = !api.busy() && !food.active();

          place(krust);
          X.start(krust);
          const pubPhase = pubs.errand.state.phase;
          X.endEvent(false, true);
          const secondCleanup = !api.busy() && !pubs.errand.active();
          const after = api.progress();
          const save = JSON.parse(localStorage.getItem('palermoDrive.events.v1'));
          return { phases: [firstPhase, returnPhase, resultPhase, pubPhase], firstCleanup, secondCleanup,
            completed, rewards, foodProgress: after.food.done - before.food.done, pubProgress: after.pubs.done - before.pubs.done,
            fareCount: after.fares - before.fares, save: { food: save.food.benny, pub: save.pubs[krust.id] ?? null, done: save.done[benny.id] } };
        } finally {
          removeEventListener('pd-event-end', end);
          removeEventListener('pd-fare', reward);
          Object.assign(X.car, { x, z, vx, vz });
        }
      });
      const { count, payPerItem, allItemsBonus } = huntRules.food;
      const fullReward = Math.round(count * payPerItem * economy.PAY_X * 2) / 2 + allItemsBonus * economy.PAY_X;
      assert.deepEqual(hunts, {
        phases: ['hunt', 'return', 'done', 'hunt'], firstCleanup: true, secondCleanup: true,
        completed: [{ id: 'food:benny', ok: true }, { id: 'pub:krust', ok: false }], rewards: [fullReward],
        foodProgress: 1, pubProgress: 0, fareCount: 0, save: { food: 1, pub: null, done: { n: 1, best: fullReward } },
      });
      assert.deepEqual(errors, []);
      if (mode === 'source') {
        assert.deepEqual(dataResponses.map(entry => entry.path).sort(), sourceDataPaths);
        assert.ok(dataResponses.every(entry => entry.status === 200 && entry.type?.startsWith('application/json')));
      } else {
        assert.deepEqual(dataResponses, [], 'production embeds gameplay JSON in the bundle');
      }
      console.log(mode, JSON.stringify(state), dataResponses.length, 'gameplay JSON files requested');
    } catch (error) {
      console.error(mode, JSON.stringify({ errors, failedResponses, dataResponses }));
      throw error;
    } finally {
      if (page) await page.close();
      if (serving) serving.server.close();
    }
  }
} finally {
  await browser.close();
}
