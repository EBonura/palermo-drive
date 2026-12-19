// Hinges and character contact points for the three player-owned Ape bodies.
// Door geometry starts in the same frame as tilt so the closed panels can be
// batched with the rest of the cab. Only the near, opening cab needs pivots.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MAT } from './vehicle-art.js';
import { box } from './vehicle-kit.js';

export function cabDoors(K,M,passenger=false) {
  const T=K.on('tilt'), scale=K.s, van=scale<1;
  const hinge=passenger?[.579,.77]:[.55,.89];
  const handle=passenger?[.635,.818,.211]:[.633,.894,.088];
  const rail=passenger?[.506,.87,.457]:[.454,.92,.45];
  K.spec.cab={scale,hinge,handle,rail,passenger};
  if(!passenger)T.add(MAT.dark,box(.42,.25,.348),0,van ? .496 : .55,.09);
  for(const s of [-1,1]){
    const key=s>0?'leftDoor':'rightDoor';
    K.group(key,K.g.tilt.o);
    const D=K.on(key);
    T.add(MAT.dark,box(.164,.039,.49),s*.641,.293,.44);
    T.add(MAT.chrome,box(.025,.034,.49),s*.725,.294,.44);
    if(passenger) {
      // A low vinyl gate and polished rail, matching the open rear doors.
      D.add(M.door,box(.033,.347,.596),s*.579,.641,.464);
      D.add(MAT.chrome,box(.042,.025,.606),s*.579,.827,.464);
      D.add(MAT.dark,box(.042,.023,.591),s*.579,.465,.464);
      for(const z of [.18,.746]) D.add(MAT.chrome,box(.042,.38,.024),s*.579,.647,z);
    } else {
      const yaw=-s*Math.atan2(.12,1.44);
      D.add(M.body,box(.043,.595,.966),s*.555,.721,.399,0,yaw);
      D.add(MAT.dark,box(.047,.029,.925),s*.558,.993,.4,0,yaw);
      D.add(MAT.chrome,box(.046,.012,.917),s*.56,.477,.4,0,yaw);
      if(van) D.add(M.trim,box(.047,.071,.909),s*.559,.926,.4,0,yaw);
      // Fixed triangular quarter-light ahead of the hinge. The glass,
      // weatherstrip and top rail swing clear together.
      const back=[s*.579,1.019,-.078], front=[s*.512,1.019,.873];
      const top=[s*.469,1.821,.826], rear=[s*.554,1.821,-.084];
      const pane=(target,...points)=>{
        const geo=new THREE.BufferGeometry();
        const [a,b,c,d]=s>0?points.reverse():points;
        geo.setAttribute('position',new THREE.Float32BufferAttribute([...a,...b,...c,...a,...c,...d],3));
        geo.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,1,1,0,0,1,1,0,1],2));
        geo.computeVertexNormals();
        target.add(MAT.glaze,geo);
      };
      pane(D,back,front,top,rear);
      pane(T,front,[s*.474,1.019,1.262],[s*.45,1.821,.872],top);
      D.limb(M.body,top,rear,.055);
      D.limb(MAT.black,front,top,.029);
      D.limb(M.body,back,rear,.032);
      T.limb(M.body,[s*.59,.421,-.105],[s*.59,1.027,-.105],.06);
      T.limb(M.body,[s*.51,.418,.89],[s*.51,1.025,.89],.071);
      T.limb(M.body,top,[s*.45,1.821,.879],.055);
    }
    const [x,y,z]=handle;
    D.add(MAT.dark,box(.049,.06,.143),s*(x-.031),y,z);
    D.add(MAT.chrome,box(.029,.025,.147),s*(x+.011),y,z);
    const [rx,ry,rz]=rail;
    D.add(MAT.chrome,box(.024,.024,.497),s*rx,ry,rz);
    for(const end of [-.24,.24]){
      const mount=passenger ? .571 : .537-.083*(rz+end-.399);
      D.limb(MAT.chrome,[s*rx,ry,rz+end],[s*mount,ry-.067,rz+end],.022);
    }
  }
}

