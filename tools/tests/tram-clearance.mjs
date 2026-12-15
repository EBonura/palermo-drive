// node tools/tests/tram-clearance.mjs
// tools/release/withbrowser.sh node tools/tests/tram-clearance.mjs <build>
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tramClearance } from '../../src/props/tram-clearance.js';
import { startServer } from '../build/serve.mjs';

const area = { x0: 4000, x1: 4500, z0: 2500, z1: 3000 };
const tram = [];
for (let i = 7; i <= 9; i++) for (let j = 4; j <= 6; j++) {
  const tile = JSON.parse(readFileSync(`world/tiles/${i}_${j}.json`));
  for (const r of tile.tram?.r || []) tram.push(r.p);
}
const blocked = tramClearance({ ...area, tram });
assert.equal(tramClearance(area), null);
assert.ok(blocked(4172.55, 2946.35, 1.5 + 2.82/2), 'prickly pear on Line 1');
assert.ok(blocked(4174.35, 2952.34, 1.5 + 2.01/2), 'card extending into bed');
assert.ok(!blocked(4177.34, 2946.61, 1.5 + .56/2), 'small plant on verge');
const seam = tramClearance({ ...area, tram: [[3999, 2800, 3999, 2850]] });
assert.ok(seam(4000, 2845));
assert.ok(!seam(4000, 2854));

// Compare the spatial index with the original full scan for shrubs, trunks,
// lamps and bins, including bends, segment ends and the tile boundary.
function distance(x, z) {
  let best = Infinity;
  for (const p of tram) for (let i = 0; i + 3 < p.length; i += 2) {
    const dx = p[i+2]-p[i], dz = p[i+3]-p[i+1], u = x-p[i], v = z-p[i+1];
    const t = Math.max(0, Math.min(1, (u*dx + v*dz)/(dx*dx + dz*dz || 1)));
    best = Math.min(best, Math.hypot(u-t*dx, v-t*dz));
  }
  return best;
}
for (let x = 4000; x < 4500; x += 3.5) for (let z = 2500; z < 3000; z += 4.5) {
  const d = distance(x,z);
  for (const radius of [1.55, 2.4, 4.8]) assert.equal(blocked(x,z,radius), d < radius);
}
console.log('Tram clearance matches the unindexed scan');

if (process.argv[2]) {
  const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
  const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: true,
    args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
  const srv = await startServer(process.argv[2]);
  try {
    const page = await browser.newPage(), errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error' && /shader|WebGL|\[world\] task/i.test(m.text())) errors.push(m.text()); });
    await page.setViewport({ width: 844, height: 390, isMobile: true, hasTouch: true });
    await page.goto(`http://127.0.0.1:${srv.port}/?play&debug&clean&time=13&fixres&weather=clear&help=0&cloud=off&p2p=off&at=4195,2935,-.49`);
    await page.waitForFunction(() => window.__props?.jobs.get(208205)?.phase === 3, {timeout: 60000});
    const cards = await page.evaluate(() => {
      const result = [];
      for (const m of __props.jobs.get(208205).inst.meshes) {
        if (m.name !== 'prop_spr') continue;
        const a = m.geometry.attributes.plant;
        for (let i = 0; i < a.count; i++) result.push([a.getX(i), a.getZ(i), a.getW(i)]);
      }
      return result;
    });
    let verge = 0;
    for (const [x,z,width] of cards) {
      const d = distance(x,z);
      // Float32 instance storage rounds world coordinates by < 1 mm here.
      assert.ok(d + .001 >= 1.5 + width/2, `plant on track at ${x},${z}`);
      if (d < 6) verge++;
    }
    console.log({ cards: cards.length, verge });
    assert.ok(verge > 500, 'keep the vegetated verge at Roccella');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); srv.server.close(); }
}
