// tools/release/withbrowser.sh node tools/build/lamp-hardware-smoke.mjs [contact.png]
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import puppeteer from 'puppeteer-core';
import {CHROME,GPU_ARGS} from './browser.mjs';
import {startServer} from './serve.mjs';

const browser=await puppeteer.launch({executablePath:CHROME,headless:true,args:GPU_ARGS});
const {server,port}=await startServer(fileURLToPath(new URL('../../',import.meta.url)),'');
try {
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:'+port+'/tools/build/serve.mjs');
  await page.setContent(`<base href="/"><link rel="icon" href="data:,"><script type="importmap">{"imports":{
    "three":"/tools/build/node_modules/three/build/three.module.js",
    "three/addons/":"/tools/build/node_modules/three/examples/jsm/"
  }}</script>`);
  const data=await page.evaluate(async()=>{
    window.PALERMO_DATA={bounds:[-15000,-15000,15000,15000]};
    const T=await import('three'), {PROP_MODELS:M}=await import('/src/props/props.js');
    const {weldModel}=await import('/src/core/core.js');
    const {furnitureMap,compactFurniture}=await import('/src/props/furniture.js');
    const map=furnitureMap();
    for(let t=0;t<200 && map.image.width===1;t++)await new Promise(r=>setTimeout(r,10));
    const scene=new T.Scene(),cam=new T.PerspectiveCamera(34,1,.01,120);
    const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
    renderer.setSize(1080,460);renderer.setScissorTest(true);
    const sun=new T.DirectionalLight(0xfff3e5,2.15);
    sun.position.set(-3,6,4);
    scene.add(sun,new T.HemisphereLight(0xe6f3ff,0xffead7,1.86));
    scene.background=new T.Color('#bcbebd');
    const stats={};
    function make(name){
      const model=M[name],g=model.geo;
      weldModel(g);compactFurniture(model,g);
      const bytes=Object.values(g.attributes).reduce((v,a)=>v+a.array.byteLength,g.index.array.byteLength);
      stats[name]=[g.index.count/3,bytes];
      if(model.finish.map!==map||map.image.width!==1024)throw Error('Missing furniture atlas');
      const m=new T.InstancedMesh(g,model.finish,1);
      m.setMatrixAt(0,new T.Matrix4());scene.add(m);return m;
    }
    const pole=make('lamp_pole'), ornate=make('candelabra'), utility=make('utility_pole');
    // Probe all four branches between the shaft and the socket.
    for(let i=0;i<4;i++){
      const a=.78+i*Math.PI/2;
      const origin=new T.Vector3(.23*Math.cos(a),4.05,.23*Math.sin(a));
      const ray=new T.Raycaster(origin,new T.Vector3(0,-1,0),.09,.5);
      if(!ray.intersectObject(ornate).length)throw Error('Missing lamp branch '+i);
    }
    const {wireRuns}=await import('/src/props/wire-runs.js');
    const w=wireRuns();
    w.span(-10,8,0,10,10,0,.4);
    w.pendant(0,8.6,0);
    const g=w.geometry(), {position:p,color,normal}=g.attributes;
    if(Math.abs(p.getY(8)-8.6)>1e-5||Math.abs(p.getY(20)-8.6)>1e-5)throw Error('Detached hanger');
    if(!color.normalized||!normal.normalized)throw Error('Unscaled wire attributes');
    for(let i=0;i<p.count;i++){
      const len=new T.Vector3().fromBufferAttribute(normal,i).length();
      if(!(Math.abs(len-1)<.02))throw Error('Invalid normal');
    }
    stats.wire=[g.index.count/3,p.array.byteLength+color.array.byteLength+normal.array.byteLength+g.index.array.byteLength];
    const wire=new T.Mesh(g,new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true}));
    scene.add(wire);
    function draw(active,x,width,eye,target){
      for(const mesh of [pole,ornate,utility,wire])mesh.visible=mesh===active;
      cam.position.set(...eye);cam.aspect=width/460;cam.updateProjectionMatrix();cam.lookAt(...target);
      renderer.setScissor(x,0,width,460);renderer.setViewport(x,0,width,460);renderer.render(scene,cam);
      if(renderer.info.render.calls!==1)throw Error('Unexpected draw calls');
    }
    draw(wire,0,1080,[1,8,2],[0,8.35,0]);
    draw(pole,0,500,[2.2,7.7,5.9],[0,8.35,0]);
    draw(ornate,500,580,[1.04,3.78,2.4],[0,3.97,0]);
    if(renderer.getContext().getError())throw Error('GL error');
    return {stats,image:renderer.domElement.toDataURL()};
  });
  if(process.argv[2])writeFileSync(process.argv[2],Buffer.from(data.image.split(',')[1],'base64'));
  console.log(data.stats);
  assert.deepEqual(errors,[]);
  assert.ok(data.stats.candelabra[0]<=101&&data.stats.lamp_pole[0]<=59&&data.stats.utility_pole[0]<=48);
  assert.deepEqual(data.stats.wire,[42,972]);
} finally {await browser.close();server.close();}
