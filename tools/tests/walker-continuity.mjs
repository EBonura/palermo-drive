// Run with PD_CHROME set. Follow one scheduled walker from a slap to a fight, or back to their route.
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
  await page.goto(base+'/?play&debug&help=0&weather=clear&time=13&streets=on&cloud=off&p2p=off&at=-102,-230,1.79&veh=calessino',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.game?.world && !document.querySelector('#loading:not(.gone)') && window.__peds?.crowd?.debug().count>0,{timeout:65000});
  await page.waitForFunction(()=>__peds.N.n>20);
  await new Promise(r=>setTimeout(r,1300));
 await page.evaluate(()=>game.setOnFoot(true))
 await page.waitForFunction(()=>game.car.onFoot&&game.driver3d().action==='Idle')
  const retaliate=process.argv[4]!=='recover';
  const actor=await page.evaluate(retaliate=>{
    const p=__peds,c=game.car;
    let at=-1,dist=45;
    for(let i=0;i<p.N.n;i++){
      const model=p.VARIANTS[p.VAR[i]],d=Math.hypot(p.X[i]-c.x,p.Z[i]-c.z);
      if(!p.streetIds[i]||p.ST[i]>=3||p.LEAVE[i]>=0||model.chair||model.pair||
        !/^(ragazzo|amico|teen|signor|tuta|shirt|tourist|glam)/.test(model.id))continue;
      if(d<dist && d>3){dist=d;at=i;}
    }
    if(at<0)throw Error('No eligible walker around Maqueda');
    const i=at,key=p.who(i),v=p.VAR[i],x=p.X[i],z=p.Z[i];
    window.followWalker=()=>{
      const j=p.streetIds.indexOf(key);
      const cast=[...p.scripted.values()].filter(a=>a.appearanceId===key);
      const a=cast[0];
      const seen=j>=0&&j<p.N.n;
      return {seen,slot:j,stage:seen?p.ST[j]:-1,answer:seen?p.comeback[j]:0,
        v:seen?p.VAR[j]:a?.v,size:seen?p.SIZE[j]:a?.size,
        count:cast.length,scene:game.sfida.active(),id:a?.id,
        x:seen?p.X[j]:a?.x,z:seen?p.Z[j]:a?.z};
    };
    window.claims=[];
    addEventListener('pd-grudge',e=>claims.push({...e.detail}));
    Object.assign(c,{x:x-1.65,z,th:Math.PI/2,footViewHeading:Math.PI/2,vx:0,vz:0});
    // Give the witness roll a miss. Choose the victim's response only for
    // the recovery tick. All physical motion uses the live game update.
    const random=Math.random;
    try { Math.random=()=>.9; p.knock(i,1,0,true); } finally { Math.random=random; }
    game.filmCam=cam=>{
      const a=followWalker(); if(a.x==null||a.scene)return;
      const h=a.seen?p.HOP[a.slot]:0,y=game.groundY(a.x,a.z);
      cam.position.set(a.x-4,y+1.7+h,a.z-1.3);
      cam.lookAt(a.x,y+.9+h,a.z);
    };
    return {key,v,size:p.SIZE[i],model:p.VARIANTS[v].id,x,z};
  },retaliate);
  console.log({actor,retaliate});
  await shot('flight');
  await page.waitForFunction(()=>followWalker().stage===5,{timeout:4500});
  await shot('landing');
  await page.waitForFunction(()=>followWalker().stage===6,{timeout:4000});
  await page.evaluate(retaliate=>{
    const orig=Math.random;
    Math.random=()=>retaliate?0.0001:.999;
    const restore=()=>{
      if(followWalker().stage===6)requestAnimationFrame(restore);
      else Math.random=orig;
    };
    requestAnimationFrame(restore);
    setTimeout(()=>Math.random=orig,850);
  },retaliate);
  await new Promise(r=>setTimeout(r,570));
  const recovered=await page.evaluate(()=>({walker:followWalker(),claims}));
  console.log(recovered);
  await shot('response');
  assert.equal(recovered.walker.v,actor.v);
  assert.ok(Math.abs(recovered.walker.size-actor.size)<.001);
  if(retaliate) {
    assert.ok(recovered.claims.some(a=>a.ok&&a.appearanceId===actor.key));
    assert.equal(recovered.walker.count,1);
    await page.waitForFunction(()=>game.sfida.active(),{timeout:12500});
    await page.evaluate(()=>game.filmCam=null);
    await new Promise(r=>setTimeout(r,2700));
    await shot('fight');
    const foe=await page.evaluate(()=>followWalker());
    console.log({foe});
    assert.equal(foe.v,actor.v);
    assert.equal(foe.count,1);
    assert.ok(!foe.seen);
  } else {
    for(let k=0;k<14;k++) {
      await new Promise(r=>setTimeout(r,450));
      const walker=await page.evaluate(()=>followWalker());
      assert.ok(walker.seen);
      assert.equal(walker.v,actor.v);
      assert.equal(walker.count,0);
    }
    await shot('back');
    console.log('back',await page.evaluate(()=>followWalker()));
  }
  assert.deepEqual(errors,[]);
} finally {await browser.close();server?.server.close()}
