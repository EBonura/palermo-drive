// tools/release/withbrowser.sh node tools/tests/monreale-street.mjs dist [capture.jpg]
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { startServer } from '../build/serve.mjs';
import { repairedPaving } from '../../src/roads/monreale-paving.js';

assert.equal(repairedPaving(-6000, 3500), null);
const paving = repairedPaving(-6500,3500);
assert.equal(paving.length, 5);
const puppeteer = createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const {server,port} = await startServer(resolve(process.argv[2]));
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: true,
  args: ['--mute-audio','--use-angle=metal','--enable-gpu'] });
try {
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.setViewport({ width:1152, height:648, isMobile:true, hasTouch:true });
  await page.evaluateOnNewDocument(() => {
    let seed = 42;
    Math.random = () => ((seed = Math.imul(seed,1664525) + 1013904223 >>> 0) / 4294967296);
  });
  await page.goto('http://127.0.0.1:'+port+'/?play&keepgeo&clean&fixres&debug&time=13&weather=clear&help=0&cloud=off&p2p=off&at=-6274,3825,1.81');
  await page.waitForFunction(() => window.game?.world && !document.querySelector('#loading:not(.gone)'),{timeout:90000});
  await page.evaluate(() => {
    game.filmCam = c => {
      c.position.set(-6276,game.groundY(-6276,3826)+3.4,3826);
      c.lookAt(-6294,game.groundY(-6294,3830)+.8,3830);
    };
  });
  await new Promise(r => setTimeout(r,2800));
  const result = await page.evaluate(patches => {
    function inside(p,x,z) {
      let hit = false;
      for (let i=0,j=p.length-2; i<p.length; j=i,i+=2) {
        const a=p[i], b=p[i+1], c=p[j], d=p[j+1];
        if ((b>z)!==(d>z) && x<a+(c-a)*(z-b)/(d-b)) hit=!hit;
      }
      return hit;
    }
    const collisions = [], kept = {}, samples = [[-6282.1,3827.4],[-6287.53,3830.02],[-6310,3834.12]];
    game.scene.traverse(m => {
      const g = m.geometry;
      if (m.name==='street_paving' && samples.length) {
        const pos = g.attributes.position.array, ix = g.index?.array;
        for (let t = 0; t < (ix?.length ?? pos.length/3) && samples.length; t+=3) {
          const a = (ix?.[t] ?? t)*3, b = (ix?.[t+1] ?? t+1)*3, c = (ix?.[t+2] ?? t+2)*3;
          if (Math.abs(pos[a]+6300)>100 || Math.abs(pos[a+2]-3830)>100) continue;
          const triangle = [pos[a],pos[a+2],pos[b],pos[b+2],pos[c],pos[c+2]];
          for (let i=samples.length-1; i>=0; i--) if (inside(triangle,...samples[i])) samples.splice(i,1);
        }
      }
      if (!/^prop_(spr|shrub|macchia|rubble)/.test(m.name)) return;
      const data = g.attributes.plant?.array || m.instanceMatrix?.array;
      if (!data) return;
      const stride = g.attributes.plant ? 4 : 16;
      for (let i=stride===4 ? 0 : 12; i<data.length; i+=stride) {
        const x=data[i], z=data[i+2];
        if (x > -6160 || x < -6415 || z < 3710 || z > 3870) continue;
        if (patches.some(([ring,...holes])=>inside(ring,x,z) && !holes.some(h=>inside(h,x,z))))
          collisions.push([m.name,x,z]);
        if (x < -6250 && x > -6410 && Math.abs(z-(3827.4+(-6282-x)*.24)) < 7)
          kept[m.name]=(kept[m.name]||0)+1;
      }
    });
    return {collisions,kept,missing:samples};
  }, paving);
  if (process.argv[3]) await page.screenshot({path:process.argv[3], ...(/\.jpe?g$/i.test(process.argv[3]) ? {quality:95} : {})});
  console.log(result);
  assert.deepEqual(errors,[]);
  assert.deepEqual(result.missing,[]);
  assert.deepEqual(result.collisions,[]);
  assert.ok(result.kept.prop_spr>0, 'Adjacent vegetation remains');
} finally { await browser.close(); server.close(); }
