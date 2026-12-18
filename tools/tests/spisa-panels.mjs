// tools/release/withbrowser.sh node tools/tests/spisa-panels.mjs
// Exercise the actual stock, HUD and panels without loading the city.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {startServer} from '../build/serve.mjs';

const puppeteer = createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const {server,port} = await startServer(process.cwd());
let browser;
try {
  browser = await puppeteer.launch({executablePath:process.env.PD_CHROME});
  const page = await browser.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.setViewport({width:844,height:390,hasTouch:true,isMobile:true});
  await page.goto('http://127.0.0.1:'+port+'/src/spisa/ui.js');
  await page.setContent(`<meta name=viewport content="width=device-width">
    <link rel=stylesheet href="/src/mobile.css"><link rel=stylesheet href="/src/ui.css">
    <div id="hud"><div id="pd-card"></div><div class="hz hz-social"></div><div class="hz hz-bottom"><div class="hz-act"></div></div></div>`);
  await page.evaluate(async()=>{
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
  await page.evaluate(()=>{ fill(); ui.update(vendor,true); });
  await page.tap('#sp-bag');
  assert.equal(await page.$$eval('.sp-list [data-row]',rows=>rows.length),4);
  await page.tap('[data-do=all]');
  assert.equal(await page.$$eval('.sp-list [data-row]',rows=>rows.length),30);
  const c=await page.createCDPSession();
  for(let y=275;y>120;y-=10){
    await c.send('Input.dispatchTouchEvent',{type:y===275?'touchStart':'touchMove',touchPoints:[{x:420,y}]});
  }
  await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.waitForFunction(()=>document.querySelector('.sp-list').scrollTop>0);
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
    const premium=document.querySelector('#sp-title').textContent.includes('+50%');
    for (const key of ['right','down','right','pay']) ui.action(key);
    return [count,premium,before-wallet.cash];
  }),[30,true,3.75]);
  assert.deepEqual(errors,[]);
  console.log('PASS Spisa touch, scroll, expiration, 30 items, checkout, selection, use and modal cleanup');
} finally {
  await browser?.close();
  server.close();
}
