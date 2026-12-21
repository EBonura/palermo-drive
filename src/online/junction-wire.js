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

// Prefer the car at the head of each approaching lane before the cars
// following it. Compare along the same fragment only. Retain the existing
// priority between lanes and never spend more slots than the old selector.
export function junctionWire(traffic,car,stats){
  let last,source,sentRows=[];
  const zone=traffic?.junction;
  function append(data,offset,pending){
    if(!zone?.book || !inMarina(car) || pending.length<2 || offset>16)return offset;
    const {book,tick}=zone,at=tick*100/3,rows=[];
    const limit=Math.min(4-offset/8,pending.length)*2-1;
    for(const v of pending){
      const word=departureWord(book,v,at);
      // Don't starve an explicitly requested car from a neighbouring tile.
      if(word===undefined){if(!rows.length || v.queueRequested)return offset;continue;}
      let i=rows.length;
      for(let j=0;j<rows.length;j++){
        const o=rows[j].v;
        if(v.path===o.path && (v.sampleTime>o.sampleTime ||
           (v.sampleTime===o.sampleTime && v.streetId<o.streetId))){i=j;break;}
      }
      rows.splice(i,0,{v,word});
      if(rows.length===limit)break;
    }
    if(rows.length<2)return offset;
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
    for(const row of sentRows)record(row.v,t,row.word>>>25);
    stats.junctionTx++;
    sentRows.length=0;
  }
  function reset(){
    if(zone)zone.pending=null;
    source=last=undefined;
    sentRows.length=0;
  }
  return {append,sent,receive,reset};
}
