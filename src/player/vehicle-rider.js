// Player and network riders share the same contacts. All points are measured
// in the vehicle frame (+Z forward), before leaning, suspension or wheelies.
import { Vector3, Quaternion } from 'three';
import { doorway } from './vehicle-door.js';
import { TWO_WHEEL_MODELS } from '../vehicles/two-wheel-builder.js';

const garage = {
  // Hip joint, left handle (relative to the live steering pivot), left ankle.
  vespa:      {hip:[0,.829,-.175], hand:[.332,.03,-.04], foot:[.136,.336,.104], lean:.64},
  scooterone: {hip:[0,.93,-.112], hand:[.275,.02,-.12], foot:[.154,.40,.099], lean:.34},
  motorino:   {hip:[0,.96,-.219], hand:[.346,.1,-.04], foot:[.177,.355,-.023], other:[-.177,.615,-.142], lean:.55},
  camion:     {hip:[.60,1.66,3.205], hand:[.22,0,0], foot:[.15,1.38,.44], lean:.19},
  autobus:    {hip:[.64,1.37,4.6], hand:[.237,0,0], foot:[.144,.97,.46], lean:.27},
  tascia:     {hip:[.30,.39,.015], grip:[.136,.815,.39], foot:[.132,.258,.535], lean:-.06, scale:.94},
  sulky:      {hip:[0,1.151,-.692], grip:[.144,1.338,-.432], foot:[.397,.928,.555], lean:.1}
};

const street = new Map();
for (const [id,{riderAnchors:a,category}] of Object.entries(TWO_WHEEL_MODELS)) {
  const standing=!!a.deck, pedal=category==='bicycle';
  const seat=a.seat || a.deck;
  const hip=[0,seat[1]+(standing?.806:.086),seat[2]+(standing?0:.05)];
  const foot=f=>[f[0],f[1]+.099,f[2]-hip[2]];
  const [x,y,z]=a.leftHand;
  street.set(id,{hip,grip:[x-.045,y,z],foot:foot(a.leftFoot),other:foot(a.rightFoot),
    lean:standing?.095:id==='sport-moto'?.81:pedal?.55:.48,pedal,standing});
}
const trolley={hip:[0,.95,-.047],grip:[.204,1.12,.36],foot:[.06,.234,.134],other:[-.06,.234,-.117],standing:true,lean:.085};
const oldScooter={hip:[0,.84,-.195],grip:[.292,1.03,.395],foot:[.145,.322,.305],lean:.462};
street.set('monopattino',trolley);
for(const id of ['vespa','vespaB','bummularu','bummularuB']) street.set(id,oldScooter);
for(const id of ['carrozza','carrozzaTour','carretto']) {
  const y=id==='carretto'?1.22:1.58;
  street.set(id,{hip:[0,y,-1.05],grip:[.147,y+.23,-.653],foot:[.177,y-.432,.401],lean:.12});
}
const shells=new WeakMap();
function shellSeat(body,id) {
  const known=street.get(id) || shells.get(body);
  if (known) return known;
  const bus=/bus|coach/i.test(id), ape=id.startsWith('ape');
  // Traffic seats describe the sprite hip, .52 m below its eyes. A 3D driver
  // needs a lower seat to look through the same pane without piercing the roof.
  const fallback=ape?[0,.84,.22]:bus?[.68,1.52,4.9]:id==='van'?[.33,1.03,1.345]:
    id==='smart'?[.245,.555,-.02]:id==='panda'?[.295,.765,.10]:id==='punto'?[.304,.713,.02]:[.32,.698,-.06];
  const [x,y,z]=body.children[0]?.geometry?.userData.seats?.[0] || fallback;
  const hip=[x,y-.159,z-.054];
  const config={hip,scale:bus?1:.89,grip:[ape?.254:.153,hip[1]+.342,hip[2]+.403],
    foot:[.13,hip[1]-.23,.443],lean:.115};
  shells.set(body,config);
  return config;
}

