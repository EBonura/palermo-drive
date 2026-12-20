// PD_CHROME=... node tools/perf/pitch-litter.mjs <git revision>
// Compare identical stadium frames on both versions in the same browser.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
const require=createRequire(resolve('tools/build/package.json'));
const file='src/environment/wind-litter.js';
const base=process.argv[2]||'HEAD';
const bundles=[execFileSync('git',['show',base+':'+file],{encoding:'utf8'}),readFileSync(file,'utf8')].map((contents,i)=>
  require('esbuild').buildSync({stdin:{contents,resolveDir:resolve('src/environment')},bundle:true,
    globalName:'version'+i,write:false,nodePaths:[resolve('tools/build/node_modules')]}).outputFiles[0].text);
const browser=await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true,
  args:['--disable-gpu','--js-flags=--expose-gc']});
try {
  const page=await browser.newPage();
  await page.setRequestInterception(true);
  page.on('request',r=>r.respond({contentType:'text/html',body:'<!doctype html>'}));
  await page.goto('http://localhost/');
  await page.evaluate(()=>window.PALERMO_DATA={bounds:[-20000,-20000,20000,20000]});
  for(const content of bundles)await page.addScriptTag({content});
  const cdp=await page.createCDPSession();
  await page.evaluate(()=>{
    window.prepare=(index)=>{
      let mesh,reads=0;
      const car={x:-1666,z:-4097,vx:0,vz:0};
      const sim=window['version'+index].createWindLitter({scene:{add:o=>mesh=o},car,
        groundY:()=>{reads++;return 39.3;},floorY:()=>39.3,isLand:()=>true,walls2d:{some:()=>false}});
      window.step=function samplePitch(frames){
        reads=0;
        const then=performance.now();
        for(let i=0;i<frames;i++)sim.update(1/60);
        return {ms:performance.now()-then,reads,visible:mesh.visible,count:mesh.count};
      };
      step(500);
      gc();
    };
  });
  const measured=[[],[]];
  for(const index of [0,1,1,0,1,0,0,1]){
    await page.evaluate(i=>prepare(i),index);
    await cdp.send('HeapProfiler.startSampling',{samplingInterval:4096,includeObjectsCollectedByMajorGC:true,includeObjectsCollectedByMinorGC:true});
    const frames=2400;
    const result=await page.evaluate(n=>step(n),frames);
    const {profile}=await cdp.send('HeapProfiler.stopSampling');
    let bytes=0;
    function walk(node,inside=false){
      const step=inside||node.callFrame.functionName==='samplePitch';
      if(step)bytes+=node.selfSize;
      for(const child of node.children)walk(child,step);
    }
    walk(profile.head);
    assert.equal(result.visible,false);
    assert.equal(result.count,0);
    const record={us:Math.round(result.ms/frames*10000)/10,bytes:Math.round(bytes/frames),reads:result.reads/frames};
    measured[index].push(record);console.log(index?'local':base,record);
  }
  for(const [i,rows] of measured.entries()){
    const median=k=>{const r=rows.map(row=>row[k]).sort((a,b)=>a-b);return (r[1]+r[2])/2;};
    console.log(i?'local':base,'median per pitch frame',median('us'),'µs',median('bytes'),'sampled bytes',median('reads'),'height reads');
  }
}finally{await browser.close();}
