// tools/release/withbrowser.sh node tools/tests/late-pictures.mjs [dist]
// The skin of the street furniture and the mural at the Cala arrive after their placeholders have been drawn, as on a slow connection. The real picture must still take their place:
// a texture made for one pixel cannot take a bigger picture (GL_INVALID_VALUE, and grey furniture for the whole visit). No relay.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
const {startServer}=await import(resolve('tools/build/serve.mjs'));
const puppeteer=createRequire(resolve('tools/build/package.json'))('puppeteer-core');
const server=await startServer(resolve(process.argv[2]||'dist'),'');
const browser=await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist','--mute-audio']});
try {
  for (const [name,at] of [['furniture-v7','-1206,-2381,0.48'],['falcone-borsellino','735,-440,1.57']]) {
    const page=await browser.newPage(), errors=[]; let held=null;
    await page.setViewport({width:896,height:414}); await page.setCacheEnabled(false);
    page.on('console',m=>{if(/GL_INVALID|WebGL: INVALID/.test(m.text()))errors.push(m.text().slice(0,200));});
    page.on('pageerror',e=>errors.push(e.message));
    await page.evaluateOnNewDocument(()=>{const P=WebGL2RenderingContext.prototype,o=P.texSubImage2D;window.__pics=[];P.texSubImage2D=function(...a){const i=a[6];if(i instanceof HTMLImageElement)__pics.push(i.src);return o.apply(this,a);};});
    await page.setRequestInterception(true);
    page.on('request',r=>{if(!held&&r.url().includes(name))held=r;else r.continue();});
    await page.goto('http://127.0.0.1:'+server.port+'/?play&debug&help=0&weather=clear&time=13&cloud=off&p2p=off&at='+at,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.game?.world&&!document.querySelector('#loading:not(.gone)'),{timeout:90000});
    for(let i=0;i<60&&!held;i++)await new Promise(r=>setTimeout(r,250));
    assert.ok(held,name+' was never asked for');
    await new Promise(r=>setTimeout(r,2500));   // the placeholder is on screen
    await held.continue();
    await page.waitForFunction(n=>__pics.some(s=>s.includes(n)),{timeout:15000},name).catch(()=>{});
    await new Promise(r=>setTimeout(r,800));
    const sent=await page.evaluate(n=>__pics.filter(s=>s.includes(n)).length,name);
    console.log(name,'uploads',sent,'errors',errors.length,errors[0]||'');
    assert.ok(sent,name+' was never uploaded'); assert.deepEqual(errors,[]);
    await page.close();
  }
} finally { browser.process()?.kill('SIGKILL'); }
process.exit(0);
