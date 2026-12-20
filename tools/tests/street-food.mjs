// Approach a real Manci and grill, buy, then eat. No nitro from standing in a ring.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
const {startServer}=await import(resolve('tools/build/serve.mjs'));
const puppeteer=createRequire(resolve('tools/build/package.json'))('puppeteer-core');
const target=process.argv[2] || 'dist', out=process.argv[3];
if (out) mkdirSync(out,{recursive:true});
const local=!target.startsWith('https://');
const server=local ? await startServer(resolve(target),'') : null;
const base=local ? 'http://127.0.0.1:'+server.port : target;
const browser=await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist','--mute-audio']});
try {
  const page=await browser.newPage(), errors=[];
  await page.setViewport({width:896,height:414,isMobile:true,hasTouch:true,deviceScaleFactor:1.5});
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
  page.on('console',m=>{if(/WebGL: INVALID|shader error|keeping previous artwork/i.test(m.text())){errors.push(m.text());console.error(m.text().slice(0,400));}});
  const shot=async name=>{if(out)await page.screenshot({path:resolve(out,name+'.jpg'),quality:92});};
  await page.goto(base+'/?play&cash=125&mapdebug&view=list&debug&help=0&weather=clear&time=13&streets=on&cloud=off&p2p=off&at=-102,-230,1.79&veh=calessino',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.game?.world && !document.querySelector('#loading:not(.gone)') && window.__peds?.crowd?.debug().count>0,{timeout:65000});
  await page.waitForFunction(()=>__peds.N.n>20);
  await new Promise(r=>setTimeout(r,1300));
  const pause=ms=>new Promise(r=>setTimeout(r,ms));
  await page.evaluate(()=>{
    window.meals=[];
    addEventListener('pd-food',ev=>meals.push(ev.detail));
  });
  for(const [kind,item] of [['manci','accarne'],['grill','sticca']]){
    const location=await page.evaluate(kind=>{
      const {friend,vendors}=__missions;
      const stop=window.stopUnderTest=kind==='manci'?friend.stops.find(s=>s.label==='manci:malaspina'):vendors.find(s=>s.kind==='stigghiola');
      const id=kind+':'+stop.o.id;
      game.car.nos=0;
      game.goTo(stop.x,stop.z);
      return {id,x:stop.x,z:stop.z};
    },kind);
    await page.waitForFunction(({x,z})=>!document.querySelector('.pd-tr.on')&&Math.hypot(game.car.x-x,game.car.z-z)<100&&Number.isFinite(stopUnderTest.sx),{timeout:40000},location);
    await page.evaluate(()=>{
      function stand(){
        Object.assign(game.car,{x:stopUnderTest.sx,z:stopUnderTest.sz,vx:0,vz:0,vf:0});
        window.hold=requestAnimationFrame(stand);
      }
      stand();
    });
    await pause(1700);
    await shot(kind);
    const res=await page.evaluate(({id,item})=>{
      cancelAnimationFrame(hold);
      const {car,spisa,vendors}=game;
      const seller=vendors.all.find(s=>s.id===id);
      const atCounter=car.nos,events=meals.slice(),before=spisa.status().panza;
      const purchased=spisa.buy(seller,{[item]:1});
      const paid=car.nos,ate=spisa.use(item);
      return {atCounter,events,before,purchased,paid,ate,nos:car.nos,panza:spisa.status().panza,meals};
    },{...location,item});
    console.log(location.id,res);
    assert.ok(res.atCounter<.01);
    assert.equal(res.purchased,true);
    assert.equal(res.paid,res.atCounter);
    assert.equal(res.ate,true);
    if(kind==='manci'){
      assert.equal(res.events.filter(s=>s.id===location.id).length,1);
      assert.ok(res.panza>res.before);
    }else{
      assert.equal(res.events.filter(s=>s.kind==='stigghiola').length,0);
      assert.equal(res.meals.filter(s=>s.kind==='stigghiola').length,1);
      assert.ok(Math.abs(res.nos-.80)<.01);
    }
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();server?.server.close()}
