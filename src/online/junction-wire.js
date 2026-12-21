// Timing subtype 6 is already restricted to 55 m by the relay. A single
// WebSocket frame contains the whole snapshot, never a partial queue.
// Each 8-byte slot holds two 28-bit words. The first is a header with
// 14 low bits of the shared 30 Hz tick, a dictionary tag and row count.
import {departureWord,inMarina} from '../traffic/junction-state.js';

export const HEAD=0xc6, PART=0xd6;
function pair(data,i,a,b){
  data.setUint32(i+1,a|b<<28,true);
  data.setUint16(i+5,b>>>4,true);
  data.setUint8(i+7,b>>>20);
}
function second(data,i){
  return data.getUint32(i+4,true)>>>4;
}
export function readSnapshot(data,i,now){
  if(i<0 || i+8>data.byteLength || data.getUint8(i)!==HEAD)return;
  const head=data.getUint32(i+1,true)&0xfffffff;
  const n=head&7,slots=1+(n>>1);
  if(n<2 || i+slots*8!==data.byteLength)return;
  const low=head>>>14;
  const tick=low+16384*Math.round((now*.03-low)/16384);
  const at=tick*100/3;
  if(!(now-at>=-120 && now-at<1200))return;
  const words=[second(data,i)];
  for(let j=i+8;j<data.byteLength;j+=8){
    if(data.getUint8(j)!==PART)return;
    words.push(data.getUint32(j+1,true)&0xfffffff);
    if(words.length<n)words.push(second(data,j));
    else if(second(data,j)!==0)return;
  }
  return {tag:(head>>>3)&2047,at,words};
}

// Different trips (and vehicle types) share the same directed edge.
// Group the at most seven selected cars by that edge, preserving the
// highest priority group's position. Road distance orders the queue,
// whereas route time is only comparable within the same trip fragment.
function frontFirst(rows){
  for(let i=1;i<rows.length;i++){
    const row=rows[i],v=row.v,e=v.route?.[0];
    let insert=i;
    for(let j=0;j<i;j++){
      const o=rows[j].v;
      if(e?e!==o.route?.[0]:v.path!==o.path)continue;
      const delta=e?v.t-o.t:v.sampleTime-o.sampleTime;
      if(delta>0 || (delta===0 && v.streetId<o.streetId)){insert=j;break;}
      insert=j+1;
    }
    if(insert<i){rows.splice(i,1);rows.splice(insert,0,row);}
  }
}

