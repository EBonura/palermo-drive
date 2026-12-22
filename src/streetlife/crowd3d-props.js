// Small batches for the silhouettes that don't belong in the human animation atlas.
// Coordinates follow the walker (+Z forward) and are measured from the pavement.
import {
  BoxGeometry, BufferGeometry, Color, CylinderGeometry, DynamicDrawUsage, Euler,
  Float32BufferAttribute, IcosahedronGeometry, InstancedBufferAttribute,
  InstancedMesh, MeshBasicMaterial, Object3D, Vector3
} from 'three';

import { grips } from './crowd3d-bake.js';
import { lookIndex, handProps } from './crowd3d-looks.js';
const LIMIT=128, steel=0x9facbf, rubber=0x242034, fabric=0x235684;
// Umbrellas, bags and drinks. The first six are umbrellas: Palermo's are mostly dark.
export const TINTS=[0x24242e,0x1f3158,0x7a2130,0x2c5a48,0xd8a72c,0xb84a78, 0xf2efe6,0x4b2a12,0xc8442e,0x2e7d6b,0xe0cfa8];
const GLOW=0xa9d4ff;   // a lit screen: brighter than anything around it at night
export const PAPER_CUP=6, BEER=7, BAGS=[6,8,9,10];
function model(kind,capacity=LIMIT) {
  const box=new BoxGeometry().toNonIndexed(), ball=new IcosahedronGeometry(.5),
    disc=new CylinderGeometry(.5,.5,1,8).toNonIndexed().rotateZ(Math.PI/2);
  const pos=[], rgb=[], motion=[], v=new Vector3(), n=new Vector3(), r=new Euler(), c=new Color();
  function part(shape,color,x,y,z,w,h,d,rx=0,swing=0,rz=0) {
    r.set(rx,0,rz);
    c.set(color??0xffffff);
    const {position,normal}=shape.attributes;
    for(let i=0;i<position.count;i++) {
      v.fromBufferAttribute(position,i).set(v.x*w,v.y*h,v.z*d).applyEuler(r);
      n.fromBufferAttribute(normal,i).applyEuler(r);
      const light=.78+.22*n.y+.11*n.z;
      pos.push(v.x+x,v.y+y,v.z+z);
      rgb.push(c.r*light,c.g*light,c.b*light);
      motion.push(swing,color==null?1:color===GLOW?2:0);
    }
  }
  function wheel(x,z,d) {
    part(disc,rubber,x,d/2,z,.05,d,d);
    part(disc,steel,x,d/2,z,.06,d*.76,d*.76);
    if(d>.4) part(disc,0x475276,x,d/2,z,.07,.15,.15);
  }
  if(kind==='mic') {
    part(disc,0x282631,0,0,0,.31,.053,.053,0,0,Math.PI/2);
    part(disc,0xffbd32,0,.083,0,.028,.057,.057,0,0,Math.PI/2);
    part(ball,0xd9e2f6,0,.161,0,.117,.131,.117);
    part(disc,0x34303b,0,.159,0,.019,.114,.114,0,0,Math.PI/2);
  } else if (kind==='phone') {
    part(box,0x22232b,0,.065,.053,.116,.211,.028);
    part(box,0x6295cc,0,.065,.037,.099,.185,.004);
    part(box,0x737790,.025,.128,.071,.051,.055,.011);
    part(ball,0x10111c,.028,.132,.079,.034,.034,.015);
    part(ball,0xff5536,-.031,.132,.069,.014,.014,.009);
  } else if (kind==='umbrella') {
    // Eight tinted panels, each its own shade, over a dark shaft. Held at the origin.
    const n=8, rib=.66, top=1.02, low=.8, tint=(a,b,c2,k)=>{
      for(const q of [a,b,c2]) { pos.push(...q); rgb.push(k,k,k); motion.push(0,1); }
    };
    const at=(j,r2,y)=>[Math.sin(j*2*Math.PI/n)*r2,y,Math.cos(j*2*Math.PI/n)*r2];
    for(let j=0;j<n;j++) {
      const k=.86+.14*Math.cos((j+.5)*2*Math.PI/n)-(j&1)*.07, mid=.94;
      tint([0,top,0],at(j,rib*.55,mid),at(j+1,rib*.55,mid),k);
      tint(at(j,rib*.55,mid),at(j,rib,low),at(j+1,rib,low),k*.92);
      tint(at(j,rib*.55,mid),at(j+1,rib,low),at(j+1,rib*.55,mid),k*.92);
      // The shaded lining, seen from below.
      tint([0,top-.02,0],at(j+1,rib*.98,low),at(j,rib*.98,low),.5);
    }
    part(box,rubber,0,.48,0,.022,1.1,.022);
    part(box,0x6b4a2c,0,-.02,0,.04,.15,.04);
  } else if (kind==='cell') {
    part(box,0x191a22,0,.05,0,.078,.15,.016);
    part(box,GLOW,0,.05,-.01,.066,.13,.004);
  } else if (kind==='cup') {
    part(disc,null,0,.035,0,.13,.068,.068,0,0,Math.PI/2);
    part(disc,null,0,.13,0,.08,.034,.034,0,0,Math.PI/2);
  } else if (kind==='bag') {
    part(box,null,0,-.29,0,.13,.33,.29);
    part(box,0xf4ead8,0,-.27,0,.136,.1,.17);
    for(const s of [-1,1]) part(box,0x3a2f33,0,-.06,s*.055,.018,.16,.018,s*.5);
  } else if (kind==='cane') {
    part(box,0x5a3820,0,-.36,.03,.034,.78,.034);
    part(box,0x7a5130,0,.03,.01,.042,.042,.16);
  } else if(kind==='wheelchair') {
    part(box,fabric,0,.406,0,.5,.055,.43);
    part(box,fabric,0,.635,-.197,.5,.47,.05,-.08);
    part(box,steel,0,.071,.409,.42,.035,.23);
    for(const s of [-1,1]) {
      wheel(.306*s,-.06,.596);
      wheel(.239*s,.275,.152);
      part(box,steel,.24*s,.62,-.225,.036,.81,.036,-.08);
      part(box,rubber,.24*s,1.015,-.323,.048,.05,.16);
      part(box,steel,.225*s,.375,.252,.035,.684,.035,-.444);
      part(box,rubber,.242*s,.681,.01,.06,.05,.43);
      part(box,steel,.234*s,.296,.076,.04,.04,.331);
    }
  } else if(kind==='mamma') {
    const plum=0x982e50;
    part(box,plum,0,.56,.751,.532,.24,.762);
    part(box,0xffc796,0,.693,.748,.54,.043,.77);
    part(ball,0xffe8bf,0,.74,.64,.47,.18,.42);
    part(ball,plum,0,.773,.969,.64,.64,.46);
    part(box,plum,0,.973,.847,.53,.13,.28,.18);
    part(box,rubber,0,.914,.257,.54,.045,.045);
    for(const s of [-1,1]) {
      wheel(.262*s,.443,.216);
      wheel(.262*s,1.028,.188);
      part(box,steel,s*.232,.508,.633,.04,1.12,.04,-.745);
      part(box,steel,s*.233,.307,.651,.04,.58,.04,.83);
    }
  } else {
    // Null colour marks fur tinted per dog in the shader.
    part(ball,null,.586,.306,.455,.33,.385,.582);
    part(ball,null,.586,.506,.689,.355,.323,.331);
    part(ball,0xffe4bc,.586,.451,.821,.225,.138,.186);
    part(box,rubber,.586,.495,.898,.077,.046,.05);
    part(box,0xc92345,.586,.395,.627,.288,.048,.202);
    part(box,null,.586,.46,.176,.063,.297,.066,-.6,.25);
    for(const s of [-1,1]) {
      part(box,rubber,.586+s*.071,.533,.822,.032,.042,.028);
      part(box,0x553225,.586+s*.154,.532,.663,.062,.161,.104,.2,0,.23*s);
      for(const end of [-1,1]) {
        const x=.586+s*.088,z=.452+end*.134;
        part(box,null,x,.147,z,.079,.234,.09,0,s*end);
        part(box,0xffe4bc,x,.041,z+.019,.084,.075,.12,0,s*end);
      }
    }
    part(box,0xb92f44,.375,.617,.331,.015,.851,.015,-1.068,0,.759);
  }
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(pos,3));
  // Align the handle with the baked hand position and leave room for the stride.
  if(kind==="mamma") g.translate(0,0,.35-.257);
  g.setAttribute('color',new Float32BufferAttribute(rgb,3));
  g.setAttribute('motion',new Float32BufferAttribute(motion,2));
  g.setAttribute('frame',new InstancedBufferAttribute(new Float32Array(Math.max(LIMIT,capacity)*3),3).setUsage(DynamicDrawUsage));
  return g;
}

