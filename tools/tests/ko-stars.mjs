import assert from 'node:assert/strict';
import path from 'node:path';
import {mkdirSync} from 'node:fs';
if(process.argv[3]) mkdirSync(process.argv[3],{recursive:true});
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';

const puppeteer=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const {server,port}=await startServer(path.resolve(process.argv[2]),'');
let browser;
try {
  browser=await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']});
  const p=await browser.newPage(), errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  try{
    await p.setViewport({width:740,height:360,hasTouch:true,isMobile:true});
    await p.goto('http://127.0.0.1:'+port+'/?debug&cash=200&time=13&weather=clear&help=0&play&sfida=picciottu&fixres&p2p=off&cloud=off');
    await p.waitForSelector('.sf-fight .sf-bag:enabled',{visible:true,timeout:60000});
    await p.waitForFunction(()=>game.pedestrians.is3D() && __peds.crowd.debug().active>0,{timeout:8000});
    if(process.argv[3]) await p.screenshot({path:path.join(process.argv[3],'battle.png')});
    await p.evaluate(()=>{
      const f=game.sfida;
      window.fightPoses = new Set();
      const sample = () => {
        if (!f.active()) return;
        const driver = game.driver3d?.();
        if (driver?.visible && f.body()?.solid) window.fightPoses.add(driver.action);
        requestAnimationFrame(sample);
      };
      sample();
      const hit=setInterval(()=>{const d=f.debug(); if(!d||f.downed()){clearInterval(hit);return;}
        for(const foe of d.duel.foes) foe.pac=1;
        f.choose(0);
      },180);
    });
    await p.waitForFunction(()=>game.sfida.downed()>0,{timeout:50000});
    const poses=await p.evaluate(()=>[...window.fightPoses]);
    assert.ok(poses.includes('guard') && poses.includes('Sprint') &&
      poses.some(a=>['slap','punch','backhand'].includes(a)), '3D approach and strike: '+poses);
    const id=await p.evaluate(()=>{
      const id=game.sfida.downedInfo()[0].id;
      game.sfida.close();
      return id;
    });
    await p.waitForFunction(()=>!game.sfida.camOn());
    for (const side of [1,-1]) {
      await p.evaluate(side=>{
        const {x,z}=game.sfida.downedInfo()[0], y=game.groundY(x,z);
        game.filmCam=c=>{c.position.set(x,y+1.75,z+side*4); c.lookAt(x+side*.7,y+.28,z);};
      },side);
      await p.evaluate(async()=>{for(let i=0;i<6;i++)await new Promise(requestAnimationFrame);});
      const offsets=await p.evaluate(id=>{
        const c=game.pedestrians.puppet(id);
        const stars=game.scene.children.filter(s=>s.isSprite&&s.scale.x===.28);
        const mean=key=>stars.reduce((sum,s)=>sum+s.position[key],0)/stars.length;
        const x=mean('x')-c.x, z=mean('z')-c.z;
        return {solid:game.pedestrians.is3D(),n:stars.length,x,z,th:c.th,size:c.size};
      },id);
      const {solid,n,x,z,th,size}=offsets;
      assert.equal(n,3);
      if(solid){
        assert.ok(Math.hypot(x+.7*size*Math.sin(th),z+.7*size*Math.cos(th))<.04,'3D stars must stay over the head from both sides');
      }else{
        assert.ok(x*side>1 && x*side<1.65,'Star centroid should track the billboard head: '+x);
      }
      if(process.argv[3]) await p.screenshot({path:path.join(process.argv[3],'ko-stars-'+side+'.png')});
    }
    await p.waitForFunction(id=>game.pedestrians.puppet(id)?.recovery>0,{timeout:7000},id);
    await p.waitForFunction(id=>game.pedestrians.puppet(id)?.cursing,{timeout:3000},id);
    const recovery=await p.evaluate(id=>{
      const c=game.pedestrians.puppet(id);
      return {upright:!c.roll&&!c.lift&&c.recovery===null,
        stars:game.scene.children.filter(s=>s.isSprite&&s.scale.x===.28).length,
        balloons:[...document.querySelectorAll('.shout')].map(s=>s.textContent)};
    },id);
    assert.equal(recovery.upright,true);
    assert.equal(recovery.stars,0);
    assert.ok(recovery.balloons.length,'The defeated fighter should shout after standing up');
    await p.waitForFunction(id=>!game.sfida.downed()&&game.pedestrians.puppet(id)?.state==='walk',{timeout:3500},id);
    assert.deepEqual(errors,[]);
  } finally {await p.close();}
} finally {await browser?.close();server.close();}
