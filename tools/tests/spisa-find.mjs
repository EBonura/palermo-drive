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
  await key('i'); await key('f'); await shot('finder');
  assert.equal(await mode(),'find');
  assert.equal(await page.$$eval('[data-do=route]',els=>els.length),30);
  await key('Escape');assert.equal(await mode(),'quick');
  await pad(7);assert.equal(await mode(),'find');
  await pad(1);assert.equal(await mode(),'quick');
  await page.tap('#spisa [data-do=find]');
  // SISAPI is closer than Ballarò here. Quote the price at that door.
  assert.match(await page.$eval('#spisa [data-item=arancia]',el=>el.closest('[data-row]').textContent),/1[,.]50/);
  await page.tap('#spisa [data-item=arancia]');
  await page.waitForFunction(()=>game.mapPin.get()?.shop);
  assert.match(await page.evaluate(()=>game.mapPin.get().name),/SISAPI/i);
  await page.evaluate(()=>game.placeAt(-919.2,-455.1));
  await wait(600);
  await page.tap('#mini');await wait(700);await page.tap('[data-hub=sacchiatta]');await wait(400);
  await page.tap('#spisa [data-do=find]');await shot('tab');
  await page.evaluate(()=>document.querySelector('#spisa [data-item=pizzetta]').scrollIntoView({block:'center'}));
  await wait(300);await page.tap('#spisa [data-item=pizzetta]');
  await page.waitForFunction(()=>/Benny/i.test(game.mapPin.get()?.name),{timeout:4000});
  await page.waitForSelector('#mini',{visible:true,timeout:4000});
  assert.deepEqual(errors,[]);
  console.log('Touch, controller, keyboard and hub routes passed');
} catch(e){await shot('failed');console.log(errors);throw e}
finally {await browser.close();server.close();}
