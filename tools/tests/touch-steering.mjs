// Exercise the real mobile controls in isolation. No music, renderer or relay required.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require=createRequire(resolve('tools/build/package.json'));
const pp=require('puppeteer-core');
const {outputFiles}=require('esbuild').buildSync({
  stdin:{contents:`
    import { setupMobile } from './src/ui/mobile.js';
    import { setLang } from './src/core/lang.js';
    const car={}, keys={}, mobile=setupMobile({car,keys});
    Object.assign(window,{car,keys,mobile,setLang});
    document.documentElement.classList.add('pd-wings');
    mobile.adopt({punch:document.createElement('button')});
  `,resolveDir:process.cwd()},
  bundle:true,write:false,nodePaths:[resolve('tools/build/node_modules')]
});
const browser=await pp.launch({headless:true,executablePath:process.env.PD_CHROME,args:['--disable-gpu']});
try {
  for(const [width,height] of [[568,320],[896,414],[1024,768]]) {
    const page=await browser.newPage();
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.setViewport({width,height,deviceScaleFactor:1,isMobile:true,hasTouch:true});
    await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><body style="background:#5e6158">');
    await page.addStyleTag({path:'src/mobile.css'});
    await page.addScriptTag({content:outputFiles[0].text});
    const cdp=await page.createCDPSession();
    const touch=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints});
    const point=(selector,id)=>page.$eval(selector,(e,id)=>{
      const r=e.getBoundingClientRect();
      return {id,x:r.x+r.width/2,y:r.y+r.height/2};
    },id);
    const state=()=>page.evaluate(()=>({x:car.touchSteer,y:car.touchForward,k:Object.keys(keys).filter(k=>keys[k]).sort()}));
    const neutral={x:0,y:0,k:[]};
    await touch('Start',await point('.p-left',1));
    assert.deepEqual((await state()).k,['KeyA']);
    await page.evaluate(()=>mobile.setJoystick(true));
    assert.deepEqual(await state(),neutral);
    await touch('End');
    const stick=await point('.p-stick',1),gas=await point('.p-gas',2);
    const travel=await page.$eval('.p-stick',e=>e.getBoundingClientRect().width*.36);
    const tilt=(x,y)=>({...stick,x:stick.x+x*travel,y:stick.y-y*travel});
    // A grip off-centre starts neutral. Vertical finger drift has no
    // effect on a vehicle. Sample the full ramp and both directions.
    await touch('Start',tilt(.3,.25),gas);
    assert.deepEqual(await state(),{x:0,y:0,k:['KeyW']});
    let last=0;
    for(const dx of [.1,.2,.35,.5,.7,.85,1]) {
      await touch('Move',tilt(.3+dx,.25),gas);
      const q=await state();
      assert.ok(q.x>last && q.x<=1 && q.y===0);
      assert.deepEqual(q.k,['KeyW']);
      if(dx<=.2)assert.ok(q.x<.1);
      last=q.x;
      await touch('Move',tilt(.3+dx,1.2),gas);
      assert.ok(Math.abs((await state()).x-last)<.001);
      await touch('Move',tilt(.3-dx,1.2),gas);
      assert.ok(Math.abs((await state()).x+last)<.001);
    }
    assert.equal(last,1);
    await touch('End');
    // Releasing the stick must remove document-level move interception.
    assert.ok(await page.evaluate(()=>document.dispatchEvent(new PointerEvent('pointermove',{cancelable:true,bubbles:true}))));
    await touch('Start',tilt(.51,0));
    assert.deepEqual(await state(),neutral);
    await touch('End');
    await touch('Start',tilt(.05,.04));
    assert.deepEqual(await state(),neutral);
    await touch('Move',tilt(.6,.65));
    const half=await state();
    assert.ok(half.x>.3 && half.x<.7 && !half.y);
    await touch('Start',tilt(.6,.65),gas);
    await touch('Move',tilt(-2,.9),gas);
    assert.deepEqual(await state(),{x:-1,y:0,k:['KeyW']});
    await touch('Cancel');
    assert.deepEqual(await state(),neutral);

    await page.evaluate(()=>mobile.setFlying(true));
    const brake=await point('.p-horn.air-brake',2),down=await point('.p-brake',3);
    const labels=()=>page.evaluate(()=>['.p-horn b','.p-brake b'].map(q=>document.querySelector(q).innerText));
    assert.deepEqual(await labels(),['FRENO','SCINNI']);
    await touch('Start',tilt(1,0),brake,down);
    assert.deepEqual(await state(),{x:1,y:0,k:['KeyH','KeyS']});
    if(process.argv[2])await page.screenshot({path:resolve(process.argv[2],'air'+width+'.png')});
    await touch('End');
    assert.deepEqual(await state(),neutral);
    await page.evaluate(()=>setLang('en'));
    assert.deepEqual(await labels(),['BRAKE','DESCEND']);
    await page.evaluate(()=>mobile.setFlying(false));
    assert.deepEqual(await labels(),['HORN','BRAKE']);

    await page.evaluate(()=>{car.onFoot=true;document.documentElement.classList.add('pd-foot');});
    assert.ok(await page.evaluate(()=>document.querySelector('.tp-punch').getBoundingClientRect().bottom<=document.querySelector('.p-stick').getBoundingClientRect().top));
    const run=await point('.p-run',2);
    await touch('Start',stick);
    await touch('Move',tilt(.12,1.15));
    assert.deepEqual(await state(),{x:0,y:1,k:[]});
    await touch('Move',tilt(-1.15,-.12));
    assert.deepEqual(await state(),{x:-1,y:0,k:[]});
    await touch('End');
    await touch('Start',tilt(-.8,.8),run);
    const walk=await state();
    assert.ok(walk.x<-.5 && walk.y>.5);
    assert.deepEqual(walk.k,['ShiftLeft']);
    if(process.argv[2])await page.screenshot({path:resolve(process.argv[2],'foot'+width+'.png')});
    await touch('Move',tilt(0,-1),run);
    assert.deepEqual(await state(),{x:0,y:-1,k:['ShiftLeft']});
    await touch('Move',stick,run);
    assert.deepEqual((await state()).k,['KeyW','ShiftLeft']);
    await touch('End');
    for (const evt of ['blur','pd-padmode','pd-viewport','pagehide']) {
      await touch('Start',tilt(1,0),gas);
      await page.evaluate(evt=>dispatchEvent(new Event(evt)),evt);
      assert.deepEqual(await state(),neutral);
      await touch('Move',tilt(-1,0),gas);
      assert.deepEqual(await state(),neutral);
      await touch('End');
    }
    await touch('Start',tilt(-1,0),run);
    await page.evaluate(()=>mobile.setJoystick(false));
    await touch('Move',tilt(1,0),run);
    assert.deepEqual(await state(),neutral);
    await touch('End');
    assert.deepEqual(errors,[]);
    console.log(width,height,'touch steering, run, brake, descent, cancellation and release passed');
    await page.close();
  }
}finally{await browser.close()}
