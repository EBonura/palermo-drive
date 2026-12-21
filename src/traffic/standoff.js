// A crossing where every driver waits for another one that waits for him. Nobody in such a ring ever moves again and the streets behind it fill up, so once
// they have all stood for a while the trip that is first by the timetable goes, past the one it was waiting for, and the others wait for it as usual.
// It reads only what every phone has: who stands, for how long, for whom.
const STOOD=2500, PASS=7000;

export function standoffs(){
  const chain=[],stats={rings:0};
  let round=0;
  const waits=(v,now)=>v.stoodAt!==undefined && now-v.stoodAt>=STOOD && v.waitFor && !v.waitFor.dead && !(v.pass && v.pass.until>now);
  // Called for each driver with what holds it: another vehicle, or null for a light, a walker, a player, a clear road.
  function note(v,holder,crossing,now){
    if(v.v>.15 || !v.inLane)v.stoodAt=undefined;
    else v.stoodAt??=now;
    v.waitFor=holder;v.waitCrossing=crossing;
    if(v.pass && (now>=v.pass.until || v.pass.o.dead || (v.pass.o.x-v.x)**2+(v.pass.o.z-v.z)**2>15**2))v.pass=null;
  }
  function settle(vehicles,now){
    round++;
    for(const v of vehicles){
      if(v.ringRound===round || !waits(v,now))continue;
      chain.length=0;
      let o=v;
      while(o && o.ringRound!==round && waits(o,now)){o.ringRound=round;o.ringAt=chain.length;chain.push(o);o=o.waitFor;}
      if(!o || chain[o.ringAt]!==o)continue;   // it ends at someone who is not waiting for anybody
      let first=null;
      for(let i=o.ringAt;i<chain.length;i++){
        const m=chain[i];
        if(first && (m.waitCrossing!==first.waitCrossing ? !m.waitCrossing : !(m.departureMs<first.departureMs || (m.departureMs===first.departureMs && m.streetId<first.streetId))))continue;
        first=m;
      }
      first.pass={o:first.waitFor,until:now+PASS};
      stats.rings++;
    }
  }
  return {note,settle,stats};
}
export const passing=(a,b)=>a.pass?.o===b || b.pass?.o===a;
