// Follow the second live Line 4 tram north from the Calatafimi turn.
// tools/release/withbrowser.sh node tools/reconstruction/capture-tram.mjs data/reconstruction/rail-site data/reconstruction/tram-review
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {startServer} from '../build/serve.mjs';
const p=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const [root,out]=process.argv.slice(2);
fs.mkdirSync(out,{recursive:true});
const {server,port}=await startServer(path.resolve(root));
const browser=await p.launch({executablePath:process.env.PD_CHROME,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
try {
  const page=await browser.newPage();
  page.on('pageerror',e=>console.error(e.message));
  await page.setViewport({width:1600,height:900,deviceScaleFactor:1,isMobile:true,hasTouch:true});
  await page.setRequestInterception(true);
  page.on('request',r=>/^https:/.test(r.url())?r.abort():r.continue());
  await page.goto('http://127.0.0.1:'+port+'/?play&debug&clean&help=0&fixres&peds=0&traffic=0&p2p=off&time=15&at=-2700,1210,0',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.game&&!document.querySelector('#loading:not(.gone)'),{timeout:90000});
  await page.evaluate(()=>{
    const g=window.game;
    const parts=[];
    g.scene.traverse(o=>{if(o.name==='trams'&&o.isInstancedMesh)parts.push(o)});
    const fleet=parts.sort((a,b)=>b.count-a.count)[0];
    const a=fleet.instanceMatrix.array,i=(fleet.count-2)*16;
    window.pose=()=>({x:a[i+12],y:a[i+13],z:a[i+14],dx:a[i+8],dz:a[i+10]});
    window.camParams=[11,12,3.3,60];
    g.filmCam=cam=>{
      const {x,y,z,dx,dz}=window.pose();
      const [side,dist,height,fov]=window.camParams;
      cam.position.set(x+dx*dist+dz*side,y+height,z+dz*dist-dx*side);
      cam.up.set(0,1,0);
      cam.lookAt(x-dx*2.5,y+1.7,z-dz*2.5);
      cam.fov=360/Math.PI*Math.atan(Math.tan(fov*Math.PI/360)/cam.aspect);
      cam.updateProjectionMatrix();
    };
  });
  console.log(await page.evaluate(()=>pose()));
  await page.waitForFunction(()=>pose().z<1300&&pose().z>800&&pose().dz<-.75,{timeout:90000});
  for(let id=0;id<18;id++){
    const result=await page.evaluate(async id=>{
      const params=[[9,11,2.2,62],[-12,14,4.7,60],[16,13,5,61],[-8,11,2.5,65],[10,12,6,62],[19,7,2.7,70]];
      window.camParams=params[id%params.length];
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
      const {renderer:r,camera:c,scene:s}=window.game;
      r.render(s,c);
      return {url:r.domElement.toDataURL('image/jpeg',.96),pose:window.pose(),params:window.camParams,eye:c.position.toArray(),calls:r.info.render.calls,triangles:r.info.render.triangles};
    },id);
    const {url,...stats}=result;
    const file=path.join(out,'tram-'+id);
    fs.writeFileSync(file+'.jpg',Buffer.from(url.split(',')[1],'base64'));
    fs.writeFileSync(file+'.json',JSON.stringify(stats));
    console.log(id,stats.pose.x,stats.pose.z);
    await new Promise(done=>setTimeout(done,500));
  }
} finally {await browser.close();server.close()}
