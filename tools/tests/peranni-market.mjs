// tools/release/withbrowser.sh node tools/tests/peranni-market.mjs <local build> [output prefix]
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {startServer} from '../build/serve.mjs';
import {peranni} from '../../src/streetlife/peranni-layout.js';
assert.equal(peranni.length,25);
const edge = (x,z) => Math.abs((x+809.6)*51.1+(z-125.5)*137.8)/Math.hypot(137.8,51.1);
for(const s of peranni){
  for(const a of [-s.w, s.w]){
    assert.ok(edge(...s.at(a,2.48))>3,'ground-level passage');
    assert.ok(edge(...s.at(a,3.42))>2,'sunshades stay clear of the asphalt');
  }
}

const puppeteer=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const browser=await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
const {server,port}=await startServer(resolve(process.argv[2]));
try {
  const page=await browser.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.stack));
  await page.setViewport({width:1152,height:648,isMobile:true,hasTouch:true});
  await page.evaluateOnNewDocument(()=>{
    let seed=42;
    Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    window.__treeAudit=[];
  });
  const pose=async (x,z,h,u,v,y,name)=>{
    await page.evaluate(([x,z,h,u,v,y])=>{
      game.filmCam=c=>{
        c.position.set(x,game.groundY(x,z)+h,z);
        c.lookAt(u,game.groundY(u,v)+y,v);
      };
    },[x,z,h,u,v,y]);
    await new Promise(r=>setTimeout(r,500));
    if(process.argv[3])await page.screenshot({path:process.argv[3]+'-'+name+'.jpg',quality:95});
  };
  for (const hour of [13,22]){
    await page.goto('http://127.0.0.1:'+port+'/?keepgeo&play&clean&fixres&debug&time='+hour+'&weather=clear&help=0&cloud=off&p2p=off&at=-744,101,1.92');
    await page.waitForFunction(()=>window.game?.world && !document.querySelector('#loading:not(.gone)'),{timeout:90000});
    await new Promise(r=>setTimeout(r,2800));
    await pose(-755,105,6,-735,98,0,'route'+hour);
    const booth=peranni[8];
    await pose(...booth.at(-1,7),1.7,booth.x,booth.z,1.42,'detail'+hour);
    if(hour===13)await pose(-740,108,96,-740,100,0,'top');
    const result=await page.evaluate(sites=>{
      const {walls2d,scene,pedestrians}=game;
      const findWall=(x,z)=>walls2d.some(x-.03,z-.03,x+.03,z+.03,
        seg=>Math.hypot(seg[0]-x,seg[1]-z)<.03 && Number.isFinite(seg.top));
      let walls=0,blocked=0,clashes=0;
      const trees=__treeAudit.filter(a=>a[0]===198200 && !a[1].startsWith('far_'));
      for(const b of sites){
        for(let i=0;i<8;i+=2)if(findWall(b.ring[i],b.ring[i+1]))walls++;
        if(!pedestrians.walkAt(b.x,b.z))blocked++;
        for(const [,,x,z] of trees) {
          const u=(x-b.x)*b.cos-(z-b.z)*b.sin, v=(x-b.x)*b.sin+(z-b.z)*b.cos;
          if(Math.abs(u)<b.w+.45 && v> -2.45 && v<3)clashes++;
        }
      }
      let clear=0;
      for(let x=-791;x<=-708;x++)if(pedestrians.walkAt(x,125.5-(809.6+x)*51.1/137.8))clear++;
      const meshes=scene.children.filter(m=>m.name.startsWith('peranni-')&&m.visible);
      const tris=meshes.reduce((acc,m)=>acc+m.count*m.geometry.index.count/3,0);
      const stock=meshes.reduce((acc,m)=>acc+(m.name==='peranni-stock'?m.count:0),0);
      return {walls,blocked,clear,clashes,stock,tris,draws:meshes.length};
    },peranni.map(({at,...site})=>site));
    console.log(hour,result);
    assert.deepEqual(errors,[]);
    assert.equal(result.walls,100);
    assert.equal(result.blocked,25);
    assert.equal(result.clashes,0);
    assert.equal(result.clear,84);
    assert.equal(result.stock,hour===13?25:0);
    assert.equal(result.draws,hour===13?5:2);
    assert.ok(result.tris<=5800);
  }
} finally {await browser.close();server.close();}
