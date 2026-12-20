// Drive the horn and walk into a real terrace on Piazza Bologni.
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
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  await page.goto(base+'/?play&debug&help=0&weather=clear&time=13&streets=on&cloud=off&p2p=off&at=-100,100,0&veh=calessino',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.game?.world && !document.querySelector('#loading:not(.gone)') && window.__peds?.N.n>10,{timeout:70000});
  await wait(1800);
  const start=await page.evaluate(()=>{
    const {car:c}=game, p=__peds;
    const all=Array.from(new Set([...__props.phys.grid.values()].flat())).filter(o=>o.sp?.cafe&&!o.dead);
    window.seats=all.sort((a,b)=>Math.hypot(a.x+100,a.z-100)-Math.hypot(b.x+100,b.z-100));
    const people=Array.from({length:p.N.n},(_,i)=>i).filter(i=>p.ST[i]<3 && p.LEAVE[i]<0)
      .sort((i,j)=>Math.hypot(p.X[i]-c.x,p.Z[i]-c.z)-Math.hypot(p.X[j]-c.x,p.Z[j]-c.z));
    const k=people.find(i=>Math.hypot(p.X[i]-c.x,p.Z[i]-c.z)>3);
    c.th=Math.atan2(p.X[k]-c.x,p.Z[k]-c.z);
    window.honks=0;
    addEventListener('pd-horn',()=>{honks++; window.response=people.filter(i=>p.RX[i]===5&&(p.ST[i]===3||p.comeback[i]>0)).length;});
    return [c.x,c.z,people.length,all.length,all.slice(0,4).map(o=>[o.model,o.x,o.z])];
  });
  console.log('Piazza Bologni',start);
  await page.keyboard.down('h');await wait(310);await shot('horn');await page.keyboard.up('h');
  const horn=await page.evaluate(()=>[honks,window.response]);
  console.log('Horn pulses and visible responses',horn);
  assert.ok(horn[0]>0&&horn[1]>0);
  await page.evaluate(()=>game.setOnFoot(true));
  await page.waitForFunction(()=>game.car.onFoot&&game.driver3d().action==='Idle',{timeout:4000});
  await page.evaluate(()=>{
    const {car:c,camera:cam}=game;
    const a=window.chair=seats.find(o=>{
      if(o.sp.table || Math.hypot(o.x+100,o.z-100)>18) return false;
      const b=seats.find(t=>t.sp.table&&Math.hypot(o.x-t.x,o.z-t.z)<.66);
      if(!b)return false;
      const x=o.x+1.5*(o.x-b.x),z=o.z+1.5*(o.z-b.z);
      return !game.props.collideFoot({x,z},.34,true) && __peds.walkCell(x,z);
    });
    const b=window.table=seats.find(o=>o.sp.table&&Math.hypot(o.x-a.x,o.z-a.z)<.66);
    const t=Math.atan2(b.x-a.x,b.z-a.z), sn=Math.sin(t), cs=Math.cos(t);
    Object.assign(c,{x:a.x-sn*.82,z:a.z-cs*.82,th:t,footViewHeading:t,vx:0,vz:0});
    window.anchor=[a.x,a.z,b.x,b.z];
    game.filmCam=window.frameChair=()=>{
      cam.position.set(anchor[0]+cs*1.6-sn*4.3,a.y+2.1,anchor[1]-sn*1.6-cs*4.3);
      cam.lookAt(anchor[0],a.y+.7,anchor[1]);
    };
  });
  await wait(260);await shot('before');
  await page.evaluate(()=>game.filmCam=null);await page.keyboard.down('w');await wait(840);await page.keyboard.up('w');
  await page.evaluate(()=>game.filmCam=frameChair);await wait(350);await shot('after');
  console.log(await page.evaluate(()=>[anchor,game.car.x,game.car.z,game.car.th]));
  const moved=await page.evaluate(()=>[Math.hypot(chair.x-anchor[0],chair.z-anchor[1]),Math.hypot(table.x-anchor[2],table.z-anchor[3])]);
  console.log('Displacement in metres',moved);
  assert.ok(moved[0]>.10&&moved[1]>.03);
  assert.deepEqual(errors,[]);
} finally {await browser.close();server?.server.close()}
