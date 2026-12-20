// Local built game only. No live play log, relay or purchases.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { startServer } from '../build/serve.mjs';

const [target='dist',out]=process.argv.slice(2);
if(out) mkdirSync(out,{recursive:true});
const {server,port}=await startServer(resolve(target),'');
const pp=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const browser=await pp.launch({executablePath:process.env.PD_CHROME,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
try {
  const p=await browser.newPage(), errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.setViewport({width:844,height:390,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await p.goto('http://127.0.0.1:'+port+'/?debug&play&time=21&weather=clear&at=-729.6,-944.3,0&help=0&p2p=off&cloud=off',{waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>window.game?.spisa && !document.querySelector('#loading:not(.gone)'),{timeout:65000});
  const read=()=>p.evaluate(()=>{
    const root=document.querySelector('#sp-timers');
    return {arc:Number(root.querySelector('.sp-wear')?.getAttribute('stroke-dashoffset')),
      count:root.querySelectorAll('em i').length, clock:root.querySelector('time')?.textContent,
      level:game.drunk.level, glasses:game.spisa.glasses()};
  });
  const shot=async label=>{
    if(!out)return;
    await p.screenshot({path:resolve(out,label+'.jpg'),quality:93});
    await p.locator('#sp-timers').wait();
    await (await p.$('#sp-timers')).screenshot({path:resolve(out,label+'-detail.png')});
  };
  await p.evaluate(()=>game.drunk.setUnits(2.5));
  await p.waitForSelector('#sp-timers .sp-wear',{visible:true});
  const mid=await read();
  console.log(mid);
  assert.equal(mid.count,3);assert.equal(mid.glasses,3);
  assert.ok(mid.arc>=50 && mid.arc<60 && mid.level>0);
  await shot('half');
  await p.evaluate(()=>game.drunk.setUnits(2.02));
  await p.waitForFunction(()=>document.querySelectorAll('#sp-timers em i').length===2);
  const next=await read();
  console.log(next);
  assert.ok(next.arc<6 && next.glasses===2);
  await shot('tick');
  await p.evaluate(()=>game.spisa.drink(-1));
  await p.waitForFunction(()=>document.querySelectorAll('#sp-timers em i').length===1);
  await p.evaluate(()=>game.drunk.setUnits(.01));
  await p.waitForFunction(()=>!document.querySelector('#sp-timers .sp-wear'));
  const sober=await read();
  console.log(sober);
  assert.equal(sober.level,0);assert.equal(sober.glasses,0);assert.equal(sober.count,0);
  assert.deepEqual(errors,[]);
} finally { await browser.close();server.close(); }
