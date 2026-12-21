// Compare generated street collisions across independent page loads.
// node tools/bench/street-replay.mjs dist-stg [runs] [x z]
// PD_REPLAY_MODES=1 cycles through default, local surface masks and no workers.
// PD_REPLAY_STRICT=1 fails on the first changed object or parking slot.
// No multiplayer or analytics. Only the target tile's own completed job
// contributes, so streamed neighbours can't inflate the totals at the edge.
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {startServer} from '../build/serve.mjs';
import {CHROME} from '../build/browser.mjs';

const [path='dist-stg',count='2',x,z]=process.argv.slice(2);
const modes=process.env.PD_REPLAY_MODES==='1'?['','localmasks','workers=off']:[''];
const runs=Number(count);
assert.ok(Number.isInteger(runs) && runs>=2);
// Both museums and the two Kalsa blocks. The Santa Cecilia tile also
// owns the Quattro Canti taxi search, which spans two tile boundaries.
const points=x===undefined?[[-143.661,760.519],[908.579,406.845],[606,-195],[369,170]]:[[Number(x),Number(z)]];
assert.ok(points.flat().every(Number.isFinite));
const pp=createRequire(resolve('tools/build/package.json'))('puppeteer-core');

async function sample(browser,port,x,z,mode=''){
  const context=await browser.createBrowserContext();
  try {
    const p=await context.newPage(),errors=[];
    // Diagnostic only. Ask Chrome for a readback-friendly canvas at
    // the band dimensions used by core/raster-bits.js.
    if(process.env.PD_MASK_READBACK==='1')await p.evaluateOnNewDocument(()=>{
      const prev=HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext=function(kind,options,...args){
        if(kind==='2d' && this.width===1024 && this.height===128)options={...options,willReadFrequently:true};
        return prev.call(this,kind,options,...args);
      };
    });
    p.on('pageerror',e=>errors.push(e.message));
    await p.setViewport({width:844,height:390,isMobile:true,hasTouch:true,deviceScaleFactor:2});
    await p.goto('http://127.0.0.1:'+port+'/?'+(mode?mode+'&':'')+'play&debug&fixres&help=0&p2p=off&cloud=off&time=13&weather=clear&at='+[x,z,0].join(','));
    const coords=[Math.floor(x/500),Math.floor(z/500)];
    const handle=await p.waitForFunction(([i,j])=>{
      if(!window.__props?.jobs)return false;
      for(const job of __props.jobs.values()){
        if(job.t.i===i && job.t.j===j && job.phase===3)return job;
      }
      return false;
    },{timeout:65000},coords);
    const data=await handle.evaluate(job=>{
      const slots=[],fixed=[],order=[];
      for(const c of job.colls){
        // Parking uses the same ID as the game, regardless of a later impact.
        if(c.slot && (c.model==='apetaxi'||c.model==='ape') &&
          (Math.floor(c.x0/500)!==job.t.i||Math.floor(c.z0/500)!==job.t.j))
          throw Error('Ape outside its parking tile '+c.slot);
        if(c.slot)slots.push([c.slot,c.model]);
        else fixed.push([c.model,c.x0.toFixed(3),c.z0.toFixed(3),c.rot0.toFixed(3)].join('/'));
        order.push(c.slot ? c.model+' '+c.slot : fixed.at(-1));
      }
      // Compare how the engine obtained the road mask. Main-thread
      // fallback tiles have no precomputed asphalt lookup on the tile.
      const asphalt=job.t.paintMasks?.asphalt;
      let covered=null;
      if(asphalt){
        covered=0;
        const x0=job.t.i*500,z0=job.t.j*500;
        for(let x=.25;x<500;x+=.5)for(let z=.25;z<500;z+=.5){
          if(asphalt(x0+x,z0+z))covered++;
        }
      }
      return {slots,fixed,order,covered,bake:window.__parkStats?.()};
    });
    assert.deepEqual(errors,[]);
    return data;
  }finally{await context.close()}
}
function compare(a,b){
  const left=new Set(a.fixed),right=new Set(b.fixed);
  const l=new Map(a.slots),r=new Map(b.slots);
  const missing=(from,to)=>[...from.keys()].filter(k=>!to.has(k));
  let at=0;
  while(at<a.order.length && a.order[at]===b.order[at])at++;
  return {asphaltCells:[a.covered,b.covered],
    firstChange:at===a.order.length && at===b.order.length?null:[at,a.order[at],b.order[at]],fixed:[left.size,right.size],removed:missing(left,right).length,added:missing(right,left).length,
    parking:[l.size,r.size],lost:missing(l,r).length,gained:missing(r,l).length,
    changedModel:[...l].filter(([k,v])=>r.has(k)&&r.get(k)!==v).length,
    parkingAtCapture:[a.bake,b.bake],firstLost:missing(l,r)[0],firstGained:missing(r,l)[0]};
}
const {server,port}=await startServer(resolve(path),'');
let browser;
try {
  browser=await pp.launch({executablePath:CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
  for(const [x,z] of points){
    const first=await sample(browser,port,x,z);
    for(let i=2;i<=runs;i++){
      const mode=modes[(i-1)%modes.length];
      const next=await sample(browser,port,x,z,mode);
      const result=compare(first,next);
      console.log(JSON.stringify({x,z,run:i,mode:mode||'default',...result}));
      if(process.env.PD_REPLAY_STRICT==='1'){
        assert.ok(first.order.length>0,'Empty collision tile');
        assert.equal(result.firstChange,null,'Street changed on load '+i+' at '+x+','+z);
      }
    }
  }
}finally{server.close();await browser?.close()}
