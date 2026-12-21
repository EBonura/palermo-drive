// A complete, bounded view from the elected peer. Neither the receiver's
// camera nor its tile load order is part of a departure's identity.
export const CENTRES=[null,{x:606,z:-195},{x:-3398.31,z:-4376.20}];
const HEADER=6, ROW=10, MAX=64;
const distance2=(x,z,c)=>(x-c.x)**2+(z-c.z)**2;

export function zoneAt(x,z){
  for(let i=1;i<CENTRES.length;i++)if(distance2(x,z,CENTRES[i])<=70**2)return i;
  return 0;
}

// Restore the nearest epoch across the low-word wrap. Departure time
// can fall on the other side of that boundary from the snapshot itself.
const expand=(low,base)=>base-((base-low)|0);
const validTime=t=>Number.isSafeInteger(t) && t>=0;
const validDeparture=(t,at)=>validTime(t) && t<=at+250 && at-t<86400000;
const key=(route,departure)=>route*4294967296+(departure>>>0);

export function encodeFleet(zone,now,vehicles){
  if(!Number.isFinite(now))return null;
  const at=Math.round(now);
  if((zone!==1 && zone!==2) || !validTime(at))return null;
  const rows=[];
  for(const v of vehicles){
    const p=v?.path;
    if(!p || !v.inLane || v.street===false || v.dead || v.down || v.fly || v.stranded ||
       v.driverOut || v.grinder || v.pinT>0 || !Number.isInteger(p.kind) || p.kind<0 || p.kind>=4 ||
       !Number.isInteger(p.id) || p.id<1 || p.id>65535 || !validDeparture(v.departureMs,at) ||
       !Number.isFinite(v.sampleTime) || v.sampleTime<0 || !Number.isFinite(v.swerve??0) ||
       !Number.isFinite(v.v) || v.v<0 || !Number.isFinite(v.freeSpeed) || v.freeSpeed<=0)continue;
    const d=distance2(v.x,v.z,CENTRES[zone]);
    if(d<=160**2)rows.push({d,v});
  }
  rows.sort((a,b)=>a.d-b.d || a.v.path.id-b.v.path.id || a.v.departureMs-b.v.departureMs);
  const bytes=new Uint8Array(HEADER+ROW*Math.min(rows.length,MAX));
  const data=new DataView(bytes.buffer),seen=new Set();
  data.setUint8(0,zone);
  data.setUint32(1,at,true);
  let count=0;
  for(const {v} of rows){
    const id=key(v.path.id,v.departureMs);
    if(seen.has(id))continue;
    seen.add(id);
    const i=HEADER+ROW*count;
    data.setUint16(i,v.path.id,true);
    data.setUint32(i+2,v.departureMs,true);
    // Absolute route time, not time from the start of the current tile.
    data.setUint16(i+6,Math.round(v.sampleTime/10),true);
    data.setInt8(i+8,Math.max(-128,Math.min(127,Math.round((v.swerve??0)*10))));
    data.setUint8(i+9,Math.min(150,Math.round(100*v.v/v.freeSpeed)));
    if(++count===MAX)break;
  }
  bytes[5]=count;
  return bytes.subarray(0,HEADER+ROW*count);
}

export function decodeFleet(bytes,now){
  if(!(bytes instanceof Uint8Array) || bytes.length<HEADER || !Number.isFinite(now) || !validTime(Math.round(now)))return null;
  const zone=bytes[0], count=bytes[5];
  if(!CENTRES[zone] || count>MAX || bytes.length!==HEADER+ROW*count)return null;
  const data=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const at=expand(data.getUint32(1,true),Math.round(now));
  if(!validTime(at) || now-at>2000 || at-now>250)return null;
  const rows=[],seen=new Set();
  for(let i=HEADER;i<bytes.length;i+=ROW){
    const route=data.getUint16(i,true);
    const departureMs=expand(data.getUint32(i+2,true),at);
    const id=key(route,departureMs), rate=bytes[i+9];
    if(!route || !validDeparture(departureMs,at) || rate>150 || seen.has(id))return null;
    seen.add(id);
    rows.push({route,departureMs,low:data.getUint16(i+6,true)*10,
      swerve:data.getInt8(i+8)/10,rate:rate/100});
  }
  return {zone,at,rows};
}
