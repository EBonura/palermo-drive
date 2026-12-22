// tools/release/withbrowser.sh node tools/tests/sciarra-reply.mjs <local build>
// Start on the Magione lawn with no network players. One keyboard strike,
// then no player input while the NPC answers. Also test a dodge and a bump.
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';

const puppeteer=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const {server,port}=await startServer(path.resolve(process.argv[2]),'');
let browser;
try {
  browser=await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']});
  for (const test of ['hit','miss','bump']) {
    const p=await browser.newPage(), errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.setViewport({width:1152,height:648,isMobile:true,hasTouch:true});
    await p.goto('http://127.0.0.1:'+port+'/?debug&time=13&weather=clear&help=0&play&fixres&p2p=off&cloud=off&at=776,168,3.14159');
    await p.waitForFunction(()=>window.game?.sfida && !document.querySelector('#loading:not(.gone)') && window.__missions?.newbookclub?.count()===20);
    await p.keyboard.press('e');
    await p.waitForFunction(()=>game.car.onFoot);
    await new Promise(r=>setTimeout(r,2000));   // the slap key does nothing while the player is still getting out
    await p.evaluate(async test=>{
      for (let i=0;i<40;i++) await new Promise(requestAnimationFrame);
      const {car,pedestrians:p,sfida}=game;
      const x=car.x+Math.sin(car.th)*.9,z=car.z+Math.cos(car.th)*.9;
      window.trace={hit:false,miss:false,need:0};
      if (test==='bump') {
        Math.random=()=>.85;   // three slaps, rolled as the bump is taken up
        const detail={v:p.variantsOf('ragazzo')[0],x,z,sure:true,retaliation:false};
        dispatchEvent(new CustomEvent('pd-grudge',{detail}));
        if(!detail.ok) throw Error('Bump not accepted');
      } else {
        const id=p.spawnScripted('ragazzo',x,z);
        if(id<0) throw Error('Scripted slots exhausted');
        p.puppet(id).crowd=true;
      }
      const frame=()=>{
        const g=sfida.runway();
        if(g) {
          trace.need=g.need;
          if (car.sciarraThreat) {
            trace.tier ??= car.sciarraThreat;
            if (trace.tier !== car.sciarraThreat) trace.changed=true;
          }
          if(g.hits) trace.hit=true;
          if(test==='miss' && g.phase==='swing' && !trace.miss) {
            trace.miss=true;
            car.x+=6;
          }
        }
        if(!sfida.active())requestAnimationFrame(frame);
      };
      frame();
    },test);
    if(test!=='bump') await p.keyboard.press('f');
    try {
      if(test==='hit') await p.waitForFunction(()=>game.sfida.active(),{timeout:9000});
      if(test==='miss') await p.waitForFunction(()=>trace.miss && game.sfida.runway()?.phase==='chase',{timeout:5000});
      if(test==='bump') await p.waitForFunction(()=>trace.hit && game.sfida.runway()?.phase==='chase',{timeout:5000});
    } finally {
      console.log(test,await p.evaluate(()=>[trace,game.sfida.runway(),game.sfida.active()]),errors);
    }
    const trace=await p.evaluate(()=>window.trace);
    assert.ok(trace.tier>=1 && trace.tier<=5 && !trace.changed);
    if(test==='hit') {
      const {opponentGuide}=await import('../../src/sciarra/opponent.js');
      await p.waitForSelector('.sf-plate.tgt .sf-opponent',{visible:true,timeout:8000});
      assert.equal(await p.$eval('.sf-plate.tgt .sf-opponent',e=>e.textContent),opponentGuide(trace.tier,false,1).label);
      if(process.argv[3]) await p.screenshot({path:path.join(process.argv[3],'fight.png')});
    }
    assert.equal(trace.need,test==='bump'?3:1);
    assert.equal(trace.hit,test!=='miss');
    assert.deepEqual(errors,[]);
    await p.close();
  }
} finally {
  await browser?.close();
  server.close();
}
