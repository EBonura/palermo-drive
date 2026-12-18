// Run on packaged builds via tools/release/withbrowser.sh node tools/tests/sky-order.mjs dist-stg
// Compare two draws of exactly the same simulation frame, including fog and alpha cutouts.
import {createRequire} from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
import {startServer} from '../build/serve.mjs';
const puppet=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const browser=await puppet.launch({executablePath:process.env.PD_CHROME,args:['--mute-audio','--enable-gpu','--use-angle=metal']});
const srv=await startServer(path.resolve(process.argv[2]||'dist-stg'));
try {
 const page=await browser.newPage(), errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.setViewport({width:844,height:390,isMobile:true,hasTouch:true});
 await page.goto('http://127.0.0.1:'+srv.port+'/?play&debug&clean&help=0&fixres&time=13&weather=clear&p2p=off&cloud=off&at=-1661,-3267,0.47',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.game?.world&&!document.querySelector('#loading:not(.gone)'),{timeout:90000});
 for(const [name,x,z,th] of [['liberta',-1661,-3267,.47],['regione',2024,2878,-2.01],['cattedrale',-449,221,-2.447],['coast',671,-5490.1,1.12]]){
   await page.evaluate(([x,z,th])=>new Promise(resolve=>game.world.teleport(x,z,()=>{game.placeAt(x,z,th);resolve()})),[x,z,th]);
   await page.waitForFunction(()=>game.world.visiblePending()===0,{timeout:45000});
   await page.evaluate(()=>new Promise(resolve=>{let n=45;function tick(){if(--n)requestAnimationFrame(tick);else resolve()}tick()}));
   const r=await page.evaluate(()=>{
     const {scene,renderer,camera}=game,gl=renderer.getContext();
     const sky=scene.children.find(o=>o.isSky),prior=sky.renderOrder;
     const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
     const render=order=>{
       sky.renderOrder=order;
       renderer.render(scene,camera);
       const a=new Uint8Array(w*h*4);
       gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,a);
       return a;
     };
     const a=render(0),b=render(.5),c=render(0);
     sky.renderOrder=prior;
     let diff=0,unstable=0;
     for(let i=0;i<a.length;i+=4){
       if(a[i]!==c[i]||a[i+1]!==c[i+1]||a[i+2]!==c[i+2])unstable++;
       else if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])diff++;
     }
     const stats=game.lean?.stats();
     return {pixels:w*h,diff,unstable,shadow:[stats?.shadowWhole,stats?.shadowTris]};
   });
   console.log(name,r);
   assert.equal(r.diff,0);
   assert.ok(r.unstable<r.pixels*.01);
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();srv.server.close();}
