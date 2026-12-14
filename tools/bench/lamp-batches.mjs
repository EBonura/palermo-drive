// tools/release/withbrowser.sh node tools/bench/lamp-batches.mjs <before> <after>
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';
const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: true, args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
async function sample(root) {
  const { server, port } = await startServer(resolve(root), '');
  const page = await browser.newPage();
  try {
    await page.setViewport({ width: 844, height: 390, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await page.goto(`http://127.0.0.1:${port}/?play&debug&help=0&cloud=off&p2p=off&time=22&weather=rain&at=17.5,0,0`);
    await page.waitForFunction(() => window.game?.dayNight && !document.querySelector('#loading:not(.gone)'), { timeout: 90000 });
    return await page.evaluate(() => {
      const { scene, dayNight } = game;
      // Isolate a repeatable set of sources from streamed tile order.
      let pole;
      scene.traverse(o => {
        delete o.userData.lampPts;
        if (['lamp_pole','lamp_wall','candelabra'].includes(o.userData.kind)) {
          if (!pole && o.isInstancedMesh && o.count >= 2) pole = o;
          delete o.userData.kind;
        }
      });
      if (!pole) throw Error('No instanced lamp fixture');
      const data = [], ids = [], versions = [];
      function refresh() {
        dispatchEvent(new Event('pd-lamps-changed'));
        dayNight.update(1.6);
        const halo = scene.children.find(o => o.isPoints && o.material.uniforms?.uAmt && o.geometry.attributes.aSize);
        const pools = scene.children.find(o => o.isInstancedMesh && o.renderOrder === 4 && o.material.polygonOffset);
        if (!halo && !pools) { data.push(null); return; }
        const g = halo.geometry, n = Math.min(g.drawRange.count, g.attributes.position.count);
        ids.push([halo.id, pools.id]);
        versions.push([g.attributes.position.version, pools.instanceMatrix.version]);
        const active = (a, count) => Array.from(a.array.subarray(0, count * a.itemSize));
        data.push([active(g.attributes.position, n), active(g.attributes.aCol, n), active(g.attributes.aSize, n),
          active(pools.instanceMatrix, pools.count), active(pools.instanceColor, pools.count)]);
      }
      refresh();
      const points = n => Float32Array.from({ length: 4*n }, (_, i) => [i*1.55, 2.1, 100-i*0.25, 7.2][i%4]);
      scene.userData.lampPts = points(3);
      pole.userData.kind = 'lamp_pole';
      pole.count = 2;
      const m = pole.matrix.clone().makeRotationY(1.2);
      pole.setMatrixAt(0, m.setPosition(32, 1, 9));
      pole.setMatrixAt(1, m.setPosition(36, 2, 5));
      pole.instanceMatrix.needsUpdate = true;
      refresh();
      refresh();
      pole.setMatrixAt(1, m.setPosition(14, 2, 17));
      pole.instanceMatrix.needsUpdate = true;
      refresh();
      pole.count = 1;
      refresh();
      pole.userData.kind = 'candelabra';
      refresh();
      scene.userData.lampPts = points(21);
      refresh();
      pole.userData.kind = 'lamp_wall';
      refresh();
      delete pole.userData.kind;
      refresh();
      delete scene.userData.lampPts;
      refresh();
      return { data, ids, versions };
    });
  } finally { await page.close(); server.close(); }
}
try {
  const a = await sample(process.argv[2]), b = await sample(process.argv[3]);
  assert.deepEqual(b.data, a.data);
  assert.equal(b.data[0], null);
  assert.equal(b.data.at(-1), null);
  assert.deepEqual(b.ids[0], b.ids[2]);
  assert.deepEqual(b.versions[0], b.versions[1]);
  assert.ok(b.versions[2][0] > b.versions[1][0]);
  console.log('Lamp positions, sizes, colours and pool matrices match across', b.data.length, 'refreshes. Unchanged input reused both buffers.');
} finally { await browser.close(); }
