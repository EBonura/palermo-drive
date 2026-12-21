// Compare actual traffic ticks, with no interpolation or nearest-time guess.
// The existing comparison still tests every sample against the other trace.
export function pilotCoverage(a,b,x,z){
  const ticks=new Map(b.filter(r=>r.tick>0).map(r=>[r.tick,r.v]));
  const band=()=>({samples:[],aOnly:0,bOnly:0,differentTrip:0,differentModel:0,ordinary:0,following:0});
  const near=band(),far=band();
  let exactTicks=0;
  for(const row of a){
    const other=ticks.get(row.tick);
    if(!other)continue;
    exactTicks++;
    for(const id of new Set([...Object.keys(row.v),...Object.keys(other)])){
      const l=row.v[id],r=other[id];
      const range=v=>v?Math.hypot(v[0]-x,v[1]-z):Infinity;
      // If one client sees a car nearby and the other sees it far away,
      // count the divergence in the nearby band, once, on a common tick.
      const d=Math.min(range(l),range(r));
      if(d>115)continue;
      const bucket=d<=40?near:far;
      if(!l){bucket.bOnly++;continue}
      if(!r){bucket.aOnly++;continue}
      if(l[2]!==r[2]){bucket.differentModel++;continue}
      if(!Number.isFinite(l[3])||!Number.isFinite(l[8])||l[3]!==r[3]||l[8]!==r[8]){
        bucket.differentTrip++;continue;
      }
      const gap=Math.hypot(l[0]-r[0],l[1]-r[1]);
      // Vans and scooters in this tick's owner snapshot can be compared
      // separately from buses and other traffic outside the pilot.
      if(l[10]>=0&&l[10]<4){
        bucket.ordinary++;
        if(l[9]||r[9])bucket.following++;
      }
      bucket.samples.push(gap);
      if(gap>(bucket.worst?.gap??0))bucket.worst={id,model:l[2],route:l[3],departure:l[8],tick:row.tick,gap};
    }
  }
  function summary({samples,...counts}){
    const paired=samples.length;
    samples.sort((x,y)=>x-y);
    return {paired,...counts,p95:samples[Math.floor(.95*(paired-1))]??null,max:samples.at(-1)??null};
  }
  return {exactTicks,totalTicks:[a.length,b.length],near40:summary(near),far40to115:summary(far)};
}

// The WebSocket counters are physical application messages, including bundles.
// A successful send or receive alone is not evidence of a follower applying it.
export function pilotFailures(clients,coverage,control=false){
  const failures=[];
  const [a,b]=clients;
  const owner=clients.find(c=>c.handle===a.end.owner);
  const follower=owner===a?b:a;
  if(control){
    if(clients.some(c=>c.end.owner || c.end.tx || c.end.rx || c.end.applied))failures.push('pilot active in control');
  }else{
    if(!owner || a.end.owner!==b.end.owner || a.end.zone!==b.end.zone ||
       !a.end.zone || clients.some(c=>c.changed))failures.push('authority');
    if(!owner || !(owner.end.tx>owner.start.tx) || !(follower.end.rx>follower.start.rx) ||
       !(follower.end.applied>follower.start.applied))failures.push('application');
  }
  if(clients.some(c=>!c.total.tx || !c.total.rx || c.total.opens!==1 || c.total.closes ||
    c.end.invalid || c.bad || c.clockFallback))failures.push('transport or tick');
  if(!coverage.exactTicks || !(coverage.near40.paired+coverage.far40to115.paired))failures.push('no common vehicle ticks');
  return failures;
}

// Count a continuous absence once even if it lasts hundreds of frames.
// Compare the same departure at the same tick, just like pilotCoverage.
// A tick with no counterpart provides no evidence either way.
export function absentTrips(a,b,x,z){
  const byTick=new Map(b.filter(f=>f.tick>0).map(f=>[f.tick,f.v]));
  let active=new Map(), longest=null, periods=0, observations=0;
  const trips=new Set();
  for(const {tick,v} of a){
    const other=byTick.get(tick);
    if(!other)continue;
    const next=new Map();
    for(const [id,car] of Object.entries(v)){
      if(other[id])continue;
      const range=Math.hypot(car[0]-x,car[1]-z);
      if(range>115)continue;
      const key=id+'/'+car[3]+'/'+car[8];
      let run=active.get(key);
      if(!run){
        trips.add(key);
        periods++;
        run={id,model:car[2],route:car[3],departure:car[8],first:tick,observations:0,nearest:range};
      }
      run.nearest=Math.min(range,run.nearest);
      run.spanMs=Math.round((tick-run.first)*100/3);
      run.observations++;
      observations++;
      if(!longest||run.spanMs>longest.spanMs)longest=run;
      next.set(key,run);
    }
    active=next;
  }
  return {trips:trips.size,periods,observations,longest};
}
