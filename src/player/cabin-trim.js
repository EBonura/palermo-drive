// These meshes are a camera overlay. Their local viewing direction never
// changes. Bake soft overhead light and face shading into each corner, then
// paint opaque trim back to front in one pass. Glass uses vertex alpha, live screens keep
// their own materials. The wheel rotates in its own local frame.
import * as THREE from 'three';

function combine(group, owned, order, isWheel) {
  const parts = group.children.filter(o => o.isMesh && !o.material.map);
  parts.sort((a,b) => a.renderOrder-b.renderOrder || a.position.z-b.position.z);
  let vertices=0, indices=0;
  for(const o of parts){
    vertices+=o.geometry.attributes.position.count;
    indices+=o.geometry.index.count;
  }
  const xyz=new Float32Array(vertices*3), rgba=new Uint16Array(vertices*4), index=new Uint16Array(indices);
  const v=new THREE.Vector3(), n=new THREE.Vector3();
  const a=new THREE.Vector3(), b=new THREE.Vector3(), c0=new THREE.Vector3();
  let offset=0, cursor=0;
  for(const o of parts){
    o.updateMatrix();
    const {position,normal}=o.geometry.attributes, c=o.material.color;
    for(let i=0;i<position.count;i++){
      v.fromBufferAttribute(position,i).applyMatrix4(o.matrix);
      n.fromBufferAttribute(normal,i).transformDirection(o.matrix);
      const j=(offset+i)*3;
      v.toArray(xyz,j);
      const p=(offset+i)*4, opacity=o.material.opacity;
      const shine=Math.max(0,n.z*.89+n.y*.44-n.x*.12);
      const sky=.48+.34*n.z+.53*n.y-.17*n.x;
      const lift=opacity<1 ? 0 : .005*Math.max(0,n.y)+.027*shine**10;
      const gain=opacity<1 ? 1 : Math.max(.22,sky)*(isWheel?1:.92+Math.min(.28,v.y*.23));
      rgba[p]=Math.round(Math.min(1,c.r*gain+lift*.91)*65535);
      rgba[p+1]=Math.round(Math.min(1,c.g*gain+lift)*65535);
      rgba[p+2]=Math.round(Math.min(1,c.b*gain+lift*1.12)*65535);
      rgba[p+3]=Math.round(opacity*65535);
    }
    // The camera is fixed at the origin of the dashboard. The aspect
    // correction is a positive scale, so static back faces stay hidden.
    const src=o.geometry.index.array;
    for(let j=0;j<src.length;j+=3){
      const ia=src[j]+offset,ib=src[j+1]+offset,ic=src[j+2]+offset;
      if(!isWheel){
        a.fromArray(xyz,ia*3);
        b.fromArray(xyz,ib*3).sub(a);
        c0.fromArray(xyz,ic*3).sub(a);
        if(b.cross(c0).dot(a)>1e-8)continue;
      }
      index[cursor++]=ia;index[cursor++]=ib;index[cursor++]=ic;
    }
    offset+=position.count;
    group.remove(o);
  }
  const g=new THREE.BufferGeometry();
  g.setIndex(new THREE.BufferAttribute(index.subarray(0,cursor),1));
  g.setAttribute('position',new THREE.BufferAttribute(xyz,3));
  g.setAttribute('color',new THREE.BufferAttribute(rgba,4,true));
  const mat=new THREE.MeshBasicMaterial({vertexColors:true,depthTest:false,depthWrite:false,transparent:true});
  const batch=new THREE.Mesh(g,mat);
  batch.name=group.name+'-trim';
  batch.renderOrder=order;
  group.add(batch);
  owned.push(g,mat);
}

export function finishCabin(root,wheel,bus) {
  const owned=[];
  // The fixed column was modelled relative to the pivot of the bus wheel.
  const column=root.getObjectByName('cockpit-bus-steering-column');
  if(column){
    column.updateMatrix();
    for(const piece of column.children.slice()){
      piece.applyMatrix4(column.matrix);
      root.add(piece);
    }
    root.remove(column);
  }
  // Glass is the innermost layer in the painter's order.
  for(const o of root.children)if(o.material?.opacity<1)o.renderOrder=o.material.opacity<.1?997:998;
  combine(root,owned,999,false);
  combine(wheel,owned,1005,true);
  const needle=instruments(root,owned,bus);
  // Scale the pivot's parent, not the wheel. Otherwise steering turns
  // a circular wheel into a changing ellipse on narrower viewports.
  const mount=new THREE.Group();
  mount.position.copy(wheel.position);
  wheel.position.set(0,0,0);
  mount.add(wheel);
  root.add(mount);
  const screen=root.getObjectByName('cockpit-bus-instruments');
  const dispose=root.userData.dispose;
  root.userData.dispose=()=>{
    for (const resource of owned)resource.dispose();
    owned.length=0;
    dispose();
  };
  return {
    needle,
    fit(ratio){
      const size=1+.24*(1-ratio);
      mount.scale.set(size,ratio*size,1);
      if(screen)screen.scale.y=ratio;
      if(needle){
        needle.parent.scale.y=ratio;
        needle.parent.position.y=-.436*(1-ratio);
      }
    }
  };
}

