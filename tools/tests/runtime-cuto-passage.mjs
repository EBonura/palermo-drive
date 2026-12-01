import assert from 'node:assert/strict';
import path from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';
import { startServer } from '../build/serve.mjs';

const args = new Map(process.argv.slice(2).map(argument => argument.split('=')));
const baseline = args.get('--before');
const builds = [baseline, args.get('--after') ?? 'dist'].filter(Boolean);
const { passage: cuto } = JSON.parse(readFileSync(new URL('./fixtures/architecture-landmarks-2242da8.json', import.meta.url), 'utf8'));
const sites = new Map([
  ['cuto', { name: 'Arco di Cutò', passage: cuto, spawn: [281, 527], approach: -8.1, dismount: 14 }],
  ['sant-agata', { name: "Porta Sant'Agata", spawn: [39.8, 674.4], approach: -4.4, dismount: 8,
    passage: { x: 39.8, z: 674.4, thIn: 0.24235934432084041, len: 2.4, width: 3.547106641381788 } }],
  ['greci', { name: 'Porta dei Greci', spawn: [1114.85, -47.85], approach: -9.7, dismount: 12,
    passage: { x: 1114.85, z: -47.85, thIn: 2.2968582844889713, len: 14.308738588708684, width: 5.5141128975731136 } }],
  ['nuova', { name: 'landmark Porta Nuova', spawn: [-750.8, 395.6], approach: -12.2, dismount: 15,
    passage: { x: -750.8, z: 395.6, thIn: 2.004461875442651, len: 18, width: 5.7 } }],
  ['vicari', { name: 'Porta di Vicari', spawn: [330.17, 616.38], approach: -6.8, dismount: 9,
    passage: { x: 330.17, z: 616.38, thIn: 0.42563460912416834, len: 4, width: 6 } }],
  ['leoni', { name: 'Porta dei Leoni', spawn: [-1506.85, -3450.9], approach: -6.8, dismount: 9,
    passage: { x: -1506.85, z: -3450.9, thIn: -0.7613575342414087, len: 4, width: 6 } }],
]);
const selection = args.get('--site')?.split(',') ?? [...sites.keys()];
for (const key of selection) assert.ok(sites.has(key), 'Unknown passage ' + key);
const wait = { timeout: 90000, polling: 150 };
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, pipe: true, timeout: 60000, args: GPU_ARGS,
  defaultViewport: { width: 1280, height: 720 } });
const results = [];

async function testPassage(port, version, { name, passage, spawn, approach, dismount }) {
  const frame = { ...passage, ux: Math.sin(passage.thIn), uz: Math.cos(passage.thIn) };
  const page = await browser.newPage(), errors = [];
  let stage = 'load';
  try {
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    await page.goto(`http://127.0.0.1:${port}/?play&debug&help=0&p2p=off&peds=0&fixres&time=12&weather=clear&gfx=low&at=${spawn.join(',')},0`,
      { waitUntil: 'domcontentloaded', timeout: wait.timeout });
    await page.waitForFunction(name => window.game?.scene.getObjectByName(name) &&
      !document.getElementById('loading'), wait, name);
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
      const start = await place(approach, 0, walking);
      const guard = { ...frame, walking };
      await page.evaluate(({ x, z, ux, uz, len }) => {
        const observations = window.__passageTravel = { middle: false, maximumLateral: 0 };
        const sample = () => {
          if (window.__passageTravel !== observations) return;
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
        await page.waitForFunction(({ len, walking }) => window.__passageTravel?.middle &&
          window.__passageTravel.end?.[0] > len/2 + 0.9 && game.pedestrianState.onFoot === walking,
          { timeout: 24000, polling: 'raf' }, guard);
      } finally { await page.keyboard.up('KeyW'); }
      const crossing = await page.evaluate(() => {
        const result = window.__passageTravel;
        window.__passageTravel = null;
        return result;
      });
      assert.ok(crossing.maximumLateral < frame.width/2 - (walking ? 0.28 : gameClearance), 'remains inside the passage');
      return { start, ...crossing };
    }

    const gameClearance = await page.evaluate(() => game.vehicle.getDimensions().width / 2);
    stage = 'drive through';
    const vehicle = await across(false);
    stage = 'exit at staged position outside the arch';
    await place(dismount, 0, false);
    await page.evaluate(() => game.vehicle.holdSim(true));
    await page.waitForFunction(() => !document.querySelector('.pd-act').disabled, { timeout: 6000 });
    await page.keyboard.press('KeyE');
    await page.waitForFunction(() => game.pedestrianState.onFoot, { timeout: 6000 });
    stage = 'walk through';
    const foot = await across(true);
    assert.deepEqual(errors, []);
    console.log(version, name, 'crossed in the Calessino and on foot');
    return { version, name, passage, vehicle, foot, errors };
  } catch (error) {
    const state = await page.evaluate(() => ({ travel:window.__passageTravel, x:window.game?.car.x, z:window.game?.car.z,
      foot:window.game?.pedestrianState, action:document.querySelector('.pd-act')?.outerHTML })).catch(() => null);
    console.error(JSON.stringify({version, name, stage, state, errors}));
    throw error;
  } finally { await page.close(); }
}

try {
  for (const root of builds) {
    const version = JSON.parse(readFileSync(path.join(root, 'version.json'), 'utf8')).v;
    const { server, port } = await startServer(path.resolve(root));
    try {
      for (const key of selection) results.push(await testPassage(port, version, sites.get(key)));
    } finally { server.close(); }
  }
  if (baseline) {
    for (const [index, before] of results.slice(0, selection.length).entries()) {
      const after = results[index + selection.length];
      assert.deepEqual(after.passage, before.passage);
      for (const mode of ['vehicle', 'foot']) assert.deepEqual(after[mode].start, before[mode].start);
    }
  }
  if (args.has('--report')) writeFileSync(args.get('--report'), JSON.stringify(results, null, 2) + '\n');
} finally { await browser.close(); }
