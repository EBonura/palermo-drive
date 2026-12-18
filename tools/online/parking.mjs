import assert from 'node:assert/strict';
import { start, player, until } from './lib.mjs';
const h = await start();
try {
  const spawn = (name,x)=>player(h,{name,x,z:-190,isolated:true,extra:'cloud=off'});
  const A=await spawn('Anna',160), B=await spawn('Bob',170);
  const toggle=async()=>{await A.page.bringToFront();await A.page.keyboard.press(await A.page.evaluate(()=>window.game.car.onFoot?'KeyQ':'KeyE'));};
  const read=P=>P.page.evaluate(()=>{
    const p=[...window.__p2p.peers.values()].find(p=>p.name==='Anna');
    const root=p?.prop?.root;
    return {type:p?.vehicle,visible:!!(root?.parent && root.visible),x:root?.position.x,z:root?.position.z};
  });
  assert.ok(await until(async()=>!!(await read(B)).type,20000,200));
  await toggle();
  async function verify(P){
    assert.ok(await until(async()=>(await read(P)).visible,12000,200),JSON.stringify([await read(P),P.errs]));
    const r=await read(P), pos=await A.page.evaluate(()=>window.game.pedestrianState.current);
    console.log(P.name,r);
    assert.equal(r.type,'foot');
    assert.ok(Math.hypot(r.x-pos.x,r.z-pos.z)<0.36);
  }
  await verify(B);
  await toggle();
  console.log('Anna after Q',await A.page.evaluate(()=>[game.car.onFoot,game.pedestrianState.current,game.car.x,game.car.z]),A.errs);
  assert.ok(await until(async()=>{const p=await read(B);return p.type && p.type!=='foot' && !p.visible;},10000,200));
  await A.page.waitForFunction(()=>!window.game.car.hopIn);
  await toggle(); await verify(B);
  const C=await spawn('Carla',180);
  await verify(C);
  await A.page.close();
  assert.ok(await until(async()=>!(await read(B)).type,12000,200));
  console.log('Re-entry and disconnect OK');
} finally {await h.close();}
