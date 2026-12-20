import {setStature} from './rig.js'
// Sample the whole interaction in vehicle coordinates. No animation events or
// cached progress: a scrub, a wardrobe swap and straight playback must agree.
const clamp=x=>Math.max(0,Math.min(1,x))
function ease(t,a,b){
  const x=clamp((t-a)/(b-a))
  return x*x*(3-2*x)
}
// Monotone tangents let a stride run through its intermediate poses without
// overshooting planted feet or introducing a pause at every keyframe.
function tangent(a,b,c,j){
  if(!a || !c)return 0
  const u=(b[j]-a[j])/(b[0]-a[0]),v=(c[j]-b[j])/(c[0]-b[0])
  return u*v<=0?0:2*u*v/(u+v)
}
function curve(t,keys){
  for(let i=1;i<keys.length;i++){
    const a=keys[i-1], b=keys[i]
    if(t>b[0]) continue
    const dt=b[0]-a[0], u=clamp((t-a[0])/dt), k=u*u*(3-2*u)
    return b.slice(1).map((v,index)=>{
      const j=index+1
      const start=tangent(keys[i-2],a,b,j), end=tangent(a,b,keys[i+1],j)
      return a[j]+(v-a[j])*k+dt*u*(1-u)*((1-u)*start-u*end)
    })
  }
  return keys.at(-1).slice(1)
}

// Enter and exit share the same planted contacts. On a bail the driver lets
// go of the rail early and the door swings closed by itself.
function transfer(action,phase){
  if(action==='drive')return 1
  if(action==='exit')return 1-phase
  if(action==='enter')return phase
  if(action==='bail')return 1-.47*clamp(phase/.30)
  return 0
}
export function doorAt(action,phase){
  const p=transfer(action,phase)
  const open=ease(p,.135,.33)*(1-ease(p,.65,.89))
  return action==='bail'?open*(1-ease(phase,.39,.64)):open
}
export function stageAt(action,phase){
  const stages={
    enter:[[.135,'Reach for handle'],[.33,'Open door'],[.525,'Step up'],[.65,'Climb in'],[.81,'Slide into seat'],[.89,'Pull door shut'],[1,'Take handlebars']],
    exit:[[.11,'Release bars'],[.35,'Open door'],[.48,'Find step'],[.67,'Step down'],[.865,'Close door'],[1,'Stand clear']],
    bail:[[.21,'Push door open'],[.33,'Jump clear'],[.56,'Tuck and roll'],[.73,'Land'],[1,'Get up']]
  }
  return stages[action]?.find(([end])=>phase<=end)?.[1] || (action==='drive'?'Drive':'Stand by door')
}

// Solve in the parent frame of the proximal joint. An elbow has no hand bone
// on the small rig, so its final link ends exactly at the glove/palm centre.
function reach(T,a,b,tip,target,pole,sole){
  const axis=target.clone().sub(a.position)
  const len1=b.position.length(), len2=tip.length(), distance=axis.length()
  if(distance<1e-6)return
  axis.multiplyScalar(1/distance)
  const d=Math.min(len1+len2-.00001,Math.max(Math.abs(len1-len2)+.00001,distance))
  const along=(d*d+len1*len1-len2*len2)/(2*d)
  const joint=pole.addScaledVector(axis,-axis.dot(pole)).normalize()
    .multiplyScalar(Math.sqrt(Math.max(0,len1*len1-along*along))).addScaledVector(axis,along)
  a.quaternion.setFromUnitVectors(b.position.clone().normalize(),joint.clone().normalize())
  const back=a.quaternion.clone().invert()
  b.quaternion.setFromUnitVectors(tip.clone().normalize(),axis.multiplyScalar(d).sub(joint).applyQuaternion(back).normalize())
  if(sole){
    sole.bone.quaternion.copy(b.quaternion).invert().multiply(back).multiply(sole.rotation)
  }
}

