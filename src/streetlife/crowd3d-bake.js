// A crowd uses the player's actual wardrobe builder once per look. Bake the
// skinned corners at sparse keyframes so the GPU can interpolate them using
// one filtered texture read. No animation mixers or bones survive per NPC.
import {
  AnimationClip, Bone, BufferGeometry, CanvasTexture, DataUtils, DoubleSide,
  Euler, Float32BufferAttribute, Group, Matrix4, MeshBasicMaterial, NearestFilter,
  Quaternion, QuaternionKeyframeTrack, SRGBColorSpace, Skeleton, SkinnedMesh,
  Uint16BufferAttribute, Vector3, VectorKeyframeTrack
} from 'three';
import { clean, params } from '../player/character/garage.js';
import { build } from '../player/character/parts-original.js';
import { motions } from '../player/character/rig.js';
import { poseFight } from '../sciarra/fight-pose.js';
import { dancePose } from './dance-groove.js';
import { tumble } from './tumble.js';
import { guideCorners, guidePose, fitWanderer, dressWanderer } from './wanderer-look.js';
import { looks, paintRole, dyed, handProps, isWanderer } from './crowd3d-looks.js';

const T = {
  AnimationClip, Bone, BufferGeometry, CanvasTexture, DoubleSide, Euler, Float32BufferAttribute,
  Group, MeshBasicMaterial, NearestFilter, Quaternion, QuaternionKeyframeTrack, SRGBColorSpace,
  Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector3, VectorKeyframeTrack
};
export const POINTS = 384, CORNERS = 512*3, TILE = 192;
export const COLS = Math.ceil(Math.sqrt(looks.length));
export const ROWS = Math.ceil(looks.length / COLS);

// Each repeating action includes its first pose again at the end, so neither
// hardware filtering nor a change of appearance can leak across a clip seam.
const cycles = {idle:3, walk:8, run:8, seated:0, rider:0, air:0, down:0, rise:2, curse:4, dance:6, swim:6, push:4, hold:0, cower:0, floor:0,
  talk:6, cross:2, phone:2, film:2, sip:4, brolly:8, brollyidle:2};
export const frames = {};
export let STRIDE = 0;
for (const [name, steps] of Object.entries(cycles)) {
  frames[name] = {base:STRIDE, steps};
  STRIDE += steps + 1;
}


