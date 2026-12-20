import { cabinSeed, occupantId } from '../vehicles/cabin-people.js';
import { displacedDrivers } from './displaced-driver.js';
// One nearby driver can challenge the player. The traffic solver owns braking
// and horns. The fight system takes ownership of the puppet at the challenge.
const cars = new Set(['panda','punto','smart','taxi','van']);
const warnings = [
  ['Amunì, ca mi squagghia u gelatu!', 'Move it, my ice cream’s melting!'],
  ['Chi aspetti, u tram?', 'What are you waiting for, the tram?'],
  ['Ci àiu a fari u giru di Sicilia?', 'Do I have to go round Sicily?']
];

const phases=['clear','approach','warning','angry','returning','challenge','swing'];
const angry=honked=>honked ? ['E chi suoni, a banda?', 'What’s that, a brass band?'] :
  ['Ma chi fa, ti vo’ sciarriari?', 'Are you looking for a fight?'];
const identity=v=>occupantId(cabinSeed(v.id),0);

export function createRoadRage({traffic, car, peds, solid, driverClear, say, available, challenge, inChallenge, stolenId, pullOver}) {
  let scene = null, wait = 0;
  function clear(delay = 12) {
    const s = scene;
    if(s.door && s.v.id===s.vehicleId) traffic.onDriverPhase?.(s.v,0);
    if (s.id != null) peds.remove(s.id);
    if (s.v.id === s.vehicleId && s.door) s.v.driverOut = false;
    scene = null;
    wait = delay;
  }
  function publish(phase) {
    if(scene?.door) traffic.onDriverPhase?.(scene.v,phases.indexOf(phase) |
      (scene.door.side>0?8:0) | (scene.honked?16:0));
  }
  function enter(phase) { scene.phase = phase; scene.t = 0; publish(phase); }
  function clearPath(x,z,ax,az) {
    const n=Math.ceil(Math.hypot(ax-x,az-z)/.28);
    for(let i=1;i<=n;i++) if(!driverClear(x+(ax-x)*i/n,z+(az-z)*i/n,.28))return false;
    return true;
  }
  function door(v,forced) {
    const fx = Math.sin(v.h), fz = Math.cos(v.h);
    for (const side of [-1,1]) {
      const off = side * (v.ty.W / 2 + .46);
      const x = v.x + off * fz, z = v.z - off * fx;
      const ax = x + fx * (v.ty.L / 2 + .28), az = z + fz * (v.ty.L / 2 + .28);
      if (forced) { if(side===forced)return {x,z,ax,az,side}; continue; }
      if (driverClear ? !clearPath(v.x,v.z,x,z) || !clearPath(x,z,ax,az)
                      : !peds.walkAt(x,z) || !peds.walkAt(ax,az)) continue;
      if (solid?.(x,z,.24) || solid?.(ax,az,.24) || solid?.((ax+x)/2,(az+z)/2,.24)) continue;
      // Check the entire way to the bonnet against neighbouring vehicles.
      if (traffic.vehicles.some(o => o !== v && !o.dead && !o.fly &&
          Math.hypot((x+ax)/2-o.x,(z+az)/2-o.z) < (o.ty.L+v.ty.L)/2 &&
          [0,.5,1].some(k => {
            const dx=x+(ax-x)*k-o.x, dz=z+(az-z)*k-o.z, sn=Math.sin(o.h), cs=Math.cos(o.h);
            return Math.abs(dx*sn+dz*cs)<o.ty.L/2+.28 && Math.abs(dx*cs-dz*sn)<o.ty.W/2+.28;
          }))) continue;
      return {x,z,ax,az,side};
    }
  }
  function eligible(v) {
    return !v.dead && !v.hide && !v.fly && !v.down && !v.stranded && !(v.pinT>0) &&
      !v.driverOut && !v.cop && !v.civ && !v.tour && v.vendorId===undefined && cars.has(v.ty.model);
  }
  // A real contact can interrupt waiting, never a fight, a mission or
  // another driver's exit. No new network event is needed.
  function provoke(v) {
    if (!car.onFoot || !available() || !peds.driverVariant || Math.abs(v.v||0)>2 ||
        Math.hypot(car.x-v.x,car.z-v.z)>6) return;
    if (!scene || scene.phase==='waiting') {
      if (!eligible(v) || (!scene && wait>.4)) return;
      if (scene?.v!==v) start(v);
    }
    if (scene.v===v && scene.phase!=='returning') scene.provoked=true;
  }
  function start(v) {
    const who = identity(v); // seat zero in seatPeople
    scene = {v,vehicleId:v.id,who,phase:'waiting',t:0,patience:3.2 + (who % 22)*.1,grace:0};
  }
  function confront(hit) {
    const s = scene;
    if (!car.onFoot || !s?.actor || s.id == null || s.phase === 'returning') return;
    const a = s.actor;
    if (Math.hypot(car.x-a.x,car.z-a.z) > (hit ? 2.4 : 5.5)) return;
    a.cursing = false;
    if (!challenge(s.id,a.v,hit)) return;
    s.id = null; // The chase, ring transition and cleanup now belong to Sciarra.
    enter('challenge');
    return a;
  }
  // Spectators reproduce the same actor locally. Only the instigator can
  // issue a challenge, score a hit or start a fight. No puppet poses on wire.
  const watching=new Map();
  function drop(r) {
    if(r.actor && peds.puppet(r.id)===r.actor)peds.remove(r.id);
    if(r.v.id===r.vehicleId) r.v.driverOut=false;
    watching.delete(r.key);
  }
  function receive(peer,key,anchor,bits,me) {
    const phase=phases[bits&7], age=(bits>>5)*.25;
    let r=watching.get(key);
    if(!phase || peer.away)return false;
    if(phase==='clear') {
      if(r?.peer===peer)drop(r);
      return true;
    }
    const v=traffic.streetVehicles.get(key);
    if(!v?.inLane || v.dead || v.fly || v.down || v.stranded || v.cop || v.pinT>0 ||
        !cars.has(v.ty.model) || !Number.isFinite(peer.x+peer.z))return false;
    if(r && r.v!==v) {drop(r);r=null;}
    // Simultaneous blocks resolve to the lowest handle on every device.
    if(r && r.peer!==peer && r.peer.handle<peer.handle)return false;
    if(scene?.v===v && scene.door && (me<peer.handle || scene.phase==='challenge'))return false;
    if(!r || r.peer!==peer) {
      if(!r && watching.size>=6)return false;
      const who=identity(v), variant=peds.driverVariant(who);
      if(variant==null || !traffic.alignDriver(v,anchor,peer))return false;
      if(scene?.v===v)clear();
      if(r)drop(r);
      for(const other of watching.values())if(other.peer===peer)drop(other);
      const d=door(v,bits&8?1:-1);
      r={peer,key,v,who,vehicleId:v.id,d};
      if(!peer.fight) {
        const f=phase==='approach'?Math.min(1,age*1.9/(v.ty.L/2+.28)):1;
        r.id=peds.spawnScripted(variant,d.x+(d.ax-d.x)*f,d.z+(d.az-d.z)*f);
        if(r.id<0)return false;
        r.actor=peds.puppet(r.id);
        r.actor.appearanceId=who;
      }
      v.driverOut=true;
      watching.set(key,r);
    }
    r.expires=performance.now()+6500;
    if(phase==='challenge'||phase==='swing') {
      peer.driverWho=r.who;
      peer.driverUntil=performance.now()+5000;
    }
    if(r.phase===phase || !r.actor)return true;
    const a=r.actor, d=r.d;
    r.phase=phase;
    r.time=age;
    a.cursing=phase==='warning'||phase==='angry';
    if(phase==='approach')peds.walkTo(r.id,d.ax,d.az,1.9);
    else if(phase==='returning')peds.walkTo(r.id,d.x,d.z,1.65);
    else if(a.cursing) {
      peds.face(r.id,peer.x,peer.z);
      say(a,...(phase==='warning'?warnings[r.who%warnings.length]:angry(bits&16)));
    }
    return true;
  }
  function observe(dt) {
    const now=performance.now();
    for(const r of watching.values()) {
      const {peer:p,v,actor:a}=r;
      if (p.fight && (r.phase==='challenge'||r.phase==='swing')) r.expires=now+1000;
      if(now>r.expires || p.away || !p.shown || v.dead || v.fly || v.down || v.id!==r.vehicleId ||
          traffic.streetVehicles.get(r.key)!==v || Math.hypot(car.x-v.x,car.z-v.z)>82 ||
          (a && peds.puppet(r.id)!==a)) {drop(r);continue;}
      // The existing spectator ring takes over once the fight appears.
      if(!a)continue;
      if(p.fight) {peds.remove(r.id);r.actor=null;continue;}
      r.time+=dt;
      if(r.phase==='swing')a.fight=r.time<.45?{pose:'slap',phase:r.time/.45}:null;
      if(r.phase==='challenge'||r.phase==='swing') {
        const dx=a.x-p.x,dz=a.z-p.z,d=Math.hypot(dx,dz);
        if(d>1.4 && r.phase==='challenge')peds.walkTo(r.id,p.x+dx/d*1.15,p.z+dz/d*1.15,6.5);
        else peds.face(r.id,p.x,p.z);
      } else if(a.cursing)peds.face(r.id,p.x,p.z);
    }
  }
  const stolen=displacedDrivers({traffic,car,peds,say,driverClear,stolenId,
    caught(s) {
      if (scene || !available() || inChallenge?.()) return false;
      if (!car.onFoot && !pullOver?.(s.actor)) return false;
      if (!challenge(s.id,s.actor.v,false)) return false;
      wait=3;
      return true;
    }
  });
  function taken(v,target,cabin) {
    let existing;
    if (scene?.v===v && scene.vehicleId===v.id) {
      if (scene.id!=null) existing=scene;
      scene=null; wait=2;
    }
    for(const r of watching.values()) if(r.v===v) {
      if (r.actor) existing=r;
      watching.delete(r.key);
    }
    stolen.start(v,existing,target,cabin);
  }
  if(traffic)traffic.driverScenes={
    taken,displaced:stolen.active,
    receive,watching,provoke,
    leave(peer){stolen.leave(peer);for(const r of watching.values())if(r.peer===peer)drop(r);},
    reset(){stolen.reset();for(const r of watching.values())drop(r);}
  };
  function update(dt) {
    if(stolen.active.size)stolen.update(dt);
    if(watching.size)observe(dt);
    if (!scene) {
      if ((wait -= dt) > 0) return;
      wait = .25;
      if (!available() || !traffic?.vehicles || !peds.driverVariant) return;
      let pick, best = 10;
      for (const v of traffic.vehicles) {
        if (!v.playerBlocked || !eligible(v)) continue;
        const d = Math.hypot(car.x-v.x,car.z-v.z);
        if (d < best) { best = d; pick = v; }
      }
      if (pick) start(pick);
      return;
    }
    const s = scene, v = s.v;
    s.t += dt;
    if (v.dead || v.fly || v.hide || v.id !== s.vehicleId || !traffic.vehicles.includes(v)) return clear();
    if (s.phase === 'challenge') {
      if (inChallenge ? !inChallenge() : available() || s.t > 20) clear(30);
      return;
    }
    if (!available() || Math.hypot(car.x-v.x,car.z-v.z) > 24) return clear();
    if (s.phase === 'waiting') {
      if (!eligible(v) || (s.provoked && Math.abs(v.v||0)>2)) return clear(.4);
      if (!s.provoked) {
        s.grace=v.playerBlocked ? 0 : s.grace+dt;
        if (s.grace>.22) return clear(.4);
        if (!v.playerBlocked || s.t < s.patience) return;
      }
      const d = door(v), variant = peds.driverVariant(s.who);
      if (!d || variant == null) return clear(4);
      const id = peds.spawnScripted(variant,d.x,d.z);
      if (id < 0) return clear(4);
      s.id = id;
      s.actor = peds.puppet(id);
      s.actor.appearanceId = s.who;
      s.door = d;
      v.driverOut = true;
      peds.walkTo(id,d.ax,d.az,1.9);
      enter('approach');
      return;
    }
    if (peds.puppet(s.id) !== s.actor) return clear();
    if (s.phase === 'returning') {
      if (s.actor.state !== 'walk' || s.t > 3) clear(20);
      return;
    }
    // Allow time for the player to step out and walk round the bonnet.
    s.grace = v.playerBlocked ? 0 : s.grace + dt;
    const close = car.onFoot && Math.hypot(s.actor.x-car.x,s.actor.z-car.z) < 5.5;
    if ((!close && s.grace > .8) || s.t > 7) {
      s.actor.cursing = false;
      peds.walkTo(s.id,s.door.x,s.door.z,1.65);
      enter('returning');
    } else if (s.phase === 'approach') {
      if (s.actor.state === 'walk') return;
      enter(s.provoked?'angry':'warning');
      s.actor.cursing = true;
      peds.face(s.id,car.x,car.z);
      say(s.actor,...(s.provoked?angry(false):warnings[s.who % warnings.length]));
    } else {
      peds.face(s.id,car.x,car.z);
      if (s.phase === 'warning' && (s.provoked || s.t > (s.honked ? .85 : 2.4))) {
        say(s.actor,...angry(s.honked));
        enter('angry');
      } else if (s.phase === 'angry' && s.t > (s.provoked?.45:1.4) && close) confront(false);
    }
  }
  function horn() {
    if (!scene || scene.honked) return;
    scene.honked = true;
    scene.patience = Math.max(2.3,scene.patience - 2.9);
  }
  return { update, horn, swing(){if(scene?.phase==='challenge')publish('swing');}, strike:()=>confront(true), inspect:()=>scene };
}
