import {params,defaults,clean,opts,labels,extras} from './garage.js'
import {build} from './parts-original.js'
import * as T from 'three'
let max=0,min=999,n=0
function check(sp){
 const m=build(T,params(clean({...defaults,...sp})))
 const geo=m.children[0].geometry
 if(!Object.values(geo.attributes).every(attr=>attr.array.every(Number.isFinite)))throw Error(JSON.stringify(sp))
 max=Math.max(max,m.userData.triangles);min=Math.min(min,m.userData.triangles);n++
}
for(const body of opts.body)for(const hair of opts.hair)for(const hat of opts.hat)for(const bottom of opts.bottom)for(const shoes of opts.shoes)for(const old of [false,true])for(const top of opts.top)check({body:body.id,hair:hair.id,hat:hat.id,bottom:bottom.id,shoes:shoes.id,old,top:top.id,leather:true,chain:true,tattoo:true,scarf:true,earring:true})
console.log({n,min,max})

// Verify shared clip bindings and skin transforms on both body shapes.
import {motions} from './rig.js'
import assert from 'node:assert/strict'
for(const {id:body} of opts.body){
 const root=build(T,params(clean({...defaults,body,hat:'cap',bottom:'skirt',hair:'pony'})))
 const mesh=root.children[0],mixer=new T.AnimationMixer(root)
 assert.equal(mesh.skeleton.bones.length,13)
 for(const clip of motions(T)){
  for(const track of clip.tracks)assert(root.getObjectByName(track.name.split('.')[0]))
  const action=mixer.clipAction(clip).play()
  let moved=false
  for(const time of [0,.11,.25,.5]){
   mixer.setTime(time)
   root.updateMatrixWorld(true)
   const positions=mesh.geometry.attributes.position
   const point=new T.Vector3(),rest=new T.Vector3()
   for(let i=0;i<positions.count;i++){
    rest.fromBufferAttribute(positions,i)
    mesh.applyBoneTransform(i,point.copy(rest))
    assert(Number.isFinite(point.lengthSq()))
    if(point.distanceTo(rest)>.01)moved=true
   }
  }
  assert(moved,clip.name)
  action.stop()
 }
}

import {makeLapa} from './lapa.js'
import {poseLapa,doorAt} from './lapa-motion.js'
import {sequences,sample,start,advance,interact,durations,gameTiming} from './ride.js'
assert(max<=512)
const van=makeLapa(T)
for(const timing of [gameTiming,durations])for(const side of [-1,1]){
 for(const {id:body} of opts.body){
  const actor=build(T,params(clean({...defaults,body,hat:'cap',top:'bomber'})))
  for(const [seq,duration] of Object.entries(sequences(timing))){
   let travel=0
   for(let i=0;i<=100;i++){
    const state=sample(seq,duration*i/100,timing)
    const {action,phase,steer}=state,open=doorAt(action,phase)
    assert(open>=0&&open<=1&&state.travel>=travel-1e-8)
    travel=state.travel
    van.update({door:side>0?open:0,otherDoor:side<0?open:0,steer,travel})
    poseLapa(T,actor,van.anchors,{...state,side})
    actor.updateMatrixWorld(true)
    const mesh=actor.children[0],v=new T.Vector3()
    for(let j=0;j<mesh.geometry.attributes.position.count;j++){
     mesh.getVertexPosition(j,v).applyMatrix4(mesh.matrixWorld)
     assert(Number.isFinite(v.lengthSq())&&v.y>-.025,[body,side,seq,i,v.y].join(' '))
     if(action==='drive')assert(v.y<1.846)
    }
   }
  }
 }
 for(const hz of [20,60,120]){
  const s=start(side)
  const go=(seconds,...names)=>{
   const keys=new Set(names)
   for(let i=0;i<seconds*hz;i++)advance(s,1/hz,keys,false,timing)
  }
  interact(s);go(4);assert.equal(s.action,'drive')
  go(2,'up','left');assert(s.travel>10&&s.angle>0)
  go(1,'jump');interact(s);assert.equal(s.action,'exit')
  go(3);assert.equal(s.action,'foot')
  interact(s);go(4);go(1,'up');interact(s);assert.equal(s.action,'bail')
  go(3);assert.equal(s.action,'foot');assert.equal(s.side,side)
  go(3,'up','run');interact(s);assert.equal(s.action,'foot')
 }
}
console.log('Both doors and bodies passed 4,040 pose checks. Free play passed at 20, 60 and 120 Hz.')
