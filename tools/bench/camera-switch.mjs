// tools/release/withbrowser.sh node tools/bench/camera-switch.mjs <local-build>
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { startServer } from '../build/serve.mjs';
const require = createRequire(resolve('tools/build/package.json'));
const browser = await require('puppeteer-core').launch({
  executablePath:process.env.PD_CHROME, headless:true, args:['--mute-audio','--use-angle=metal','--enable-gpu']
});
const {server,port} = await startServer(resolve(process.argv[2]),'');
try {
  const p = await browser.newPage(), errors = [];
  p.on('pageerror', e=>errors.push(e.message));
  p.on('console', msg=>{if(/Shader Error|GL_INVALID|WebGLProgram:/.test(msg.text()))errors.push(msg.text())});
  await p.setViewport({width:1152,height:648,isMobile:true,hasTouch:true});
  await p.evaluateOnNewDocument(()=>{
    let seed=42;
    Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  });
  await p.goto('http://127.0.0.1:'+port+'/?time=13&weather=clear&clean&help=0&play&fixres&debug&p2p=off&cloud=off&at=1434,243.9,-2.61');
  await p.waitForFunction(()=>window.game?.world&&!document.querySelector('#loading:not(.gone)'),{timeout:100000});
  const samples=await p.evaluate(async()=>{
    const {vehicle:v,renderer:r}=game;
    const now=()=>performance.now(), frame=()=>new Promise(resolve=>requestAnimationFrame(()=>resolve(now())));
    let rec;
    for(const [o,k] of [[r,'compileAsync'],[r,'compile'],[r,'render'],[v,'drawCockpitDisplays']]){
      const orig=o[k];
      if(!orig)continue;
      o[k]=function(...args){
        if(rec && k.startsWith('compile') && args[0]===game.scene)rec.cityCompile=1;
        const t=now();
        try{return orig.apply(this,args)}finally{if(rec)rec[k]=(rec[k]||0)+now()-t}
      };
    }
    const rows=[];
    game.setOnFoot(false);
    for(const model of ['tascia','autobus']){
      if(!v.takeStreetVehicle(model))throw Error(model);
      v.camState.mode=3;
      await new Promise(resolve=>setTimeout(resolve,3000));
      for(let i=0;i<14;i++){
        const t=await frame();
        rec={};
        v.cycleCamera();
        const mode=v.camState.mode;
        rec.press=now()-t;
        const next=await frame();
        rec.first=next-t;
        const result=rec;
        rec=null;
        let prev=next, worst=0;
        for(let j=0;j<10;j++){const end=await frame();worst=Math.max(worst,end-prev);prev=end}
        result.follow=worst;
        rows.push({model,mode,...Object.fromEntries(Object.entries(result).map(([k,val])=>[k,+val.toFixed(1)]))});
      }
    }
    return rows;
  });
  console.table(samples);
  assert.deepEqual(errors,[]);
  for (const row of samples) assert.ok(!row.cityCompile,'Camera switch compiled the entire city');
  for(let i=0;i<samples.length;i++)assert.equal(samples[i].mode,(i+4)%7);
}finally{await browser.close();server.close()}
