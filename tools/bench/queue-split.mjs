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
