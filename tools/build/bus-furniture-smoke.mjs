// tools/release/withbrowser.sh node tools/build/bus-furniture-smoke.mjs [contact.png]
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
    renderer.setSize(1060,622);renderer.setScissorTest(true);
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
    const sign=make('busstop'),shelter=make('shelter');
    // Four readable faces on the post, two on the shelter. Sample from
    // each side and in screen order so mirrored lettering fails the test.
    function printAt(mesh,x,y,side) {
      const ray=new T.Raycaster(new T.Vector3(x,y,side*3),new T.Vector3(0,0,-side));
      const hit=ray.intersectObject(mesh,false)[0];
      if(!hit?.uv)throw Error('Missing printed face');
      return hit.uv.x*1024;
    }
    for(const side of [1,-1]){
      for(const [mesh,x,y,lo,hi] of [
        [sign,0,2.64,392,504], [sign,0,1.62,272,376], [shelter,.982,1.43,272,376],
      ]){
        const left=printAt(mesh,x-side*.12,y,side),right=printAt(mesh,x+side*.12,y,side);
        if(left<lo||right>hi||left>=right)throw Error('Reversed or missing print '+[left,right,side]);
      }
    }
    const roof=new T.Box3().setFromObject(shelter);
    if(roof.max.y>=2.38)throw Error('Canopy intersects stop sign');
    const calls=[];
    function draw(x,y,w,h,eye,target){
      cam.position.set(...eye);cam.aspect=w/h;cam.updateProjectionMatrix();cam.lookAt(...target);
      renderer.setScissor(x,y,w,h);renderer.setViewport(x,y,w,h);
      renderer.render(scene,cam);calls.push(renderer.info.render.calls);
    }
    shelter.visible=false;
    draw(0,311,237,311,[.37,2,3.54],[0,2.12,0]);
    draw(0,0,237,311,[.37,2,-3.54],[0,2.12,0]);
    shelter.visible=true;
    sign.setMatrixAt(0,new T.Matrix4().makeRotationY(Math.PI/2));sign.instanceMatrix.needsUpdate=true;
    draw(237,0,584,622,[2.22,2.07,5.85],[0,1.36,0]);
    draw(821,0,239,311,[-1.25,1.91,-7.3],[0,1.35,0]);
    draw(821,311,239,311,[6.25,2.06,1.33],[0,1.41,0]);
    return {stats,calls,image:renderer.domElement.toDataURL()};
  });
  if(process.argv[2])writeFileSync(process.argv[2],Buffer.from(data.image.split(',')[1],'base64'));
  console.log(data.stats,data.calls);
  assert.deepEqual(errors,[]);
  assert.deepEqual(data.calls,[1,1,2,2,2]);
  assert.ok(data.stats.busstop[0]<=44 && data.stats.shelter[0]<=126);
  assert.ok(data.stats.busstop[1]+data.stats.shelter[1]<9806);
} finally {await browser.close();server.close()}
