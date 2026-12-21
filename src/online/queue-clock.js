import {streetNow} from './street-clock.js';
// One full departure ID per spare timing slot. The rest is its route
// clock in 10 ms ticks (mod 655360 ms) and current speed / free speed.
// Never quantise an identity or transmit a world position.
export const QUEUE=0x96, QUEUE_CHECK=0xa6;
const dist=(v,p)=>(v.x-p.x)**2+(v.z-p.z)**2;
const eligible=v=>v.inLane && !v.dead && !v.fly && !v.stranded && !v.grinder && !v.down &&
  !v.driverOut && !(v.pinT>0) && v.path?.kind>=0 && v.path.kind<4 &&
  Number.isFinite(v.sampleTime) && v.freeSpeed>0 && Number.isFinite(v.v);
const order=(a,b)=>a.queueRank-b.queueRank || a.streetId-b.streetId;

export function queueClock(traffic,car,stats){
  const pending=[];
  function append(data,offset,t){
    const lanes=traffic.streetVehicles;
    if(!lanes?.size)return offset;
    pending.length=0;
    for(const v of lanes.values()){
      if(!(v.parkingHold || v.queueHeld || v.queueRequested) || !eligible(v))continue;
      const range=dist(v,car);
      if(range>115**2)continue;
      const rolling=v.v>.25;
      const changed=v.queueHeld!==!!v.parkingHold || v.queueRolling!==rolling;
      if(!changed && !v.queueRequested && t-v.queueSent<(rolling?1600:6500))continue;
      // A car that has never won a spare slot must age too. Otherwise
      // repeated updates within ~70 m can starve a new queue at 110 m
      // forever. Only rank the same candidates in the same packet budget.
      v.queuePendingAt??=t;
      const wait=Math.min(24000,4*Math.max(0,t-v.queuePendingAt));
      v.queueRank=(v.queueRequested?-50000:changed?-8000:0)+range-wait;
      pending.push(v);
    }
    pending.sort(order);
    for(let j=0;j<pending.length && offset<=24;j++){
      const v=pending[j];
      data.setUint8(offset,QUEUE);
      data.setUint32(offset+1,v.streetId,true);
      data.setUint16(offset+5,Math.round(v.sampleTime/10),true);
      data.setUint8(offset+7,Math.max(0,Math.min(250,Math.round(v.v/v.freeSpeed*200))));
      offset+=8;
    }
    pending.length=0;
    return offset;
  }
  function sent(data,i,t){
    const id=data[i+1]+256*data[i+2]+65536*data[i+3]+16777216*data[i+4];
    const v=traffic.streetVehicles.get(id);
    if(v){
      v.queueSent=t; v.queueHeld=!!v.parkingHold; v.queueRolling=v.v>.25;
      v.queueRequested=false;v.queuePendingAt=undefined;
      if(v.parkingHold)v.parkingHold.sharedUntil=streetNow()+7000;
    }
    stats.queueTx++;
  }
  function receive(data,i,p,now,age){
    const id=data.getUint32(i+1,true), v=traffic?.streetVehicles?.get(id);
    const rate=data.getUint8(i+7);
    if(rate>250)return;
    if(!v){
      if(traffic?.seedQueue?.(id,data.getUint16(i+5,true)*10,rate/200,now,age,p))stats.queueSeeds++;
      return;
    }
    if(!eligible(v) || dist(v,p)>145**2)return;
    if(traffic.alignQueue?.(v,data.getUint16(i+5,true)*10,rate/200,now,age,p))stats.queueRx++;
  }
  return {append,sent,receive};
}
