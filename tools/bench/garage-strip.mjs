// tools/release/withbrowser.sh node tools/bench/garage-strip.mjs BUILD
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {startServer} from '../build/serve.mjs';
const require=createRequire(new URL('../build/package.json',import.meta.url));
const browser=await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
const {server,port}=await startServer(resolve(process.argv[2]),'');
try {
  const p=await browser.newPage(), errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.setViewport({width:844,height:390,deviceScaleFactor:1,isMobile:true,hasTouch:true});
  await p.goto('http://127.0.0.1:'+port+'/?ui=garage&gday&gfix&gstep=driver&gtab=hair&help=0&time=13&cloud=off&p2p=off');
  await p.waitForFunction(()=>document.querySelector('.gx-strip .gx-card')&&!document.querySelector('#loading:not(.gone)'),{timeout:90000});
  const selected=()=>p.$eval('.gx-strip [aria-pressed=true]',b=>b.dataset.gx);
  const before=await selected();
  await new Promise(r=>setTimeout(r,700));
  await p.evaluate(()=>document.querySelector('.gx-strip').scrollLeft=0);
  const {x,y,width,height}=await p.$eval('.gx-strip',b=>b.getBoundingClientRect().toJSON());
  const mid=y+height/2;
  await p.touchscreen.touchStart(x+width*.8,mid);
  for(let i=1;i<=8;i++) await p.touchscreen.touchMove(x+width*(.8-.06*i),mid);
  await p.touchscreen.touchEnd();
  await new Promise(r=>setTimeout(r,500));
  assert.ok(await p.$eval('.gx-strip',b=>b.scrollLeft>0));
  assert.equal(await selected(),before);
  await p.focus('.gx-strip [aria-pressed=false]');
  await p.waitForSelector('.gx-strip .gx-trying');
  await new Promise(r=>setTimeout(r,300));
  assert.equal(await selected(),before);
  if(process.argv[3]) await p.screenshot({path:process.argv[3]});
  await p.keyboard.press('Enter');
  await p.waitForFunction(prev=>document.querySelector('.gx-strip [aria-pressed=true]').dataset.gx!==prev,{},before);
  assert.deepEqual(errors,[]);
  console.log('Driver swipe, temporary focus and intentional selection passed');
} finally { await browser.close();server.close(); }
