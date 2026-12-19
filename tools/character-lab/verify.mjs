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
