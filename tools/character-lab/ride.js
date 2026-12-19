import {speeds,turnRate} from '../../src/player/character/locomotion.js'
export const durations={enter:3.1,drive:5,exit:2.7,bail:2.3}
export const gameTiming={enter:durations.enter/2,drive:durations.drive,exit:durations.exit/2,bail:durations.bail/2}
export function sequences({enter,drive,exit,bail}){
 return {ride:1+enter+drive+exit,enter:enter+.6,drive,exit:exit+.6,bail:bail+.95}
}
const unit=x=>Math.max(0,Math.min(1,x))
const move=(a,b,delta)=>a+Math.sign(b-a)*Math.min(delta,Math.abs(b-a))

// Integrate the speed analytically so wheel angle and road markings stay
// identical when playing backwards, seeking, or stepping frame by frame.
export function sample(seq,t,timing){
 let action=seq,local=t,travel=0,speed=0,steer=0
 if(seq==='ride'){
  const rolling=.5+timing.enter,stop=rolling+timing.drive
  action=t<.5?'stand':t<rolling?'enter':t<stop?'drive':'exit'
  local=t-({stand:0,enter:.5,drive:rolling,exit:stop})[action]
  const p=unit((t-rolling)/timing.drive)
  speed=12*Math.sin(Math.PI*p)**2
  travel=30*(p-Math.sin(2*Math.PI*p)/(2*Math.PI))
  steer=Math.sin(2*Math.PI*p)*Math.sin(Math.PI*p)
 }else if(seq==='drive'){
  speed=9;travel=t*speed;steer=.85*Math.sin(t*2*Math.PI/5)
 }else if(seq==='bail'){
  local=t-.45
  if(local<0)action='drive'
  const b=unit(local/.5)
  travel=7*(Math.min(t,.45)+.5*(b-b*b/2))
  speed=7*(1-b)
 }
 return {action,phase:unit(local/(timing[action]||1)),travel,speed,steer}
}

export function start(side){
 return {action:'foot',clip:'Idle',x:1.12*side,z:-.28,yaw:-.86*side,side,
   phase:0,t:0,speed:0,steer:0,travel:0,roadX:0,roadZ:0,angle:0,warning:0}
}
function transition(s,action){
 s.action=action;s.t=s.phase=0
}
export function interact(s){
 if(s.action==='drive'){
  transition(s,Math.abs(s.speed)>1.6?'bail':'exit')
  if(s.action==='exit')s.speed=0
  return
 }
 if(s.action!=='foot'||s.clip==='Jump')return
 if(Math.hypot(Math.abs(s.x)-1.02,s.z+.28)>1.45||Math.abs(s.x)<.84){s.warning=2;return}
 s.side=Math.sign(s.x)
 s.from={x:s.x,z:s.z,yaw:s.yaw}
 transition(s,'approach')
}
export function advance(s,dt,keys,jump,timing){
 const a=s.action
 const turn=+keys.has('left')-keys.has('right'), gas=+keys.has('up')-keys.has('down')
 s.t+=dt
 s.warning-=dt
 if(a==='foot'){
  if(s.clip==='Jump'&&s.t>=1.05){s.clip='Idle';s.t=0}
  if(s.clip!=='Jump'){
   const next=jump?'Jump':gas>0?(keys.has('run')?'Sprint':'Walk'):gas<0?'Backpedal':
    turn>0?'Turn left':turn<0?'Turn right':'Idle'
   if(next!==s.clip){s.clip=next;s.t=0}
   if(!jump)s.speed=gas*speeds[s.clip]
  }
  s.yaw+=turn*dt*turnRate
  const x=s.x+Math.sin(s.yaw)*dt*s.speed,z=s.z+Math.cos(s.yaw)*dt*s.speed
  if(Math.abs(x)>.96||Math.abs(s.z)>1.89)s.x=Math.max(-8,Math.min(8,x))
  if(Math.abs(s.x)>.96||Math.abs(z)>1.89)s.z=Math.max(-8,Math.min(8,z))
 }else if(a==='approach'){
  s.speed=0
  const distance=Math.hypot(s.from.x-s.side*1.02,s.from.z+.28)
  const p=unit(s.t/Math.max(.12,distance/3)),k=p*p*(3-2*p)
  s.x=s.from.x+(s.side*1.02-s.from.x)*k
  s.z=s.from.z+(-.28-s.from.z)*k
  const d=-s.side*.86-s.from.yaw
  s.yaw=s.from.yaw+Math.atan2(Math.sin(d),Math.cos(d))*k
  s.clip=Math.hypot(s.from.x-s.x,s.from.z-s.z)>.14?'Walk':'Idle'
  if(p>=1)transition(s,'enter')
 }else if(a==='drive'){
  s.steer=move(s.steer,turn,dt*4)
  s.speed=move(s.speed,keys.has('jump')?0:gas>0?17:gas<0?-5:0,dt*(keys.has('jump')?18:gas?7:2.6))
  s.angle+=s.steer*Math.max(-1,Math.min(1,s.speed/4))*dt*1.5
 }else{
  s.phase=unit(s.phase+dt/timing[a])
  s.speed=move(s.speed,0,dt*34)
  s.steer=move(s.steer,0,dt*5)
  if(s.phase===1&&a==='enter')transition(s,'drive')
  if(s.phase===1&&(a==='exit'||a==='bail')){
   const far=a==='bail'
   s.x=s.side*(far?1.722:1.02);s.z=far?-1.084:-.28;s.yaw=-.86*s.side
   s.clip='Idle';transition(s,'foot')
  }
 }
 if(a==='drive'||a==='bail'){
  s.travel+=s.speed*dt
  s.roadX+=Math.sin(s.angle)*s.speed*dt
  s.roadZ+=Math.cos(s.angle)*s.speed*dt
 }
}
