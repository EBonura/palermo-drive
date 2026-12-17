// Feed a fixed 108 km/h centreline trajectory into physics and the chase
// camera. This isolates tunnel clearance from steering and player input.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {startServer} from '../build/serve.mjs';
const p=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const {port,server}=await startServer(process.argv[2]);
const browser=await p.launch({executablePath:process.env.PD_CHROME,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
try{
 const page=await browser.newPage();
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.setViewport({width:960,height:540});
 await page.goto('http://127.0.0.1:'+port+'/?play&debug&clean&help=0&fixres&peds=0&traffic=0&p2p=off&time=11&at=-8170,-9200,0',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.game?.world&&!document.querySelector('#loading:not(.gone)')&&!window.game.world.visiblePending(),{timeout:90000});
 await new Promise(r=>setTimeout(r,2400));
 for(const a of JSON.parse(fs.readFileSync('world/tiles/-17_-19.json')).structs.filter(a=>a.id.startsWith('t338485'))){
 const {stats,shots}=await page.evaluate(a=>{
  const g=window.game,c=g.car,p=a.p,shots=[],stats=[];
  const D=[0];for(let i=2;i<p.length;i+=2)D.push(D.at(-1)+Math.hypot(p[i]-p[i-2],p[i+1]-p[i-1]));
  const at=d=>{
    let k=1;while(k<D.length-1&&d>D[k])k++;
    const t=(d-D[k-1])/(D[k]-D[k-1]),i=k*2;
    return [p[i-2]+(p[i]-p[i-2])*t,p[i-1]+(p[i+1]-p[i-1])*t,Math.atan2(p[i]-p[i-2],p[i+1]-p[i-1])];
  };
  g.placeAt(...at(-15));g.keys.KeyW=true;
  for(let d=-15;d<D.at(-1)+15;d+=.25){
   const [x,z,th]=at(d);
   Object.assign(c,{x,z,th,vx:30*Math.sin(th),vz:30*Math.cos(th)});
   g.physics(1/120);g.updateCamera(1/120);
   const floor=g.hooks.level(c.x,c.z,1e9),y=g.groundY(c.x,c.z)+c.lift;
   const diff=y-(a.y0+(a.y1-a.y0)*d/D.at(-1));
   if(d%2===0)stats.push([d,+diff.toFixed(2),+(g.camera.position.y-y).toFixed(2),+(c.scrape||0).toFixed(2),+(floor-y).toFixed(2)]);
   if([0,35,160,305].includes(d)){
    const m=g.camera;m.position.set(x,y+1.65,z);m.lookAt(...[x+20*Math.sin(th),y+1.5,z+20*Math.cos(th)]);
    g.renderer.render(g.scene,m);shots.push([d,g.renderer.domElement.toDataURL('image/jpeg',.93).split(',')[1]]);
   }
  }
  return {stats,shots};
 },a);
 const prefix='data/reconstruction/'+a.id+'-'+process.argv[3];
 fs.writeFileSync(prefix+'.json',JSON.stringify(stats));
 for(const [d,img] of shots)fs.writeFileSync(prefix+d+'.jpg',Buffer.from(img,'base64'));
 const core=stats.filter(s=>s[0]>60&&s[0]<270);
 const heights=core.map(s=>s[2]),range=Math.max(...heights)-Math.min(...heights);
 console.log(a.id,'chase height range',range.toFixed(2));
 assert.deepEqual(errors,[]);
 if(process.argv[3]!=='before'){
   assert.ok(range<.25,'chase camera changed height under the hill');
   assert.ok(core.every(s=>s[4]!==null&&Math.abs(s[4])<.2&&!s[3]),'car lost contact or hit a wall');
 }
 }
}finally{await browser.close();server.close()}
