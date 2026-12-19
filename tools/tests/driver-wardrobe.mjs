// Run with PD_CHROME set against a packaged site. Exercise the live wardrobe and the saved street rig.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { startServer } from '../build/serve.mjs';
const puppeteer=createRequire(resolve('tools/build/package.json'))('puppeteer-core');
const desktop=process.env.DESKTOP==='1';
const target=process.argv[2] || 'dist', out=process.argv[3];
if (out) mkdirSync(out,{recursive:true});
const local=!target.startsWith('https://');
const server=local ? await startServer(resolve(target),'') : null;
const base=local ? 'http://127.0.0.1:'+server.port : target;
const browser=await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist','--mute-audio']});
try {
  const page=await browser.newPage(), errors=[];
  await page.setViewport(desktop?{width:1366,height:768}:{width:896,height:414,isMobile:true,hasTouch:true,deviceScaleFactor:1.5});
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  page.on('console',m=>{if(/WebGL: INVALID|shader error|keeping previous artwork/i.test(m.text())){errors.push(m.text());console.error(m.text().slice(0,400));}});
  const shot=async name=>{if(out)await page.screenshot({path:resolve(out,name+'.jpg'),quality:92});};
  await page.goto(base+'/?play&garagecards&debug&help=0&cloud=off&p2p=off',{waitUntil:'domcontentloaded'});
  const wait=ms=>new Promise(r=>setTimeout(r,ms))
  await page.waitForFunction(()=>window.game?.spisa && !document.querySelector('#loading:not(.gone)'),{timeout:60000});await wait(500);await page.keyboard.press('Escape');await wait(600);await shot('menu');await page.click('[data-hub=welDriver]');await wait(600);await shot('pic')
  await page.waitForSelector('.gx-root.drv [data-thumb]',{timeout:20000,visible:true});await wait(1000)
  const click=async k=>{const selector='[data-gx="'+k+'"]';
    await page.$eval(selector,el=>el.scrollIntoView({block:'nearest',inline:'nearest'}));
    await wait(150);
    if(desktop) await page.click(selector);else await page.tap(selector);await wait(610)}
  const saved=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('pd.driver')).spec);
  const rotation=()=>page.evaluate(()=>window.__garageCards.api.scene.getObjectByName('Local driver').rotation.y);
  const yaw=await rotation();
  await shot('body');
  await click('turn:1');
  assert.ok(Math.abs(await rotation()-yaw)>.5);
  await click('turn:-1');
  await click('rail:looks');
  for(const name of ['riff','doom','sludge','lino','notte','biker']){
    await click('dsp:looks:'+name);
    await shot('look-'+name);
  }
  assert.equal((await saved()).tags,true);
  assert.equal((await saved()).glasses,'ruby');
  assert.equal((await saved()).leather,true);
  await click('dtab:hair');
  await click('dsp:hair:knot');
  assert.equal((await saved()).hair,'knot');
  assert.equal((await saved()).glasses,'ruby');
  await shot('hair');
  await click('dtab:clothes');
  await click('dsp:top:metal');
  assert.equal((await saved()).top,'metal');
  await shot('metal');
  await click('dtab:ink');
  await click('dsp:suit:Marina');
  await shot('ink');
  const spec=await saved();
  assert.equal(spec.leftLeg,'Marina');
  assert.equal(spec.top,'metal');
  await click('rail:leftArm');
  await click('dsp:leftArm:Blackwork');
  await shot('arm');
  assert.equal((await saved()).leftArm,'Blackwork');
  assert.equal((await saved()).rightArm,'Marina');
  await click('dtab:mossi');
  await click('mv:tistata');
  await shot('mossi');
  await click('dtab:mastria');
  await shot('mastria');
  await page.click('[data-hub=garage]');
  await wait(400);
  assert.ok(await page.evaluate(()=>!window.__garageCards.api.fitting.active));
  await page.click('[data-hub=welDriver]');
  await wait(600);
  assert.equal((await saved()).leftArm,'Blackwork');
  assert.deepEqual(errors,[]);
  console.log('3D preview, rotation, outfit, tattoo layering, move and return to garage passed.');
}finally{await browser.close();server?.server.close()}
