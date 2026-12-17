// Compare two packaged sites using the same camera list in ABBA order.
import {createRequire} from 'node:module';
import {startServer} from '../build/serve.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const views=JSON.parse(fs.readFileSync(process.argv[4]));
const builds=process.argv.slice(2,4);
const servers=await Promise.all(builds.map(root=>startServer(root)));
const p=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const browser=await p.launch({executablePath:process.env.PD_CHROME,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
try{
 for(const on of [0,1,1,0]){
 const {port}=servers[on];
 const page=await browser.newPage(), errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.setViewport({width:896,height:414,deviceScaleFactor:2,hasTouch:true,isMobile:true});
 const c=await page.createCDPSession();
 await c.send('Emulation.setCPUThrottlingRate',{rate:3});
 await page.goto('http://127.0.0.1:'+port+'/?play&debug&clean&help=0&fixres&time=11&p2p=off&at=2738,2500,0',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.game?.world&&!document.querySelector('#loading:not(.gone)'),{timeout:90000});
 for(const view of views){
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
   const stats=await page.evaluate(async()=>{
     await new Promise(resolve=>setTimeout(resolve,1600));
     const frames=[];
     let last=await new Promise(requestAnimationFrame);
     for(let i=0;i<180;i++){
       const now=await new Promise(requestAnimationFrame);
       frames.push(now-last);last=now;
     }
     return {fps:+(frames.length*1000/frames.reduce((x,y)=>x+y)).toFixed(2),
       p95:+frames.sort((x,y)=>x-y)[170].toFixed(1),slow:frames.filter(x=>x>33.4).length};
   });
   assert.deepEqual(errors,[]);
   console.log(JSON.stringify({id:view.id,on,...stats}));
 }
 await page.close();
 }
}finally{await browser.close();for(const {server} of servers)server.close()}