// Two-link IK in the shoulder or hip frame. Reuse the scratch vectors for all
// four limbs and across players. There is no per-frame allocation or mixer.
const axis=new Vector3(),pole=new Vector3(),rest=new Vector3(),target=new Vector3(),tip=new Vector3();
const inverse=new Quaternion(),back=new Quaternion(),pivot=new Vector3();
function reach(a,b,end,sole) {
  axis.copy(target).sub(a.position);
  const l=b.position.length(), k=end.length();
  const d=Math.max(Math.abs(l-k)+1e-5,Math.min(axis.length(),l+k-1e-5));
  axis.normalize();
  const along=(d*d+l*l-k*k)/(2*d);
  pole.addScaledVector(axis,-axis.dot(pole)).normalize()
    .multiplyScalar(Math.sqrt(Math.max(0,l*l-along*along))).addScaledVector(axis,along);
  a.quaternion.setFromUnitVectors(rest.copy(b.position).normalize(),pole.normalize());
  back.copy(a.quaternion).invert();
  b.quaternion.setFromUnitVectors(rest.copy(end).normalize(),axis.multiplyScalar(d).addScaledVector(pole,-l).applyQuaternion(back).normalize());
  if (sole) sole.quaternion.copy(b.quaternion).invert().multiply(back);
}

const ease = t => (t=Math.min(1,Math.max(0,t)), t*t*(3-2*t));
const mix = (a,b,k) => a+(b-a)*k;
const origin=new Vector3(),local=new Vector3(),frame=new Quaternion();

export function boardingPoint(rig,body,id,side) {
  const seat=body ? shellSeat(body,id) : garage[rig.type];
  if (!seat) return null;
  const saddle=body ? street.has(id) : rig.kind==='bike'||rig.kind==='horse';
  const truck=seat.hip[1]>1.25;
  const edge=seat.standing?.37:saddle?.59:truck?1.56:id?.startsWith('ape')?.91:1.22;
  const mount={body,rig,saddle,truck,edge,side,z:seat.hip[2]-.13};
  if (!saddle) {
    mount.opening=doorway(mount,id);
    // Start outside the door even on wider street shells.
    mount.edge=Math.max(edge,mount.opening[0]+.46);
  }
  return mount;
}

