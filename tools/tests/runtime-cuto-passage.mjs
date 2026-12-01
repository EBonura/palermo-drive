import assert from 'node:assert/strict';
import path from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';
import { startServer } from '../build/serve.mjs';

const args = new Map(process.argv.slice(2).map(argument => argument.split('=')));
const baseline = args.get('--before');
const builds = [baseline, args.get('--after') ?? 'dist'].filter(Boolean);
const { passage } = JSON.parse(readFileSync(new URL('./fixtures/architecture-landmarks-2242da8.json', import.meta.url), 'utf8'));
const frame = { ...passage, ux: Math.sin(passage.thIn), uz: Math.cos(passage.thIn) };
const wait = { timeout: 90000, polling: 150 };
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS,
  defaultViewport: { width: 1280, height: 720 } });
const results = [];

try {
  for (const root of builds) {
    const version = JSON.parse(readFileSync(path.join(root, 'version.json'), 'utf8')).v;
    const { server, port } = await startServer(path.resolve(root));
    const page = await browser.newPage(), errors = [];
    let stage = 'load';
    try {
      page.on('pageerror', error => errors.push(error.message));
      page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
      await page.goto(`http://127.0.0.1:${port}/?play&debug&help=0&p2p=off&peds=0&fixres&time=12&weather=clear&gfx=low&at=281,527,0`,
        { waitUntil: 'domcontentloaded', timeout: wait.timeout });
      await page.waitForFunction(() => window.game?.scene.getObjectByName('Arco di Cutò') &&
        !document.getElementById('loading'), wait);
      async function place(along, side, walking) {
        return page.evaluate(({ x, z, ux, uz, thIn, along, side, walking }) => {
          const { car, vehicle } = game;
          const px = x + ux * along + uz * side, pz = z + uz * along - ux * side;
          if (!walking) game.placeAt(px, pz);
          vehicle.teleport(px, pz, thIn);
          if (walking) {
            car.deck = 0;
            car.lift = 0;
            vehicle.resetFootView();
          }
          game.filmCam = camera => {
            camera.position.set(car.x - ux * 6, game.groundY(car.x, car.z) + 2.4, car.z - uz * 6);
            camera.lookAt(car.x + ux * 2, game.groundY(car.x, car.z) + 1.15, car.z + uz * 2);
          };
          return [car.x, car.z, car.th];
        }, { ...frame, along, side, walking });
      }

      async function across(walking) {
        const start = await place(-8.1, 0, walking);
        const guard = { ...frame, walking };
        await page.evaluate(({ x, z, ux, uz, len }) => {
          const observations = window.__cutoTravel = { middle: false, maximumLateral: 0 };
          const sample = () => {
            if (window.__cutoTravel !== observations) return;
            const dx = game.car.x-x, dz = game.car.z-z, along = dx*ux+dz*uz, lateral = dx*uz-dz*ux;
            if (Math.abs(along) < len/2) {
              observations.maximumLateral = Math.max(observations.maximumLateral, Math.abs(lateral));
              observations.middle ||= Math.abs(along) < 1;
            }
            observations.end = [along, lateral, game.car.th];
            requestAnimationFrame(sample);
          };
          requestAnimationFrame(sample);
        }, guard);
        await page.keyboard.down('KeyW');
        try {
          await page.waitForFunction(({ len, walking }) => window.__cutoTravel?.middle &&
            window.__cutoTravel.end?.[0] > len/2 + 0.9 && game.pedestrianState.onFoot === walking,
            { timeout: 24000, polling: 'raf' }, guard);
        } finally { await page.keyboard.up('KeyW'); }
        const crossing = await page.evaluate(() => {
          const result = window.__cutoTravel;
          window.__cutoTravel = null;
          return result;
        });
        assert.ok(crossing.maximumLateral < frame.width/2 - (walking ? 0.28 : gameClearance), 'remains inside the passage');
        return { start, ...crossing };
      }

      const gameClearance = await page.evaluate(() => game.vehicle.getDimensions().width / 2);
      stage = 'drive through';
      const vehicle = await across(false);
      stage = 'exit at staged position outside the arch';
      await place(14, 0, false);
      await page.evaluate(() => game.vehicle.holdSim(true));
      await page.waitForFunction(() => !document.querySelector('.pd-act').disabled, { timeout: 6000 });
      await page.keyboard.press('KeyE');
      await page.waitForFunction(() => game.pedestrianState.onFoot, { timeout: 6000 });
      stage = 'walk through';
      const foot = await across(true);
      assert.deepEqual(errors, []);
      results.push({ version, passage, vehicle, foot, errors });
      console.log(version, 'Cutò passage crossed in the Calessino and on foot');
    } catch (error) {
      const state = await page.evaluate(() => ({ travel:window.__cutoTravel, x:window.game?.car.x, z:window.game?.car.z,
        foot:window.game?.pedestrianState, action:document.querySelector('.pd-act')?.outerHTML })).catch(() => null);
      console.error(JSON.stringify({version, stage, state, errors}));
      throw error;
    } finally { await page.close(); server.close(); }
  }
  if (results.length === 2) {
    assert.deepEqual(results[0].passage, results[1].passage);
    for (const mode of ['vehicle','foot']) assert.deepEqual(results[0][mode].start, results[1][mode].start);
  }
  if (args.has('--report')) writeFileSync(args.get('--report'), JSON.stringify(results,null,2)+'\n');
} finally { await browser.close(); }
