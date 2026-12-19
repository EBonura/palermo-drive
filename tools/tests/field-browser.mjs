// Run via tools/release/withbrowser.sh node tools/tests/field-browser.mjs dist-stg
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {startServer} from '../build/serve.mjs';
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
const b=await createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core').launch({executablePath:process.env.PD_CHROME,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
const {server,port}=await startServer(resolve(process.argv[2]));
const url=process.argv.includes('--stg')?'https://stg.palermo-drive.it':'http://127.0.0.1:'+port;
try {
  const p=await b.newPage(), errors=[], rows=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.setViewport({width:844,height:390,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  // Only the harness sees the events. Never mix automation with real players.
  await p.exposeFunction('captureEvent',e=>rows.push(...e));
  await p.evaluateOnNewDocument(()=>{
    const request=window.fetch.bind(window);
    window.fetch=(url,options)=>{
      if(typeof url!=='string'||!url.includes('joinlog-stg-'))return request(url,options);
      window.captureEvent(JSON.parse(options.body));
      return Promise.resolve(new Response(null,{status:204,headers:{'X-Report-Seconds':'60'}}));
    };
    const beacon=navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon=(url,data)=>{
      if(!url.includes('joinlog-stg-'))return beacon(url,data);
      window.captureEvent(JSON.parse(data));
      return true;
    };
  });
  if(process.argv.includes('--no-timer')) await p.evaluateOnNewDocument(()=>{
    const proto=WebGL2RenderingContext.prototype, get=proto.getExtension;
    proto.getExtension=function(name) {
      return name==='EXT_disjoint_timer_query_webgl2' ? null : get.call(this,name);
    };
  });
  const waitFor=async f=>{
    for(let i=0;i<240;i++){
      if(rows.some(f))return;
      await new Promise(r=>setTimeout(r,150));
    }
    assert.fail('Missing event. Received '+rows.map(e=>e.t));
  };
  await p.goto(url+'/?play&help=0',{waitUntil:'domcontentloaded',timeout:90000});
  if(!process.argv.includes('--stg')) {
    await p.waitForFunction(()=>!document.querySelector('#loading:not(.gone)'),{timeout:60000});
    assert.equal(rows.length,0);
    assert.deepEqual(errors,[]);
    console.log('Local build did not upload');
  } else {
    await waitFor(e=>e.t==='play');
    await new Promise(r=>setTimeout(r,1200));
    await p.evaluate(()=>{const end=performance.now()+500;while(performance.now()<end){}});
    await new Promise(r=>setTimeout(r,20000));
    await p.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
    await waitFor(e=>e.kind==='random');
    await waitFor(e=>e.kind==='stall');
    if(process.argv.includes('--no-timer')) {
      const sample=rows.find(e=>e.kind==='random');
      assert.ok([0,1].includes(sample.queueBusy) && sample.gpuMs==null);
      console.log('No timer, queue pending:',sample.queueBusy);
    }
    await p.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
    await waitFor(e=>e.t==='batch');
    console.log(rows.map(e=>[e.t,e.kind||'',e.gap||e.ms]));
    if(process.env.PD_FIELD_OUTPUT)writeFileSync(process.env.PD_FIELD_OUTPUT,JSON.stringify(rows));
    assert.deepEqual(errors,[]);
    for(const t of ['boot','ready','draw','play','batch','probe']) assert.ok(rows.some(r=>r.t===t),t);
    assert.ok(rows.every(r=>r.sample===1 && JSON.stringify(r).length<4096));
    assert.ok(rows.some(e=>e.kind==='stall'&&e.gap>=450));
    assert.ok(rows.some(e=>e.cells?.some(c=>c[10]>=450)));
    assert.ok(rows.filter(r=>r.t==='probe').every(e=>Number.isInteger(e.x)&&Number.isInteger(e.mode)&&e.view>=0));
  }
}finally{server.close();await b.close();}
