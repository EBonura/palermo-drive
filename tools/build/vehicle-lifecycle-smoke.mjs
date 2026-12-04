// Local browser regression: two distinct traffic vehicles and repeated recovery.
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { startServer } from './serve.mjs';
import { CHROME, GPU_ARGS } from './browser.mjs';

const { server, port } = await startServer(process.cwd(), path.resolve('tools/build/node_modules/three'));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: [...GPU_ARGS, '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling'] });
const page = await browser.newPage(), errors = [];
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const checkCleanup = process.argv.includes('--cleanup');
const checkContact = process.argv.includes('--contact');
const checkEndurance = process.argv.includes('--endurance');
const checkBusBike = process.argv.includes('--bus-bike');
const touchControls = checkBusBike && process.argv.includes('--touch');
page.on('pageerror', e => errors.push(e.message));
await page.setViewport({ width: 1280, height: 720, deviceScaleFactor: 1, hasTouch: touchControls });
await page.setRequestInterception(true);
page.on('request', req => { const m = req.url().match(/^https:\/\/cdn\.jsdelivr\.net(\/npm\/.*)$/); if (m) req.continue({ url: `http://127.0.0.1:${port}/__cdn${m[1]}` }); else req.continue(); });
async function findTraffic(excludeModel, category = 'cars') {
  for (let index = 0; index < (category === 'bus' ? 100 : 40); index++) {
    const candidate = await page.evaluate(({ index, excludeModel, category }) => {
      const models = category === 'moto' ? ['vespa', 'vespaB'] : category === 'bus' ? ['bus', 'teamBus'] : ['panda', 'punto', 'smart', 'taxi'];
      const list = game.traffic.vehicles.filter(v => !v.dead && !v.fly && models.includes(v.ty.model) && v.ty.model !== excludeModel);
      if (!list.length) return null;
      const v = list[index % list.length], side = index % 2 ? -1 : 1;
      v.v = 0; v.stopT = 30;
      game.car.x = v.x + Math.cos(v.h) * side * (v.ty.W * 0.5 + 0.65);
      game.car.z = v.z - Math.sin(v.h) * side * (v.ty.W * 0.5 + 0.65);
      game.car.deck = game.traffic.vehicleY(v) - game.groundY(v.x, v.z);
      game.car.vx = game.car.vz = 0;
      return { id: v.id, model: v.ty.model, color: v.col.getHex() };
    }, { index, excludeModel, category });
    if (!candidate) { await sleep(500); continue; }
    await sleep(250);
    const target = await page.evaluate(() => game.pedestrianState.targetInfo);
    if (target?.id === candidate.id && target.model === candidate.model && target.color === candidate.color) return candidate;
  }
  throw new Error('No accessible traffic vehicle of the requested type');
}
async function key(code) { await page.keyboard.press(code); await sleep(600); }
async function state() { return page.evaluate(() => ({ foot: !!game.car.onFoot, ...game.pedestrianState, street: game.vehicle.streetInfo() })); }
async function teleport(lat, lon) {
  await page.evaluate(({ lat, lon }) => {
    const [x, z] = game.proj(lat, lon);
    return new Promise(resolve => game.world.teleport(x, z, () => { game.placeAt(x, z); resolve(); }));
  }, { lat, lon });
}
async function verifyBusBike() {
  await teleport(38.1092, 13.3655);
  await key('KeyE');
  const bus = await findTraffic(null, 'bus');
  await key('KeyE');
  const driven = await state();
  if (driven.foot || driven.street?.model !== bus.model || driven.street.color !== bus.color) throw new Error('Could not board the bus from traffic');
  await key('KeyC');
  const interior = await page.evaluate(() => {
    const { car, camera, scene } = game, dx = camera.position.x - car.x, dz = camera.position.z - car.z;
    return { visible: scene.getObjectByName('cockpit-bus-cabin')?.visible, shell: scene.getObjectByName('player-street-vehicle').visible,
      gauge: scene.getObjectByName('cockpit-bus-instruments')?.material.map.version,
      eyeHeight: camera.position.y - game.groundY(car.x, car.z) - (car.deck || 0),
      eyeForward: dx * Math.sin(car.th) + dz * Math.cos(car.th) };
  });
  if (!interior.visible || interior.shell || !interior.gauge || interior.eyeHeight < 2 || interior.eyeForward < 4) throw new Error(`Wrong bus driver view: ${JSON.stringify(interior)}`);
  const screenshot = name => page.screenshot({ path: path.join(process.env.TEMP || process.cwd(), `palermo-${name}${touchControls ? '-touch' : ''}.png`) });
  await screenshot('bus-interior');
  await page.keyboard.press('KeyC');
  await page.waitForFunction(() => game.vehicle.camState.mode === 2 && game.camera.near === 0.5, { timeout: 5000 });
  const front = await page.evaluate(() => {
    const { car, camera, scene } = game, dx = camera.position.x - car.x, dz = camera.position.z - car.z;
    return { visible: scene.getObjectByName('player-street-vehicle').visible, offset: dx * Math.sin(car.th) + dz * Math.cos(car.th), halfLength: game.vehicle.streetInfo().length / 2 };
  });
  if (!front.visible || front.offset <= front.halfLength) throw new Error('Bus front camera is behind the front panel');
  for (let i = 0; i < 3; i++) await key('KeyC');
  const displays = await page.evaluate(() => {
    const { scene, renderer } = game;
    const mirrors = scene.getObjectByName('cockpit-mirrors');
    return { mirrors: mirrors?.visible && scene.getObjectByName('cockpit-bus-mirrors')?.visible, tablet: scene.getObjectByName('cockpit-radio-tablet')?.visible,
      map: scene.getObjectByName('cockpit-navigation-phone')?.visible, targetRestored: renderer.getRenderTarget() === null };
  });
  if (Object.values(displays).some(value => !value)) throw new Error('Missing bus mirrors, tablet or navigation');
  await screenshot('bus-mirrors');
  await key('KeyE');
  if (!(await state()).foot || await page.evaluate(() => game.scene.getObjectByName('player-cockpit').visible)) throw new Error('Bus cabin stayed visible on foot');
  await key('KeyQ');
  if ((await state()).street?.id !== driven.street.id || !await page.evaluate(() => game.scene.getObjectByName('player-cockpit').visible)) throw new Error('Bus cabin was not restored after reboarding');
  await key('KeyE');
  const bike = await findTraffic(null, 'moto');
  await key('KeyE');
  if ((await state()).street?.model !== bike.model) throw new Error('Could not board the traffic motorcycle');

  // Keep the real physics and input enabled on the unobstructed stadium pitch.
  const stadium = [38.1528194, 13.3420112];
  await teleport(...stadium);
  await page.evaluate(([lat, lon]) => {
    game.placeAt(...game.proj(lat, lon), 0);
    game.vehicle.camState.mode = 0;
  }, stadium);
  async function pressControl(code, selector) {
    if (!touchControls) { await page.keyboard.down(code); return () => page.keyboard.up(code); }
    const pad = await page.waitForSelector(selector, { visible: true });
    const { x, y } = await pad.clickablePoint();
    const touch = await page.touchscreen.touchStart(x, y);
    return () => touch.end();
  }
  let releaseGas, releaseWheelie;
  try {
    await page.waitForFunction(isTouch => isTouch || (!!document.querySelector('.pd-wheelie-hint:not([hidden])') && document.querySelector('.pd-wheelie-hint').textContent.includes('W + X')), { timeout: 3000 }, touchControls);
    const launchLift = await page.evaluate(() => game.car.wheelie);
    releaseWheelie = await pressControl('KeyX', '.tc .p-wheelie');
    releaseGas = await pressControl('KeyW', '.tc .p-gas');
    await page.waitForFunction(() => game.car.wheelie > 0.6, { timeout: 4000 });
    const lift = await page.evaluate(() => ({ angle: game.car.wheelie, meshPitch: game.scene.getObjectByName('player-street-vehicle').rotation.x }));
    if (lift.angle <= launchLift + 0.3 || lift.meshPitch >= -0.58) throw new Error(`Traffic motorcycle did not visibly lift from launch: ${JSON.stringify(lift)}`);
    await screenshot('motorcycle-wheelie');
    await releaseWheelie(); releaseWheelie = null;
    await page.waitForFunction(() => game.car.wheelie < 0.13, { timeout: 4000 });
    return { bus: bus.model, interior, front, displays, bike: bike.model, controls: touchControls ? 'touch' : 'keyboard', launchLift, lift };
  } finally {
    await releaseWheelie?.();
    await releaseGas?.();
  }
}
async function verifyEndurance() {
  const areas = [[38.1157, 13.3612], [38.1092, 13.3655], [38.1315626, 13.3408256]];
  const reference = [38.2077898, 13.3266288];
  const cdp = await page.createCDPSession();
  await page.evaluate(() => {
    const { detachParked, disposeParked } = game.vehicle;
    const detached = new Set(), disposed = new Set();
    window.__endurance = { detached, disposed };
    game.vehicle.detachParked = pose => {
      const record = detachParked(pose);
      detached.add(record.id);
      return record;
    };
    game.vehicle.disposeParked = record => {
      disposeParked(record);
      disposed.add(record.id);
    };
  });
  async function sample(label) {
    await cdp.send('HeapProfiler.collectGarbage');
    const { usedSize, backingStorageSize } = await cdp.send('Runtime.getHeapUsage');
    const counts = await page.evaluate(() => {
      const { geometries, textures } = game.renderer.info.memory;
      const { tiles, cache } = game.world.stats();
      const { detached, disposed } = window.__endurance;
      return { geometries, textures, tiles, cache, detached: detached.size, disposed: disposed.size, abandoned: game.pedestrianState.abandoned.length };
    });
    return { label, heapMB: usedSize / 1048576, backingMB: Number.isFinite(backingStorageSize) ? backingStorageSize / 1048576 : null, ...counts };
  }
  async function goToReference() {
    await teleport(...reference);
    await page.evaluate(() => {
      const { x, z } = game.car, y = game.groundY(x, z);
      game.filmCam = camera => {
        camera.position.set(x, y + 3, z);
        camera.lookAt(x, y + 2, z - 100);
      };
    });
  }
  for (const area of areas) await teleport(...area);
  await goToReference();
  await sleep(6000);
  const samples = [await sample('warm reference')], ids = new Set();
  async function exitForSwap() {
    const pose = await page.evaluate(() => {
      const { x, z, th } = game.car;
      return { x, z, th };
    });
    for (const offset of [0, 3, -3, 7, -7, 11]) {
      if (offset) await page.evaluate(({ x, z, th, offset }) => {
        game.placeAt(x + Math.sin(th) * offset, z + Math.cos(th) * offset, th);
      }, { ...pose, offset });
      await key('KeyE');
      if ((await state()).foot) return;
    }
    const obstruction = await page.evaluate(() => {
      const { x, z, agl, wet, vx, vz, flying } = game.car;
      return { x, z, agl, wet, speed: Math.hypot(vx, vz), flying };
    });
    throw new Error(`Could not find room to exit before swap ${ids.size + 1}: ${JSON.stringify(obstruction)}`);
  }
  for (let round = 0; round < 3; round++) {
    await page.evaluate(() => { game.filmCam = null; });
    for (const area of areas) {
      await teleport(...area);
      for (let swap = 0; swap < 2; swap++) {
        await exitForSwap();
        const candidate = await findTraffic(null);
        await key('KeyE');
        const taken = (await state()).street;
        if (taken?.model !== candidate.model || taken?.color !== candidate.color || ids.has(taken.id)) throw new Error('Incorrect or repeated vehicle in endurance scenario');
        ids.add(taken.id);
      }
    }
    await goToReference();
    await sleep(3500);
    samples.push(await sample(`after ${ids.size} swaps`));
    console.log(JSON.stringify(samples.at(-1)));
  }
  if (samples.at(-1).disposed === 0 || samples.at(-1).abandoned > 12) throw new Error('Distant vehicle cap did not release records');
  // Let the remaining records expire using the unmodified gameplay clock.
  await page.waitForFunction(() => game.pedestrianState.abandoned.length === 0, { polling: 2000, timeout: 190000 });
  samples.push(await sample('after timed cleanup'));
  if (samples.at(-1).detached !== ids.size || samples.at(-1).disposed !== ids.size) throw new Error('Endurance scenario retained abandoned records');
  return samples;
}
async function verifyDrivenContact(id) {
  for (const side of [1, -1]) {
    const setup = await page.evaluate(({ id, side }) => {
      const parked = game.pedestrianState.abandoned.find(v => v.id === id);
      if (!parked) throw new Error('Parked obstacle missing');
      const { pose } = parked, { length } = game.vehicle.getDimensions();
      const nx = Math.cos(pose.th) * side, nz = -Math.sin(pose.th) * side;
      const edge = (parked.width + length) / 2, start = edge + 0.75;
      game.placeAt(pose.x + nx * start, pose.z + nz * start, Math.atan2(-nx, -nz));
      return { x: pose.x, z: pose.z, nx, nz, edge, start };
    }, { id, side });
    await page.keyboard.down('KeyW');
    await sleep(900);
    await page.keyboard.up('KeyW');
    const result = await page.evaluate(({ x, z, nx, nz, edge, start }) => {
      const distance = (game.car.x - x) * nx + (game.car.z - z) * nz;
      return { movement: start - distance, gap: distance - edge };
    }, setup);
    if (result.movement > 0.5 && result.gap >= -0.02 && result.gap < 0.20) return result;
  }
  throw new Error('The active vehicle did not stop against the abandoned vehicle');
}
async function verifyTrafficContact(id) {
  await page.waitForFunction(() => game.traffic.vehicles.some(v => !v.dead && !v.fly && !v.cop && v.route[0] && !v.route[0].br), { timeout: 15000 });
  return page.evaluate(async id => {
    const { resolveParkedContact } = await import('/src/vehicles/vehicle-contact.js');
    const parked = game.pedestrianState.abandoned.find(v => v.id === id);
    const p = parked.pose;
    const v = game.traffic.vehicles.find(v => !v.dead && !v.fly && !v.cop && v.route[0] && !v.route[0].br);
    if (!v) throw new Error('No ground traffic available for contact probe');
    const offset = (v.ty.W + parked.width) / 2 - 0.22;
    const x = p.x + Math.cos(p.th) * offset, z = p.z - Math.sin(p.th) * offset;
    Object.assign(v, { x, z, h: p.th, v: 0, acc: 0, ex: 0, ez: 0, rv: 0, stopT: 5 });
    const overlaps = () => resolveParkedContact({ x: v.x, z: v.z, th: v.h, vx: 0, vz: 0 }, v.ty.L, v.ty.W, parked, p.y);
    if (!overlaps()) throw new Error('Traffic contact probe did not start in overlap');
    const expires = performance.now() + 1500;
    while (overlaps() && performance.now() < expires) await new Promise(requestAnimationFrame);
    if (overlaps()) throw new Error('Traffic did not separate from the abandoned vehicle');
    return { model: v.ty.model, separation: Math.hypot(v.x - x, v.z - z) };
  }, id);
}
async function verifyCleanup(id) {
  const place = (range, looking) => page.evaluate(({ id, range, looking }) => {
    const record = window.__parkedAudit.get(id);
    if (!record?.root) throw new Error('Tracked vehicle was already removed');
    const p = record.pose;
    // Age just this record. The game's render, streaming and cleanup clocks
    // still run in real time.
    record.abandonedAt = performance.now() - 181000;
    const x = p.x + range, z = p.z;
    Object.assign(game.car, { x, z, deck: 0, vx: 0, vz: 0 });
    game.filmCam = camera => {
      camera.position.set(x, p.y + 3, z);
      camera.lookAt(looking ? p.x : x + range, p.y, z);
    };
  }, { id, range, looking });
  const remains = () => page.evaluate(id => game.pedestrianState.abandoned.some(v => v.id === id), id);
  await place(25, false);
  await sleep(2300);
  if (!await remains()) throw new Error('Abandoned vehicle despawned nearby');
  await place(220, true);
  await sleep(2300);
  if (!await remains()) throw new Error('Abandoned vehicle despawned in view');
  const meshes = await page.evaluate(id => {
    const v = window.__parkedAudit.get(id);
    window.__parkedDisposals = { count: 0, root: v.root };
    let expected = 0;
    v.root.traverse(node => {
      if (!node.isInstancedMesh) return;
      expected++;
      node.addEventListener('dispose', () => window.__parkedDisposals.count++);
    });
    return expected;
  }, id);
  if (!meshes) throw new Error('No instanced vehicle visual to audit');
  await place(220, false);
  await page.waitForFunction(id => !game.pedestrianState.abandoned.some(v => v.id === id), { timeout: 8000 }, id);
  const disposals = await page.evaluate(() => ({
    count: window.__parkedDisposals.count,
    detached: window.__parkedDisposals.root.parent === null,
  }));
  if (!disposals.detached || disposals.count !== meshes) throw new Error('Released vehicle still owns visual instances');
  return { id, keptNearby: true, keptInView: true, releasedOutOfView: true, disposedInstances: disposals.count };
}
async function returnTo(id) {
  for (const side of [0, 1, -1]) {
    await page.evaluate(({ id, side }) => {
      const v = game.pedestrianState.abandoned.find(x => x.id === id);
      if (!v) throw new Error('Abandoned vehicle missing');
      const p = v.pose, offset = side * (v.width * 0.5 + 0.8);
      game.car.x = !side && p.exit ? p.exit.x : p.x + Math.cos(p.th) * offset;
      game.car.z = !side && p.exit ? p.exit.z : p.z - Math.sin(p.th) * offset;
      game.car.deck = p.deck || 0;
      game.car.vx = game.car.vz = 0;
    }, { id, side });
    await sleep(350);
    const snapshot = await state();
    if (snapshot.target !== 'abandoned' || snapshot.targetInfo?.id !== id) continue;
    await key('KeyE');
    return state();
  }
  throw new Error(`No accessible approach to abandoned vehicle ${id}`);
}
try {
  await page.goto(`http://127.0.0.1:${port}/?debug&fixres${touchControls ? '&touch' : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction(() => window.game?.car && !document.getElementById('loading'), { timeout: 90000 });
  if (checkBusBike) {
    console.log(JSON.stringify({ result: await verifyBusBike(), errors }, null, 2));
    if (errors.length) process.exitCode = 1;
  } else if (checkEndurance) {
    const samples = await verifyEndurance();
    console.log(JSON.stringify({ samples, errors }, null, 2));
    if (errors.length) process.exitCode = 1;
  } else await verifyLifecycle();
} finally { await browser.close(); server.close(); }

async function verifyLifecycle() {
  if (checkCleanup) await page.evaluate(() => {
    const detach = game.vehicle.detachParked;
    window.__parkedAudit = new Map();
    game.vehicle.detachParked = pose => {
      const record = detach(pose);
      window.__parkedAudit.set(record.id, record);
      return record;
    };
  });
  await sleep(5000); await key('KeyE');
  if (!(await state()).foot) throw new Error('Could not exit first vehicle');
  const first = await findTraffic(null); await key('KeyE'); const firstDriven = await state();
  if (firstDriven.foot || firstDriven.street?.model !== first.model || firstDriven.street?.color !== first.color) throw new Error('First theft did not preserve model and color');
  if (checkContact) {
    const id = firstDriven.abandoned[0].id;
    const contact = await verifyDrivenContact(id);
    const trafficContact = await verifyTrafficContact(id);
    if (errors.length) throw new Error(`Page errors: ${errors.join('; ')}`);
    console.log(JSON.stringify({ contact, trafficContact, errors }, null, 2));
    process.exitCode = 0;
  } else {
  await key('KeyE'); if (!(await state()).foot) throw new Error('Could not exit first stolen vehicle');
  const second = await findTraffic(first.model); await key('KeyE'); const secondDriven = await state();
  if (secondDriven.foot || secondDriven.street?.model !== second.model || secondDriven.street?.color !== second.color) throw new Error('Second theft did not preserve model and color');
  await sleep(10000); const afterDelay = await state();
  if (afterDelay.street?.id !== secondDriven.street.id || afterDelay.street?.color !== second.color || afterDelay.street?.model !== second.model) throw new Error('Second vehicle changed over time');
  await key('KeyE'); if (!(await state()).foot) throw new Error('Could not leave second vehicle');
  const firstAgain = await returnTo(firstDriven.street.id);
  if (firstAgain.foot || firstAgain.street?.id !== firstDriven.street.id || firstAgain.street?.model !== first.model || firstAgain.street?.color !== first.color) throw new Error('First vehicle was not restored correctly');
  await key('KeyE'); if (!(await state()).foot) throw new Error('Could not leave recovered vehicle');
  const secondAgain = await returnTo(secondDriven.street.id);
  if (secondAgain.foot || secondAgain.street?.id !== secondDriven.street.id || secondAgain.street?.model !== second.model || secondAgain.street?.color !== second.color) throw new Error('Second vehicle was not restored correctly');
  await key('KeyE'); if (!(await state()).foot) throw new Error('Could not leave recovered second vehicle');
  const categories = {};
  for (const category of ['moto', 'bus']) {
    let candidate;
    if (category === 'bus') {
      const [x, z] = await page.evaluate(() => game.proj(38.1092, 13.3655));
      await page.evaluate(({ x, z }) => new Promise(resolve => game.world.teleport(x, z, () => {
        game.placeAt(x, z);
        resolve();
      })), { x, z });
    }
    candidate = await findTraffic(null, category);
    await page.waitForSelector('.pd-context.is-visible', { visible: true, timeout: 5000 });
    await key('KeyE'); const taken = await state();
    if (taken.foot || taken.street?.model !== candidate.model || taken.street?.color !== candidate.color) throw new Error(`${category} theft did not preserve model and color`);
    await key('KeyE'); const exited = await state();
    if (!exited.foot) throw new Error(`Could not leave ${category}`);
    await key('KeyQ'); const resumed = await state();
    if (resumed.foot || resumed.street?.id !== taken.street.id || resumed.street?.model !== candidate.model || resumed.street?.color !== candidate.color) throw new Error(`${category} did not survive exit and re-entry`);
    categories[category] = { model: candidate.model, color: candidate.color, id: taken.street.id };
    await key('KeyE'); if (!(await state()).foot) throw new Error(`Could not leave ${category} after re-entry`);
  }
  const cleanup = checkCleanup ? await verifyCleanup(firstDriven.street.id) : null;
  if (errors.length) throw new Error(`Page errors: ${errors.join('; ')}`);
  console.log(JSON.stringify({ first, second, firstId: firstDriven.street.id, secondId: secondDriven.street.id, afterDelay: afterDelay.street, firstAgain: firstAgain.street, secondAgain: secondAgain.street, categories, cleanup, errors }, null, 2));
  }
}
