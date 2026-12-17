import * as THREE from 'three';
import {CENTRALE_TRACKS} from './centrale-data.js';
import {createTrainCar} from './train-model.js';
import {CAR_LENGTH, timetable} from './train-motion.js';

// Track numbers are one-based. Keep 6 clear for the arriving train.
// Count and distance from the buffers are scenery choices, not a timetable.
const sidings=[[1,4,12],[3,3,34],[4,6,6],[5,4,21],[7,5,11],[8,3,45],[10,5,28]];

function batch(type,count){
  const sample=createTrainCar(type),body=sample.children[0];
  const mesh=new THREE.InstancedMesh(body.geometry,body.material,count);
  mesh.name='Palermo Centrale parked '+type;
  // Powered down. The moving train alone carries white and red marker lights.
  mesh.userData.setDetail=near=>{
    sample.userData.setDetail(near);
    mesh.geometry=body.geometry;
    mesh.boundingSphere=null;
  };
  return mesh;
}

function parkedFleet(scene,align){
  const fleet=new THREE.Group(),pivot=new THREE.Object3D();
  fleet.name='Palermo Centrale parked trains';
  const cabs=batch('front',sidings.length*2);
  const cars=batch('middle',sidings.reduce((n,[,count])=>n+count-2,0));
  let a=0,b=0;
  for(const [track,count,gap] of sidings){
    const rail=CENTRALE_TRACKS[track-1],points=[];
    for(let j=0;j<rail.length;j+=2)points.push([rail[j],rail[j+1]]);
    const line=timetable({points},count);
    if(gap+count*CAR_LENGTH>line.end)throw Error('Short siding '+track);
    for(let i=0;i<count;i++){
      align(pivot,line,gap+(i+.5)*CAR_LENGTH);
      if(!i)pivot.rotateY(Math.PI);
      pivot.updateMatrix();
      if(i===0||i===count-1)cabs.setMatrixAt(a++,pivot.matrix);
      else cars.setMatrixAt(b++,pivot.matrix);
    }
  }
  fleet.add(cabs,cars);
  scene.add(fleet);
  return fleet;
}

export function centraleParked(scene,player,align){
  let fleet,near;
  return ()=>{
    const dx=player.x-592,dz=player.z-786,d2=dx*dx+dz*dz;
    if(d2>(fleet?.visible?425*425:390*390)){
      if(fleet)fleet.visible=false;
      return;
    }
    if(!fleet)fleet=parkedFleet(scene,align);
    fleet.visible=true;
    const detail=d2<(near?175*175:150*150);
    if(near===detail)return;
    near=detail;
    for(const part of fleet.children)part.userData.setDetail(near);
  };
}
