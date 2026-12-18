import {railTime} from '../online/street-clock.js';
import {centraleParked} from './centrale-parked.js';
import {TRAIN_PATHS} from './train-paths.js';
import {createTrainCar} from './train-model.js';
import {timetable,positionAt,forwardAt,railPoint,CAR_LENGTH} from './train-motion.js';

// The timetable runs independently of visibility. Only materialise a train
// when the player is near it. Reuse each mesh across trips and teleports.
export function createTrains(scene,player,groundY){
  const routes=TRAIN_PATHS.map((path,index)=>{
    const line=timetable(path);
    const phase=line.legs[0].duration*(.32+.14*(index%4));
    return {line,name:path.name,time:phase,phase,
      centre:{},cars:[],near:null,visible:false};
  });
  const fore={},aft={};
  function align(car,line,s){
    // Use the bogie positions to determine pitch on changing grades.
    railPoint(line,s+6.6,fore);railPoint(line,s-6.6,aft);
    const y1=groundY(fore.x,fore.z),y0=groundY(aft.x,aft.z);
    car.position.set((fore.x+aft.x)*.5,(y1+y0)*.5+.13,(fore.z+aft.z)*.5);
    car.rotation.set(-Math.atan2(y1-y0,13.2),Math.atan2(fore.x-aft.x,fore.z-aft.z),0,'YXZ');
  }
  const updateParked=centraleParked(scene,player,align);
  function update(dt){
    updateParked();
    const now=railTime();
    for(const r of routes){
      r.time=(now===null?r.time+dt:now+r.phase)%r.line.period;
      const d=positionAt(r.line,r.time);
      const moved=d!==r.distance;
      if(moved)railPoint(r.line,d,r.centre);
      r.distance=d;
      const dx=player.x-r.centre.x,dz=player.z-r.centre.z;
      const dist2=dx*dx+dz*dz;
      if(dist2> (r.visible?360*360:330*330)){
        if(r.visible)for(const c of r.cars)c.visible=false;
        r.visible=false;
        continue;
      }
      if(!r.cars.length){
        for(const type of ['front','middle','rear']){
          const c=createTrainCar(type);
          c.name=r.name+' '+type;
          r.cars.push(c);scene.add(c);
        }
      }
      const forward=forwardAt(r.line,r.time);
      if(r.forward!==forward){
        r.cars[0].userData.setLeading(forward);
        r.cars[2].userData.setLeading(!forward);
        r.forward=forward;
      }
      const near=dist2<(r.near?165*165:140*140);
      if(!moved && r.visible && near===r.near)continue;
      for(let i=0;i<3;i++){
        const car=r.cars[i],s=d+(1-i)*CAR_LENGTH;
        if(near!==r.near)car.userData.setDetail(near);
        car.visible=true;
        if(moved || !r.visible)align(car,r.line,s);
      }
      r.visible=true;r.near=near;
    }
  }
  return {update,routes};
}
