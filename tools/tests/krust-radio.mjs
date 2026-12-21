// node tools/tests/krust-radio.mjs <packaged build or staging URL>
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {startServer} from '../build/serve.mjs';

const pp=createRequire(resolve('tools/build/package.json'))('puppeteer-core');
const browser=await pp.launch({executablePath:process.env.PD_CHROME,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
const site=process.argv[2], local=site.startsWith('https:') ? null : await startServer(resolve(site),'');
try {
  const page=await browser.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.setViewport({width:896,height:414,isMobile:true,hasTouch:true});
  await page.evaluateOnNewDocument(()=>{
    localStorage.setItem('palermoDrive.settings.v1', JSON.stringify({radioStation:'palifornia',musicVolume:.5}));
    addEventListener('pd-radio',e=>window.view={...e.detail});
  });
  await page.goto((local?'http://127.0.0.1:'+local.port:site)+'/?debug&play&help=0&p2p=off&cloud=off&time=23&at=-720,-910,0');
  await page.waitForFunction(()=>window.__missions?.pubs && !document.querySelector('#loading:not(.gone)'),{timeout:60000});
  await page.keyboard.press('Shift');
  await page.evaluate(()=>{
    window.pub=__missions.pubs.venues.find(v=>v.def.id==='krust');
    window.stand=d=>Object.assign(game.car,{x:pub.door.x+d*pub.n.x,z:pub.door.z+d*pub.n.z,vx:0,vz:0,vf:0});
    stand(45);
  });
  await page.waitForFunction(()=>window.view?.mode==='on' && view.station==='palifornia' && !view.loading,{timeout:20000});
  const old=await page.evaluate(()=>view.title);
  await page.evaluate(()=>{stand(3)});
  await page.waitForFunction(()=>pub.music.taken && pub.music.element.currentTime>.1,{timeout:20000});
  const first=await page.evaluate(()=>view);
  assert.equal(first.label,'Radio Lamiera');
  assert.equal(first.station,'lamiera');
  await page.evaluate(()=>{pub.music.element.currentTime=pub.music.element.duration-.3});
  await page.waitForFunction(title=>view.title!==title && view.station==='lamiera' && pub.music.element.currentTime>.1,{timeout:20000},first.title);
  const second=await page.evaluate(()=>view.title);
  const skip = async action => {
    await page.waitForFunction(()=>pub.music.element.currentTime>.6);
    const before=await page.evaluate(()=>[view.title,pub.music.element.currentSrc]);
    await action();
    await page.waitForFunction(([title,src])=>view.title!==title && pub.music.element.currentSrc!==src &&
      pub.music.element.currentTime>.1 && !pub.music.element.paused,{timeout:15000},before);
    assert.ok(await page.evaluate(()=>pub.music.taken && view.station==='lamiera' && view.venueNext));
    return page.evaluate(()=>view.title);
  };
  const street=await skip(async()=>{
    if (!await page.$('.pd-bar.hud-open')) await page.tap('.pd-menubtn');
    await page.waitForSelector('.pd-bar .pd-bnext',{visible:true});
    await new Promise(r=>setTimeout(r,400));
    await page.tap('.pd-bar .pd-bnext');
  });
  await page.evaluate(()=>game.setOnFoot(true));
  await new Promise(r=>setTimeout(r,900));
  await page.evaluate(()=>{
    stand(2.45);
    game.car.th=game.car.footViewHeading=Math.atan2(-pub.n.x,-pub.n.z);
  });
  await page.keyboard.down('w');
  await page.waitForFunction(()=>game.interiors.active,{timeout:6500});
  await page.keyboard.up('w');
  await page.waitForSelector('.room-ui .next-song',{visible:true});
  const touch=await skip(()=>page.tap('.room-ui .next-song'));
  assert.equal(await page.$eval('.next-song b',el=>el.textContent),touch);
  const keyboard=await skip(()=>page.keyboard.press('m'));
  await page.evaluate(()=>{
    window.gp={id:'Xbox Wireless Controller',index:0,mapping:'standard',connected:true,axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({pressed:false,value:0}))};
    Object.defineProperty(navigator,'getGamepads',{value:()=>[gp]});
  });
  const pad=await skip(async()=>{
    await page.evaluate(()=>gp.buttons[2]={pressed:true,value:1});
    await new Promise(r=>setTimeout(r,240));
    await page.evaluate(()=>gp.buttons[2]={pressed:false,value:0});
  });
  assert.equal(await page.$eval('.next-song b',el=>el.textContent),pad);
  console.log({street,touch,keyboard,pad});
  await page.tap('.room-ui .exit');
  await page.waitForFunction(()=>!game.interiors.active);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('palermoDrive.settings.v1')).radioStation),'palifornia');
  await page.evaluate(()=>{stand(45)});
  await page.waitForFunction(()=>!pub.music.taken && view.station==='palifornia' && view.mode==='on' && !view.loading,{timeout:8000});
  assert.equal(await page.evaluate(()=>view.title),old);
  assert.equal(await page.evaluate(()=>view.venueNext),false);
  console.log({old,first:first.title,second,restored:old});
  assert.deepEqual(errors,[]);
} finally {await browser.close();local?.server.close()}
