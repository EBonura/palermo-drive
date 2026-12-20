// Run against a packaged build or a staging URL with PD_CHROME set.
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const [target='dist',out]=process.argv.slice(2);
const server=target.startsWith('https:') ? null : await startServer(resolve(target),'');
const url=server ? 'http://127.0.0.1:'+server.port : target;
if(out) mkdirSync(out,{recursive:true});
const pp=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const browser=await pp.launch({executablePath:process.env.PD_CHROME,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
try {
  const p=await browser.newPage(), errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.setViewport({width:956,height:440,isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await p.goto(url+'/?debug&play&time=23&at=-729.6,-944.3,0&cash=125&help=0&p2p=off&cloud=off',{waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>window.game?.vendors && !document.querySelector('#loading:not(.gone)'),{timeout:60000});
  const pause=ms=>new Promise(r=>setTimeout(r,ms));
  const shot=name=>out?p.screenshot({path:resolve(out,name+'.jpg'),quality:91}):null;
  await p.evaluate(()=>game.setOnFoot(true));
  await p.waitForFunction(()=>game.car.onFoot&&game.driver3d().action==='Idle');
  await p.waitForFunction(()=>[...__peds.scripted.values()].filter(c=>c.crowd && !c.sit).length>=4);
  const start=await p.evaluate(()=>{
    const [x,z]=[-732.7,-954.7]; // Krust doorway, no street vendor
    const d=__peds, group=[...d.scripted.values()].filter(c=>c.crowd && !c.sit && (c.x-x)**2+(c.z-z)**2<100);
    // Find an open approach from the street. Choose the same standing
    // guest by identity, independent of the order of local crowd slots.
    group.sort((a,b)=>a.appearanceId-b.appearanceId);
    const open=(x,z)=>d.walkCell(x,z) && !game.props.collideFoot({x,z},.3,true) && !game.walls2d.some(x-.31,z-.31,x+.31,z+.31,w=>{
      const dx=w[2]-w[0],dz=w[3]-w[1],ax=x-w[0],az=z-w[1];
      const t=Math.max(0,Math.min(1,(ax*dx+az*dz)/(dx*dx+dz*dz || 1)));
      return (ax-t*dx)**2+(az-t*dz)**2<.31**2;
    });
    let best=null;
    for(const c of group)for(let j=0;j<24;j++){
      const h=j*Math.PI/12,s=Math.sin(h),f=Math.cos(h);
      let clear=true;
      for(let k=-9;k<6;k++){
        const ax=c.tx+s*k*.25,az=c.tz+f*k*.25;
        if(!open(ax,az) || group.some(g=>g!==c && (ax-g.tx)**2+(az-g.tz)**2<.72**2)){
          clear=false;break;
        }
      }
      if(!clear || !open(c.tx+f*.79,c.tz-s*.79) || !open(c.tx-f*.79,c.tz+s*.79))continue;
      const score=(c.tx-x)*s+(c.tz-z)*f;
      if(!best || score<best.score)best={c,s,f,h,score};
    }
    if(!best)throw Error('No clear pavement at the pub entrance');
    const {c,s,f,h}=best;
    const a=c.tx-2.25*s,b=c.tz-2.25*f;
    Object.assign(game.car,{x:a,z:b,vx:0,vz:0,th:h,footViewHeading:h});
    const info={x:c.tx,z:c.tz,key:c.appearanceId,n:group.length};
    window.probeGuest=()=>{
      const q=game.car;
      return {away:Math.hypot(c.x-info.x,c.z-info.z),distance:Math.hypot(q.x-c.x,q.z-c.z),
        progress:(q.x-a)*s+(q.z-b)*f,identity:c.appearanceId,exists:d.scripted.has(c.id)};
    };
    return info;
  });
  console.log('Krust',start);
  await pause(600);await shot('approach');
  await p.evaluate(()=>{
    window.path=[];
    const sample=()=>{
      path.push(probeGuest());
      if(path.length<170)requestAnimationFrame(sample);
    };
    sample();
  });
  await p.keyboard.down('w');
  await p.waitForFunction(()=>probeGuest().progress>1.75,{timeout:3500});await shot('pass');
  await p.waitForFunction(()=>probeGuest().progress>3.4,{timeout:1600}).catch(()=>{});await p.keyboard.up('w');
  await pause(1750);await shot('return');
  const [samples,final]=await p.evaluate(()=>[path,probeGuest()]);
  const offset=Math.max(...samples.map(a=>a.away)),gap=Math.min(...samples.map(a=>a.distance));
  console.log({offset,gap,final});
  assert.equal(final.identity,start.key);
  assert.ok(samples.every(a=>a.exists));
  assert.ok(offset>.3 && offset<=.8,'one step to let someone through');
  assert.ok(gap>.4,'no walking through bodies');
  assert.ok(final.progress>3,'player crosses the original spot');
  assert.ok(final.away<.05,'guest returns to their group');
  assert.deepEqual(errors,[]);
} finally {await browser.close();server?.server.close();}
