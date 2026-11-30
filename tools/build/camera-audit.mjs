// Local camera audit: node tools/build/camera-audit.mjs
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { startServer } from './serve.mjs';
import { CHROME, GPU_ARGS } from './browser.mjs';

const root = process.cwd(), { server, port } = await startServer(root, path.resolve('tools/build/node_modules/three'));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: [...GPU_ARGS, '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling'] });
const page = await browser.newPage(), errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1 });
await page.setRequestInterception(true);
page.on('request', req => { const m = req.url().match(/^https:\/\/cdn\.jsdelivr\.net(\/npm\/.*)$/); if (m) req.continue({ url: `http://127.0.0.1:${port}/__cdn${m[1]}` }); else req.continue(); });
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
try {
  await page.goto(`http://127.0.0.1:${port}/?debug&fixres`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.game?.vehicle && !document.getElementById('loading'), { timeout: 90000 });
  await sleep(5000);
  await page.evaluate(() => { game.vehicle.garage.setVehicle('tascia'); game.vehicle.camState.mode = 0; });
  await page.evaluate(() => {
    const render = game.renderer.render;
    window.__mirrorPasses = 0;
    game.renderer.render = function (scene, camera) {
      if (camera.userData.cockpitMirror && this.getRenderTarget()) window.__mirrorPasses++;
      return render.call(this, scene, camera);
    };
  });
  const views = [];
  for (let mode = 0; mode < 7; mode++) {
    await page.evaluate(m => { game.vehicle.camState.mode = m; }, mode);
    await sleep(900);
    const snapshot = await page.evaluate(() => ({
      mode: game.vehicle.camState.mode, near: game.camera.near, rigVisible: game.vehicle.rig.root.visible,
      pos: game.camera.position.toArray(), height: game.camera.position.y - game.groundY(game.car.x, game.car.z),
      cockpit: game.scene.getObjectByName('player-cockpit')?.visible || false,
      tablet: game.scene.getObjectByName('cockpit-radio-tablet')?.visible || false,
      phone: game.scene.getObjectByName('cockpit-navigation-phone')?.visible || false,
      mirrors: game.scene.getObjectByName('cockpit-mirrors')?.visible || false,
    }));
    await page.screenshot({ path: path.join(process.env.TEMP || root, `palermo-camera-mode-${mode}.png`) });
    views.push(snapshot);
  }
  const mirrorPasses = await page.evaluate(() => window.__mirrorPasses);
  if (!mirrorPasses) throw new Error('Missing rear render to the mirror texture');
  if (!views[5].cockpit || !views[5].mirrors || !views[5].tablet || !views[5].phone) throw new Error('Mirrors must retain the radio and navigation displays');
  if (views[6].cockpit || !views[6].rigVisible || views[6].height < 100 || views[6].near !== 10) throw new Error('Missing top-down camera on cars');
  await page.evaluate(() => { game.vehicle.camState.mode = 4; });
  const beforeRadio = await page.evaluate(() => ({
    enabled: window.__pdRadio.enabled,
    version: game.scene.getObjectByName('cockpit-radio-tablet').children[1].material.map.version,
  }));
  await page.keyboard.press('KeyN');
  await page.waitForFunction(old => {
    const tablet = game.scene.getObjectByName('cockpit-radio-tablet');
    return tablet.visible && window.__pdRadio.enabled !== old.enabled && tablet.children[1].material.map.version > old.version;
  }, { timeout: 5000 }, beforeRadio);
  const phoneVersion = await page.evaluate(() => {
    const phone = game.scene.getObjectByName('cockpit-navigation-phone');
    const tex = phone?.getObjectByName('cockpit-navigation-screen').material.map;
    if (!phone?.visible || !tex?.version || tex.image.height <= tex.image.width) throw new Error('Portrait navigation phone not rendered');
    const { x, z, th } = game.car, dx = Math.sin(th), dz = Math.cos(th);
    game.mapRoute.push([x, z], [x + 25 * dx, z + 25 * dz], [x + 25 * dx - 30 * dz, z + 25 * dz + 30 * dx]);
    return tex.version;
  });
  await page.waitForFunction(version => game.scene.getObjectByName('cockpit-navigation-screen').material.map.version > version, { timeout: 5000 }, phoneVersion);
  const hasRoute = await page.evaluate(() => {
    const { image } = game.scene.getObjectByName('cockpit-navigation-screen').material.map;
    const pixels = image.getContext('2d').getImageData(9, 52, 206, 296).data;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] === 232 && pixels[i + 1] === 85 && pixels[i + 2] === 154) return true;
    }
    return false;
  });
  if (!hasRoute) throw new Error('Route from the minimap is missing on the phone');
  await sleep(1600);
  await page.screenshot({ path: path.join(process.env.TEMP || root, 'palermo-cockpit-navigation.png') });
  await page.evaluate(() => { game.mapRoute.length = 0; });
  if (await page.evaluate(() => window.__mirrorPasses !== 0 && game.renderer.getRenderTarget() !== null)) throw new Error('Mirror render target was not restored');
  // Exercise the real key binding, not only direct state assignment.
  await page.evaluate(() => { game.vehicle.camState.mode = 0; });
  const keyCycle = [];
  for (let mode = 1; mode <= 7; mode++) {
    await page.keyboard.press('KeyC'); await sleep(350);
    keyCycle.push(await page.evaluate(() => game.vehicle.camState.mode));
  }
  await page.evaluate(() => { game.vehicle.camState.mode = 1; });
  await sleep(300); await page.keyboard.press('KeyE'); await sleep(500);
  const foot = await page.evaluate(() => ({ onFoot: !!game.car.onFoot, rigVisible: game.vehicle.rig.root.visible, near: game.camera.near }));
  await page.keyboard.press('KeyQ'); await sleep(500);
  const entered = await page.evaluate(() => ({ onFoot: !!game.car.onFoot, mode: game.vehicle.camState.mode, near: game.camera.near }));
  await page.evaluate(() => game.vehicle.preview({ type: 'sulky', livery: 'base', parts: {} })); await sleep(500);
  const preview = await page.evaluate(() => ({ type: game.vehicle.rig.type, visible: game.vehicle.rig.root.visible }));
  await page.evaluate(() => game.vehicle.preview(null)); await sleep(500);
  const restored = await page.evaluate(() => ({ type: game.vehicle.rig.type, mode: game.vehicle.camState.mode }));
  await page.waitForFunction(() => game.traffic.vehicles.some(v => !v.dead && !v.fly && ['panda', 'punto', 'smart', 'taxi'].includes(v.ty.model)), { timeout: 30000 });
  const before = await page.evaluate(() => {
    const v = game.traffic.vehicles.find(v => !v.dead && !v.fly && ['panda', 'punto', 'smart', 'taxi'].includes(v.ty.model));
    const data = game.traffic.takeVehicle(v); game.vehicle.takeStreetVehicle('tascia', data); game.vehicle.camState.mode = 0;
    return game.vehicle.streetInfo();
  });
  await sleep(400); await page.evaluate(() => game.vehicle.preview({ type: 'sulky', livery: 'base', parts: {} })); await sleep(400);
  const racePreview = await page.evaluate(() => ({ type: game.vehicle.rig.type, visible: game.vehicle.rig.root.visible, street: game.vehicle.streetInfo() }));
  await page.evaluate(() => game.vehicle.preview(null)); await sleep(400);
  const after = await page.evaluate(() => ({ type: game.vehicle.rig.type, visible: game.vehicle.rig.root.visible, street: game.vehicle.streetInfo() }));
  await page.keyboard.down('KeyW'); await sleep(800); await page.keyboard.down('KeyA');
  const driving = [];
  for (let mode = 0; mode < 7; mode++) { await page.evaluate(m => { game.vehicle.camState.mode = m; }, mode); await sleep(500); driving.push(await page.evaluate(() => ({ mode: game.vehicle.camState.mode, speed: game.car.vf, pos: game.camera.position.toArray() }))); await page.screenshot({ path: path.join(process.env.TEMP || root, `palermo-camera-driving-${mode}.png`) }); }
  await page.keyboard.up('KeyA'); await page.keyboard.up('KeyW'); await page.keyboard.down('KeyS'); await sleep(1800); await page.keyboard.up('KeyS');
  const reverse = await page.evaluate(() => ({ speed: game.car.vf, pos: game.camera.position.toArray() }));
  const streetInteriors = [];
  for (let i = 0; i < 2; i++) {
    await page.evaluate(() => {
      const { x, z, th } = game.car;
      game.placeAt(x, z, th);
      game.vehicle.camState.mode = 1;
    });
    await sleep(750);
    const snapshot = await page.evaluate(() => {
      const { x, z, th, deck } = game.car, p = game.camera.position, dx = p.x - x, dz = p.z - z;
      const { model } = game.vehicle.streetInfo();
      return { model, x: dx * Math.cos(th) - dz * Math.sin(th), y: p.y - game.groundY(x, z) - (deck || 0), z: dx * Math.sin(th) + dz * Math.cos(th), visible: game.scene.getObjectByName('player-cockpit').visible };
    });
    if (!snapshot.visible || snapshot.x < 0.18 || snapshot.y < 1.15 || snapshot.y > 1.45) throw new Error(`Cockpit did not use a driver seat for ${snapshot.model}`);
    streetInteriors.push(snapshot);
    await page.screenshot({ path: path.join(process.env.TEMP || root, `palermo-cockpit-${snapshot.model}.png`) });
    if (i === 0) {
      await page.waitForFunction(model => game.traffic.vehicles.some(v => !v.dead && !v.fly && v.ty.model !== model && ['panda', 'punto', 'smart', 'taxi'].includes(v.ty.model)), { timeout: 15000 }, snapshot.model);
      await page.evaluate(model => {
        const v = game.traffic.vehicles.find(v => !v.dead && !v.fly && v.ty.model !== model && ['panda', 'punto', 'smart', 'taxi'].includes(v.ty.model));
        game.vehicle.takeStreetVehicle('tascia', game.traffic.takeVehicle(v));
      }, snapshot.model);
    }
  }
  const [a, b] = streetInteriors;
  if (a.model === b.model || Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 0.05) throw new Error('Different cars used the same cockpit position');
  console.log(JSON.stringify({ views, keyCycle, mirrorPasses, radioTabletUpdated: true, navigationRouteRendered: hasRoute, foot, entered, preview, restored, before, racePreview, after, driving, reverse, streetInteriors, errors }, null, 2));
  if (errors.length || views.some(v => !v.pos.every(Number.isFinite)) || keyCycle.join(',') !== '1,2,3,4,5,6,0' || !foot.onFoot || entered.onFoot || preview.type !== 'sulky' || restored.type !== 'tascia' || racePreview.type !== 'sulky' || !racePreview.visible || after.visible || after.street?.id !== before?.id || after.street?.color !== before?.color) process.exitCode = 1;
} finally { await browser.close(); server.close(); }
