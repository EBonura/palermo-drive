// Run against a --test-relay build. Different join times, independent clocks and traffic.
import {start,player,until,sleep} from './lib.mjs';
import assert from 'node:assert/strict';
const h=await start();
try{
  const join=(name,x)=>player(h,{name,x,z:-187,th:0,isolated:true,extra:'cloud=off&time=12'});
  const A=await join('Anna',158), B=await join('Bob',163);
  const read=p=>p.page.evaluate(()=>game.traffic.vehicles.filter(v=>v.vendorId!==undefined)
    .map(v=>({id:v.vendorId,name:v.name,x:v.x,z:v.z,col:v.col.getHex()})));
  assert.ok(await until(()=>A.page.evaluate(()=>__p2p.cars()===1),30000),'missing second player');
  let count=0,max=0;
  for(let k=0;k<10;k++){
    const [a,b]=await Promise.all([read(A),read(B)]);
    for(const v of a){
      const o=b.find(w=>w.id===v.id); if(!o)continue;
      assert.equal(v.name,o.name);assert.equal(v.col,o.col);
      max=Math.max(max,Math.hypot(v.x-o.x,v.z-o.z));count++;
    }
    await sleep(160);
  }
  console.log({count,max});
  assert.ok(count>=10 && max<2);
  const v=(await read(A))[0];
  // Move beside the seller, then let the peer receive the position first.
  await A.page.evaluate(({x,z})=>{game.car.x=x+3;game.car.z=z;game.car.vx=game.car.vz=game.car.vf=0;},v);
  await sleep(800);
  assert.ok((await read(B)).some(w=>w.id===v.id));
  assert.ok(await A.page.evaluate(id=>!!game.traffic.takeVehicle(game.traffic.vehicles.find(v=>v.vendorId===id)),v.id));
  assert.ok(await until(async()=>!(await read(B)).some(w=>w.id===v.id),4000),'peer kept stolen shop');
  await sleep(800);
  for(const p of [A,B]){
    assert.ok(!(await read(p)).some(w=>w.id===v.id));
    assert.deepEqual(p.errs.filter(e=>!/ERR_|Failed to load/.test(e)),[]);
  }
  console.log('Two clients matched. Theft removed the same van on both.');
}finally{await h.close();}
