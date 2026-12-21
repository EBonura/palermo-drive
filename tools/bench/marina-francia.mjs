// PD_CHROME=... node tools/bench/marina-francia.mjs dist-stg [label] [pixels|timing]
// Compare fixed views and a slow lateral sweep. Use the same two poses and
// CPU slowdown as the 21 December street review. No relay or analytics.
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { startServer } from '../build/serve.mjs';
import { CHROME } from '../build/browser.mjs';
import { measureFrames } from '../perf/drives.mjs';

const [root='dist-stg',label='run',mode='timing'] = process.argv.slice(2);
const sites = [
  ['Francia', -3425.1,-4365.1, .9238795325112867,-.3826834323650897,29,-2,2.9,1.76],
  ['Marina', 590.6,-200.55, .9365540642767594,.35052315855972166,18,0,2.1,5]
];
const pp = createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const browser = await pp.launch({executablePath:CHROME,args:['--mute-audio','--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']});
const {server,port} = await startServer(resolve(root),'');
const wait = ms => new Promise(done => setTimeout(done,ms));
try {
  const p=await browser.newPage(), errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.setViewport({width:844,height:390,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await p.evaluateOnNewDocument(()=>localStorage.setItem('palermoDrive.tapes.v1',JSON.stringify(['sessanta-porta-nuova'])));
  await p.goto(`http://127.0.0.1:${port}/?play&debug&fixres&clean&help=0&at=-638,-2815,0&time=13&weather=clear&cloud=off&p2p=off`);
  await p.waitForFunction(()=>window.game?.lean&&!document.querySelector('#loading:not(.gone)'),{timeout:90000});
  const cdp=await p.createCDPSession();
  for (const site of sites) {
    const name=site[0];
    await p.evaluate(([,x,z,n,m,d,lat,y0,y1])=>{
      window.arrived=false;
      game.world.teleport(x+n*22,z+m*22,()=>{
        game.placeAt(x+n*22,z+m*22,Math.atan2(-n,-m));
        const y=game.groundY(x,z);
        window.pose=(cam,offset)=>{
          cam.position.set(x+n*d+(lat+offset)*m,y+y0,z+m*d-(lat+offset)*n);
          cam.lookAt(x,y+y1,z);
        };
        game.filmCam=cam=>pose(cam,window.sweep?6*Math.sin((performance.now()-window.sweep)*Math.PI/3000):0);
        window.arrived=true;
      });
    },site);
    await p.waitForFunction(()=>window.arrived&&game.world.visiblePending()===0,{timeout:90000});
    await wait(3500);
    if(mode==='pixels'){
      const report = await p.evaluate(()=>{
        const {renderer:r,camera:c,scene,lean}=game,gl=r.getContext();
        const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
        const a=new Uint8Array(w*h*4),b=new Uint8Array(a.length);
        const now=performance.now(),date=Date.now(),saved=Date.now;
        Object.defineProperty(performance,'now',{value:()=>now,configurable:true});
        Date.now=()=>date;
        let comparisons=0, reused=0;
        function sample(full,pixels) {
          lean.retestStatics=full;
          r.render(scene,c);
          if(!pixels)return;
          gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
          const {tested,hidden,outside,runTris,runWhole,reusedTests}=lean.stats();
          if(!full)reused+=reusedTests;
          return [tested,hidden,outside,runTris,runWhole].join('/');
        }
        try {
          for(const offset of [-6,-2,0,3,6,0]){
            pose(c,offset);
            sample(false);
            if(lean.stats().reusedTests)throw Error('Stale camera test');
            // A shadow map can complete during a pair. Retry between the
            // same two simulation ticks, with identical camera and time.
            for(let i=0;i<4;i++){
              sample(true);sample(false);
              const warm=sample(false,a),fresh=sample(true,b);
              if(warm===fresh&&a.every((v,j)=>v===b[j]))break;
              if(i===3)throw Error('Pixels or range totals changed at '+offset+' '+warm+' '+fresh);
            }
            comparisons++;
          }
          return {w,h,comparisons,reused,error:gl.getError(),valid:a.some(v=>v!==255&&v!==a[0])};
        }finally{delete performance.now;Date.now=saved;lean.retestStatics=false}
      });
      console.log(JSON.stringify({name,label,...report}));
      assert.ok(report.valid&&report.reused>0&&report.error===0);
    }else{
      await cdp.send('Emulation.setCPUThrottlingRate',{rate:4});
      await wait(3500);
      for(const camera of ['fixed','sweep']){
        if(camera==='sweep')await p.evaluate(()=>window.sweep=performance.now());
        const start=await p.evaluate(()=>game.lean.stats());
        const {fps,p50,p95,render,calls,triangles,over50}=await p.evaluate(measureFrames,6);
        const end=await p.evaluate(()=>game.lean.stats());
        const leaf=+((end.leafT-start.leafT)/(end.fr-start.fr)).toFixed(3);
        console.log(JSON.stringify({name,label,camera,fps,p50,p95,render,calls,triangles,over50,leaf}));
        if(camera==='sweep')assert.ok(!end.reusedTests);
      }
      await p.evaluate(()=>window.sweep=0);
      await cdp.send('Emulation.setCPUThrottlingRate',{rate:1});
    }
    assert.deepEqual(errors,[]);
  }
} finally {await browser.close();server.close()}
