// tools/release/withbrowser.sh node tools/tests/venue-recovery.mjs
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
const require=createRequire(resolve('tools/build/package.json'));
const exportsFor={
  'job-zsazsa':'[venueMap(1024,1024,atlas,4),venueMap(1024,512,atlasOff,4)]',
  dancehall:'[speakerTex(0),speakerTex(1),speakerTex(2),bannerTex()]',
  newbookclub:'[stationery().map]',
  peranni:'[enamel()]'
};
const bundle=await require('esbuild').build({
  stdin:{resolveDir:process.cwd(),contents:`
    export * as T from 'three';
    export {releaseCanvas,setCanvasRenderer} from './src/render/texture-engine.js';
    ${Object.keys(exportsFor).map((name,i)=>"export {fixture as make"+i+"} from './src/"+(i?'streetlife':'jobs')+"/"+name+".js'").join(';')}`},
  plugins:[{name:'painters',setup(b){
    b.onLoad({filter:/\/(job-zsazsa|dancehall|newbookclub|peranni)\.js$/},async({path})=>{
      const key=path.split('/').pop().slice(0,-3);
      return {contents:await readFile(path,'utf8')+'\nexport function fixture(){return '+exportsFor[key]+'}'};
    });
  }}],
  define:{'import.meta.url':'"http://localhost/src/core/asset-url.js"'},
  write:false,bundle:true,globalName:'venue',nodePaths:[resolve('tools/build/node_modules')]
});
const browser=await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true,args:['--use-angle=metal','--enable-gpu']});
try {
  const p=await browser.newPage(), errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.setContent('<canvas id="view"></canvas>');
  await p.evaluate(()=>{window.PALERMO_DATA={bounds:[0,0,1,1]}});   // core.js reads the city's data as it loads
  await p.addScriptTag({content:bundle.outputFiles[0].text});
  assert.deepEqual(errors,[]);
  const stats=await p.evaluate(async()=>{
    const canvas=document.getElementById('view');
    const r=new venue.T.WebGLRenderer({canvas});
    const maps=[...venue.make0(),...venue.make1(),...venue.make2(),...venue.make3()];
    let early=0;
    venue.setCanvasRenderer({initTexture(){early++},getContext:()=>r.getContext()});
    const twoFrames=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
    const bytes=()=>maps.reduce((sum,t)=>sum+4*t.image.width*t.image.height,0);
    const pixels=()=>maps.map(({image:c})=>c.toDataURL());
    const before=bytes(), original=pixels();
    await twoFrames();
    for(const t of maps)r.initTexture(t);
    const uploaded=bytes();
    async function cycle(){
      const wait=event=>new Promise((done,reject)=>{
        const timer=setTimeout(()=>reject(Error(event)),10000);
        canvas.addEventListener(event,()=>{clearTimeout(timer);done()},{once:true});
      });
      const lost=wait('webglcontextlost');
      r.forceContextLoss(); await lost; await new Promise(done=>setTimeout(done,250));
      const restored=wait('webglcontextrestored');
      r.forceContextRestore(); await restored; await twoFrames();
    }
    await cycle();
    const matches=pixels().map((s,i)=>s===original[i]);
    for(const t of maps)r.initTexture(t);
    const restored=bytes();
    for(const t of maps)venue.releaseCanvas(t);
    await cycle();
    return {before,uploaded,matches,restored,early,released:bytes()};
  });
  console.log(stats);
  assert.deepEqual(errors,[]);
  assert.deepEqual(stats,{before:8847360,uploaded:32,matches:Array(8).fill(true),restored:32,early:0,released:0});
} finally { await browser.close(); }
