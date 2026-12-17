// Time the same view on the packaged site with the trains enabled and hidden.
// Alternate order to reduce warmup bias. Run from the repository root.
import {createRequire} from 'node:module';
import {startServer} from '../build/serve.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const views=JSON.parse(fs.readFileSync(new URL('./train-views.json',import.meta.url)));
const {server,port}=await startServer(process.argv[2]);
const p=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const browser=await p.launch({executablePath:process.env.PD_CHROME,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
try{
 const page=await browser.newPage(), errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.setViewport({width:896,height:414,deviceScaleFactor:2,hasTouch:true,isMobile:true});
 const c=await page.createCDPSession();
 await c.send('Emulation.setCPUThrottlingRate',{rate:3});
 await page.goto('http://127.0.0.1:'+port+'/?play&debug&clean&help=0&fixres&time=11&p2p=off&at=2738,2500,0',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.game?.trains&&!document.querySelector('#loading:not(.gone)'),{timeout:90000});
 for(const view of [views[0],views[1],views[3]]){
   await page.evaluate(({x,z,yaw,h,pitch,fov})=>{
     const g=window.game;
     window.ready=false;
     g.filmCam=cam=>{
       const y=g.groundY(x,z)+h;
       cam.position.set(x,y,z);
       cam.lookAt(x+50*Math.sin(yaw),y+50*Math.tan(pitch),z+50*Math.cos(yaw));
       cam.fov=360/Math.PI*Math.atan(Math.tan(fov*Math.PI/360)/cam.aspect);
       cam.updateProjectionMatrix();
     };
     g.world.teleport(x,z,()=>{g.placeAt(x,z,yaw);window.ready=true;});
   },view);
   await page.waitForFunction(()=>window.ready&&window.game.world.visiblePending()===0,{timeout:60000});
   const stats=await page.evaluate(async({train})=>{
     const t=window.game.trains,update=t.update,r=t.routes[train.index];
     const frames=[[],[]],positions=[];
     for(const on of [0,1,1,0]){
       t.update=update;
       r.time=Math.max(0,train.time-(train.index===0?8:3));
       update(0);
       if(!on){
         t.update=()=>{};
         for(const q of t.routes)for(const car of q.cars)car.visible=false;
       }
       await new Promise(resolve=>setTimeout(resolve,1100));
       let last=await new Promise(requestAnimationFrame);
       if(on)positions.push([r.centre.x,r.centre.z]);
       for(let i=0;i<160;i++){
         const now=await new Promise(requestAnimationFrame);
         frames[on].push(now-last);last=now;
       }
       if(on)positions.push([r.centre.x,r.centre.z]);
     }
     t.update=update;
     return {positions,runs:frames.map(a=>({fps:+(a.length*1000/a.reduce((x,y)=>x+y)).toFixed(2),p95:+a.sort((x,y)=>x-y)[303].toFixed(1),slow:a.filter(x=>x>33.4).length}))};
   },view);
   assert.deepEqual(errors,[]);
   assert.ok(Math.hypot(...stats.positions[0].map((x,i)=>x-stats.positions[1][i]))>.1);
   console.log(JSON.stringify({id:view.id,...stats}));
 }
}finally{await browser.close();server.close()}
