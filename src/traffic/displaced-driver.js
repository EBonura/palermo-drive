// A short local reaction to the existing theft event. The traffic entry is
// removed immediately, so retain only the person and the thief's live pose.
const lines = [
  ['Minchia, a màchina mia!', 'What the hell, that’s my car!'],
  ['Ladru! Unni vai?!', 'Thief! Where are you going?!'],
  ['Talè stu gran cunnutu!', 'Look at this bastard!']
];
const HOP = .42, SHOUT = .95, CHASE = 7, LIMIT = 6;

export function displacedDrivers({traffic, car, peds, say, driverClear, stolenId, caught}) {
  const active = new Set();
  function drop(s) {
    if (peds.puppet(s.id) === s.actor) peds.remove(s.id);
    active.delete(s);
  }
  function clear(x,z,ignore) {
    if (driverClear && !driverClear(x,z,.29)) return false;
    for (const v of traffic.vehicles) {
      if (v === ignore || v.dead || v.fly || v.hide) continue;
      const dx=x-v.x, dz=z-v.z;
      if (dx*dx+dz*dz > (v.ty.L+1)**2) continue;
      const sn=Math.sin(v.h), cs=Math.cos(v.h);
      if (Math.abs(dx*sn+dz*cs)<v.ty.L*.5+.32 && Math.abs(dx*cs-dz*sn)<v.ty.W*.5+.32) return false;
    }
    return true;
  }
  function exit(v,target) {
    const sn=Math.sin(v.h), cs=Math.cos(v.h);
    const side = (target.x-v.x)*cs-(target.z-v.z)*sn > 0 ? -1 : 1;
    for (const back of [0,-.33,.33]) for (const sign of [side,-side]) {
      const off=sign*(v.ty.W*.5+.43), along=back*v.ty.L;
      const x=v.x+off*cs+along*sn, z=v.z-off*sn+along*cs;
      if (!clear(x,z,v)) continue;
      const far=clear(x+sign*cs*.65,z-sign*sn*.65,v) ? .65 : 0;
      return {x,z,dx:sign*cs*far,dz:-sign*sn*far};
    }
    // Bumper-to-bumper traffic can leave only the space the thief vacated.
    if (target===car && clear(car.x,car.z,v)) return {x:car.x,z:car.z,dx:0,dz:0};
  }
  function start(v,who,existing,target=car,law=false) {
    if (v.down || v.noRider || v.stranded || v.hide || !peds.driverVariant ||
        (target!==car && (target.away || active.size>=LIMIT-1))) return;
    let id=existing?.id, actor=existing?.actor, jump;
    if (actor) {
      if (peds.puppet(id)!==actor) return;
    } else {
      if (v.driverOut) return; // the fighter belongs to Sciarra
      const rider=v.rid>0 ? peds.puppet(v.rid) : null;
      if (v.ty.scooter && !rider) return;
      const variant=rider?.v ?? peds.driverVariant(who,law);
      jump=exit(v,target);
      if (variant==null || !jump) return;
      id=peds.spawnScripted(variant,jump.x,jump.z);
      if (id<0) return;
      actor=peds.puppet(id);
      actor.appearanceId=rider ? rider.appearanceId ?? rider.id : who;
      if (rider) actor.size=rider.size;
    }
    if (active.size>=LIMIT) drop(active.values().next().value);
    actor.state='stand'; actor.cb=null; actor.fight=null; actor.cursing=false;
    active.add({id,actor,target,jump,t:jump?0:HOP,said:false,next:0,
      line:lines[v.ty.scooter?1:who%lines.length], length:v.ty.L,width:v.ty.W});
  }
  function update(dt) {
    for (const s of active) {
      const {actor:a,target:p,id,jump:j}=s;
      if (peds.puppet(id)!==a || p.away || (p!==car && !p.shown) ||
          (car.x-a.x)**2+(car.z-a.z)**2>65**2) {drop(s);continue;}
      // Theft installs the borrowed vehicle after the traffic hook returns.
      if (p===car && stolenId && s.vehicle===undefined) s.vehicle=stolenId();
      if (p===car && stolenId && (s.vehicle==null || s.vehicle!==stolenId())) s.done=true;
      s.t+=dt;
      if (s.knock) {
        const phase=(s.t-s.knock)/.38;
        a.fight=phase<1 ? {pose:'slap',phase} : null;
        if (phase>=1) s.knock=0;
      }
      if (j) {
        const f=Math.min(1,s.t/HOP);
        a.x=j.x+j.dx*f; a.z=j.z+j.dz*f;
        a.lift=2.4*f*(1-f); a.roll=.85*Math.sin(f*Math.PI);
        if (f<1) continue;
        a.roll=0; s.jump=null;
      }
      if (!s.said) {
        s.said=true; a.cursing=true;
        peds.face(id,p.x,p.z); say(a,...s.line);
      }
      if (s.t<HOP+SHOUT || s.t<s.next) continue;
      a.cursing=false;
      const dx=p.x-a.x,dz=p.z-a.z,d=Math.hypot(dx,dz);
      if (s.t>HOP+SHOUT+CHASE || d>34) s.done=true;
      if (s.done && !s.until) s.until=s.t+7;
      if (s.done && s.t>s.until) {
        if ((car.x-a.x)**2+(car.z-a.z)**2>22**2) drop(s);
        else s.next=s.t+.5;
        continue;
      }
      // Short waypoints keep path checks bounded and stop at the body edge.
      s.next=s.t+(s.done ? .35 : .12);
      const angle=Math.atan2(dx,dz), rel=angle-(p.th??p.h??0);
      const gap=p.onFoot ? 1.15 : .53+Math.min(s.width*.5/Math.abs(Math.sin(rel)),s.length*.5/Math.abs(Math.cos(rel)));
      const step=s.done ? .55 : Math.min(.8,d-gap);
      if (step<.08) {
        a.state='stand'; peds.face(id,p.x,p.z);
        // A fast pass never ejects anyone. A stopped thief gets a knock
        // and a beat to drive away before the owner tries the door.
        if (p===car && !s.done && (p.onFoot || (!p.flying && Math.hypot(p.vx||0,p.vz||0)<1.1))) {
          if (!s.contact) {
            s.contact=s.t;
            if (!p.onFoot) {
              s.knock=s.t;
              say(a,'Scinni, ca è mia!', 'Get out, it’s mine!');
            }
          }
          if (s.t-s.contact >= (p.onFoot ? .12 : 1.05)) {
            s.contact=0; a.fight=null; s.knock=0;
            if (caught?.(s)) active.delete(s); // Sciarra now owns this exact puppet.
            else s.done=true;
          }
        } else s.contact=0;
        continue;
      }
      s.contact=0;
      const dir=s.done ? (s.away ??= angle+Math.PI) : angle;
      for (const turn of [0,.85,-.85]) {
        const x=a.x+step*Math.sin(dir+turn),z=a.z+step*Math.cos(dir+turn);
        if (!clear(x,z) || !clear((x+a.x)*.5,(z+a.z)*.5)) continue;
        peds.walkTo(id,x,z,s.done?1.45:5.8);
        break;
      }
    }
  }
  return {active,start,update,leave(p){for(const s of active)if(s.target===p)drop(s);},
    reset(){for(const s of active)if(s.target!==car)drop(s);}};
}
