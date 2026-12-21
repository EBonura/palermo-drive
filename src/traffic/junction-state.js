// Piazza Marina pilot. Both drivers know the same ordered fragments from
// the baked tile, even if their surrounding tiles streamed in differently.
// Never use runtime graph node numbers or truncated vehicle IDs on the wire.
export const inMarina = p => (p.x-606)**2+(p.z+195)**2<=65**2;
export const rates=[0,.15,.35,.55,.75,.9,1,1.2];

export function marinaBook(routes,mix){
  const paths=routes.filter(p=>p.kind>=0 && p.kind<4);
  if(!paths.length || paths.length>128)return null;
  let tag=1;
  for(let i=0;i<paths.length;i++){
    const p=paths[i];
    p.marinaIndex=i;
    for(const field of [p.id,p.start,p.end,p.slots,p.gap])tag=mix(tag^field);
  }
  // The tile is also the versioned dictionary. A mismatch drops the
  // whole snapshot before touching the lane scheduler.
  return {paths,tag:tag&2047};
}

// Each 28-bit record holds fragment (7), departure relative to the
// most recent possible departure on that fragment (6), time along it
// in 50 ms units (12), and a speed bin (3). Absolute time is common.
export function departureWord(book,v,at){
  const p=v.path,i=p?.marinaIndex;
  if(i===undefined || book.paths[i]!==p || !Number.isFinite(v.departureMs+v.sampleTime+v.v) ||
     !(v.freeSpeed>0) || v.sampleTime<p.start || v.sampleTime>=p.end)return;
  const newest=Math.floor((at+p.phase-p.start)/p.gap);
  const delta=newest-Math.round((v.departureMs+p.phase)/p.gap);
  const t=Math.floor((v.sampleTime-p.start)/50);
  if(delta<0 || delta>63 || t>=4096)return;
  const rate=v.v/v.freeSpeed;
  let bin=rate<.0025?0:1;
  if(bin)while(bin<7 && rate>(rates[bin]+rates[bin+1])*.5)bin++;
  return i | delta<<7 | t<<13 | bin<<25;
}

export function readDeparture(book,word,at,mix){
  const p=book.paths[word&127];
  if(!p || !(p.gap>0) || p.legs[0].e.dead)return;
  const k=Math.floor((at+p.phase-p.start)/p.gap)-(word>>>7&63);
  const departureMs=k*p.gap-p.phase;
  const low=p.start+(word>>>13&4095)*50;
  if(low>=p.end || low>at-departureMs+100)return;
  const t=Math.min(low+25,p.end-1);
  const id=mix(Math.imul(p.id,0x9e3779b1)+(p.slots?k%p.slots:k));
  return {id,p,t,departureMs,rate:rates[word>>>25]};
}