// A few hand positions per clip. Accessories interpolate the very same
// samples as the mesh, including the closing pose across the loop seam.
export const grips = [];
// Both hands of every look in every keyframe, for what people carry: right xyz, left xyz.
export const hands = new Float32Array(STRIDE*looks.length*6);
function setPose(mesh, tracks, pose, t, prop, index) {
  const bones = mesh.skeleton.bones;
  const play = (name,time) => {
    const clip = tracks[name];
    for (const {target,sample} of clip.channels) target.fromArray(sample.evaluate(time * clip.duration));
  };
  // Keep the pram bar steady as the pelvis turns under the shoulders.
  const [hips,chest,head,arm,elbow,,,,other,otherElbow] = bones;
  if (pose === 'push' || pose === 'hold') {
    play(pose==='push'?'Walk':'Idle',t);
    chest.position.y = .944 - hips.position.y;
    chest.quaternion.copy(hips.quaternion).invert();
    arm.rotation.set(-.28,0,.47);
    other.rotation.set(-.28,0,-.47);
    elbow.rotation.set(-1.06,0,0);
    otherElbow.rotation.set(-1.06,0,0);
    return;
  }
  chest.position.y = .18;
  if (pose === 'walk') return play('Walk',t);
  if (pose === 'brolly') {
    // Everything walks but the hand with the umbrella, held steady by the shoulder.
    play('Walk',t);
    arm.rotation.set(-.62,0,.28);
    elbow.rotation.set(-1.45,0,.2);
    return;
  }
  if (pose === 'run') return play('Sprint',t);
  if (pose === 'swim') return play('Swim',t);
  play('Idle',t);
  const beat = Math.sin(2*Math.PI*t), sway = Math.cos(2*Math.PI*t);
  if (prop==='phone' && pose==='idle') {
    // Keep the phone outside his face and the free hand under the book.
    arm.rotation.set(-1.09+.045*sway,0,.098);
    elbow.rotation.set(-.7,0,.045);
    other.rotation.set(-.075,0,-.34);
    otherElbow.rotation.set(-1.13,0,-.84);
    head.rotation.set(.105,-.435+.055*beat,-.025);
  } else if (prop==='mic' && pose==='dance') {
    // Hold the right hand below the mouth. The free arm alternates
    // between a call to the front row and punching the air on the beat.
    const call = .5-.5*sway, lift = Math.cos(t*4*Math.PI);
    chest.rotation.set(.08+.08*lift,.19*beat,-.07*beat);
    head.rotation.set(-.12+.12*lift,-.09*beat,.04*beat);
    arm.rotation.set(-1.035+.052*lift,0,.55);
    elbow.rotation.set(-1.05,-.1,.88);
    const high=index%2;
    other.rotation.set(-.54-call*(high?1.86:1.12),-.15,-.79+.5*beat);
    otherElbow.rotation.set(-.34-.52*(1-call),0,-.22);
    hips.rotation.y=.08*beat;
  } else if (pose === 'seated' || pose === 'rider') {
    play('Seat',0);
    hips.position.y = .5;
    chest.rotation.x = .09;
    arm.rotation.x = other.rotation.x = pose === 'rider' ? -1 : -.55;
    elbow.rotation.x = otherElbow.rotation.x = -.55;
  } else if (pose === 'floor' || pose === 'cower') {
    const low=pose==='floor';
    hips.position.y = low ? .19 : .44;
    head.rotation.x = low ? -.04 : .29;
    chest.rotation.x = low ? -.1 : .54;
    for (const side of [3,8]) {
      const sign=side===3?-1:1;
      bones[side].rotation.set(low ? .26 : -1.6,0,sign*-.19);
      bones[side+1].rotation.x = low ? -.06 : -1.37;
      bones[side+2].rotation.set(low ? -1.98 : -1.29,0,sign*.18);
      bones[side+3].rotation.x = low ? .91 : 2.23;
      bones[side+4].rotation.x = low ? .02 : -.86;
    }
  } else if (pose === 'air') {
    for (const side of [3,8]) {
      bones[side].rotation.set(-1.1,0,side===3?-1:1);
      bones[side+2].rotation.x = side===3?-.86:-.13;
      bones[side+3].rotation.x = side===3?1.22:.93;
    }
    head.rotation.x = .28;
  } else if (pose === 'down') {
    arm.rotation.set(-.16,0,-.42);
    other.rotation.set(-.19,0,.56);
  } else if (pose === 'rise') {
    // Fold the knees and push with both arms halfway through recovery.
    if (t === 0) {
      arm.rotation.set(-.16,0,-.42);
      other.rotation.set(-.19,0,.56);
    } else if (t === .5) {
      head.rotation.x = .23;
      chest.rotation.x = .24;
      for (const side of [3,8]) {
        bones[side].rotation.x = -.8;
        bones[side+1].rotation.x = -.74;
        bones[side+2].rotation.x = -.9;
        bones[side+3].rotation.x = 1.36;
        bones[side+4].rotation.x = -.46;
      }
    }
  } else if (pose === 'curse') {
    chest.rotation.set(.11,.18*beat,0);
    arm.rotation.set(-1.02+.38*sway,0,-.23);
    elbow.rotation.x = -1.12+.27*beat;
    other.rotation.z = .46;
  } else if (pose === 'brollyidle') {
    arm.rotation.set(-.62+.02*beat,0,.28);
    elbow.rotation.set(-1.45,0,.2);
  } else if (pose === 'talk') {
    // The gathered fingers going up and down, then the open arms: how you talk in Palermo.
    const ask = Math.max(0,Math.sin(Math.PI*2*t)), open = Math.max(0,-Math.sin(Math.PI*2*t)), shake=Math.sin(Math.PI*6*t);
    chest.rotation.set(.05,.09*beat,0);
    head.rotation.set(.05*shake,.1*beat,.07*open);
    arm.rotation.set(-.42-.24*ask+.1*shake*ask,0,.24*ask-.42*open);
    elbow.rotation.set(-1-.42*ask+.32*shake*ask,0,.42*ask-.3*open);
    other.rotation.set(-.16-.42*open,0,-.06+.5*open);
    otherElbow.rotation.set(-.3-.8*open,0,.3*open);
  } else if (pose === 'cross') {
    arm.rotation.set(-.16,0,.1);
    elbow.rotation.set(-1.3,0,1.05);
    other.rotation.set(-.26,0,-.1);
    otherElbow.rotation.set(-1.3,0,-1.05);
    head.rotation.set(.02,.14*beat,0);
  } else if (pose === 'phone') {
    arm.rotation.set(-.4,0,.18);
    elbow.rotation.set(-1.12+.03*beat,0,.35);
    other.rotation.set(-.06,0,.1);
    head.rotation.set(.36,-.06+.03*beat,0);
  } else if (pose === 'film') {
    arm.rotation.set(-1.22+.03*beat,0,.22);
    elbow.rotation.set(-.62,0,.2);
    other.rotation.set(-1.1+.03*beat,0,-.3);
    otherElbow.rotation.set(-.8,0,-.35);
    head.rotation.set(-.03,.05*sway,0);
  } else if (pose === 'sip') {
    // From the chest to the mouth and back.
    const up = .5-.5*sway;
    arm.rotation.set(-.5-.52*up,0,.16+.14*up);
    elbow.rotation.set(-1.2-.75*up,0,.2+.3*up);
    head.rotation.set(-.2*up,0,0);
  } else if (pose === 'dance') {
    dancePose(bones,t,index);
  }
}

