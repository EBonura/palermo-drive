// tools/release/withbrowser.sh node tools/bench/litter-slopes.mjs <build> /tmp/litter-shots
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { tileLook } from '../perf/tile-drive.mjs';
import { startServer } from '../build/serve.mjs';
const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const { server, port } = await startServer(resolve(process.argv[2]), '');
const out = resolve(process.argv[3]);
mkdirSync(out, {recursive:true});
const browser = await puppeteer.launch({executablePath:process.env.PD_CHROME, headless:true, args:['--mute-audio','--use-angle=metal','--enable-gpu']});
const bounds = JSON.parse(readFileSync('world/manifest.json')).bbox;
try {
  for (const id of ['-8_-22','4_12']) {
    const page = await browser.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const tile = JSON.parse(readFileSync('world/tiles/'+id+'.json'));
    const [x,z,u,v] = tileLook(tile, bounds, id).line;
    await page.setViewport({ width:844, height:390, deviceScaleFactor:2, isMobile:true, hasTouch:true });
    await page.evaluateOnNewDocument(() => {
      let seed = 42;
      Math.random = () => ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296);
    });
    await page.goto(`http://127.0.0.1:${port}/?play&clean&keepgeo&debug&time=13&weather=clear&help=0&cloud=off&p2p=off&fixres&at=${x},${z},${Math.atan2(u-x, v-z)}`);
    await page.waitForFunction(() => window.game?.world && !document.querySelector('#loading:not(.gone)'), {timeout:90000});
    await new Promise(r => setTimeout(r, 3200));
    const stats = await page.evaluate(async id => {
      const mesh = game.scene.getObjectByName('wind-litter');
      const t = game.world.fullTiles().find(t => t.i+'_'+t.j === id);
      const grid = t.parts.terrain.geometry.attributes.position.array;
      const s = t.nearStep, n = 500 / s + 1;
      const yAt = (x,z) => {
        const i = (x - t.i*500)/s, j = (z - t.j*500)/s;
        const k = 3*(Math.floor(i)+Math.floor(j)*n)+1;
        const u = i-Math.floor(i), v = j-Math.floor(j);
        if (u+v <= 1) return grid[k]*(1-u-v) + grid[k+3]*u + grid[k+3*n]*v;
        return grid[k+3*n+3]*(u+v-1) + grid[k+3]*(1-v) + grid[k+3*n]*(1-u);
      };
      const m = mesh.instanceMatrix.array, prev = m.slice();
      await new Promise(r => setTimeout(r, 120));
      const centre = [], tips = [];
      for (let i=0; i<mesh.count*16; i+=16) {
        const x=m[i+12], z=m[i+14], y=m[i+13];
        if (Math.hypot(x-prev[i+12],y-prev[i+13],z-prev[i+14]) > .15 || y < 10) continue; // exclude gusts
        centre.push(y-yAt(x,z));
        for (const a of [-.5,.5]) for (const b of [-.5,.5])
          tips.push(Math.abs(y+a*m[i+1]+b*m[i+9] - yAt(x+a*m[i]+b*m[i+8],z+a*m[i+2]+b*m[i+10])));
      }
      const median = arr => arr.sort((a,b)=>a-b)[Math.floor(arr.length/2)];
      return {count:mesh.count,still:centre.length,centre:median(centre),medianCorner:median(tips),farCorners:tips.filter(x=>x>.1).length};
    },id);
    console.log(id, stats);
    await page.screenshot({path:resolve(out,id+'.jpg'),quality:92});
    await page.close();
    assert.deepEqual(errors, []);
    assert.equal(stats.count, 96);
    assert.ok(stats.still > 5);
    if (!process.argv.includes('--baseline')) {
      assert.ok(stats.centre > .01 && stats.centre < .04);
      assert.ok(stats.medianCorner < .04);
    }
  }
} finally { await browser.close(); server.close(); }
