// tools/release/withbrowser.sh node tools/tests/peranni-street.mjs dist [prefix] [--before]
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {startServer} from '../build/serve.mjs';
import {marketAsphalt} from '../../src/roads/peranni-asphalt.js';
import {repairedPaving} from '../../src/roads/monreale-paving.js';

for (let x=-1500; x<=-500; x+=500) for (let z=-500; z<=500; z+=500) {
  assert.equal(!!marketAsphalt(x,z),x===-1000 && z===0);
  assert.equal(repairedPaving(x,z),null);
}
assert.equal(marketAsphalt(-6500,3500),null);
const puppeteer=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const browser=await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
const {server,port}=await startServer(resolve(process.argv[2]));
try {
  const page=await browser.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.setViewport({width:1152,height:648,isMobile:true,hasTouch:true});
  await page.evaluateOnNewDocument(()=>{
    let seed=42;
    Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    window.__treeAudit=[];
  });
  await page.goto('http://127.0.0.1:'+port+'/?keepgeo&play&clean&fixres&debug&time=13&weather=clear&help=0&cloud=off&p2p=off&at=-744,101,1.92');
  await page.waitForFunction(()=>window.game?.world && !document.querySelector('#loading:not(.gone)'),{timeout:90000});
  await page.evaluate(()=>{
    game.filmCam=c=>{
      c.position.set(-755,game.groundY(-755,105)+6,105);
      c.lookAt(-735,game.groundY(-735,98),98);
    };
  });
  await new Promise(r=>setTimeout(r,2800));
  const result=await page.evaluate(()=>{
    const hit=(px,pz,ax,az,bx,bz,cx,cz)=>{
      const ab=(px-ax)*(bz-az)-(pz-az)*(bx-ax);
      const bc=(px-bx)*(cz-bz)-(pz-bz)*(cx-bx);
      const ca=(px-cx)*(az-cz)-(pz-cz)*(ax-cx);
      return (ab>0&&bc>0&&ca>0)||(ab<0&&bc<0&&ca<0);
    };
    const samples=[-794,-771,-751,-724,-706,-688].map(x=>[x,125.5-(809.6+x)*51.1/137.8]);
    const tree=[-695.3,82.8];
    const roots=__treeAudit.filter(a=>a[0]===198200 && Math.hypot(a[2]-tree[0],a[3]-tree[1])<4).map(a=>a.slice(1,4));
    let hole=true, triangles=0;
    game.scene.traverse(m=>{
      if(m.name!=='street_asphalt')return;
      const pos=m.geometry.attributes.position.array, ix=m.geometry.index?.array;
      for(let i=0;i<(ix?.length??pos.length/3);i+=3){
        const a=(ix?.[i]??i)*3,b=(ix?.[i+1]??i+1)*3,c=(ix?.[i+2]??i+2)*3;
        if(Math.abs(pos[a]+740)>95 || Math.abs(pos[a+2]-100)>55)continue;
        triangles++;
        const tri=[pos[a],pos[a+2],pos[b],pos[b+2],pos[c],pos[c+2]];
        if(hit(...tree,...tri))hole=false;
        for(let j=samples.length-1;j>=0;j--)if(hit(...samples[j],...tri))samples.splice(j,1);
      }
    });
    return {missing:samples.length,hole,roots,triangles};
  });
  if(process.argv[3]&&!process.argv[3].startsWith('--')){
    await page.screenshot({path:process.argv[3]+'.jpg',quality:95});
    await page.evaluate(()=>{game.filmCam=c=>{c.position.set(-740,game.groundY(-740,100)+96,108);c.lookAt(-740,game.groundY(-740,100),100)}});
    await new Promise(r=>setTimeout(r,400));
    await page.screenshot({path:process.argv[3]+'-top.jpg',quality:95});
  }
  console.log(result);
  assert.deepEqual(errors,[]);
  assert.equal(result.missing,process.argv.includes('--before')?6:0);
  assert.ok(result.hole);
  assert.ok(result.roots.some(([name,x,z])=>name.startsWith('far_') && x===-695.3 && z===82.8));
  assert.ok(result.roots.some(([name,x,z])=>!name.startsWith('far_') && x===-695.3 && z===82.8));
} finally {await browser.close(); server.close();}
