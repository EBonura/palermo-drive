// tools/release/withbrowser.sh node tools/bench/scrub-views.mjs BUILD
// Compare the original cells, clipped cells and original again without a game tick.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';
const require = createRequire(resolve('tools/build/package.json'));
const browser = await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true,
  args:['--mute-audio','--use-angle=metal','--enable-gpu']});
const {server,port} = await startServer(resolve(process.argv[2]),'');
try {
  let savings = 0;
  for (const [at,hour,lift] of [['-3178.2,-9188.7,-.44269259',13,0],['-4780,-9279,0',13,26],['-3797.9,-9290.8,1.6',22,0]]) {
    const p = await browser.newPage(), errors = [];
    p.on('pageerror',e=>errors.push(e.message));
    await p.setViewport({width:844,height:390,isMobile:true,hasTouch:true,deviceScaleFactor:2});
    await p.evaluateOnNewDocument(()=>{let seed=42; Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)});
    await p.goto(`http://127.0.0.1:${port}/?time=${hour}&weather=clear&clean&help=0&play&fixres&debug&p2p=off&cloud=off&at=${at}`);
    await p.waitForFunction(()=>window.game?.lean && !document.querySelector('#loading:not(.gone)'),{timeout:100000});
    await new Promise(done=>setTimeout(done,4200));
    const result = await p.evaluate(lift=>{
      const {scene,camera,renderer:r,lean} = game, gl = r.getContext();
      const a = new Uint8Array(gl.drawingBufferWidth * gl.drawingBufferHeight * 4);
      const b = new Uint8Array(a.length), c = new Uint8Array(a.length);
      const before = {draws:0,plants:0}, after = {...before};
      const render = r.renderBufferDirect;
      let count, changed = 0, unstable = 0;
      r.renderBufferDirect = function(cam,s,g,m,o) {
        if (count && cam === camera && g.attributes.plant) {
          count.draws++;
          count.plants += g.instanceCount;
        }
        return render.apply(this,arguments);
      };
      r.shadowMap.autoUpdate = r.shadowMap.needsUpdate = false;
      camera.position.y += lift;
      if (lift) camera.rotateX(-.45);
      camera.updateMatrixWorld(true);
      for (let i=0;i<30;i++) r.render(scene,camera);
      const frozen = performance.now();
      performance.now = ()=>frozen;
      const q = camera.quaternion.clone();
      for (let angle=0;angle<8;angle++) {
        camera.quaternion.copy(q);
        camera.rotateOnWorldAxis(camera.up,angle*Math.PI/4);
        camera.updateMatrixWorld(true);
        count = null;
        lean.wholeScrub = false;
        for(let i=0;i<6;i++) r.render(scene,camera);
        for (const target of [a,b,c]) {
          lean.wholeScrub = target !== b;
          count = target === c ? null : target === a ? before : after;
          r.render(scene,camera);
          gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,target);
        }
        for (let i=0;i<a.length;i+=4) {
          if (a[i]!==c[i] || a[i+1]!==c[i+1] || a[i+2]!==c[i+2]) unstable++;
          else if (a[i]!==b[i] || a[i+1]!==b[i+1] || a[i+2]!==b[i+2]) changed++;
        }
      }
      r.renderBufferDirect = render;
      return {before,after,changed,unstable};
    },lift);
    console.log(at,hour,lift,JSON.stringify(result));
    await p.close();
    assert.deepEqual(errors,[]);
    assert.ok(result.before.plants > 0 && result.before.plants >= result.after.plants);
    assert.ok(result.before.draws >= result.after.draws);
    assert.equal(result.changed,0);
    assert.ok(result.unstable < 1000);
    savings += result.before.plants - result.after.plants;
  }
  assert.ok(savings > 0);
} finally { await browser.close(); server.close(); }
