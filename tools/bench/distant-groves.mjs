// tools/release/withbrowser.sh node tools/bench/distant-groves.mjs <local-build>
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
  p.on('console', m=>{ if(m.type()==='error') errors.push(m.text()); });
  // Probe the real material in the game, holding the camera and all other
  // scene state still between the full frame and the no-portraits frame.
  for (const time of [13,22]) {
    await p.goto('http://127.0.0.1:'+port+'/?time='+time+'&weather=clear&clean&help=0&play&fixres&debug&p2p=off&cloud=off&at=-2220,-5260,0');
    await p.waitForFunction(()=>window.game?.world&&!document.querySelector('#loading:not(.gone)'),{timeout:100000});
    await new Promise(r=>setTimeout(r,4500));
    const result=await p.evaluate(()=>{
      const {camera,scene,renderer}=game, gl=renderer.getContext();
      const stands=[];
      scene.traverseVisible(o=>{if(o.name==='trees_far')stands.push(o)});
      const x=-2220,z=-5260,y=game.groundY(x,z);
      camera.position.set(x,y+95,z);
      const pixels=()=>{
        renderer.render(scene,camera);
        const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
        const data=new Uint8Array(w*h*4);
        gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data);
        return new Uint32Array(data.buffer);
      };
      const changes=[], perf=[];
      const rb=renderer.renderBufferDirect;
      let calls=0,cards=0;
      renderer.renderBufferDirect=function(...args){if(args[4]?.name==='trees_far'){calls++; cards+=args[2].instanceCount;}return rb.apply(this,args)};
      const now=performance.now();performance.now=()=>now;
      for(const [dx,dz] of [[0,1],[0,-1],[1,0],[-1,0]]) {
        camera.lookAt(x+420*dx,y,z+420*dz);
        camera.updateMatrixWorld(true);
        for(let warm=0;warm<4;warm++)pixels();
        for(const o of stands)o.userData.viewMaterial=null;
        calls=cards=0;const orig=pixels(),old=calls,total=cards;
        for(const o of stands)o.userData.viewMaterial=o.material;
        calls=cards=0;
        const a=pixels();
        perf.push([old,calls,total,cards,a.reduce((n,v,i)=>n+(orig[i]!==v),0)]);
        for(const o of stands)o.visible=false;
        const b=pixels();
        for(const o of stands)o.visible=true;
        const c=pixels();
        let n=0;
        for(let i=0;i<a.length;i++)if(a[i]!==b[i]&&a[i]===c[i])n++;
        changes.push(n);
      }
      delete performance.now;renderer.renderBufferDirect=rb;return {stands:stands.length,changes,perf};
    });
    console.log({time,...result});
    for (const [before, after, originalCards, cards, changedPixels] of result.perf) {
      assert.equal(cards, originalCards);
      assert.equal(changedPixels, 0);
      assert.ok(after <= before);
    }
    assert.ok(result.perf.some(([before, after]) => after < before));
    assert.deepEqual(errors,[]);
    assert.ok(result.changes.every(n=>n>100));
  }
} finally {
  await browser.close();
  server.close();
}
