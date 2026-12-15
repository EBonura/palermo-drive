// tools/release/withbrowser.sh node tools/bench/prickly-pear.mjs BUILD
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {startServer} from '../build/serve.mjs';
const puppeteer=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const browser=await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
const {server,port}=await startServer(process.argv[2]);
async function check(tile,at,minimum){
  const [x0,z0]=tile.split("_").map(n=>Number(n)*500);
  const page=await browser.newPage();
  await page.setViewport({width:844,height:390,isMobile:true,hasTouch:true});
  await page.goto('http://127.0.0.1:'+port+'/?play&debug&clean&help=0&time=13&weather=clear&cloud=off&p2p=off&at='+at+',0');
  await page.waitForFunction(()=>window.game?.world&&!document.querySelector('#loading:not(.gone)'),{timeout:90000});
  await page.waitForFunction(()=>game.world.visiblePending()===0,{timeout:90000});
  const plants=await page.evaluate((x0,z0)=>{
    const list=[];
    game.scene.traverse(o=>{
      const a=o.geometry?.attributes.plant,b=o.geometry?.attributes.plantTint;
      if(!a||!b)return;
      for(let i=0;i<a.count;i++)if([10,11].includes(b.getW(i))){
        const x=a.getX(i),z=a.getZ(i);
        if(x>x0+3&&x<x0+497&&z>z0+3&&z<z0+497)list.push([x,z,a.getW(i),b.getW(i)]);
      }
    });
    return list;
  },x0,z0);
  await page.close();
  const {fences}=JSON.parse(readFileSync('world/tiles/'+tile+'.json'));
  const hits=[];
  for(const [x,z,h,id] of plants) {
    let min=Infinity;
    for(const {p} of fences) for(let i=2;i<p.length;i+=2){
      const dx=p[i]-p[i-2],dz=p[i+1]-p[i-1],u=x-p[i-2],v=z-p[i-1];
      const t=Math.max(0,Math.min(1,(u*dx+v*dz)/(dx*dx+dz*dz||1)));
      min=Math.min(min,Math.hypot(u-t*dx,v-t*dz));
    }
    if(min<h*.5-.01)hits.push({x,z,h,id,min});
  }
  console.log({tile,plants:plants.length,hits:hits.length,samples:hits.slice(0,2)});
  assert.ok(plants.length>=minimum);
  assert.equal(hits.length,0);
}
try {
  await check('-7_-15','-3038,-7428',400);
  await check('-15_-20','-7371,-9566',150);
} finally {await browser.close();server.close()}
