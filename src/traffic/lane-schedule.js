import {peerLanes} from './peer-lanes.js';
import { queueOrder } from './queue-order.js';
import { passingLines } from './passing-line.js';
// Loaded road tiles contain fragments of the same global lane schedule.
// Route and departure number identify an actor, never the local slot. The
// camera only chooses which actors to materialise within the traffic budget.
import { marinaBook, readDeparture } from './junction-state.js';
import { streetCoord } from './player-space.js';
import { sharedLaneOffset } from './vendor-lanes.js';

export function mix(x) {
  x=Math.imul(x^(x>>>16),0x7feb352d);
  x=Math.imul(x^(x>>>15),0x846ca68b);
  return (x^(x>>>16))>>>0;
}
export function lanesForTile(tile, data, G) {
  const paths=[];
  if (!data) return paths;
  let p;
  for(let i=0;i<data.length;){
    const n=data[i++];
    // Each fragment includes prior signal phases so late arrivals can
    // recover exactly the same red-light waits from departure time.
    if(n===-100000000){
      const size=data[i++];
      p.lights=data.slice(i,i+size);
      i+=size;
    }else if(n<0){
      const kind=data[i++],gap=data[i++],slots=data[i++],start=data[i++]*10;
      p={id:-n,kind,gap,slots,start,end:start,phase:mix(-n)%gap,legs:[]};
      paths.push(p);
    } else {
      const e=tile.edges[n],ms=data[i++]*10,stop=p.kind>=4?data[i++]*10:0;
      if(!e)return [];
      if(e.sharedOffset===undefined)e.sharedOffset=sharedLaneOffset(e,G);
      p.legs.push({e,start:p.end,ms,stop});
      p.end+=ms+(stop?7000:0);
    }
  }
  return paths;
}
function at(p,t){
  let lo=0,hi=p.legs.length-1;
  while(lo<hi){const m=(lo+hi+1)>>>1;if(t<p.legs[m].start)hi=m-1;else lo=m;}
  return lo;
}
const laneOffset=e=>e.sharedOffset??sharedLaneOffset(e);

// A route can revisit a tile. Match by timetable and node, never load order.
// Links live only for the current set of nearby fragments.
function joinFragments(paths,heads){
  heads.clear();
  for(const p of paths){
    p.sibling=heads.get(p.id);
    heads.set(p.id,p);
  }
  for(const p of paths){
    const end=p.legs[p.legs.length-1].e.b;
    if(end===undefined)continue;
    for(let q=heads.get(p.id);q;q=q.sibling){
      if(q.start!==p.end && !(q.start===0 && p.slots && Math.abs(p.end-p.slots*p.gap)<=p.slots*.5))continue;
      if(q.legs[0].e.a!==end)continue;
      p.next=q;q.prev=p;
      break;
    }
  }
}
function pose(G,p,t,o){
  const i=at(p,t),l=p.legs[i],e=l.e;
  let u=t-l.start;
  const stopped=l.stop>0&&u>=l.stop&&u<l.stop+7000;
  o.dwell=stopped?l.stop+7000-u:0;
  if(l.stop&&u>=l.stop)u-=Math.min(u-l.stop,7000);
  const d=e.len*u/l.ms;
  // Average the road over a fixed distance on BOTH sides, including
  // intervening short edges. Integrate the change of tangent at each
  // corner analytically. No frame history, so a late join sees the same arc.
  const radius=p.kind===2?11:8;
  let x=G.NX[e.a]+e.dx*d,z=G.NZ[e.a]+e.dz*d;
  let off=laneOffset(e),dx=e.dx,dz=e.dz,angle=0;
  if(d<radius || e.len-d<radius){
    for(let step=-1;step<=1;step+=2){
      let dist=step<0?d:e.len-d,route=p,j=i,edge=e;
      while(dist<radius){
        j+=step;
        if(j<0 || j>=route.legs.length){
          route=step<0?route.prev:route.next;
          if(!route)break;
          j=step<0?route.legs.length-1:0;
        }
        const other=route.legs[j].e;
        // In a narrow street keep the centre closer to the junction
        // while still giving the driver time to turn the wheel.
        const span=Math.min(radius,edge.w,other.w);
        const remaining=Math.max(0,span-dist);
        const shift=step*remaining*remaining/(4*span);
        x+=(other.dx-edge.dx)*shift;
        z+=(other.dz-edge.dz)*shift;
        // Smoothstep across the corner. Interpolate the shortest angle
        // rather than normalising opposing headings on a hairpin.
        const r=1-dist/radius,w=r*r*(.75-.25*r);
        const cross=other.dx*edge.dz-other.dz*edge.dx;
        const dot=other.dx*edge.dx+other.dz*edge.dz;
        angle+=w*(cross===0 && dot<0?step*Math.PI:Math.atan2(cross,dot));
        off+=w*(laneOffset(other)-laneOffset(edge));
        edge=other;
        dist+=edge.len;
      }
    }
    if(angle){
      const sn=Math.sin(angle),cs=Math.cos(angle);
      dx=e.dx*cs+e.dz*sn;dz=e.dz*cs-e.dx*sn;
    }
  }
  o.x=x-dz*off;
  o.z=z+dx*off;
  o.dx=dx;o.dz=dz;o.t=d;o.e=e;o.leg=i;o.v=stopped?0:e.len*1000/l.ms;
}
// People driving together should see the same nearest cars regardless of
// camera orbit. Only priority and density use this shared point. Keep culling
// centred on the local camera so the full visible range is unchanged.
export function streetFocus(out,car,peers,x,z,online=false){
  out.x=x;out.z=z;out.shared=false;
  if(online)out.paired=false;
  if((!online && !peers) || (car.x-x)**2+(car.z-z)**2>24**2)return;
  const cx=streetCoord(car.x),cz=streetCoord(car.z);
  let sx=cx,sz=cz,n=1;
  if(peers)for(const p of peers){
    if(!p.shown || p.away)continue;
    const px=streetCoord(p.x),pz=streetCoord(p.z);
    if(!((px-cx)**2+(pz-cz)**2<=24**2))continue;
    sx+=px;sz+=pz;n++;
  }
  if(online)out.paired=n>1;
  if(n>1 || online){
    out.x=Math.round(sx/n/4)*4;
    out.z=Math.round(sz/n/4)*4;
    out.shared=true;
  }
}
// Keep sort results small integers even for a fractional distance or a
// full 32-bit ID, so the browser needn't box a float for every comparison.
const compare=(a,b)=>a.priority<b.priority?-1:a.priority>b.priority?1:a.id<b.id?-1:a.id>b.id?1:0;
// A lane change is a short curve measured along the road. Turning the
// wheels while stationary cannot move the body. Heading follows the same
// tangent as the lateral displacement, including on the return to centre.
export function steerOffset(v, distance, dt) {
  const shift=v.swerve || 0, error=(v.desiredOffset || 0)-shift;
  if (!distance || !dt) return v.steerSlope || 0;
  const limit=Math.min(.36,3*dt/distance);
  const aim=Math.max(-limit,Math.min(limit,error/Math.max(1.25,distance)));
  const slope=v.steerSlope || 0, turn=Math.min(1.35*dt,.18*distance);
  const next=slope+Math.max(-turn,Math.min(turn,aim-slope));
  v.swerve=shift+distance*(slope+next)*.5;
  v.steerSlope=next;
  if(Math.abs(error)<.002 && Math.abs(next)<.002) {
    v.swerve=v.desiredOffset || 0;
    v.steerSlope=0;
  }
  return v.steerSlope;
}

