// Scale from the soles, counter-scaling the head so hair and facial features
// keep their proportions. Blend back to the shared contact rig when seated.
export const TALL_SCALE = 1.16
export function setStature(mesh, standing){
  if(!mesh.userData.tall)return
  mesh.scale.y=1+(TALL_SCALE-1)*standing
  mesh.skeleton.bones[2].scale.y=1/mesh.scale.y
}

// One joint order for every look. Pivots follow the generated landmarks.
export function bindDriver(T, mesh, parts, arm, hip) {
  const bones=[], pos=mesh.geometry.attributes.position
  function joint(name,parent,x,y,z){
    const b=new T.Bone()
    b.name=name
    b.position.set(x,y,z)
    parent.add(b)
    bones.push(b)
    return b
  }
  const root=joint('Hips',mesh,0,.82,0)
  const spine=joint('Chest',root,0,.18,0)
  joint('Head',spine,0,.29,0)
  for(const d of [-1,1]){
    const side=d<0?'R':'L'
    const shoulder=joint('Arm'+side,spine,d*arm,.25,0)
    joint('Elbow'+side,shoulder,d*.143,-.232,.009)
    const thigh=joint('Thigh'+side,root,d*hip,-.006,0)
    const knee=joint('Knee'+side,thigh,d*hip*.08,-.314,.006)
    joint('Ankle'+side,knee,d*hip*.1,-.399,-.006)
  }
  const indices=[],weights=[]
  for(let i=0;i<pos.count;i++){
    const key=parts[i],y=pos.getY(i),base=pos.getX(i)>0?8:3
    let a=2,b=2,w=1
    if(key.startsWith('arm')||key==='skin'&&y<1){
      a=base;b=base+1;w=(y-.94)/.16
    }else if(key.startsWith('leg')){
      a=base+2;b=base+3;w=(y-.42)/.16
    }else if(key==='shoe') a=base+4
    else if(key==='torso'){a=1;b=0;w=(y-.9)/.3}
    else if(key==='cloth'){a=base+2;b=0;w=(.79-y)/.255}
    w=Math.max(0,Math.min(1,w))
    indices.push(a,b,0,0);weights.push(w,1-w,0,0)
  }
  mesh.geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4))
  mesh.geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
  mesh.bind(new T.Skeleton(bones))
  mesh.frustumCulled=false
}

import {locomotion} from './locomotion.js'
export function motions(T,street=false){
  const clips=locomotion(T,street)
  function clip(name,times,pose){
    const frames=times.map(pose),tracks=[]
    for(const key of Object.keys(frames[0])){
      const data=frames.flatMap(f=>new T.Quaternion().setFromEuler(new T.Euler(...f[key])).toArray())
      tracks.push(new T.QuaternionKeyframeTrack(key+'.quaternion',times,data))
    }
    clips.push(new T.AnimationClip(name,-1,tracks))
  }
  clip('Seat',[0,1],()=>({
    ThighR:[-1.42,0,-.1],ThighL:[-1.42,0,.1],KneeR:[1.15,0,0],KneeL:[1.15,0,0],
    ArmR:[-.69,0,.38],ArmL:[-.69,0,-.38],ElbowR:[-.97,0,0],ElbowL:[-.97,0,0]
  }))
  // Game timing from src/sciarra/slap.js. The extra rest is preview-only.
  clip('Slap',[0,.055,.11,.18,.34,1.2],(_,i)=>{
    const y=[0,-.32,.45,.5,0,0][i]
    return {Chest:[0,y,0],Head:[0,-y,0],
      ArmR:[[0,-1.15,-1.56,-1.3,0,0][i],[0,-.95,.26,.78,0,0][i],.22],
      ElbowR:[[-.14,-.83,-.05,-.4,-.14,-.14][i],0,0]}
  })
  return clips
}
