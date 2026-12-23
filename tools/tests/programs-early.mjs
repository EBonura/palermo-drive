// tools/release/withbrowser.sh node tools/tests/programs-early.mjs [dist]
// No shader program is drawn with before the driver says it is there, from the title to the first drive, and none is deleted while others are being linked: on an iPhone either waits for the whole queue, and at
// 15 s the graphics are lost (docs/PERF.md, "Shaders the first picture does not need"). The driver is played by a slow one: each program is there 150 ms after the one before it.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';import {resolve} from 'node:path';
import {startServer} from '../build/serve.mjs';
const pp=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const s=await startServer(resolve(process.argv[2]||'dist'),'');
const b=await pp.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist','--mute-audio']});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
for(const [q,drive] of [['time=13&weather=clear',true],['time=23&weather=rain',false]]){
  const p=await b.newPage();await p.setViewport({width:844,height:390,deviceScaleFactor:1,isMobile:true,hasTouch:true});
  await p.evaluateOnNewDocument(()=>{Error.stackTraceLimit=20;
    const P=WebGL2RenderingContext.prototype,{linkProgram:l,useProgram:u,getProgramParameter:g,deleteProgram:d}=P,there=new WeakMap(),used=new WeakSet(),st=window.__st={early:[],deleted:[],links:0};let free=0;
    const by=()=>new Error().stack.split('\n').slice(3,14).map(t=>t.trim().split(' (')[0].slice(3)).join(' < ');
    P.linkProgram=function(x){st.links++;free=Math.max(free,performance.now())+150;there.set(x,free);return l.call(this,x);};
    P.getProgramParameter=function(x,k){return k===0x91B1?performance.now()>=(there.get(x)||0):g.call(this,x,k);};
    P.useProgram=function(x){if(x&&!used.has(x)){used.add(x);const w=there.get(x)-performance.now();if(w>0)st.early.push(Math.round(w)+' ms: '+by());}return u.call(this,x);};
    P.deleteProgram=function(x){if(free>performance.now())st.deleted.push(by());return d.call(this,x);};});
  await p.goto(`http://127.0.0.1:${s.port}/?help=0&cloud=off&p2p=off&${q}`,{waitUntil:'domcontentloaded',timeout:120000});
  await p.waitForFunction(()=>document.querySelector('#loading')?.classList.contains('out'),{timeout:240000});const lift=await p.evaluate(()=>window.__st.links);
  if(drive){   // as fast as a thumb can: every tap as soon as the cover before it is gone
    for(const t of ['[data-do=drive]','offline','[data-do=welGo]','[data-do=viewList]','[data-pt]']){
      const ok=await p.evaluate(t=>{const e=[...document.querySelectorAll(t==='offline'?'button':t)].find(e=>e.offsetParent&&(t!=='offline'||/^offline$/i.test(e.textContent.trim())));if(!e)return false;
        for(const k of ['pointerdown','pointerup','click'])e.dispatchEvent(new PointerEvent(k,{bubbles:true,isPrimary:true,pointerId:1}));return true;},t);
      assert.ok(ok,'no button '+t);await wait(900);await p.waitForFunction(()=>!document.querySelector('.pd-tr.on'),{timeout:60000});}
    assert.ok(await p.evaluate(()=>!document.documentElement.classList.contains('pd-title')),'not driving');await wait(12000);
  }else await wait(40000);
  const r=await p.evaluate(()=>window.__st);console.log(q,lift,'programs linked at the lift,',r.links,'at the end,',r.early.length,'used early,',r.deleted.length,'deleted in the queue');
  assert.deepEqual(r.early,[]);assert.deepEqual(r.deleted,[]);await p.close();
}
b.process().kill('SIGKILL');process.exit(0);