// One small map per cabin, painted once. The scale belongs to the physical
// dial (km/h), independent of the display units selected for the HUD.
function instruments(root,owned,bus) {
  const canvas=document.createElement('canvas');
  const crop=bus ? 256 : 0;
  canvas.width=512-crop; canvas.height=128;
  const g=canvas.getContext('2d');
  const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h);};
  if(bus)g.translate(-crop,0);
  else {
    const disc=(x,y,r,c)=>{g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();};
    const metal=g.createLinearGradient(0,4,0,124);
    metal.addColorStop(0,'#919aa1');metal.addColorStop(.3,'#3e4851');metal.addColorStop(1,'#171d25');
    g.fillStyle=metal;g.beginPath();g.roundRect(3,5,250,118,[48,48,12,12]);g.fill();
    g.fillStyle='#12171e';g.beginPath();g.roundRect(7,10,242,108,[43,43,10,10]);g.fill();
    for (const [cx,cy,r] of [[85,65,50],[194,60,34]]) {
      disc(cx,cy,r,'#8b989e');disc(cx,cy,r-2,'#242a31');disc(cx,cy,r-6,'#11151a');
      for(let i=0;i<=40;i++){
        const a=(.75+1.5*i/40)*Math.PI;
        g.save();g.translate(cx,cy);g.rotate(a);
        rect(r-10,0,i%4?3:7,i%4?1:2,i>33?'#ff845f':'#eee3cd');
        g.restore();
      }
    }
    g.textAlign='center';g.font='bold 10px system-ui';g.fillStyle='#fff2d8';
    for(let i=0;i<=5;i++){
      const a=(.75+.3*i)*Math.PI;
      g.fillText(String(i*40),85+30*Math.cos(a),68+30*Math.sin(a));
    }
    g.fillText('km/h',85,88);
    g.font='bold 13px system-ui';g.fillText('PD',194,65);
    rect(166,99,56,5,'#383f45');
    for(let i=0;i<5;i++)rect(168+i*11,99,8,4,'#eca975');
  }
  // Recessed louvres and a knurled thumb wheel.
  rect(260,4,248,80,'#6a737c');rect(263,7,242,74,'#0c1016');
  for(let i=0;i<6;i++){
    rect(266,11+i*11,236,6,'#262d34');
    rect(266,11+i*11,236,2,'#626975');
  }
  for(let x=288;x<495;x+=38)rect(x,9,3,69,'#15181c');
  rect(361,36,46,14,'#a7afb1');rect(361,48,46,4,'#4a5156');
  // Dash welt with broken stitch highlights.
  rect(260,92,248,32,'#252933');
  rect(260,95,248,3,'#777e85');rect(260,113,248,5,'#181c23');
  for(let i=261;i<505;i+=14)rect(i,104,9,2,'#888681');
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  const pos=[],uv=[],index=[];
  const panel=(x,y,w,h,l,t,r,b)=>{
    const i=pos.length/3;
    for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
      pos.push(x+w*(u-.5),y+h*(v-.5),-1.5);
      uv.push(((u?r:l)-crop)/canvas.width,1-(v?t:b)/128);
    }
    index.push(i,i+1,i+2,i,i+2,i+3);
  };
  const centre=-.329, height=-.436;
  if (!bus) {
    for(const x of [.175,.425])panel(x,-.60,.193,.07,260,4,508,84);
  }
  for(const side of [-1,1]){
    const x=side*(bus ? .56 : .91);
    panel(x,-.59,.155,.059,260,4,508,84);
    if(!bus)panel(side*.747,-.675,.475,.026,262,94,506,122);
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(index);
  // Keep the two dials and their needle on a shared aspect-correct mount.
  const cluster=new THREE.Group();
  if(!bus){
    const face=new THREE.PlaneGeometry(.51,.255);
    const uv0=face.attributes.uv;
    for(let i=0;i<uv0.count;i++)uv0.setX(i,uv0.getX(i)*.5);
    face.translate(centre,height,-1.5);
    const panelFace=new THREE.Mesh(face,new THREE.MeshBasicMaterial({map:texture,transparent:true,depthTest:false,depthWrite:false}));
    panelFace.renderOrder=1001;
    cluster.add(panelFace);
    root.add(cluster);
    owned.push(face,panelFace.material);
  }
  const mat=new THREE.MeshBasicMaterial({map:texture,transparent:true,depthTest:false,depthWrite:false});
  const mesh=new THREE.Mesh(geo,mat);
  mesh.renderOrder=1001;mesh.name='cockpit-inlays';root.add(mesh);
  owned.push(geo,mat,texture);
  if(bus)return;
  const hand=new THREE.BufferGeometry();
  hand.setAttribute('position',new THREE.Float32BufferAttribute([-.012,-.006,0,.081,0,0,-.012,.006,0],3));
  const red=new THREE.MeshBasicMaterial({color:'#ff7651',transparent:true,depthTest:false,depthWrite:false});
  const needle=new THREE.Mesh(hand,red);
  needle.name='cockpit-speed-needle';
  needle.position.set(centre-.086,height-.002,-1.5);needle.renderOrder=1002;
  cluster.add(needle);owned.push(hand,red);
  return needle;
}
