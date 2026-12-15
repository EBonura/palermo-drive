// tools/release/withbrowser.sh node tools/bench/phone-screen.mjs <local-build> [--native]
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { startServer } from '../build/serve.mjs';
const require = createRequire(resolve('tools/build/package.json'));
const browser = await require('puppeteer-core').launch({
  executablePath:process.env.PD_CHROME, headless:true, args:['--mute-audio','--use-angle=metal','--enable-gpu']
});
const {server,port} = await startServer(resolve(process.argv[2]),'');
try {
  const p = await browser.newPage(), errors = [];
  p.on('pageerror', e=>{console.error(e.message);errors.push(e.message)});
  p.on('console', msg=>{if(/Shader Error|GL_INVALID|WebGLProgram:/.test(msg.text()))errors.push(msg.text())});
  const turn=async(width,height)=>{
    await p.setViewport({width,height,isMobile:true,hasTouch:true,isLandscape:width>height});
    if(p.url()!=='about:blank')await p.waitForFunction(w=>innerWidth===w,{},width);
  };
  await turn(430,932);
  const native=process.argv.includes('--native');
  await p.goto('http://127.0.0.1:'+port+'/?touch&p2p=off&cloud=off'+(native?'':'&swipefs'),{waitUntil:'domcontentloaded'});
  await p.waitForSelector('#lsq i');
  await turn(932,430);
  await p.waitForFunction(()=>{
    const tiles=document.querySelectorAll('#lsq i');
    if(!tiles.length)return false;
    const last=tiles[tiles.length-1].getBoundingClientRect();
    return last.right>=innerWidth && last.bottom>=innerHeight;
  },{timeout:6000});
  await p.waitForSelector('#loading.gone',{timeout:90000});
  if(native){
    assert.equal(await p.$('.swf'),null);
    await p.tap('.pd-fsbtn');
    await p.waitForFunction(()=>!!document.fullscreenElement,{timeout:5000});
    await p.tap('.pd-fsbtn');
    await p.waitForFunction(()=>!document.fullscreenElement,{timeout:5000});
    assert.deepEqual(errors,[]);
    console.log('PASS Screenfull enter and exit');
  } else {
    const visible=()=>p.waitForSelector('.swf',{visible:true,timeout:4500});
    const hidden=()=>p.waitForSelector('.swf',{hidden:true,timeout:4500});
    await visible();
    await p.tap('.swf-no');
    await hidden();
    await turn(430,932);
    await p.waitForSelector('.rot',{visible:true});
    assert.equal(await p.$$eval('.rot',a=>a.length),1);
    await turn(932,430);
    await p.waitForSelector('.rot',{hidden:true});
    await hidden();
    await p.tap('.pd-fsbtn');
    await visible();
    await p.evaluate(()=>scrollTo(0,100));
    await hidden();
    await turn(430,932);
    await p.waitForFunction(()=>!document.documentElement.classList.contains('pd-swipe'));
    assert.deepEqual(errors,[]);
    console.log('PASS loading rotation, single portrait prompt, dismissal, retry, scroll and reset');
  }
}finally{await browser.close();server.close()}
