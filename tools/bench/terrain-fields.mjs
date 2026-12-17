// tools/release/withbrowser.sh node tools/bench/terrain-fields.mjs BUILD [--baseline]
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {startServer} from '../build/serve.mjs';
const puppeteer=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const browser=await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
const {server,port}=await startServer(process.argv[2]);
try{
  // Replay identical jobs in both modes, detaching output buffers exactly
  // as postMessage does. Include clipped grids and jobs without any roads.
  const req=createRequire(new URL('../build/package.json',import.meta.url));
  const code=req('esbuild').buildSync({stdin:{contents:"export {terrainTask} from './src/city/terrain-task.js'; export {wallShade} from './src/city/street-shade.js';",resolveDir:process.cwd()},
    bundle:true,write:false,format:'iife',globalName:'testTerrain'}).outputFiles[0].text;
  for(const at of ['1158,-1448,3','17.5,0,0','-8069,-8472,0']){
    const page=await browser.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.setViewport({width:844,height:390,deviceScaleFactor:2,isMobile:true,hasTouch:true});
    await page.evaluateOnNewDocument(()=>{
      const send=Worker.prototype.postMessage;
      window.inputs=[];
      Worker.prototype.postMessage=function(msg,...args){
        if(msg?.name==='terrain'&&window.inputs.length<36)window.inputs.push(structuredClone(msg.payload));
        return send.call(this,msg,...args);
      };
    });
    await page.goto('http://127.0.0.1:'+port+'/?play&debug&clean&fixres&time=13&cloud=off&p2p=off&help=0&at='+at);
    await page.waitForFunction(()=>window.inputs.length>=10&&!document.querySelector('#loading:not(.gone)'),{timeout:90000});
    await page.evaluate(code+';window.testTerrain=testTerrain;void 0;');
    const report=await page.evaluate(()=>{
      const stats={jobs:0,configured:0,clipped:0,bytes:0,reduced:0,roads:0,paved:0};
      function match(a,b,key){
        if(!a&&!b)return;
        if(!a||!b||a.constructor!==b.constructor||a.byteLength!==b.byteLength)throw Error(key+' type or length');
        const x=new Uint8Array(a.buffer,a.byteOffset,a.byteLength),y=new Uint8Array(b.buffer,b.byteOffset,b.byteLength);
        for(let i=0;i<x.length;i++)if(x[i]!==y[i])throw Error(key+' byte '+i);
      }
      for(const payload of inputs){
        stats.jobs++;
        if(payload.densityOnly)stats.configured++;
        if(payload.clip)stats.clipped++;
        const run=densityOnly=>{
          const {value,transfer}=testTerrain.terrainTask({...payload,densityOnly});
          const bytes=transfer.reduce((n,b)=>n+b.byteLength,0);
          if(densityOnly)stats.reduced+=bytes;else stats.bytes+=bytes;
          return structuredClone(value,{transfer});
        };
        const a=run(false),b=run(true);
        if(a.rdf)stats.roads++;
        if(a.pvf)stats.paved++;
        for(const k of ['idx','pos','uv','nor','col','pav','yar','rda','start','count','boxes'])match(a[k],b[k],k);
        match(a.pvf?.dens,b.pvf?.dens,'density');
        if(a.pvf)match(testTerrain.wallShade(a.pvf),b.pvf?.shade,'street shade');
        for(const k of ['x0','z0','n'])if(a.pvf?.[k]!==b.pvf?.[k])throw Error('field '+k);
        if(b.rdf||b.pvf?.dist||b.pvf?.dr)throw Error('Leaked scratch field');
      }
      return stats;
    });
    console.log(at,report);
    assert.deepEqual(errors,[]);
    if(!process.argv.includes('--baseline'))assert.equal(report.configured,report.jobs);
    assert.ok(report.reduced<=report.bytes);
    if(at.startsWith('17.'))assert.ok(report.paved&&report.roads&&report.reduced<report.bytes);
    await page.close();
  }
}finally{server.close();await browser.close()}
