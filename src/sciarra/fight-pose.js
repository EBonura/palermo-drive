// Same poses on the local rig, a rival's live rig and the crowd atlas.
// One third of the way through a .33 s swing is slap.js's contact frame.
import { createTumble, tumble } from '../streetlife/tumble.js';

const smooth = t => (t = Math.min(1, Math.max(0, t)), t*t*(3-2*t));

export function poseFight(b, pose, t) {
  const [hips,chest,head,arm,elbow,leg,knee,ankle,off,offElbow,lead,leadKnee,leadAnkle] = b;
  const idle = pose === 'guard' ? Math.sin(2*Math.PI*t) : 0;
  const hit = pose === 'flinch' ? 1-smooth(t) : 0;
  const kick = pose === 'kick' ? smooth(t*4)*smooth((1-t)*2.5) : 0;
  const cross = pose === 'backhand', punch = pose === 'punch';
  const swing = pose === 'slap' || cross || punch;
  const butt = pose === 'headbutt';
  const load = swing || butt ? smooth(6*t)*smooth(2-6*t) : 0;
  const reach = swing ? smooth(6*t-1)*smooth((1-t)*1.65) : 0;
  const follow = swing && !punch ? smooth(6*t-2)*smooth((1-t)*2) : 0;
  const twist = .57*reach+(cross ? 1 : -1)*(.48*load-.18*follow);
  // Right foot behind, left foot forward. Bend both knees so the planted
  // feet don't travel when the shoulders turn or the head recoils.
  hips.position.set(0,.77-.025*load+.01*idle,.2*reach-.04*load);
  hips.rotation.set(0,-.15+.38*twist,0);
  leg.rotation.set(.07-1.7*kick,0,-.15);
  knee.rotation.set(.38+.12*load-.29*kick,0,0);
  ankle.rotation.set(-.45-.12*load+.5*kick,0,0);
  lead.rotation.set(-.50-.06*load,0,.13);
  leadKnee.rotation.set(.43+.12*load,0,0);
  leadAnkle.rotation.set(.07-.06*load,0,0);
  chest.rotation.set(.1+.17*reach-.16*load-.25*hit,-.13+.62*twist+.3*hit,.05*idle+.12*hit);
  head.rotation.set(.07-.12*reach-.48*hit,.28-twist+.33*hit,-.27*hit);
  arm.rotation.set(-.65+.12*idle-1.27*reach-.45*load-.44*hit,
    (cross ? 1 : -1)*((punch ? .1 : .92)*load-.95*follow)+.1*reach, .49-.13*reach-.74*hit);
  elbow.rotation.set(-1.69+1.61*reach+.34*load+.86*hit,0,0);
  off.rotation.set(-.95-.07*idle+.44*reach-.2*hit,-.08,-.52+.77*hit);
  offElbow.rotation.set(-1.51+.65*hit,0,0);
  if (butt) {
    // Wind up with the chin high, then drive forward behind the forehead.
    const drive = smooth(6*t-1)*smooth((1-t)*1.65);
    hips.position.z += .16*drive;
    chest.rotation.x += .55*drive;
    head.rotation.x += .45*drive-.26*load;
    head.rotation.y *= 1-drive;
    arm.rotation.x += .45*drive;
    off.rotation.x += .5*drive;
  }
}

// Called after positioning the feet in world space. Apply the same hip
// pivot as the crowd shader so knockouts stay grounded at every heading.
const falls = new WeakMap();
export function drawFighter(model, dt, heading, roll, body) {
  const {root} = model, {pose, phase} = body;
  body.solid = true;
  root.rotation.set(roll,heading,0,'YXZ');
  if (pose === 'run') {
    model.foot(dt, 7.2);
    return;
  }
  const actor = model.beginPose(), bones = actor.children[0].skeleton.bones;
  actor.position.set(0,0,0);
  actor.quaternion.identity();
  root.userData.gait = pose;
  const low = pose === 'down', air = pose === 'air';
  if (low || air) {
    bones[0].position.set(0,.82,0);
    for (const bone of bones) bone.quaternion.identity();
    bones[3].rotation.set(-.16,0,-.42);
    bones[8].rotation.set(-.19,0,.56);
    if (body.duration > 0) {
      if (!falls.has(model)) falls.set(model,createTumble());
      tumble(falls.get(model),bones,body.airTime,body.duration,roll,1);
    }
  } else poseFight(bones,pose,phase);
  actor.position.y = -.82;
  const settle=air && body.duration>0 ? Math.max(0,Math.min(1,1-(body.duration-body.airTime)*9)) : 0;
  root.position.y += root.scale.y * (low ? .24 : .82-.58*settle);
}
