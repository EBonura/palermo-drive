import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { startServer } from '../build/serve.mjs';
const pp=createRequire(resolve('tools/build/package.json'))('puppeteer-core');
const root=process.argv[2]||'dist';
const server=root.startsWith('https://') ? null : await startServer(resolve(root),'');
const base=server ? 'http://127.0.0.1:'+server.port : root;
const browser=await pp.launch({executablePath:process.env.PD_CHROME,headless:true,
  args:['--mute-audio','--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist']});
try {
  const p=await browser.newPage(), errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.setViewport({width:844,height:390,deviceScaleFactor:2,isMobile:true,hasTouch:true});
  await p.goto(base+'/?play&debug&fixres&help=0&weather=clear&cloud=off&p2p=off&at=786,161,0',{waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>window.__dancehall && window.__peds?.crowd?.ready && !document.querySelector('#loading:not(.gone)'),{timeout:65000});
  // Use the real offline time slider event while the menu is up. A forced
  // ?time or ?dancehall URL would bypass this daytime-to-night transition.
  await p.evaluate(()=>dispatchEvent(new CustomEvent('pd-time-hour',{detail:12})));
  await p.waitForFunction(()=>!__dancehall.state().active && Math.abs(game.dayNight.time.hour-12)<.1);
  await p.keyboard.press('Escape');
  await p.waitForFunction(()=>document.documentElement.classList.contains('pd-paused'));
  await p.evaluate(()=>{
    window.castIds=[];
    const ped=game.pedestrians, spawn=ped.spawnDancer;
    ped.spawnDancer=(...args)=>{const id=spawn(...args);castIds.push(id);return id;};
    dispatchEvent(new CustomEvent('pd-time-hour',{detail:23.5}));
  });
  await p.waitForFunction(()=>__dancehall.state().active && __dancehall.state().plug==='on');
  function positions() {
    const actors=castIds.map(id=>game.pedestrians.puppet(id));
    return [actors.length,
      actors.filter(c=>c && Math.hypot(c.x-776,c.z-156)<30).length,
      actors.filter(c=>c && c.lift>=1).length,
      actors.filter(c=>c && c.beat!=null).length,
      actors.filter(c=>c && c.px!=null && Math.hypot(c.px-776,c.pz-156)<30).length];
  }
  const paused=await p.evaluate(positions);
  assert.deepEqual(paused.slice(0,4),[261,261,5,4]);
  await p.keyboard.press('Escape');
  await p.waitForFunction(()=>!document.documentElement.classList.contains('pd-paused'));
  await new Promise(r=>setTimeout(r,1300));
  assert.deepEqual(await p.evaluate(positions),[261,261,5,4,261]);
  await p.evaluate(()=>game.setOnFoot(true));
  await p.waitForFunction(()=>game.car.onFoot && game.driver3d()?.action==='Idle');
  const result=await p.evaluate(()=>{
    const {keys,car,walkPhysics,groundY}=game, {at}=__dancehall;
    const th=216*Math.PI/180, dx=Math.sin(th), dz=Math.cos(th);
    const [x0,z0]=at(0,0);
    const along=()=>dx*(car.x-x0)+dz*(car.z-z0);
    const across=()=>dz*(car.x-x0)-dx*(car.z-z0);
    const move=(f,r,to,jump=false,back=false,side=false)=>{
      const axis=side?across:along;
      const [x,z]=at(f,r), yaw=th+(back?Math.PI:0)+(side?Math.PI/2:0);
      Object.assign(car,{x,z,th:yaw,footViewHeading:yaw,vx:0,vz:0,deck:f>7.7 && Math.abs(r)<3.75?1.1:0,lift:0});
      let peak=0,prev=car.deck,step=0;
      for(let i=0;i<380;i++){
        keys.Space=jump && i<3;
        keys.KeyW=back?axis()>to:axis()<to;
        walkPhysics(1/120);
        const elevation=car.deck+game.pedestrianState.jumpHeight;
        peak=Math.max(peak,elevation);
        step=Math.max(step,Math.abs(elevation-prev));prev=elevation;
      }
      keys.Space=keys.KeyW=false;
      return {end:axis(),deck:car.deck,peak,step};
    };
    const wall=move(6.8,0,8);
    const jump=move(6.85,0,8.1,true);
    const down=move(10.45,-3.4,-8.25,false,true,true);
    const off=move(8,0,6.2,true,true);
    const up=move(10.45,-8.25,-3.55,false,false,true);
    return {wall,jump,down,off,up,feet:groundY(car.x,car.z)+car.lift,top:game.scene.getObjectByName('dancehall').userData.stacks.children[0].position.y+1.1};
  });
  console.log(result,errors);
  assert.ok(result.wall.end<7.5 && result.wall.peak<.1);
  assert.ok(result.jump.end>=7.7 && result.jump.peak>1.1 && result.jump.step<.1);
  assert.ok(result.off.end<7.7 && result.off.peak>1.8 && result.off.deck<.01);
  assert.ok(result.down.end< -8 && result.down.step<.1);
  assert.ok(result.up.end>=-3.75 && result.up.step<.1 && Math.abs(result.feet-result.top)<.02);
  await p.evaluate(()=>__dancehall.setNight(false));
  await p.waitForFunction(()=>!__dancehall.state().active && game.car.deck<.01,{timeout:7000});
  assert.deepEqual(errors,[]);
  console.log('Ramp, platform, jump and teardown passed');
} finally { await browser.close();server?.server.close(); }