// At a red light, departures have different arrival times but the same
// next green. Give each one a slot behind its predecessor, even after it
// clears the junction. The table uses wall time only, so a new player
// inherits the queue without needing the history of any other phone.
function releases(p,newest,lights=p.lights) {
  const {gap,phase}=p,n=lights.length>>>2;
  // A signal holds at most 30 seconds. Replay only predecessors that
  // could still be in the queue, plus a cycle before the oldest slot.
  const rows=2+Math.ceil((p.end-p.start+n*30000)/gap);
  const warm=2+Math.ceil((n*30000+50000)/gap);
  const headway=Math.min(p.kind>=4?2200:1000,Math.floor(gap*.30));
  if(!p.releases || p.releases.length<rows*n*2){
    p.releases=new Int32Array(rows*n*2);
    p.lastGreen=new Float64Array(n);
  }
  const table=p.releases,last=p.lastGreen;
  last.fill(-Infinity);
  for(let row=rows+warm-1;row>=0;row--){
    const departure=(newest-row)*gap-phase;
    let delay=0;
    for(let j=0;j<n;j++){
      const i=j*4,line=lights[i]*10,cycle=lights[i+2]*10,green=lights[i+3]*10;
      const arrival=departure+line+delay;
      let free=Math.max(arrival,last[j]+headway);
      let u=(free+lights[i+1]*10)%cycle;
      if(u<0)u+=cycle;
      if(u>=green){free+=cycle-u;u=0;}
      last[j]=free;
      delay=free-departure-line;
      if(row<rows){
        const r=2*(row*n+j);
        table[r]=delay;
        table[r+1]=free===arrival?-1:Math.max(0,line-u);
      }
    }
  }
  p.newest=newest;
  return table;
}

