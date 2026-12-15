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
  for (const [width,height] of [[844,390],[1280,720],[568,320]]) {
    const touch=width<1000;
    await p.setViewport({width,height,isMobile:touch,hasTouch:touch});
    await p.goto(base+'garagecards&ui=garage&gfix&gstep=driver&gtab=mastria');
    const pick=async key=>{
      const sel='[data-gx="'+key+'"]';
      await p.waitForSelector(sel,{visible:true,timeout:30000});
      if(touch) await p.tap(sel); else await p.click(sel);
    };
    await p.waitForFunction(()=>!document.querySelector('#loading:not(.gone)'),{timeout:90000}); await new Promise(r=>setTimeout(r,700));
    await pick('rail:districts');
    await new Promise(r=>setTimeout(r,500));
    await shot('garage'+width);
    assert.equal(await p.$$eval('.gx-areas button',b=>b.length),5);
    assert.match(await p.$eval('.gx-what',e=>e.innerText),/Kalsa/);
    await pick('moreareas');
    assert.match(await p.$eval('.gx-what',e=>e.innerText),/Bonagia/);
    await pick('district:2');
    assert.match(await p.$eval('.gx-what',e=>e.innerText),/Villa Tasca/);
    await pick('district:5');
    assert.match(await p.$eval('.gx-what',e=>e.innerText),/ZEN/);
    await pick('rail:kmanu');
    await p.waitForSelector('[data-gx="sk:forza"]');
    console.log('Garage OK',width);
  }
  await p.setViewport({width:844,height:390,isMobile:true,hasTouch:true});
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
