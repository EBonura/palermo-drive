// The owner decides when normal traffic moves. Validate the timetable locally:
// a packet can refer to a real trip, never choose a position, model or mesh.
const local=v=>v.fly || v.stranded || v.down || v.pinT>0 || v.grinder || v.driverOut;
const inside=(v,c,r)=>(v.x-c.x)**2+(v.z-c.z)**2<=r*r;
export function peerLanes(G,heads,mix,pose,place,spawn,active,away,beside){
  const lane={frame:null,stats:null}, scratch={}, seen=new Set();
  let previous=null, version, centre, range=0;
  function resolve(frame){
    const stats=lane.stats;
    centre=frame.centre;
    seen.clear();range=0;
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
    version=G.version;
    previous=frame;
  }
  let previousTime=0;
  function follow(now,dt,capacity){
    const frame=lane.frame;
    const elapsed=now-frame.at;
    if(elapsed>1600 || elapsed < -250){
      lane.frame=null;lane.stats.stale++;return 0;
    }
    const fresh=frame!==previous || version!==G.version;
    if(fresh)resolve(frame);
    const lastTick=previousTime;
    previousTime=now;
    const age=Math.max(0,elapsed), predict=Math.min(1000,age), ease=Math.max(0,1-age/250);
    let used=0;
    for(const r of frame.rows){
      let p=r.path;
      if(used>=capacity)break;
      if(!p || p.legs[0].e.dead)continue;
      const slot=away.size && away.get(r.id);
      if(slot && (!slot.recoverable || slot.pending))continue;
      let v=active.get(r.id);
      if(v && !v.dead && local(v))continue;
      const sample=Math.max(p.start,r.clock+predict*r.rate+r.offset*ease);
      // Let the next snapshot decide the next loop epoch.
      for(let i=0;sample>=p.end && p.next && p.next.start===p.end && i<4;i++)p=p.next;
      if(sample>=p.end || p.legs[0].e.dead)continue;
      // A stationary trip can occupy the same turn for hundreds of ticks.
      // Reuse only the previous peer pose. A collision rewind, another
      // fragment or a changed road graph always re-evaluates the curve.
      const stopped=!fresh && !r.rate && v && !v.dead && v.path===p &&
        v.peerTick===lastTick && v.sampleTime===sample && v.swerve===(v.base||0)+r.dodge &&
        v.x===v.laneX-v.laneDz*v.swerve && v.z===v.laneZ+v.laneDx*v.swerve;
      if(!stopped){
        pose(G,p,sample,scratch);
        if(!v || v.dead){
          if(slot)away.delete(r.id);
          v=spawn(r.id,p.kind,scratch.e);v.streetId=r.id;active.set(r.id,v);
        }
      }
      const speed=stopped?0:scratch.v*r.rate;
      v.departureMs=r.departureMs;
      if(!stopped){v.base=0;v.swerve=r.dodge;}
      v.desiredOffset=r.dodge;v.steerSlope=0;
      v.pace=1;v.lag=0;v.peerTick=now;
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
    return lane.frame && range>0 && kind!==undefined && kind!==-3 &&
      (departureMs===undefined || departureMs<=lane.frame.at) && inside(v,centre,range);
  }
  return {lane,follow,covers,local};
}
