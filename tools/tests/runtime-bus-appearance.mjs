import assert from 'node:assert/strict';
import path from 'node:path';
import puppeteer from '../build/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';
import { startServer } from '../build/serve.mjs';
import busData from '../../assets/traffic/bus-routes.json' with { type: 'json' };

const args = new Map(process.argv.slice(2).map(arg => arg.split('=')));
const root = args.get('--build') ?? 'dist';
const { server, port } = await startServer(path.resolve(root));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS,
  defaultViewport: { width: 1280, height: 720 } });
try {
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.evaluateOnNewDocument(() => {
    window.__busAtlas = [];
    const fillText = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (...args) {
      if (this.canvas.width === 1536 && this.canvas.height === 1376)
        window.__busAtlas.push({ text: args[0], width: this.measureText(args[0]).width * this.getTransform().a });
      return fillText.apply(this, args);
    };
  });
  await page.goto(`http://127.0.0.1:${port}/?play&debug&help=0&p2p=off&fixres&time=12&weather=clear&gfx=low&at=17.5,0,0`,
    { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.game && window.pdTraffic && !document.getElementById('loading'), { timeout: 90000 });
  const result = await page.evaluate(() => {
    const t = window.pdTraffic, scene = game.scene, meshes = Object.fromEntries(scene.children.filter(x => x.name.startsWith('traffic_')).map(x => [x.name, x]));
    const bus = meshes.traffic_bus, team = meshes.traffic_teamBus;
    const gb = meshes.traffic_bus_glass, gt = meshes.traffic_teamBus_glass;
    const sign = scene.children.filter(x => x.name === 'traffic_sign');
    const make = (name, x, id, color, wheelSpin = 0, wheelSteer = 0) => ({ id, name, ty: t.debug.TYPES[name], x, z: 0, h: 0, v: 0, rv: 0, roll: 0,
      route: [], col: bus.material.color.clone().set(color), row: 3, wheelSpin, wheelSteer });
    const b1 = make('bus', 10, 900001, '#e47724', 0.4, 0.2), b2 = make('bus', 20, 900002, '#356f9f', -0.75, -0.3), tb = make('teamBus', 30, 900003, '#ee6aa6');
    t.vehicles.push(b1, b2, tb);
    t.draw(null, null, true);
    const before = [bus.count, gb.count, team.count, gt.count];
    const shared = gb.instanceMatrix === bus.instanceMatrix && gt.instanceMatrix === team.instanceMatrix;
    const matrices = [10, 20].every(x => Array.from({ length: bus.count }, (_, i) => bus.instanceMatrix.array[i * 16 + 12]).includes(x)) &&
      Array.from({ length: team.count }, (_, i) => gt.instanceMatrix.array[i * 16 + 12]).includes(30);
    const signCounts = sign.some(s => s.instanceMatrix === bus.instanceMatrix && s.count === bus.count) &&
      sign.some(s => s.instanceMatrix === team.instanceMatrix && s.count === team.count);
    const slot = (mesh, x) => Array.from({ length: mesh.count }, (_, i) => i).find(i => Math.abs(mesh.instanceMatrix.array[i * 16 + 12] - x) < 0.001);
    const wheelSlots = [slot(bus, 10), slot(bus, 20)];
    const wheelState = { pivotSize: bus.geometry.attributes.wheelPivot.itemSize,
      spin: wheelSlots.map(i => bus.geometry.attributes.wheelSpin.array[i]),
      steer: wheelSlots.map(i => bus.geometry.attributes.wheelSteer.array[i]),
      colors: wheelSlots.map(i => Array.from(bus.instanceColor.array.slice(i * 3, i * 3 + 3), v => {
        const srgb = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055;
        return Math.round(srgb * 255).toString(16).padStart(2, '0');
      }).join('')) };
    const stolenBus = t.takeVehicle(b1), stolenTeam = t.takeVehicle(tb);
    window.__busCity = stolenBus;
    window.__busOrange = stolenBus;
    t.draw(null, null, true);
    const after = [bus.count, gb.count, team.count, gt.count];
    const extras = [stolenBus, stolenTeam].map((v, i) => ({ count: v.extras.length,
      glass: v.extras.some(p => p.geometry === [gb, gt][i].geometry && p.material === gb.material),
      sign: v.extras.some(p => p.row === (i ? window.__busAtlas.length - 1 : 3)) }));
    const takeover = [stolenBus, stolenTeam].map(v => {
      const ok = game.vehicle.takeStreetVehicle('lapa50', v);
      const root = scene.getObjectByName('player-street-vehicle');
      const body = root.children.find(child => child.isInstancedMesh && child.geometry.attributes.wheelSpin);
      const hasGlass = root.children.some(child => child.geometry === gb.geometry && child.material === gb.material) &&
        root.children.filter(child => child.name !== 'license-plates').length === 3;
      const hasPlates = !!root.getObjectByName('license-plates');
      const wheelPhase = [body.geometry.attributes.wheelSpin.array[0], body.geometry.attributes.wheelSteer.array[0]];
      const parked = game.vehicle.detachParked({ x: v.x, y: v.y, z: v.z, th: v.rot });
      const parkedGlass = parked.root.children.some(child => child.geometry === gb.geometry && child.material === gb.material);
      const attached = game.vehicle.attachParked(parked);
      const restored = scene.getObjectByName('player-street-vehicle');
      const restoredBody = restored.children.find(child => child.isInstancedMesh && child.geometry.attributes.wheelSpin);
      return { ok, hasGlass, hasPlates, parkedGlass, attached,
        restoredGlass: restored.children.some(child => child.geometry === gb.geometry && child.material === gb.material),
        wheelPhase, restoredWheelPhase: [restoredBody.geometry.attributes.wheelSpin.array[0], restoredBody.geometry.attributes.wheelSteer.array[0]] };
    });
    window.__busBlue = t.takeVehicle(b2); t.draw(null, null, true);
    game.vehicle.holdSim(true);
    const x = game.car.x, z = game.car.z, y = game.groundY(x, z);
    game.filmCam = camera => { camera.position.set(x - 10, y + 5, z + 16); camera.lookAt(x, y + 1.6, z); };
    return { before, after, shared, matrices, signCounts, extras, takeover, wheelState,
      material: { transparent: gb.material.transparent, depthWrite: gb.material.depthWrite, opacity: gb.material.opacity },
      maxTextureSize: game.renderer.capabilities.maxTextureSize, atlas: window.__busAtlas };
  });
  assert.ok(result.shared && result.matrices && result.signCounts);
  assert.equal(result.before[0], result.before[1]); assert.equal(result.before[2], result.before[3]);
  assert.equal(result.after[0], result.before[0] - 1); assert.equal(result.after[1], result.after[0]);
  assert.equal(result.after[2], result.before[2] - 1); assert.equal(result.after[3], result.after[2]);
  assert.ok(result.extras.every(e => e.count === 2 && e.glass && e.sign));
  assert.equal(result.wheelState.pivotSize, 4);
  assert.ok(result.wheelState.spin.every((v, i) => Math.abs(v - [0.4, -0.75][i]) < 1e-6));
  assert.ok(result.wheelState.steer.every((v, i) => Math.abs(v - [0.2, -0.3][i]) < 1e-6));
  assert.deepEqual(result.wheelState.colors, ['e47724', '356f9f']);
  assert.ok(result.takeover.every(v => v.ok && v.hasGlass && v.hasPlates && v.parkedGlass && v.attached && v.restoredGlass));
  const wheelPhases = [...result.takeover.map(v => v.wheelPhase), ...result.takeover.map(v => v.restoredWheelPhase)];
  for (const [i, actual] of wheelPhases.entries()) {
    const expected = i % 2 === 0 ? [0.4, 0.2] : [0, 0];
    assert.ok(actual.every((v, k) => Math.abs(v - expected[k]) < 1e-6), JSON.stringify({ actual, expected }));
  }
  assert.deepEqual(result.material, { transparent: true, depthWrite: false, opacity: 0.24 });
  const rows = [];
  for (const { ref, to } of busData.BUS_ROUTES) if (!rows.some(row => row.ref === ref && row.to === to)) rows.push({ ref, to });
  rows.push({ ref: '', to: 'ROSANERO' });
  assert.equal(rows.length, 129);
  assert.deepEqual(result.atlas.map(row => row.text), rows.map(({ ref, to }) => (ref + ' ' + to).trim().toUpperCase()));
  assert.ok(result.atlas.every(row => row.width <= 496.01));
  assert.ok(result.atlas.at(-1).width > 250);
  assert.ok(result.maxTextureSize >= 2048);
  await new Promise(resolve => setTimeout(resolve, 1200));
  if (args.has('--screenshot')) await page.screenshot({ path: args.get('--screenshot') });
  if (args.has('--front-screenshot')) {
    await page.evaluate(() => { const x = game.car.x, z = game.car.z, y = game.groundY(x, z);
      game.filmCam = camera => { camera.position.set(x + 1, y + 2.7, z + 10); camera.lookAt(x, y + 1.8, z); }; });
    await new Promise(resolve => setTimeout(resolve, 500));
    await page.screenshot({ path: args.get('--front-screenshot') });
  }
  if (args.has('--city-screenshot')) {
    await page.evaluate(() => { game.vehicle.takeStreetVehicle('lapa50', window.__busCity);
      const x = game.car.x, z = game.car.z, y = game.groundY(x, z);
      game.filmCam = camera => { camera.position.set(x - 9, y + 4, z + 13); camera.lookAt(x, y + 1.6, z); }; });
    await new Promise(resolve => setTimeout(resolve, 500));
    await page.screenshot({ path: args.get('--city-screenshot') });
  }
  if (args.has('--side-screenshot')) {
    await page.evaluate(() => { const x = game.car.x, z = game.car.z, y = game.groundY(x, z);
      game.filmCam = camera => { camera.position.set(x - 8, y + 2.1, z); camera.lookAt(x, y + 1.65, z); }; });
    await new Promise(resolve => setTimeout(resolve, 500));
    await page.screenshot({ path: args.get('--side-screenshot') });
  }
  for (const [option, dataName, color] of [
    ['--orange-screenshot', '__busOrange', '#e47724'],
    ['--blue-screenshot', '__busBlue', '#356f9f'],
    ['--black-screenshot', '__busBlue', '#25272b'],
  ]) if (args.has(option)) {
    await page.evaluate(({ dataName, color }) => {
      const data = window[dataName]; data.color.set(color); game.vehicle.takeStreetVehicle('lapa50', data);
      const x = game.car.x, z = game.car.z, y = game.groundY(x, z);
      game.filmCam = camera => { camera.position.set(x - 7, y + 1.8, z); camera.lookAt(x, y + 1.45, z); };
    }, { dataName, color });
    await new Promise(resolve => setTimeout(resolve, 350));
    await page.screenshot({ path: args.get(option) });
  }
  if (args.has('--left-screenshot')) {
    await page.evaluate(() => { const x = game.car.x, z = game.car.z, y = game.groundY(x, z);
      game.filmCam = camera => { camera.position.set(x + 8, y + 2, z); camera.lookAt(x, y + 1.55, z); }; });
    await new Promise(resolve => setTimeout(resolve, 350));
    await page.screenshot({ path: args.get('--left-screenshot') });
  }
  if (args.has('--rear-screenshot')) {
    await page.evaluate(() => { const x = game.car.x, z = game.car.z, y = game.groundY(x, z);
      game.filmCam = camera => { camera.position.set(x, y + 2, z - 8); camera.lookAt(x, y + 1.6, z); }; });
    await new Promise(resolve => setTimeout(resolve, 350));
    await page.screenshot({ path: args.get('--rear-screenshot') });
  }
  if (args.has('--door-screenshot')) {
    await page.evaluate(() => { const x = game.car.x, z = game.car.z, y = game.groundY(x, z);
      game.filmCam = camera => { camera.position.set(x - 3.1, y + 1.55, z + 0.05); camera.lookAt(x, y + 1.55, z + 0.05); }; });
    await new Promise(resolve => setTimeout(resolve, 350));
    await page.screenshot({ path: args.get('--door-screenshot') });
  }
  if (args.has('--night-screenshot')) {
    await page.evaluate(() => game.dayNight.jumpTo(23.5));
    await new Promise(resolve => setTimeout(resolve, 1800));
    await page.screenshot({ path: args.get('--night-screenshot') });
  }
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ ...result, atlas: `${result.atlas.length} rows, 1536x1376` }));
} finally { await browser.close(); server.close(); }