export function laneSchedule(G,spawn,react,busStop,visible,entryGap,parking) {
  // The way past the parked cars (passing-line.js). Without it every car keeps to its lane.
  const line=parking && passingLines(G,pose,parking.near,parking.pending), beside={off:0,slope:0};
  const heads=new Map(),away=new Map(),active=new Map(),paths=[],pool=[],list=[],scratch={};
  let loaded=false, stamp=-1, cx=NaN, cz=NaN, previous=0;
  // Keep at most one incoming snapshot while the tile is loading.
  // Apply only on a simulation step, before the first local admission.
  // Local diagnostics only. Count a placement when it actually clears
  // admission, independently of the number of candidates received.
  const diagnostics={rechecks:0,recovered:0,groups:0,constraints:0,deferred:0,rows:0,matched:0,missing:0,away:0,wrongTrip:0,outOfRange:0,
    different:0,small:0,waiting:0,rejected:0,aligned:0,offscreen:0,seeded:0,invalid:0};
  const deviations=new WeakMap(),repairs=new Map();
  const orders=queueOrder(active,diagnostics);
  let clocks=null;
  const junction={book:null,tick:0,pending:null,stats:diagnostics,deviations,observe,
    invalidate(){orders.clear();repairs.clear();clocks=null;junction.pending=null;}};
  // Outside the compact zone reconstruct the same metre order from the
  // validated individual clocks in one packet. Never join two senders,
  // separate observations or opposite sides of a fragment seam.
  function observe(v,low,rate,now,age,p,valid,packet){
    const path=v.path,period=path.slots*path.gap;
    let delta=low+655360*Math.round((v.sampleTime-low)/655360)-v.sampleTime;
    if(period)delta-=period*Math.round(delta/period);
    const sample=v.sampleTime+delta;
    if(sample<path.start || sample>=path.end || Math.abs(delta)>32000)return;
    if(clocks?.packet!==packet)clocks={at:now-age,valid,owner:p.handle,packet,rows:[]};
    if(clocks.rows.length>=4 || clocks.rows.some(r=>r.id===v.streetId))return;
    pose(G,path,sample,scratch);
    clocks.rows.push({id:v.streetId,p:path,departureMs:v.departureMs,
      rate,edge:scratch.e,metres:scratch.t});
  }
  function prepare(x,z){
    junction.book=null;
    for(const p of paths)p.next=p.prev=p.sibling=null;
    loaded=false;paths.length=0;stamp=G.version;cx=x;cz=z;
    for(const tile of G.tiles.values()){
      if(!tile.done||tile.x0>x+260||tile.x0<x-760||tile.z0>z+260||tile.z0<z-760)continue;
      const routes=tile.lanes ||= lanesForTile(tile,tile.src?.data?.sharedLanes,G);
      if(tile.x0===500 && tile.z0===-500)junction.book=tile.marinaBook??=marinaBook(routes,mix);
      if(routes.length)loaded=true;
      // Skip departures whose entire fragment is out of reach. Allow
      // 215 m visibility, 30 m per axis before refresh and 3 m lane offset.
      for(const p of routes){
        if(p.minX===undefined){
          let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
          for(const {e} of p.legs){
            const ax=G.NX[e.a],az=G.NZ[e.a],bx=ax+e.len*e.dx,bz=az+e.len*e.dz;
            x0=Math.min(x0,ax,bx);x1=Math.max(x1,ax,bx);
            z0=Math.min(z0,az,bz);z1=Math.max(z1,az,bz);
          }
          p.minX=x0-248;p.maxX=x1+248;p.minZ=z0-248;p.maxZ=z1+248;
        }
        if(x>=p.minX&&x<=p.maxX&&z>=p.minZ&&z<=p.maxZ)paths.push(p);
      }
    }
    // Network fetch order is not a right of way. Even under budget,
    // admission must see earlier departures in the same order.
    paths.sort((a,b)=>a.id-b.id || a.start-b.start);
    joinFragments(paths,heads);
    // A red light just beyond the seam can stop the tail of its queue
    // on this fragment. Include the next green in both fragments' clocks.
    for(const p of paths){
      let lights=p.lights;
      for(let q=p.next;q && q.start>=p.end && q.start<p.end+20000;q=q.next){
        if(q.lights && q.lights.length>(lights?.length||0) &&
            q.lights[lights?.length||0]*10<p.end+20000)lights=q.lights;
      }
      if(p.crossingLights!==lights){p.crossingLights=lights;p.newest=undefined;}
    }
  }
  function place(v,p,pos,t,speed,dt,now) {
    const e=pos.e;
    v.path=p;v.finishing=!p.slots&&p.end-t<250;
    v.freeSpeed=pos.v;v.sampleTime=t;
    v.inLane=true;v.age+=dt;
    v.metres=(v.metres||0)+speed*dt;
    let slope=0;
    // v.swerve is all of the shift: the line past the parked cars (v.base) and what the driver adds to it.
    if(line)v.swerve=(v.swerve||0)-(v.base||0);
    // A peer applies the resolved lateral offset before placement. Its
    // steering curve is already settled, including on a parked-car detour.
    if (v.desiredOffset!==undefined && (v.desiredOffset!==v.swerve || v.steerSlope)) {
      const distance=Math.min(speed*dt*1.3,Math.hypot(pos.x-v.laneX,pos.z-v.laneZ));
      slope=steerOffset(v,distance,dt);
    }
    if(line){
      line.here(p,pos,v.ty,beside);
      v.base=beside.off;v.swerve+=v.base;slope+=beside.slope;
      v.steer=slope;
    }
    v.laneX=pos.x;v.laneZ=pos.z;v.laneDx=pos.dx;v.laneDz=pos.dz;
    v.x=pos.x-pos.dz*(v.swerve||0);v.z=pos.z+pos.dx*(v.swerve||0);v.h=Math.atan2(pos.dx-pos.dz*slope,pos.dz+pos.dx*slope);v.v=speed*(v.parkingHold ? 1 : v.pace??1);
    v.t=pos.t;v.route[0]=e;v.leg=pos.leg;
    const arrived=!v.dwell&&pos.dwell>0;
    v.dwell=pos.dwell/1000;
    if(arrived&&busStop)busStop(v,now+pos.dwell-7000);
  }

  // Reconstruct a missed departure from the same loaded timetable. Only
  // ordinary cars can rejoin. Validate the complete scheduled ID, including
  // loop slot, before reserving a place in the next admission pass. Never
  // infer a route from a peer position or keep a streamed tile alive.
  const arrivals=new Map();
  function seedQueue(id,low,rate,now,age,peer){
    if(!entryGap || active.has(id) || away.has(id) || arrivals.size>=12 ||
       !(rate>=0 && rate<=1.25) || !Number.isFinite(low+now+age))return false;
    for(const p of paths){
      if(p.kind<0 || p.kind>=4 || !(p.gap>0))continue;
      const t=low+655360*Math.ceil((p.start-low)/655360)+age*rate;
      if(t<p.start || t>=p.end)continue;
      const k=Math.floor((now+p.phase-t+200)/p.gap);
      // Bounded search even on tightly spaced routes. Account for signal
      // delays as well as the most recent minute of physical queueing.
      const tail=k-Math.min(48,Math.ceil((60000+(p.crossingLights?.length||0)*7500)/p.gap));
      for(let j=k;j>=tail;j--){
        if(mix(Math.imul(p.id,0x9e3779b1)+(p.slots?j%p.slots:j))!==id)continue;
        pose(G,p,t,scratch);
        if(!((scratch.x-peer.x)**2+(scratch.z-peer.z)**2<=125**2))return false;
        arrivals.set(id,{p,t,rate,now,departureMs:j*p.gap-p.phase});
        return true;
      }
    }
    return false;
  }

  // A matching clock can still split on the next frame. Ease off briefly
  // on a lone zero-rate reading. A rolling release cancels it immediately.
  function tentativeStop(v,owner,now){
    if(!(v.v>.5) || v.driverOut || v.pinT>0 || v.fly || v.dead || v.down ||
       v.grinder || v.stranded || !v.inLane)return false;
    const h=v.parkingHold??={since:now,speed:v.v};
    if(h.brakeOwner===owner && h.brakeAt>now-1200 && now-h.brakeAt>=100)return false;
    h.brakeOwner=owner;h.brakeAt=now;
    h.anchor=v.sampleTime;h.rate=0;h.at=now;h.until=now+250;
    return true;
  }
  function applySnapshot(now){
    const a=junction.pending,book=junction.book;
    if(!a)return;
    const age=now-a.at;
    if(age>1200 || !a.valid()){junction.pending=null;diagnostics.invalid++;return;}
    if(!book || age<0 || !entryGap)return;
    junction.pending=null;
    if(a.tag!==book.tag){diagnostics.invalid++;return;}
    const rows=[];
    for(const word of a.words){
      const r=readDeparture(book,word,a.at,mix);
      if(!r || rows.some(o=>o.id===r.id)){diagnostics.invalid++;return;}
      pose(G,r.p,r.t,scratch);
      if(!((scratch.x-a.x)**2+(scratch.z-a.z)**2<=130**2)){diagnostics.invalid++;return;}
      r.edge=scratch.e;r.metres=scratch.t;
      rows.push(r);
    }
    orders.accept(rows,a);
    // Arrival rank is the leader's front-to-back order. Re-run every
    // physical clearance check. Never replace an impact or a stolen car.
    for(let j=0;j<rows.length;j++){
      const r=rows[j],v=active.get(r.id);
      repairs.delete(r.id);
      diagnostics.rows++;
      if(away.has(r.id)){diagnostics.away++;continue;}
      if(!v){
        diagnostics.missing++;
        if(arrivals.size<12 && r.t+age*r.rate<r.p.end && paths.includes(r.p)){
          arrivals.set(r.id,{...r,now:a.at,rank:j,valid:a.valid});
          a.stats.junctionSeeds++;
        }
        continue;
      }
      if(v.path?.id!==r.p.id || !(Math.abs(v.departureMs-r.departureMs)<=1)){
        diagnostics.wrongTrip++;continue;
      }
      if((v.x-a.x)**2+(v.z-a.z)**2>145**2){diagnostics.outOfRange++;continue;}
      // A single frame at zero speed may just be the first tick of a
      // restart. Don't turn that into a multi-second stop or feed tiny
      // quantisation errors back through otherwise identical queues.
      const delta=r.t+age*r.rate-v.sampleTime;
      const distanceMm=Math.abs(delta)*v.freeSpeed;
      // A rolling owner supersedes stale brake targets even when the
      // remaining gap is too small to justify another adjustment.
      if(r.rate>0 && v.parkingHold && distanceMm<3000){
        v.parkingHold.stopUntil=0;
        v.parkingHold.until=0;
        v.parkingHold.brakeOwner=undefined;
      }
      if(distanceMm<1250){
        if(!r.rate && v.v>.5 && !tentativeStop(v,a.owner,now) &&
           alignQueue(v,r.t,0,now,age,a) && v.parkingHold?.stopUntil>now+350)
          v.parkingHold.stopUntil=now+350;
        diagnostics.matched++;
        deviations.delete(v);
        continue;
      }
      diagnostics.different++;
      const prior=deviations.get(v);
      deviations.set(v,{at:a.at,id:r.id,owner:a.owner,delta});
      if(distanceMm<3000){diagnostics.small++;continue;}
      // A parked owner sends at most once per ten seconds and may never
      // select the same departure twice. An unseen correction can safely
      // use the first sample if BOTH ends are invisible and the berth
      // is clear. In view, allow only a gradual response to a large gap.
      // Smaller discrepancies at a restart still need confirmation.
      const confirmed=prior && prior.id===r.id && prior.owner===a.owner &&
        prior.delta*delta>0 && a.at-prior.at<=11000;
      const requireHidden=!confirmed && distanceMm<8000;
      const before=v.sampleTime;
      const result=alignQueue(v,r.t,r.rate,now,age,a,requireHidden);
      if(result===null){diagnostics.waiting++;continue;}
      if(!result){diagnostics.rejected++;continue;}
      if(v.sampleTime!==before){
        diagnostics.offscreen++;
        deviations.delete(v);
      }
      if(v.parkingHold?.stopUntil>now+350)v.parkingHold.stopUntil=now+350;
      // Re-evaluate after one moving update interval. A low speed
      // sampled during a restart goes stale much faster than a pose.
      if(v.parkingHold?.until>now+800 && (distanceMm<8000 || r.rate<.9))
        v.parkingHold.until=now+800;
      diagnostics.aligned++;
      a.stats.junctionAligned++;
    }
    a.stats.junctionRx++;
  }

  // A parked sender can be silent for ten seconds. Bound a single hint
  // independently of the longer retention timer so losing a release
  // cannot pin an otherwise clear junction for that whole interval.
  function stoppedUntil(rate,now){return rate===0 ? now+4200 : 0;}

  // An occupied berth or a visible endpoint can clear between two poses.
  // Recheck only recent owner readings. Never project through a turn, an
  // intervening signal, a trip change or a stop that has already restarted.
  function retryRepairs(now){
    let budget=2;
    for(const h of repairs.values()){
      if(now<h.next)continue;
      const {v,p,id,rate,valid}=h,age=now-h.at;
      const sample=h.sample+age*rate;
      if(age<0 || age>=1200 || active.get(id)!==v || v.path!==p ||
         v.departureMs!==h.departure || h.edge.dead || sample>=p.end ||
         !v.inLane || v.driverOut || v.dead || v.fly || v.down || v.pinT>0 ||
         v.stranded || v.grinder || !valid() ||
         (v.x-h.x)**2+(v.z-h.z)**2>145**2){
        repairs.delete(id);
        continue;
      }
      diagnostics.rechecks++;
      h.next=now+150;
      const delta=sample-v.sampleTime;
      pose(G,p,sample,scratch);
      if(delta*h.delta<=0 || Math.abs(delta)*v.freeSpeed<3000 ||
         scratch.e!==h.edge || (scratch.x-h.x)**2+(scratch.z-h.z)**2>130**2){
        repairs.delete(id);
      }else if(reseat(v,p,sample,rate,now)){
        repairs.delete(id);
        deviations.delete(v);
        diagnostics.recovered++;
        // A delayed reading should not extend a stationary reservation.
        if(!rate)v.parkingHold.stopUntil=h.at+h.stopMs;
      }
      if(!--budget)break;
    }
  }

  function reseat(v,p,sample,rate,now){
    if(visible(v) || visible(scratch))return false;
    scratch.path=p;scratch.sampleTime=sample;
    scratch.departureMs=epoch(p,v.sampleTime,sample,v.departureMs);
    if(entryGap(v.streetId,p.kind,scratch))return false;
    v.swerve=scratch.berth||0;v.base=scratch.base||0;v.steerSlope=0;
    v.parkingGap=0;v.lag=0;
    v.parkingHold={since:now,speed:rate*scratch.v,awaitingGap:rate>0,sharedUntil:now+7000,stopUntil:stoppedUntil(rate,now)};
    v.departureMs=scratch.departureMs;
    place(v,p,scratch,sample,v.parkingHold.speed,0,now);
    return true;
  }

  // A timing record cannot change a route, a driver or a collision.
  // Translate its clock across tile seams, including a loop wrap.
  function alignQueue(v,low,rate,now,age,peer,requireHidden=false,lease){
    let p=v.path;
    if(!p || !v.inLane || !Number.isFinite(v.sampleTime) || v.driverOut || v.fly || v.dead ||
       v.down || v.pinT>0 || v.stranded || v.grinder || p.kind<0 || p.kind>=4)return false;
    const period=p.slots*p.gap;
    const t=low+655360*Math.round((v.sampleTime-low)/655360)+age*rate;
    let delta=t-v.sampleTime;
    if(period)delta-=period*Math.round(delta/period);
    if(!Number.isFinite(delta) || Math.abs(delta)>32000 || !(rate>=0 && rate<=1.25))return false;
    // A zero-rate packet at our own clock is a stop, even when its
    // position looks like jitter. Validate the sender's proximity first.
    const nearStop=rate===0 && v.freeSpeed>0 && delta>=-350 && delta*v.freeSpeed<=12000;
    if(lease){
      repairs.delete(v.streetId);
      if(rate && v.parkingHold)v.parkingHold.brakeOwner=undefined;
      if(Math.abs(delta)*v.freeSpeed<1250)deviations.delete(v);
    }
    if(Math.abs(delta)<90 && rate!==0){
      if(requireHidden)return null;
      if(v.parkingHold){
        const h=v.parkingHold;
        h.until=0;h.sharedUntil=now+7000;
        h.stopUntil=h.speed===0?stoppedUntil(rate,now):0;
      }
      return true;
    }
    let sample=v.sampleTime+delta;
    for(let i=0;i<6 && (sample<p.start || sample>=p.end);i++){
      const prev=sample<p.start,next=prev?p.prev:p.next;
      if(!next || next.legs[0].e.dead)return false;
      sample+=prev?next.end-p.start:next.start-p.end;
      p=next;
    }
    if(sample<p.start || sample>=p.end)return false;
    pose(G,p,sample,scratch);
    if(!((scratch.x-peer.x)**2+(scratch.z-peer.z)**2<=130**2))return false;
    const distanceMm=Math.abs(delta)*v.freeSpeed;
    if(lease && !rate && distanceMm<1250 && tentativeStop(v,peer.handle,now))return true;
    if(lease && distanceMm>=3000)
      deviations.set(v,{id:v.streetId,owner:peer.handle,at:now-age,delta});
    // Keep a pending recovery only after full validation and recheck
    // the election before any delayed move. Bound storage to two packets.
    if(distanceMm>1800 && visible && entryGap){
      if(reseat(v,p,sample,rate,now)){
        deviations.delete(v);
        return true;
      }
      const valid=lease || peer.valid;
      if(valid && p===v.path && distanceMm>=3000){
        if(repairs.size>=14)repairs.delete(repairs.keys().next().value);
        repairs.set(v.streetId,{v,id:v.streetId,p,edge:scratch.e,departure:v.departureMs,
          at:now-age,next:now+150,sample:sample-age*rate,rate,delta,
          valid,x:peer.x,z:peer.z,stopMs:lease?4200:350});
      }
    }
    if(requireHidden)return null;
    // Brake towards a matching stopped departure without moving it
    // backwards. Never extend the local physical clearance to reach it.
    if(nearStop){
      const h=v.parkingHold??={since:now,speed:v.v};
      h.sharedUntil=now+7000;
      h.until=0;
      h.stopAt=v.sampleTime+(h.speed===0 && delta<90?0:Math.max(0,delta));
      h.stopUntil=stoppedUntil(rate,now);
      return true;
    }
    // A late join can put the follower on the free timetable while
    // the leader still has a physical queue. In sight, a rolling car
    // can close that gap by easing off. Never reverse, stop solely on
    // a hint or speed up a car waiting for a local signal.
    if(!v.parkingHold){
      if(delta>=-175 || !(v.v>0))return false;
      v.parkingHold={since:now,speed:v.v};
    }
    const h=v.parkingHold;
    h.sharedUntil=now+7000;
    // If both copies have already stopped and we are further down
    // the road, wait for the queue to move instead of widening the gap.
    h.stopAt=undefined;
    h.stopUntil=delta<=0 && h.speed===0 ? stoppedUntil(rate,now) : 0;
    h.anchor=v.sampleTime+delta;
    h.rate=rate;
    h.at=now;
    h.until=now+2200;
    return true;
  }

  // A physically blocked lane cannot repay the normal 1.25 m of time
  // debt while the obstruction remains. Keep that departure on its own
  // fragment clock. Its place in the fleet and its id remain reserved.
  function blocked(v,id,x,z,now,dt,paired) {
    let p=v.path;
    if (!p || v.dead || v.fly || v.stranded || v.down || v.pinT>0) {
      v.parkingHold=null;
      v.parkingGap=Infinity;
      return false;
    }
    // Remain on the absolute clock until the braking envelope is reached.
    const speed=v.freeSpeed, gap=Math.min(v.parkingGap??Infinity,v.ownerGap??Infinity);
    if (!v.driverOut && !v.parkingHold && (!speed || gap>speed*speed/12+.1*speed)) return false;
    const state=v.parkingHold ??= {since:now,speed:v.v};
    const dist=(v.x-x)**2+(v.z-z)**2;
    // Looking away used to delete a delayed departure on just one
    // client, reserving its id for up to 24 seconds. Keep nearby queues
    // in both simulations, within the existing fleet limit. Outside
    // the shared neighbourhood the normal off-camera cleanup applies.
    if (v.route[0].dead || dist>215**2 ||
        (!v.driverOut && dist>(paired?145**2:45**2) && !(state.sharedUntil>now) && now-state.since>3000 && visible && !visible(v))) {
      retire(id,now+Math.min(24000,p.end-v.sampleTime),true);
      v.finishing=false;
      return false;
    }
    // Hold the exact pose, including partial turns, while a driver is out.
    if (v.driverOut) {
      state.speed=v.v=v.parkingGap=0;
      v.inLane=true;
      return true;
    }
    // After offscreen placement the zero gap means "not sampled yet".
    // Hold the new position until the next 10 Hz clearance check without
    // turning a rolling snapshot into a restart from rest.
    if(state.awaitingGap){
      if(gap===0 && now-state.since<=100){v.inLane=true;return true;}
      state.awaitingGap=false;
    }
    const stopGap=state.stopUntil>now && state.stopAt!=null ?
      Math.max(0,(state.stopAt-v.sampleTime)*speed*.001) : Infinity;
    if(state.stopUntil>now && state.speed===0 && (stopGap===Infinity || stopGap<1e-7)){
      v.inLane=true;
      v.v=0;
      return true;
    }
    // Backing up to get out past something it stopped too close to (traffic.js). It moves on the clock, so it stays on its line.
    if(v.backFor>0 && speed>0 && state.speed===0 && v.v===0){
      const metres=Math.min(v.backFor,v.backRoom,1.2*dt,(v.sampleTime-p.start)*.001*speed);
      if(metres>0){
        v.backFor-=metres;v.backRoom-=metres;v.parkingGap=0;
        const t=v.sampleTime-metres/speed*1000;
        pose(G,p,t,scratch);
        place(v,p,scratch,t,0,dt,now);
        v.metres-=metres;
        return true;
      }
    }
    // Integrate the stopping envelope in metres. A frame crossing the
    // bumper snaps to zero clearance, never to the far side of the car.
    let pace=1;
    if (speed>0) {
      // Repay a short yielding delay gradually. A parked obstruction,
      // red light or a dwell always takes priority over catching up.
      // A car visible twenty metres ahead need not prevent recovery
      // if we can still brake fully after one 100 ms reaction interval.
      const safe=gap===Infinity?Infinity:Math.sqrt(12*Math.max(0,gap)+.36)-.6;
      const extra=Math.min(speed*.22,Math.max(0,state.debt||0)*speed*.003,Math.max(0,safe-speed));
      let target=speed+extra;
      if(state.until>now){
        // A visible departure only catches up by driving. A red light,
        // parked car, player or pedestrian always wins over the hint.
        const error=state.anchor+((now-state.at)*state.rate)-v.sampleTime;
        // If the other car has already stopped behind us, ease off
        // for the short hint window while keeping the lane moving.
        const desired=speed*Math.max(.55,state.rate+error*.0015);
        // Extra speed above the timetable needs room for the next
        // reaction interval too. Ordinary braking uses clearance below.
        target=Math.min(Math.max(speed,safe),speed*1.22,Math.max(0,desired,state.speed-9*dt));
      }
      // Integrate the acceleration ramp up to the target, including
      // the partial final step. Using the final speed for the full
      // interval made slower phones consistently win a restart.
      const accel=Math.min(dt,Math.max(0,target-state.speed)*.25);
      const terminal=Math.min(target,state.speed+4*accel);
      const advance=dt*terminal-2*accel*accel;
      const clearance=Math.min(gap,stopGap);
      // Two updates can share a moment (the player has just been moved): no time, no metres. 0 times a clear road is not a number.
      const step=!(dt>0) || clearance<1e-7 ? 0 : Math.min(clearance,advance,dt*Math.sqrt(12*clearance));
      pace=dt>0 ? step/(dt*speed) : 0;
      // A short owner reservation expires independently of physical clearance.
      v.parkingGap=(v.parkingGap??Infinity)-step;
      if (dt>0) state.speed=step===advance ? terminal : step/dt;
    }
    let t=v.sampleTime+dt*1000*pace;
    // A queue that straddles two loaded tiles keeps its departure and
    // accumulated delay when the leader finally moves on.
    if (t>=p.end && p.next && !p.next.legs[0].e.dead) {
      if(state.stopUntil>now && state.stopAt!=null)state.stopAt+=p.next.start-p.end;
      if(state.until>now)state.anchor+=p.next.start-p.end;
      if(p.next.start<p.end)v.departureMs+=p.slots*p.gap;
      t=p.next.start+t-p.end;
      p=p.next;
    }
    if (t>=p.end) {
      // The visible end-of-fragment handover in traffic.cull takes over.
      v.finishing=true;
      reserveExit(v,now);
      return false;
    }
    pose(G,p,t,scratch);
    place(v,p,scratch,t,scratch.v*pace,dt,now);
    return true;
  }

  // A freshly selected departure can land in a stationary queue. Try
  // earlier positions on its own route before creating a body. If the
  // first loaded edge is full, retry at the same point, not through it.
  const waiting=new Map(),entry={};
  // A junction needs the timetable epoch rather than time since first
  // appearance. A continuous fragment seam keeps it. Crossing the end
  // of a repeating route in either direction changes it by one lap.
  function epoch(p,from,to,departureMs){
    if(!p.slots)return departureMs;
    const lap=p.slots*p.gap;
    return departureMs+Math.round((from-to)/lap)*lap;
  }
  function admit(c,now){
    const wait=waiting.size && waiting.get(c.id);
    if(wait && wait.next>now)return false;
    let p=c.p,t=c.t,pos=c.pose,departureMs=c.departureMs;
    if(wait && !wait.path.legs[0].e.dead && wait.path.id===p.id){
      p=wait.path;t=wait.t;departureMs=wait.departureMs;pos=scratch;pose(G,p,t,pos);
    }
    for(let i=0;i<8;i++){
      pos.path=p;pos.sampleTime=t;pos.departureMs=departureMs;
      const back=entryGap(c.id,p.kind,pos);
      // Pending scenery is not a physical queue. Retry the live clock
      // when the tile is ready without retaining a stale arrival.
      if(back===Infinity){if(wait)waiting.delete(c.id);return false;}
      if(!(back>0)){
        if(wait)waiting.delete(c.id);
        entry.p=p;entry.t=t;entry.pos=pos;entry.delayed=!!wait || i>0;
        return true;
      }
      if(!pos.v || pos.dwell)break;
      const earlier=t-1000*(back+.3)/pos.v;
      if(earlier<p.start){
        if(!p.prev || p.prev.legs.at(-1).e.dead)break;
        if(p.prev.end>p.start)departureMs-=p.slots*p.gap;
        t=p.prev.end-(p.start-earlier);p=p.prev;
        if(t<p.start)break;
      }else t=earlier;
      pos=scratch;pose(G,p,t,pos);
    }
    if(wait){wait.next=now+240;wait.seen=now;}
    else waiting.set(c.id,{path:c.p,t:c.t,departureMs:c.departureMs,next:now+240,seen:now});
    return false;
  }

  const peers=peerLanes(G,heads,mix,pose,place,spawn,active,away,line && ((p,pos,id)=>line.here(p,pos,parking.type(id,p.kind),beside).off),visible,v=>close(v),at=>(at.x-nearX)**2+(at.z-nearZ)**2>125*125,
    (id,p,t,rate,departureMs,now)=>{const a=theirs.get(id);if(a){a.p=p;a.t=t;a.rate=rate;a.departureMs=departureMs;a.now=now;}else theirs.set(id,{p,t,rate,departureMs,now});});
  // Trips that another player has in our part of the street and we don't: where they are for that player.
  const theirs=new Map();
  let nearX=0,nearZ=0;
  // In view and near enough for the player to see it go.
  const close=v=>(v.x-nearX)**2+(v.z-nearZ)**2<60*60 && !!visible?.(v);
  // Nothing turns up out of nothing in front of the player: neither where a route begins in the middle of a street, nor a trip
  // that was left out nearby because the fleet was full. It stays out until nobody here is looking at it, or it is a long way off.
  const unborn=new Map();
  let filledAt=0;   // just arrived, by loading or by a jump: the street fills up whoever is looking
  function appears(c,now){
    if(!visible || c.p.kind===-3 || now<filledAt)return false;
    const missed=unborn.get(c.id)===c.departureMs, d2=(c.pose.x-nearX)**2+(c.pose.z-nearZ)**2;
    if(!missed && d2>60*60 && !(c.t-c.p.start<1500 && c.p.prev?.end!==c.p.start))return false;
    if(d2<125*125 && visible(c.pose)){
      if(!missed){if(unborn.size>200)unborn.clear();unborn.set(c.id,c.departureMs);}
      return true;
    }
    if(missed)unborn.delete(c.id);
    return false;
  }
  function update(x,z,now,limit,focusX=x,focusZ=z,paired=false,capacity=limit,room=capacity){
    // Opposite cameras must not select different boundary departures
    // that subsequently change who enters the junction first.
    if(paired){x=focusX;z=focusZ;}
    if(!loaded || (focusX-nearX)**2+(focusZ-nearZ)**2>30*30)filledAt=now+4000;
    nearX=focusX;nearZ=focusZ;
    if(stamp!==G.version||Math.abs(x-cx)>30||Math.abs(z-cz)>30)prepare(x,z);
    const dt=Math.min(.1,Math.max(0,now-previous)/1000);previous=now;
    if(away.size)for(const slot of away.values())if(!slot.pending && slot.until<=now)away.delete(slot.id);
    if(waiting.size)for(const id of waiting.keys())if(now-waiting.get(id).seen>1500)waiting.delete(id);
    junction.tick=Math.round(now*3/100);
    if(clocks){
      if(clocks.valid() && now-clocks.at<1200){
        clocks.rows.sort((a,b)=>a.edge.a-b.edge.a || a.edge.b-b.edge.b ||
          b.metres-a.metres || a.id-b.id);
        orders.accept(clocks.rows,clocks);
      }
      clocks=null;
    }
    if(junction.pending)applySnapshot(now);
    if(repairs.size)retryRepairs(now);
    if(orders.size)orders.step(now);
    let used=peers.any() ? peers.follow(now,dt,room) : 0;
    const followed=used, following=followed>0;
    let seenLeft=0;
    for(const v of active.values()) {
      if(following && v.peerTick===now)continue;
      v.inLane=false;
      // The other phone does not have this one. In view it drives on by itself rather than vanish or jump to its timetable,
      // but not for ever: in a queue it stood for a minute, and pushed back the ones that both phones have.
      if(following && !peers.local(v) && v.metAt!==now && peers.covers(v,v.path?.kind,v.departureMs)){
        if(!(now-v.aloneSeen<500))v.aloneAt=now;
        v.aloneSeen=now;
        if(!visible?.(v))continue;
        if(now-v.aloneAt>((v.x-focusX)**2+(v.z-focusZ)**2>50*50 ? 4000 : 12000)){v.aloneAt=-1;continue;}   // (-1: the timetable doesn't bring it back either)
      }
      if ((v.driverOut || v.parkingHold || v.parkingGap<Infinity || v.ownerGap!=null) && blocked(v,v.streetId,x,z,now,dt,paired)) used++;
      if(v.ownerGap!=null)v.ownerGap=undefined;
      // One in plain view keeps its place when the street fills up behind it. It is there already, so this adds none.
      if(!v.inLane && !v.dead && close(v)){v.seenAt=now;seenLeft++;}
    }
    const count=paths.length;
    let matches=0;
    if(theirs.size)for(const [id,a] of theirs){
      if(now-a.now>1200 || now<a.now || active.has(id) || a.p.legs[0].e.dead){theirs.delete(id);continue;}
      if(away.has(id) || arrivals.has(id))continue;
      const t=a.t+(now-a.now)*a.rate;
      if(t>=a.p.end)continue;
      const c=pool[matches] ||= {pose:{}};
      pose(G,a.p,t,c.pose);
      c.id=id;c.held=false;c.p=a.p;c.t=t;c.departureMs=a.departureMs;c.priority=(c.pose.x-focusX)**2+(c.pose.z-focusZ)**2;
      if(c.priority<215**2)list[matches++]=c;
    }
    // Skip the scheduled duplicate below. A new car still has to fit
    // inside both the local density budget and the existing collision grid.
    if(arrivals.size)for(const [id,a] of arrivals){
      const p=a.p,t=a.t+(now-a.now)*a.rate;
      if((a.valid && !a.valid()) || active.has(id) || away.has(id) || now-a.now>1200 || now<a.now ||
         t>=p.end || p.legs[0].e.dead || !paths.includes(p)){
        arrivals.delete(id);
        continue;
      }
      const c=pool[matches] ||= {pose:{}};
      pose(G,p,t,c.pose);
      const r=(c.pose.x-focusX)**2+(c.pose.z-focusZ)**2;
      if(r>155**2){arrivals.delete(id);continue;}
      c.id=id;c.held=false;c.p=p;c.t=t;c.priority=a.rank===undefined?r:a.rank-8;c.departureMs=a.departureMs;
      list[matches++]=c;
    }
    for(let i=0;i<count;i++){
      const p=paths[i],clock=now+p.phase;
      let k=Math.floor((clock-p.start)/p.gap);
      const lights=p.crossingLights;
      const end=p.end+(lights?lights.length*7500:0);
      const table=lights && (p.newest===k?p.releases:releases(p,k,lights));
      for(let elapsed=clock-k*p.gap;elapsed<end;elapsed+=p.gap,k--){
        let t=elapsed,held=false;
        if(lights){
          const start=(p.newest-k)*(lights.length>>1);
          for(let j=start,jEnd=j+(lights.length>>1);j<jEnd;j+=2){
            const stop=table[j+1];
            if(stop<0)continue;
            if(t<stop)break;
            t=elapsed-table[j];
            if(t<=stop){t=stop;held=true;break;}
          }
          if(t<p.start||t>=p.end)continue;
        }
        const c=pool[matches] ||= {pose:{}};
        const pos=c.pose;
        pose(G,p,t,pos);
        if((pos.x-x)**2+(pos.z-z)**2>215*215)continue;
        const id=mix(Math.imul(p.id,0x9e3779b1)+(p.slots?k%p.slots:k));
        if((away.size && away.has(id)) || (arrivals.size && arrivals.has(id)) || (theirs.size && theirs.has(id)))continue;
        c.id=id;c.held=held;c.p=p;c.t=t;c.departureMs=k*p.gap-p.phase;c.priority=p.kind<0?0:(pos.x-focusX)**2+(pos.z-focusZ)**2;
        list[matches++]=c;
      }
    }
    if(matches!==list.length)list.length=matches;
    // One extra held car can put only one player over budget. The
    // same crossing must still get the same admission order on both.
    if(paired || matches+used>limit)list.sort(compare);
    // An extra physical hold or a change in distance rank used to drop
    // a moving vehicle for one frame. Re-admission could put it several
    // metres back, across a different lane. Keep the same first choices
    // even if a delayed car already occupies a slot, then protect nearby
    // incumbents. Both share a small reserve inside the fleet ceiling.
    const keepLimit=paired ? Math.min(capacity,limit+4) : limit;
    // Peer departures never pay local debt below. Counting them as held
    // forces a scan to the last route even with a completely full fleet.
    let heldLeft=used-followed;
    let rank=0;
    for(const c of list){
      rank++;
      let v=active.get(c.id);
      if(v&&!v.dead&&(v.fly||v.down||v.pinT>0||v.stranded)){v.inLane=true;continue;}
      if(following && (v?.peerTick===now || v?.aloneAt===-1 || (peers.covers(c.pose,c.p.kind,c.departureMs) && !v?.inLane && !(v && !v.dead && visible?.(v)))))continue;
      if(v?.inLane && !v.dead){
        heldLeft--;
        const h=v.parkingHold;
        if(h && v.path===c.p){
          h.debt=c.t-v.sampleTime;
          if(!(h.until>now) && !(h.stopUntil>now) && !c.held && v.parkingGap===Infinity && Math.abs(h.debt)<12 && v.v>=c.pose.v*.97) {
            v.parkingHold=null;v.lag=Math.max(0,h.debt);v.pace=1;
          }
        }
        continue;
      }
      const seen=v && !v.dead && v.seenAt===now;
      if(seen)seenLeft--;
      if(used>=limit && !seen && !(used<keepLimit && (rank<=limit || (v && !v.dead && c.priority<=120*120)))){
        // The remaining list may still contain held departures which
        // need their debt updated, even if no new cars can be admitted.
        if(heldLeft>0 || seenLeft>0 || (used<keepLimit && c.priority<=120*120))continue;
        break;
      }
      if(v&&!v.dead&&v.path===c.p&&c.p.kind<4&&(v.lag||v.pace<1||v.syncUntil>now)){
        // Local reactions have finite travel debt even if a client joins
        // late. Taper at fragment ends to avoid jumps across tile seams.
        const cap=Math.min(1250/Math.max(2,c.pose.v), (c.p.end-c.t)*.35, (c.t-c.p.start)*.9);
        const left=v.lag||0;
        let next=left+dt*1000*(1-(v.pace??1));
        if(v.syncUntil>now){
          const target=Math.min(cap,v.syncLag+(now-v.syncAt)*(1-v.syncPace));
          next+=(target-next)*Math.min(1,dt*4);
        }else if(v.pace===1)next-=dt*220;
        v.lag=Math.min(cap,Math.max(0,next));
      }else if(v)v.lag=0;
      // Only vehicles carrying a braking delay need a second path lookup.
      let pos=c.pose;
      if(v?.lag){pose(G,c.p,Math.max(c.p.start,c.t-v.lag),scratch);pos=scratch;}
      if((!v||v.dead) && !arrivals.has(c.id) && appears(c,now))continue;
      if(!v||v.dead){
        const a=arrivals.size && arrivals.get(c.id) || theirs.size && theirs.get(c.id);
        if(a){
          pos.path=c.p;pos.sampleTime=c.t;pos.departureMs=c.departureMs;
          if(orders.waiting(c.id,arrivals) || entryGap(c.id,c.p.kind,pos)>0)continue;
          waiting.delete(c.id);
          arrivals.delete(c.id);theirs.delete(c.id);
        }else if(entryGap && !admit(c,now))continue;
        if(entryGap && !a)pos=entry.pos;
        v=spawn(c.id,c.p.kind,pos.e);
        v.streetId=c.id;
        if(entryGap && pos.berth!==undefined){v.swerve=pos.berth;v.base=pos.base||0;}
        active.set(c.id,v);
        if(a){
          v.departureMs=c.departureMs;
          if(a.valid)diagnostics.seeded++;
          const speed=pos.v*a.rate;
          v.parkingHold={since:now,speed,awaitingGap:a.rate>0,sharedUntil:now+7000,stopUntil:a.valid && !a.rate ? now+350 : stoppedUntil(a.rate,now)};
          v.parkingGap=0;
          place(v,c.p,pos,c.t,speed,dt,now);
          used++;
          continue;
        }
        if(entryGap && entry.delayed){
          v.departureMs=pos.departureMs;
          // Start from rest and let normal braking govern the departure.
          v.parkingHold={since:now,speed:0};
          v.parkingGap=0;
          place(v,entry.p,pos,entry.t,0,dt,now);
          used++;
          continue;
        }
      }
      used++;
      v.departureMs=c.departureMs;
      place(v,c.p,pos,c.t-(v.lag||0),c.held?0:pos.v,dt,now);
    }
    if(react)react(active,now,dt);
    // Iterating entries allocates a [key,value] tuple for each vehicle.
    for(const v of active.values())if(v.dead||(!v.inLane&&!v.fly&&!v.stranded&&!v.grinder)){
      if(!v.dead && v.finishing && paired && !away.has(v.streetId))reserveExit(v,now);
      else active.delete(v.streetId);
    }
    return loaded;
  }
  function grinder(E,pace,dt){
    const id=0xf0000000+E.id;
    if(away.has(id))return null;
    let v=active.get(id);
    if(!v||v.dead){
      v=spawn(id,-3);
      v.grinder=true;v.streetId=id;
      active.set(id,v);
    }
    v.inLane=true;
    if(!v.fly&&!v.stranded&&!(v.pinT>0)){
      v.x=E.x-Math.cos(E.h)*.85;v.z=E.z+Math.sin(E.h)*.85;
      v.h=E.h;v.v=pace;v.metres=(v.metres||0)+pace*dt;
    }
    return v;
  }
  // A client can finish a trip before the elected peer clears its queue.
  // Keep local respawns on cooldown, but allow an accepted peer clock to
  // recover that trip. Theft, wrecks and visible tails always reserve the ID.
  function retire(id,until,recoverable=false){
    const slot={id,until,recoverable};
    away.set(id,slot);
    active.delete(id);
    return slot;
  }
  // Several catch-up ticks can run before cull decides if the vehicle
  // continues in view. Keep the ID until removeAt releases the actual car.
  function reserveExit(v,now){
    const slot=retire(v.streetId,now+24000,true);
    slot.pending=true;
    v.exitReservation=slot;
  }
  // A stopped driver's anchor is a fragment clock and lateral offset.
  // Reject stale/wrapped clocks and anchors outside the sender's reach.
  function alignDriver(v,packed,peer) {
    const p=v.path;
    if(!p || !v.inLane || !Number.isFinite(v.sampleTime) || p.kind>=4) return false;
    const low=(packed&4095)*20;
    const t=Math.max(p.start,Math.min(p.end-1,low+81920*Math.round((v.sampleTime-low)/81920)));
    if(Math.abs(t-v.sampleTime)>26000) return false;
    const offset=((packed>>12)-8)*.5;
    pose(G,p,t,scratch);
    const x=scratch.x-scratch.dz*offset,z=scratch.z+scratch.dx*offset;
    if(!((x-peer.x)**2+(z-peer.z)**2<=26**2) || (x-v.x)**2+(z-v.z)**2>65**2)return false;
    v.swerve=offset;
    if(line)v.base=line.here(p,scratch,v.ty,beside).off;
    v.steerSlope=0;
    place(v,p,scratch,t,0,0,0);
    return true;
  }
  // Move the fragment clock too, or the next shared pose immediately
  // puts the car back inside the bus. Resume via the existing hold logic.
  function rewind(v,metres,oncoming=false) {
    let p=v.path;
    if(!v.inLane||!p||!(v.freeSpeed>0))return false;
    let t=v.sampleTime-1000*metres/v.freeSpeed;
    if(t<p.start && p.prev && !p.prev.legs.at(-1).e.dead) {
      t=p.prev.end+t-p.start;
      p=p.prev;
    }
    if (t<p.start) return false;
    pose(G,p,t,scratch);
    // Compare the two body positions, including any ongoing manoeuvre.
    // At a parked car the lane centre can be over a metre away even
    // though the actual correction is just a few centimetres.
    const shift=line ? (v.swerve||0)-(v.base||0)+line.here(p,scratch,v.ty,beside).off : v.swerve||0;
    const x=scratch.x-scratch.dz*shift,z=scratch.z+scratch.dx*shift;
    // Keep the original lane reach for oncoming traffic. Pulling a
    // vehicle back while it is passing in the opposite lane can lock
    // both drivers into repeated reversals at the same obstruction.
    if(oncoming && (v.x-scratch.x)**2+(v.z-scratch.z)**2>(metres+1)**2)return false;
    if(scratch.dwell || (v.x-x)**2+(v.z-z)**2>(metres+1)**2)return false;
    v.parkingHold??={since:previous,speed:0};
    v.parkingHold.speed=v.parkingGap=v.v=0;
    v.departureMs=epoch(p,v.sampleTime,t,v.departureMs);
    v.path=p;v.freeSpeed=scratch.v;v.sampleTime=t;v.t=scratch.t;v.route[0]=scratch.e;v.leg=scratch.leg;
    v.laneX=scratch.x;v.laneZ=scratch.z;v.laneDx=scratch.dx;v.laneDz=scratch.dz;
    v.x=x;v.z=z;
    if(line){v.swerve=shift;v.base=beside.off;}
    const slope=(v.steerSlope||0)+(line?beside.slope:0);
    v.h=Math.atan2(scratch.dx-scratch.dz*slope,scratch.dz+scratch.dx*slope);
    return true;
  }
  return {update,active,line,peerLane:peers.lane,junction,grinder,retire,alignDriver,alignQueue,seedQueue,rewind,taken(id,ms){retire(id,ms+60000);}};
}
