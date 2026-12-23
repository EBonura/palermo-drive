// tools/release/withbrowser.sh node tools/tests/programs-kept.mjs [dist]
// No shader program is deleted before the loading screen lifts: deleting one waits for all that are still being linked, and WebKit drops the graphics context when that takes 15 s
// (docs/PERF.md, "Shaders nobody waits for").
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';import {resolve} from 'node:path';
import {startServer} from '../build/serve.mjs';
const pp=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const s=await startServer(resolve(process.argv[2]||'dist'),'');
const b=await pp.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist','--mute-audio']});
for(const v of ['calessino','tascia']){
  const p=await b.newPage();
  await p.evaluateOnNewDocument(()=>{const P=WebGL2RenderingContext.prototype,d=P.deleteProgram,l=P.linkProgram;window.__deleted=[];window.__linked=0;
    P.linkProgram=function(x){window.__linked++;return l.call(this,x);};
    P.deleteProgram=function(x){if(document.querySelector('#loading:not(.gone)'))window.__deleted.push(window.__linked+' linked: '+new Error().stack.split('\n').slice(2,14).map(t=>t.trim().split(' (')[0]).join(' < '));return d.call(this,x);};});
  await p.setViewport({width:844,height:390});
  await p.goto(`http://127.0.0.1:${s.port}/?play&debug&help=0&cloud=off&p2p=off&veh=${v}`,{waitUntil:'domcontentloaded',timeout:120000});
  await p.waitForFunction(()=>window.game?.car&&!document.querySelector('#loading:not(.gone)'),{timeout:240000,polling:250});
  const r=await p.evaluate(()=>({linked:window.__linked,deleted:window.__deleted}));
  console.log(v,r.linked,'programs linked,',r.deleted.length,'deleted while loading');
  assert.ok(r.linked>50);assert.deepEqual(r.deleted,[]);await p.close();
}
b.process().kill('SIGKILL');process.exit(0);
