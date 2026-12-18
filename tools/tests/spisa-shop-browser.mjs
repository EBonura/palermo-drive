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
  p.on('pageerror',e=>{errors.push(e.message);if(errors.length<2)console.log(e.stack)});
  await p.setViewport({width:844,height:390,isMobile:true,hasTouch:true});
  await p.goto(base+'debug&play&mapdebug&fixres');
  await p.waitForFunction(()=>window.game?.world && !document.querySelector('#loading:not(.gone)'));
  await p.tap('#mini');
  await p.waitForFunction(()=>window.__pdMap?.debug().W);
  await p.tap('[data-map=legend]');
  await p.waitForSelector('[data-layer=spisa]',{visible:true});
  const layers=()=>p.evaluate(()=>Object.fromEntries([...document.querySelectorAll('[data-layer]')].map(el=>[el.dataset.layer,el.getAttribute('aria-pressed')])));
  assert.deepEqual(await layers(),{spisa:'true',events:'true',tags:'false'});
  const pins=()=>p.evaluate(()=>__pdMap.debug().pins.map(p=>p.kind));
  const initial=await pins();
  assert.ok(initial.includes('event') && initial.includes('spot'));
  await p.tap('[data-layer=spisa]');
  assert.equal(await p.evaluate(()=>localStorage.getItem('palermoDrive.mapShops')),'0');
  assert.deepEqual(await pins(),initial);
  await p.tap('[data-layer=spisa]');
  await p.tap('[data-layer=events]');
  assert.deepEqual(await layers(),{spisa:'true',events:'false',tags:'false'});
  assert.ok(!(await pins()).includes('event'));
  await p.tap('[data-layer=events]');
  await p.tap('[data-map=legend]');
  const dest=await p.evaluate(()=>{
    const place=game.vendors.all.find(v=>v.id==='food:benny');
    __pdMap.debug().setView(place.x,place.z,1.15);
    return place;
  });
  await new Promise(r=>setTimeout(r,350));
  // The pad uses the pointer coordinates, not browser pointer events.
  await p.evaluate(()=>{
    const r=document.querySelector('.pd-mp-cv').getBoundingClientRect();
    dispatchEvent(new CustomEvent('pd-map-drive',{detail:{click:true,x:r.x+r.width/2,y:r.y+r.height/2}}));
  });
  await p.waitForSelector('[data-do=mapdrive]',{visible:true,timeout:3000});
  assert.match(await p.$eval('.pd-mp-pop',e=>e.innerText),/benny/i);
  await p.evaluate(()=>__pdMap.closePop());
  await p.tap('.pd-mp-cv');
  await p.waitForSelector('[data-do=mapdrive]',{visible:true,timeout:3000});
  const text=await p.$eval('.pd-mp-pop',e=>e.innerText);
  console.log('Shop popup',text);
  assert.ok(text.toLowerCase().includes('benny'));
  await p.tap('[data-do=mapdrive]');
  await p.waitForFunction(()=>game.mapPin.get()?.name);
  const pin=await p.evaluate(()=>game.mapPin.get());
  console.log('Waypoint',pin);
  assert.equal(pin.name,dest.name);
  assert.ok(pin.on && pin.x===dest.x && pin.z===dest.z);
  await p.waitForSelector('#mini',{visible:true});
  for(const name of ['apeFood','apeSfincione','apeFrutta']){
    // Use an actual vehicle from traffic and move the player next to it.
    const ok=await p.evaluate(name=>{
      const t=game.traffic;
      for(let i=0;i<30&&!t.vehicles.some(v=>v.name===name);i++) t.spawnNamed(name,10,120);
      const v=t.vehicles.find(v=>v.name===name&&!v.hide&&!v.dead);
      if(!v)return false;
      // Place alongside a live, slow-moving seller, away from a level crossing.
      v.v=2;
      game.placeAt(v.x+Math.cos(v.h)*3,v.z-Math.sin(v.h)*3,0);
      return true;
    },name);
    assert.ok(ok,'Missing traffic vehicle '+name);
    const expected=name==='apeFood'?'panelle':name==='apeFrutta'?'frutta':'sfinciuni';
    await p.waitForFunction(match=>document.querySelector('#sp-vendor:not([hidden])')?.innerText.toLowerCase().includes(match),{timeout:4000},expected);
    await p.waitForFunction(()=>{
      const c=document.querySelector('#mini');
      const rgba=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      for(let i=0;i<rgba.length;i+=4) if(rgba[i]===161 && rgba[i+1]===255 && rgba[i+2]===225) return true;
      return false;
    },{timeout:3000});
    await p.tap('#sp-vendor');
    await p.waitForFunction(()=>game.spisaUI.mode()==='shop',{timeout:4000});
    assert.ok(await p.evaluate(match=>document.body.innerText.toLowerCase().includes(match),name==='apeFrutta'?'aranci':expected));
    console.log(name,'counter open');
    await p.keyboard.press('Escape');
    await p.waitForFunction(()=>!game.spisaUI.isOpen());
    await new Promise(r=>setTimeout(r,400));
  }
  await p.evaluate(({x,z})=>game.placeAt(x+60,z,0),dest);
  await p.waitForFunction(()=>game.vendors.nearby.some(v=>v.id==='food:benny'));
  const hasBag=()=>{
    const c=document.querySelector('#mini');
    const rgba=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    for(let i=0;i<rgba.length;i+=4) if(rgba[i]===104 && rgba[i+1]===228 && rgba[i+2]===188) return true;
    return false;
  };
  await p.waitForFunction(hasBag,{timeout:5000});
  await p.tap('#mini');
  await p.tap('[data-map=legend]');
  await p.waitForSelector('[data-layer=spisa]',{visible:true});
  await p.tap('[data-layer=spisa]');
  await p.tap('[data-map=legend]');
  await p.keyboard.press('Escape');
  await p.waitForSelector('#mini',{visible:true,timeout:5000});
  await new Promise(r=>setTimeout(r,800));
  assert.equal(await p.evaluate(hasBag),false);
  assert.deepEqual(errors,[]);
}finally{await browser?.close();server.close()}
