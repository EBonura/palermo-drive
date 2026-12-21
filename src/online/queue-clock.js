import {junctionWire, HEAD} from './junction-wire.js';
import {streetNow} from './street-clock.js';
// One full departure ID per spare timing slot. The rest is its route
// clock in 10 ms ticks (mod 655360 ms) and current speed / free speed.
// Never quantise an identity or transmit a world position.
export const QUEUE=0x96, QUEUE_CHECK=0xa6;
const dist=(v,p)=>(v.x-p.x)**2+(v.z-p.z)**2;
const eligible=v=>v.inLane && !v.dead && !v.fly && !v.stranded && !v.grinder && !v.down &&
  !v.driverOut && !(v.pinT>0) && v.path?.kind>=0 && v.path.kind<4 &&
  Number.isFinite(v.sampleTime) && v.freeSpeed>0 && Number.isFinite(v.v);
// A physical hold advances on its own route clock. Ordinary bounded
// lag corrections cannot represent that delay, even on the release tick.
export const needsQueueClock=v=>(v.parkingHold || v.queueHeld || v.queueRequested) && eligible(v);
const speedByte=v=>Math.max(0,Math.min(250,Math.round(v.v/v.freeSpeed*200)));
const order=(a,b)=>a.queueRank-b.queueRank || a.streetId-b.streetId;

