// Run against a packaged build or a staging URL with PD_CHROME set.
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const [target='dist',out]=process.argv.slice(2);
const server=target.startsWith('https:') ? null : await startServer(resolve(target),'');
const url=server ? 'http://127.0.0.1:'+server.port : target;
if(out) mkdirSync(out,{recursive:true});
const pp=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const browser=await pp.launch({executablePath:process.env.PD_CHROME,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
try {
  const p=await browser.newPage(), errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.setViewport({width:956,height:440,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await p.goto(url+'/?debug&play&time=23&at=-729.6,-944.3,0&cash=125&help=0&p2p=off&cloud=off',{waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>window.game?.vendors && !document.querySelector('#loading:not(.gone)'),{timeout:60000});
  const visit=()=>p.evaluate(()=>{
    const {x,z}=game.vendors.all.find(v=>v.id==='pub:krust');
    Object.assign(game.car,{x,z,vx:0,vz:0});
  });
  await visit();
  await p.waitForSelector('#sp-stop.paired',{visible:true,timeout:10000});
  await p.waitForSelector('#speed',{visible:true});
  await p.evaluate(()=>game.setOnFoot(true));
  await p.waitForSelector('html.pd-foot');
  await new Promise(r=>setTimeout(r,1200));
  await visit();
  await p.waitForSelector('#sp-stop.paired',{visible:true,timeout:10000});
  for (const width of [956,667]){
    await p.setViewport({width,height:width===956 ? 440:375,isMobile:true,hasTouch:true,deviceScaleFactor:2});
    await new Promise(r=>setTimeout(r,550));
    const result=await p.evaluate(()=>{
      const rect=q=>document.querySelector(q).getBoundingClientRect();
      const a=rect('#pd-drink button'),b=rect('#sp-vendor');
      return {label:document.querySelector('#sp-stop').innerText, speed:rect('#speed').width, cash:rect('#pd-wallet').width,
        separate:a.right<=b.left && Math.abs(a.y-b.y)<2, h:Math.min(a.height,b.height)};
    });
    console.log(width,result);
    assert.ok(!result.speed && result.cash && result.separate && result.h>=44);
    assert.match(result.label,/Krust/i);
    assert.match(result.label,/Moretti/i);
    if(out)await p.screenshot({path:resolve(out,'pub-'+width+'.jpg'),quality:92});
  }
  const drinks=()=>p.evaluate(()=>game.spisa.glasses());
  const n=await drinks();
  await p.tap('#pd-drink button');
  assert.ok(await drinks()>n);
  const after=await drinks();
  await p.tap('#sp-vendor');
  await p.waitForFunction(()=>game.spisaUI.mode()==='shop',{timeout:3000});
  assert.equal(await drinks(),after);
  assert.deepEqual(errors,[]);
} finally { await browser.close(); server?.server.close(); }
