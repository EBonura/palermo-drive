// The player nearest to a vehicle decides when it moves. Validate the timetable locally:
// a packet can refer to a real trip, never choose a position, model or mesh.
const local=v=>v.fly || v.stranded || v.down || v.pinT>0 || v.grinder || v.driverOut;
const inside=(v,c,r)=>(v.x-c.x)**2+(v.z-c.z)**2<=r*r;
export function peerLanes(G,heads,mix,pose,place,spawn,active,away,beside,visible,close,far=()=>false,take=()=>{}){
  // sources: who publishes here, this phone too ({p: position, frame, self}). Kept by src/online/peer-pilot.js.
  // settling: this phone just arrived and takes the street as it finds it.
  const lane={sources:[],stats:null,settling:false}, scratch={}, seen=new Set();
  // Whose is a vehicle at this spot? Null is ours. Two publishers both keep the
  // few in the middle rather than each waiting for the other: only a few, since
  // what both keep is not shared.
  function owner(x,z){
    let best=null, bd=Infinity;
    for(const s of lane.sources){
      const d=Math.hypot(s.p.x-x,s.p.z-z)-(s.self?1:0);
      if(d<bd){bd=d;best=s;}
    }
    return best?.frame ? best : null;
  }
  function resolve(frame){
    const stats=lane.stats;
    const centre=frame.centre;
    let range=0;
    seen.clear();
    for(const r of frame.rows){
      r.path=null;
      for(let p=heads.get(r.route);p;p=p.sibling){
        if(!(p.gap>0) || p.kind===-3 ||   // the knife-grinder has a clock of his own (arrotini.js)
           p.legs[0].e.dead)continue;
        const k=(r.departureMs+p.phase)/p.gap;
        if(!Number.isSafeInteger(k))continue;
        const clock=r.clock;
        // Rounding to 10 ms may step over the end of a fragment.
        if(clock<p.start-5 || clock>=p.end || clock>frame.at-r.departureMs+500)continue;
        const id=mix(Math.imul(p.id,0x9e3779b1)+(p.slots?k%p.slots:k));
        pose(G,p,clock,scratch);
        if(!inside(scratch,centre,166) || seen.has(id) || Math.abs(r.swerve)>6)continue;
        const v=active.get(id);
        // Smooth quantisation and small prediction errors along the curve.
        // A different trip or a large split must rejoin the owner's clock.
        const offset=v && v.path===p && v.departureMs===r.departureMs ?
          v.sampleTime-clock+Math.max(0,frame.at-previousTime)*r.rate : 0;
        r.offset=Math.abs(offset)*scratch.v<2500 ? offset : 0;
        r.id=id;r.path=p;
        // Both clients know the way past the parked cars. What is left of the owner's shift is what its driver added.
        r.dodge=r.swerve;
        if(beside){r.dodge-=beside(p,scratch,id);if(Math.abs(r.dodge)<.12)r.dodge=0;}
        seen.add(id);
        range=Math.max(range,Math.hypot(scratch.x-centre.x,scratch.z-centre.z));
        break;
      }
      if(!r.path)stats.missing++;
    }
    // Suppress private admissions only with a credible, complete local book.
    // Leave a buffer at the edge where a new vehicle can enter between updates.
    range=seen.size>=4 && seen.size>=frame.rows.length*.85 ?
      (frame.rows.length===64?Math.min(130,range-10):130) : 0;
    frame.range=range;frame.version=G.version;
  }
  let previousTime=0;
  function follow(now,dt,capacity){
    let used=0;
    const lastTick=previousTime;
    for(const s of lane.sources)if(s.frame)used+=followOne(s,now,dt,capacity-used,lastTick);
    previousTime=now;
    return used;
  }
  function followOne(source,now,dt,capacity,lastTick){
    const frame=source.frame, elapsed=now-frame.at;
    if(elapsed>2000 || elapsed < -250){
      source.frame=null;lane.stats.stale++;return 0;
    }
    const fresh=frame.version!==G.version;
    if(fresh)resolve(frame);
    const age=Math.max(0,elapsed), predict=Math.min(1500,age), ease=Math.max(0,1-age/250);
    let used=0;
    for(const r of frame.rows){
      let p=r.path;
      if(used>=capacity)break;
      if(!p || p.legs[0].e.dead)continue;
      const slot=away.size && away.get(r.id);
      if(slot && (!slot.recoverable || slot.pending))continue;
      let v=active.get(r.id);
      if(v && !v.dead && local(v))continue;
      if(v?.peerTick===now)continue;
      // One that a player holds still is theirs, however near anybody else is.
      if(v && (v.holdMine && v.heldUntil>now || !r.held && now-v.heldSeen<300))continue;
      if(v && v.peerTick!==lastTick)v.joinedAt=undefined;
      // On a loop the same vehicle can be a lap further by its departure and only a few metres by its place.
      const laps=v ? v.departureMs-r.departureMs : 0, lap=p.slots*p.gap;
      const known=v && !v.dead && v.path?.id===r.route && (!laps || (lap>0 && laps%lap===0));
      let departed=r.departureMs;
      let sample=Math.max(p.start,r.clock+predict*r.rate+(v?.joinedAt===undefined ? r.offset*ease : 0)), rate=r.rate;
      // Let the next snapshot decide the next loop epoch.
      for(let i=0;sample>=p.end && p.next && p.next.start===p.end && i<4;i++)p=p.next;
      if(sample>=p.end || p.legs[0].e.dead)continue;
      // Two players meet and the same vehicle is further along for one of them.
      // One in view does not jump: it slows down or hurries until the clocks agree.
      if(known && visible){
        const ahead=v.sampleTime+laps-sample, metres=Math.abs(ahead)*.001*Math.max(4,v.freeSpeed||0);
        // A long way down the road, where vehicles come and go anyway, it is put right at once:
        // easing there takes many seconds and the other player drives up to a queue that isn't there.
        const distant=lane.settling && metres>4 || metres>15 && far(v) && (pose(G,p,sample,scratch),far(scratch));
        const inView=metres>1.2 && !distant && visible(v);
        // Too far to catch up. Out of sight in a few seconds, more often than not: until then it is left to drive on.
        if(metres>=90 && inView && close(v)){
          if(!(now-v.farSeen<500))v.farAt=now;
          v.farSeen=now;
          if(now-v.farAt<12000)continue;
        }
        if(metres<90 && !distant && (inView || now-v.joinedAt<25000))v.joinedAt??=now;
        else v.joinedAt=undefined;
        if(v.joinedAt!==undefined){
          // Theirs has stopped and ours rolled on before the word came: waiting there for theirs to set off again left the two metres
          // apart for as long as the light or the queue lasted. It backs up, no faster than a driver would.
          const back=ahead>0 && r.rate<.1 && v.freeSpeed>0 ? -Math.max(.6,Math.min(2.5,metres*.5))/v.freeSpeed : 0;
          const pace=back || (ahead>0 ? r.rate*.35 : Math.max(1.3,r.rate*1.4)), step=dt*1000*pace, met=Math.abs(ahead)<=Math.abs(step-dt*1000*r.rate);
          let q=v.path, next=v.sampleTime+step, own=v.departureMs;
          for(let i=0;next>=q.end && q.next && i<4;i++){
            if(q.next.start<q.end){next+=q.next.start-q.end;own+=lap;}
            q=q.next;
          }
          if(!met && next>=q.start && next<q.end && !q.legs[0].e.dead){p=q;sample=next;rate=pace;departed=own;}
          else v.joinedAt=undefined;
        }
      }else if(v)v.joinedAt=undefined;
      // A stationary trip can occupy the same turn for hundreds of ticks.
      // Reuse only the previous peer pose. A collision rewind, another
      // fragment or a changed road graph always re-evaluates the curve.
      const stopped=!fresh && !rate && v && !v.dead && v.path===p &&
        v.peerTick===lastTick && v.sampleTime===sample && v.swerve===(v.base||0)+r.dodge &&
        v.x===v.laneX-v.laneDz*v.swerve && v.z===v.laneZ+v.laneDx*v.swerve;
      if(!stopped)pose(G,p,sample,scratch);
      const at=stopped?v:scratch;
      // On the line between two parts it can be theirs where it is and ours a few metres on: it drives on by itself.
      if(!r.held && owner(at.x,at.z)!==source){
        if(known)v.metAt=now;
        // Ours by its place, but we never had it: it comes in where they have it, delays and all, not where the timetable would put it.
        else if(!v || v.dead)take(r.id,p,sample,rate,r.departureMs,now);
        continue;
      }
      // Both of us can have the same trip at different points of its road, each next
      // to its own player. Ours stays until it drives into the other's part, or until
      // nobody here is looking at it: at once if it is the one behind, so that the two
      // of us do not swap places, and otherwise after giving the other time to do so.
      if(!r.held && v && !v.dead && v.inLane && !owner(v.x,v.z)){
        v.splitAt=now-v.splitSeen<500 ? v.splitAt : now;v.splitSeen=now;
        if(!visible || visible(v) || (v.sampleTime+laps>=sample && now-v.splitAt<2500))continue;
      }
      if(!stopped){
        if(!v || v.dead){
          if(slot)away.delete(r.id);
          v=spawn(r.id,p.kind,scratch.e);v.streetId=r.id;active.set(r.id,v);
        }
      }
      const speed=stopped?0:Math.max(0,scratch.v*rate);
      v.departureMs=departed;
      if(!stopped){
        // Sideways it moves as fast as a driver steers, not once per packet.
        const from=known ? (v.swerve||0)-(v.base||0) : r.dodge;
        v.base=0;v.swerve=from+Math.max(-3*dt,Math.min(3*dt,r.dodge-from));
      }
      v.desiredOffset=stopped ? r.dodge : v.swerve;v.steerSlope=0;
      v.pace=1;v.lag=0;v.peerTick=now;
      if(r.held)v.heldSeen=now;
      // Leave a physical hold for a clean local takeover on silence or exit.
      const h=v.parkingHold??={since:now};
      h.speed=speed;h.until=0;h.stopUntil=0;h.awaitingGap=false;
      h.sharedUntil=now+1800;v.parkingGap=Infinity;
      if(stopped){v.v=0;v.inLane=true;v.age+=dt;}
      else place(v,p,scratch,sample,speed,dt,now);
      if(fresh)lane.stats.applied++;
      used++;
    }
    return used;
  }
  function covers(v,kind,departureMs){
    // A snapshot only rules out trips that already existed at its timestamp.
    // Between packets use the usual local gap and budget checks for starts
    // after that instant. The first snapshot covering the start takes over.
    if(kind===undefined || kind===-3)return false;
    const frame=owner(v.x,v.z)?.frame;
    return !!frame && frame.range>0 &&
      (departureMs===undefined || departureMs<=frame.at) && inside(v,frame.centre,frame.range);
  }
  const any=()=>lane.sources.some(s=>s.frame);
  return {lane,follow,covers,local,any};
}
