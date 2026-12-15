// node tools/tests/pole-setback.mjs [local-build via tools/release/withbrowser.sh]
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';

const three = new URL('../build/node_modules/three/build/three.module.js', import.meta.url);
registerHooks({ resolve(specifier, context, next) { return next(specifier === 'three' ? three.href : specifier, context); } });
globalThis.window = { PALERMO_DATA: { bounds: [-15000, -15000, 15000, 15000] } };
globalThis.document = { getElementById: () => null };
const { carriageway } = await import('../../src/props/tree-road.js');
const { poleSetback } = await import('../../src/props/wire-runs.js');
const tile = JSON.parse(readFileSync(new URL('../../world/tiles/-9_9.json', import.meta.url)));
const cw = carriageway(tile.streets.asphalt, [], tile.streets.aoi);
// Via Cavallacci. The original 0.5 m raster accepted a pole located
// six millimetres from a curved kerb. Reconstruct its road normal.
const x = -4147.606225096139, z = 4550.329999199866;
const len = Math.hypot(2.5, 5.4), nx = 5.4 / len, nz = -2.5 / len;
assert(!cw.near(x, z, .005) && cw.near(x, z, .007));
const shift = poleSetback(cw, x, z, nx, nz);
assert.equal(shift, .6);
const px = x + nx * shift, pz = z + nz * shift;
assert(!cw.near(px, pz, .4));
assert.equal(poleSetback(cw, px, pz, nx, nz), 0);
const edge = carriageway([], [[[[0, -2, 3, -2, 3, 2, 0, 2]]]], [-500, -500, 0, 0]);
assert.equal(poleSetback(edge, -.21, -1, -1, 0), .6);
assert.equal(poleSetback(edge, -.21, -1, 1, 0), null);
assert.equal(poleSetback(edge, .5, -1, -1, 0), 1.2);
console.log('Via Cavallacci', { px, pz, shift });

if (process.argv[2]) {
  const { createRequire } = await import('node:module');
  const { resolve } = await import('node:path');
  const { startServer } = await import('../build/serve.mjs');
  const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
  const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: true,
    args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
  const { server, port } = await startServer(resolve(process.argv[2]), '');
  try {
    const page = await browser.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error' && /shader|WebGL|\[world\] task/i.test(m.text())) errors.push(m.text()); });
    await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await page.goto('http://127.0.0.1:' + port + '/?play&clean&fixres&debug&time=13&weather=clear&help=0&cloud=off&p2p=off&at=-4150.15,4544.0,0.15');
    await page.waitForFunction(() => window.__props && !document.querySelector('#loading:not(.gone)') &&
      [...__props.jobs.values()].some(j => j.t.i === -9 && j.t.j === 9 && j.phase === 3), { timeout: 60000 });
    const data = await page.evaluate(() => {
      const job = [...__props.jobs.values()].find(j => j.t.i === -9 && j.t.j === 9);
      const poles = job.colls.filter(c => c.model === 'utility_pole');
      const pole = poles.find(c => Math.hypot(c.x + 4147, c.z - 4550) < 2);
      if (!pole) throw Error('Missing corner pole');
      const wire = job.group.getObjectByName('prop_wires').geometry.attributes.position;
      let distance = Infinity;
      for (let i = 0; i < wire.count; i++) distance = Math.min(distance, Math.hypot(
        wire.getX(i) - pole.x, wire.getY(i) - pole.y - 8.95, wire.getZ(i) - pole.z));
      return { poles: poles.map(c => [c.x, c.z]), distance,
        visible: [...pole.im.instanceMatrix.array.slice(pole.i * 16 + 12, pole.i * 16 + 15)] };
    });
    if (process.argv[3]) {
      await new Promise(r => setTimeout(r, 1500));
      await page.screenshot({ path: resolve(process.argv[3]), quality: 96 });
    }
    console.log({ visible: data.visible, count: data.poles.length, wireDistance: data.distance });
    assert.deepEqual(errors, []);
    assert(Math.hypot(data.visible[0] - px, data.visible[2] - pz) < .002);
    assert(data.distance < .026, 'wire detached');
    for (const [a, b] of data.poles) assert(!cw.near(a, b, .319), 'pole on road at ' + [a, b]);
  } finally { await browser.close(); server.close(); }
}
