// tools/release/withbrowser.sh node tools/tests/loading-preview.mjs
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {startServer} from '../build/serve.mjs';
const require=createRequire(resolve('tools/build/package.json'));
const browser=await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const {server,port}=await startServer(resolve('.'),'');
try{
  for(const still of [true,false]){
    const p=await browser.newPage(), errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.emulateMediaFeatures([{name:'prefers-reduced-motion',value:still?'reduce':'no-preference'}]);
    await p.setRequestInterception(true);
    p.on('request',r=>r.isNavigationRequest()?r.respond({contentType:'text/html',body:'<style>canvas{width:180px}</style><div id="lsq"></div><div id="loading"><div id="tip"></div></div>'}):r.continue());
    await p.goto('http://127.0.0.1:'+port+'/preview.html?lang=en');
    await p.evaluate(()=>{
      const proto=WebGLRenderingContext.prototype,draw=proto.drawArrays;
      window.draws=0;
      proto.drawArrays=function(...args){window.draws++;return draw.apply(this,args)};
    });
    await p.addScriptTag({path:resolve('src/loading-tips.js')});
    await p.waitForFunction(()=>window.draws>0,{timeout:8000});
    const counts=await p.evaluate(async()=>{
      const wait=()=>new Promise(res=>setTimeout(res,200)),initial=window.draws;
      await wait();
      const first=window.draws;
      await pdLoading.content(false);
      const hidden=window.draws;
      await wait();
      const later=window.draws;
      await pdLoading.content(true);
      await wait();
      return {initial,first,hidden,later,again:window.draws};
    });
    assert.deepEqual(errors,[]);
    console.log({still,counts});
    assert.equal(counts.hidden,counts.later);
    assert.ok(counts.again>counts.later);
    if(still)assert.equal(counts.first,1);
    else assert.ok(counts.first>counts.initial);
    await p.close();
  }
}finally{server.close();await browser.close()}