export function rideVehicle(model,rig,steer=0,time=0,streetVisual=null,streetId=null,spin=0,boarding=null) {
  if (rig.driver && rig.driver!==rig.root) rig.driver.visible=false;
  else if (rig.driverMesh) rig.driverMesh.visible=false;
  const {root}=model, cab=!streetVisual && rig.cab;
  const base=streetVisual || cab?.root || rig.tilt;
  base.updateWorldMatrix(true,false);
  base.matrixWorld.decompose(root.position,root.quaternion,root.scale);
  const turn=Math.max(-1,Math.min(1,steer/.62));
  if (cab) {
    cab.update();
    model.ride(cab.anchors,'drive',0,1,turn,time);
    return;
  }
  if (!streetVisual) {
    pivot.fromArray(rig.tpl.spec.tiltPivot).multiply(root.scale).applyQuaternion(root.quaternion);
    root.position.sub(pivot);
  }
  const seat=streetVisual ? shellSeat(streetVisual,streetId) : garage[rig.type];
  if (!seat) return;
  const actor=model.beginPose(boarding ? 1-ease(boarding.progress/.30) : 0), bones=actor.children[0].skeleton.bones;
  const hips=bones[0],chest=bones[1],head=bones[2];
  const {hip,grip,foot,other,hand,scale:seatedScale=1}=seat;
  // The same trajectory is sampled backwards on exit. The leading foot
  // crosses first, then weight shifts, then the outside leg follows.
  const p=boarding?.progress ?? 1, transfer=ease((p-.23)/.57), settle=ease((p-.66)/.34);
  const bend=Math.sin(Math.PI*p), side=boarding?.side ?? 1;
  const scale=mix(1,seatedScale,transfer);
  const tx=boarding ? side*boarding.edge : 0, tz=boarding?.z || 0;
  const saddle=boarding?.saddle;
  const lift=saddle ? (seat.standing?.07:.16) : boarding?.truck?.1:-.12;
  origin.set(mix(tx,hip[0],transfer),mix(.82,hip[1],transfer)+lift*bend,mix(tz,hip[2],transfer));
  if (boarding?.opening) {
    // Tuck the hips before the head reaches the lintel, then rise into
    // the seat. The same contacts are followed in reverse when getting out.
    const ceiling=boarding.opening[2];
    const duck=ease((p-.075)/.20)*(1-settle);
    const hipLimit=ceiling-.92*scale+.10*bend;
    origin.y-=Math.max(0,origin.y-hipLimit)*duck;
  }
  if (hand && rig.kind==='bike') origin.z+=.135*Math.abs(rig.bar.rotation.y)*settle;
  const yaw=-side*(1-settle)*(.81+(saddle?-.32:.26)*bend);
  actor.rotation.set(0,yaw,0);
  frame.copy(actor.quaternion).invert();
  root.userData.gait=seat.standing?'Stand':seat.pedal?'Pedal':'Ride';
  root.scale.multiplyScalar(scale);
  actor.position.copy(origin).multiplyScalar(1/scale).sub(local.set(0,.82,0).applyQuaternion(actor.quaternion));
  hips.position.set(0,.82,0);
  hips.quaternion.identity();
  const angle=hand ? rig.bar.rotation.y : 0;
  const twist=angle*.84*transfer;
  const lean=(seat.lean+.006*Math.sin(time*3)+Math.abs(angle)*.51)*transfer+
    (saddle?.34:.72)*bend+.04*(1-transfer);
  chest.rotation.set(lean,twist,-turn*.047,'YXZ');
  head.rotation.set(-lean*.81,.23*turn-twist,turn*.04,'YXZ');
  inverse.copy(chest.quaternion).invert();
  for(let sign=-1;sign<=1;sign+=2) {
    const i=sign===1?8:3;
    const f=sign===-1 && other ? other : foot;
    target.set(sign*Math.abs(f[0]),f[1]-hip[1],f[2]);
    if (seat.pedal) {
      target.y=.447-hip[1]+sign*.095*Math.sin(spin*.4);
      target.z+=sign*.095*Math.cos(spin*.4);
    }
    target.y+=hip[1];target.z+=hip[2];target.x+=hip[0];
    if (boarding) {
      const leading=sign!==side;
      const step=ease((p-(leading?.12:.41))/(leading?.53:.5));
      const arc=Math.sin(Math.PI*step);
      target.x=mix(tx+sign*.145,target.x,step);
      target.y=mix(.102,target.y,step)+arc*(saddle && leading && !seat.standing?.68:boarding.truck?.33:.135);
      target.z=mix(tz+sign*side*.08,target.z,step)+arc*(saddle && leading?-.19:.11);
    }
    target.sub(origin).multiplyScalar(1/scale).applyQuaternion(frame);
    pole.set(.18*sign,.08,1);
    reach(bones[i+2],bones[i+3],bones[i+4].position,bones[i+4]);
    if (hand) {
      target.set(sign*hand[0],hand[1],hand[2]).applyQuaternion(rig.bar.quaternion);
      target.add(rig.bar.position).add(pivot.fromArray(rig.tpl.spec.tiltPivot));

    } else target.set(hip[0]+sign*grip[0],grip[1],grip[2]);
    target.sub(origin).applyQuaternion(frame);
    target.multiplyScalar(1/scale).sub(chest.position).applyQuaternion(inverse);
    if (boarding) {
      const palm=local.copy(bones[i].position);
      palm.x+=sign*.063;palm.y-=.5;palm.z+=.05;
      const reach=ease((p-.035)/.28), lock=ease((p-(sign===side?.52:.27))/.39);
      palm.lerp(axis.set(sign*.22,.08,.482),reach);
      target.lerp(palm,1-lock);
    }
    pole.set(.66*sign,-1,-.45);
    reach(bones[i],bones[i+1],tip.set(sign*.081,-.251,.065));
  }
}
