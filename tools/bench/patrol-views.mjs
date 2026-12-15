// tools/release/withbrowser.sh node tools/bench/patrol-views.mjs BUILD OUTPUT
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {mkdirSync} from 'node:fs';
import {startServer} from '../build/serve.mjs';
const require=createRequire(new URL('../build/package.json',import.meta.url));
const out=resolve(process.argv[3]);
mkdirSync(out,{recursive:true});
const shots={flight:[13,[1092,-163,-2.61],[[8,3,6,0,1.42,-.45,29],[11,6,-1,0,1.45,-.7,27],[-7,3,-6,0,1.5,-.7,34],[19,8,14,0,1,-1,42]]]};
const browser=await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
const {server,port}=await startServer(resolve(process.argv[2]),'');
try {
  for (const id of Object.keys(shots)) {
    const [hour,at,views]=shots[id], [w,h]=[1220,620];
    const page=await browser.newPage(), errors=[];
    try {
      page.on('pageerror',e=>errors.push(e.message));
      await page.setViewport({width:w*2,height:h*2});
      await page.evaluateOnNewDocument(()=>{let seed=42;Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);});
      await page.goto('http://127.0.0.1:'+port+'/?play&debug&clean&help=0&cloud=off&p2p=off&weather=clear&time='+hour+'&at='+at.join(','));
      await page.waitForFunction(()=>window.game?.world&&!document.querySelector('#loading:not(.gone)'),{timeout:90000});
      await new Promise(r=>setTimeout(r,2600));
      await page.evaluate(()=>game.renderer.domElement.classList.add('card-frame'));
      await page.addStyleTag({content:'body *{visibility:hidden!important}canvas.card-frame{visibility:visible!important}'});
      for (const [i,pose] of views.entries()) {
        await page.evaluate(([x,y,z,u,v,t,f])=>{
          const g=window.game;
          g.filmCam=cam=>{
            const a=1092,b=-163,height=44;
            const heli=window.pdPolice.heli;
            if(!heli.h.on)heli.update(0,5,false);
            Object.assign(heli.h,{x:a,y:height,z:b,vx:0,vy:0,vz:0,hd:0,spin:.25,leave:false});
            heli.update(0,5,false);
            cam.fov=f;cam.near=.08;cam.updateProjectionMatrix();
            cam.position.set(a+x,height+y,b+z);
            cam.lookAt(a+u,height+v,b+t);
          };
        },pose);
        await new Promise(r=>setTimeout(r,450));
        assert.ok(await page.evaluate(()=>window.pdPolice?.heli.h.on));
        const bytes=await page.screenshot({type:'png'});
        await require('sharp')(bytes).resize(w,h).jpeg({quality:91,mozjpeg:true}).toFile(join(out,id+'-'+i+'.jpg'));
      }
      assert.deepEqual(errors,[]);console.log(id,'ok');
    } finally {await page.close();}
  }
}finally{await browser.close();server.close();}