let clips;
const half = DataUtils.toHalfFloat;
// Far actors reuse keyframed vertices from the full pose texture. Connect
// fewer rings per garment, keeping the UV seam and joint rings. The index
// buffer is common even for absent garments (degenerate triangles).
export const ROW_WIDTH = CORNERS + 256;
export const farIndices = [];
function bakeFar(corners,base,spec,count,{hatStart,legSides}) {
  let cursor=CORNERS;
  const emit=farIndices.length ? null : [];
  function band(start,n,rings,sides=n,cap=false) {
    const first=cursor;
    for (const r of rings) {
      for (let j=0;j<=sides;j++) {
        const i=Math.round(j*n/sides);
        const src=start===null?0:start*3+Math.max(0,r-1)*n*6+
          (r ? (i ? (i-1)*6+2 : 5) : (i===n ? (i-1)*6+1 : i*6));
        if (src>=count || cursor>=ROW_WIDTH) throw Error('Crowd LOD topology changed');
        const a=base+src*4,b=base+cursor++*4;
        corners[b]=corners[a]; corners[b+1]=corners[a+1];
        corners[b+2]=corners[a+2]; corners[b+3]=corners[a+3];
      }
    }
    if (!emit) return;
    const last=cursor-sides-1;
    for (let l=first;l<last;l+=sides+1) {
      const h=l+sides+1;
      for (let j=0;j<sides;j++) emit.push(l+j,l+j+1,h+j+1,l+j,h+j+1,h+j);
    }
    if (cap) for(let j=1;j<sides-1;j++) emit.push(last,last+j,last+j+1);
  }
  // Each loft in parts-original emits pairs of triangles around each ring.
  band(0,8,[0,2,3,4]);
  const stride=63+legSides*6+32; // arm and hand, three leg bands, shoe
  for (const arm of [76,76+stride]) {
    band(arm,5,[0,3,5],5,true);
    band(arm+63,legSides,[0,2,3],5);
    band(arm+63+legSides*6,6,[0,2],6,true);
  }
  const skirt=spec.bottom===3;
  const waist=76+stride*2;
  band(skirt?waist:null,8,[0,1]);
  const head=waist+(skirt?16:0);
  band(head,8,[0,1,3,5],8,true);
  // Use the builder's true hat offset, including tied hair under hats.
  if (spec.hat) band(hatStart,8,[0,1,2],8,true);
  else band(spec.hair?head+98:null,8,[0,1,2],8,true);
  if (emit) farIndices.push(...emit);
}

