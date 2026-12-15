// tools/release/withbrowser.sh node tools/bench/lighting-reentry.mjs <local-build>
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
  await p.setViewport({width:844,height:390,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  await p.evaluateOnNewDocument(()=>{
    let seed=42;
    Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  });
  await p.evaluateOnNewDocument(()=>{
    const gl=WebGL2RenderingContext.prototype;
    const locations=new WeakSet(), get=gl.getUniformLocation, set=gl.uniform2f;
    gl.getUniformLocation=function(program,name){
      const loc=get.call(this,program,name);
      if(loc && name==='uSkyOrigin') locations.add(loc);
      return loc;
    };
    gl.uniform2f=function(loc,x,z){
      if(locations.has(loc)) window.lastOrigin=[x,z];
      return set.call(this,loc,x,z);
    };
    window.uploads=[];
    const pages=window.skyTextures=new Set(), discard=gl.deleteTexture;
    gl.deleteTexture=function(t){
      pages.delete(t);
      return discard.call(this,t);
    };
    for(const key of ['texImage2D','texSubImage2D']) {
      const original=gl[key];
      gl[key]=function(...args){
        const img=args.at(-1);
        if(img?.src?.startsWith('http')){
          const path=new URL(img.src).pathname;
          uploads.push(path);
          if(path.includes('/sky/'))pages.add(this.getParameter(this.TEXTURE_BINDING_2D));
        }
        return original.apply(this,args);
      };
    }
  });
  await p.goto('http://127.0.0.1:'+port+'/?time=13&weather=clear&clean&help=0&play&fixres&debug&p2p=off&cloud=off&at=430,100,0');
  await p.waitForFunction(()=>window.game?.world&&!document.querySelector('#loading:not(.gone)'),{timeout:100000});
  await new Promise(r=>setTimeout(r,2200));
  const stats=await p.evaluate(async()=>{
    const visits=[];
    for(const x of [430,570,430,570,430,570,900,430]){
      for(let i=0;i<180;i++){
        game.car.x=x;game.car.z=100;
        await new Promise(requestAnimationFrame);
        if(i>=31 && window.lastOrigin?.[0]===(x<500?0:1000)) break;
      }
      visits.push([Math.round(game.car.x),uploads.filter(s=>s.includes('/sky/')).length,...(window.lastOrigin||[]),skyTextures.size]);
    }
    const counts={};
    for(const path of uploads)counts[path]=(counts[path]||0)+1;
    const images=performance.getEntriesByType('resource').filter(e=>/\.(png|webp|jpe?g)(\?|$)/.test(e.name));
    return {visits,counts,images:images.length,sky:images.filter(e=>e.name.includes('/sky/')).map(e=>[e.name.split('/').pop(),e.transferSize])};
  });
  console.log(stats);
  assert.deepEqual(errors,[]);
  // x, cumulative uploads, sampled origin x/z, resident WebGL textures.
  assert.deepEqual(stats.visits,[
    [430,1,0,0,1], [570,2,1000,0,2], [430,2,0,0,2], [570,2,1000,0,2],
    [430,2,0,0,2], [570,2,1000,0,2], [900,2,1000,0,1], [430,3,0,0,2]
  ]);
} finally {await browser.close();server.close()}
