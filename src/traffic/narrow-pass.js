// Something stands in the lane of a two-way street (a car somebody stopped, a player) and there is no room for two beside it.
// Whoever has to go over the middle to get round it does so when nobody comes; who comes the other way waits far enough back
// for them to get in again; and after seven seconds the side that waits has its turn. Without this the one that pulled out and
// the one that came stood nose to nose for over a minute.
import { sharedLaneOffset } from './vendor-lanes.js';

const PATIENCE=7000, MERGE=6, REACH=45;
export function narrowPass(){
  const passers=new Set();
  const lane=e=>e.sharedOffset??sharedLaneOffset(e);
  // Is there no room for v, that far over, and o in its own lane?
  const tight=(v,at,o)=>v.ty.W*.5-at>lane(o.route[0])-o.ty.W*.5-.2;
  const opposite=(v,o)=>v.laneDx*o.laneDx+v.laneDz*o.laneDz<-.7;
  // After the way round was chosen (parking-avoidance.js): is this one going over the middle for it, and is it there already?
  function note(v,e,now){
    const at=lane(e)+(v.swerve||0), goal=lane(e)+(v.base||0)+v.desiredOffset;
    v.passAt=at;
    if(!e.ow && !v.held && v.passEnd>0 && goal<v.ty.W*.5){v.passSeen=now;v.passGoal=goal;passers.add(v);}
    else if(now-v.passSeen>4000 || at>=v.ty.W*.5 || e.ow)drop(v);
    v.passOut=passers.has(v) && at<Math.min(v.ty.W*.5,(lane(e)+v.passGoal)*.5+.3);
    if(v.passOut){v.passTurn=false;v.passSince=undefined;}
  }
  function drop(v){if(passers.delete(v)){v.passOut=v.passTurn=false;v.passSince=undefined;}}
  // Metres this one may still drive before it has to wait for the other side.
  function room(v,e,now,active){
    if(e.ow || v.held || !passers.size)return Infinity;
    for(const p of passers)if(p.dead || !p.inLane || p.fly)drop(p);
    let gap=Infinity;
    const half=v.ty.L*.5;
    if(passers.has(v) && !v.passOut && v.passEnd>0){
      let wait=false;
      for(const o of active){
        if(o===v || o.dead || o.fly || !o.inLane || o.held || o.route[0].ow || !opposite(v,o) || !tight(v,v.passGoal,o))continue;
        const dx=o.x-v.x, dz=o.z-v.z, al=dx*v.laneDx+dz*v.laneDz-o.ty.L*.5;
        if(al+o.ty.L<0 || Math.abs(dx*v.laneDz-dz*v.laneDx)>e.w)continue;
        const yields=now-o.yieldAt<400;
        if(al<v.passEnd+1)wait=true;                                                   // beside it now
        else if(yields){if(!v.passTurn && now-o.yieldSince>PATIENCE)wait=true;}        // it let others through and has waited enough
        else if(!v.passTurn && al<v.passEnd+2+Math.max(o.v,3)*((v.passEnd+half)/4+1.5))wait=true;
        if(wait)break;
      }
      if(wait){
        v.passSince??=now;
        if(now-v.passSince>PATIENCE)v.passTurn=true;
        gap=Math.max(0,v.passStart-Math.abs(v.passGoal-v.passAt)*3);
      }
    }
    for(const p of passers){
      if(p===v || !(p.passOut || p.passTurn) || !opposite(p,v) || !tight(p,p.passGoal,v))continue;
      const dx=v.x-p.x, dz=v.z-p.z, al=dx*p.laneDx+dz*p.laneDz-half;
      if(Math.abs(dx*p.laneDz-dz*p.laneDx)>e.w)continue;
      const end=Math.max(0,p.passEnd)+p.ty.L*.5;
      if(al<end-.5 || al>end+REACH)continue;   // in it already: on, and out of the way
      if(!(now-v.yieldAt<400))v.yieldSince=now;
      v.yieldAt=now;
      gap=Math.min(gap,Math.max(0,al-end-MERGE));
    }
    return gap;
  }
  return {note,room,passers};
}
