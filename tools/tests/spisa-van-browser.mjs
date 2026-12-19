// node tools/tests/spisa-van-browser.mjs [build directory] [screenshot directory]
import { startServer } from '../build/serve.mjs';
import { CHROME, GPU_ARGS } from '../build/browser.mjs';
import { createRequire } from 'node:module';
import path from 'node:path';
import fs from 'node:fs';
import assert from 'node:assert/strict';

const puppeteer=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const modules=new URL('../build/node_modules/',import.meta.url);
const {server,port}=await startServer(path.resolve(process.argv[2] || '.'),new URL('three/',modules).pathname);
const base='http://127.0.0.1:'+port;
const out=process.argv[3];
if(out)fs.mkdirSync(out,{recursive:true});
const errors=[];
let browser;
try {
  browser=await puppeteer.launch({executablePath:CHROME,headless:true,args:GPU_ARGS});
  const page=await browser.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  await page.setViewport({width:900,height:460,deviceScaleFactor:1.5,isMobile:true,hasTouch:true});
  // Source builds use a CDN. Serve the same dependencies locally.
  await page.setRequestInterception(true);
  page.on('request',r=>{
    const url=r.url(), cdn='https://cdn.jsdelivr.net';
    if(url.startsWith(cdn+'/npm/three@'))r.continue({url:url.replace(cdn,base+'/__cdn')});
    else if(url.startsWith(cdn+'/npm/screenfull@'))r.respond({status:200,headers:{'access-control-allow-origin':'*'},
      contentType:'application/javascript',body:fs.readFileSync(new URL('screenfull/index.js',modules))});
    else if(url.startsWith('http')&&!url.startsWith(base+'/'))r.abort();
    else r.continue();
  });
  await page.goto(base+'/?cash=125&help=0&cloud=off&p2p=off&time=13&debug&play&fixres');
  await page.waitForFunction(()=>window.game?.vendors&&!document.querySelector('#loading:not(.gone)'),{timeout:60000});
  // Exercise both sides of the streaming boundary and verify that badges
  // never stand alone in place of a physical counter, even at night.
  const represented=await page.evaluate(()=>{
    const {vendors,scene,walls2d}=game, results=[];
    for(const v of vendors.all.filter(v=>v.id.startsWith('food:'))){
      vendors.update(v.x,v.z,true,21);
      const group=scene.getObjectByName('spisa:'+v.id), body=group?.getObjectByName(v.van?.model);
      if(!group || !group.children.some(o=>!o.isSprite))throw Error('Missing counter '+v.id);
      if(v.van && !body?.isInstancedMesh)throw Error('Missing parked Ape '+v.id);
      const edges=new Set();
      const collect=()=>walls2d.query(v.x-5,v.z-5,v.x+5,v.z+5,e=>edges.add(e));
      collect();
      vendors.update(v.x+300,v.z+300,false,12);
      if(group.parent)throw Error('Retained shop '+v.id);
      if(v.van) {
        walls2d.query(v.x-5,v.z-5,v.x+5,v.z+5,e=>edges.delete(e));
        if(edges.size<4 || [...edges].some(e=>!Number.isFinite(e.crest)))throw Error('Invalid hull '+v.id);
      }
      results.push(v.id);
    }
    return results;
  });
  assert.equal(represented.length,41);
  const grills=await page.evaluate(()=>window.__missions.vendors.map(v=>{
    const shop=game.vendors.all.find(s=>s.id==='grill:'+v.o.id);
    return shop && Math.hypot(shop.x-v.x,shop.z-v.z);
  }));
  assert.deepEqual(grills,[0,0,0,0]);
  await page.evaluate(()=>game.placeAt(1184.8,-4091.4,.2742));
  await page.waitForFunction(()=>document.querySelector('#sp-vendor:enabled:not([hidden])')?.innerText.includes('Arenella'));
  await page.waitForFunction(()=>game.scene.getObjectByName('spisa:food:arenella')?.getObjectByName('apeFood'));
  if(out) {
    await page.waitForFunction(()=>[...game.world.tiles.values()].some(t=>t.i===2 && t.j===-9 && t.lod===2));
    await new Promise(r=>setTimeout(r,1200));
    await page.screenshot({path:path.join(out,'arenella-road.png')});
  }
  await page.tap('#sp-vendor');
  await page.waitForFunction(()=>game.spisaUI.mode()==='shop');
  assert.match(await page.$eval('#spisa',e=>e.innerText),/Panino panelle e crocchè/);
  if(out)await page.screenshot({path:path.join(out,'arenella-shop.png')});
  await page.tap('#spisa [data-do=more]');
  await page.waitForSelector('#spisa [data-do=pay]:enabled');
  await page.tap('#spisa [data-do=pay]');
  await page.waitForFunction(()=>game.spisa.count('panelle')===1,{timeout:4000});
  assert.deepEqual(errors,[]);
  console.log(represented.length,'physical food counters verified. Panelle purchased by touch at Arenella.');
} finally {await browser?.close();server.close();}
