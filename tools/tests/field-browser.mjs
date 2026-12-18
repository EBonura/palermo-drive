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
  const p=await b.newPage(), errors=[], requests=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('request',r=>{if(r.url().includes('joinlog'))requests.push(r.url());});
  await p.setViewport({width:844,height:390,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  await p.goto(url+'/?field=sample&debug&play&help=0&cloud=off&p2p=off',{waitUntil:'domcontentloaded',timeout:90000});
  const events=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('pd-field-preview')||'[]'));
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('pd-field-preview')||'[]').some(e=>e.t==='play'),{timeout:60000});
  await new Promise(r=>setTimeout(r,1200));
  await p.evaluate(()=>{const end=performance.now()+500;while(performance.now()<end){}});
  await p.waitForFunction(()=>JSON.parse(localStorage.getItem('pd-field-preview')).some(e=>e.kind==='random'),{timeout:27000});
  await new Promise(r=>setTimeout(r,2400));
  await p.goto(url+'/field.html',{waitUntil:'networkidle0'});
  const rows=await events();
  console.log(rows.map(e=>[e.t,e.kind||'',e.gap||e.ms]));
  if(process.env.PD_FIELD_OUTPUT)writeFileSync(process.env.PD_FIELD_OUTPUT,JSON.stringify(rows));
  assert.deepEqual(errors,[]);
  assert.deepEqual(requests,[]); // Automated visits cannot enter shared metrics.
  for(const t of ['boot','ready','draw','play','batch','probe']) assert.ok(rows.some(r=>r.t===t),t);
  assert.ok(rows.every(r=>JSON.stringify(r).length<4096));
  assert.ok(rows.some(e=>e.kind==='stall'&&e.gap>=450));
  assert.ok(rows.some(e=>e.cells?.some(c=>c[10]>=450)));
  assert.ok(rows.filter(r=>r.t==='probe').every(e=>Number.isInteger(e.x)&&Number.isInteger(e.mode)&&e.view>=0));
  await p.setViewport({width:390,height:844,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  await p.waitForSelector('#map rect',{timeout:5000});
  console.log(await p.evaluate(()=>document.querySelector('#results').innerText.slice(0,350)));
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
}finally{server.close();await b.close();}
