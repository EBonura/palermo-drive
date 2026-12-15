// tools/release/withbrowser.sh node tools/tests/district-guide.mjs BUILD [screenshot-directory]
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';

const puppeteer=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const {server,port}=await startServer(path.resolve(process.argv[2]),'');
let browser;
try {
  browser=await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']});
  const base='http://127.0.0.1:'+port+'/?help=0&cloud=off&p2p=off&time=13&';
  const p=await browser.newPage(), errors=[];
  p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
  const shot=async name=>{if(process.argv[3]) await p.screenshot({path:path.join(process.argv[3],name+'.png')})};
  await p.setViewport({width:844,height:390,isMobile:true,hasTouch:true});
  await p.goto(base+'debug&play&mapdebug&fixres');
  await p.waitForFunction(()=>window.game?.world && !document.querySelector('#loading:not(.gone)'));
  await p.tap('#mini');
  await new Promise(r=>setTimeout(r,1100));
  await p.waitForFunction(()=>window.__pdMap?.debug().W && !document.querySelector('#loading:not(.gone)'),{timeout:6000});
  await p.evaluate(()=>window.__pdMap.debug().setView(670,360,.115));
  const panel='.pd-district';
  const visible=()=>p.$eval(panel,e=>!e.hidden);
  assert.equal(await visible(),false);
  await shot('plain');
  await p.tap('[data-map="danger"]');
  await p.waitForFunction(()=>document.querySelector('.pd-district').innerText.includes('Kalsa'),{timeout:3000});
  await shot('districts');
  assert.match(await p.$eval(panel,e=>e.innerText),/€18/);
  await p.keyboard.press('r');
  assert.equal(await visible(),false);
  await p.keyboard.press('r');
  assert.equal(await visible(),true);
  await p.evaluate(()=>window.__pdMap.debug().setView(-1650,-1700,.039));
  await new Promise(r=>setTimeout(r,300));
  await shot('overview');
  for (const [width,height] of [[568,320],[1280,720]]) {
    await p.setViewport({width,height,isMobile:true,hasTouch:true});
    await new Promise(r=>setTimeout(r,350));
    await shot('map'+width);
  }
  console.log('map OK');
  await p.goto(base+'debug&play&fixres&danger=2&at=1092,-163,-2.61');
  await p.waitForSelector('#pd-hood.on',{visible:true});
  await p.waitForFunction(()=>!document.querySelector('#pd-hood.ex'));
  assert.equal(await p.$$eval('#pd-hood .lit',a=>a.length),2);
  await shot('quiet');
  await p.keyboard.press('e');
  await p.waitForFunction(()=>game.car.onFoot);
  await p.evaluate(()=>{game.car.sciarraThreat=true});
  await p.waitForSelector('#pd-hood.ex small',{visible:true,timeout:5000});
  assert.match(await p.$eval('#pd-hood',el=>el.innerText),/€18/);
  await shot('threat');
  await p.evaluate(()=>{game.car.sciarraThreat=false});
  await p.waitForFunction(()=>!document.querySelector('#pd-hood.ex'));
  assert.deepEqual(errors,[]);
} finally {await browser?.close();server.close()}
