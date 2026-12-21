// Explain the worst vehicle from a passive paired trace. No gameplay hooks.
// Nearest-frame estimates are for diagnosis only. Release checks still
// interpolate both clients at a common time. Exclude intervals with a missing vehicle.
export function queueSplit(a,b,id){
  let previous,first,peak,splitMs=0,pairedMs=0,j=0;
  for(const row of a){
    while(j+1<b.length && Math.abs(b[j+1].time-row.time)<Math.abs(b[j].time-row.time))j++;
    const other=b[j];
    const l=row.v[id],r=other?.v[id];
    if(!l||!r||Math.abs(row.time-other.time)>100){previous=null;continue;}
    const metres=Math.hypot(l[0]-r[0],l[1]-r[1]);
    if(!first && metres>=3)first={ms:Math.round(row.time-a[0].time),held:[l[5],r[5]]};
    if(!peak || metres>peak.metres)peak={ms:Math.round(row.time-a[0].time),metres};
    if(previous){
      const dt=row.time-previous.time;
      if(dt>0 && dt<=250 && other.time>previous.other && other.time-previous.other<=250){
        const left=1000*Math.hypot(l[0]-previous.l[0],l[1]-previous.l[1])/dt;
        const right=1000*Math.hypot(r[0]-previous.r[0],r[1]-previous.r[1])/(other.time-previous.other);
        pairedMs+=dt;
        if(Math.min(left,right)<.25 && Math.max(left,right)>2)splitMs+=dt;
      }
    }
    previous={time:row.time,other:other.time,l,r};
  }
  return {id,first,peakMs:peak?.ms,pairedMs:Math.round(pairedMs),oneStoppedMs:Math.round(splitMs)};
}

// Did an owner send the affected departure again after we observed a split?
// Each browser has its own performance clock. Translate only the age of
// each new marker into shared street time. This measures sends, not receipt.
export function queueCoverage(a,b,firstSplit,worst){
  const covered=new Set();
  let worstSends=0;
  for(const trace of [a,b]){
    const last=new Map();
    for(const frame of trace)for(const [id,first] of firstSplit){
      const stamp=frame.v[id]?.[7];
      if(!Number.isFinite(stamp) || last.get(id)===stamp)continue;
      last.set(id,stamp);
      if(frame.time-(frame.now-stamp)<first)continue;
      covered.add(id);
      if(id===worst)worstSends++;
    }
  }
  return {sentAfterSplit:covered.size,worstSends};
}

// Passive evidence of recovery. Matching again for one continuous second
// matters more than a single close frame on a bend. If a car disappears
// or samples are missing we cannot infer it caught up. Keep this diagnostic
// separate from the existing paired-frame acceptance checks.
export function queueRecovery(a,b,firstSplit){
  const actors=new Map();
  for(const [id,time] of firstSplit)actors.set(id,{time,start:null,last:time});
  let j=1;
  for(const frame of a){
    while(j<b.length && b[j].time<frame.time)j++;
    if(j>=b.length)break;
    const left=b[j-1],right=b[j],dt=right.time-left.time;
    if(dt<=0 || dt>250 || frame.time<left.time)continue;
    const f=(frame.time-left.time)/dt;
    for(const [id,state] of actors){
      if(frame.time<state.time)continue;
      const p=frame.v[id],q=left.v[id],r=right.v[id];
      if(!p||!q||!r || p[2]!==q[2] || p[2]!==r[2]){
        state.start=null;
        continue;
      }
      const distance=Math.hypot(q[0]+f*(r[0]-q[0])-p[0],q[1]+f*(r[1]-q[1])-p[1]);
      if(frame.time-state.last>250 || distance>1.5)state.start=null;
      state.last=frame.time;
      if(distance>3 && state.recovered)state.relapsed=true;
      if(distance<=1.5){
        state.start??=frame.time;
        if(frame.time-state.start>=1000)state.recovered=true;
      }
    }
  }
  let recovered=0,relapsed=0;
  for(const s of actors.values()){
    if(s.recovered)recovered++;
    if(s.relapsed)relapsed++;
  }
  return {split:actors.size,recovered,relapsed};
}