function place(character,hips,at){
  character.position.copy(hips.position).applyQuaternion(character.quaternion).negate().add(at)
}
// As the outer grip swings away the driver reaches with the shoulder
// before the elbow locks. This also runs on straight stretches for breath.
export function drivePitch(turn,time) {
  return .29*turn*turn+.009*Math.sin(3*time)
}
export function poseLapa(T,character,anchors,{action,phase=0,side=1,steer=0,time=0}){
  const mesh=character.children[0], bones=mesh.skeleton.bones
  const [hips,chest,head]=bones
  hips.position.set(0,.82,0)
  const V=(x,y,z)=>new T.Vector3(x,y,z)
  const mirrored=a=>V(side*a[0],a[1],a[2])
  const p=transfer(action,clamp(phase))
  setStature(mesh,action==='bail'?ease(phase,.55,1):1-ease(p,0,.31))
  const [ex,ground,ez]=anchors.exit, [sx,sy,sz]=anchors.seat
  const [stepX,stepY,stepZ]=anchors.step
  const drive=ease(p,.9,1)
  const turn=steer*drive
  // The smaller Lapa 50 has a lower roof and seat. Crouch while
  // crossing its threshold, keeping both shoe targets on the step.
  const duck=Math.max(0,.90-sy)
  const [x,y,z,yaw,lean,twist,bank,look]=curve(p,[
    // hip XYZ, yaw, chest pitch, chest yaw, lean towards door, gaze
    [0,ex,ground+.819,ez,-.86,.035,0,0,0],
    [.135,ex-.055,.727,ez+.011,-.74,.295,-.03,.035,-.08],
    [.29,ex+.035,.783,ez+.029,-.21,.165,.13,.08,.20],
    [.40,.971,.711,-.02,-.18,.31,-.12,.02,-.13],
    [.53,.903,.80,.203,-.56,.41,-.23,.03,-.44],
    [.65,.645,.945-.55*duck,.280,-.27,.79,.27,.145,.08],
    [.74,.402,.922-1.12*duck,.275,.11,.72,.24,.24,.27],
    [.83,.124,.919-1.16*duck,.187,.12,.39,.23,.15,.29],
    [.89,.037,sy,sz,.05,.32,.15,.13,.21],
    [1,sx,sy,sz,0,.144,0,0,0]
  ])
  for(const b of bones)b.quaternion.identity()
  character.rotation.set(0,side*yaw,0)
  const center=mirrored([x,y,z])
  place(character,hips,center)
  const reachPitch=drive*drivePitch(turn,time)
  chest.rotation.set(lean+reachPitch,side*twist+.42*turn,-side*bank-.10*turn,'YXZ')
  head.rotation.set(-.66*(lean+reachPitch)+.09*Math.sin(Math.PI*p),side*look-.04*turn,side*.4*bank+.06*turn,'YXZ')
  const unturn=character.quaternion.clone().invert()
  const toHips=point=>point.sub(center).applyQuaternion(unturn)
  const toChest=point=>toHips(point).sub(chest.position).applyQuaternion(chest.quaternion.clone().invert())

  for(const sign of [-1,1]){
    const outer=sign===side, i=sign===1?8:3
    const arm=bones[i], elbow=bones[i+1], thigh=bones[i+2], knee=bones[i+3], ankle=bones[i+4]
    const foot=sign===1?anchors.footL:anchors.footR
    const rest=V(sign*.155,.101,0).applyAxisAngle(V(0,1,0),-.86*side)
    const start=[0,ex+side*rest.x,ground+.101,ez+rest.z,-.86,0]
    const end=[outer?.84:.80,side*foot[0],foot[1],foot[2],0,0]
    const step=[outer?.697:.53,stepX,stepY+.101,stepZ,0,0]
    const leg=curve(p,outer?[
      start,[.28,...start.slice(1)],[.34,1.108,.199,.026,-.31,.16],
      [.40,1.036,.101,.251,-.23,0],[.535,1.036,.101,.251,-.23,0],
      [.624,.94,.347,.295,-.20,.28],[.67,.789,.449,.394,-.10,.14],step,
      [.75,.48,.569,.527,.07,-.09],end
    ]:[
      start,[.392,...start.slice(1)],[.465,.813,.44,.062,-.54,-.19],step,
      [.625,...step.slice(1)],[.684,.376,.561,.536,-.43,-.11],
      [.745,.018,.556,.619,-.09,-.08],end
    ])
    const rotation=new T.Quaternion().setFromEuler(new T.Euler(leg[4],side*(leg[3]-yaw),0,'YXZ'))
    reach(T,thigh,knee,ankle.position,toHips(mirrored(leg)),V(.13*sign,.08,1),{bone:ankle,rotation})

    const palm=V(sign*.081,-.251,.065)
    const restHand=V(sign*.067,-.508,.085).add(arm.position)
    const aim=restHand.applyQuaternion(chest.quaternion).add(chest.position).applyQuaternion(character.quaternion).add(center)
    if(outer){
      const handle=mirrored(anchors.handle)
      aim.lerp(handle,ease(p,.018,.13)*(1-ease(p,.22,.302)))
      const rail=mirrored(anchors.rail||[.51,.92,.45])
      aim.lerp(rail,ease(p,.355,.60)*(1-ease(p,.89,.987)))
    }else{
      // Brace against the bench while transferring weight onto the step.
      aim.lerp(mirrored([.274,.935,.277]),ease(p,.356,.556)*(1-ease(p,.606,.724)))
    }
    const grip=V(...(sign===1?anchors.gripL:anchors.gripR))
    aim.lerp(grip,outer?ease(p,.89,1):ease(p,.644,.827))
    reach(T,arm,elbow,palm,toChest(aim),V(.66*sign,-1,-.45))
  }
  if(action==='bail' && phase>.30)tumble(T,character,mesh,center,phase,side)
}

