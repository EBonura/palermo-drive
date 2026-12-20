// Local --test-relay build, two isolated Chrome clients, real streamed café and input.
import {start,player,sleep,until} from './lib.mjs';
import assert from 'node:assert/strict';
const h=await start();
const spawn=(name,x,phone=false)=>player(h,{name,x,z:232,isolated:true,phone,
  extra:'at='+x+',232,0&weather=clear&time=13&fixres&bump=off'});
const probe=p=>p.page.evaluate(()=>{
  const pieces={};
  game.props.debugFootNear(129,232,24,(kind,x,z,a,r,d,c)=>{
    if(c.sp.cafe&&Math.hypot(c.x0-129,c.z0-232)<15)pieces[c.model+':'+c.x0.toFixed(2)+':'+c.z0.toFixed(2)]={
      x:c.x,z:c.z,y:c.y,rot:c.rot,x0:c.x0,z0:c.z0,speed:Math.hypot(c.vx||0,c.vz||0)};
  });
  const {propTx,propRx,hornTx,hornRx}=__p2p.streetStats;
  return {pieces,propTx,propRx,hornTx,hornRx,peers:__p2p.peers.size,online:__p2p.sharedStreets(),x:game.car.x,z:game.car.z};
});
const shove=(p,key,dir)=>p.page.evaluate(([key,dir])=>{
  const {props}=game;
  let hit=false;
  props.debugFootNear(129,232,15,(kind,x,z,a,r,d,c)=>{
    if(key!==c.model+':'+c.x0.toFixed(2)+':'+c.z0.toFixed(2))return;
    hit=props.collideFoot({x:x-dir*.36,z,footY:c.y,vx:dir*4,vz:0},.28);
  });
  return hit;
},[key,dir]);
const settled=async(p,key)=>{
  await sleep(1500);
  assert.ok(await until(async()=>(await probe(p)).pieces[key]?.speed===0));
  return probe(p);
};
const compare=async(p,target,key)=>{
  const outcome=await until(async()=>{
    const state=await probe(p),c=state.pieces[key];
    if(!c)return;
    const error=Math.hypot(c.x-target.x,c.z-target.z);
    if(error<.05 && Math.abs(c.rot-target.rot)<.05 && c.speed===0)return {error,received:state.propRx};
  });
  if(!outcome){
    const {pieces,...stats}=await probe(p);
    console.error('missing pose',key,target,pieces[key],stats);
  }
  assert.ok(outcome,'settled positions and angles agree');
  return outcome;
};
try{
  const a=await spawn('Lina',124);
  const key='cafe_chair_b:129.25:232.39';
  const initial=await until(async()=>{
    const s=await probe(a);
    if(s.online && s.pieces[key])return s;
  });
  assert.ok(initial,'streamed café on first player');
  assert.ok(initial.pieces[key]);
  assert.ok(await shove(a,key,-1));
  const solo=await settled(a,key), first=solo.pieces[key];
  console.log('moved before join',key,first);
  assert.ok(Math.hypot(first.x-first.x0,first.z-first.z0)>.1);
  assert.equal(solo.propTx,0);
  const b=await spawn('Pietro',136,true);
  console.log('late join',await compare(b,first,key));
  const anchorsA=Object.keys((await probe(a)).pieces).sort(),anchorsB=Object.keys((await probe(b)).pieces).sort();
  console.log('anchors',anchorsA.length,anchorsB.length,'A only',anchorsA.filter(x=>!anchorsB.includes(x)),'B only',anchorsB.filter(x=>!anchorsA.includes(x)));
  assert.deepEqual(anchorsB,anchorsA);
  for(const [k,c] of Object.entries(solo.pieces)){
    if(k!==key&&Math.hypot(c.x-c.x0,c.z-c.z0)>.05)console.log('other prop',k,await compare(b,c,k));
  }
  assert.ok(await shove(b,key,1));
  const second=(await settled(b,key)).pieces[key];
  assert.ok(Math.hypot(first.x-second.x,first.z-second.z)>.1);
  console.log('reverse shove',await compare(a,second,key));
  await b.page.evaluate(()=>{window.heard=[];addEventListener('pd-remote-horn',e=>heard.push(e.detail));});
  await a.page.keyboard.down('h');await sleep(1600);await a.page.keyboard.up('h');
  const heard=await b.page.evaluate(()=>heard);
  console.log('horn',heard);
  assert.equal(heard.length,1);
  const sent=await probe(a);
  assert.ok(Math.hypot(heard[0].x-sent.x,heard[0].z-sent.z)<1);
  assert.equal(sent.hornTx,1);
  assert.equal((await probe(b)).hornRx,1);
  assert.equal(h.relay.stats().malformed,0);
  assert.deepEqual(a.errs,[]);assert.deepEqual(b.errs,[]);
  console.log('OK');
}finally{await h.close();}