export function createCrowdProps(scene) {
  const mat=new MeshBasicMaterial({vertexColors:true});
  mat.onBeforeCompile=shader=>{
    shader.vertexShader=`const vec3 tints[${TINTS.length}]=vec3[](${TINTS.map(h=>`vec3(${new Color(h).toArray().map(v=>v.toFixed(3))})`)});\n`+'attribute vec2 motion; attribute vec3 frame; varying float coverage;\n'+shader.vertexShader
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        transformed.z += motion.x * frame.x;
        coverage = frame.y;`)
      .replace('#include <color_vertex>',`#include <color_vertex>
        if (motion.y > 1.5) vColor.rgb *= 1.9;
        else if (motion.y > .5) vColor.rgb *= frame.z > 2.5 ? tints[int(frame.z+.5)-3] : frame.z < .5 ? vec3(.53,.23,.072) :
          (frame.z < 1.5 ? vec3(.86,.79,.67) : vec3(.05,.038,.038));`);
    shader.fragmentShader='varying float coverage;\n'+shader.fragmentShader
      .replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
        if (coverage<1. && coverage<fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))) discard;`);
  };
  function batch(kind,capacity=LIMIT) {
    const m=new InstancedMesh(model(kind,capacity),mat,capacity);
    m.name='crowd-'+kind;
    m.instanceMatrix.setUsage(DynamicDrawUsage);
    m.frustumCulled=false;
    m.count=0;
    m.visible=false;
    scene.add(m);
    return m;
  }
  const chair=batch('wheelchair'),pram=batch('mamma'),dog=batch('dogwalker');
  const all=[chair,pram,dog],pose=new Object3D();
  const carried=Object.create(null);
  let mic, phone;
  function upload(attr,count) {
    attr.clearUpdateRanges();
    attr.addUpdateRange(0,count*attr.itemSize);
    attr.needsUpdate=true;
  }
  return {
    begin(nightK=0) {
      mat.color.setScalar(1-nightK*.58);
      for(const m of all) m.count=0;
    },
    hold(x,y,z,heading,scale,id,motion,phase) {
      const row=lookIndex(id,0), keys=grips[row], isMic=handProps[row]==='mic';
      if (!keys || motion!==(isMic?'dance':'idle')) return;
      if (isMic && !mic) all.push(mic=batch('mic',4));
      if (!isMic && !phone) all.push(phone=batch('phone',1));
      const m=isMic?mic:phone;
      if (m.count>=m.instanceMatrix.count) return;
      const frame=(phase-Math.floor(phase))*keys.length, i=Math.floor(frame);
      const pos=pose.position.lerpVectors(keys[i],keys[(i+1)%keys.length],frame-i);
      const cos=Math.cos(heading),sin=Math.sin(heading);
      pos.set(x+scale*(cos*pos.x+sin*pos.z),y+scale*pos.y,z+scale*(cos*pos.z-sin*pos.x));
      // Turn the phone screen back toward his face as he films.
      pose.rotation.set(isMic?-.66:.18,isMic?heading:heading-.47,isMic?-.58:0,'YXZ');
      pose.scale.setScalar(isMic?scale:.87*scale);
      pose.updateMatrix();
      m.setMatrixAt(m.count,pose.matrix);
      m.geometry.attributes.frame.setXYZ(m.count++,0,1,0);
    },
    // Something in a hand: see crowd.hand. open folds an umbrella away.
    carry(kind,at,heading,tint=0,fade=1,open=1,lean=0) {
      let m=carried[kind];
      if(!m) all.push(m=carried[kind]=batch(kind,kind==='umbrella'?256:64));
      if(m.count>=m.instanceMatrix.count || fade<=0) return;
      pose.position.copy(at);
      pose.rotation.set(lean,heading,0,'YXZ');
      pose.scale.set(at.scale*open,at.scale,at.scale*open);
      pose.updateMatrix();
      m.setMatrixAt(m.count,pose.matrix);
      m.geometry.attributes.frame.setXYZ(m.count++,0,fade,3+tint);
    },
    add(x,y,z,heading,scale,id,phase=0,fade=1,tip=0) {
      const m=id==='wheelchair'||id==='chair_empty'?chair:id==='mamma'?pram:id?.startsWith('dogwalker')?dog:null;
      if(!m || m.count===LIMIT || fade<=0) return;
      const i=m.count++;
      pose.position.set(x,y+Math.abs(Math.sin(tip))*.32*scale,z);
      pose.rotation.set(0,heading,tip,'YXZ');
      pose.scale.setScalar(scale);
      pose.updateMatrix();
      m.setMatrixAt(i,pose.matrix);
      m.geometry.attributes.frame.setXYZ(i,Math.sin(phase*4*Math.PI)*.065,fade,id==='dogwalker2'?1:id==='dogwalker3'?2:0);
    },
    end() {
      for(const m of all) {
        m.visible=m.count>0;
        if(!m.visible) continue;
        upload(m.instanceMatrix,m.count);
        upload(m.geometry.attributes.frame,m.count);
      }
    },
    dispose() {
      for(const m of all) {
        scene.remove(m);
        m.dispose();
        m.geometry.dispose();
      }
      mat.dispose();
    }
  };
}
