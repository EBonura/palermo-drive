// tools/release/withbrowser.sh node tools/tests/rave-stops.mjs
// Exercise the scene builders directly. The kiosk shell, audio and NPC system
// are stubbed, keeping the checks independent of route data and sound output.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import path from 'node:path';
import { CHROME } from '../build/browser.mjs';

const req = createRequire(new URL('../build/package.json', import.meta.url));
const code = req('esbuild').buildSync({
  stdin: { contents: `
    export * as T from 'three';
    export { createFriendStops } from './src/events/friend-stops.js';
    export { createRave } from './src/events/rave.js';
    export { proj } from './src/core/core.js';
    export * from './src/events/rave-ground.js';
  `, resolveDir: process.cwd() },
  nodePaths: [path.resolve('tools/build/node_modules')], bundle: true, write: false, format: 'iife', globalName: 'study',
  define: { 'import.meta.url': '"http://localhost/src/core/asset-url.js"' },
}).outputFiles[0].text;

const browser = await req('puppeteer-core').launch({ executablePath: CHROME, headless: true });
try {
  const p = await browser.newPage();
  await p.evaluate(() => {
    window.PALERMO_DATA = { bounds: [-10000, -10000, 10000, 10000] };
    window.AudioContext = window.webkitAudioContext = undefined;
  });
  await p.addScriptTag({ content: code });
  const metrics = await p.evaluate(() => {
    const { T, createFriendStops, createRave, proj, FLOOR, TRACK, raveGround, raveSurf } = study;
    let night = false, seq = 0, speed = 10, treats = 0, blessings = 0;
    const scene = new T.Scene(), camera = new T.PerspectiveCamera();
    const car = { x: 1e6, z: 1e6, nos: 0, nosMax: 1 }, game = { time: { hour: 12, night: 0 }, settings: { musicVolume: 0 } };
    const noop = () => {}, walls = [], walls2d = { addSeg(s) { walls.push(s); } }, actors = new Set();
    const pedestrians = {
      spawnScripted() { actors.add(++seq); return seq; },
      attachTo: noop, face: noop, remove(i) { actors.delete(i); },
    };
    const std = (c, roughness = .85, o) => new T.MeshStandardMaterial({ color: c, roughness, ...o });
    const ring = () => ({ set: noop, show: noop, u: { uAlpha: { value: 1 } } });
    const buildKiosk = (o, x, z) => ({
      g: new T.Group(), x, z, wl: (a, b) => [x + a, z + b], sx: x + 6, sz: z, vx0: 1, vz0: 0,
      cid: -1, mkSeller: () => pedestrians.spawnScripted(), ring: ring(),
      parts: { shutter: new T.Mesh(new T.BoxGeometry(.12, 1.5, 3.3), std('#7d8286')), lamp: {} },
    });
    const measure = groups => {
      let triangles = 0, draws = 0, pixels = 0;
      const textures = new Set();
      for (const group of groups) group.traverse(m => {
        if (!m.isMesh && !m.isSprite) return;
        const g = m.geometry;
        draws++; triangles += (g.index?.count || g.attributes.position.count) / 3 * (m.count ?? 1);
        const map = m.material.map;
        if (map && !textures.has(map)) { textures.add(map); pixels += map.image.width * map.image.height; }
        if (m.isMesh && !g.attributes.position.array.every(Number.isFinite)) throw Error('invalid vertex');
      });
      return { triangles, draws, pixels };
    };
    const rave = createRave({ camera, scene, car, game, pedestrians, walls2d,
      groundY: (x, z) => raveGround(x, z, FLOOR.y), isNight: () => night });
    const step = (dist, dt = .45) => {
      camera.position.set(FLOOR.x - dist, FLOOR.y + 2, FLOOR.z);
      rave.update(dt);
    };
    step(30);
    const floor = scene.getObjectByName('RaveFloor');
    if (!floor || rave.built || raveSurf(FLOOR.x, FLOOR.z) !== 0 ||
        raveSurf(TRACK.x0, TRACK.z0) !== 1 || raveGround(FLOOR.x, FLOOR.z, 0) !== FLOOR.y) throw Error('ground');
    night = true; step(30);
    if (walls.length !== 4 || walls.some(s => s[0] !== s.o[0]) || rave.crowdSize !== 13) throw Error('stage');
    const venue = measure([floor, rave.built.g]), beams = rave.built.beams;
    let released = 0;
    beams.addEventListener('dispose', () => released++);
    const poses = beams.instanceMatrix.array.slice();
    rave.setPowered(true);
    step(30); step(30);
    if (poses.every((v, i) => v === beams.instanceMatrix.array[i]) || rave.crowdSize !== 23 || actors.size !== 23) throw Error('beat/crowd');
    step(800);
    if (rave.built || scene.getObjectByName('RaveFloor') || actors.size || released !== 1 ||
        walls.some(s => s[0] === s.o[0])) throw Error('rave cleanup');
    night = false; step(30);
    if (rave.powered()) throw Error('day reset');

    const stops = createFriendStops({
      env: { proj }, car, game, scene, pedestrians, walls2d, groundAt: () => 0, std, glowTex: null, busy: () => false,
      speed: () => speed, makeBeacon: ring, addMarker: () => ({}), dropMarker: noop, say: noop, buildKiosk,
      hud: { set: noop }, T: a => a, toast: noop, burst: noop, nitroTreat: v => { v.cd = 50; treats++; },
    });
    for (const s of stops.stops) { car.x = s.x; car.z = s.z; stops.update(.05); }
    const byKind = kind => stops.stops.filter(s => s.kind === kind);
    const sites = measure(stops.stops.filter(s => s.kind !== 'cornetto').map(s => s.g));
    const branches = byKind('manci');
    if (branches.length!==7 || !branches.every(s=>s.g && s.ring && s.marker && s.wallEdges?.length===4))
      throw Error('Incomplete Manci branch');
    const m = byKind('manci').find(s => s.label === 'manci:malaspina');
    if (!m?.built || !m.marker) throw Error('Missing Malaspina counter or marker');
    speed = 0; car.x = m.sx; car.z = m.sz;
    // A branch counts one visit an approach (pd-food opens its shop) and has no cooldown: driving off and back counts again. It gives no nitro treat.
    let visits = 0; addEventListener('pd-food', e => { if (e.detail.kind === 'manci' && e.detail.id === m.label) visits++; });
    stops.update(.05); stops.update(.05);
    if (visits !== 1) throw Error('Manci visit counted ' + visits + ' times');
    car.x = m.sx + 7; stops.update(.05); car.x = m.sx; stops.update(.05); stops.update(.05);
    if (visits !== 2 || treats) throw Error('Manci second approach');
    const shrine = byKind('shrine')[0];
    car.x = shrine.sx; car.z = shrine.sz;
    addEventListener('pd-blessed', () => blessings++);
    stops.update(2.5);
    if (blessings !== 1) throw Error('prayer');
    for (const out of [true, false]) {
      dispatchEvent(new CustomEvent('pd-festino', { detail: out })); stops.update(.02);
      if (byKind('carro')[0].g.visible === out) throw Error('procession');
    }
    for (const hour of [0, 12]) {
      game.time.hour = hour;
      stops.update(1.1);
      for (const s of byKind('cornetto')) {
        if (!s.k.parts.shutter.material.map || s.k.parts.shutter.visible !== (hour === 12) ||
            s.queue.length !== (hour === 12 ? 0 : 4)) throw Error('kiosk');
      }
    }
    // The cornetto is the stop with a cooldown: one treat however long the lapa waits there.
    game.time.hour = 0; stops.update(1.1);
    const kiosk = byKind('cornetto')[0]; car.x = kiosk.sx; car.z = kiosk.sz; treats = 0;
    stops.update(.05); stops.update(.05); stops.update(.05);
    if (treats !== 1) throw Error('cornetto cooldown: ' + treats + ' treats');
    return { venue, sites };
  });
  console.log(metrics);
  assert.ok(metrics.venue.draws <= 8 && metrics.venue.triangles < 1000);
  assert.ok(metrics.sites.draws <= 62 && metrics.sites.triangles < 11000 && metrics.sites.pixels < 190000);
} finally {
  await browser.close();
}
