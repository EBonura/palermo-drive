// Barbera: the nearest fans use the street rigs. The rest share indexed
// sections, with the wave and the cheering driven on the GPU.
import * as THREE from 'three';
import { sliceOver } from '../core/slice.js';

export const crowdState = { hype: 0, seats: [] };   // seats: a few positions in the stands for the chant balloons (src/stadium/stadium.js)
// Cull and simplify distant sections independently. The closest rows join the
// existing instanced street crowd through a map of occupied seat cells.
const RADIUS=12;
const SHIRTS=['tifoso','tifosa','tifoso','tifoso_nonno','tifoso','tifosa','tifoso_kid','nightgirl','tifoso','tifosa','tifoso_nonno','tifoso','metal_long','tifoso','tifosa'];
const bucket=(x,z)=>x*65536+z;
const SCALE = 0.85, ROW = 1.0, SPACE = 1.05, FILL = 0.6, FILL_CURVA = 0.92;   // the fan is the crowd's person at this scale; rows 1 m up the slope, a fan every 1.05 m along them; the share of seats taken (the Curva Nord is packed)
const mulberry = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const lerp3 = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];

// Local height 1 corresponds to a standing adult. Narrow triangular
// sections give legs and sleeves depth without a separate rig per seat.
function terraceGeometry(){
  const xyz=[], index=[], parts=[];
  function point(x,y,z,part,lift=0) {
    parts.push(part,lift);
    return xyz.push(x,y,z)/3-1;
  }
  // The pitch-facing side stays broad. The two rear facets give the
  // head and shirt volume when looking along or down the terraces.
  function prism(y0,y1,w0,w1,d,part) {
    const a=point(-w0,y0,d,part), b=point(w0,y0,d,part), c=point(0,y0,-d,part);
    const u=point(-w1,y1,d,part), v=point(w1,y1,d,part), w=point(0,y1,-d,part);
    index.push(a,b,v,a,v,u,b,c,w,b,w,v,c,a,u,c,u,w);
  }
  for(const side of [-1,1]){
    // Fold each leg and sleeve along an oblique diagonal. Keep two
    // separate feet and independently raised hands at the scarf ends.
    const a=point(side*.041,0,.066,0), b=point(side*.188,0,-.082,0);
    const c=point(side*.02,.47,-.083,0), d=point(side*.185,.47,.082,0);
    const e=point(side*.145,.733,.11,1), f=point(side*.302,.735,-.056,1);
    const g=point(side*.284,.485,.16,2,1), h=point(side*.404,.485,.127,2,1);
    if(side>0) index.push(a,b,d,a,d,c,e,g,h,e,h,f);
    else index.push(a,d,b,a,c,d,e,h,g,e,f,h);
  }
  prism(.416,.775,.195,.253,.137,1);
  prism(.744,.94,.137,.17,.151,2);
  const l=point(-.178,.94,.157,0), r=point(.178,.94,.157,0);
  const back=point(0,.94,-.157,0), crown=point(0,1,.034,0);
  index.push(l,r,crown,r,back,crown,back,l,crown);
  // A folded scarf stretches between both hands as they go up.
  const k=parts.length/2;
  for(const y of [.45,.52])for(const x of [-.4,.4]){xyz.push(x,y,.18);parts.push(3,1);}
  index.push(k,k+1,k+3,k,k+3,k+2);
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  geo.setAttribute('aPart',new THREE.Float32BufferAttribute(parts,2));
  geo.setIndex(index);
  geo.computeVertexNormals();
  // Reuse the shaded vertices. Keep the waving scarf, separated feet
  // and a pitched head even at the far end of the ground.
  const mid=[1,16,18,9,18,17, 4,5,7,12,13,15,
    16,17,20,16,20,19,17,18,20,18,16,19,
    22,23,31,23,24,31,24,22,31, k,k+1,k+3,k,k+3,k+2];
  const far=[1,9,18, 16,17,20,16,20,19,19,20,18,
    22,23,31,23,24,31,24,22,31, k,k+1,k+3,k,k+3,k+2];
  geo.setIndex(index.concat(mid,far));
  geo.setDrawRange(0,index.length);
  return geo;
}