// Keep the exact closed geometry for the entire drive, with no extra draw
// calls. Only keep separate copies of materials shared across the seam.
export function batchCab(groups) {
  const left=groups['leftDoor#1'],right=groups['rightDoor#1'];
  delete groups['leftDoor#1']; delete groups['rightDoor#1'];
  delete groups.leftDoor; delete groups.rightDoor;
  const fixed=[],spare=[],closed=groups['tilt#1'];
  const bins=new Map();
  for(const piece of [...left,...right]){
    let bin=bins.get(piece.mat);
    if(!bin) bins.set(piece.mat,bin=[]);
    bin.push(piece);
  }
  for(const [material,panels] of bins){
    const i=closed.findIndex(piece=>piece.mat===material);
    if(i>=0){
      const [body]=closed.splice(i,1);
      fixed.push(body);
      panels.unshift(body);
    }
    spare.push(...panels);
    closed.push({...panels[0],geom:mergeGeometries(panels.map(piece=>piece.geom),false)});
  }
  return {left,right,fixed,spare,count:bins.size};
}

export function mountCab(rig,closed,paint) {
  const {tilt,driver,tpl,bar}=rig, {scale:k,hinge,handle,rail,passenger}=tpl.spec.cab;
  const {left,right,fixed}=tpl.openCab;
  const root=new THREE.Group(), moving=new THREE.Group();
  root.position.fromArray(tpl.spec.tiltPivot).negate();
  tilt.add(root);
  closed.parent.add(moving);
  moving.visible=false;
  const [x,z]=hinge;
  const anchors={
    seat:[0,k<1 ? .704 : passenger ? .926 : .9,.18*k],
    step:[.66*k,.312*k,.46*k], exit:[1.02,0,-.28],
    footL:[.16*k,.56*k,.602*k],footR:[-.16*k,.56*k,.602*k],
    handle:[],rail:[],gripL:[],gripR:[]
  };
  function attach(parent,list){
    for(const piece of list){
      const mesh=new THREE.Mesh(piece.geom,piece.pal?paint:piece.mat);
      mesh.castShadow=piece.shadow;
      parent.add(mesh);
    }
  }
  function pivot(sign,pieces){
    const joint=new THREE.Group(),panel=new THREE.Group();
    joint.position.set(sign*x*k,0,z*k);
    panel.position.copy(joint.position).negate();
    moving.add(joint); joint.add(panel); attach(panel,pieces);
    return joint;
  }
  let L,R,lastDoor,lastOther,lastTurn;
  function update({door=0,otherDoor=0}={}){
    if(lastDoor!==door || lastOther!==otherDoor){
      lastDoor=door; lastOther=otherDoor;
      moving.visible=door>0 || otherDoor>0;
      closed.visible=!moving.visible;
      if(moving.visible && !L){
        attach(moving,fixed);
        L=pivot(1,left); R=pivot(-1,right);
      }
      const open=Math.PI*.42;
      if(L){ L.rotation.y=-open*door; R.rotation.y=open*otherDoor; }
      const angle=-open*Math.max(door,otherDoor), c=Math.cos(angle),s=Math.sin(angle);
      // The pose solver mirrors these positive-X targets on a right exit.
      for(const [out,p] of [[anchors.handle,handle],[anchors.rail,rail]]){
        out[0]=k*(x+(p[0]-x)*c+(p[2]-z)*s);
        out[1]=k*p[1];
        out[2]=k*(z+(p[2]-z)*c-(p[0]-x)*s);
      }
    }
    // Read the posed bar, even when the vehicle coasts away independently.
    const turn=bar.rotation.y;
    if(lastTurn===turn)return;
    lastTurn=turn;
    const grip=(passenger ? .342 : .351)*k, dx=grip*Math.cos(turn),dz=grip*Math.sin(turn);
    const [bx,by,bz]=tpl.spec.barPos, {gripL,gripR}=anchors;
    gripL[0]=bx+dx; gripL[1]=by; gripL[2]=bz-dz;
    gripR[0]=bx-dx; gripR[1]=by; gripR[2]=bz+dz;
  }
  update();
  return {root,anchors,update,enabled:false,cockpit:false,
    setDriver3D(enabled){
      this.enabled=enabled;
      if(enabled)driver.visible=false;
      else if(moving.visible)update();
    }
  };
}
