// Players within reach of one another agree on the traffic: whoever publishes
// decides for the vehicles nearest to them (src/traffic/peer-lanes.js), and in a
// group standing together one publishes for all. The relay only forwards opaque
// frames. A relay without them, or a game that sends none, has no effect.
import {encodeFleet,decodeFleet,FLEET_HEADER} from './peer-fleet.js';
import {OUT} from './wire.js';
import {streetNow} from './street-clock.js';

// Metres. The relay forwards up to 240. Meeting that far apart, two streets
// agree before either player can see what the other sees.
const JOIN=225**2, PART=236**2, GROUP=40**2, UNGROUP=55**2;
// An update every 750 ms, or at once if one of ours is by now more than a metre
// from where the last one lets the others put it, but never a third within a second:
// the relay takes two from each and hands on eight, so in a crowd everybody keeps
// to the slower pace.
const EVERY=750, EARLY=200, PAIR=1000, OFF=1;
const SETTLE=4000;   // someone who just arrived takes the street as they find it
export function peerPilot(traffic,car,others,handle){
  const lane=traffic?.peerLane;
  const stats={publishing:false,sources:0,tx:0,rx:0,bytes:0,applied:0,missing:0,stale:0,invalid:0};
  const self={p:car,self:true,frame:null}, sources=new Map(), near=new Set();
  const told=new Map();   // what the last update said: route and departure -> {clock, rate}
  let toldAt=0, packed=null, lastTx=-Infinity, beforeTx=-Infinity;
  let capable=false,optIn=false,next=0,poll=0,arrived=0,x=NaN,z=NaN,grouped=false;
  const apart=p=>(p.x-car.x)**2+(p.z-car.z)**2;
  // Where they are by now: someone driving steadily is heard only every few seconds.
  function locate(s,t){
    const p=s.peer, d=(p.v||0)*Math.min(3000,Math.max(0,t-p.lastRx))/1000;
    s.p.x=p.x+Math.sin(p.th||0)*d;s.p.z=p.z+Math.cos(p.th||0)*d;
  }
  const live=(p,t)=>p.shown && !p.away && p.held!==false && t-p.lastRx<(p.parked?16000:6000);
  // Only who holds a vehicle still can say so, whoever publishes for the group.
  function holding(){
    const now=streetNow();
    for(const v of traffic.streetVehicles.values())if(v.holdMine && v.heldUntil>now)return true;
    return false;
  }
  function select(t){
    const own=handle(), moved=(car.x-x)**2+(car.z-z)**2;
    if(!(moved<60**2))arrived=t;
    x=car.x;z=car.z;
    if(capable && own)for(const p of others.values()){
      if(live(p,t) && apart(p)<=(near.has(p)?PART:JOIN))near.add(p);
      else near.delete(p);
    }
    for(const p of near)if(!capable || !own || others.get(p.handle)!==p)near.delete(p);
    let lower=false;
    for(const [h,s] of sources){
      if(!near.has(s.peer) || (!s.frame && t-s.heard>3000)){sources.delete(h);continue;}
      locate(s,t);
      if(s.frame && h<own && apart(s.p)<=(grouped?UNGROUP:GROUP))lower=true;
    }
    grouped=lower;
    stats.publishing=near.size>0 && (!lower || holding()) && t-arrived>=SETTLE;
    stats.sources=sources.size;
    if(lane){
      lane.sources.length=0;
      lane.settling=t-arrived<SETTLE;
      if(stats.publishing)lane.sources.push(self);
      lane.sources.push(...sources.values());
    }
    poll=t+125;
  }
  function enable(flag){
    capable=!!(flag&&lane);
    optIn=capable;
    const t=performance.now();
    arrived=t;x=car.x;z=car.z;grouped=false;
    sources.clear();near.clear();
    select(t);
  }
  function due(t){
    if(!capable)return false;
    if(t>=poll)select(t);
    return stats.publishing && traffic.streetVehicles.size>0 && (t>=next || (near.size<4 && t>=lastTx+EARLY && t>=beforeTx+PAIR && strayed()));
  }
  const key=(route,departureMs)=>route*4294967296+(departureMs>>>0);
  function strayed(){
    const now=traffic.junction.tick*100/3;
    for(const v of traffic.streetVehicles.values()){
      if(!v.path || !v.inLane || now-v.peerTick<250)continue;
      const r=told.get(key(v.path.id,v.departureMs));
      if(r && Math.abs(v.sampleTime-r.clock-(now-toldAt)*r.rate)*v.freeSpeed>1000*OFF)return true;
    }
    return false;
  }
  function wrap(f,t,sendFleet){
    if(!optIn&&!sendFleet)return f;
    const payload=sendFleet?encodeFleet(car,traffic.junction.tick*100/3,traffic.streetVehicles.values()):null;
    const n=payload?.length>FLEET_HEADER?payload.length:0;
    packed=n ? payload : null;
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
    next=t+EVERY;
    beforeTx=lastTx;lastTx=t;
    told.clear();
    const frame=packed && decodeFleet(packed,traffic.junction.tick*100/3);
    if(frame){toldAt=frame.at;for(const r of frame.rows)told.set(key(r.route,r.departureMs),r);}
  }
  function receive(b,t){
    if(!capable || b.length<9)return;
    const from=b[1]+256*b[2], p=others.get(from);
    if(!p || from===handle())return;
    if(!near.has(p)){select(t);if(!near.has(p))return;}
    const frame=decodeFleet(b.subarray(3),streetNow());
    if(!frame || !frame.rows.length){stats.invalid++;return;}
    let s=sources.get(from);
    if(s && frame.at<=s.at){stats.stale++;return;}
    stats.rx++;
    if(s){s.frame=frame;s.at=frame.at;s.heard=t;}
    else{sources.set(from,{peer:p,p:{x:p.x,z:p.z},frame,at:frame.at,heard:t});select(t);}
  }
  if(lane)lane.stats=stats;
  return {enable,due,wrap,sent,receive,stats:()=>({...stats})};
}
