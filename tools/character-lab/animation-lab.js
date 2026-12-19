import * as T from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {speeds,turnRate,waterline} from '../../src/player/character/locomotion.js'
import {makeLapa} from './lapa.js'
import {poseLapa,doorAt,stageAt} from '../../src/player/character/lapa-motion.js'
import {sequences,sample,start,advance,interact,durations,gameTiming} from './ride.js'
import {createStage} from './stage.js'

const $=id=>document.getElementById(id)
const pressed=(b,value)=>b.setAttribute('aria-pressed',String(value))
function icon(id,label,path){
 const b=$(id)
 b.title=label
 b.setAttribute('aria-label',label)
 b.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+path+'"/></svg>'
}
function buttons(id,items,click){
 for(const [key,label] of Object.entries(items)){
  const b=document.createElement('button')
  b.textContent=label;b.value=key;b.onclick=()=>click(key);$(id).append(b)
 }
}
function active(id,value){
 for(const b of $(id).children)pressed(b,b.value===value)
}
export function createLab(canvas,clips){
 const scene=new T.Scene(),stage=createStage(scene),u=stage.uniforms
 const van=makeLapa(T)
 scene.add(van.root)
 const renderer=new T.WebGLRenderer({canvas,antialias:true})
 const camera=new T.PerspectiveCamera(29,1,.03,80)
 const orbit=new OrbitControls(camera,canvas)
 orbit.enablePan=false;orbit.minDistance=.65;orbit.maxDistance=15
 orbit.maxPolarAngle=1.68
 const up=new T.Vector3(0,1,0),target=new T.Vector3(),delta=new T.Vector3()
 const byName=Object.fromEntries(clips.map(c=>[c.name,c]))
 const keys=new Set()
 let actor,mixer,anim,wire=false,close=false,cut=false,loop=true,auto=true
 let mode='van',seq='ride',clip='Walk',playing=false,t=0,side=1,live=start(side),jump=false
 let chase=false,dirty=true,resetView=true,last=0,cycles=0
 let timing=gameTiming,sequence=sequences(timing)
 const wet=()=>mode==='move'&&(clip==='Swim'||clip==='Tread water')
 const duration=()=>mode==='move'?byName[clip]?.duration||1:sequence[seq]
 function resize(){
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  renderer.setPixelRatio(Math.min(devicePixelRatio,2))
  renderer.setSize(w,h,false);camera.aspect=w/h
  camera.updateProjectionMatrix()
  stage.resize(camera.aspect);dirty=true
 }
 const observer=new ResizeObserver(()=>{resize();resetView=true})
 observer.observe(canvas)
 orbit.addEventListener('change',()=>{dirty=true})
 function follow(enabled){
  chase=enabled;pressed($('follow'),chase)
 }
 orbit.addEventListener('start',()=>follow(false))
 function frameCamera(dt){
  const walking=mode==='move',free=mode==='live'
  if(close)actor.getObjectByName('Head').localToWorld(target.set(0,.17,0))
  else if(walking)target.set(0,wet()?.15:clip==='Jump'?1.24:.91,0)
  else if(free&&['foot','approach'].includes(live.action)){
   const blend=T.MathUtils.smoothstep(Math.hypot(live.x,live.z),1.2,3.2)
   target.set(T.MathUtils.lerp(side*.35,live.x,blend),.98,T.MathUtils.lerp(0,live.z,blend))
  }
  else target.set(side*(seq==='bail'&&!free?.47:.27),1.0,0)
  delta.subVectors(target,orbit.target)
  if(free&&!resetView&&!close)delta.multiplyScalar(1-Math.exp(-8*dt))
  orbit.target.add(delta)
  camera.position.add(delta)
  if(resetView){
   const dist=close?1.76:walking?(wet()?2.95:clip==='Jump'?6.15:4.72):Math.max(6.45,8.7/camera.aspect)
   const dir=walking?[.38,.13,1]:close?[.45*side,.14,1]:[side*1.34,.285,1]
   camera.position.set(...dir).setLength(dist).add(orbit.target)
   resetView=false
  }
  if(free&&chase){
   const heading=['foot','approach'].includes(live.action)?live.yaw:0
   const offset=delta.subVectors(camera.position,orbit.target)
   const da=heading+Math.PI-Math.atan2(offset.x,offset.z)
   offset.applyAxisAngle(up,Math.atan2(Math.sin(da),Math.cos(da))*(1-Math.exp(-6*dt)))
   camera.position.copy(orbit.target).add(offset)
  }
  orbit.update()
 }
 function release(){
  mixer.stopAllAction()
  actor.children[0].skeleton.pose()
  anim=null
 }
 function move(name,time,x,y,z,yaw){
  actor.position.set(x,y,z);actor.rotation.set(0,yaw,0,'XYZ')
  if(anim?.getClip().name!==name){
   release()
   if(name==='Rest')return
   anim=mixer.clipAction(byName[name]).play()
  }
  anim.time=time%anim.getClip().duration
  mixer.update(0)
 }
 function render(dt){
  const walking=mode==='move',free=mode==='live'
  van.root.visible=stage.van.visible=!walking
  u.water.value=wet()?1:0
  u.time.value=t;u.angle.value=0
  let label=clip,velocity=null
  if(walking){
   const gaitTime=cycles*duration()+t
   const d=(speeds[clip]||0)*gaitTime
   const a=clip.startsWith('Turn')?turnRate*gaitTime*(clip.endsWith('left')?1:-1):0
   if(clip.startsWith('Strafe'))u.scroll.value.set(clip.endsWith('left')?d:-d,0)
   else u.scroll.value.set(0,clip==='Backpedal'?-d:d)
   move(clip,t,0,wet()?-waterline:0,0,a)
  }else{
   const state=free?live:sample(seq,t,timing)
   const {action,phase,speed,travel}=state
   const steer=free||auto?state.steer:Number($('steer').value)*(action==='drive'?1:0)
   if(free){
    u.angle.value=live.angle;u.scroll.value.set(live.roadX,live.roadZ)
   }else{
    u.scroll.value.set(0,travel)
    if(auto)$('steer').value=steer
   }
   const open=doorAt(action,phase)
   van.update({door:side>0?open:0,otherDoor:side<0?open:0,steer,travel})
   if(action==='foot'||action==='approach'){
    move(live.clip,live.t,live.x,0,live.z,live.yaw)
    label=live.warning>0?'Move closer to a door':action==='foot'?live.clip:'Approach'
   }else{
    if(anim)release()
    poseLapa(T,actor,van.anchors,{action,phase,side,steer,time:t})
    if(!free&&seq==='ride'){
     const look=1-T.MathUtils.smoothstep(Math.min(t,sequence.ride-t),0,.5)
     actor.rotation.y+=side*look*1.02
     actor.getObjectByName('Head').rotation.y+=side*look*.55
    }
    label=stageAt(action,phase)
    if(action==='drive'||action==='bail')velocity=Math.round(speed*3.6)
   }
   if(free){
    const board=action==='drive'?(Math.abs(speed)>1.6?'Bail out':'Get out'):'Get in'
    if($('board').textContent!==board)$('board').textContent=board
    $('board').disabled=!['foot','drive'].includes(action)
    const jumpButton=document.querySelector('[data-key=jump]')
    const label=action==='drive'?'Brake':'Jump'
    if(jumpButton.textContent!==label)jumpButton.textContent=label
   }
  }
  stage.driver.visible=!wet()&&(walking||Math.abs(actor.position.x)>.65||Math.abs(actor.position.z)>1.6)
  stage.driver.position.set(actor.position.x,.006,actor.position.z)
  $('meter').hidden=velocity===null
  if(velocity!==null)$('velocity').textContent=velocity+' km/h'
  if($('step').textContent!==label)$('step').textContent=label
  if(!free){
   $('seek').value=t;$('seek').style.setProperty('--played',100*t/duration()+'%')
   document.querySelector('time').textContent=t.toFixed(2)+' / '+duration().toFixed(2)
  }
  frameCamera(dt)
  u.focus.value.set(orbit.target.x,orbit.target.z)
  renderer.render(scene,camera)
  dirty=false
 }
 function tick(now){
  const dt=Math.min(.08,(now-last)*.001);last=now
  if(mode==='live'){
   advance(live,dt,keys,jump,timing);jump=false;t+=dt;if(side!==live.side){
    side=live.side;resetView=true
    $('doorSide').textContent=(side===1?'Left':'Right')+' door'
   }
  }else if(playing){
   t+=dt*Number($('rate').value)
   if(t>=duration()){
    if(loop){cycles+=Math.floor(t/duration());t%=duration()}
    else{t=duration();play(false)}
   }
  }
  if(actor&&(dirty||playing||mode==='live'))render(dt)
  requestAnimationFrame(tick)
 }
 function play(on){
  playing=on
  $('studio').classList.toggle('playing',on||mode==='live')
  if(on&&t>=duration())t=0
  icon('play',on?'Pause':'Play',on?'M8 5V19M16 5V19':'M6 4L19 12L6 20Z')
  dirty=true
 }
 function view(face=false){
  follow(false);close=face;pressed($('faceView'),close);dirty=resetView=true
 }
 function clear(){keys.clear();jump=false;for(const el of $('keys').querySelectorAll('button'))el.classList.remove('held')}
 function select(next,run=true){
  clear()
  const changed=next!==mode
  mode=next;t=cycles=0
  const free=mode==='live'
  if(free)live=start(side)
  for(const b of $('modes').children)pressed(b,b.dataset.mode===mode)
  active('motions',clip);active('sequences',seq)
  $('keys').hidden=$('livehelp').hidden=!free
  $('transport').hidden=free
  $('motions').hidden=mode!=='move'
  $('vanTools').hidden=mode==='move'
  $('sequences').hidden=$('steering').hidden=$('center').hidden=mode!=='van'
  $('doorSide').textContent=(side===1?'Left':'Right')+' door'
  $('doorSide').hidden=free
  $('follow').hidden=!free
  $('seek').max=duration()
  play(run&&!free&&!(mode==='move'&&clip==='Rest'))
  if(changed||free)view()
 }
 for(const b of $('modes').children)b.onclick=()=>select(b.dataset.mode)
 buttons('motions',Object.fromEntries(['Rest',...Object.keys(byName)].map(n=>[n,n])),key=>{
  const reframe=wet()||clip==='Jump'
  clip=key;select('move')
  if(reframe||wet()||clip==='Jump')view(close)
 })
 buttons('sequences',{ride:'Full ride',enter:'Enter',drive:'Drive',exit:'Exit',bail:'Bail out'},key=>{seq=key;select('van')})
 icon('pose','Reset camera','M3 5V11H9M3 11A9 9 0 1 1 5 18')
 icon('faceView','Follow face','M4 9V4H9M15 4H20V9M20 15V20H15M9 20H4V15M9 10V11M15 10V11M9 15Q12 18 15 15')
 icon('wide','Expand preview','M3 9V3H9M15 3H21V9M3 15V21H9M21 15V21H15')
 icon('wire','Wireframe','M12 2L22 8V17L12 22L2 17V8ZM2 8L12 13L22 8M12 13V22M12 2V13')
 icon('restart','Restart','M3 5V11H9M3 11A9 9 0 1 1 5 18')
 icon('prev','Back one frame','M5 5V19M18 5L8 12L18 19Z')
 icon('next','Forward one frame','M19 5V19M6 5L16 12L6 19Z')
 icon('loop','Loop','M4 13V9Q4 6 7 6H20L16 2M20 11V15Q20 18 17 18H4L8 22')
 $('pose').onclick=()=>view()
 $('faceView').onclick=()=>view(!close)
 $('wide').onclick=()=>pressed($('wide'),document.body.classList.toggle('wide'))
 function applyWire(){actor.traverse(o=>{if(o.isMesh)o.material.wireframe=wire});dirty=true}
 $('wire').onclick=()=>{wire=!wire;pressed($('wire'),wire);applyWire()}
 $('play').onclick=()=>play(!playing)
 $('restart').onclick=()=>{t=cycles=0;play(true)}
 function seek(n){cycles=0;play(false);t=T.MathUtils.clamp(n,0,duration())}
 $('prev').onclick=()=>seek(t-1/30)
 $('next').onclick=()=>seek(t+1/30)
 $('seek').oninput=e=>seek(+e.target.value)
 pressed($('loop'),loop)
 $('loop').onclick=()=>pressed($('loop'),loop=!loop)
 $('roof').onclick=()=>{van.cutaway(cut=!cut);pressed($('roof'),cut);dirty=true}
 $('doorSide').onclick=()=>{
  side=-side
  $('doorSide').textContent=(side===1?'Left':'Right')+' door'
  if(mode==='live')select('live')
  view(close)
 }
 $('follow').onclick=()=>{if(close)view();follow(!chase)}
 pressed($('pace'),true)
 $('pace').onclick=()=>{
  const previous=timing,oldSequence=sequence
  timing=timing===gameTiming?durations:gameTiming
  sequence=sequences(timing)
  pressed($('pace'),timing===gameTiming)
  if(mode!=='van')return
  // Remap just the moving segments. Preserve the frame through a speed swap.
  const {action,phase}=sample(seq,t,previous)
  if(action==='drive'&&seq==='ride')t+=timing.enter-previous.enter
  else if(action==='enter'||action==='exit'||action==='bail'){
   if(phase<1)t+=(timing[action]-previous[action])*phase+(seq==='ride'&&action==='exit'?timing.enter-previous.enter:0)
   else t+=sequence[seq]-oldSequence[seq]
  }
  $('seek').max=duration()
  dirty=true
 }
 $('recall').onclick=()=>select('live')
 pressed($('center'),auto)
 $('center').onclick=()=>{pressed($('center'),auto=true);dirty=true}
 $('steer').oninput=()=>{pressed($('center'),auto=false);dirty=true}
 function key(k,on){
  if(on&&!keys.has(k)){
   if(k==='enter')interact(live)
   if(k==='jump'&&live.action==='foot')jump=true
  }
  if(on)keys.add(k)
  else keys.delete(k)
  $('keys').querySelector('[data-key='+k+']').classList.toggle('held',on)
 }
 const keymap={ArrowUp:'up',KeyW:'up',ArrowDown:'down',KeyS:'down',ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',KeyE:'enter',Space:'jump',ShiftLeft:'run',ShiftRight:'run'}
 addEventListener('keydown',e=>{
  if(e.key==='Escape'&&document.body.classList.contains('wide'))$('wide').click()
  if(e.ctrlKey||e.metaKey||e.altKey||e.target.matches('input,select'))return
  if(mode==='live'&&keymap[e.code]){
   e.preventDefault()
   if(!e.repeat)key(keymap[e.code],true)
  }else if(e.code==='Space'&&mode!=='live'&&!e.target.closest('button')){
   e.preventDefault();if(!e.repeat)play(!playing)
  }
 })
 addEventListener('keyup',e=>{if(keymap[e.code])key(keymap[e.code],false)})
 addEventListener('blur',clear)
 for(const b of $('keys').querySelectorAll('button')){
  b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);key(b.dataset.key,true)}
  b.onlostpointercapture=b.onpointercancel=b.onpointerup=()=>key(b.dataset.key,false)
  b.oncontextmenu=e=>e.preventDefault()
  b.onclick=e=>{if(!e.detail){key(b.dataset.key,true);key(b.dataset.key,false)}}
 }
 select('van',false);resize()
 requestAnimationFrame(tick)
 return {setCharacter(next){
  if(actor){
   mixer.stopAllAction();mixer.uncacheRoot(actor);scene.remove(actor)
   actor.traverse(o=>{o.skeleton?.dispose();o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose()})
  }
  actor=next;scene.add(actor)
  mixer=new T.AnimationMixer(actor);anim=null
  applyWire()
 }}
}