// The position of every point in the current pose, as mesh.getVertexPosition
// gives it and to the same bit (same products in the same order). That works
// out each bone's matrix again for every point and every weight, and with
// some hundred poses a look this was most of the crowd's preparation.
const boneMatrix = new Matrix4();
function skinner(mesh, indices) {
  const {position,skinIndex,skinWeight} = mesh.geometry.attributes, {bones,boneInverses} = mesh.skeleton;
  const n = indices.length, rest = new Float64Array(n*4), joints = new Uint16Array(n*4), weights = new Float64Array(n*4);
  const b = mesh.bindMatrix.elements, M = new Float64Array(bones.length*16);
  for (let i=0;i<n;i++) {
    const at = indices[i], x = position.getX(at), y = position.getY(at), z = position.getZ(at);
    for (let k=0;k<4;k++) {
      rest[i*4+k] = b[k]*x+b[k+4]*y+b[k+8]*z+b[k+12]*1;
      joints[i*4+k] = skinIndex.getComponent(at,k);
      weights[i*4+k] = skinWeight.getComponent(at,k);
    }
  }
  return (out, start) => {
    for (let k=0;k<bones.length;k++) M.set(boneMatrix.multiplyMatrices(bones[k].matrixWorld,boneInverses[k]).elements,k*16);
    const e = mesh.bindMatrixInverse.elements;
    for (let i=0;i<n;i++) {
      const q = i*4, x = rest[q], y = rest[q+1], z = rest[q+2], w = rest[q+3];
      let X = 0, Y = 0, Z = 0;
      for (let k=0;k<4;k++) {
        const weight = weights[q+k];
        if (weight===0) continue;
        const m = joints[q+k]*16;
        X += (M[m]*x+M[m+4]*y+M[m+8]*z+M[m+12]*w)*weight;
        Y += (M[m+1]*x+M[m+5]*y+M[m+9]*z+M[m+13]*w)*weight;
        Z += (M[m+2]*x+M[m+6]*y+M[m+10]*z+M[m+14]*w)*weight;
      }
      const d = 1/(e[3]*X+e[7]*Y+e[11]*Z+e[15]), p = start+q;
      out[p] = half((e[0]*X+e[4]*Y+e[8]*Z+e[12])*d);
      out[p+1] = half((e[1]*X+e[5]*Y+e[9]*Z+e[13])*d);
      out[p+2] = half((e[2]*X+e[6]*Y+e[10]*Z+e[14])*d);
    }
  };
}

