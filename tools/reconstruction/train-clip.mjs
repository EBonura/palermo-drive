// Record the arrival from the game renderer at a fixed simulation step.
// Usage: withbrowser.sh node tools/reconstruction/train-clip.mjs BUILD OUTPUT.mp4
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import {startServer} from '../build/serve.mjs';
import fs from 'node:fs';

const [shot]=JSON.parse(fs.readFileSync(new URL('./train-views.json',import.meta.url)));
const {server,port}=await startServer(process.argv[2]);
const p=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const browser=await p.launch({executablePath:process.env.PD_CHROME,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
try{
 const page=await browser.newPage();
 await page.setViewport({width:1280,height:720,deviceScaleFactor:1});
 await page.goto('http://127.0.0.1:'+port+'/?play&debug&clean&help=0&fixres&peds=0&traffic=0&p2p=off&time=11&at='+[shot.x,shot.z,shot.yaw],{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.game?.trains&&!document.querySelector('#loading:not(.gone)'),{timeout:90000});
 await page.evaluate(({x,z,yaw,pitch,fov,h})=>{
   const g=window.game;
   window.frameIndex=0;
   g.filmCam=cam=>{
     const y=g.groundY(x,z)+h;
     cam.position.set(x,y,z);
     cam.lookAt(x+50*Math.sin(yaw),y+50*Math.tan(pitch),z+50*Math.cos(yaw));
     cam.fov=360/Math.PI*Math.atan(Math.tan(fov*Math.PI/360)/cam.aspect);
     cam.updateProjectionMatrix();
     const train=g.trains.routes[0];
     train.time=train.line.legs[0].duration-10+window.frameIndex/30;
     g.trains.update(0);
   };
 },shot);
 await page.waitForFunction(()=>window.game.world.visiblePending()===0,{timeout:60000});
 await new Promise(r=>setTimeout(r,1800));
 const ff=spawn('ffmpeg',['-loglevel','error','-y','-f','image2pipe','-framerate','30','-i','-','-pix_fmt','yuv420p','-c:v','libx264','-preset','fast','-crf','17','-movflags','+faststart',process.argv[3]],{stdio:['pipe','ignore','inherit']});
 const done=once(ff,'exit');
 try{
   for(let i=0;i<345;i++){
     const jpg=await page.evaluate(index=>new Promise(resolve=>{
       window.frameIndex=index;
       requestAnimationFrame(()=>{
         const g=window.game;
         g.renderer.render(g.scene,g.camera);
         resolve(g.renderer.domElement.toDataURL('image/jpeg',.96).split(',')[1]);
       });
     }),i);
     if(!ff.stdin.write(Buffer.from(jpg,'base64')))await once(ff.stdin,'drain');
   }
 }finally{ff.stdin.end()}
 if((await done)[0]!==0)throw Error('Video encoding failed');
}finally{await browser.close();server.close()}
