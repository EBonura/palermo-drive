// Of the players near one another, one publishes its lane clocks and the others
// follow. The relay only forwards opaque frames. A relay without them, an empty
// street or an expired owner has no effect.
import {encodeFleet,decodeFleet,FLEET_HEADER} from './peer-fleet.js';
import {OUT} from './wire.js';
import {streetNow} from './street-clock.js';

// The relay forwards up to 85 m. A pair joins inside that and parts at it, so
// two players driving side by side do not change owner with every metre.
const JOIN=75**2, PART=84**2, SILENT=3000;
export function peerPilot(traffic,car,others,handle){
  const lane=traffic?.peerLane;
  const stats={owner:0,tx:0,rx:0,bytes:0,applied:0,missing:0,stale:0,invalid:0};
  const near=[];          // players in reach now
  const silent=new Set(); // owners that sent nothing: an older game, a street still loading
  let capable=false,optIn=false,next=0,poll=0,lastAt=0,heard=0,followed=false;
  const live=(p,t)=>p.shown && !p.away && p.held!==false && t-p.lastRx<(p.parked?16000:6000);
  const apart=(a,b)=>(a.x-b.x)**2+(a.z-b.z)**2;
  function select(t){
    const self=handle();
    if(stats.owner && stats.owner!==self && t-heard>SILENT)silent.add(stats.owner);
    near.length=0;
    let owner=0;
    followed=false;
    if(capable && self){
      for(const p of others.values()){
        if(!live(p,t) || !(apart(p,car)<=(p.handle===stats.owner || p.joined?PART:JOIN))){p.joined=false;continue;}
        p.joined=true;near.push(p);
        if(!silent.has(p.handle))owner=Math.min(owner||self,p.handle);
      }
      if(near.length)owner||=self;
      for(const h of silent)if(!others.has(h))silent.delete(h);
      // Publish only if somebody here has nobody lower to follow. In a row of
      // players the second follows the first and passes the clocks on.
      followed=near.some(p=>{
        if(p.handle<self)return false;
        for(const q of others.values())
          if(q.handle<self && live(q,t) && !silent.has(q.handle) && apart(p,q)<=JOIN)return false;
        return true;
      });
    }
    if(owner!==stats.owner){
      stats.owner=owner;
      next=lastAt=0;heard=t;
      if(lane)lane.frame=null;
    }
    poll=t+125;
  }
  function enable(flag){
    capable=!!(flag&&lane);
    optIn=capable;
    silent.clear();
    select(performance.now());
  }
  function due(t){
    if(!capable)return false;
    if(t>=poll)select(t);
    return followed && t>=next && traffic.streetVehicles.size>0;
  }
  function wrap(f,t,sendFleet){
    if(!optIn&&!sendFleet)return f;
    const payload=sendFleet?encodeFleet(car,traffic.junction.tick*100/3,traffic.streetVehicles.values()):null;
    const n=payload?.length>FLEET_HEADER?payload.length:0;
    if(!n&&!optIn){next=t+500;return f;}
    const out=new Uint8Array(2+f.length+n);
    out[0]=OUT.FLEET;out[1]=f.length;out.set(f,2);
    if(n)out.set(payload,f.length+2);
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
    const source=b[1]+256*b[2];
    if(!source || source===handle())return;
    const back=silent.has(source);
    if(!back){select(t);if(source!==stats.owner)return;}
    const frame=decodeFleet(b.subarray(3),streetNow());
    if(!frame || !frame.rows.length){stats.invalid++;return;}
    if(back){silent.delete(source);select(t);if(source!==stats.owner)return;}
    if(frame.at<=lastAt){stats.stale++;return;}
    stats.rx++;lastAt=frame.at;heard=t;
    lane.frame=frame;
  }
  if(lane)lane.stats=stats;
  return {enable,due,wrap,sent,receive,stats:()=>({...stats})};
}
