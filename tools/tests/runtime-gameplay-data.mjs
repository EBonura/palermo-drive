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
    const root = mode === 'source' ? '.' : process.env.PD_TEST_BUILD_DIR || 'dist';
    const serving = mode === 'source' && sourceUrl ? null : await startServer(path.resolve(root), cdnRoot);
    const base = serving ? new URL('http://127.0.0.1:' + serving.port) : new URL(sourceUrl);
    let page;
    const errors = [], failedResponses = [], dataResponses = [];
    try {
      page = await browser.newPage();
      page.on('pageerror', error => errors.push(error.stack || error.message));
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

      const fareLifecycle = await page.evaluate(() => {
        const { X, calls, fares, slots, api } = window.__missions;
        const slot = slots.find(item => item.id === 'fare:qc');
        const allCallSlots = calls.slots;
        const { x, z, th, vx, vz, vf } = X.car;
        const info = X.pedestrians.info;
        try {
          calls.setSlots([slot]);
          Object.assign(X.car, { x: slot.x, z: slot.z, vx: 0, vz: 0, vf: 0 });
          X.offer = slot;
          slot.coolUntil = 0;
          calls.arm();
          calls.update(0.5, true);
          const caller = slot.callers[0];
          const accepted = calls.update(0.4, true);
          if (accepted !== slot || caller === undefined) throw new Error('Fare caller did not accept the stop');
          const destination = slot.quoted[0];
          X.start(accepted);
          const transferred = !slot.callers.length && fares.state.chars.some(actor => actor.id === caller);
          const usedQuote = fares.state.dest.name === X.destInfo(destination).name;
          const ride = fares.state;
          const passengerIds = new Set(ride.chars.map(actor => actor.id));
          X.car.th = 0;
          X.pedestrians.info = id => passengerIds.has(id) ? { ...info(id), x: X.car.x + 1, z: X.car.z - 1 } : info(id);
          fares.update(0.31);
          X.pedestrians.info = info;
          const boarded = ride.phase === 'ride' && ride.chars[0].seated;
          Object.assign(X.car, { x: ride.dest.x, z: ride.dest.z });
          fares.update(0.1);
          const completed = ride.phase === 'drop' && ride.total >= ride.base;
          fares.update(6);
          X.offer = slot;
          calls.update(0.5, true);
          return { transferred, usedQuote, boarded, completed, idle: !api.busy(), removed: !info(caller),
            coolingDown: slot.coolUntil > X.now() && slot.callers.length === 0 };
        } finally {
          X.pedestrians.info = info;
          if (api.busy()) X.endEvent(false, true);
          calls.setSlots(allCallSlots);
          X.offer = null;
          Object.assign(X.car, { x, z, th, vx, vz, vf });
        }
      });
      assert.deepEqual(fareLifecycle, { transferred: true, usedQuote: true, boarded: true, completed: true, idle: true, removed: true, coolingDown: true });

      const festinoLifecycle = await page.evaluate(async () => {
        const { X, api } = window.__missions;
        await api.preloadJobs();
        const festino = window.__festino, slot = festino.slot;
        const { car, pedestrians } = X;
        const { x, z, th, vx, vz, vf } = car;
        const info = pedestrians.info;
        const dest = X.destInfo('ospedale');
        try {
          Object.assign(car, { th: 0, vx: 0, vz: 0, vf: 0 });
          const caller = pedestrians.spawnScripted('nonno', car.x + 1, car.z - 1);
          if (caller < 0 || !dest) throw new Error('Festino fixture could not place the caller or hospital');
          slot.callers = [caller];
          slot.dest = dest;
          slot.len = 500;
          slot.pay = 25;
          X.start(slot);
          const run = festino.e;
          const ids = run.chars.map(actor => actor.id);
          pedestrians.info = id => ids.includes(id) ? { ...info(id), x: car.x + 1, z: car.z - 1 } : info(id);
          festino.controller.update(0.31);
          pedestrians.info = info;
          const boarded = run.phase === 'ride' && run.chars.every(actor => actor.seated);
          Object.assign(car, { x: dest.x, z: dest.z });
          festino.controller.update(0.1);
          const completed = run.phase === 'drop' && run.ok === true && run.total >= 25;
          festino.controller.update(6);
          return { boarded, completed, idle: !api.busy(), removed: ids.every(id => !info(id)) };
        } finally {
          pedestrians.info = info;
          if (api.busy()) X.endEvent(false, true);
          Object.assign(car, { x, z, th, vx, vz, vf });
        }
      });
      assert.deepEqual(festinoLifecycle, { boarded: true, completed: true, idle: true, removed: true });

      const failedStart = await page.evaluate(() => {
        const { X, api } = window.__missions;
        const slot = { id: 'fixture:failed-start', kind: 'fixture', callers: [] };
        let stopped = 0, ambientStopped = 0, message;
        const pedalo = X.kinds.pedalo;
        X.kinds.pedalo = { stop() { ambientStopped++; } };
        const busy = [];
        const onBusy = event => busy.push(event.detail);
        addEventListener('pd-event-busy', onBusy);
        X.kinds.fixture = {
          start() { throw new Error('fixture start'); },
          stop() { stopped++; throw new Error('fixture stop'); },
        };
        try { X.start(slot); }
        catch (error) { message = error.errors?.map(cause => cause.message); }
        finally {
          delete X.kinds.fixture;
          if (pedalo) X.kinds.pedalo = pedalo;
          else delete X.kinds.pedalo;
          removeEventListener('pd-event-busy', onBusy);
        }
        return { stopped, ambientStopped, message, busy, idle: !api.busy() };
      });
      assert.deepEqual(failedStart, { stopped: 1, ambientStopped: 1, message: ['fixture start', 'fixture stop'], busy: [true, false], idle: true });

      const failedShutdown = await page.evaluate(() => {
        const { X, api, calls } = window.__missions;
        const trace = [], clear = calls.clear;
        calls.clear = () => { trace.push('callers'); clear(); };
        X.kinds.fixture = { start() {}, stop() { trace.push('controller'); throw new Error('fixture shutdown'); } };
        try {
          X.start({ id: 'fixture:shutdown', kind: 'fixture', callers: [] });
          api.stop();
        } catch (error) {
          trace.push(error.message);
        } finally {
          calls.clear = clear;
          delete X.kinds.fixture;
        }
        return { trace, idle: !api.busy() };
      });
      assert.deepEqual(failedShutdown, { trace: ['controller', 'callers', 'fixture shutdown'], idle: true });

      const hunts = await page.evaluate(async () => {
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
        const write = Storage.prototype.setItem, writes = [];
        Storage.prototype.setItem = function (key, value) {
          if (key === 'palermoDrive.events.v1') writes.push(JSON.parse(value));
          return write.call(this, key, value);
        };
        const streamTeleport = X.world.teleport;
        const vehicleTeleport = X.vehicle.teleport;
        const place = target => Object.assign(X.car, { x: target.x, z: target.z, vx: 0, vz: 0 });
        try {
          benny.kerb = X.sideSpot(benny, benny.w / 2 + 1.5);
          place(benny);
          X.start(benny);
          const firstPhase = food.state.phase;
          for (const item of food.items) { place(item); api.update(0.1); }
          const returnPhase = food.state.phase;
          place(benny);
          api.update(0.1);
          const resultPhase = food.state.phase;
          for (let frame = 0; frame < 60 && api.busy(); frame++) api.update(0.1);
          const firstCleanup = !api.busy() && !food.active();

          place(krust);
          X.start(krust);
          const pubPhase = pubs.errand.state.phase;
          let streamReady, cancellations = 0, moves = 0;
          X.world.teleport = (_x, _z, ready) => {
            streamReady = ready;
            return () => { cancellations++; };
          };
          X.vehicle.teleport = () => { moves++; };
          const pending = X.teleportRaceStart(krust.x, krust.z, 0);
          X.endEvent(false, true);
          streamReady();
          await pending;
          const secondCleanup = !api.busy() && !pubs.errand.active();
          const after = api.progress();
          const save = JSON.parse(localStorage.getItem('palermoDrive.events.v1'));
          return { phases: [firstPhase, returnPhase, resultPhase, pubPhase], firstCleanup, secondCleanup,
            cancellations, moves, completed, rewards, foodProgress: after.food.done - before.food.done, pubProgress: after.pubs.done - before.pubs.done,
            fareCount: after.fares - before.fares, writes: writes.length,
            save: { food: save.food.benny, pub: save.pubs[krust.id] ?? null, done: save.done[benny.id] } };
        } finally {
          Storage.prototype.setItem = write;
          X.world.teleport = streamTeleport;
          X.vehicle.teleport = vehicleTeleport;
          removeEventListener('pd-event-end', end);
          removeEventListener('pd-fare', reward);
          Object.assign(X.car, { x, z, vx, vz });
        }
      });
      const { count, payPerItem, allItemsBonus } = huntRules.food;
      const fullReward = Math.round(count * payPerItem * economy.PAY_X * 2) / 2 + allItemsBonus * economy.PAY_X;
      assert.deepEqual(hunts, {
        phases: ['hunt', 'return', 'done', 'hunt'], firstCleanup: true, secondCleanup: true,
        cancellations: 1, moves: 0,
        completed: [{ id: 'food:benny', ok: true }, { id: 'pub:krust', ok: false }], rewards: [fullReward],
        foodProgress: 1, pubProgress: 0, fareCount: 0, writes: 1, save: { food: 1, pub: null, done: { n: 1, best: fullReward } },
      });
      const penna = await page.evaluate(() => {
        const { X, pennas, slots, S } = window.__missions;
        const choiceTimes = [], setHud = X.hud.set.bind(X.hud);
        X.hud.set = state => { if (pennas.state?.phase === 'choice') choiceTimes.push(state.time); setHud(state); };
        X.car.vf = X.car.vx = X.car.vz = 0;
        const slot = slots.find(item => item.kind === 'penna');
        X.start(slot);
        const run = pennas.state;
        let frames = 0;
        while (run.phase !== 'choice' && frames++ < 200) pennas.update(0.1);
        const enteredChoice = run.phase;
        while (run.phase === 'choice' && frames++ < 500) pennas.update(0.1);
        const result = { enteredChoice, phase: run.phase, publishedPhase: S.phase, resultLeft: run.resultLeft, choiceTime: choiceTimes.find(Boolean) };
        X.hud.set = setHud;
        X.endEvent(false);
        return result;
      });
      assert.equal(penna.enteredChoice, 'choice');
      assert.equal(penna.phase, 'paid');
      assert.equal(penna.publishedPhase, 'done');
      assert.ok(penna.resultLeft > 0, 'Penna starts its shared result timer when payment completes');
      assert.notEqual(penna.choiceTime, '0:00', 'Penna displays the objective countdown instead of a zero global timer');
      const pennaChases = await page.evaluate(() => {
        const { X, pennas, slots, S } = window.__missions;
        const outcomes = [];
        for (const outcome of ['caught', 'escaped']) {
          X.car.vf = X.car.vx = X.car.vz = 0;
          const slot = slots.find(item => item.kind === 'penna');
          X.start(slot);
          const run = pennas.state;
          let frames = 0;
          while (run.phase !== 'choice' && frames++ < 200) pennas.update(0.1);
          Object.assign(X.car, { x: X.car.x + 200, z: X.car.z });
          pennas.update(0);
          const actor = X.pedestrians.info(run.bros[0].id);
          Object.assign(X.car, outcome === 'caught' ? { x: actor.x, z: actor.z } : { x: actor.x + 1000, z: actor.z });
          run.t = 1000;
          pennas.update(0);
          outcomes.push({ expected: outcome, phase: run.phase, publishedPhase: S.phase, resultLeft: run.resultLeft });
          X.endEvent(false);
        }
        return outcomes;
      });
      assert.deepEqual(pennaChases.map(({ expected, phase, publishedPhase }) => [expected, phase, publishedPhase]),
        [['caught', 'caught', 'done'], ['escaped', 'escaped', 'done']]);
      assert.ok(pennaChases.every(outcome => outcome.resultLeft > 0), 'caught and escaped outcomes start result timers');
      assert.deepEqual(errors, []);
      if (mode === 'source') {
        assert.deepEqual(dataResponses.map(entry => entry.path).sort(), sourceDataPaths);
        assert.ok(dataResponses.every(entry => entry.status === 200 && entry.type?.startsWith('application/json')));
      } else {
        assert.deepEqual(dataResponses, [], 'production embeds gameplay JSON in the bundle');
      }
      const shutdown = await page.evaluate(async () => {
        const { api, X } = window.__missions;
        const shutdownErrors = [];
        const recordError = event => shutdownErrors.push(event.message);
        addEventListener('error', recordError);
        await api.preloadJobs();
        const beacon = X.makeBeacon('#ffffff', 8);
        const disposed = [];
        beacon.ring.geometry.addEventListener('dispose', () => disposed.push('geometry'));
        beacon.ring.material.addEventListener('dispose', () => disposed.push('material'));
        const card = document.querySelector('#pd-call');
        const hud = document.querySelector('#ev-hud'), secret = document.querySelector('.pd-secret');
        api.stop();
        dispatchEvent(new PageTransitionEvent('pagehide', { persisted: true }));
        const reusable = card.isConnected && !!beacon.group.parent;
        dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false }));
        const time = api.state.t;
        const released = !card.isConnected && !beacon.group.parent && !hud.isConnected && !secret.isConnected;
        api.dispose();
        api.update(0.1);
        removeEventListener('error', recordError);
        return { reusable, released,
          disposed, stopped: time === api.state.t, debugReleased: !window.__missions, shutdownErrors };
      });
      assert.deepEqual(shutdown, { reusable: true, released: true, disposed: ['geometry', 'material'], stopped: true, debugReleased: true, shutdownErrors: [] });
      assert.deepEqual(errors, []);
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
