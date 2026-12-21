import {queueOwner} from './queue-owner.js';
import {HEAD,PART} from './junction-wire.js';
import {queueClock, needsQueueClock, QUEUE, QUEUE_CHECK} from './queue-clock.js';
import {shareBreaks,replayBreak} from '../walls/street-impact.js';
import { oneWayMs, streetNow, shareRail } from './street-clock.js';

// Scheduled movement has no wire representation. Only exceptions ride a state.
// [age in 25ms units:4 kind:4][id u32 LE][vx i8][vz i8][vy u8], 0.5/0.5/0.25 m/s.
// Same distance tiers as relay-worker/src/hub.rs. Bound work even in a pile-up.
const CAR=1, WALKER=2, STOLEN=3, VAN=4, SOLD=5, TIMING=6;
// The relay already restricts timing records (low nibble 6) to 55 m.
// Keep the model order stable. Old clients ignore unknown subtypes.
const BREAK=0x46, FURNITURE=0x76, HORN=0x86, SLAP=0xb6;
const models=['cafe_chair','cafe_chair_b','cafe_table','cafe_table_b'];
const turn=2*Math.PI;
const EMPTY=new Uint8Array(0), MAX_AGE=350, MAX_PENDING=16;
const stolen = k => k===STOLEN || k===SOLD;
const range2 = (a,b) => (a.x-b.x)**2+(a.z-b.z)**2;
const signed = v => Math.max(-127, Math.min(127, Math.round(v*2)));
const actor = (kind,id) => id+(kind===WALKER?1:kind>=VAN?2:0)*4294967296;
export function streetEvents({traffic,pedestrians,props,others,car,active,onHorn,handle=()=>0,now=()=>performance.now()}) {
  let enabled=false, announce=false, applying=false, last=0, tokens=5, advanced=-Infinity;
  const queue=[], packet=new Uint8Array(32), view=new DataView(packet.buffer);
  const stats={driverTx:0,driverRx:0,queued:0, sent:0, batches:0, advanced:0, expired:0, limited:0, applied:0, ignored:0, timingTx:0, timingRx:0, lagChecks:0, lagMismatch:0, lagErrorMs:0, lagSevere:0, wreckRepairs:0, walkerRepairs:0, propTx:0, propRx:0, hornTx:0, hornRx:0,queueTx:0,queueRx:0,queueSeeds:0,junctionTx:0,junctionRx:0,junctionSeeds:0,junctionChecks:0,junctionAligned:0};
  const ownership=queueOwner(car,others,handle);
  const clocks=queueClock(traffic,car,stats);
  function distance(t) {
    let best=Infinity;
    for(const p of others.values()) {
      if(!p.shown || t-p.lastRx>(p.parked?16000:6000)) continue;
      const d=range2(p,car);
      if(d<best) best=d;
      if(d<=55**2) break;
    }
    return best;
  }
  function record(kind,id,vx=0,vz=0,vy=0,x,z) {
    if (!enabled || applying || !others.size || !active() || !Number.isInteger(id) || id<0 || id>0xffffffff ||
        !Number.isFinite(vx+vz+vy) || !((x-car.x)**2+(z-car.z)**2<=25**2)) return;
    const t=now(), d=distance(t);
    if (d>180**2 || (kind===WALKER && d>120**2)) return;
    const key=actor(kind,id);
    const score=stolen(kind)?1e6:Math.min(5000,vx*vx+vz*vz+vy*vy);
    for(let i=0;i<queue.length;i++) {
      if(queue[i].key===key) {
        if(queue[i].score>=score && t-queue[i].time<=MAX_AGE) return;
        queue.splice(i,1);break;
      }
    }
    // Most consequential impacts first. The relay can truncate per observer.
    let i=queue.length;
    while(i && queue[i-1].score<score) i--;
    if(i===MAX_PENDING){ stats.limited++; return; }
    queue.splice(i,0,{key,kind,id,vx,vz,vy,score,time:t});
    if(queue.length>MAX_PENDING){queue.pop();stats.limited++;}
    stats.queued++;
  }
  if (traffic) {
    traffic.onStreetEvent=(id,k,...v)=>record(k==='taken'?STOLEN:CAR,id,...v);
    const legacy=traffic.onVendorEvent;
    traffic.onVendorEvent=(v,k,vx,vz,vy)=>enabled
      ?record(k==='taken'?SOLD:VAN,v.vendorId,vx,vz,vy,v.x,v.z):legacy?.(v,k,vx,vz,vy);
  }
  if(pedestrians) pedestrians.onStreetEvent=(id,k,...v)=>record(WALKER,id,...v);
  function prune(t) {
    for(let i=queue.length-1;i>=0;i--) if(t-queue[i].time>MAX_AGE){ queue.splice(i,1); stats.expired++; }
    tokens=Math.min(5,tokens+Math.max(0,t-last)*.004); last=t;
  }
  // Only the lowest nearby handle contributes corrections. Send them on
  // already-due movement updates, never ahead of an impact or when alone.
  let nextCorrection=0, repairDue=false;
  if(traffic)traffic.onWreckSettled=()=>{
    if(enabled && others.size)repairDue=true;
  };
  const candidates=[];
  const fallen=[],details=[],moved=[];
  let lastPulse=-Infinity, lastHorn=-Infinity, snapshotAt=Infinity;
  function detail(type,x,z,u,v,key) {
    if(!enabled || applying || !active() || !others.size || !Number.isFinite(x+z+u+v) ||
       (x-car.x)**2+(z-car.z)**2>(type===BREAK?8:15)**2)return;
    const t=now();
    if(distance(t)>55**2)return;
    // Furniture is absolute displacement from the tile's anchor. Replace
    // earlier nudges so a phone missing a packet can still catch up.
    if(type===FURNITURE){
      const old=details.find(d=>d.type===type && d.key===key && d.x===x && d.z===z);
      if(old){old.u=u;old.v=v;old.t=t;return;}
    }
    if(details.length>=MAX_PENDING)details.splice(details[0].type===HORN?1:0,1);
    const event={type,x,z,u,v,key,t};
    if(type===HORN)details.unshift(event);else details.push(event);
  }
  function reportSlap(x,z,fx,fz,key){
    detail(SLAP,x,z,Math.round(fx*127),Math.round(fz*127),key);
  }
  function reportBreak(x,z,vx,vz,key){detail(BREAK,x,z,signed(vx),signed(vz),key);}
  function reportFurniture(x,z,dx,dz,model,c){
    const key=models.indexOf(model);
    if(key<0 || Math.abs(dx)>7.94 || Math.abs(dz)>7.94 || !enabled || applying)return;
    // A visitor can arrive after the chair settles. Keep only this client's
    // latest nearby moves. Never pin a streamed tile or echo a remote pose.
    if(c && typeof WeakRef==='function'){
      let i=moved.findIndex(m=>m.ref.deref()===c);
      if(i<0){
        if(moved.length>=MAX_PENDING)moved.shift();
        i=moved.push({ref:new WeakRef(c)})-1;
      }
      moved[i].at=now();
    }
    detail(FURNITURE,x,z,Math.round(dx*16),Math.round(dz*16),key);
  }
  function observe(p,t){
    if(!enabled)return;
    const d=range2(car,p);
    if(d>60**2 || p.away){p.seenFurniture=false;return;}
    if(p.seenFurniture || d>55**2 || !active())return;
    p.seenFurniture=true;
    // A newly introduced client still has to opt in to street events and
    // stream the nearby tile. Coalesce arrivals into one delayed snapshot.
    if(moved.length)snapshotAt=Math.min(snapshotAt,t+1800);
  }
  function snapshot(){
    snapshotAt=Infinity;
    for(let i=moved.length-1;i>=0;i--){
      const c=moved[i].ref.deref();
      if(!c || c.dead || c.st!==0 || (c.x===c.x0 && c.z===c.z0)){moved.splice(i,1);continue;}
      reportFurniture(c.x0,c.z0,c.x-c.x0,c.z-c.z0,c.model);
    }
  }
  function replayFurniture(x,z,u,v,model,p,t){
    if(!models[model] || Math.abs(u)>127 || Math.abs(v)>127)return;
    const mine=moved.findIndex(m=>{
      const c=m.ref.deref();
      return c && c.model===models[model] && (c.x0-x)**2+(c.z0-z)**2<=.05**2;
    });
    // Break a simultaneous shove tie identically on both screens.
    if(mine>=0 && t-moved[mine].at<300 && handle()<p.handle)return;
    if(!props?.applyStreetImpact?.(x,z,u/16,v/16,models[model]))return;
    if(mine>=0)moved.splice(mine,1);
    const old=details.findIndex(f=>f.type===FURNITURE && f.key===model && (f.x-x)**2+(f.z-z)**2<=.05**2);
    if(old>=0)details.splice(old,1);
    stats.propRx++;
  }
  function horn(event){
    if(event?.detail?.first===false || !enabled || car.onFoot || car.flying || !Number.isFinite(car.th))return;
    // Both horn implementations emit every 250 ms while held. Only the
    // leading edge may wake a parked state, never a stream of audio.
    const t=now(),gap=t-lastPulse;lastPulse=t;
    if(gap<450 || t-lastHorn<1000)return;
    lastHorn=t;
    detail(HORN,car.x,car.z,Math.round(car.th*256/turn),0,0);
  }
  function detailsReady(t){
    if(t>=snapshotAt)snapshot();
    if(!details.length)return false;
    for(let i=details.length-1;i>=0;i--){
      const f=details[i];
      if(t-f.t>(f.type===FURNITURE?4500:MAX_AGE) || range2(car,f)>15**2)details.splice(i,1);
    }
    if(distance(t)>55**2)details.length=0;
    return !!details.length;
  }
  if(pedestrians)pedestrians.onStreetLanding=(id,x,z,seconds)=>{
    if(!enabled||applying||!others.size)return;
    if(fallen.length===8)fallen.shift();
    fallen.push({id,x,z,until:now()+seconds*1000});
  };
  function leader(t) {
    let lowest=handle(), near=false;
    for(const p of others.values()){
      if(!p.shown || p.away || t-p.lastRx>(p.parked?16000:6000) || !(range2(p,car)<=55**2)) continue;
      near=true;
      if(p.handle<lowest)lowest=p.handle;
    }
    return near?lowest:0;
  }
  function correction(t){
    if(!enabled || t<nextCorrection || !others.size || !handle())return null;
    nextCorrection=t+750;repairDue=false;
    const authority=leader(t);
    if(!authority)return null;
    prune(t);
    if(tokens<2)return null;
    const lanes=traffic?.streetVehicles;
    if(!lanes)return null;
    candidates.length=0;
    const clock=streetNow();
    for(const v of lanes.values()){
      // A crash can predate the other player joining the area. Both peers
      // may report a settled wreck. Never relay a received repair back.
      if(v.stranded && !v.dead && !v.fly && !v.repaired && v.wreckUntil>clock &&
         range2(v,car)<=48**2 && t-(v.wreckSent??-Infinity)>=2500){
        candidates.push(v);
        continue;
      }

      if(!v.inLane || v.dead || v.fly || v.stranded || v.grinder || range2(v,car)>60**2)continue;
      // Do not spend two slots on the same held departure. Its ordinary
      // lag field is stale until it rejoins the timetable.
      if(needsQueueClock(v))continue;
      // Prefer cars under braking, and notify once more on recovery.
      const lag=Math.max(0,Math.round(v.lag||0)), pace=v.pace??1;
      // A follower may have braked for a local obstacle unseen by the
      // leader. Report only significant debt, never a stream of poses.
      if(authority!==handle()){
        if(lag<90 || v.syncUntil>clock || t-(v.checkAt??-Infinity)<3000)continue;
      }else if(!v.forceRepair && lag<15 && pace>.97 && !v.advertisedLag)continue;
      if(t-(v.correctedAt??-Infinity)<1450)continue;
      candidates.push(v);
    }
    if(!candidates.length && !fallen.length)return null;
    candidates.sort((a,b)=>Number(!!b.stranded)-Number(!!a.stranded) || (a.wreckSent??a.correctedAt??0)-(b.wreckSent??b.correctedAt??0) || range2(a,car)-range2(b,car));
    const count=Math.min(3,candidates.length);
    for(let j=0;j<count;j++){
      const v=candidates[j], i=8*j, lag=Math.round(v.lag||0), pace=v.pace??1;
      if(v.stranded){
        // Half-metre coordinates modulo 128 m, unwrapped near the sender.
        packet[i]=0x10|TIMING;
        view.setUint32(i+1,v.streetId,true);
        packet[i+5]=Math.round(v.x*2);packet[i+6]=Math.round(v.z*2);
        packet[i+7]=Math.min(240,Math.ceil((v.wreckUntil-clock)/100));
        v.wreckSent=t;
        continue;
      }
      if(authority!==handle())v.checkAt=t;
      else v.forceRepair=false;
      packet[i]=authority===handle()?TIMING:0x36;
      view.setUint32(i+1,v.streetId,true);
      view.setUint16(i+5,Math.max(0,Math.min(2000,lag)),true);
      packet[i+7]=Math.round(Math.min(1,Math.max(0,pace))*255);
      v.correctedAt=t;v.advertisedLag=lag>=15 || pace<=.97;
    }
    // A second chance for a missed pedestrian impact, after they settle.
    // Reserve one spare slot only on a movement update already being sent.
    while(fallen.length){
      const f=fallen.shift(),ttl=Math.floor((f.until-t)/25);
      if(ttl<8 || range2(f,car)>48**2)continue;
      const i=count*8;
      packet[i]=0x26;view.setUint32(i+1,f.id,true);
      packet[i+5]=Math.round(f.x*2);packet[i+6]=Math.round(f.z*2);packet[i+7]=ttl;
      return packet.subarray(0,i+8);
    }
    return count?packet.subarray(0,8*count):null;
  }
  // A quantised edge centre and a kind/shape check fit in one timing slot.
  // Only append to routine states. Impacts and wrecks have first priority.
  // One latest state, never an animation stream. Keep this slot in the
  // existing 55 m timing lane, behind impacts, inside the same token cap.
  let driver=null;
  if(traffic) traffic.onDriverPhase=(v,bits)=>{
    if(!enabled || !v.street || !Number.isInteger(v.streetId) || !Number.isFinite(v.sampleTime))return;
    const side=Math.max(0,Math.min(15,8+Math.round((v.swerve||0)*2)));
    driver={id:v.streetId,anchor:(Math.round(v.sampleTime/20)&4095)|(side<<12),
      bits,since:now(),last:-Infinity};
  };
  function driverDue(t) {
    if(!driver)return false;
    if(t-driver.since>(driver.bits?21000:1800)){driver=null;return false;}
    return t-driver.last>=2600 && others.size && active() && distance(t)<=55**2;
  }
  function appendDriver(b,t) {
    const i=b?.length||0;
    if(!driver || i>=32 || (i && (b[0]&15)!==TIMING) || !driverDue(t)) return b;
    prune(t);
    if(tokens<1)return b;
    packet[i]=0x66;
    view.setUint32(i+1,driver.id,true);
    view.setUint16(i+5,driver.anchor,true);
    packet[i+7]=driver.bits | (Math.min(7,Math.floor((t-driver.since)/250))<<5);
    return packet.subarray(0,i+8);
  }
  let nextQueue=0, nextProbe=0;
  function pack(t,early=false) {
    const b=packPriorityAndPursuit(t,early);
    // No queue wakeups. Never turn an idle check into an upload or
    // replace an opt-in, gameplay event, driver or pursuit record.
    const start=b?.length||0;
    if(!enabled || !others.size || !traffic?.streetVehicles || announce || start>=32 ||
       (early && !start) || t<nextQueue || !handle())return b;
    nextQueue=t+750;
    const authority=ownership.select(t);
    if(!authority)return b;
    prune(t);
    if(tokens<2)return b;
    let end=start;
    if(authority===handle())end=clocks.append(view,start,t,others);
    else {
      // An ordinary pose can have zero event bytes. Allow a single
      // delayed car to ask for help on that pose, at most once per
      // four seconds. The early/no-pose guard above still wins.
      if(!start && t<nextProbe)return b;
      // Only the next lowest handle requests a correction for a hold
      // unknown to the leader. Use a spare slot, never a separate poll.
      if(ownership.probe!==handle())return b;
      end=clocks.probe(view,start,t,authority);
      if(end>start){
        // Same clock, opposite motion is the start of a split. Use the
        // reserved byte to distinguish a real stop from a moving queue.
        // Leave creeping cars and older clients at zero (unknown).
        const v=traffic.streetVehicles.get(view.getUint32(start+1,true));
        packet[start+7]=v?.v<=.25?1:v?.v>=1?2:0;
      }
    }
    return end>start?packet.subarray(0,end):b;
  }
  function packPriorityAndPursuit(t,early=false) {
    const b=appendDriver(packPriority(t),t);
    // Pursuit samples may fill unused slots only on an already due pose.
    if(early || !enabled || !others.size || !traffic?.chasing?.() ||
        (b?.length && (b[0]&15)!==TIMING) || distance(t)>55**2)return b;
    prune(t);
    if(tokens<2)return b;
    const start=b?.length||0;
    const end=traffic.pursuits.write(traffic.vehicles,car,t,view,start);
    return end>start?packet.subarray(0,end):b;
  }
  function packPriority(t) {
    const b=packActors(t);
    if(!enabled || !detailsReady(t))return b;
    prune(t);
    if(tokens<1)return b;
    let i=b?.length||0;
    // Never remove records until the state was accepted for upload.
    for(let j=0;j<details.length && i<32;j++){
      const f=details[j];
      packet[i]=f.type;
      view.setUint16(i+1,Math.round(f.x*16),true);
      view.setUint16(i+3,Math.round(f.z*16),true);
      packet[i+5]=f.u;packet[i+6]=f.v;packet[i+7]=f.key;
      i+=8;
    }
    return i>(b?.length||0)?packet.subarray(0,i):b;
  }
  function packActors(t) {
    if(!queue.length) return announce?EMPTY:correction(t);
    prune(t);
    const d=distance(t);
    if(d>180**2) queue.length=0;
    if(d>120**2) for(let i=queue.length-1;i>=0;i--) if(queue[i].kind===WALKER)queue.splice(i,1);
    const count=Math.min(queue.length,d<=55**2?4:d<=120**2?2:1);
    if(!count || tokens<1) return announce?EMPTY:null;
    for(let i=0;i<count;i++){
      const e=queue[i], off=i*8;
      // Queueing time + sender's estimated one-way delay. The receiver
      // adds its own delay; neither phone needs the other's local time.
      const age=Math.min(15,Math.max(0,Math.round((t-e.time+oneWayMs())/25)));
      packet[off]=(age<<4)|e.kind;
      view.setUint32(off+1,e.id,true);
      packet[off+5]=signed(e.vx); packet[off+6]=signed(e.vz);
      packet[off+7]=Math.max(0,Math.min(255,Math.round(e.vy*4)));
    }
    return packet.subarray(0,count*8);
  }
  function receive(p,b,t) {
    if(!enabled || applying || !active() || !p.shown || t-p.lastRx>(p.parked?16000:6000) ||
       !(range2(p,car)<=205**2) || !b?.length || b.length%8 || b.length>32) return false;
    const data=new DataView(b.buffer,b.byteOffset,b.length);
    // WebSocket preserves order. A small per-sender cache also covers a
    // retransmitted contact and never grows with the number of actors seen.
    const recent=p.streetRecent??=(new Map());
    let valid;
    applying=true;
    try {
      for(let i=0;i<b.length;i+=8) {
        const k=b[i]&15, id=data.getUint32(i+1,true), key=actor(k,id);
        if(k===TIMING) {
          if(b[i]===HEAD){
            // A tile may finish after receipt. Recheck the owner at the
            // actual simulation tick, including departure and handover.
            valid??=ownership.lease(p,t,active,now);
            if(valid)clocks.junction.receive(data,i,p,streetNow(),valid);
            continue;
          }
          if(b[i]===PART)continue;
          if(b[i]===QUEUE_CHECK){
            if(p.handle && others.get(p.handle)===p && !p.away && range2(p,car)<=55**2 && ownership.select(t)===handle() && ownership.probe===p.handle){
              const v=traffic?.streetVehicles?.get(id);
              if(v?.inLane && range2(v,p)<=130**2){
                const delta=v.sampleTime-data.getUint16(i+5,true)*10;
                // A probe may only ask the elected sender for its own
                // clock. Never change the sender's physics from a hint.
                const motion=b[i+7];
                if(Math.abs(delta-655360*Math.round(delta/655360))>175 ||
                   (motion===1 && v.v>=1) || (motion===2 && v.v<=.25))v.queueRequested=true;
              }
            }
            continue;
          }
          if(b[i]===QUEUE){
            valid??=ownership.lease(p,t,active,now);
            if(valid)clocks.receive(data,i,p,streetNow(),Math.min(180,2*oneWayMs()),valid,b);
            continue;
          }
          if(b[i]===0x66) {
            if(range2(p,car)<=55**2 && others.get(p.handle)===p &&
              traffic?.driverScenes?.receive(p,id,data.getUint16(i+5,true),b[i+7],handle()))stats.driverRx++;
            continue;
          }
          if(b[i]===0x56 && range2(p,car)<=55**2) {
            traffic?.pursuits?.receive(p,t,data,i,Math.min(.18,2*oneWayMs()/1000));
            continue;
          }
          if(b[i]===SLAP || b[i]===BREAK || b[i]===FURNITURE || b[i]===HORN){
            if(range2(p,car)>55**2)continue;
            const qx=data.getUint16(i+1,true)/16,qz=data.getUint16(i+3,true)/16;
            const x=qx+4096*Math.round((p.x-qx)/4096),z=qz+4096*Math.round((p.z-qz)/4096);
            if((x-p.x)**2+(z-p.z)**2>16**2)continue;
            const u=data.getInt8(i+5),v=data.getInt8(i+6),model=b[i+7];
            if(b[i]===SLAP){
              if((x-p.x)**2+(z-p.z)**2>8**2 || t-(p.lastPropSlap??-Infinity)<150)continue;
              if(props?.applyStreetSlap?.(x,z,u/127,v/127,model)){
                p.lastPropSlap=t;stats.propRx++;
              }
            }else if(b[i]===HORN){
              if(v || model || t-(p.lastStreetHorn??-Infinity)<800)continue;
              p.lastStreetHorn=t;
              onHorn?.({x,z,th:u*turn/256});stats.hornRx++;
            }else if(b[i]===FURNITURE){
              replayFurniture(x,z,u,v,model,p,t);
            }else if(replayBreak(x,z,u/2,v/2,model,p.x,p.z))stats.propRx++;
            continue;
          }
          if(b[i]===0x36 && range2(p,car)<=55**2 && handle()===leader(t)){
            const v=traffic?.streetVehicles?.get(id), lag=data.getUint16(i+5,true);
            if(v?.inLane && lag<=2000 && range2(v,p)<=65**2 && range2(v,car)<=60**2){
              stats.lagChecks++;
              const delta=Math.abs((v.lag||0)-lag);
              stats.lagErrorMs+=delta;
              if(delta>=250)stats.lagSevere++;
              if(delta>60){v.forceRepair=true;stats.lagMismatch++;}
            }
            continue;
          }
          if(b[i]===0x26 && range2(p,car)<=55**2){
            const x=b[i+5]/2,z=b[i+6]/2,ttl=b[i+7];
            if(ttl>=8 && ttl<=96 && pedestrians?.restoreStreetLanding?.(id,
               x+128*Math.round((p.x-x)/128),z+128*Math.round((p.z-z)/128),
               (ttl*25-oneWayMs())/1000,p.x,p.z))stats.walkerRepairs++;
            continue;
          }
          if(b[i]===0x16 && range2(p,car)<=55**2){
            const x=b[i+5]/2,z=b[i+6]/2,ttl=b[i+7];
            if(ttl && ttl<=240 && traffic?.restoreWreck?.(id,x+128*Math.round((p.x-x)/128),
                z+128*Math.round((p.z-z)/128),ttl*100,p.x,p.z)){stats.timingRx++;stats.wreckRepairs++;}
            continue;
          }
          if(b[i]!==TIMING)continue;
          const lag=data.getUint16(i+5,true);
          if(p.handle && p.handle===leader(t) && lag<=2000 &&
             traffic?.applyStreetTiming?.(id,lag,b[i+7]/255)) stats.timingRx++;
          continue;
        }
        const vx=data.getInt8(i+5)/2,vz=data.getInt8(i+6)/2,vy=b[i+7]/4;
        if(!k || k>SOLD || (stolen(k) && (vx||vz||vy)) ||
            (k===WALKER && range2(p,car)>140**2) || (k>=VAN && id>=65535) ||
            Math.abs(vx)>63.5 || Math.abs(vz)>63.5 || t-(recent.get(key+k*2**34)??-Infinity)<350) {stats.ignored++;continue;}
        const dedup=key+k*2**34;
        if(recent.size>=32) recent.delete(recent.keys().next().value);
        recent.set(dedup,t);
        const age=Math.min(.45,((b[i]>>>4)*25+oneWayMs())/1000);
        const ok=k===SOLD ? traffic?.receiveVendorEvent?.(id,'taken',p.x,p.z,vx,vz,vy,p) :
          k===VAN ? traffic?.receiveVendorEvent?.(id,'launch',p.x,p.z,vx,vz,vy) :
          k===STOLEN ? traffic?.applyStreetEvent?.(id,'taken',vx,vz,vy,p.x,p.z,age,p) :
          (k===WALKER?pedestrians:traffic)?.applyStreetEvent?.(id,'hit',vx,vz,vy,p.x,p.z,age);
        if(ok) stats.applied++; else stats.ignored++;
      }
    } finally { applying=false; }
    return true;
  }
  return {
    get enabled(){return enabled;}, stats, pack, receive, horn, observe,
    enable(value){
      nextQueue=nextProbe=0;driver=null; traffic?.driverScenes?.reset(); enabled=announce=!!value;
      shareRail(enabled?others:null); traffic?.pursuits?.clear();
      shareBreaks(enabled?reportBreak:null);
      props?.registerStreetSlap?.(enabled?reportSlap:null);
      props?.registerStreetImpact?.(enabled?reportFurniture:null);
      ownership.reset();
      traffic?.junction?.invalidate?.();
      clocks.junction.reset();
      details.length=queue.length=fallen.length=moved.length=0;
      snapshotAt=Infinity; lastPulse=lastHorn=advanced=-Infinity; tokens=5; nextCorrection=0; repairDue=false;
    },
    // Stationary players can otherwise wait four seconds to show a slap.
    // Advance at most one regular state per second, inside the normal 10 Hz cap.
    due(t) {
      if(t-advanced<1000)return false;
      if(driver && driver.last===-Infinity && driverDue(t)) {prune(t);if(tokens>=1)return true;}
      // Broken scenery rides normal states. Wake a stationary sender for
      // a slap, horn or final settled furniture pose, never every dragging step.
      if(detailsReady(t) && details.some(f=>f.type===HORN || f.type===SLAP || (f.type===FURNITURE && t-f.t>=300))){
        prune(t);if(tokens>=1)return true;
      }
      if(!queue.length)return repairDue && t>=nextCorrection && distance(t)<=55**2;
      prune(t);
      return !!queue.length && tokens>=1 && t-queue[0].time>=85 && distance(t)<=180**2;
    },
    sent(b,t,early) {
      if(!b) return;
      announce=false;
      if(!b.length)return;
      const count=b.length/8;
      tokens--;
      let actors=0, sentDetails=0;
      for(let i=0;i<b.length;i+=8){
        if((b[i]&15)!==TIMING){actors++;continue;}
        if(b[i]===HEAD || b[i]===QUEUE || b[i]===QUEUE_CHECK){
          clocks.sent(b,i,t);
          if(b[i]===QUEUE_CHECK && count===1)nextProbe=t+4000;
        }
        if(b[i]===SLAP || b[i]===BREAK || b[i]===FURNITURE){stats.propTx++;sentDetails++;}
        if(b[i]===HORN){stats.hornTx++;sentDetails++;}
        if(b[i]===0x66 && driver){
          stats.driverTx++;driver.last=t;
          if(!driver.bits)driver=null;
        }
      }
      if(sentDetails)details.splice(0,sentDetails);
      stats.timingTx+=count-actors;
      if(actors){
        queue.splice(0,actors);
        stats.sent+=actors; stats.batches++;
      }
      if(early){ advanced=t; stats.advanced++; }
    },
  };
}
