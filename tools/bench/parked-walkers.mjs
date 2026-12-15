// tools/release/withbrowser.sh node tools/bench/parked-walkers.mjs <local build> [--observe]
// Natural street drives plus a forced late-streaming case on an already
// walkable part of a parked car. Also clear and restore a fight ring
// synchronously on this test page, verifying both invalidations.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { tileDrive } from '../perf/tile-drive.mjs';
import { PAGE_DRIVER } from '../perf/drives.mjs';
import { startServer } from '../build/serve.mjs';

const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const world = file => JSON.parse(readFileSync(new URL('../../world/' + file + '.json', import.meta.url)));
const browser = await puppeteer.launch({ executablePath: process.env.PD_CHROME, headless: true,
  args: ['--mute-audio', '--use-angle=metal', '--enable-gpu'] });
const { server, port } = await startServer(resolve(process.argv[2]), '');
try {
  for (const id of ['1_7', '-14_-21', '2_2']) {
    const { name, line, v } = tileDrive(world('tiles/' + id), world('manifest').bbox);
    const [x, z, u, w] = line, at = [x, z, Math.atan2(u-x, w-z)];
    const p = await browser.newPage(), errors = [];
    p.on('pageerror', e => errors.push(e.message));
    await p.setViewport({width:844, height:390, deviceScaleFactor:2, isMobile:true, hasTouch:true});
    await p.evaluateOnNewDocument(() => {
      let seed = 42;
      Math.random = () => ((seed = Math.imul(seed,1664525)+1013904223 >>> 0) / 4294967296);
    });
    await p.goto('http://127.0.0.1:' + port + '/?play&clean&fixres&debug&time=13&weather=clear&help=0&cloud=off&p2p=off&at=' + at.join(','));
    await p.waitForFunction(() => window.game?.world && !document.querySelector('#loading:not(.gone)'), { timeout:90000 });
    await new Promise(r => setTimeout(r,3200));
    await p.waitForFunction(() => window.__peds?.N.n > 8 && window.__props?.phys, { timeout:30000 });
    await p.evaluate(PAGE_DRIVER);
    const result = await p.evaluate(async (line, v, id) => {
      const p = window.__peds, props = window.__props, frame = () => new Promise(requestAnimationFrame);
      const ms = [], states = [0,0,0];
      let peak = 0, samples = 0, n = 0, parked = 0, inspected = 0;
      function inspect(car = game.car) {
        let inside = 0;
        props.phys.debugFootNear(car.x, car.z, 100, (kind,x,z,th,l,w) => {
          if (kind !== 'box') return;
          parked++;
          const sn = Math.sin(th), cs = Math.cos(th);
          for (let i = 0; i < p.N.n; i++) {
            if (p.ST[i] > 2 || Math.abs(p.X[i]-x)>4 || Math.abs(p.Z[i]-z)>4) continue;
            const dx=p.X[i]-x, dz=p.Z[i]-z;
            const depth=Math.min(w*.5-Math.abs(dx*cs-dz*sn),l*.5-Math.abs(dx*sn+dz*cs));
            if (depth > .1) { inside++; states[p.ST[i]]++; peak=Math.max(peak,depth); }
          }
        });
        return inside;
      }
      window.__drv.start(line,v);
      for (let i=0; i<120; i++) {
        await frame(); ms.push(p.stats.ms); n+=p.N.n;
        if (i%4===0) samples+=inspect();
      }
      window.__drv.stop();
      const firstPeak = peak;
      // Simulate a parked car becoming tangible after the crowd populated.
      let seeded=0, target=null;
      // Regression point from the original walking survey. Record whether
      // this exact footprint is still present, independent of NPC timing.
      const rx=579.289, rz=3850.517;
      let punto=false;
      // The end of the Corso dei Mille drive can have no overlapping cars.
      // Keep the natural drive and force the overlap by the real bays
      // just behind spawn, independent of the distance driven in 120 frames.
      const probe = id === '2_2' ? { x:1484, z:1338 } : game.car;
      props.phys.debugFootNear(probe.x, probe.z, 90, (kind,x,z,th,l,w,c) => {
        if (kind!=='box') return;
        if (c.model==='punto' && Math.abs((rx-x)*Math.cos(th)-(rz-z)*Math.sin(th))<w/2 &&
            Math.abs((rx-x)*Math.sin(th)+(rz-z)*Math.cos(th))<l/2) {
          punto=true;
          if (p.walkCell?.(rx,rz)) throw Error('Reported Punto position is still walkable');
        }
        for (const [a,b] of [[0,0],[.3,0],[-.3,0],[0,.36],[0,-.36],[.3,.35],[-.3,.35],[.3,-.35],[-.3,-.35]]) {
          const px=x+a*w*Math.cos(th)+b*l*Math.sin(th), pz=z-a*w*Math.sin(th)+b*l*Math.cos(th);
          if (!p.api.walkAt(px,pz)) continue;
          inspected++;
          if (p.walkCell?.(px,pz)) throw Error('Walker can enter parked box');
          if (seeded>=8 || seeded>=p.N.n) return;
          target ||= [px,pz];
          const i=seeded++;
          p.X[i]=px; p.Z[i]=pz; p.ST[i]=1; p.TMR[i]=10; p.V[i]=0;
          break;
        }
      });
      const naturalStates=states.slice(), initial=inspect(probe);
      if (target && p.walkCell) {
        const [x,z]=target;
        if (p.walkCell(x,z)) throw Error('Footprint missing');
        const restore=props.clearVehicles(x,z,5);
        if (!p.walkCell(x,z)) throw Error('Block remained blocked after clearing cars');
        restore();
        if (p.walkCell(x,z)) throw Error('Restored car failed to invalidate block');
      }
      await new Promise(r => setTimeout(r,800));
      const remain=inspect(probe);
      ms.sort((a,b)=>a-b);
      let maskBytes=0;
      for (const tile of p.wts.values()) for (const m of tile.parking || []) maskBytes+=m?.byteLength || 0;
      return { crowd:Math.round(n/ms.length),parked:Math.round(parked/32),maskBytes,inspected,punto,
        avg:ms.reduce((s,v)=>s+v,0)/ms.length,
        p95:ms[Math.floor(.95*ms.length)],samples,firstPeak,seeded,initial,remain,naturalStates };
    },line,v,id);
    console.log(JSON.stringify({id,name,...result}));
    assert.deepEqual(errors,[]);
    if (!process.argv.includes('--observe')) {
      assert.ok(result.seeded > 0 && result.initial >= result.seeded);
      assert.equal(result.remain,0);
    }
    await p.close();
  }
} finally { server.close(); await browser.close(); }
