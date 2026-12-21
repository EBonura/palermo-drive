// tools/release/withbrowser.sh node tools/tests/spisa-panels.mjs
// Exercise the actual stock, HUD and panels without loading the city.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {startServer} from '../build/serve.mjs';

const puppeteer = createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const {server,port} = await startServer(process.cwd());
let browser;
try {
  browser = await puppeteer.launch({executablePath:process.env.PD_CHROME,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const page = await browser.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.setViewport({width:844,height:390,hasTouch:true,isMobile:true});
  await page.goto('http://127.0.0.1:'+port+'/src/spisa/ui.js');
  await page.setContent(`<base href="/"><meta name=viewport content="width=device-width">
    <link rel=stylesheet href="/src/mobile.css"><link rel=stylesheet href="/src/ui.css">
    <div id="loading" class="gone"><div id="tip"></div></div>
    <div id="hud"><div id="pd-card"></div><div class="hz hz-social"></div><div class="hz hz-bottom"><div class="hz-act"></div></div></div>`);
  await page.addScriptTag({url:'/src/loading-tips.js'});
  await page.evaluate(async()=>{
    window.sharedCanvas=document.querySelector('#lspin canvas');
    const gl=sharedCanvas.getContext('webgl'),draw=gl.drawArrays;
    window.drawCount=0;
    gl.drawArrays=function(...args){window.drawCount++;return draw.apply(this,args)};
    document.documentElement.className='touch';
    document.documentElement.style.setProperty('--spisa-sheet','url(/assets/ui/spisa.webp)');
    const {createSpisaUI}=await import('/src/spisa/ui.js');
    const {createSpisa}=await import('/src/spisa/store.js');
    const {ITEMS}=await import('/src/spisa/items.js');
    await import('/src/ui/pad-icons.js');
    const ids=Object.keys(ITEMS);
    window.now=100000;
    window.vendor={name:'Ke Palle',line:'Accarne o abburru?',items:['triplo','sticca','autista','pietro'],id:'1'};
    window.wallet={cash:200,saveSpisa:(o,c)=>wallet.cash-=c};
    window.stock=createSpisa({wallet,drunk:{units:2,setUnits(n){this.units=n;}},car:{},now:()=>now});
    // The game disables page scrolling and fast double taps at document level.
    for (const type of ['touchmove','touchend']) {
      document.addEventListener(type,e=>e.preventDefault(),{passive:false});
    }
    window.ui=createSpisaUI({spisa:stock,money:()=>wallet.cash});
    window.fill=()=>stock.buy({items:ids},Object.fromEntries(ids.map(id=>[id,1])));
    ui.update(null,true);
    await document.fonts.ready;
  });
  await page.tap('#sp-bag');
  assert.ok(await page.$('.sp-empty'));
  await page.tap('[data-do=back]');
  await page.evaluate(()=>ui.update(vendor,true));
  await page.tap('#sp-vendor');
  assert.equal(await page.evaluate(()=>ui.mode()),'shop');
  await page.tap('[data-do=more]');
  await page.tap('[data-do=pay]');
  assert.deepEqual(await page.evaluate(()=>[ui.mode(),wallet.cash,stock.count('triplo')]),['',192,1]);
  const picked=()=>page.$eval('.sp-list .sp-current [data-item]',el=>el.dataset.item);
  // Check visual order, since the DOM and stock order can stay unchanged
  // while the opposite tile teleports across a short fan.
  const four=await page.evaluate(()=>{
    const items=['autista','mieusa','ceres'];
    stock.buy({items},Object.fromEntries(items.map(id=>[id,1])));
    ui.action('spisa');
    return stock.stock();
  });
  assert.equal(four.length,4);
  const checkFour=async i=>{
    assert.equal(await picked(),four[i]);
    const visual=await page.$$eval('.sp-list [data-row]',async rows=>{
      await Promise.all(rows.flatMap(row=>row.getAnimations().map(a=>a.finished)));
      return rows.filter(row=>row.offsetWidth).sort((a,b)=>a.getBoundingClientRect().x-b.getBoundingClientRect().x)
        .map(row=>row.querySelector('[data-item]').dataset.item);
    });
    assert.deepEqual(visual,four);
  };
  await checkFour(0);
  await page.tap('[data-do=next]');
  await checkFour(1);
  const {x,y,pitch}=await page.$eval('.sp-current',row=>{
    const r=row.getBoundingClientRect();
    return {x:r.x+r.width/2,y:r.y+r.height/2,pitch:row.offsetWidth};
  });
  await page.touchscreen.touchStart(x,y);
  await page.touchscreen.touchMove(x-pitch,y);
  assert.equal(await picked(),four[2]);
  await page.touchscreen.touchEnd();
  await checkFour(2);
  await page.mouse.move(x,y);
  for (const [deltaY,i] of [[100,3],[100,3],[-100,2]]) {
    await page.mouse.wheel({deltaY});
    await page.waitForFunction(id=>document.querySelector('.sp-current [data-item]').dataset.item===id,{},four[i]);
    await checkFour(i);
  }
  for (const i of [1,0,3]) {
    await page.evaluate(()=>ui.action('left'));
    await checkFour(i);
  }
  assert.deepEqual(await page.evaluate(()=>stock.stock()),four);
  await page.evaluate(()=>ui.close());
  await page.evaluate(()=>{ fill(); ui.update(vendor,true); });
  await page.tap('#sp-bag');
  assert.equal(await page.$$eval('.sp-list [data-row]',rows=>rows.length),30);
  const initial=await picked();
  await page.waitForSelector('.sp-current canvas');
  assert.ok(await page.evaluate(()=>{
    const box=s=>document.querySelector(s).getBoundingClientRect();
    return box('#spisa section').width===innerWidth && !box('#sp-title').width &&
      !document.querySelector('#spisa .sp-note') &&
      box('.sp-current .spisa-art').width>1.4*box('.sp-list button:not(.sp-current) .spisa-art').width;
  }));
  const contents=()=>page.evaluate(()=>stock.stock().map(id=>[id,stock.count(id)]));
  const untouched=await contents();
  await page.tap('[data-do=prev]');
  assert.equal(await page.$eval('.sp-current',el=>el.nextElementSibling),null);
  await page.tap('[data-do=next]');
  assert.equal(await picked(),initial);
  await page.evaluate(()=>ui.action('left'));
  assert.equal(await page.$eval('.sp-current',el=>el.dataset.slot),'0');
  const last=await picked();
  await page.evaluate(()=>{
    const lane=document.querySelector('.sp-window .sp-list');
    const e={isPrimary:true,pointerId:12,button:0,clientX:400,target:lane,timeStamp:0};
    lane.setPointerCapture=()=>{};
    try {
      lane.onpointerdown(e);
      lane.onpointermove({...e,clientX:200,timeStamp:250});
      if (!Number.isFinite(parseFloat(lane.style.getPropertyValue('--slide')))) throw Error('invalid drag');
      lane.onpointercancel();
    } finally { delete lane.setPointerCapture; }
  });
  assert.equal(await picked(),last);
  await page.evaluate(()=>ui.action('right'));
  assert.equal(await picked(),initial);
  const lane=await page.$eval('.sp-window',el=>el.getBoundingClientRect().toJSON());
  await page.touchscreen.touchStart(420,lane.y+lane.height/2);
  await page.touchscreen.touchMove(266,lane.y+lane.height/2);
  await page.touchscreen.touchEnd();
  assert.notEqual(await picked(),initial);
  const selected=await picked();
  await page.evaluate(()=>ui.action('sort'));
  assert.equal(await picked(),selected);
  await page.tap('[data-family="Manciari"]');
  assert.equal(await page.$$eval('.sp-list [data-row]',rows=>rows.length),16);
  await page.evaluate(()=>ui.action('up'));
  assert.equal(await page.$$eval('.sp-list [data-row]',rows=>rows.length),5);
  await page.evaluate(()=>{ui.action('sort');ui.action('sort')});
  assert.equal(await page.$('[data-do=all]'),null);
  await page.tap('[data-family=""]');
  assert.equal(await page.$$eval('.sp-list [data-row]',rows=>rows.length),30);
  assert.equal(await picked(),selected);
  assert.deepEqual(await contents(),untouched);
  // Each live selection must reuse the loader's canvas, including items
  // whose model file uses a different name. Only the selected tile spins.
  const visited=new Set();
  for(let i=0;i<30;i++){
    await page.waitForSelector('.sp-current .sp-live canvas',{timeout:2500});
    assert.ok(await page.evaluate(()=>document.querySelector('.sp-current canvas')===sharedCanvas));
    visited.add(await picked());
    await page.evaluate(()=>ui.action('right'));
  }
  assert.equal(visited.size,30);
  assert.ok(await page.$('.sp-choice small'));
  const draws=await page.evaluate(()=>window.drawCount);
  await page.waitForFunction(n=>window.drawCount>n+2,{timeout:2500},draws);
  await page.evaluate(()=>{ now+=301000; });
  await page.waitForFunction(()=>!document.querySelector('.sp-list [data-item=ascarettu]'));
  await page.setViewport({width:1300,height:720,hasTouch:true,isMobile:true});
  assert.deepEqual(await page.evaluate(async()=>{
    ui.close();
    const {setLang}=await import('/src/core/lang.js');
    setLang('en');
    document.documentElement.className='pd-gp';
    document.documentElement.dataset.pad='ps';
    ui.update(vendor,true);
    ui.action('spisa');
    ui.update(null,false);
    ui.action('shop');
    const price=wallet.cash;
    for (const key of ['right','right','left','down','ok','pay']) ui.action(key);
    ui.update(null,true);
    ui.action('spisa');
    ui.action('right');
    ui.action('ok');
    return [price-wallet.cash,stock.status().panza,ui.mode(),!!document.querySelector('[aria-modal=true]')];
  }),[10,20,'',false]);
  await page.evaluate(()=>{
    ui.update({...vendor,id:'ice',items:['ascarettu']},true);
    ui.action('shop'); ui.action('right'); ui.action('right');
  });
  const note=()=>page.$eval('#spisa .sp-note',e=>e.textContent);
  assert.match(await note(),/5 minutes/);
  await page.evaluate(()=>ui.action('left'));
  assert.doesNotMatch(await note(),/5 minutes/);
  await page.evaluate(()=>ui.close());
  assert.deepEqual(await page.evaluate(async()=>{
    const {salePoints}=await import('/src/spisa/shops.js');
    const shop=salePoints(()=>[0,0]).find(s=>s.id.startsWith('store:'));
    const before=wallet.cash;
    ui.update(shop,true);
    ui.action('shop');
    const count=document.querySelectorAll('#spisa .sp-list [data-row]').length;
    ui.action('sort');
    const id=document.querySelector('.sp-list .sp-current [data-item]').dataset.item;
    if (id!=='ascarettu') throw Error('Category jump failed '+id);
    document.querySelector('[data-family="Manciari"]').click();
    const premium=document.querySelector('#sp-title').textContent.includes('+50%');
    for (const key of ['right','down','right','pay']) ui.action(key);
    return [count,premium,before-wallet.cash];
  }),[30,true,3.75]);
  await page.setViewport({width:740,height:360,hasTouch:true,isMobile:true});
  await page.evaluate(async()=>{
    const {pantry,foodCss}=await import('/src/sciarra/spisa-ui.js');
    const style=document.createElement('style');
    style.textContent=foodCss;
    const host=document.createElement('div');
    host.className='sf-root sf-fight';
    host.style='--pk:pink;--am:gold;--u:1px';
    document.body.append(style,host);
    const duel={foes:[],you:{food:{uses:0,glasses:0,heavy:2},pac:12,max:40,sciatu:2}};
    window.testPantry=pantry(host,{duel,el:{pYou:host}},stock,()=>true,id=>window.spent=id,()=>{});
    testPantry.paint();
    testPantry.toggle();
  });
  assert.match(await page.$eval('.sf-effects',e=>e.textContent),/Breath refill −30% · 2 turns/);
  await page.tap('.sf-pantry article button:nth-child(2)');
  assert.equal(await page.evaluate(()=>window.spent),undefined);
  const target=await page.$eval('.sf-pantry .focus [data-item]',el=>el.dataset.item);
  await page.waitForSelector('.sf-pantry .focus .sp-live canvas',{timeout:2500});
  await page.tap('.sf-pantry .sf-choice button');
  assert.ok(await page.evaluate(()=>document.querySelector('#lspin canvas')===sharedCanvas));
  const stopped=await page.evaluate(()=>window.drawCount);
  await new Promise(r=>setTimeout(r,220));
  assert.equal(await page.evaluate(()=>window.drawCount),stopped);
  assert.equal(await page.evaluate(()=>window.spent),target);
  assert.deepEqual(errors,[]);
  console.log('PASS Spisa touch, scroll, expiration, 30 items, checkout, selection, use and modal cleanup');
} finally {
  await browser?.close();
  server.close();
}