// ST[i][k]: the seat surface rows (x, y, z) of the bowl at sample k; tiers: [first row, second row, from, to]: the slopes the fans stand on; I, O: the inner and outer rings per sample;
// skip(x, y, z): true where there must be nobody (the vehicle gate); dense(x, z): true in the Curva Nord (src/stadium/curva-nord.js), where nearly every seat is taken
export function* buildCrowdSteps({ ST, I, O, tiers, skip, dense, gate, entrance }) {
  // Keep rows flat while counting occupied seats. The final matrix array is
  // sized once, without a pair of intermediate JS arrays for every fan.
  const N = I.length, R = mulberry(20260502), P = [], stride = 9, starts=[];
  for (const [ia, ib, f0, f1] of tiers) for (let k = 0; k < N; k++) {
    if (sliceOver()) yield;
    if (k % Math.ceil(N/8) === 0) starts.push(P.length/stride);
    const k1 = (k + 1) % N, fx = I[k][0] - O[k][0], fz = I[k][1] - O[k][1], fl = Math.hypot(fx, fz) || 1, yaw = Math.atan2(fx / fl, fz / fl);   // facing the pitch
    const slope = Math.hypot(ST[ib][k][0] - ST[ia][k][0], ST[ib][k][1] - ST[ia][k][1], ST[ib][k][2] - ST[ia][k][2]) * (f1 - f0), nr = Math.max(2, Math.floor(slope / ROW));
    for (let r = 0; r < nr; r++) {
      const f = f0 + (f1 - f0) * (r + 0.5) / nr, a = lerp3(ST[ia][k], ST[ib][k], f), b = lerp3(ST[ia][k1], ST[ib][k1], f), len = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(len / SPACE));
      for (let j = 0; j < n; j++) {
        const t = (j + 0.3 + R() * 0.4) / n;
        let x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t;
        const y = a[1] + (b[1] - a[1]) * t;
        if (R() > (dense && dense(x, z) ? FILL_CURVA : FILL)) continue;
        x += (R() - 0.5) * 0.3; z += (R() - 0.5) * 0.3;
        if (skip && skip(x, y, z)) continue;
        P.push(x, y, z, yaw, 0.9 + R() * 0.2, Math.floor(R() * SHIRTS.length), R(), (k + t) / N, R());
      }
    }
  }
  const n=P.length/stride, W=SCALE, H=1.71*SCALE;
  const geo=terraceGeometry(), fan=new Uint8Array(n*4);

  const U={uNear2:{value:0},uTime:{value:0},uHype:{value:0}};
  const mat=new THREE.MeshLambertMaterial({side:THREE.DoubleSide});
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms,U);
    sh.vertexShader=sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec4 aFan;
        attribute vec2 aPart;
        uniform float uNear2, uTime, uHype;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 timing=aFan.yzw/255.;
        float wave=step(fract(uTime/16.-timing.y),.06);
        float jump=sin(uTime*(5.+timing.z*2.5)+timing.x*6.2831);
        float up=max(wave,step(.5,uHype)*step(0.,sin(uTime*(2.2+timing.z)+timing.x*6.2831)));
        transformed.y += aPart.y*up*.59 + wave*.05 + uHype*max(jump,0.)*.10;
        transformed.x += .018*position.y*up*jump;
        vec3 dark=vec3(.027,.019,.034), pink=vec3(1.,.285,.48);
        vec3 shirt=mix(dark,pink,step(.32,timing.x));
        vec3 skin=mix(vec3(.36,.127,.065),vec3(1.,.61,.34),timing.z);
        vec3 paint=aPart.x<.5 ? dark : aPart.x<1.5 ? shirt : aPart.x<2.5 ? skin : mix(pink,dark,step(.32,timing.x));
        vColor.xyz *= paint;`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec3 delta=instanceMatrix[3].xyz-cameraPosition;
        if(dot(delta,delta)<uNear2) gl_Position=vec4(2.,2.,2.,1.);`);
  };
  mat.customProgramCacheKey = () => 'stadium-crowd';
  const mesh = new THREE.Group(), matrices = new Float32Array(n*16), colors = new Uint8Array(n*3);
  mesh.name='stadium-crowd';
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3(), v = new THREE.Vector3();

  // The shader can raise a fan by 0.15 local units during a jump.
  // Include that movement in the bounds used by both visibility paths.
  geo.computeBoundingBox();
  geo.boundingBox.max.y = 1.26;
  geo.boundingBox.min.x = -.518; geo.boundingBox.max.x = .518; // seat width and sway
  geo.boundingSphere = geo.boundingBox.getBoundingSphere(new THREE.Sphere());
  const BLOCK=48, cells=new Map(), sectionBlocks=starts.map(()=>[]);
  let sector=0;
  const bounds = new THREE.Box3(), point = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    if ((i & 255) === 0 && sliceOver()) yield;
    const o = i * stride, x = P[o], y = P[o + 1], z = P[o + 2], sz = P[o + 4];
    q.setFromAxisAngle(e, P[o + 3]); s.set(W * sz, H * sz, W * sz); v.set(x, y, z);
    // Fans are contiguous around each arc. Keep bounds for short runs
    // including raised scarves, jumps and sway, as for the whole bowl.
    while (sector+1<starts.length && i>=starts[sector+1]) sector++;
    const blocks=sectionBlocks[sector];
    if ((i-starts[sector])%BLOCK===0) blocks.push(new THREE.Box3());
    const box=blocks[blocks.length-1], r=s.x*.518+.002;
    box.expandByPoint(point.set(x-r,y-.002,z-r));
    box.expandByPoint(point.set(x+r,y+s.y*1.26+.002,z+r));
    M.compose(v,q,s).toArray(matrices,i*16);
    const key=bucket(Math.floor(Math.fround(x)/RADIUS),Math.floor(Math.fround(z)/RADIUS));
    if (!cells.has(key)) cells.set(key,[]);
    cells.get(key).push(i);
    // ID is exact. Timing and the per-seat light tint take one byte each.
    const k = (0.82 + R() * 0.22) / 1.04;
    fan[i * 4] = P[o + 5];
    for (let j = 1; j < 4; j++) fan[i * 4 + j] = Math.round(P[o + 5 + j] * 255);
    colors.fill(k,i*3,i*3+3);
  }
  for (const blocks of sectionBlocks) for (const box of blocks) bounds.union(box);
  // Below the rim the facade hides the entire bowl, except through
  // the vehicle entrance. Compute the crossing test just once per eye.
  const last=new THREE.Vector3(Infinity,Infinity,Infinity);
  // From the car park the only low sightline into the bowl passes
  // between the tunnel piers. Bound it by two vertical planes through
  // the eye, widening the mouth by one metre on either side. Never
  // apply the portal in the tunnel, inside the bowl or above the wall.
  const sides=[new THREE.Plane(),new THREE.Plane()];
  let hidden=false, portal=false;
  function outside({x,y,z}) {
    portal=false;
    if(y>bounds.min.y+8) return false;
    if(gate?.(x,z)) {
      if (!entrance) return false;
      const {dx,dz,halfW}=entrance;
      const ex=entrance.x-x, ez=entrance.z-z, depth=ex*dx+ez*dz;
      if(depth>2) {
        portal=true;
        for (let i=0;i<2;i++) {
          const sign=i===0 ? -1 : 1;
          const edgeX=ex-sign*dz*(halfW+1), edgeZ=ez+sign*dx*(halfW+1);
          const n=sides[i].normal.set(sign*edgeZ,0,-sign*edgeX);
          sides[i].constant=-(x*n.x+z*n.z);
        }
      }
      return false;
    }
    let inside=false;
    for(let k=0,j=N-1;k<N;j=k++) {
      const a=O[k], b=O[j];
      if((a[1]>z)!==(b[1]>z) && x<a[0]+(b[0]-a[0])*(z-a[1])/(b[1]-a[1])) inside=!inside;
    }
    return !inside;
  }
  // A long curved section can intersect the camera's bounding test while
  // most of its seats are off screen. Trim only complete trailing blocks,
  // preserving seat order, LOD and one instanced draw per section.
  const frustum=new THREE.Frustum(), projection=new THREE.Matrix4(), view=new THREE.Matrix4();
  function updateFrustum(camera) {
    if (projection.equals(camera.projectionMatrix) && view.equals(camera.matrixWorldInverse)) return;
    projection.copy(camera.projectionMatrix);
    view.copy(camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(M.multiplyMatrices(projection,view));
  }
  function inFront(box,plane) {
    const {x,z}=plane.normal;
    return x*(x>=0?box.max.x:box.min.x)+z*(z>=0?box.max.z:box.min.z)+plane.constant>=0;
  }
  function detail(camera,blocks) {
    const eye=camera.position;
    if (!eye.equals(last)) { last.copy(eye); hidden=outside(eye); }
    U.uTime.value=performance.now()*.001;
    U.uHype.value=crowdState.hype;
    const d=this.boundingBox.distanceToPoint(eye);
    if(hidden) this.geometry.setDrawRange(0,0);
    else if(d>95) this.geometry.setDrawRange(114,27);
    else if(d>36) this.geometry.setDrawRange(75,39);
    else this.geometry.setDrawRange(0,75);
    if (!hidden && camera.projectionMatrix) {
      updateFrustum(camera);
      let end=blocks.length;
      while (end) {
        const box=blocks[end-1];
        if (frustum.intersectsBox(box) && (!portal || (inFront(box,sides[0]) && inFront(box,sides[1])))) break;
        end--;
      }
      this.count=Math.min(this.instanceMatrix.count,end*BLOCK);
    }
  }
  starts.push(n);
  for(let i=0;i+1<starts.length;i++) {
    const a=starts[i], b=starts[i+1];
    if(a===b) continue;
    const shape=geo.clone();
    shape.setAttribute('aFan',new THREE.InstancedBufferAttribute(fan.subarray(a*4,b*4),4));
    const section=new THREE.InstancedMesh(shape,mat,0);
    section.instanceMatrix=new THREE.InstancedBufferAttribute(matrices.subarray(a*16,b*16),16);
    section.instanceColor=new THREE.InstancedBufferAttribute(colors.subarray(a*3,b*3),3,true);
    section.count=b-a;
    section.name='stadium-section';
    section.computeBoundingBox();
    section.boundingSphere=section.boundingBox.expandByScalar(.002).getBoundingSphere(new THREE.Sphere());
    section.userData.tris=section.count*25;
    const blocks=sectionBlocks[i];
    section.onBeforeRender=function(renderer,scene,camera){ detail.call(this,camera,blocks); };
    section.onAfterRender=function(){ this.count=this.instanceMatrix.count; };
    mesh.add(section);
    if(sliceOver()) yield;
  }
  // Let the streaming system release the geometry when the stand is evicted.
  // Unlike street walkers, seated fans cast no separate ground shadows.
  // Test their full idle/dance envelope at the final camera pose. During
  // camera wobble retain the wider wedge, as the view will shift again.
  const rigBox=new THREE.Box3();
  const near=(crowd,eye,visible,camera)=>{
    U.uNear2.value=0;
    // Skip traversal and draw setup too, on the normal street camera.
    // The draw-range guard above also covers independent film/test cameras.
    if(!eye.equals(last)){last.copy(eye);hidden=outside(eye);}
    mesh.visible=!hidden;
    if (hidden || !mesh.parent || bounds.distanceToPoint(eye)>RADIUS) return 0;
    let obj=mesh.parent;
    while (obj.visible && obj.parent) obj=obj.parent;
    if (!obj.isScene || !obj.visible) return 0;
    if (camera) updateFrustum(camera);
    const bx=Math.floor(eye.x/RADIUS), bz=Math.floor(eye.z/RADIUS);
    const time=performance.now()*.001, m=matrices;
    let drawn=0;
    for (let dx=-1;dx<=1;dx++) for (let dz=-1;dz<=1;dz++) {
      const seats=cells.get(bucket(bx+dx,bz+dz));
      if (!seats) continue;
      for (const i of seats) {
        const j=i*16, x=m[j+12], y=m[j+13], z=m[j+14];
        if ((x-eye.x)**2+(y-eye.y)**2+(z-eye.z)**2>=RADIUS**2 || !visible(x,y,z)) continue;
        if (camera) {
          rigBox.min.set(x-1,y-.2,z-1);
          rigBox.max.set(x+1,y+2.6,z+1);
          if (!frustum.intersectsBox(rigBox)) continue;
        }
        const size=m[j+5]/H, phase=fan[i*4+1]/255, speed=fan[i*4+3]/255;
        const wave=(time/16-fan[i*4+2]/255+1)%1<.06;
        const jump=Math.max(0,Math.sin(time*(5+speed*2.5)+phase*6.2831));
        const lift=m[j+5]*((wave ? .05 : 0)+crowdState.hype*jump*.1);
        crowd.add(x,y+lift,z,Math.atan2(m[j+8],m[j+10]),SCALE*size,
          SHIRTS[fan[i*4]],wave||crowdState.hype>.5?'dance':'idle',phase+time*.67,1,0,i,.72);
        drawn++;
      }
    }
    U.uNear2.value=RADIUS**2;
    return drawn;
  };
  crowdState.near=near;
  mesh.children[0]?.geometry.addEventListener('dispose',()=>{ if (crowdState.near===near) crowdState.near=null; });
  crowdState.seats = [];
  const gap = stride * Math.max(1, Math.floor(n / 240));
  for (let o = 0; o < P.length; o += gap) crowdState.seats.push([P[o], P[o + 1] + 1.2, P[o + 2]]);

  return mesh;
}
