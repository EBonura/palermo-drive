// Run in Node, without sockets. Give each of 32 players a persistent
// backlog of full-ID traffic clocks. Report only bytes appended to poses,
// then estimate forwarded suffix bytes if everyone in range subscribes.
import assert from 'node:assert/strict';
import {streetEvents} from '../../src/online/street-events.js';

for(const [layout,x] of [
  ['cluster',i=>i],['bridge',i=>i%3*50],['street',i=>i*5],['spread',i=>i*50]
])for(const moving of [false,true]){
  const peers=Array.from({length:32},(_,i)=>({x:x(i),z:0,shown:true,handle:i+1,lastRx:0,parked:!moving}));
  let ms=0,bytes=0,forwarded=0,poses=0;
  const senders=new Set();
  const clients=peers.map(car=>{
    const others=new Map(peers.filter(p=>p!==car).map(p=>[p.handle,p]));
    const streetVehicles=new Map();
    for(let id=1;id<=12;id++)streetVehicles.set(id,{
      streetId:id,x:car.x+id*4,z:0,inLane:true,path:{kind:1},sampleTime:8000,
      freeSpeed:8,v:moving?4:0,parkingHold:{speed:moving?4:0,debt:4000}
    });
    const wire=streetEvents({traffic:{streetVehicles},car,others,
      active:()=>true,handle:()=>car.handle,now:()=>ms});
    wire.enable(true);
    wire.sent(wire.pack(0),0,false);
    const audience=[...others.values()].filter(p=>Math.abs(p.x-car.x)<=55).length;
    return {car,wire,audience};
  });
  for(ms=100;ms<=60000;ms+=100){
    for(const p of peers)p.lastRx=ms;
    const early=!moving && ms%10000!==0;
    if(early && ms%10000!==4000 && ms%10000!==8000)continue;
    for(const {car,wire,audience} of clients){
      assert.equal(wire.due(ms),false);
      const data=wire.pack(ms,early);
      if(early){assert.ok(!data?.length);continue;}
      poses++;
      if(!data?.length)continue;
      assert.ok(data.length<=32 && data.length%8===0);
      if(data[0]===0x96)senders.add(car.handle);
      bytes+=data.length;
      forwarded+=data.length*audience;
      wire.sent(data,ms,false);
    }
  }
  assert.equal(poses,32*(moving?600:6));
  console.log(JSON.stringify({layout,moving,poses,senders:senders.size,bytes,forwarded}));
}
