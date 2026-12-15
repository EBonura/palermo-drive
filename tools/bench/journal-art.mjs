// tools/release/withbrowser.sh node tools/bench/journal-art.mjs BUILD OUTPUT [scene,...]
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {mkdirSync} from 'node:fs';
import {startServer} from '../build/serve.mjs';
const require=createRequire(new URL('../build/package.json',import.meta.url));
const out=resolve(process.argv[3]);
mkdirSync(out,{recursive:true});
const shots={
  food:[22,[327,110,0],[[1,2.3,10,0,2,0,42],[0,2,8,0,2,0,43],[-3,2,9,0,1.65,0,44]]],
  malu:[22,[-470,-4470,3.14],[[3,3,7,0,1.6,-7,42],[0,2.6,3,0,1.5,-6,46],[0,2,1,0,1.7,-10,34]]],
  autista:[17,[-458,-1014,2.04],[[.5,1.2,2.3,0,1.12,0,34],[-.7,1.1,2.8,0,1.1,0,34],[0,1.2,2.4,0,1.2,0,32]]],
  amuni:[13,[1081.7,-167.7,-2.61],[[3.4,2,-5,0,.92,.1,33],[-3,1,-4.7,0,.98,0,31],[1.8,1.4,4,0,.95,0,39]]],
  coll:[16,[-335.4,-433,3.14],[[0,2.4,6,0,2.8,0,41],[0,3,7,0,2.5,0,38],[0,1,6,0,2.5,0,39]]],
  missioni:[21,[17.5,0,0],[[2,6,20,0,4.9,0,39],[0,6,-17,0,4,0,42],[-3,4,-17,0,4,0,42]]],
  net:[13,[789,156,1],[[4,3.5,6,0,.8,0,39],[2,1.7,4,0,1,0,41],[.3,1.7,1.6,2,.55,1.8,49]]],
  radio:[22,[788,172,-2.5],[[10,4,13,0,2,0,40],[5,2.5,10,0,2,0,40],[2,1.6,6,0,1.6,0,40]]],
  work:[16,[-1217,-2402,.47],[[-2.9,1.35,4,0,.94,0,41],[2,1.5,4,0,.94,0,42],[2,1.6,-5,0,.93,0,38]]],
  town:[12,[-3087,-9786,-2.68],[[4,6,-12,0,1,0,45],[-6,6,14,0,1,0,44],[8,8,-10,0,1,0,44]]],
  race:[13,[-3072,-9705,2.04],[[4,1.6,5,0,.6,0,39],[5,2.3,3,0,.55,0,44],[-5,1.6,3,0,.7,0,46],[3,2,5,0,.45,0,48]]]
};
const browser=await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
const {server,port}=await startServer(resolve(process.argv[2]),'');
try {
  for (const id of process.argv[4]?.split(',')||Object.keys(shots)) {
    const [hour,at,views]=shots[id], [w,h]=id==='autista'?[450,282]:id==='missioni'?[552,282]:id==='amuni'?[900,354]:[372,320];
    const page=await browser.newPage(), errors=[];
    try {
      page.on('pageerror',e=>errors.push(e.message));
      await page.setViewport({width:w*2,height:h*2});
      await page.evaluateOnNewDocument(()=>{let seed=42;Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);});
      await page.goto('http://127.0.0.1:'+port+'/?play&debug&clean&help=0&cloud=off&p2p=off&weather=clear&time='+hour+'&at='+at.join(',')+(id==='missioni'?'&festino=1':id==='race'?'&pedalo=1&auto':''));
      await page.waitForFunction(()=>window.game?.world&&!document.querySelector('#loading:not(.gone)'),{timeout:90000});
      await new Promise(r=>setTimeout(r,2600));
      await page.evaluate(()=>game.renderer.domElement.classList.add('card-frame'));
      await page.addStyleTag({content:'body *{visibility:hidden!important}canvas.card-frame{visibility:visible!important}'});
      if(id==='race') await page.waitForFunction(()=>game.car.wet>.8&&game.car.floats,{timeout:24000});
      if(id==='autista') await page.evaluate(()=>game.setOnFoot(true));
      for (const [i,pose] of views.entries()) {
        await page.evaluate((id,[x,y,z,u,v,t,f])=>{
          const g=window.game;
          g.filmCam=(cam,car)=>{
            let a=car.x,b=car.z,th=car.th;
            if(id==='food'){const p=window.__missions.pubs.venues.find(p=>p.def.id==='drunks');a=p.door.x;b=p.door.z;th=Math.atan2(p.n.x,p.n.z);}
            if(id==='malu'){const {site,stage}=window.__missions.rave;a=site.x;b=site.z;th=Math.atan2(a-stage.x,b-stage.z);}
            if(id==='net'||id==='radio'){a=776;b=156;th=0;}
            if(id==='coll'){a=-335.4;b=-444;th=0;}
            if(id==='missioni'){const C=window.__festino.C;a=C.x;b=C.z;th=C.yaw;}
            const c=Math.cos(th),s=Math.sin(th),height=id==='race'?0:g.groundY(a,b);
            cam.fov=f;cam.near=.08;cam.updateProjectionMatrix();
            cam.position.set(a+x*c+z*s,height+y,b+z*c-x*s);
            cam.lookAt(a+u*c+t*s,height+v,b+t*c-u*s);
          };
        },id,pose);
        await new Promise(r=>setTimeout(r,450));
        const bytes=await page.screenshot({type:'png'});
        await require('sharp')(bytes).resize(w,h).jpeg({quality:78,mozjpeg:true}).toFile(join(out,id+'-'+i+'.jpg'));
      }
      if(id==='autista') {
        assert.deepEqual(await page.evaluate(()=>[game.car.onFoot,game.vehicle.rig.driver.visible]),[true,false]);
        await page.evaluate(()=>game.setOnFoot(false));
        await page.waitForFunction(()=>!game.car.onFoot && game.vehicle.rig.driver.visible,{timeout:5000});
      }
      assert.deepEqual(errors,[]);console.log(id,'ok');
    } finally {await page.close();}
  }
}finally{await browser.close();server.close();}