// A rolling exit starts on the running board. Use the same seated/door
// motion, tuck into a backwards roll, then get the shoes under the hips.
function tumble(T,character,mesh,center,t,side){
  const b=mesh.skeleton.bones, hips=b[0]
  const lift=ease(t,.30,.43), recover=ease(t,.74,.985)
  const spin=-2*Math.PI*ease(t,.375,.779)
  const outward=ease(t,.30,.611)
  center.x+=side*.819*outward
  center.z-=1.287*ease(t,.351,.788)
  center.y+=.139*lift-.708*ease(t,.473,.664)+.158*ease(t,.65,.775)+.43*recover
  character.rotation.set(spin,side*(-.56*(1-lift)-.86*recover),-side*.21*Math.sin(Math.PI*outward),'YXZ')
  place(character,hips,center)
  function blend(bone,x,y,z){
    bone.quaternion.slerp(new T.Quaternion().setFromEuler(new T.Euler(x,y,z)),lift)
  }
  const curl=ease(t,.413,.55)*(1-ease(t,.722,.94))
  blend(b[1],(.38+.62*curl)*(1-recover)+.035*recover,0,0)
  blend(b[2],.44*curl-.16*lift*(1-recover)-.023*recover,0,0)
  for(const d of [-1,1]){
    const i=d===1?8:3
    const kick=d*side
    const knee=1.05+1.08*curl+kick*.275
    const thigh=-.48-.99*curl+kick*.37
    blend(b[i],-.75-.83*curl,.14*d,d*(.73-.70*curl))
    blend(b[i+1],-1.07*curl,0,0)
    blend(b[i+2],thigh,0,.13*d)
    blend(b[i+3],knee,0,0)
    blend(b[i+4],-thigh-knee,0,0)
    if(t>.72){
      const stand=ease(t,.72,.85)
      const q=b.slice(i,i+5).map(o=>o.quaternion.clone())
      const hand=new T.Vector3(d*.067,-.508,.085).add(b[i].position)
      hand.z+=.29*(1-recover)
      reach(T,b[i],b[i+1],new T.Vector3(d*.081,-.251,.065),hand,new T.Vector3(.66*d,-1,-.45))
      const foot=new T.Vector3(d*.155,.101-center.y,0)
      reach(T,b[i+2],b[i+3],b[i+4].position,foot,new T.Vector3(.13*d,.08,1),{bone:b[i+4],rotation:new T.Quaternion()})
      q.forEach((from,j)=>b[i+j].quaternion.slerp(from,1-stand))
    }
  }
  // Footwear and hats change the support height. Use the actual skinned
  // silhouette for the short contact phase, rather than a fixed roll radius.
  if(t>.41 && t<.985){
    character.updateWorldMatrix(true,true)
    mesh.updateMatrixWorld(true)
    const v=new T.Vector3(), attr=mesh.geometry.attributes.position
    let low=Infinity
    for(let index=0;index<mesh.rollPoints.length;index++){
      const i=mesh.rollPoints[index]
      mesh.applyBoneTransform(i,v.fromBufferAttribute(attr,i))
      low=Math.min(low,v.applyQuaternion(character.quaternion).y+character.position.y)
    }
    character.position.y+=Math.max(0,.001-low)
  }
}
