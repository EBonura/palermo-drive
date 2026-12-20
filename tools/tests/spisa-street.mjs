// Run against a packaged build with tools/release/withbrowser.sh.
import {createRequire} from 'node:module';
import {startServer} from '../build/serve.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const {server,port}=await startServer(process.argv[2]);
const pp=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const browser=await pp.launch({executablePath:process.env.PD_CHROME,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
const out=process.argv[3];if(out)fs.mkdirSync(out,{recursive:true});
const page=await browser.newPage(),errors=[];
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const shot=async id=>{await wait(350);if(out)await page.screenshot({path:out+'/'+id+'.jpg',quality:92});};
const mode=()=>page.evaluate(()=>window.game.spisaUI.mode());
const key=k=>page.keyboard.press(k);
const pad=async (i,duration=180)=>{
  for(const pressed of [true,false]){
    await page.evaluate((i,pressed)=>{window.gp.buttons[i]={pressed,value:+pressed};},i,pressed);
    await wait(pressed?duration:180);
  }
};
page.on('pageerror',e=>{if(errors.length<5){console.error(e.stack?.slice(0,300));errors.push(e.message);}});
try{
  await page.setViewport({width:896,height:414,isMobile:true,hasTouch:true});
  await page.evaluateOnNewDocument(()=>{
    window.gp={id:'Xbox Wireless Controller',index:0,mapping:'standard',connected:true,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
    Object.defineProperty(navigator,'getGamepads',{value:()=>[window.gp]});
  });
  await page.goto('http://127.0.0.1:'+port+'/?play&debug&cash=125&time=12&help=0&p2p=off&at=-108.5,-229.7,0',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.game?.spisa && !document.querySelector('#loading:not(.gone)'),{timeout:60000});
  await page.evaluate(()=>{const g=window.game;g.placeAt(-108.5,-229.7);});
  await page.waitForSelector('#sp-vendor',{visible:true,timeout:10000});
  // Hold an approach speed until the prompt changes, then stop at the same shop.
  await page.evaluate(()=>{
    const car=window.game.car, {x,z}=car;
    function approach(){
      Object.assign(car,{x,z,vx:0,vz:4});
      window.approaching=requestAnimationFrame(approach);
    }
    approach();
  });
  await page.waitForSelector('#sp-vendor:disabled',{visible:true,timeout:4000});
  await key('Enter');
  assert.equal(await mode(),'');
  await shot('approach');
  await page.evaluate(()=>{
    cancelAnimationFrame(window.approaching);
    Object.assign(window.game.car,{vx:0,vz:0});
  });
  await page.waitForSelector('#sp-vendor:enabled',{visible:true,timeout:4000});
  await shot('door');
  await page.tap('#sp-vendor');
  assert.equal(await mode(),'shop');
  await shot('shop');
  await page.tap('#spisa [data-do=more]');
  await wait(100);
  await page.tap('#spisa [data-do=pay]');
  await wait(250);
  const stock=()=>page.evaluate(()=>window.game.spisa.stock());
  const ids=await stock();
  console.log('touch',ids);
  assert.equal(ids.length,1);
  await page.tap('#sp-bag');
  await shot('quick');
  assert.equal(await mode(),'quick');
  await key('Escape');await wait(300);
  await key('Enter');assert.equal(await mode(),'shop');
  await key('ArrowRight');await wait(200);await key('x');

  assert.equal(await mode(),'');
  await pad(13,950);assert.equal(await mode(),'quick');
  await pad(1);
  await pad(13);assert.equal(await mode(),'shop');
  await pad(15);await pad(2);
  assert.equal(await mode(),'');
  const qty=await page.evaluate(id=>window.game.spisa.count(id),ids[0]);
  assert.equal(qty,3);
  await key('i');assert.equal(await mode(),'quick');
  await key('i');
  assert.equal(await mode(),'');
  await shot('used');
  const save=await page.evaluate(()=>JSON.parse(localStorage.getItem('palermoDrive.garage.v1')));
  assert.equal(save.spisa.bag[ids[0]],2);
  console.log('paid',125-save.cash,'item',ids[0],save.spisa.meal);
  await page.evaluate(()=>{const g=window.game;const items=[...new Set(g.vendors.all.flatMap(v=>v.items))];g.spisa.buy({items},Object.fromEntries(items.map(k=>[k,1])));});
  await key('i');await shot('four');
  assert.ok(await page.$('.pd-s-sacchiatta.on #spisa .sp-window'));
  assert.equal(await page.$('#spisa [data-do=all]'),null);
  await pad(15);await pad(15);await pad(15);await shot('inventory');
  await pad(1);assert.equal(await mode(),'');
  await key('p');await shot('pause');
  assert.ok(await page.evaluate(()=>localStorage.getItem('palermoDrive.sacchiatta.tip')));

  assert.equal(await page.$eval('[data-hub=sacchiatta]',e=>e.textContent.trim()),'Sacchiatta');
  await page.tap('[data-hub=sacchiatta]');
  await shot('sacchiatta');
  await pad(5);
  assert.equal(await page.$eval('[data-hub=map]',e=>e.getAttribute('aria-selected')),'true');
  await pad(4);
  assert.match(await page.$eval('#sp-title',e=>e.textContent),/sacchiatta/i);
  assert.equal(await mode(),'quick');
  await key('Escape');
  assert.equal(await mode(),'');
  assert.ok(await page.evaluate(()=>document.documentElement.classList.contains('pd-paused')));
  const before=await stock();
  await page.goto('http://127.0.0.1:'+port+'/?play&debug&time=12&help=0&p2p=off&at=-108.5,-229.7,0',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.game?.spisa && !document.querySelector('#loading:not(.gone)'),{timeout:60000});
  assert.deepEqual(await stock(),before);
  await page.setViewport({width:1366,height:768,isMobile:false,hasTouch:false});
  await page.waitForSelector('#sp-bag',{visible:true,timeout:60000});
  await page.waitForFunction(()=>!document.querySelector('#loading:not(.gone)'),{timeout:60000});
  await key('i');
  assert.equal(await mode(),'quick');
  await shot('desktop');
  await key('Escape');
  await page.goto('http://127.0.0.1:'+port+'/?play&debug&time=23&at=-761.6,-978.8,0&cash=125&help=0&p2p=off',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.game?.vendors && !document.querySelector('#loading:not(.gone)'),{timeout:60000});
  // placeAt can snap to the next street. Stop directly at the Whisky slot.
  await page.evaluate(()=>{
    const g=window.game, {x,z}=g.vendors.all.find(v=>v.id==='pub:whisky');
    Object.assign(g.car,{x,z,vx:0,vz:0});
  });
  await page.waitForSelector('#pd-drink.on',{visible:true,timeout:10000});
  await page.waitForFunction(()=>window.game.drunk.spot?.id==='pub:whisky' && !document.querySelector('#sp-vendor').hidden,{timeout:5000});
  const glasses=()=>page.evaluate(()=>window.game.spisa.glasses());
  const initial=await glasses();
  await pad(13,1000);assert.equal(await mode(),'quick');
  await pad(2);assert.equal(await mode(),'shop');
  await pad(1);assert.equal(await mode(),'');
  assert.equal(await glasses(),initial);
  await page.waitForSelector('#pd-drink.on',{visible:true});
  await pad(13);assert.equal(await mode(),'');
  assert.ok(await glasses()>initial);
  // Inventory must also be reachable before spawn on a normal launch.
  await page.goto('http://127.0.0.1:'+port+'/?ui=options&p2p=off');
  await page.waitForFunction(()=>!document.querySelector('#loading:not(.gone)') &&
    !!document.querySelector('.pd-hubbar.on [data-hub=sacchiatta]')?.offsetWidth,{timeout:90000});
  await wait(600);
  await page.tap('[data-hub=sacchiatta]');
  await page.waitForFunction(()=>/sacchiatta/i.test(document.querySelector('#sp-title')?.textContent),{timeout:5000});
  await shot('opening-bag');
  assert.deepEqual(errors,[]);
} catch(e){
  await shot('failed');
  console.log(await page.evaluate(()=>[document.getElementById('spisa')?.innerText?.slice(-110),window.game?.spisaUI?.mode(),window.game?.car.x,window.game?.car.z]));
  throw e;
} finally {await browser.close();server.close();}
