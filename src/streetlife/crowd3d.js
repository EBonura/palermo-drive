// One draw per visible crowd LOD. Each instance carries only a transform,
// a wardrobe row and an animation time. Simulation and visibility stay with
// the original crowd systems, which can keep drawing while this atlas bakes.
import {
  Color, CanvasTexture, DataTexture, DoubleSide, DynamicDrawUsage, Float32BufferAttribute,
  FloatType, HalfFloatType, InstancedBufferAttribute, InstancedBufferGeometry, LinearFilter,
  Mesh, NearestFilter, RGBAFormat, ShaderMaterial, SRGBColorSpace, UniformsLib, UniformsUtils
} from 'three';
import { looks, lookIndex, wardrobeCode, wardrobeSeed, variedBuild, stature, breadth, cloth } from './crowd3d-looks.js';
import { bakeLook, frames, COLS, ROWS, TILE, CORNERS, POINTS, STRIDE, ROW_WIDTH, farIndices, hands } from './crowd3d-bake.js';
import { createTumble } from './tumble.js';
import { waterline } from '../player/character/locomotion.js';

function createMaterial(atlas, corners, positions) {
  return new ShaderMaterial({
    side:DoubleSide, fog:true,
    uniforms:{
      ...UniformsUtils.clone(UniformsLib.fog), uNight:{value:0},
      uCloth:{value:cloth.map(c=>new Color(c))}, uAtlas:{value:atlas}, uCorners:{value:corners}, uFrames:{value:positions}
    },
    vertexShader:`
      uniform highp sampler2D uCorners;
      uniform highp sampler2D uFrames;
      attribute vec4 iOrigin;
      attribute vec4 iRotation;
      attribute vec4 iFrame;
      varying vec2 vUv;
      varying vec3 vLight;
      varying vec3 vDye;
      varying float vFade;
      uniform vec3 uCloth[16];
      uniform float uNight;
      #include <fog_pars_vertex>
      void main() {
        vec4 corner = texelFetch(uCorners, ivec2(gl_VertexID, int(iFrame.x) & 63), 0);
        int pair = (int(iFrame.x) >> 6) - 1;
        bool pants = corner.w >= 512.;
        if (pants) corner.w -= 512.;
        vDye = pair < 0 ? vec3(0.) : uCloth[(pants ? pair >> 4 : pair) & 15] - vec3(0.,1.,0.);
        vUv = corner.xy;
        vec3 p = textureLod(uFrames, vec2((corner.w + .5) / ${POINTS}.0, iFrame.y), 0.0).xyz;
        // Somersault around the hips, then rotate into the street heading.
        p.y -= .82;
        p.yz = iRotation.z * p.yz + iRotation.w * vec2(-p.z,p.y);
        p.xz = iRotation.x * p.xz + iRotation.y * vec2(p.z,-p.x);
        vec4 mvPosition = viewMatrix * vec4(iOrigin.xyz+p*iOrigin.w,1.0);
        gl_Position = projectionMatrix * mvPosition;
        vLight = corner.z * (mix(vec3(.66,.68,.72), vec3(.4,.43,.56),uNight) +
          vec3(.62,.5,.36)*iFrame.z*(1.0-uNight));
        vFade = iFrame.w;
        #include <fog_vertex>
      }`,
    fragmentShader:`
      uniform sampler2D uAtlas;
      varying vec2 vUv;
      varying vec3 vLight;
      varying vec3 vDye;
      varying float vFade;
      #include <fog_pars_fragment>
      void main() {
        if (vFade < 1.0 && vFade < fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))) discard;
        vec3 base=texture2D(uAtlas,vUv).rgb;
        float fabric=max(0.,base.g-max(base.r,base.b));
        gl_FragColor = vec4((base + fabric*vDye) * vLight,1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  });
}

function bufferTexture(w,h,filter) {
  const texture = new DataTexture(new Uint16Array(4),1,1,RGBAFormat,HalfFloatType);
  texture.minFilter = texture.magFilter = filter;
  texture.userData.size = [w,h];
  return texture;
}

const REACH=1.4;   // from the middle of a person to the furthest anything of theirs gets, arms out or lying down, for a scale of 1

export function createCrowd3D(scene, capacity) {
  function batch(material, name, limit=capacity) {
    const geo = new InstancedBufferGeometry();
    geo.setAttribute('position',new Float32BufferAttribute(new Float32Array(ROW_WIDTH*3),3));
    geo.instanceCount = 0;
    function stream(key) {
      const attr = new InstancedBufferAttribute(new Float32Array(limit*4),4).setUsage(DynamicDrawUsage);
      geo.setAttribute(key,attr);
      return attr;
    }
    const mesh=new Mesh(geo,material);
    mesh.name=name;
    mesh.visible=false;
    mesh.frustumCulled=false;
    scene.add(mesh);
    const group={geo,mesh,origin:stream('iOrigin'),rotation:stream('iRotation'),frame:stream('iFrame'),count:0,all:null,whole:true};   // whole: the batch holds everybody, as filled
    // Asked by the renderer in the main view (src/render/engine-lean.js), once it knows what the walls hide: only the people in view stay in the batch, in the order they had.
    // `all` keeps everybody, so another picture of the same moment from elsewhere starts from the whole crowd again.
    if (limit===capacity) {
      group.all=[group.origin,group.rotation,group.frame].map(attr=>new Float32Array(attr.array.length));
      mesh.userData.viewPeople=hidden=>{
        const {whole}=group, [O,R,F]=group.all, o=group.origin.array, q=group.rotation.array, f=group.frame.array;
        let n=0;
        for (let i=0;i<group.count;i++) {
          const k=i*4;
          if (hidden(O[k],O[k+1],O[k+2],REACH*O[k+3])) continue;
          const t=n++*4;
          if (whole && t===k) continue;   // nobody before was left out: it is in its place already
          o[t]=O[k]; o[t+1]=O[k+1]; o[t+2]=O[k+2]; o[t+3]=O[k+3];
          q[t]=R[k]; q[t+1]=R[k+1]; q[t+2]=R[k+2]; q[t+3]=R[k+3];
          f[t]=F[k]; f[t+1]=F[k+1]; f[t+2]=F[k+2]; f[t+3]=F[k+3];
        }
        if (whole && n===group.count) return n;
        group.whole=false; geo.instanceCount=n;
        if (n) { submit(group.origin,n); submit(group.rotation,n); submit(group.frame,n); }
        return n;
      };
    }
    return group;
  }
  const canvas=document.createElement('canvas');
  const context=canvas.getContext('2d');
  const atlas=new CanvasTexture(canvas);
  atlas.colorSpace=SRGBColorSpace;
  atlas.magFilter=NearestFilter;
  const corners=bufferTexture(ROW_WIDTH,looks.length,NearestFilter);
  const poses=bufferTexture(POINTS,STRIDE*looks.length,LinearFilter);
  const material=createMaterial(atlas,corners,poses);
  const near=batch(material,'Original street crowd'), far=batch(material,'Distant street crowd');
  near.geo.setDrawRange(0,CORNERS);

  // One extra batch only for close-up one-off poses. Bound the worst case
  // (a car hitting a crowd) and keep distant falls on the baked animation.
  const slots=16, rigs=[], falls=Array.from({length:slots},createTumble);
  const live=new DataTexture(new Float32Array(POINTS*slots*4),POINTS,slots,RGBAFormat,FloatType);
  const active=batch(createMaterial(atlas,corners,live),'Fighters and tumbling pedestrians',slots);
  active.geo.setDrawRange(0,CORNERS);
  let impacts=0;

  // Who was added last, so that whatever they carry can find their hands.
  const held={at:.5,x:.5,y:.5,z:.5,scale:.5,width:.5,c:.5,s:.5};
  let eye=null, pixels=null, built=0, ready=false, disposed=false, timer, failed=false;
  let longest=0, total=0;
  // Yield between appearances. Keep the previous renderer until the atlas
  // is complete, so textures are uploaded once rather than after every look.
  function prepare() {
    if (disposed) return;
    const start=performance.now();
    try {
      rigs[built]=bakeLook(built,context,pixels[0],pixels[1]);
    } catch (e) {
      failed=true;
      pixels=null;
      console.warn('[crowd] keeping previous artwork',e);
      return;
    }
    const ms=performance.now()-start;
    total+=ms;
    longest=Math.max(longest,ms);
    if (++built<looks.length) timer=setTimeout(prepare,0);
    else {
      upload();
      if (!far.geo.index) far.geo.setIndex(farIndices);
      ready=true;
    }
  }
  // Script keeps no copy of what the graphics chip holds: 11 MB of poses and
  // 7 MB of painted clothes. A lost context takes the chip's copy too, so
  // the looks are baked again, and until then nobody is drawn (one empty
  // texel puts every corner of a body in the same place).
  function empty() {
    canvas.width=canvas.height=1;
    for (const t of [corners,poses]) t.image={data:new Uint16Array(4),width:1,height:1};
  }
  function bake() {
    clearTimeout(timer);
    built=0;
    canvas.width=COLS*TILE; canvas.height=ROWS*TILE;
    pixels=[corners,poses].map(t=>new Uint16Array(t.userData.size[0]*t.userData.size[1]*4));
    timer=setTimeout(prepare,0);
  }
  function upload() {
    [corners,poses].forEach((t,i)=>{
      const [width,height]=t.userData.size;
      t.dispose();   // the empty one has another size
      t.image={data:pixels[i],width,height};
      t.onUpdate=()=>{ t.image.data=null; t.onUpdate=null; };
      t.needsUpdate=true;
    });
    atlas.dispose();
    atlas.onUpdate=()=>{ canvas.width=canvas.height=1; atlas.onUpdate=null; };
    atlas.needsUpdate=true;
    pixels=null;
  }
  const view=document.getElementById('view');
  let gone=false;
  function lost() {
    // Still baking, or baked and not uploaded yet: the pixels are all here.
    if (pixels || failed || (corners.onUpdate && poses.onUpdate && atlas.onUpdate)) return;
    for (const t of [corners,poses,atlas]) t.onUpdate=null;
    empty();
    corners.needsUpdate=poses.needsUpdate=atlas.needsUpdate=true;
    gone=true;
  }
  function restored() {
    if (gone) { gone=false; bake(); }
  }
  view?.addEventListener('webglcontextlost',lost);
  view?.addEventListener('webglcontextrestored',restored);
  bake();

  function begin(nightK=0,cam=null) {
    near.count=far.count=active.count=impacts=0;
    eye=cam?.position;
    active.mesh.material.uniforms.uNight.value=material.uniforms.uNight.value=nightK;
  }
  const given=new Float64Array(12);
  function add(x,y,z,heading,scale,variant,pose,phase=0,fade=1,roll=0,identity=0,sun=1,brightness=1,elapsed=0,duration=0) {
    given[0]=x; given[1]=y; given[2]=z; given[3]=heading; given[4]=scale; given[5]=phase; given[6]=fade; given[7]=roll;
    given[8]=sun; given[9]=brightness; given[10]=elapsed; given[11]=duration;
    return put(given,variant,pose,identity);
  }
  // The same with the numbers in an array, in the order above: the crowd fills one array for everybody.
  function put(p,variant,pose,identity) {
    const x=p[0], y=p[1], z=p[2], heading=p[3], phase=p[5], fade=p[6], roll=p[7], sun=p[8], brightness=p[9], elapsed=p[10], duration=p[11];
    let scale=p[4];
    if (!ready || near.count+far.count+active.count>=capacity) return false;
    if (fade<=0 || scale<=0) return true;
    const id=typeof variant==='string'?variant:variant?.id;
    if (id==='kid'||id==='kid2'||id==='scuola'||id==='tifoso_kid') scale*=.75;
    if (id==='mamma') {
      if (pose==='walk'||pose==='run') pose='push';
      else if (pose==='idle'||pose==='talk'||pose==='cross'||pose==='phone'||pose==='sip') pose='hold';
    }
    const row=lookIndex(id,identity), seed=wardrobeSeed(row,identity);
    // The horizontal heading axes double as a width scale, including
    // during falls. Keep riders and seated characters on their anchors.
    let width=1;
    if (pose!=='rider' && pose!=='seated' && variedBuild(row,id)) {
      scale*=stature(seed);
      width=breadth(seed);
    }
    const clip=frames[pose] || frames.idle;
    const c=Math.cos(roll), s=Math.sin(roll);
    const progress=pose==='rise' ? Math.abs(c) : phase-Math.floor(phase);
    const time=row*STRIDE+clip.base+clip.steps*progress+.5;
    let height=.82;
    if (pose==='rider') height-=.5;
    if (pose==='swim') height-=waterline;
    if (pose==='down'||pose==='rise') height=.82*Math.abs(c)+.24*Math.abs(s);
    // Ease the pivot to the prone height before the first bounce.
    if (duration>0) height-=.58*Math.max(0,Math.min(1,1-(duration-elapsed)*9));
    let group = eye && (x-eye.x)**2+(z-eye.z)**2+(y-eye.y)**2 > 35*35 ? far : near;
    let rowY=time/(STRIDE*looks.length);
    if (group===near && active.count<slots && (duration>0 || !frames[pose])) {
      const i=active.count;
      group=active;
      if (duration>0) impacts++;
      rigs[row](live.image.data,i*POINTS*4,pose,phase,falls[i],elapsed,duration,roll,identity);
      rowY=(i+.5)/slots;
    }
    const {origin, rotation, frame}=group, count=group.count++;
    origin.setXYZW(count,x,y+scale*height,z,scale);
    const hc=Math.cos(heading), hs=Math.sin(heading);
    rotation.setXYZW(count,width*hc,width*hs,c,s);
    frame.setXYZW(count,wardrobeCode(row,identity,seed),rowY,sun*brightness,fade);
    held.at=time-.5; held.x=x; held.y=y; held.z=z; held.scale=scale; held.width=width; held.c=hc; held.s=hs;
    return true;
  }
  // A hand of the person just added (0 right, 1 left), in the world. Standing people only.
  function hand(side,out) {
    const i=Math.floor(held.at), k=held.at-i, a=i*6+side*3, b=k ? a+6 : a, at=j=>hands[a+j]+(hands[b+j]-hands[a+j])*k;
    const px=at(0)*held.width, pz=at(2);
    out.x=held.x+held.scale*(held.c*px+held.s*pz);
    out.y=held.y+held.scale*at(1);
    out.z=held.z+held.scale*(held.c*pz-held.s*px);
    out.scale=held.scale;
    return out;
  }
  function submit(attr,count) {
    attr.clearUpdateRanges();
    attr.addUpdateRange(0,count*4);
    attr.needsUpdate=true;
  }
  function finish(group) {
    const {geo,mesh,count,origin,rotation,frame,all}=group;
    group.whole=true;
    geo.instanceCount=count;
    mesh.visible=count>0;
    if (!count) return;
    if (all) { const n=count*4; all[0].set(origin.array.subarray(0,n)); all[1].set(rotation.array.subarray(0,n)); all[2].set(frame.array.subarray(0,n)); }
    submit(origin,count); submit(rotation,count); submit(frame,count);
  }
  function end() {
    finish(near); finish(far); finish(active);
    if (active.count) {
      live.clearUpdateRanges();
      for (let i=0;i<active.count;i++) live.addUpdateRange(i*POINTS*4,POINTS*4);
      live.needsUpdate=true;
    }
  }
  function dispose() {
    disposed=true; ready=false;
    clearTimeout(timer);
    view?.removeEventListener('webglcontextlost',lost);
    view?.removeEventListener('webglcontextrestored',restored);
    pixels=null;
    for (const {mesh,geo} of [near,far,active]) { mesh.removeFromParent(); geo.dispose(); }
    live.dispose(); active.mesh.material.dispose(); rigs.length=0;
    material.dispose();
    atlas.dispose(); corners.dispose(); poses.dispose();
    canvas.width=canvas.height=1;
  }
  function debug() {
    const kept=[corners,poses].reduce((n,t)=>n+(t.image.data?.byteLength||0),(canvas.width*canvas.height)*4)+(pixels?.reduce((n,p)=>n+p.byteLength,0)||0);
    return {ready,built,kept,baking:!!pixels,failed,active:active.count,impacts,count:near.count+far.count+active.count,near:near.count+active.count,far:far.count,capacity,looks:looks.length,draws:Number(active.count>0)+Number(near.count>0)+Number(far.count>0),
      triangles:((near.count+active.count)*CORNERS+far.count*farIndices.length)/3, bakeMs:Math.round(total),maxSliceMs:+longest.toFixed(2)};
  }
  return { get ready(){return ready;}, get failed(){return failed;}, begin, add, put, hand, end, debug, dispose };
}
