// tools/release/withbrowser.sh node tools/bench/atlas-launch.mjs OLD_BUILD NEW_BUILD
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';
const puppeteer = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
// Separate profiles in ABBA order. Time to the loading overlay disappearing
// includes the rest of the game. Only the worker byte count is atlas-specific.
const [a,b] = process.argv.slice(2);
for (const root of b ? [a,b,b,a,a,b,b,a] : [a]) {
  const { server, port } = await startServer(resolve(root), '');
  const browser = await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,
    args:['--mute-audio','--use-angle=metal','--enable-gpu']});
  try {
    const page = await browser.newPage(), errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.setViewport({width:844,height:390,isMobile:true,hasTouch:true,deviceScaleFactor:2});
    await page.evaluateOnNewDocument(()=>{
      const stats=window.atlasTransfer={jobs:0,bytes:0,painted:0,left:0};
      window.Worker=class extends Worker {
        constructor(...args) {
          super(...args);
          this.addEventListener('message',({data:{value:v}})=>{
            if (!v?.mips || !Array.isArray(v.left) || !v.data) return;
            stats.jobs++;
            stats.bytes+=v.data.byteLength+v.mips.reduce((n,m)=>n+m.byteLength,0);
            stats.left+=v.left.length;
          });
        }
        postMessage(msg,...args) {
          if(msg.name==='atlas') stats.painted+=msg.payload.to-msg.payload.from;
          return super.postMessage(msg,...args);
        }
      };
    });
    await page.goto('http://127.0.0.1:'+port+'/?play&debug&help=0&cloud=off&p2p=off&workers=2&at=1434,243.9,-2.61&time=13',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.game?.world&&!document.querySelector('#loading:not(.gone)'),{timeout:90000});
    const values=await page.evaluate(()=>({...window.atlasTransfer,ms:Math.round(performance.now())}));
    console.log(JSON.stringify({root,...values}));
    assert.deepEqual(errors,[]);
    assert.ok(values.jobs && values.painted>values.left);
  } finally {await browser.close();server.close();}
}
