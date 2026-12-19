import {params,defaults,clean,opts,labels,extras} from '../../src/player/character/garage.js'
import {build} from '../../src/player/character/parts-original.js'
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
import {motions} from '../../src/player/character/rig.js'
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
import {poseLapa,doorAt} from '../../src/player/character/lapa-motion.js'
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

// Exercise the actual game adapter too. The lab runs at human speeds and
// owns a practice vehicle, while the street has faster gaits and a small van.
import {createCharacter3D} from '../../src/player/character3d.js'
import garage from '../../assets/peds/lpc/driver/driver.json' with {type:'json'}
for(const [key,choices] of Object.entries(garage.options)){
  for(const o of choices)assert(opts[key].some(v=>v.id===o.id),key+': '+o.id)
}
const driver=createCharacter3D(null), node=driver.root
for(const {id:body} of opts.body){
  const old=driver.material
  let disposed=false
  old.addEventListener('dispose',()=>{disposed=true})
  driver.setLook({...defaults,body,hat:'coppola',hair:'wavy',shoes:'boots',top:'bomber'})
  assert(disposed)
  assert.equal(node.children.length,1)
  assert(node.userData.triangles<=512)
  const actor=node.children[0], mesh=actor.children[0], bones=mesh.skeleton.bones
  for(const [name,...args] of [
    ['Idle',0],['Turn left',0,null,2],['Turn right',0,null,-1.2],
    ['Walk',4],['Jog',6],['Sprint',10],['Backpedal',-2],
    ['Jump',4,.5],['Swim',2,null,0,true],['Tread water',0,null,0,true],
    ['Slap',0,null,0,false,1]
  ]) {
    for(let i=0;i<24;i++)driver.foot(1/60,...args)
    assert.equal(node.userData.gait,name)
    assert(bones.every(b=>Math.abs(b.quaternion.lengthSq()-1)<1e-5))
    if(name==='Jump')assert(Math.abs(bones[0].position.y-.807)<.001,'no second jump arc')
  }
  const small={...van.anchors,seat:[0,.704,.155],step:[.568,.268,.396],
    footL:[.138,.482,.518],footR:[-.138,.482,.518]}
  const point=new T.Vector3()
  for(const side of [-1,1]){
    for(let i=0;i<=80;i++){
      const t=i/80, open=doorAt('enter',t)
      van.update({door:side>0?open:0,otherDoor:side<0?open:0})
      assert.equal(driver.ride(small,'enter',t,side),open)
      node.updateMatrixWorld(true)
      // Check the tapered roof crown above a coppola, including door entry.
      for(let j=0;j<mesh.geometry.attributes.position.count;j++){
        mesh.getVertexPosition(j,point).applyMatrix4(mesh.matrixWorld)
        const z=point.z/.86, u=point.x/.86/(.61-.104*(z+.17)/1.094)
        if(Math.abs(u)<1&&z>=-.17&&z<=.924)assert(point.y<.86*(1.865+.072*(1-u*u)))
      }
    }
    driver.ride(small,'bail',1,side)
    assert(Math.abs(actor.position.x-side*1.722)<1e-4)
    assert(Math.abs(actor.position.z+1.084)<1e-4)
  }
  for(const steer of [0,-1,1,1,0]){
    const a=steer*.558
    const {gripL,gripR}=van.anchors
    for(const s of [1,-1]) (s>0?gripL:gripR).splice(0,3,s*.351*Math.cos(a),1.12,.62-s*.351*Math.sin(a))
    driver.ride(van.anchors,'drive',0,1,steer,.5)
    node.updateMatrixWorld(true)
    for(const s of [1,-1]){
      point.set(.081*s,-.251,.065).applyMatrix4(bones[s>0?9:4].matrixWorld)
      assert(point.distanceTo(new T.Vector3(...(s>0?gripL:gripR)))<.008,'grip at full lock')
    }
  }
  driver.foot(.1,4)
  assert.equal(actor.position.lengthSq(),0)
  driver.ride(van.anchors,'drive')
  assert.equal(actor.position.z,.18,'re-enter after walking at same steering angle')
}
driver.dispose()
assert.equal(node.children.length,0)
console.log('Street rig, Garage choices, jump height, small roof and steering contacts passed.')
