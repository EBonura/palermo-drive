import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { startServer } from '../build/serve.mjs';
const pp=createRequire(resolve('tools/build/package.json'))('puppeteer-core');
const root=process.argv[2]||'dist';
const server=root.startsWith('https://') ? null : await startServer(resolve(root),'');
const base=server ? 'http://127.0.0.1:'+server.port : root;
const browser=await pp.launch({executablePath:process.env.PD_CHROME,headless:true,
  args:['--mute-audio','--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});
try {
  const p=await browser.newPage(), errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.setViewport({width:844,height:390,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  for (const variant of ['', '&wanderer=tweed']) {
    await p.goto(base+'/?play&debug&fixres&help=0&time=12&weather=clear&cloud=off&p2p=off&at=331,-241,0'+variant,{waitUntil:'domcontentloaded'});
    await p.waitForFunction(()=>window.__peds?.crowd?.ready && !document.querySelector('#loading:not(.gone)') &&
      game.scene.getObjectByName('crowd-phone')?.count===1,{timeout:65000});
    const result=await p.evaluate(()=>{
      const actor=__peds.scripted.get(__missions.wanderer.id());
      const phone=game.scene.getObjectByName('crowd-phone');
      const [px,py,pz]=phone.instanceMatrix.array.subarray(12,15);
      const shops=game.vendors.all.filter(v=>Math.hypot(v.x-325,v.z+247)<20);
      const grill=shops.find(v=>v.name.includes('Stigghiularu'));
      const cart=shops.find(v=>v.name.includes('Putìa'));
      return {
        fountain:Math.hypot(actor.x-325,actor.z+247),
        phone:Math.hypot(px-actor.x,pz-actor.z), height:py-actor.y,
        visible:phone.visible, spacing:Math.hypot(cart.x-grill.x,cart.z-grill.z),
      };
    });
    // Return the passenger near the pickup, as the job does after a Zisa trip.
    const id=await p.evaluate(()=>{
      const w=__missions.wanderer, id=w.grab(), actor=__peds.scripted.get(id);
      actor.x+=2;
      w.give(true);
      return id;
    });
    await p.waitForFunction(id=>{
      const w=__missions.wanderer, a=__peds.scripted.get(id);
      return w.id()===id && a?.state==='stand' && Math.hypot(a.x-w.x,a.z-w.z)<1.1 &&
        game.scene.getObjectByName('crowd-phone')?.count===1;
    },{timeout:9000},id);
    console.log(variant || 'linen',result);
    assert.ok(result.fountain>2 && result.fountain<7.5, 'Keep the Wanderer in the open area around the fountain');
    assert.ok(result.visible && result.phone<1 && result.height>0.8 && result.height<2.2, 'Phone at filming height');
    assert.ok(result.spacing>=10, 'Keep the two shop rings separate');
  }
  assert.deepEqual(errors,[]);
} finally { await browser.close();server?.server.close(); }
