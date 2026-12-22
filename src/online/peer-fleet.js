// A complete, bounded view from the elected peer. Neither the receiver's
// camera nor its tile load order is part of a departure's identity.
// [format 3][clock u32][rows u8][centre x i16][centre z i16] in whole metres,
// then 11 bytes a trip. The centre is where the sender was.
const FORMAT=3, HEADER=10, ROW=11, MAX=64;
export const FLEET_HEADER=HEADER;
const distance2=(x,z,c)=>(x-c.x)**2+(z-c.z)**2;
const validPlace=n=>Math.abs(n)<=32000;

// Restore the nearest epoch across the low-word wrap. Departure time
// can fall on the other side of that boundary from the snapshot itself.
const expand=(low,base)=>base-((base-low)|0);
const validTime=t=>Number.isSafeInteger(t) && t>=0;
const validDeparture=(t,at)=>validTime(t) && t<=at+250 && at-t<86400000;
const key=(route,departure)=>route*4294967296+(departure>>>0);

// The others drive this vehicle on at one speed until they hear again. So tell
// them its mean speed until then, braking for what is ahead or pulling away, not
// the speed of this instant: a vehicle that brakes would run on for metres.
const AHEAD=.8, STEPS=5;
function meanSpeed(v,now){
  const hold=v.parkingHold;
  // One that somebody else decides for keeps the speed they gave it.
  if(!hold || now-v.peerTick<250 || (!(v.v>0) && (hold.stopUntil>now || !(v.parkingGap>1.5))))return v.v;
  const dt=AHEAD/STEPS, top=Math.max(v.v,v.freeSpeed);
  let gap=v.parkingGap??Infinity, speed=v.v, metres=0;
  for(let i=0;i<STEPS;i++){
    speed=Math.min(top,speed+4*dt,Math.sqrt(12*Math.max(0,gap)),Math.max(0,gap)/dt);
    metres+=speed*dt;gap-=speed*dt;
  }
  return metres/AHEAD;
}

// A vehicle its player holds still (traffic.holdStreet) carries its shift 7 m further
// out. No driver goes past 6, so a game from before this leaves that row out and the
// rest of the update still counts.
const HELD=7;
const shift=(v,at)=>{
  const s=v.swerve??0;
  return v.holdMine && v.heldUntil>at ? s<0 ? Math.max(-12.7,s-HELD) : Math.min(12.7,s+HELD) : s;
};

export function encodeFleet(place,now,vehicles){
  if(!Number.isFinite(now) || !place)return null;
  const at=Math.round(now), centre={x:Math.round(place.x),z:Math.round(place.z)};
  if(!validPlace(centre.x) || !validPlace(centre.z) || !validTime(at))return null;
  const rows=[];
  for(const v of vehicles){
    const p=v?.path;
    if(!p || !v.inLane || v.street===false || v.dead || v.down || v.fly || v.stranded ||
       v.driverOut || v.grinder || v.pinT>0 || !Number.isInteger(p.kind) || p.kind===-3 ||
       !Number.isInteger(p.id) || p.id<1 || p.id>65535 || !validDeparture(v.departureMs,at) ||
       !(v.sampleTime>=0 && v.sampleTime<167000000) || !Number.isFinite(v.swerve??0) ||
       !Number.isFinite(v.v) || v.v<0 || !Number.isFinite(v.freeSpeed) || v.freeSpeed<0)continue;
    const d=distance2(v.x,v.z,centre);
    if(d<=160**2)rows.push({d,v});
  }
  rows.sort((a,b)=>a.d-b.d || a.v.path.id-b.v.path.id || a.v.departureMs-b.v.departureMs);
  const bytes=new Uint8Array(HEADER+ROW*Math.min(rows.length,MAX));
  const data=new DataView(bytes.buffer),seen=new Set();
  data.setUint8(0,FORMAT);
  data.setUint32(1,at,true);
  data.setInt16(6,centre.x,true);
  data.setInt16(8,centre.z,true);
  let count=0;
  for(const {v} of rows){
    const id=key(v.path.id,v.departureMs);
    if(seen.has(id))continue;
    seen.add(id);
    const i=HEADER+ROW*count;
    data.setUint16(i,v.path.id,true);
    data.setUint32(i+2,v.departureMs,true);
    // Absolute route time, not time from the start of the current tile.
    // Three bytes: a bus takes longer than two can count to go round.
    const clock=Math.round(v.sampleTime/10);
    data.setUint16(i+6,clock&65535,true);
    data.setUint8(i+8,clock>>>16);
    data.setInt8(i+9,Math.max(-128,Math.min(127,Math.round(shift(v,at)*10))));
    // A bus at its stop does not move, but its timetable does.
    data.setUint8(i+10,v.freeSpeed ? Math.min(150,Math.round(100*meanSpeed(v,at)/v.freeSpeed)) : 100);
    if(++count===MAX)break;
  }
  bytes[5]=count;
  return bytes.subarray(0,HEADER+ROW*count);
}

export function decodeFleet(bytes,now){
  if(!(bytes instanceof Uint8Array) || bytes.length<HEADER || !Number.isFinite(now) || !validTime(Math.round(now)))return null;
  const count=bytes[5];
  if(bytes[0]!==FORMAT || count>MAX || bytes.length!==HEADER+ROW*count)return null;
  const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const at=expand(data.getUint32(1,true),Math.round(now));
  if(!validTime(at) || now-at>2000 || at-now>250)return null;
  const rows=[],seen=new Set();
  for(let i=HEADER;i<bytes.length;i+=ROW){
    const route=data.getUint16(i,true);
    const departureMs=expand(data.getUint32(i+2,true),at);
    const id=key(route,departureMs), rate=bytes[i+10];
    if(!route || !validDeparture(departureMs,at) || rate>150 || seen.has(id))return null;
    seen.add(id);
    const s=data.getInt8(i+9)/10, held=Math.abs(s)>6.5;
    rows.push({route,departureMs,clock:(data.getUint16(i+6,true)+65536*bytes[i+8])*10,
      swerve:held ? s-Math.sign(s)*HELD : s,rate:rate/100,held});
  }
  return {centre:{x:data.getInt16(6,true),z:data.getInt16(8,true)},at,rows};
}
