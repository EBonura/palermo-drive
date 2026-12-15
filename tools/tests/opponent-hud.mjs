// tools/release/withbrowser.sh node tools/tests/opponent-hud.mjs BUILD [screenshot-directory]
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
  await p.waitForFunction(()=>window.__pdMap?.debug().W);
  assert.equal(await p.$('[data-map="danger"], .pd-district'), null);
  assert.equal(await p.evaluate(()=>window.__pdMap.key('KeyR')),false);
  await shot('map-clean');
  await p.goto(base+'debug&play&fixres&danger=2&at=1092,-163,-2.61');
  await p.waitForSelector('#pd-hood.on',{visible:true});
  const checkLevel=async()=>{
    await p.waitForSelector('#pd-hood.on .ph-t span',{visible:true,timeout:3000});
    assert.equal(await p.$eval('#pd-hood .ph-t',el=>el.innerText.trim()),'Livello quartiere 2');
  };
  await checkLevel();
  await new Promise(r=>setTimeout(r,3200));
  await checkLevel();
  assert.equal(await p.$('#pd-hood .ph-r'),null);
  await shot('quiet');
  await p.keyboard.press('e');
  await p.waitForFunction(()=>game.car.onFoot);
  await checkLevel();
  await p.evaluate(()=>{game.car.sciarraThreat=3});
  await p.waitForSelector('#pd-hood.on small',{visible:true,timeout:5000});
  assert.match(await p.$eval('#pd-hood',el=>el.innerText),/Livello quartiere 2[\s\S]*€23/);
  await shot('threat');
  await p.evaluate(()=>{game.car.sciarraThreat=0});
  await p.waitForFunction(()=>!document.querySelector('#pd-hood small').textContent);
  await checkLevel();
  assert.deepEqual(errors,[]);
} finally {await browser?.close();server.close()}
