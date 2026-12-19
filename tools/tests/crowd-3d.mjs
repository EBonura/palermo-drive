// Run with PD_CHROME set. Checks two consecutive hits on the same pedestrian in a mobile viewport.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { startServer } from '../build/serve.mjs';
const puppeteer=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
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
  await page.goto(base+'/?play&debug&help=0&weather=clear&time=13&cloud=off&p2p=off&at=133,229,-2.665&veh=calessino',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.game?.world && !document.querySelector('#loading:not(.gone)') && window.__peds?.crowd?.debug().count>0,{timeout:65000});
  await page.waitForFunction(()=>__peds.N.n>20);
  await new Promise(r=>setTimeout(r,1300));
  const stats=await page.evaluate(()=>__peds.crowd.debug());
  console.log(stats);
  assert.equal(stats.ready,true);
  assert.ok(stats.draws >= 1 && stats.draws <= 2);
  await shot('street');
  await page.evaluate(()=>{
    const p=__peds, c=game.car;
    let who=-1, best=Infinity;
    for(let i=0;i<p.N.n;i++){
      const d=Math.hypot(p.X[i]-c.x,p.Z[i]-c.z);
      if(d>4 && d<best && p.ST[i]<3 && !p.VARIANTS[p.VAR[i]].chair && p.LEAVE[i]<0) {
        who=p.UID[i]; best=d;
      }
    }
    if(who<0 || best>40) throw Error('No nearby pedestrian');
    window.slot=()=>p.UID.indexOf(who);
    game.filmCam=cam=>{
      const i=slot(),x=p.X[i],z=p.Z[i],y=game.groundY(x,z),h=p.HOP[i];
      const u=Math.atan2(c.x-x,c.z-z);
      cam.position.set(x+Math.sin(u)*4,y+1.65+h,z+Math.cos(u)*4);
      cam.lookAt(x,y+.97+h,z);
    };
  });
  for (const slap of [false,true]) {
    await page.evaluate(punch=>{
      const p=__peds,i=slot();
      if(i<0 || i>=p.N.n) throw Error('Lost walker');
      const vx=game.car.vx;
      if (!punch) game.car.vx=10; // Reproduce a real collision rather than an impact with a stationary car.
      try { p.knock(i,.5,.866,punch); } finally { game.car.vx=vx; }
    },slap);
    for (const [state,tag] of [[4,'flight'],[5,'landed'],[6,'rise'],[0,'comeback']]) {
      await page.waitForFunction(st=>{
        const p=__peds,i=slot();
        return st===0 ? p.ST[i]<4 && p.comeback[i]>0 && !p.ROLL[i] && !p.HOP[i] :
          p.ST[i]===st && (st!==4 || p.HOP[i]>.7) && (st!==6 || p.TMR[i]>.15);
      },{timeout:6000},state);
      if(tag==='flight') assert.ok(await page.evaluate(()=>__peds.crowd.debug().impacts>0),'missing articulated impact');
      if(!slap) await shot(tag);
    }
    const lines=await page.evaluate(()=>[...document.querySelectorAll('.shout')].map(el=>el.textContent));
    console.log(slap?'slap':'vehicle',lines);
    assert.ok(lines.length>0);
    await page.waitForFunction(()=>__peds.comeback[slot()]===0,{timeout:3500});
  }
  // Stress simultaneous hits with a mirror-like redraw between frames.
  // Only the first 16 bodies should need live skinning at close range.
  const pile=await page.evaluate(()=>{
    const c=__peds.crowd;
    c.begin();
    const start=performance.now();
    for (let i=0;i<24;i++) c.add(i,0,0,0,1,'tifoso','air',0,1,3,i,1,1,.37,1.6);
    c.end();
    const stats=c.debug();
    const ms=performance.now()-start;
    const live=game.scene.getObjectByName('Fighters and tumbling pedestrians');
    const tex=live.material.uniforms.uFrames.value;
    const frame=tex.image.data.slice();
    c.begin();
    for (let i=0;i<24;i++) c.add(i,0,0,0,1,'tifoso','air',0,1,3,i,1,1,.37,1.6);
    c.end();
    return {stats,ms,stable:frame.every((x,i)=>x===tex.image.data[i]&&Number.isFinite(x))};
  });
  console.log('Pile-up',pile);
  assert.equal(pile.stats.impacts,16);
  assert.equal(pile.stats.count,24);
  assert.ok(pile.stable && pile.stats.draws<=2);
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
  server?.server.close();
}