export function queueClock(traffic,car,stats){
  const pending=[],junction=junctionWire(traffic,car,stats,eligible);
  function append(data,offset,t,others){
    const lanes=traffic.streetVehicles;
    if(!lanes?.size)return offset;
    pending.length=0;
    for(const v of lanes.values()){
      if(!needsQueueClock(v))continue;
      const range=dist(v,car);
      if(range>(v.queueRequested?130:115)**2)continue;
      // A creep at .2 m/s can still be a nonzero rate on the wire.
      // Only a zero byte holds a berth on the receiver.
      const rolling=speedByte(v)!==0;
      const changed=v.queueHeld!==!!v.parkingHold || v.queueRolling!==rolling;
      if(!changed && !v.queueRequested && t-v.queueSent<(rolling?1600:6500))continue;
      // A new stop or restart must beat a backlog of first-time rolling
      // samples even at the next parked pose (10 s). Keep ageing unsent
      // clocks beyond that interval so steady traffic gets turns too.
      // A creeping car may leave a hold without ever sending zero speed.
      // Its final release still needs to reach followers on either codec.
      const edge=changed && (!rolling || v.queueRolling===false || (v.queueHeld && !v.parkingHold));
      // Renew a stop next to the players before a distant one. A tiny
      // difference in player position can split a queue here.
      const nearbyStop=!rolling && range<=10**2;
      const priority=v.queueRequested?150000:(edge || nearbyStop)?68000:changed?8000:0;
      v.queuePriority=!!(v.queueRequested || edge || nearbyStop);
      v.queuePendingAt??=t;
      const wait=4*Math.max(0,t-v.queuePendingAt);
      // Prefer the cars whose physical delay can change a whole queue.
      // The bonus expires relative to a few seconds of waiting, so
      // even a permanent jam cannot crowd out other approaching lanes.
      const delay=v.route?.[0] ? Math.min(14000,Math.max(0,v.parkingHold?.debt||0)*v.freeSpeed*.35) : 0;
      v.queueRank=range-wait-priority-delay;
      pending.push(v);
    }
    pending.sort(order);
    const end=junction.append(data,offset,pending,t,others);
    if(end>offset){pending.length=0;return end;}
    // A full-ID echo borrows at most one low-priority slot. A free
    // leader that was requested may no longer have a physical delay.
    // Never send a packet solely for the echo or evict the first choice.
    const count=Math.min(pending.length,4-offset/8);
    if(count>1){
      let replace=count-1;
      while(replace>0 && pending[replace].queuePriority)replace--;
      if(replace>0)junction.confirmFull(pending,count,replace,t);
    }
    for(let j=0;j<count;j++){
      const v=pending[j];
      data.setUint8(offset,QUEUE);
      data.setUint32(offset+1,v.streetId,true);
      data.setUint16(offset+5,Math.round(v.sampleTime/10),true);
      data.setUint8(offset+7,speedByte(v));
      offset+=8;
    }
    pending.length=0;
    return offset;
  }
  // Pick the most consequential unreported hold in one pass. Map order
  // depends on tile loading, so taking the first hold could miss a stuck
  // departure forever. A restarted car can still be a whole block behind.
  function probe(data,offset,t,authority){
    let best,rank=-Infinity;
    const now=streetNow(), zone=traffic.junction;
    const deviations=zone?.deviations;
    for(const v of traffic.streetVehicles.values()){
      const h=v.parkingHold;
      const seen=deviations?.get(v);
      if((!h && !seen) || !eligible(v) || t-(v.queueCheck??-Infinity)<6000)continue;
      const range=dist(v,car);
      if(range>115**2 || h?.until>now || h?.stopUntil>now)continue;
      // A free-running follower has no hold to probe. If an owner sample
      // already showed a split, ask for its second observation before
      // spending the one probe on an unconfirmed local delay.
      if(seen && !seen.queried && seen.owner===authority && seen.id===v.streetId){
        const age=zone.tick*100/3-seen.at;
        const error=Math.abs(seen.delta)*v.freeSpeed/1000;
        if(age>=0 && age<=11000 && error>=3){
          const priority=1000+Math.min(error,120)/(1+range/6400);
          if(priority>rank || (priority===rank && v.streetId<best.streetId)){
            best=v;rank=priority;
          }
          continue;
        }
      }
      if(!h)continue;
      const stopped=v.v<=.25;
      // The scheduled departure can already be on the next fragment,
      // leaving no debt sample. Count a sustained physical block too.
      const blocked=stopped && v.parkingGap===0 && Number.isFinite(h.since) ? now-h.since : 0;
      const debt=Math.max(h.debt||0,blocked);
      if(offset ? debt<=250 : debt<=2000 || (!stopped && debt*v.freeSpeed<8000))continue;
      const metres=Math.min(120,debt*v.freeSpeed/1000);
      // At the parked cadence even the last probe is older than the
      // six-second cooldown. Age the rest so one jam cannot own every slot.
      v.queueProbeSince??=t;
      const priority=metres/(1+range/6400)+Math.max(0,t-v.queueProbeSince)*.006;
      if(priority>rank || (priority===rank && v.streetId<best.streetId)){
        best=v;rank=priority;
      }
    }
    if(!best)return offset;
    data.setUint8(offset,QUEUE_CHECK);
    data.setUint32(offset+1,best.streetId,true);
    data.setUint16(offset+5,Math.round(best.sampleTime/10),true);
    data.setUint8(offset+7,0);
    return offset+8;
  }
  function sent(data,i,t){
    if(data[i]===HEAD){junction.sent(t,record);return;}
    const id=data[i+1]+256*data[i+2]+65536*data[i+3]+16777216*data[i+4];
    const v=traffic.streetVehicles.get(id);
    if(data[i]===QUEUE_CHECK){
      if(v){
        v.queueCheck=t;v.queueProbeSince=undefined;
        const seen=traffic.junction?.deviations?.get(v);
        if(seen)seen.queried=true;
      }
      return;
    }
    if(v)junction.trackFull(v,t);
    record(v,t,data[i+7]);
  }
  function record(v,t,rate){
    if(v){
      v.queueSent=t; v.queueHeld=!!v.parkingHold; v.queueRolling=rate!==0;
      v.queueRequested=false;v.queuePendingAt=undefined;
      if(v.parkingHold)v.parkingHold.sharedUntil=streetNow()+7000;
    }
    stats.queueTx++;
  }
  function receive(data,i,p,now,age,valid,b){
    const id=data.getUint32(i+1,true), v=traffic?.streetVehicles?.get(id);
    const rate=data.getUint8(i+7);
    if(rate>250)return;
    if(!v){
      if(traffic?.seedQueue?.(id,data.getUint16(i+5,true)*10,rate/200,now,age,p))stats.queueSeeds++;
      return;
    }
    if(!eligible(v) || dist(v,p)>145**2)return;
    const low=data.getUint16(i+5,true)*10;
    if(traffic.alignQueue?.(v,low,rate/200,now,age,p,false,valid)){
      stats.queueRx++;
      if(valid && b)traffic.junction?.observe?.(v,low,rate/200,now,age,p,valid,b);
    }
  }
  return {append,probe,sent,receive,junction};
}
