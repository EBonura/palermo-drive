// A queue belongs to one owner and one observation tick. Compare metres
// along a directed edge, never route time across unrelated departures.
const follows=(front,back)=>front && back && front.edge===back.edge &&
  front.metres-back.metres<=18 && front.metres-back.metres>.5 &&
  (front.rate<.9 || back.rate<.9);
const usable=(v,r)=>v && v.route[0]===r.edge && v.path===r.p &&
  v.departureMs===r.departureMs && !v.dead && !v.down && !v.fly && !v.driverOut &&
  !v.stranded && !(v.pinT>0) && !v.grinder;

export function queueOrder(active,stats){
  const orders=new Map();
  let owner;
  function clear(){orders.clear();owner=undefined;}
  function accept(rows,a){
    if(owner!==a.owner){clear();owner=a.owner;}
    // A new reading, even a singleton, supersedes a previous stop.
    for(const [id,o] of orders){
      if(rows.some(r=>r.id===id || r.id===o.front?.id))orders.delete(id);
    }
    if(rows.length<2)return;
    const batch={valid:a.valid,at:a.at,until:a.at+1200};
    for(let i=0;i<rows.length;i++){
      const r=rows[i],front=follows(rows[i-1],r)?rows[i-1]:null;
      if(!front&&!follows(r,rows[i+1]))continue;
      if(!front)stats.groups++;
      if(orders.size>=14)orders.delete(orders.keys().next().value);
      const local=active.get(r.id);
      // Do not introduce a delay by replaying a stop already observed
      // here. Both cars must be free to restart on the same physics tick.
      const stopping=r.rate===0 && local?.v>.5;
      orders.set(r.id,{batch,r,front,stopping});
    }
  }
  function step(now){
    for(const [id,order] of orders){
      const {batch,r,front}=order;
      // Validate once per batch per reaction interval. No scans per car.
      const tick=Math.floor(now/100);
      if(batch.tick!==tick){
        batch.tick=tick;
        batch.live=now>=batch.at && now<batch.until && batch.valid();
      }
      if(!batch.live || now>=batch.until || r.edge.dead){orders.delete(id);continue;}
      const v=active.get(id);
      if(!v)continue;
      if(!usable(v,r)){orders.delete(id);continue;}
      // The owner can only shorten local clearance. A head that was
      // stationary keeps its berth briefly, even if its position matched.
      // Let a rolling edge, local red light or obstruction take precedence.
      let room=Infinity;
      if(order.stopping && !(v.parkingHold?.brakeAt>=batch.at) && now<batch.at+800 && Math.abs(v.t-r.metres)<1.25){
        room=Math.max(0,r.metres-v.t);
        if(room<.25)room=0;
      }
      if(front){
        const lead=active.get(front.id);
        if(usable(lead,front) && Math.abs((lead.swerve||0)-(v.swerve||0))<1.55){
          const distance=lead.t-v.t;
          if(distance>0 && distance<=18 && distance<front.metres-r.metres-.5){
            const gap=Math.min(front.metres-r.metres,((lead.ty?.L||0)+(v.ty?.L||0))*.5+.55);
            room=Math.min(room,Math.max(0,distance-gap));
          }
        }
      }
      if(room<(v.parkingGap??Infinity)){
        v.ownerGap=room;
        stats.constraints++;
      }
    }
  }
  // Do not admit a tail through its missing leader. If the front berth
  // cannot be claimed, ordinary admission resumes when the packet expires.
  function waiting(id,arrivals){
    const front=orders.get(id)?.front;
    if(!front || !arrivals.has(front.id) || active.has(front.id))return false;
    stats.deferred++;
    return true;
  }
  return {accept,step,clear,waiting,get size(){return orders.size;}};
}
