// tools/release/withbrowser.sh node tools/bench/savoia.mjs BUILD
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {startServer} from '../build/serve.mjs';
const puppeteer=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const browser=await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
const {server,port}=await startServer(process.argv[2]);
try{
 for(const [j,pos] of [[-15,'-2305,-7070'],[-16,'-2445,-7880'],[-14,'-2240,-6855']]){
  const page=await browser.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&/shader|WebGL|world.*task/i.test(m.text()))errors.push(m.text())});
  await page.setViewport({width:844,height:390,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  await page.goto('http://127.0.0.1:'+port+'/?play&debug&clean&fixres&time=13&cloud=off&p2p=off&weather=clear&help=0&at='+pos+',-2.87');
  await page.waitForFunction(j=>window.__props&&!document.querySelector('#loading:not(.gone)')&&
    [...__props.jobs.values()].some(o=>o.t.i===-5&&o.t.j===j&&o.phase===3),{timeout:90000},j);
  await new Promise(r=>setTimeout(r,1000));
  const data=await page.evaluate(j=>{
    const job=[...__props.jobs.values()].find(o=>o.t.i===-5&&o.t.j===j);
    const props=job.colls.filter(c=>/^(hedge|holm|holm_b)$/.test(c.model)).map(c=>[c.model,c.x,c.z,c.rot,c.s]);
    const {calls,triangles}=game.renderer.info.render;
    return {props,calls,triangles};
  },j);
  const roads=JSON.parse(readFileSync('world/tiles/-5_'+j+'.json')).roads.filter(r=>r.n==='Viale Margherita di Savoia'&&r.o&&r.l===2);
  function dist(x,z,p){
    let best=Infinity;
    for(let i=2;i<p.length;i+=2){
      const dx=p[i]-p[i-2],dz=p[i+1]-p[i-1],a=x-p[i-2],b=z-p[i-1];
      const f=Math.min(1,Math.max(0,(dx*a+dz*b)/(dx*dx+dz*dz||1)));
      best=Math.min(best,Math.hypot(a-f*dx,b-f*dz));
    }
    return best;
  }
  let trunks=0,hedges=0,gap=Infinity;
  for(const [model,x,z,rot,s] of data.props) {
    const distances=roads.map(r=>dist(x,z,r.p)).sort((a,b)=>a-b);
    if(distances[0]>10) continue;
    if(model!=='hedge'){trunks++;continue;}
    hedges++;
    assert.ok(distances[1]<5,'not between roads');
    for(const t of [-1,0,1])for(const r of roads){
      gap=Math.min(gap,dist(x+t*s*Math.cos(rot),z-t*s*Math.sin(rot),r.p)-.5*s-r.cw/2);
    }
  }
  console.log({j,trunks,hedges,gap,calls:data.calls,triangles:data.triangles});
  assert.deepEqual(errors,[]);
  if(!process.argv.includes('--baseline'))assert.ok(hedges>10&&trunks>=5&&gap>.1);
  await page.close();
 }
}finally{server.close();await browser.close()}
