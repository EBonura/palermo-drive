// tools/release/withbrowser.sh node tools/build/tour-shops-smoke.mjs
// Check the four Tour della Morte stalls and mission outcomes in one headless browser.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { CHROME, GPU_ARGS } from './browser.mjs';
import { startServer } from './serve.mjs';

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS });
const { server, port } = await startServer(fileURLToPath(new URL('../../', import.meta.url)), '');
try {
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/tools/build/serve.mjs`);
  await page.setContent(`<link rel="icon" href="data:,"><script type="importmap">{"imports":{
    "three":"/tools/build/node_modules/three/build/three.module.js",
    "three/addons/":"/tools/build/node_modules/three/examples/jsm/"
  }}</script>`);
  const result = await page.evaluate(async () => {
    window.PALERMO_DATA = { bounds: [-10000, -10000, 10000, 10000] };
    const T = await import('three'), { default: setup } = await import('/src/jobs/job-tour.js');
    const scene = new T.Scene(), car = {}, kinds = {}, sellers = [], walls = [], fares = [];
    const noop = () => {};
    setup({
      scene, car, world: {}, kinds, slots: [], params: new URLSearchParams(), groundAt: () => 0,
      pedestrians: { spawnScripted(...v) { sellers.push(v); return -1; } },
      walls2d: { addSeg: seg => walls.push(seg) }, addMarker: () => ({}), dropMarker: noop,
      makeBeacon: () => ({ set: noop, show: noop }), calls: { hideBeacon: noop }, guide: { to: noop, off: noop },
      hud: { toast: noop, set: noop, result: noop, burst: noop }, T: a => a, eur: String,
      say: noop, aim: noop, setPhase: noop, boostRow: () => '', speed: () => 0, addFare: v => fares.push(v),
    });
    const tour = kinds.tour, maps = new Set(), materials = new Set();
    let bytes = 0, tris = 0;
    for (const { x, z } of Object.values(tour.places)) {
      Object.assign(car, { x, z }); tour.tick(.05, false);
    }
    for (const s of Object.values(tour.places)) {
      if (s.g.children.length !== 2) throw Error('stall draw count');
      for (const m of s.g.children) {
        const g = m.geometry;
        tris += g.index.count / 3;
        bytes += Object.values(g.attributes).reduce((n, a) => n + a.array.byteLength, g.index.array.byteLength);
        if (!g.attributes.uv.array.every(v => v >= 0 && v <= 1)) throw Error('bad atlas UV');
        maps.add(m.material.map); materials.add(m.material);
      }
    }
    for (const map of maps) {
      const before = map.image.toDataURL(); map.onUpdate(); map.dispose();
      if (map.image.toDataURL() !== before) throw Error('context restore lost stall lettering');
    }
    tour.start();
    for (const id of ['kiosk', 'friggi', 'gelato']) {
      const s = tour.places[id];
      Object.assign(car, { x: s.sx, z: s.sz });
      for (let j = 0; j < 23; j++) tour.update(.1);
    }
    if (!tour.R.ok || fares.length !== 1 || fares[0] <= 0) throw Error('win or reward');
    tour.stop(); tour.start(); tour.update(tour.R.limit + 1);
    if (tour.R.ok || tour.R.phase !== 'done' || fares.length !== 1) throw Error('timeout');
    return { maps: maps.size, materials: materials.size, sellers: sellers.length, walls: walls.length, tris, bytes };
  });
  console.log(result);
  assert.deepEqual(errors, []);
  assert.ok(result.walls === 16 && result.sellers === 4 && result.maps === 1 && result.materials === 2);
  assert.ok(result.tris < 2200 && result.bytes < 130000);
} finally {
  await browser.close();
  server.close();
}