function bakeMesh(mesh, corners, positions, index, spec) {
  clips ??= motions(T);
  const tracks = {};
  for (const clip of clips) {
    if (!['Idle','Walk','Sprint','Swim','Seat'].includes(clip.name)) continue;
    const channels = clip.tracks.map(track => {
      const [joint,property] = track.name.split('.');
      return {target:mesh.getObjectByName(joint)[property],sample:track.createInterpolant()};
    });
    tracks[clip.name] = {duration:clip.duration,channels};
  }
  // UV seams and faceted shading split the vertices. Share their animated
  // positions whenever the rest coordinates and skin influences are equal.
  const {position,uv,color,skinIndex} = mesh.geometry.attributes;
  const legTris=mesh.userData.legSides*6, secondLeg=139+63+legTris+32, waist=secondLeg+legTris+32;
  const found = new Map(), indices = [];
  const x = index % COLS, y = ROWS - 1 - Math.floor(index / COLS);
  for (let i=0; i<position.count; i++) {
    const key = position.getX(i)+','+position.getY(i)+','+position.getZ(i)+'/'+skinIndex.getX(i)+'/'+skinIndex.getY(i);
    let id = found.get(key);
    if (id===undefined) {
      id = indices.length;
      indices.push(i);
      found.set(key,id);
    }
    const p = (index*ROW_WIDTH+i)*4;
    corners[p] = half((x + uv.getX(i))/COLS);
    corners[p+1] = half((y + uv.getY(i))/ROWS);
    corners[p+2] = half(color.getX(i));
    // Encode the lower garment in the spare exact integer range of
    // the half-float point index. The far mesh copies these same corners.
    const tri=Math.floor(i/3);
    const pants=(tri>=139 && tri<139+legTris)||(tri>=secondLeg && tri<secondLeg+legTris)||(spec.bottom===3 && tri>=waist && tri<waist+16);
    corners[p+3] = half(id+(pants?512:0));
  }
  const guide=isWanderer(index);
  if (indices.length+(guide?8:0)>POINTS || position.count+(guide?36:0)>CORNERS) throw Error('Crowd geometry budget exceeded');
  if (guide) guideCorners(corners,(index*ROW_WIDTH+position.count)*4,indices.length,x,y,COLS,ROWS,half);
  bakeFar(corners,index*ROW_WIDTH*4,spec,position.count,mesh.userData);
  const point = new Vector3(), skin = skinner(mesh,indices);
  let row = index*STRIDE;
  for (const [name,n] of Object.entries(cycles)) {
    const prop=handProps[index];
    const grip=(prop==='mic' && name==='dance') || (prop==='phone' && name==='idle')
      ? grips[index]=Array.from({length:n},()=>new Vector3()) : null;
    for (let frame=0;frame<=n;frame++) {
      const palm = row*6, start = row++*POINTS*4;
      if (frame && frame===n && name!=='rise') {
        positions.copyWithin(start,start-n*POINTS*4,start-(n-1)*POINTS*4);
        hands.copyWithin(palm,palm-n*6,palm-n*6+6);
        continue;
      }
      setPose(mesh,tracks,name,n ? frame/n : 0,prop,index);
      mesh.updateMatrixWorld(true);
      if (guide && grip) guidePose(positions,start+indices.length*4,point,mesh.skeleton.bones,half);
      if (grip) grip[frame].set(-.081,-.251,.065).applyMatrix4(mesh.skeleton.bones[4].matrixWorld);
      point.set(-.081,-.251,.065).applyMatrix4(mesh.skeleton.bones[4].matrixWorld).toArray(hands,palm);
      point.set(.081,-.251,.065).applyMatrix4(mesh.skeleton.bones[9].matrixWorld).toArray(hands,palm+3);
      skin(positions,start);
    }
  }
  // Retain only the unique rest points and their joint weights. Each look
  // shares one scratch skeleton across all active fighters and impacts.
  const compact=new BufferGeometry();
  for (const name of ['position','skinIndex','skinWeight']) {
    const attr=mesh.geometry.attributes[name], n=attr.itemSize;
    const Type=name==='skinIndex'?Uint16BufferAttribute:Float32BufferAttribute;
    const dst=new Type(indices.length*n,n);
    for (let i=0;i<indices.length;i++) dst.copyAt(i,attr,indices[i]);
    compact.setAttribute(name,dst);
  }
  const rig=new SkinnedMesh(compact,mesh.material);
  rig.bind(mesh.skeleton,mesh.bindMatrix);
  rig.add(mesh.skeleton.bones[0]);
  rig.material=null;
  return sampleRig(rig,indices.length,guide);
}

function sampleRig(mesh,n,guide) {
  const point=new Vector3(), bones=mesh.skeleton.bones;
  return (data,start,pose,phase,state,elapsed,duration,roll,id)=>{
    // Live slots may have just been used by a larger character.
    if (guide) data.fill(0,start+n*4,start+(n+8)*4);
    bones[1].position.y=.18;
    if (duration>0) tumble(state,bones,elapsed,duration,roll,id);
    else poseFight(bones,pose,phase);
    mesh.updateMatrixWorld(true);
    for (let i=0;i<n;i++) {
      mesh.getVertexPosition(i,point);
      const p=start+i*4;
      data[p]=point.x;
      data[p+1]=point.y;
      data[p+2]=point.z;
    }
  };
}

export function bakeLook(index, context, corners, positions) {
  const spec=params(clean(looks[index]));
  // Key just the fabric. Skin, prints, folds and accessory pixels are
  // already painted on top by the character builder.
  if(dyed[index]){
    if(!['sugo','bomber','metal'].includes(spec.game.top))spec.shirt='#00ff00';
    spec.pants='#00ff00';
  }
  if (isWanderer(index)) dressWanderer(spec);
  const actor = build(T,spec), mesh = actor.children[0];
  const canvas = mesh.material.map.image;
  try {
    paintRole(index,canvas);
    if (isWanderer(index)) fitWanderer(mesh,spec.hat);
    context.drawImage(canvas,index%COLS*TILE,Math.floor(index/COLS)*TILE,TILE,TILE);
    return bakeMesh(mesh,corners,positions,index,spec);
  } finally {
    mesh.geometry.dispose();
    mesh.skeleton.dispose();
    mesh.material.map.dispose();
    mesh.material.dispose();
    canvas.width = canvas.height = 1;
  }
}