export function junctionWire(traffic,car,stats,eligible){
  let last,source,sentRows=[];
  const zone=traffic?.junction;
  const follow=[];
  // Full IDs have no padding, so use only a spare lower-ranked slot.
  // Keep at most the previous four actual sends. Failed uploads must
  // leave the previous selection eligible for the next ordinary pose.
  const full=[];
  let fullAt,confirmed;
  function confirmFull(pending,count,replace,t){
    if(!(t>fullAt && t-fullAt<=11000))return;
    let best;
    for(const item of full){
      const v=item.v;
      if(traffic.streetVehicles.get(item.id)!==v || v.departureMs!==item.trip ||
         !eligible(v) || (v.x-car.x)**2+(v.z-car.z)**2>130**2)continue;
      if(!best || item.score>best.score || (item.score===best.score && item.id<best.id))best=item;
    }
    if(!best)return;
    confirmed=best;
    for(let j=0;j<count;j++)if(pending[j]===best.v)return;
    pending[replace]=best.v;
  }
  function trackFull(v,t){
    const repeat=confirmed?.v===v && confirmed.id===v.streetId && confirmed.trip===v.departureMs;
    if(fullAt!==t){full.length=0;fullAt=t;}
    const h=v.parkingHold;
    const blocked=h && v.parkingGap===0 && v.v<=.25 ? zone?.tick*100/3-h.since : 0;
    const debt=Math.max(h?.debt||0,blocked||0)*v.freeSpeed/1000;
    if(v.queueRequested || (!repeat && debt>=12)){
      full.push({id:v.streetId,v,trip:v.departureMs,score:v.queueRequested?Infinity:debt});
    }
  }
  // A stop or release is most useful alongside the car blocking it
  // and the next car waiting behind. Spend up to two low-priority
  // records on that context only when there is already a backlog.
  // A free-running leader might never appear in the hold list itself.
  function neighbours(rows,capacity,book,at,t,backlog){
    if(!backlog && rows.length===capacity)return;
    const seed=rows.find(r=>r.v.route?.[0] && (r.v.queuePriority ||
      r.v.parkingGap===0 || r.v.parkingHold?.debt*r.v.freeSpeed>=3000));
    if(!seed)return;
    const anchor=seed.v;
    let front,back;
    for(const v of traffic.streetVehicles.values()){
      if(v===anchor || v.route?.[0]!==anchor.route[0] || !eligible(v))continue;
      const gap=v.t-anchor.t;
      if(!(Math.abs(gap)<=18) || Math.abs((v.swerve||0)-(anchor.swerve||0))>1.55 ||
         (v.x-car.x)**2+(v.z-car.z)**2>115**2)continue;
      if(gap>0 || (!gap && v.streetId<anchor.streetId)){
        if(!front || v.t<front.t || (v.t===front.t && v.streetId>front.streetId))front=v;
      }else if(!back || v.t>back.t || (v.t===back.t && v.streetId<back.streetId))back=v;
    }
    let slot=rows.length-1;
    for(const v of [front,back]){
      if(!v || rows.some(r=>r.v===v))continue;
      const word=departureWord(book,v,at);
      if(word===undefined)continue;
      if(rows.length<capacity)rows.push({v,word});
      else if(backlog){
        // Keep every protected edge, confirmation and aged candidate.
        // Never displace the first two ranked departures.
        for(;slot>=2;slot--){
          const r=rows[slot],o=r.v;
          if(r===seed || r.confirmed || o.queuePriority || o===front || o===back ||
             t-o.queuePendingAt>=10000)continue;
          rows[slot--]={v,word};break;
        }
      }
    }
  }
  function append(data,offset,pending,t,others){
    confirmed=undefined;
    if(!zone?.book || !inMarina(car) || pending.length<2 || offset>16)return offset;
    // A single upload reaches every neighbour. If even one is outside
    // the trial, use full-ID clocks that everyone can read.
    if(others)for(const p of others.values()){
      if(p.shown && !p.away && t-p.lastRx<=(p.parked?16000:6000) &&
         (p.x-car.x)**2+(p.z-car.z)**2<=55**2 && !inMarina(p))return offset;
    }
    const {book,tick}=zone,at=tick*100/3,rows=[];
    const limit=Math.min(4-offset/8,pending.length)*2-1;
    for(const v of pending){
      const word=departureWord(book,v,at);
      // Don't starve an explicitly requested car from a neighbouring tile.
      if(word===undefined){if(!rows.length || v.queueRequested)return offset;continue;}
      rows.push({v,word});
      if(rows.length===limit)break;
    }
    if(rows.length<2)return offset;
    // Reserve at most two of seven records (one of three or five) for
    // confirmation. Never grow the packet, evict an explicit request or
    // replace a stop/restart edge. Parked poses can be 10 seconds apart.
    let left=rows.length>=6?2:1;
    const capacity=rows.length|1;
    let replace=rows.length-1;
    for(const item of follow){
      const v=traffic.streetVehicles.get(item.id);
      if(!v || v!==item.v || v.departureMs!==item.trip || !eligible(v) || !(at>item.at && at-item.at<=11000) ||
         (v.x-car.x)**2+(v.z-car.z)**2>130**2)continue;
      const old=rows.find(row=>row.v===v);
      if(old){old.confirmed=true;continue;}
      const word=departureWord(book,v,at);
      if(word===undefined)continue;
      if(rows.length<capacity)rows.push({v,word,confirmed:true});
      else{
        while(replace>=0 && (rows[replace].confirmed || rows[replace].v.queuePriority))replace--;
        if(replace<0)break;
        rows[replace--]={v,word,confirmed:true};
      }
      if(!--left)break;
    }
    neighbours(rows,capacity,book,at,t,pending.length>capacity);
    frontFirst(rows);
    sentRows=rows;
    const head=(tick&16383)<<14|book.tag<<3|rows.length;
    data.setUint8(offset,HEAD);
    pair(data,offset,head,rows[0].word);
    offset+=8;
    for(let j=1;j<rows.length;j+=2){
      data.setUint8(offset,PART);
      pair(data,offset,rows[j].word,rows[j+1]?.word??0);
      offset+=8;
    }
    return offset;
  }
  function receive(data,i,p,now,valid){
    if(!zone || !inMarina(car) || !inMarina(p) || !valid())return;
    const a=readSnapshot(data,i,now);
    if(!a || (zone.book && zone.book.tag!==a.tag) || (source===p && a.at<=last))return;
    source=p;last=a.at;
    zone.pending={...a,x:p.x,z:p.z,stats,valid,owner:p.handle};
    stats.junctionChecks++;
  }
  function sent(t,record){
    follow.length=0;
    const at=zone.tick*100/3;
    for(const row of sentRows){
      const {v}=row, h=v.parkingHold;
      const blocked=h && v.parkingGap===0 && v.v<=.25 ? at-h.since : 0;
      const debt=Math.max(h?.debt||0,blocked||0)*v.freeSpeed/1000;
      if(v.queueRequested || (!row.confirmed && debt>=3)){
        follow.push({id:v.streetId,v,at,trip:v.departureMs,score:v.queueRequested?Infinity:debt});
      }
      record(v,t,row.word>>>25);
    }
    follow.sort((a,b)=>b.score-a.score || a.id-b.id);
    stats.junctionTx++;
    sentRows.length=0;
  }
  function reset(){
    if(zone)zone.pending=null;
    source=last=fullAt=confirmed=undefined;full.length=follow.length=0;
    sentRows.length=0;
  }
  return {append,sent,receive,reset,trackFull,confirmFull};
}
