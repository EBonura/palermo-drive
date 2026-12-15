// tools/release/withbrowser.sh node tools/build/beach-furniture-smoke.mjs [contact.png]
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
    renderer.setSize(1280,480);renderer.setScissorTest(true);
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
    const shade=make('beach_umbrella'), chair=make('sunbed'), bar=make('kiosk');
    shade.setColorAt(0,new T.Color('#ffce32'));
    const pole=new T.Raycaster(new T.Vector3(0,2.43,1),new T.Vector3(0,0,-1),0,1.04);
    if(!pole.intersectObject(shade).length)throw Error('Detached sunshade');
    for(const x of [-.32,.32])for(const z of [-.25,.41]){
      const dir=Math.sign(z), from=new T.Vector3(x*1.05,.03,z+.124*dir);
      if(!new T.Raycaster(from,new T.Vector3(-Math.sign(x),0,0),0,.08).intersectObject(chair).length)
        throw Error('Missing support at '+[x,z]);
    }
    const opening=new T.Raycaster(new T.Vector3(.27,1.46,2),new T.Vector3(0,0,-1),0,2);
    const hit=opening.intersectObject(bar)[0];
    if(!hit||hit.point.z>1.05)throw Error('Blocked service window');
    function draw(active,x,width,eye,target){
      for(const mesh of [shade,chair,bar])mesh.visible=mesh===active;
      cam.position.set(...eye);cam.aspect=width/480;cam.updateProjectionMatrix();cam.lookAt(...target);
      renderer.setScissor(x,0,width,480);renderer.setViewport(x,0,width,480);renderer.render(scene,cam);
      if(renderer.info.render.calls!==1)throw Error('Unexpected draw calls');
    }
    draw(shade,0,380,[1.6,2.7,6.3],[0,1.3,0]);
    draw(chair,380,390,[3.35,2.11,2.1],[0,.33,0]);
    draw(bar,770,510,[3.75,2.76,7.75],[0,1.26,0]);
    if(renderer.getContext().getError())throw Error('GL error');
    return {stats,image:renderer.domElement.toDataURL()};
  });
  if(process.argv[2])writeFileSync(process.argv[2],Buffer.from(data.image.split(',')[1],'base64'));
  console.log(data.stats);
  assert.deepEqual(errors,[]);
  const {beach_umbrella,sunbed,kiosk}=data.stats;
  assert.ok(beach_umbrella[0]+2*sunbed[0]<=42&&kiosk[0]<318);
} finally {await browser.close();server.close();}
