// tools/release/withbrowser.sh node tools/bench/lamp-grades.mjs <before> <after> /tmp/lamp-grades
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';

const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const out = resolve(process.argv[4]);
mkdirSync(out, {recursive:true});
const browser = await puppeteer.launch({ executablePath:process.env.PD_CHROME, headless:true, args:['--mute-audio','--use-angle=metal','--enable-gpu'] });
const shots = {
  downhill: [-5923,1398.69,1.8103],
  steep: [-5885,1389.88,1.7666],
  uphill: [-5689,1331.65,-1.194]
};
async function measure(root, label, site, spot) {
  const { server, port } = await startServer(resolve(root), '');
  const page = await browser.newPage(), errors = [];
  try {
    page.on('pageerror', e => errors.push(e.message));
    await page.setViewport({ width:844, height:390, deviceScaleFactor:2, isMobile:true, hasTouch:true });
    await page.evaluateOnNewDocument(() => {
      let seed = 42;
      Math.random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
    });
    await page.goto(`http://127.0.0.1:${port}/?play&clean&fixres&debug&help=0&cloud=off&p2p=off&time=22&weather=clear&at=${spot}`);
    await page.waitForFunction(() => window.game?.dayNight && !document.querySelector('#loading:not(.gone)'), {timeout:90000});
    await new Promise(r => setTimeout(r, 4000));
    await page.screenshot({path:resolve(out,site+'-'+label+'.jpg'), quality:92});
    const result = await page.evaluate(() => {
      const { scene, dayNight, car } = game;
      const poles = [];
      scene.traverse(o => { if (o.isInstancedMesh && o.userData.kind === 'lamp_pole') poles.push(o); });
      const refresh = force => {
        if (force) for (const o of poles) o.instanceMatrix.needsUpdate = true;
        dispatchEvent(new Event('pd-lamps-changed'));
        dayNight.update(1.6);
      };
      refresh(true);
      const pools = scene.children.find(o => o.isInstancedMesh && o.renderOrder === 4 && o.material.polygonOffset);
      const version = pools.instanceMatrix.version;
      refresh(false);
      if (version !== pools.instanceMatrix.version) throw Error('Redundant lamp upload');
      const a = pools.instanceMatrix.array, grades = [];
      for (let j=0; j<pools.count; j++) {
        const k = 16*j;
        if (Math.hypot(a[k+12]-car.x, a[k+14]-car.z) < 12)
          grades.push(Math.hypot(a[k+1]/a[k], a[k+9]/a[k]));
      }
      const bench = force => {
        const ms = [];
        for (let j=0; j<13; j++) {
          const t = performance.now();
          for (let i=0; i<25; i++) refresh(force);
          if (j>=4) ms.push((performance.now()-t)/25);
        }
        return ms.sort((a,b)=>a-b)[4];
      };
      return { count:pools.count, tris:pools.geometry.index.count/3, grades, cached:bench(false), forced:bench(true) };
    });
    assert.deepEqual(errors, []);
    return result;
  } finally { await page.close(); server.close(); }
}
try {
  for (const [site,spot] of Object.entries(shots)) {
    const before = await measure(process.argv[2], 'before', site, spot);
    const after = await measure(process.argv[3], 'after', site, spot);
    console.log({ site, before, after });
    assert.equal(after.tris, 2);
    assert.ok(before.grades.every(g => g === 0));
    assert.ok(after.grades.filter(g => g > .035 && g < .3).length >= 2);
  }
} finally { await browser.close(); }
