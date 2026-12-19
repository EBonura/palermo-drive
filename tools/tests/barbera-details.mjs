// tools/release/withbrowser.sh node tools/tests/barbera-details.mjs [/tmp/capture-prefix]
// Isolated stadium with fixed camera, time and seed. Include the ball and tifosi in live gameplay.
// Reference for the stands and scarves
// https://palermo.gds.it/articoli/calcio/2024/08/13/labbraccio-dei-tifosi-al-palermo-il-21-agosto-ecco-come-assistere-allallenamento-al-barbera-8a972774-3502-4d91-8558-b08ce45aa8f1/
// Reference for the pink and black panels. The match ball has an original pattern.
// https://cannizzarosport.com/it/calcio/5285-palermo-fc-ess-palla-calcio.html
import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const require=createRequire(path.resolve('tools/build/package.json'));
const puppeteer=require('puppeteer-core');
const {outputFiles}=require('esbuild').buildSync({
  stdin:{contents:`import * as T from 'three'; export {T}; export {STADIO} from './lmc-a.js';
    export {createBall} from '../stadium/stadium-ball.js';export {crowdState} from '../stadium/stadium-crowd.js';
    export {hooks} from '../core/core.js';export {pitchGround} from '../stadium/stadium-ground.js';`,resolveDir:path.resolve('src/landmarks')},
  define:{'import.meta.url':'"http://localhost/src/core/asset-url.js"'},
  nodePaths:[path.resolve('tools/build/node_modules')],bundle:true,format:'iife',globalName:'sports',write:false
});
const browser=await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try {
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.setRequestInterception(true);
  page.on('request',r=>{
    const f=new URL(r.url()).pathname;
    if(f.startsWith('/assets/'))r.respond({status:200,contentType:'image/png',body:readFileSync('.'+f)});
    else r.respond({status:200,contentType:'text/html',body:'<html></html>'});
  });
  await page.goto('http://localhost/');
  await page.evaluate(()=>{let seed=941;Math.random=()=> (seed=seed*16807%2147483647)/2147483647;performance.now=()=>3200;});
  await page.addScriptTag({path:'palermo-data.js'});
  await page.addScriptTag({path:'props-data.js'});
  await page.addScriptTag({content:outputFiles[0].text});
  const data=await page.evaluate(async()=>{
    const {T,STADIO,createBall,crowdState,hooks,pitchGround}=sports;
    hooks.ground=(x,z)=>pitchGround(x,z,38.6);
    const renderer=new T.WebGLRenderer({antialias:true}),scene=new T.Scene(),cam=new T.PerspectiveCamera(57,2,.25,1000);
    renderer.setSize(768,384);scene.background=new T.Color(0xb8daeb);
    const sun=new T.DirectionalLight(0xfff2da,1.7);sun.position.set(.4,1,-.3);
    scene.add(sun,new T.HemisphereLight(0xeef6ff,0xb9b39c,1.8));
    const frames={};
    function shoot(key,eye,goal){
      cam.position.set(...eye);cam.lookAt(...goal);
      renderer.render(scene,cam);
      if(renderer.getContext().getError()!==0)throw Error('GL error');
      frames[key]={png:renderer.domElement.toDataURL(),tris:renderer.info.render.triangles,calls:renderer.info.render.calls};
    }
    const bar=STADIO.build();scene.add(bar);
    const sections=bar.getObjectByName('stadium-crowd').children,M=new T.Matrix4();
    const total=sections.reduce((n,s)=>n+s.count,0);
    let seat=Math.floor(total*.54);
    const fans=sections.find(s=>{ if(seat<s.count)return true; seat-=s.count; return false; });
    const shape=fans.geometry;
    if(shape.boundingBox.max.z-shape.boundingBox.min.z<.2 || shape.drawRange.count/3>25 || fans.material.map)
      throw Error('Expected volumetric fans within the stand budget');
    fans.getMatrixAt(seat, M);
    const eye=new T.Vector3(0,.45,6).applyMatrix4(M);
    const target=new T.Vector3(0,.5,0).applyMatrix4(M);
    crowdState.hype=1;
    shoot('tifosi',eye.toArray(),target.toArray());
    const bytes=sections.reduce((n,s)=>n+s.geometry.attributes.aFan.array.byteLength+s.instanceColor.array.byteLength+s.instanceMatrix.array.byteLength,0);
    if(shape.drawRange.count!==75) throw Error('Expected full quality near seats');
    for(const s of sections) {
      const select=(x,y,z)=>s.onBeforeRender(null,scene,{position:new T.Vector3(x,y,z)});
      select(-1666,41,-3938);
      if(s.geometry.drawRange.count) throw Error('Exterior crowd submitted');
      select(-1666,220,-4097);
      if(s.geometry.drawRange.count!==27) throw Error('Aerial LOD');
    }
    // Keep fan colours, LOD and motion fixed. Render the very same
    // view with and without clipping the seat runs by the gate.
    const gate=STADIO.gate;
    const gc=renderer.getContext();
    const snapshot=()=>{
      renderer.render(scene,cam);
      const pixels=new Uint8Array(gc.drawingBufferWidth*gc.drawingBufferHeight*4);
      gc.readPixels(0,0,gc.drawingBufferWidth,gc.drawingBufferHeight,gc.RGBA,gc.UNSIGNED_BYTE,pixels);
      return pixels;
    };
    let saved=0;
    for (const [depth,lateral] of [[32,0],[14,8],[23,-10],[3,1],[-3,0],[-20,0]]) {
      cam.position.set(gate.x-depth*gate.dx-lateral*gate.dz,41,gate.z-depth*gate.dz+lateral*gate.dx);
      cam.lookAt(gate.x1,42,gate.z1);
      const trimmed=snapshot(), tris=renderer.info.render.triangles;
      const original=sections.map(s=>s.onBeforeRender);
      sections.forEach((s,i)=>{s.onBeforeRender=function(...args){
        original[i].apply(this,args);
        this.count=this.instanceMatrix.count;
      };});
      const all=snapshot();
      sections.forEach((s,i)=>{s.onBeforeRender=original[i];});
      saved+=renderer.info.render.triangles-tris;
      if(!trimmed.every((v,i)=>v===all[i])) throw Error('Gate lost visible fans at '+depth+','+lateral);
    }
    if (saved<=0) throw Error('Gate never clipped a seat run');
    if (!bar.occluders?.length) throw Error('Missing stepped stadium occluders');
    for(const [flat,roof] of bar.occluders) {
      const across=[],along=[];
      for(let i=0;i<flat.length;i+=2) {
        const dx=flat[i]-gate.x,dz=flat[i+1]-gate.z;
        across.push(dx*gate.dz-dz*gate.dx);
        along.push(dx*gate.dx+dz*gate.dz);
      }
      if(roof>=59 || (Math.min(...along)<45 && Math.min(...across)<gate.halfW && Math.max(...across)>-gate.halfW))
        throw Error('Occluder covers a gate or exceeds the rim');
    }
    document.body.innerHTML='<div id="hud"><div class="hz-obj"></div></div>';
    const ball=createBall({scene,car:{x:0,z:0,onFoot:true},shout(){},seat(){},boost(){}});
    const [mesh,shadow]=scene.children.slice(-2);
    if(mesh.visible || shadow.visible) throw Error('Active ball before entering pitch');
    ball.update(1/60,true);
    const {bx:x,by:y,bz:z}=ball.state;
    const pos=mesh.geometry.attributes.position,ix=mesh.geometry.index;
    const a=new T.Vector3(),b=a.clone(),c=a.clone();
    for(let i=0;i<ix.count;i+=3){
      a.fromBufferAttribute(pos,ix.getX(i));b.fromBufferAttribute(pos,ix.getX(i+1));c.fromBufferAttribute(pos,ix.getX(i+2));
      if(Math.abs(a.length()-.5)>1e-6||b.sub(a).cross(c.sub(a)).dot(a)<=0)throw Error('Inverted or deformed panel');
    }
    if(shadow.material.map!==mesh.material.map)throw Error('Unexpected shadow texture');
    shoot('pallone',[x+.6,y+.35,z+1.75],[x,y,z]);
    shoot('campo',[x-.8,y+1.7,z+7],[x,y+.2,z]);
    if(!ball.slap(x,z-1,0,1))throw Error('Cannot kick the ball');
    for(let j=0;j<16;j++)ball.update(1/60,true);
    if(ball.state.by<y+.2 || mesh.quaternion.w===1)throw Error('Ball motion missing');
    ball.update(1/60,false);
    if(mesh.visible || shadow.visible)throw Error('Ball not hidden on exit');
    if(!mesh.children.some(m=>m.geometry===mesh.geometry&&m.material.depthFunc===T.GreaterDepth))throw Error('Missing occlusion silhouette');
    // Compare against the original street wedge and Three.js section
    // spheres. Count work per view and check every seat we skipped.
    const frustum=new T.Frustum(), clip=new T.Matrix4(), box=new T.Box3();
    const stats={before:0,after:0,near:0,nearAfter:0};
    function check(origin,goal,aspect) {
      cam.aspect=aspect;cam.updateProjectionMatrix();
      cam.position.copy(origin);cam.lookAt(goal);cam.updateMatrixWorld();
      frustum.setFromProjectionMatrix(clip.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
      const e=cam.matrixWorld.elements,tan=1.15/cam.projectionMatrix.elements[0]+.05;
      function wedge(x,y,z) {
        const dx=x-origin.x,dy=y+1-origin.y,dz=z-origin.z;
        return Math.abs(dx*e[0]+dy*e[1]+dz*e[2]) <= (6-dx*e[8]-dy*e[9]-dz*e[10])*tan;
      }
      const shown=new Set();
      stats.nearAfter+=crowdState.near({add(...args){shown.add(args[10]);}},origin,wedge,cam);
      stats.near+=crowdState.near({add(x,y,z,th,size,shirt,motion,phase,fade,tilt,id){
        if(shown.has(id))return;
        box.min.set(x-.95,y-.12,z-.95);
        box.max.set(x+.95,y+2.3,z+.95);
        if(frustum.intersectsBox(box))throw Error('Missing animated fan');
      }},origin,wedge);
      for (const section of sections) {
        if(!section.intersectsFrustum(frustum))continue;
        const count=section.count;
        section.onBeforeRender(null,scene,cam);
        const triangles=section.geometry.drawRange.count/3;
        stats.before+=count*triangles;
        stats.after+=section.count*triangles;
        for(let i=section.count;i<count;i++){
          section.getMatrixAt(i,M);
          const m=M.elements,x=m[12],y=m[13],z=m[14],r=m[5]*.29;
          box.min.set(x-r,y,z-r);
          box.max.set(x+r,y+m[5]*1.26,z+r);
          if(frustum.intersectsBox(box))throw Error('Missing waved scarf');
        }
        section.onAfterRender();
        if(section.count!==count)throw Error('Next camera inherited a clipped stand');
      }
    }
    for (const aspect of [2.15,.56,1]) {
      check(eye,target,aspect);
      check(eye,eye.clone().multiplyScalar(2).sub(target),aspect);
      check(new T.Vector3(-1666,42,-4097),target,aspect);
      check(new T.Vector3(-1666,130,-4097),target,aspect);
    }
    if (!(stats.after<stats.before && stats.nearAfter<stats.near))throw Error('No savings in the stands');
    return {frames,gateSavings:saved,culling:stats,fans:total,trianglesPerFan:[25,13,9],bytes,triangles:mesh.geometry.index.count/3,seats:crowdState.seats.slice(0,1),state:ball.state};
  });
  assert.deepEqual(errors,[]);
  assert.equal(data.fans,9531);
  assert.ok(data.bytes<=72*data.fans && data.triangles<=500);
  const {frames,...stats}=data;
  console.log(stats);
  for(const [key,{png,...values}] of Object.entries(frames)){
    console.log(key,values);
    if(process.argv[2])writeFileSync(process.argv[2]+key+'.png',Buffer.from(png.split(',')[1],'base64'));
  }
}finally{await browser.close();}
