import { cabinSeed, CREW, seatIndex, occupantId } from '../vehicles/cabin-people.js';
// All peers reconstruct the crew from one theft event. Keep only the puppets
// and thief's live pose once traffic releases the vehicle.
const lines = [
  ['Minchia, a màchina mia!', 'What the hell, that’s my car!'],
  ['Ladru! Unni vai?!', 'Thief! Where are you going?!'],
  ['Talè stu gran cunnutu!', 'Look at this bastard!']
];
const passengers = [
  ['Fèrmiti! Unni vai?!', 'Stop! Where are you going?!'],
  ['Talè chi facci tosta!', 'You’ve got some nerve!']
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
  function crowded(x,z,self) {
    for (const s of active) {
      if (s===self) continue;
      const a=s.actor;
      if ((x-a.x)**2+(z-a.z)**2<.62**2) return true;
      if (a.state==='walk' && (x-a.tx)**2+(z-a.tz)**2<.62**2) return true;
    }
    return false;
  }
  function exit(v,target,seat) {
    const sn=Math.sin(v.h), cs=Math.cos(v.h);
    const side = Math.sign(seat?.[0]) || ((target.x-v.x)*cs-(target.z-v.z)*sn > 0 ? -1 : 1);
    const half=v.ty.W*.5+.43, length=v.ty.L;
    for (const along of [seat?.[2] ?? 0,-.33*length,.33*length,0]) for (const sign of [side,-side]) {
      const off=sign*half;
      const x=v.x+off*cs+along*sn, z=v.z-off*sn+along*cs;
      if (crowded(x,z) || !clear(x,z,v)) continue;
      const far=clear(x+sign*cs*.65,z-sign*sn*.65,v) ? .65 : 0;
      return {x,z,dx:sign*cs*far,dz:-sign*sn*far};
    }
    // Narrow streets can block both doors. Try a free spot past a bumper.
    for (const along of [-length*.5-.5,length*.5+.5]) for (const off of [0,side*.73,-side*.73]) {
      const x=v.x+off*cs+along*sn, z=v.z-off*sn+along*cs;
      if (!crowded(x,z) && clear(x,z,v)) return {x,z,dx:0,dz:0};
    }
    // Bumper-to-bumper traffic can leave only the space the thief vacated.
    if (target===car && !crowded(car.x,car.z) && clear(car.x,car.z,v)) return {x:car.x,z:car.z,dx:0,dz:0};
  }
  function start(v,existing,target=car,{seats,crew}={}) {
    if (v.down || v.noRider || v.stranded || v.hide || !peds.driverVariant || target.away) {
      if (existing && peds.puppet(existing.id)===existing.actor) peds.remove(existing.id);
      return;
    }
    const h=cabinSeed(v.id), group={};
    for (let q=0;q<3;q++) {
      const index=seatIndex(h,q,seats,crew);
      if (index<0) continue;
      add(v,occupantId(h,q),q===0 ? existing : null,target,crew===CREW.law,q,seats?.[index],group);
    }
  }
  function add(v,who,existing,target,law,q,seat,group) {
    let id=existing?.id, actor=existing?.actor, jump;
    if (actor) {
      if (peds.puppet(id)!==actor) return;
    } else {
      if (!q && v.driverOut) return; // the fighter belongs to Sciarra
      const rider=!q && v.rid>0 ? peds.puppet(v.rid) : null;
      if (v.ty.scooter && !rider) return;
      const variant=rider?.v ?? peds.driverVariant(who,law);
      jump=exit(v,target,seat);
      if (variant==null || !jump) return;
      id=peds.spawnScripted(variant,jump.x,jump.z);
      if (id<0) return;
      actor=peds.puppet(id);
      actor.appearanceId=rider ? rider.appearanceId ?? rider.id : who;
      if (rider) actor.size=rider.size;
    }
    // Keep whole parties together. Spectator traffic cannot evict the local
    // thief's pursuers, even if several nearby vehicles are stolen in a row.
    if (active.size>=LIMIT) {
      let old;
      for (const s of active) if (s.group!==group && s.target!==car) {old=s;break;}
      if (!old && target===car) old=active.values().next().value;
      if (!old) {peds.remove(id);return;}
      for (const s of active) if (s.group===old.group) drop(s);
    }
    actor.state='stand'; actor.cb=null; actor.fight=null; actor.cursing=false;
    active.add({id,actor,target,jump,group,q,t:jump?0:HOP,said:false,next:0,
      line:q ? passengers[q-1] : lines[v.ty.scooter?1:who%lines.length], length:v.ty.L,width:v.ty.W});
  }
  function update(dt) {
    for (const s of active) {
      const {actor:a,target:p,id,jump:j}=s;
      if (peds.puppet(id)!==a || p.away || (p!==car && !p.shown) ||
          (car.x-a.x)**2+(car.z-a.z)**2>65**2) {drop(s);continue;}
      // Theft installs the borrowed vehicle after the traffic hook returns.
      if (p===car && stolenId && s.vehicle===undefined) s.vehicle=stolenId();
      if (p===car && stolenId && (s.vehicle==null || s.vehicle!==stolenId())) s.done=true;
      // Remote Sciarra has its own ring. Retire only the first pursuer
      // to reach that thief and let the rest disperse as they do locally.
      if (p!==car && p.fight && !s.group.settled) {
        s.group.settled=true;
        const fighter=active.has(s.group.first) ? s.group.first : s;
        drop(fighter);
        for (const other of active) if (other.group===s.group) other.done=true;
        if (fighter===s) continue;
      }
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
      if (s.t<HOP+s.q*.24) continue;
      if (!s.said) {
        s.said=true; a.cursing=true;
        peds.face(id,p.x,p.z);
        // All gesture, one speaks. Balloons from opposite doors overlap
        // when the camera is looking across the car.
        if (!s.group.spoke) {s.group.spoke=true; say(a,...s.line);}
      }
      if (s.t<HOP+SHOUT+s.q*.12 || s.t<s.next) continue;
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
      const onFoot=p===car ? p.onFoot : p.vehicle==='foot';
      const gap=onFoot ? 1.15 : .53+Math.min(s.width*.5/Math.abs(Math.sin(rel)),s.length*.5/Math.abs(Math.cos(rel)));
      const step=s.done ? .55 : Math.min(.8,d-gap);
      if (step<.08) {
        a.state='stand'; peds.face(id,p.x,p.z);
        // A fast pass never ejects anyone. A stopped thief gets a knock
        // and a beat to drive away before the owner tries the door.
        const stopped=p===car ? !p.flying && Math.hypot(p.vx||0,p.vz||0)<1.1 : p.parked;
        if (!s.done && !s.group.settled && (onFoot || stopped)) {
          if (!s.contact) {
            s.contact=s.t;
            if (p!==car) s.group.first ??= s;
            if (!onFoot) {
              s.knock=s.t;
              if (!s.group.warned) {
                s.group.warned=true;
                if (s.q) say(a,'Scinni! Ora!', 'Get out! Now!');
                else say(a,'Scinni, ca è mia!', 'Get out, it’s mine!');
              }
            }
          }
          if (p===car && s.t-s.contact >= (onFoot ? .12 : 1.05)) {
            s.contact=0; a.fight=null; s.knock=0;
            // The first person to reach the thief can open one Sciarra.
            // Everybody else peels away, including on a blocked pull-over.
            s.group.settled=true;
            if (caught?.(s)) active.delete(s);
            for (const other of active) if (other.group===s.group) {
              other.done=true; other.contact=other.knock=0; other.actor.fight=null;
            }
          }
        } else s.contact=0;
        continue;
      }
      s.contact=0;
      const dir=s.done ? (s.away ??= angle+Math.PI) : angle;
      for (const turn of [0,.85,-.85]) {
        const x=a.x+step*Math.sin(dir+turn),z=a.z+step*Math.cos(dir+turn);
        if (crowded(x,z,s) || !clear(x,z) || !clear((x+a.x)*.5,(z+a.z)*.5)) continue;
        peds.walkTo(id,x,z,s.done?1.45:5.8-s.q*.32);
        break;
      }
    }
  }
  return {active,start,update,leave(p){for(const s of active)if(s.target===p)drop(s);},
    reset(){for(const s of active)if(s.target!==car)drop(s);}};
}
