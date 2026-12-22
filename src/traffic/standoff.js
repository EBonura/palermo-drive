// A crossing where every driver waits for another one that waits for him. Nobody in such a ring ever moves again and the streets behind it fill up, so once
// they have all stood for a while the trip that is first by the timetable goes, past the others in the ring, and they wait for it as usual.
// It reads only what every phone has: who stands, for how long, for whom.
const STOOD=2500, PASS=6000;
// Held at a crossing this long, a driver gets a turn (junctionGap), and keeps it for as long as it takes to get across.
const PATIENCE=7000, TURN=5000;

export function standoffs(){
  const chain=[],stats={rings:0};
  let round=0;
  // Someone waiting for the one that goes past him still waits: left out, a ring that closed again round it was never found, and stood until its turn ran out.
  const waits=(v,now)=>{
    const o=v.waitFor;
    return now-v.stoodAt>=STOOD && o && !o.dead && !v.ignored && !o.ignored && !v.pass?.past.has(o);
  };
  // Called for each driver with what holds it: another vehicle, or null for a light, a walker, a player, a clear road.
  function note(v,holder,crossing,now){
    // Touching a body in its way it is put back each time it sets off (bodySolver), so nothing it can see holds it.
    if(!holder && v.pushes){holder=v.pushedBy;crossing=true;}
    v.pushes=0;
    // Standing is staying within a metre and a half: two that push each other to and fro are not getting anywhere either.
    if(v.stoodAt===undefined || (v.street && !v.inLane) || (v.x-v.stoodX)**2+(v.z-v.stoodZ)**2>2.25){v.stoodAt=now;v.stoodX=v.x;v.stoodZ=v.z;}
    if(holder || !(now-v.waitedAt<1000)){v.waitFor=holder;v.waitCrossing=crossing;v.waitedAt=now;}
    if(v.pass && now>=v.pass.until)v.pass=null;
    if(v.waitFor && v.waitCrossing && now-v.stoodAt>=PATIENCE)v.turnUntil=now+TURN;
    v.overdue=now<v.turnUntil;
  }
  // Of two in a ring: the one already on its way through, then one held at a crossing before one that is only queueing, then the earlier departure.
  function before(a,b){
    if(!a.pass!==!b.pass)return !!a.pass;
    if(a.waitCrossing!==b.waitCrossing)return a.waitCrossing;
    const x=a.departureMs??Infinity,y=b.departureMs??Infinity;
    return x!==y ? x<y : (a.streetId??a.id)<(b.streetId??b.id);
  }
  function settle(vehicles,now){
    round++;
    for(const v of vehicles){
      if(v.ringRound===round || !waits(v,now))continue;
      chain.length=0;
      let o=v;
      while(o && o.ringRound!==round && waits(o,now)){o.ringRound=round;o.ringAt=chain.length;chain.push(o);o=o.waitFor;}
      if(!o || chain[o.ringAt]!==o)continue;   // it ends at someone who is not waiting for anybody
      let first=o;
      for(let i=o.ringAt+1;i<chain.length;i++)if(before(chain[i],first))first=chain[i];
      const past=first.pass?.past || new Set();
      past.add(first.waitFor);
      // The rest of the ring too, but never the queue in front of it in its own street.
      for(let i=o.ringAt;i<chain.length;i++)if(chain[i]!==first && chain[i].route[0]!==first.route[0])past.add(chain[i]);
      first.pass={past,until:now+PASS};
      stats.rings++;
    }
  }
  return {note,settle,stats};
}
export const passing=(a,b)=>!!(a.ignored || b.ignored || a.pass?.past.has(b) || b.pass?.past.has(a));
