// tools/release/withbrowser.sh node tools/bench/quay-paving.mjs BUILD [--baseline]
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {startServer} from '../build/serve.mjs';
const puppeteer=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const browser=await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
const {server,port}=await startServer(process.argv[2]);
try{
  for(const [x,z] of [[1158,-1448],[-3040,-10150]]){
    const page=await browser.newPage(), errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.setViewport({width:844,height:390,deviceScaleFactor:2,isMobile:true,hasTouch:true});
    await page.evaluateOnNewDocument(()=>{
      const send=Worker.prototype.postMessage;
      window.jobs=[];
      Worker.prototype.postMessage=function(message,...args){
        if(message?.name==='terrain'){
          const {x0,z0,n,step,pavez}=message.payload;
          const end=(n-1)*step;
          const remote=pavez.filter(p=>p.x1<x0||p.x0>x0+end||p.z1<z0||p.z0>z0+end);
          window.jobs.push({x0,z0,count:pavez.length,remote:remote.length,n});
        }
        return send.call(this,message,...args);
      };
    });
    await page.goto('http://127.0.0.1:'+port+'/?play&debug&clean&fixres&time=13&cloud=off&p2p=off&help=0&at='+x+','+z+',3');
    await page.waitForFunction(()=>window.jobs.length>=10&&!document.querySelector('#loading:not(.gone)'),{timeout:90000});
    const jobs=await page.evaluate(()=>window.jobs);
    const local=jobs.filter(j=>j.x0===Math.floor(x/500)*500&&j.z0===Math.floor(z/500)*500);
    console.log({x,z,jobs:jobs.length,local,remote:jobs.reduce((a,j)=>a+j.remote,0)});
    assert.deepEqual(errors,[]);
    if(!process.argv.includes('--baseline')){
      assert.ok(local.some(j=>j.count>0),'missing local pavement');
      assert.ok(jobs.every(j=>!j.remote),'remote polygon in terrain job');
    }
    await page.close();
  }
}finally{server.close();await browser.close()}
