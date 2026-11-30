// Local browser smoke check. Run from the repository root with node tools/build/pedestrian-smoke.mjs.
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { startServer } from './serve.mjs';
import { CHROME, GPU_ARGS } from './browser.mjs';

const root = process.cwd(), cdn = path.resolve('tools/build/node_modules/three');
const { server, port } = await startServer(root, cdn);
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: [...GPU_ARGS, '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling'] });
const page = await browser.newPage(), errors = [];
page.on('pageerror', e => { errors.push(e.message); console.error('pageerror:', e.message); });
page.on('requestfailed', req => console.error('request failed:', req.url(), req.failure()?.errorText));
await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
await page.setRequestInterception(true);
page.on('request', req => { const m = req.url().match(/^https:\/\/cdn\.jsdelivr\.net(\/npm\/.*)$/); if (m) req.continue({ url: `http://127.0.0.1:${port}/__cdn${m[1]}` }); else req.continue(); });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
try {
  await page.goto(`http://127.0.0.1:${port}/?debug&fixres`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.game?.car && !document.getElementById('loading'), { timeout: 90000 });
  await sleep(5000);
  // The bonnet camera previously overrode the walking orbit after exiting.
  await page.keyboard.press('KeyC');
  await page.keyboard.press('KeyC');
  if (await page.evaluate(() => game.vehicle.camState.mode) !== 2) throw new Error('Could not select the bonnet camera');
  await page.keyboard.press('KeyE'); await sleep(600);
  const exited = await page.evaluate(() => ({ onFoot: !!game.car.onFoot, x: game.car.x, z: game.car.z }));
  await page.keyboard.down('KeyW'); await sleep(1800); await page.keyboard.up('KeyW'); await sleep(200);
  const walked = await page.evaluate(() => ({ x: game.car.x, z: game.car.z, onFoot: !!game.car.onFoot }));
  await page.screenshot({ path: path.join(process.env.TEMP || root, 'palermo-foot-smoke.png') });
  const distance = Math.hypot(walked.x - exited.x, walked.z - exited.z);
  const movement = {};
  const position = () => page.evaluate(() => ({ x: game.car.x, z: game.car.z, heading: game.car.footViewHeading }));
  async function checkDirection(key, xScale, zScale) {
    const from = await position();
    await page.keyboard.down(key); await sleep(600); await page.keyboard.up(key); await sleep(150);
    const to = await position(), dx = to.x - from.x, dz = to.z - from.z;
    const forward = dx * Math.sin(from.heading) + dz * Math.cos(from.heading);
    const right = dx * Math.cos(from.heading) - dz * Math.sin(from.heading);
    if (from.heading !== to.heading || forward * zScale + right * xScale < 0.3) throw new Error(`Direction ${key} did not hold relative to camera`);
    movement[key] = { forward, right };
  }
  await checkDirection('KeyS', 0, -1);
  await checkDirection('KeyD', 1, 0);
  await checkDirection('KeyA', -1, 0);
  await page.waitForFunction(() => game.scene.getObjectByName('player-on-foot')?.visible);
  const floor = await page.evaluate(() => game.scene.getObjectByName('player-on-foot').position.y);
  await page.keyboard.press('Space');
  await page.waitForFunction(y => game.scene.getObjectByName('player-on-foot').position.y > y + 0.3, { timeout: 5000 }, floor);
  await page.waitForFunction(y => Math.abs(game.scene.getObjectByName('player-on-foot').position.y - y) < 0.05, { timeout: 5000 }, floor);
  await page.keyboard.down('ShiftLeft');
  await page.keyboard.down('KeyW');
  try {
    await page.waitForFunction(() => Math.hypot(game.car.vx, game.car.vz) > 3, { timeout: 3000 });
  } finally {
    await page.keyboard.up('KeyW');
    await page.keyboard.up('ShiftLeft');
  }
  await sleep(250);
  const viewPose = () => page.evaluate(() => ({
    heading: game.car.footViewHeading, face: game.car.th,
    x: game.car.x, z: game.car.z, camX: game.camera.position.x, camZ: game.camera.position.z,
  }));
  const viewBefore = await viewPose();
  await page.mouse.move(580, 280);
  await page.mouse.down();
  await page.mouse.move(760, 280, { steps: 12 });
  await page.mouse.up();
  await sleep(600);
  const viewAfter = await viewPose();
  if (angleBetween(viewBefore.heading, viewAfter.heading) < 0.6 ||
      angleBetween(cameraHeading(viewBefore), cameraHeading(viewAfter)) < 0.6 ||
      Math.hypot(viewAfter.x - viewBefore.x, viewAfter.z - viewBefore.z) > 0.25) throw new Error('On-foot camera did not orbit independently');
  await page.keyboard.down('KeyW');
  await page.keyboard.down('KeyZ');
  try {
    await page.waitForFunction(({ x, z, heading }) => {
      const { x: px, z: pz, th } = game.car;
      return Math.hypot(px - x, pz - z) > 0.45 && Math.cos(th - heading) < 0.9;
    }, { timeout: 5000 }, viewAfter);
  } finally {
    await page.keyboard.up('KeyZ');
    await page.keyboard.up('KeyW');
  }
  const turnedWhileWalking = await viewPose();
  await page.keyboard.press('KeyC');
  const centred = await viewPose();
  if (angleBetween(centred.heading, centred.face) > 0.01) throw new Error('C did not centre the on-foot camera');
  // Place the actor beside a stopped traffic car to exercise the real E input.
  await page.waitForFunction(() => game.traffic.vehicles.some(v => !v.dead && !v.fly && ['panda', 'punto', 'smart', 'taxi'].includes(v.ty.model)), { timeout: 30000 });
  let candidate = null, target = null;
  for (let index = 0; index < 24 && !target; index++) {
    candidate = await page.evaluate(index => {
      const current = game.pedestrianState.current;
      const list = game.traffic.vehicles.filter(v => !v.dead && !v.fly && ['panda', 'punto', 'smart', 'taxi'].includes(v.ty.model)
        && Math.hypot(v.x - current.x, v.z - current.z) > 25);
      const v = list[index % list.length]; if (!v) return null;
      v.v = 0; v.stopT = 30;
      const side = index % 2 ? -1 : 1;
      game.car.x = v.x + Math.cos(v.h) * side * (v.ty.W * 0.5 + 1.05);
      game.car.z = v.z - Math.sin(v.h) * side * (v.ty.W * 0.5 + 1.05);
      game.car.vx = game.car.vz = 0;
      return { id: v.id, model: v.ty.model, color: v.col.getHex() };
    }, index);
    await sleep(250);
    const next = await page.evaluate(() => game.pedestrianState);
    if (candidate && next.target === 'traffic' && next.targetInfo?.id === candidate.id
        && next.targetInfo.model === candidate.model && next.targetInfo.color === candidate.color) target = next.targetInfo;
  }
  let stolen = null, afterExit = null, reentered = null, returned = null, retaken = null;
  if (target) {
    await page.waitForSelector('.pd-context.is-visible', { visible: true, timeout: 5000 });
    await page.evaluate(() => {
      const { x, z } = game.car, r = 0.36;
      const corners = [[x-r, z-r], [x+r, z-r], [x+r, z+r], [x-r, z+r]];
      window.__testVehicleWalls = corners.map((a, i) => [...a, ...corners[(i + 1) % 4]]);
      for (const wall of window.__testVehicleWalls) game.walls2d.addSeg(wall, ...wall);
    });
    try {
      await page.waitForSelector('.pd-context.is-visible', { hidden: true, timeout: 5000 });
      await page.keyboard.press('KeyE');
      if (!await page.evaluate(() => game.pedestrianState.onFoot)) throw new Error('Can take a vehicle through a wall');
    } finally {
      await page.evaluate(() => {
        const walls = new Set(window.__testVehicleWalls);
        for (const [k, segments] of game.walls2d.m) {
          for (let i = segments.length - 1; i >= 0; i--) if (walls.has(segments[i])) segments.splice(i, 1);
          if (!segments.length) game.walls2d.m.delete(k);
        }
      });
    }
    await page.waitForSelector('.pd-context.is-visible', { visible: true, timeout: 5000 });
    await page.waitForFunction(id => game.pedestrianState.target === 'traffic' && game.pedestrianState.targetInfo?.id === id, { timeout: 5000 }, target.id);
    const prompt = await page.$eval('.pd-context', el => ({
      action: el.querySelector('strong').textContent,
      model: el.querySelector('small').textContent,
      key: el.querySelector('kbd').textContent,
    }));
    if (prompt.action !== 'Futti a machina' || prompt.model.toLowerCase() !== target.model || prompt.key !== 'E') throw new Error('Prompt does not name the selected vehicle');
    await page.screenshot({ path: path.join(process.env.TEMP || root, 'palermo-vehicle-prompt.png') });
    await page.click('.pd-context.is-visible'); await sleep(700);
    if (await page.evaluate(id => game.traffic.vehicles.some(v => v.id === id), target.id)) throw new Error('Taking a vehicle left the original in traffic');
    stolen = await page.evaluate(() => ({ onFoot: game.car.onFoot, state: game.pedestrianState, street: game.vehicle.streetInfo?.() }));
    if (!stolen.onFoot) {
      await page.keyboard.press('KeyC'); await sleep(500);
      await page.screenshot({ path: path.join(process.env.TEMP || root, 'palermo-camera-smoke.png') });
      await page.waitForFunction(() => Math.hypot(game.car.vx, game.car.vz) <= 1, { timeout: 5000 });
      await page.keyboard.press('KeyE'); await sleep(600);
      afterExit = await page.evaluate(() => ({ onFoot: game.car.onFoot, state: game.pedestrianState }));
      await page.keyboard.press('KeyQ'); await sleep(500);
      reentered = await page.evaluate(() => ({ onFoot: game.car.onFoot, state: game.pedestrianState }));
      if (!reentered.onFoot && reentered.state.abandoned.length) {
        await page.keyboard.press('KeyE'); await sleep(500);
        await page.evaluate(() => {
          const v = game.pedestrianState.abandoned[0], p = v.pose;
          game.car.x = p.exit.x;
          game.car.z = p.exit.z;
          game.car.deck = p.deck;
          game.car.vx = game.car.vz = 0;
        });
        await sleep(400); await page.keyboard.press('KeyE'); await sleep(500);
        returned = await page.evaluate(() => ({ onFoot: game.car.onFoot, state: game.pedestrianState, street: game.vehicle.streetInfo?.() }));
        if (!returned.onFoot && returned.state.abandoned.length) {
          await page.keyboard.press('KeyE'); await sleep(500);
          await page.evaluate(() => {
            const v = game.pedestrianState.abandoned[0], p = v.pose;
            game.car.x = p.exit.x;
            game.car.z = p.exit.z;
            game.car.deck = p.deck;
            game.car.vx = game.car.vz = 0;
          });
          await sleep(400); await page.keyboard.press('KeyE'); await sleep(500);
          retaken = await page.evaluate(() => ({ onFoot: game.car.onFoot, state: game.pedestrianState, street: game.vehicle.streetInfo?.() }));
        }
      }
    }
  }
  console.log(JSON.stringify({ exited, walked, distance, movement, orbit: angleBetween(cameraHeading(viewBefore), cameraHeading(viewAfter)), turnedWhileWalking, target, stolen, afterExit, reentered, returned, retaken, errors }, null, 2));
  if (!exited.onFoot || !walked.onFoot || distance < 0.3 || errors.length || !target || stolen?.onFoot || stolen?.street?.model !== target.model || stolen?.street?.color !== target.color || !afterExit?.onFoot || reentered?.onFoot || !returned || returned.onFoot || returned.state.abandoned.length !== 1 || retaken?.onFoot || retaken?.street?.id !== stolen?.street?.id || retaken?.street?.color !== target.color) process.exitCode = 1;
} finally { await browser.close(); server.close(); }

function angleBetween(a, b) { return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))); }
function cameraHeading({ x, z, camX, camZ }) { return Math.atan2(x - camX, z - camZ); }
