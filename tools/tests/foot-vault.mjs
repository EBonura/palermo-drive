// PD_CHROME=… node tools/tests/foot-vault.mjs dist
// Walk against a streamed fence, jump over it, and repeat with a higher
// barrier at the same coordinates to prove the controller is still solid.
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
  await p.goto(base+'/?play&debug&fixres&help=0&time=13&weather=clear&cloud=off&p2p=off&at=-415.8,89.8,0',{waitUntil:'domcontentloaded'});
  await p.waitForFunction(()=>window.game?.world && !document.querySelector('#loading:not(.gone)'),{timeout:85000});
  await p.evaluate(()=>game.setOnFoot(true));
  await p.waitForFunction(()=>game.car.onFoot && game.driver3d()?.action==='Idle');
  await p.waitForFunction(()=>{
    let found=false;
    game.walls2d.query(-520,-25,-280,225,s=>{
      if(s.crest===undefined)return;
      const h=s.crest-game.groundY(s[0],s[1]);
      if(h>1.05 && h<1.55) found=true;
    });
    return found;
  },{timeout:10000});
  const report=await p.evaluate(()=>{
    const {keys,car,walls2d,walkPhysics,groundY}=game;
    const candidates = new Set();
    walls2d.query(-520,-25,-280,225,s=>{
      if(s.crest===undefined || s.profile || s.posts)return;
      const h=s.crest-groundY(s[0],s[1]);
      if(h>1.05 && h<1.55 && Math.hypot(s[2]-s[0],s[3]-s[1])>1.1)candidates.add(s);
    });
    const dt=1/120;
    for(const s of candidates) {
      const x=(s[0]+s[2])/2, z=(s[1]+s[3])/2, h=s.crest+s.rise*.5-groundY(x,z);
      const th=Math.atan2(s[1]-s[3],s[2]-s[0]);
      const dx=Math.sin(th),dz=Math.cos(th);
      const along=()=>dx*(car.x-x)+dz*(car.z-z);
      const cross=jump=>{
        Object.assign(car,{x:x-.72*dx,z:z-.72*dz,th,footViewHeading:th,vx:0,vz:0,deck:0,lift:0});
        keys.KeyW=true;
        for(let i=0;i<45;i++)walkPhysics(dt);
        const before=along();
        let apex=0,clearance=null;
        for(let i=0;i<155;i++){
          keys.Space=jump && i<3;
          keys.KeyW=i<96 && along()<.6;
          walkPhysics(dt);
          const y=game.pedestrianState.jumpHeight;
          apex=Math.max(apex,y);
          if(clearance===null && along()>0)clearance=y-h;
        }
        keys.KeyW=keys.Space=false;
        return {before,after:along(),apex,clearance,landed:game.pedestrianState.jumpHeight===0};
      };
      const walk=cross(false);
      if(Math.abs(walk.before+.28)>.025 || Math.abs(walk.after+.28)>.025)continue;
      const jump=cross(true);
      if(jump.after<.29 || jump.clearance==null || jump.clearance<0)continue;
      const tall=Object.assign(s.slice(0,4),{crest:s.crest+1,rise:s.rise});
      walls2d.addSeg(tall,...tall);
      try{return {x,z,h,walk,jump,tall:cross(true)};}
      finally{walls2d.removeSeg(tall);}
    }
    return {candidates:candidates.size};
  });
  console.log(report);
  assert.deepEqual(errors,[]);
  assert.ok(report.jump?.landed && report.jump.apex>1.07 && report.jump.after>.28, 'No complete low-wall crossing');
  assert.ok(report.tall.landed && report.tall.apex>.9 && report.tall.after<-.26, 'Tall control wall must block the walker');
} finally {await browser.close();server?.server.close();}
