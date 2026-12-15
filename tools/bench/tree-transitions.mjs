// tools/release/withbrowser.sh node tools/bench/tree-transitions.mjs <local-build>
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { startServer } from '../build/serve.mjs';
const require = createRequire(new URL('../build/package.json', import.meta.url));
const browser = await require('puppeteer-core').launch({
  executablePath:process.env.PD_CHROME, headless:true, args:['--mute-audio','--use-angle=metal','--enable-gpu']
});
const {server,port} = await startServer(resolve(process.argv[2]),'');
try {
  const p = await browser.newPage(), errors = [];
  p.on('pageerror', e=>errors.push(e.message));
  await p.setViewport({width:1152,height:648,isMobile:true,hasTouch:true});
  await p.evaluateOnNewDocument(()=>{
    let seed=42;
    Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  });
  await p.goto('http://127.0.0.1:'+port+'/?time=13&weather=clear&clean&help=0&play&fixres&debug&p2p=off&cloud=off&at=1434,243.9,-2.61');
  await p.waitForFunction(()=>window.game?.world&&!document.querySelector('#loading:not(.gone)'),{timeout:100000});
  await new Promise(r=>setTimeout(r,3200));
  const rows = await p.evaluate(async()=>{
    const results=[];
    for (const [x,z] of [[1434,244],[1321,55],[1092,-163],[932,-344],[775,-500]]) {
      game.filmCam=c=>{
        c.position.set(x,18,z);
        c.lookAt(x-60,8,z-110);
        c.updateProjectionMatrix();
      };
      // Allow four staggered updates and a full 400 ms fade, even on 120 Hz.
      const until=performance.now()+750;
      do { await new Promise(requestAnimationFrame); } while(performance.now()<until);
      let cells=0, duplicates=0, visible=0, missing=0;
      game.scene.traverse(o=>{
        const levels=o.userData.sib;
        if(!levels || o!==levels[0] || o.userData.dith) return;
        cells++;
        const live=levels.filter(m=>m.visible);
        if(live.length)visible++;
        if(live.length>1)duplicates+=o.count;
        if(!live.length && levels.some(m=>m.userData.want))missing++;
      });
      results.push({x,z,cells,visible,duplicates,missing});
    }
    return results;
  });
  console.table(rows);
  assert.deepEqual(errors,[]);
  for (const row of rows) assert.ok(row.visible>0 && !row.duplicates && !row.missing);
} finally {
  await browser.close();
  server.close();
}
