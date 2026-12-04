import assert from 'node:assert/strict';
import path from 'node:path';
import { readFileSync, writeFileSync } from 'node:fs';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';
import { startServer } from '../build/serve.mjs';

const args = new Map(process.argv.slice(2).map(argument => argument.split('=')));
const baseline = args.get('--before');
const builds = [baseline, args.get('--after') ?? 'dist'].filter(Boolean);
const start = { x: 17.5, z: 0, heading: 0 };
const look = { type: 'vespa', livery: 'rosso', parts: { rims: 'oro', neon: 'rosa' } };
const save = { ver: 2, type: 'vespa', cash: 2985, cfg: { vespa: { liv: look.livery, parts: look.parts } },
  owned: { 'v:vespa': 1, 'p:rims:oro': 1, 'p:neon:rosa': 1 } };
const wait = { timeout: 90000, polling: 200 };
const interaction = { timeout: 8000, polling: 50 };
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
      await page.evaluateOnNewDocument(value => {
        localStorage.setItem('palermoDrive.garage.v1', JSON.stringify(value));
      }, save);
      await page.goto(`http://127.0.0.1:${port}/?play&debug&help=0&p2p=off&fixres&time=12&weather=clear&gfx=low&at=${start.x},${start.z},${start.heading}`,
        { waitUntil: 'domcontentloaded', timeout: wait.timeout });
      await page.waitForFunction(() => window.game?.vehicle?.rig?.type === 'vespa' &&
        !document.getElementById('loading') && [...window.__props.jobs.values()].some(job => job.phase === 3), wait);
      stage = 'settle fixed pose';
      await page.evaluate(({ x, z, heading }) => {
        const { car, vehicle } = window.game;
        game.placeAt(x, z);
        vehicle.teleport(x, z, heading);
        vehicle.holdSim(true);
        window.__vespaTest = { rig: vehicle.rig, root: vehicle.rig.root, id: vehicle.activeVehicleId(), cameraFixed: false };
        game.filmCam = camera => {
          camera.position.set(x + 3, game.groundY(x, z) + 2.75, z + 6);
          camera.lookAt(x, game.groundY(x, z) + 0.6, z);
          window.__vespaTest.cameraFixed = true;
        };
        if (car.x !== x || car.z !== z) throw new Error('Unexpected spawn pose');
      }, start);
      await page.waitForFunction(() => {
        const action = document.querySelector('.pd-act');
        return window.__vespaTest.cameraFixed && action && !action.hidden && !action.disabled && action.textContent.startsWith('E');
      }, interaction);
      const snap = () => page.evaluate(() => {
        const { car, vehicle, camera } = window.game;
        const { rig, root, id } = window.__vespaTest;
        const ownPrompt = document.querySelector('.pd-act');
        return { look: vehicle.look(), dimensions: vehicle.getDimensions(), foot: game.pedestrianState,
          pose: [car.x, car.z, car.th], root: root.position.toArray(), inScene: root.parent === game.scene && root.visible,
          sameVehicle: vehicle.rig === rig && vehicle.rig.root === root && vehicle.activeVehicleId() === id,
          available: !ownPrompt.hidden && !ownPrompt.disabled, action: ownPrompt.textContent.charAt(0),
          bar: rig.bar.position.toArray(), wheels: rig.wheels.map(wheel => [wheel.front, wheel.r, wheel.pivot.position.toArray()]),
          seats: rig.A.seats, camera: [camera.position.toArray(), camera.quaternion.toArray()] };
      });
      const initial = await snap();
      assert.deepEqual(initial.look, look);
      assert.deepEqual(initial.pose, [start.x, start.z, start.heading]);
      assert.ok(initial.inScene && initial.available && !initial.foot.onFoot);

      stage = 'exit and expose own-vehicle interaction';
      await page.keyboard.press('KeyE');
      await page.waitForFunction(() => game.pedestrianState.onFoot && !document.querySelector('.pd-act').hidden, interaction);
      const exited = await snap(), parked = exited.foot.current;
      assert.ok(exited.sameVehicle && exited.inScene && exited.available);
      assert.equal(exited.action, 'Q');
      assert.deepEqual(exited.look, initial.look);
      assert.deepEqual(exited.root, initial.root);
      assert.deepEqual([parked.x, parked.z, parked.th], initial.pose);
      assert.ok(parked.exit && Math.hypot(exited.pose[0] - parked.exit.x, exited.pose[1] - parked.exit.z) < 0.05);
      const distance = Math.hypot(exited.pose[0] - parked.x, exited.pose[1] - parked.z);
      assert.ok(distance > initial.dimensions.width / 2 && distance < 2.6);
      assert.deepEqual(exited.camera, initial.camera);

      stage = 'reject reentry from outside interaction range';
      await page.evaluate(({ x, z }) => Object.assign(game.car, { x: x + 12, z }), start);
      await page.waitForFunction(() => document.querySelector('.pd-act').hidden, interaction);
      await page.keyboard.press('KeyQ');
      assert.equal((await snap()).foot.onFoot, true);
      await page.evaluate(([x, z]) => Object.assign(game.car, { x, z }), exited.pose);
      await page.waitForFunction(() => !document.querySelector('.pd-act').hidden, interaction);

      stage = 'reenter the same Vespa';
      await page.keyboard.press('KeyQ');
      await page.waitForFunction(() => !game.pedestrianState.onFoot, interaction);
      const returned = await snap();
      assert.ok(returned.sameVehicle && returned.inScene && returned.available && !returned.foot.current);
      assert.equal(returned.action, 'E');
      for (const field of ['look', 'dimensions', 'pose', 'bar', 'wheels', 'seats', 'camera']) {
        assert.deepEqual(returned[field], initial[field], field + ' preserved after reentry');
      }

      stage = 'resume driving and change camera';
      const cameraModes = await page.evaluate(() => {
        const { vehicle } = game;
        game.filmCam = null;
        const first = vehicle.camState.mode;
        vehicle.cycleCamera();
        return [first, vehicle.camState.mode];
      });
      assert.notEqual(...cameraModes);
      await page.evaluate(() => game.vehicle.holdSim(false));
      await page.keyboard.down('ArrowUp');
      try {
        await page.waitForFunction(({ x, z }) => Math.hypot(game.car.x-x, game.car.z-z) > 0.4, interaction, start);
        await page.keyboard.down('ArrowRight');
        try {
          await page.waitForFunction(() => {
            const { bar, wheels } = game.vehicle.rig;
            return Math.abs(bar.rotation.y) > 0.04 && Math.abs(wheels[0].pivot.rotation.y) > 0.03 &&
              Math.abs(wheels[0].spin.rotation.x) > 0.1;
          }, interaction);
        } finally { await page.keyboard.up('ArrowRight'); }
      } finally { await page.keyboard.up('ArrowUp'); }
      assert.deepEqual(errors, []);
      results.push({ version, initial, exited, returned, distance, cameraModes, drive: true, errors });
      console.log(version, 'same Vespa exited, parked, reentered and driven with both customization choices');
    } catch (error) {
      const state = await page.evaluate(() => ({ foot: window.game?.pedestrianState, car: [window.game?.car.x, window.game?.car.z],
        action: document.querySelector('.pd-act')?.outerHTML })).catch(() => null);
      console.error(JSON.stringify({ version, stage, errors, state }));
      throw error;
    } finally { await page.close(); server.close(); }
  }
  if (results.length === 2) {
    const [before, after] = results;
    for (const field of ['initial', 'exited', 'returned', 'distance', 'cameraModes', 'drive']) {
      assert.deepEqual(after[field], before[field], field + ' matches the baseline');
    }
  }
  if (args.has('--report')) writeFileSync(args.get('--report'), JSON.stringify(results, null, 2) + '\n');
} finally { await browser.close(); }
