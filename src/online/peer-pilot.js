// One nearby player publishes its lane clocks. The relay only forwards opaque
// frames. A legacy relay, an empty street or an expired owner has no effect.
import {zoneAt,encodeFleet,decodeFleet} from './peer-fleet.js';
import {OUT} from './wire.js';
import {streetNow} from './street-clock.js';

export function peerPilot(traffic,car,others,handle){
  const lane=traffic?.peerLane;
  const stats={zone:0,owner:0,tx:0,rx:0,bytes:0,applied:0,missing:0,stale:0,invalid:0};
  let capable=false,optIn=false,next=0,poll=0,lastAt=0;
  function select(t){
    const self=handle(),zone=capable && self ? zoneAt(car.x,car.z) : 0;
    let owner=0;
    if(zone)for(const p of others.values()){
      if(!p.shown||p.away||p.held===false||!(t-p.lastRx<(p.parked?16000:6000))||
          zoneAt(p.x,p.z)!==zone || (p.x-car.x)**2+(p.z-car.z)**2>80**2)continue;
      owner=Math.min(owner||self,p.handle);
    }
    if(owner!==stats.owner || zone!==stats.zone){
      stats.owner=owner; stats.zone=zone;
      next=poll=lastAt=0;
      if(lane)lane.frame=null;
    }
    poll=t+125;
  }
  function enable(flag){
    capable=!!(flag&&lane);
    optIn=capable;
    select(performance.now());
  }
  function due(t){
    if(!capable)return false;
    if(t>=poll)select(t);
    return !!stats.owner && stats.owner===handle() && t>=next && traffic.streetVehicles.size>0;
  }
  function wrap(f,t,sendFleet){
    if(!optIn&&!sendFleet)return f;
    const payload=sendFleet?encodeFleet(stats.zone,traffic.junction.tick*100/3,traffic.streetVehicles.values()):null;
    if((!payload || payload.length<=6)&&!optIn){next=t+500;return f;}
    const out=new Uint8Array(2+f.length+(payload?.length>6?payload.length:0));
    out[0]=OUT.FLEET;out[1]=f.length;out.set(f,2);
    if(payload?.length>6)out.set(payload,f.length+2);
    return out;
  }
  function sent(b,t){
    if(b[0]!==OUT.FLEET)return;
    optIn=false;
    const n=b.length-b[1]-2;
    if(!n)return;
    stats.tx++;stats.bytes+=n+2;
    next=t+750;
  }
  function receive(b,t){
    if(!capable || b.length<9)return;
    select(t);
    const source=b[1]+256*b[2];
    if(!source || source!==stats.owner || source===handle())return;
    const frame=decodeFleet(b.subarray(3),streetNow());
    if(!frame || frame.zone!==stats.zone || !frame.rows.length){stats.invalid++;return;}
    if(frame.at<=lastAt){stats.stale++;return;}
    stats.rx++;lastAt=frame.at;
    lane.frame=frame;
  }
  if(lane)lane.stats=stats;
  return {enable,due,wrap,sent,receive,stats:()=>({...stats})};
}
