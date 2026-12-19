// Remote avatars reuse the local rig, with their existing seven-byte look.
// The packet indices are the original wardrobe options, *before* lab extras.
import { Sphere,Vector3 } from 'three';
import { createCharacter3D } from '../player/character3d.js';
import wardrobe from '../player/character/wardrobe.json' with {type:'json'};
import { rideVehicle } from '../player/vehicle-rider.js';
import { drawFighter } from '../sciarra/fight-pose.js';
import { readBlow, rollBlow } from '../sciarra/watch.js';
import { unpackLook } from '../sciarra/look-wire.js';

export const avatarsEnabled = new URLSearchParams(location.search).get('driver') !== '2d';

export function playerLook(bytes, name) {
  const spec=unpackLook(bytes,wardrobe);
  if (spec || !name) return spec;
  // A deterministic stand-in while waiting for appearance (or an old peer).
  let seed=2166136261;
  for (const c of name) seed=Math.imul(seed^c.charCodeAt(0),16777619);
  const pick=key=>{
    const list=wardrobe.options[key];
    seed=Math.imul(seed^(seed>>>15),2246822519);
    return list[(seed>>>0)%list.length].id;
  };
  return {body:seed&1?'male':'female', skin:pick('skin'),hair:pick('hair'),
    hairCol:pick('hairCol'),topCol:pick('cloth'),botCol:pick('cloth')};
}

export function remoteDriver(env, r) {
  const model=createCharacter3D(playerLook(r.info[4],r.name));
  const {root}=model;
  root.name='Remote player';
  env.scene.add(root);
  // A conservative joint envelope keeps off-camera avatars out of every
  // pass without recomputing a skinned bounding sphere on the CPU.
  function characterMesh() {
    const body=root.children[0].children[0];
    body.boundingSphere=new Sphere(new Vector3(0,.82,0),2.25);
    body.frustumCulled=true;
    return body;
  }
  let body=characterMesh();
  let previous, lastYaw, swing=-1, elapsed=0, water=false, waterAt=0;
  let event=0, hitAt=0;
  const fight={pose:'guard',phase:0};
  function walk(p,dt,now) {
    const pos=r.model.root.position;
    root.position.copy(pos);
    root.scale.setScalar(1);
    const yaw=p.th-(lastYaw??p.th);
    lastYaw=p.th;
    if (r.fight & 128) {
      // Read the actual last blow, never an interpolated roll byte.
      const code=rollBlow(r.fightRoll || 0);
      if (code!==event) {
        const hit=readBlow(code);
        if (hit && previous===r.model && event>=0) {
          fight.pose=hit.mine ? (hit.kind==='slap'||hit.kind==='kick'?hit.kind:'punch') : 'flinch';
          hitAt=now;
        }
        event=code;
      }
      fight.phase=Math.min(1,(now-hitAt)/365);
      if (fight.phase===1) fight.pose='guard';
      drawFighter(model,dt,p.th,0,fight);
      return;
    }
    event=-1;
    root.rotation.set(0,p.th,p.lean || 0,'YXZ');
    if (now>=waterAt) {
      waterAt=now+140;
      water=!!env.world?.manifest && !env.world.isLand(pos.x,pos.z)
        && (!env.sea?.isWater || env.sea.isWater(pos.x,pos.z));
    }
    const u=swing<0?Infinity:now-swing;
    const phase=u<80?0:u<255?1:u<340?2:-1;
    const turn=dt>0?Math.atan2(Math.sin(yaw),Math.cos(yaw))/dt:0;
    model.foot(dt,p.v,null,turn,water && !(p.h>.6),phase);
  }
  function pose(dt,now,p,distance) {
    const m=r.model, walking=r.type==='foot';
    root.visible=m.root.visible;
    if (!root.visible) return;
    // Distant walkers animate at a reduced cadence. Transforms always
    // follow the interpolated pose, including rolling and banking vehicles.
    elapsed+=dt;
    const changed=previous!==m;
    if (changed) {
      lastYaw=undefined;
      waterAt=0;
      event=-1;
    }
    if (walking) {
      root.position.copy(m.root.position);
      if (!changed && distance>45 && elapsed<(distance>120 ? .125 : .05)) {
        root.rotation.y=p.th;
        return;
      }
      walk(p,Math.min(.15,elapsed),now);
    } else {
      if (m.driverMesh) m.driverMesh.visible=false;
      rideVehicle(model,m,p.steer,now*.001,m.streetId?m.root:null,m.streetId,r.spin);
    }
    previous=m;
    elapsed=0;
    body.castShadow=distance<55;
    model.material.color.setScalar(.45+.55*Math.min(1,(env.sun?.intensity??2.9)/2.9));
  }
  function fade(alpha) {
    const mat=model.material, transparent=alpha<.999;
    if (mat.transparent!==transparent) {
      mat.transparent=transparent;
      mat.forceSinglePass=true;
      mat.needsUpdate=true;
    }
    mat.opacity=alpha;
  }
  return {root, pose, fade, swing(){ swing=performance.now(); },
    change(){ model.setLook(playerLook(r.info[4],r.name)); body=characterMesh(); previous=null; },
    dispose(){ model.dispose(); }};
}
