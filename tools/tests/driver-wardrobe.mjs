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
  const framing=()=>page.evaluate(()=>{
    const {camera,scene}=window.__garageCards.api.fitting;
    const mesh=scene.getObjectByName('Local driver').children[0].children[0];
    return {zoom:camera.projectionMatrix.elements[5], scale:mesh.scale.y, head:mesh.skeleton.bones[2].scale.y};
  });
  const before=await framing();
  await click('dtg:tall');
  const tall=await framing();
  assert.equal((await saved()).tall,true);
  assert.ok(tall.scale>before.scale && Math.abs(tall.scale*tall.head-1)<1e-6);
  await shot('tall');
  await click('dtab:head');
  await click('rail:earring');
  await click('dtg:earring');
  await click('dtg:scar');
  assert.ok((await framing()).zoom>tall.zoom*1.4);
  const changed=await saved();
  assert.ok(changed.earring && changed.scar && changed.tall);
  await shot('scar');
  await click('dtab:body');
  await click('turn:1');
  assert.ok(Math.abs(await rotation()-yaw)>.5);
  await click('turn:-1');
  assert.equal(await page.$('[data-gx="rail:looks"]'),null);
  const checkRandom=async()=>assert.ok(await page.$eval('[data-gx="drrnd"]',el=>{
    const r=el.getBoundingClientRect();
    return r.width>0 && r.left>=0 && r.right<=innerWidth && el.contains(document.elementFromPoint(r.right-3,r.top+r.height/2));
  }),'Random button must be visible and tappable before scrolling');
  await checkRandom();
  const initial=await saved();
  await click('drrnd');
  const rolled=await saved();
  assert.notDeepEqual(rolled,initial);
  // Exercise Y through the regular gamepad polling loop, including its 100 ms idle probe.
  await page.evaluate(()=>{
    const pad={buttons:Array.from({length:17},(_,i)=>({pressed:i===3,value:i===3?1:0})),axes:[0,0,0,0],mapping:'standard',index:0,id:'Xbox',connected:true};
    navigator.getGamepads=()=>[pad];
  });
  await page.waitForFunction(previous=>JSON.stringify(JSON.parse(localStorage.getItem('pd.driver')).spec)!==previous,{timeout:5000},JSON.stringify(rolled));
  await page.evaluate(()=>{delete navigator.getGamepads;});
  await checkRandom();
  await shot('random');
  await click('dtab:head');
  await click('dsp:glasses:ruby');
  assert.equal((await saved()).glasses,'ruby');
  await click('dtab:hair');
  await click('dsp:hair:knot');
  assert.equal((await saved()).hair,'knot');
  assert.equal((await saved()).glasses,'ruby');
  await shot('hair');
  await click('rail:beard');
  for (const beard of ['handlebar','tapered','taperedHandlebar']) {
    await click('dsp:beard:'+beard);
    const look=await saved();
    assert.equal(look.beard,beard);
    assert.equal(look.hair,'knot');
    assert.equal(look.glasses,'ruby');
  }
  await shot('handlebar');
  await click('dtab:clothes');
  await checkRandom();
  await click('dsp:top:metal');
  assert.equal((await saved()).top,'metal');
  await shot('metal');
  await click('dtab:ink');
  await checkRandom();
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
