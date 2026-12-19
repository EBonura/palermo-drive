import { tumbleAngle } from '../core/impact.js';
// The simulation owns the ballistic root. Integrate the loose joints in
// root space, at fixed ticks, even if a late packet skips half the flight.
// State is per active impact slot, never per pedestrian in the city.
export function createTumble() {
  return { angles:new Float32Array(10), speeds:new Float32Array(10), tick:-1 };
}

export function tumble(state,bones,airTime,duration,roll,identity) {
  const {angles:q,speeds:v}=state;
  const tick=Math.floor(Math.max(0,Math.min(airTime,duration,4))*60);
  const spin=roll<0 ? -1 : 1;
  if (state.id!==identity || state.duration!==duration || state.spin!==spin || state.tick>tick || state.tick<0) {
    state.id=identity;
    state.spin=spin;
    state.duration=duration;
    state.tick=0;
    let seed=(identity|0)^0x51f23;
    for (let j=0;j<10;j++) {
      seed=(Math.imul(1664525,seed)+1013904223)>>>0;
      q[j]=0;
      v[j]=(8+seed/4294967296*12)*(j%5 ? impulse[j%5] : -spin)*(j<5?1:.66);
    }
  }
  // Shoulder pitch, spread, elbow, thigh and knee for each side.
  const speed=spin*tumbleAngle(duration)/Math.max(.2,duration);
  while (state.tick<tick) {
    const gravity=Math.sin(++state.tick*speed/60);
    for (let j=0;j<10;j++) {
      const joint=j%5;
      const target=rest[joint]+force[joint]*gravity*(j<5?1:.65);
      v[j]+=(72*(target-q[j])-5*v[j])/60;
      q[j]+=v[j]/60;
      if (q[j]<low[joint] || q[j]>high[joint]) {
        q[j]=Math.max(low[joint],Math.min(high[joint],q[j]));
        v[j]*=-.42;
      }
    }
  }
  const w=Math.max(0,Math.min(1,(duration-airTime)*6));
  bones[0].position.set(0,.82,0);
  bones[0].rotation.set(0,0,0);
  bones[1].rotation.set(.13*w*q[3],.16*w*(q[0]-q[5]),0);
  bones[2].rotation.set(-.24*w*q[0],0,.18*w*q[8]);
  for (let i=0;i<=5;i+=5) {
    const sign=i===0?-1:1, j=i+3;
    bones[j].rotation.set(-.15+w*q[i],0,sign*(.44+w*q[i+1]));
    bones[j+1].rotation.set(w*q[i+2],0,0);
    bones[j+2].rotation.set(w*q[i+3],0,sign*.23*w);
    bones[j+3].rotation.set(w*q[i+4],0,0);
    bones[j+4].rotation.set(-.25*w*q[i+4],0,0);
  }
}
const impulse=[0,1,-1,-1,1];
const rest=[-.32,.84,-.67,-.63,.96], force=[1.7,.26,-.48,1.1,.52];
const low=[-2.65,-.22,-2.32,-1.85,0], high=[1.15,1.96,0,.6,2.19];
