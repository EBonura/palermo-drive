// Exercise Cafudda on foot and real, loaded Piazza Bologni props.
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
  await page.evaluate(()=>game.setOnFoot(true));
  await page.waitForFunction(()=>game.car.onFoot&&game.driver3d().action==='Idle',{timeout:4000});
  await page.evaluate(()=>{
    const {car:c,camera:cam}=game;
    const seats=[...new Set([...__props.phys.grid.values()].flat())].filter(o=>o.sp?.cafe&&!o.dead).sort((a,b)=>Math.hypot(a.x+100,a.z-100)-Math.hypot(b.x+100,b.z-100));
    const clearance=o=>{
      const p=__peds;
      let d=Infinity;
      for(let i=0;i<p.N.n;i++)d=Math.min(d,Math.hypot(p.X[i]-o.x,p.Z[i]-o.z));
      return d;
    };
    seats.sort((a,b)=>clearance(b)-clearance(a));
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
  await wait(70);await shot('before');
  await page.keyboard.press('f');await wait(450);await shot('slap');
  const result=await page.evaluate(()=>{
    const models=[...new Set([...__props.phys.grid.values()].flat())].filter(c=>c.st===0&&!c.dead);
    const moved=Math.hypot(chair.x-anchor[0],chair.z-anchor[1]);
    function test(filter) {
      for(const c of models.filter(filter)) {
        const radius=c.circ[0][2]+.33;
        for(let t=0;t<6.2;t+=Math.PI/4) {
          const fx=Math.sin(t),fz=Math.cos(t);
          const hit=game.props.slap(c.x-fx*radius,c.y0,c.z-fz*radius,fx,fz,game.walls2d,game.hooks);
          if(hit && (c.st!==0 || Math.hypot(c.vx||0,c.vz||0)>.1))return [c.model,c.st,c.vx,c.vz];
        }
      }
      return null;
    }
    function cone() {
      for(const c of game.ramps.slapCones.bodies) {
        if(c.state!==0)continue;
        const hit=game.props.slap(c.x,c.y,c.z-.7,0,1,game.walls2d,game.hooks);
        if(hit && c.state===1)return [c.vy,c.vz];
      }
      return null;
    }
    return {moved, cone:cone(), table:test(c=>c.sp.cafe&&c.sp.table&&c!==table),
      bin:test(c=>c.sp.kind==='bin'), small:test(c=>c.model==='bin_small')};
  });
  console.log(result);
  assert.ok(result.moved>.05,'F slap displaces a real café chair');
  assert.deepEqual(result.cone,[3.4,5.5],'work-zone cone takes off');
  assert.ok(result.table,'table slides');
  assert.equal(result.bin?.[1],'fall','cassonetto tips');
  assert.equal(result.small?.[1],'fly','small bin flies');
  assert.deepEqual(errors,[]);
} finally {await browser.close();server?.server.close()}
