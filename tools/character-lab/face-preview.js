import * as T from 'three';
import {build} from '../../src/player/character/parts-original.js';
import {params,clean} from '../../src/player/character/garage.js';
import {frames,portrait} from './expressions.js';
const $=id=>document.getElementById(id);
const cast=[
 ['Nico',{hair:'quiff',eye:'green',hairCol:'dark_brown',skin:'olive',earring:true,top:'polo',topCol:'teal'}],
 ['Gaia',{body:'female',hair:'bob',hairCol:'purple',skin:'amber',eye:'blue',faceInk:'star',top:'sleeveless',topCol:'pink',earring:true}],
 ['Totò',{hair:'balding',hairCol:'gray',beard:'full',glasses:'optical',old:true,skin:'taupe',broad:true,top:'linen',topCol:'white'}],
 ['Milo',{hair:'curlys',hairCol:'black',eye:'brown',skin:'brown',top:'metal',chain:true,beard:'trim'}]
];
// Acting beats in seconds. Face, yaw, pitch, roll and chest recoil.
// The gaze jumps first. Head and weight follow with eased motion.
const shots=[
 ['Clacson','Cu è?!',[
 [0,'rest',-.16],[.42,'right',-.16],[.56,'right',-.16],[.77,'notice',.36,-.08,-.06,-.04],
 [.96,'shock',.43,-.14,.08,-.13],[1.29,'shut',.4,.01,.02],[1.39,'doubt',.24,.02,-.12],
 [1.75,'glare',.2,.13,-.06,.05],[1.94,'yell',.18,.08,-.08,.1],[2.13,'teeth',.17,.13,-.07,.06],
 [2.32,'yell',.16,.06,-.08,.1],[2.58,'glare',.12,.14,-.04,.05],[3.26,'half',.04],[3.31,'shut',.02],[3.4,'rest',-.1],[3.9,'rest',-.16]]],
 ['Timpulata','Ma chi fai?!',[
 [0,'rest',-.16],[.44,'left',-.16],[.6,'shock',-.2,-.08],[.77,'shock',-.18,-.06],
 [.82,'wince',.76,-.18,-.25,-.22],[1.06,'wince',.69,.09,-.19,-.1],[1.4,'half',.36,.21,-.14],
 [1.64,'glare',.11,.21,-.08],[1.96,'teeth',-.12,.17,.04,.05],[2.2,'yell',-.23,.08,.09,.15],
 [2.45,'teeth',-.16,.13,.04,.1],[2.62,'yell',-.12,.02,.04,.13],[2.84,'glare',-.12,.14,.03,.08],
 [3.4,'shut',-.16],[3.56,'rest',-.16],[3.9,'rest',-.16]]],
 ['Risata','Minchia, chi ridiri!',[
 [0,'rest',-.16],[.32,'left',-.16],[.54,'smug',-.31,.04,.12],[1.06,'grin',-.06,.04],
 [1.36,'laugh',.03,-.24,-.08,-.11],[1.55,'grin',.06,-.03,.03,.06],[1.78,'laugh',.08,-.22,-.1,-.09],
 [1.99,'laugh',.09,.04,-.07,.09],[2.24,'laugh',.1,-.18,-.01,-.03],[2.59,'grin',.13,.02,.08],[3.08,'smug',-.04,.09,.04],
 [3.4,'shut',-.12],[3.52,'rest',-.16],[3.9,'rest',-.16]]],
 ['Sospetto','Ccà c’è qualcosa…',[
 [0,'rest',-.16],[.45,'left',-.16],[.6,'left',-.16],[.92,'rest',-.41,.04,.06],[1.35,'half',-.4,.05,.05],
 [1.4,'shut',-.39,.04,.04],[1.49,'right',-.38,.04,.04],[1.72,'right',-.35,.04,.04],
 [2.06,'doubt',.29,.1,-.14,.07],[2.91,'doubt',.31,.09,-.17,.09],[3.22,'shut',.12,.07],[3.36,'half',.03],[3.53,'rest',-.16],[3.9,'rest',-.16]]],
 ['Brillo','Sugnu a postu…',[
 [0,'rest',-.16],[.41,'half',-.21,.03,.07],[.8,'woozy',-.33,-.12,.22,-.12],[1.22,'shut',-.15,.15,.16,.08],
 [1.43,'woozy',.05,.18,-.1,.1],[1.92,'smug',.31,-.08,-.23,-.07],[2.29,'laugh',.24,-.19,-.21,-.13],
 [2.68,'woozy',.03,.04,-.1],[3.12,'shut',-.09,.17,.04,.14],[3.45,'half',-.16,.08],[3.62,'rest',-.16],[3.9,'rest',-.16]]]
];
const view=$('view'),canvas=$('model');
const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:true});
const scene=new T.Scene(),camera=new T.OrthographicCamera(-1,1,1,-1,.01,8);
let mesh,actor,head,chest,shot=0,person=0,t=0,playing=!matchMedia('(prefers-reduced-motion: reduce)').matches,old=false,loop=true,manual='',yaw=0;
let needsDraw;
function resize(){
  const w=view.clientWidth,h=view.clientHeight,span=Math.max(.87,.8*h/w);
  renderer.setSize(w,h,false);
  needsDraw=true;
  camera.position.set(0,1.337,4);
  camera.top=span/2;camera.bottom=-span/2;camera.right=span*w/h/2;camera.left=-camera.right;camera.updateProjectionMatrix();
}
renderer.setPixelRatio(Math.min(devicePixelRatio,2));
new ResizeObserver(resize).observe(view);resize();
function changeLook(i){
  if(actor){
    scene.remove(actor);mesh.skeleton.dispose();mesh.material.map.dispose();mesh.material.dispose();mesh.geometry.dispose();
  }
  person=i;
  actor=build(T,params(clean(cast[i][1])),portrait);
  mesh=actor.children[0];[,chest,head]=mesh.skeleton.bones;
  scene.add(actor);
  select('people',i);
}
function select(id,i){
  [...$(id).children].forEach((el,j)=>el.setAttribute('aria-pressed',i===j));
}
function buttons(id,list,click){
  list.forEach((text,i)=>{
    const btn=document.createElement('button');btn.textContent=text;btn.onclick=()=>click(i);$(id).append(btn);
  });
}
function play(v){playing=v;$('play').textContent=v?'Pause':'Play'}
function choose(i){
  shot=i;t=0;manual='';
  $('quote').textContent=shots[i][1];$('number').textContent='0'+(i+1)+' / 05';
  select('shots',i);
}
function compare(v){old=v;$('compare').setAttribute('aria-pressed',v);$('compare').textContent=v?'Original':'Animated'}
buttons('people',cast.map(c=>c[0]),changeLook);
buttons('shots',shots.map(c=>c[0]),i=>{choose(i);play(true)});
buttons('expressions',frames,i=>{manual=frames[i];play(false);compare(false)});
$('compare').onclick=()=>compare(!old);
$('play').onclick=()=>{manual='';play(!playing)};
$('replay').onclick=()=>{choose(shot);play(true)};
$('progress').oninput=e=>{play(false);manual='';t=+e.target.value};
$('loop').onchange=e=>{loop=e.target.checked};
let drag;
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,yaw}};
canvas.onpointermove=e=>{if(drag)yaw=Math.max(-1.5,Math.min(1.5,drag.yaw+(e.clientX-drag.x)*.006))};
canvas.onlostpointercapture=()=>{drag=null};
$('reset').onclick=()=>{yaw=0};
document.onkeydown=e=>{
 if(e.target.matches('input,button,summary'))return;
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){choose((shot+(e.key==='ArrowLeft'?4:1))%5);play(true)}
 if(e.code==='Space'){e.preventDefault();$('play').click()}
};
changeLook(0);choose(0);play(playing);compare(false);
let prev=performance.now(),prevName='',lastTime,lastPerson,lastYaw,lastManual,lastShot;
canvas.addEventListener('webglcontextrestored',()=>{lastTime=null});
function render(now){
  const dt=Math.min(.1,(now-prev)/1000);prev=now;
  if(playing&&!document.hidden)t+=dt;
  if(t>3.9)choose(loop?(shot+1)%shots.length:shot);
  const keys=shots[shot][2];
  let i=0;
  while(i+1<keys.length&&keys[i+1][0]<=t)i++;
  const a=keys[i],b=keys[i+1]||a,u=(t-a[0])/(b[0]-a[0]||1),s=u*u*(3-2*u);
  const val=k=>manual?0:(a[k]||0)*(1-s)+(b[k]||0)*s;
  const name=old?'original':manual||a[1];
  if(!needsDraw&&lastTime===t&&prevName===name&&lastPerson===person&&lastYaw===yaw&&manual===lastManual&&lastShot===shot){
    requestAnimationFrame(render);return;
  }
  needsDraw=false;lastTime=t;lastPerson=person;lastYaw=yaw;lastManual=manual;lastShot=shot;
  mesh.userData.face(name);
  if(name!==prevName){$('pose').textContent=name;select('expressions',frames.indexOf(name));prevName=name}
  actor.rotation.y=yaw;
  head.rotation.set(val(3),val(2),val(4),'YXZ');
  chest.rotation.set(val(5),val(2)*.3,val(4)*.28);
  chest.position.y=.18+.005*Math.sin(t*Math.PI*2/3.9);
  $('progress').value=t;
  renderer.render(scene,camera);
  const info=renderer.info.render;
  const cost=info.triangles+' triangles   /   '+info.calls+' draw';
  if($('cost').textContent!==cost)$('cost').textContent=cost;
  requestAnimationFrame(render);
}
requestAnimationFrame(render);
