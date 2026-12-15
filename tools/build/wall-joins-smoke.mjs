// tools/release/withbrowser.sh node tools/build/wall-joins-smoke.mjs [view.png]
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { CHROME, GPU_ARGS } from './browser.mjs';
import { startServer } from './serve.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS });
const { server, port } = await startServer(root, '');
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.goto(`http://127.0.0.1:${port}/tools/build/serve.mjs`);
  await page.setContent(`<link rel="icon" href="data:,"><script type="importmap">{"imports":{
    "three":"/tools/build/node_modules/three/build/three.module.js",
    "three/addons/":"/tools/build/node_modules/three/examples/jsm/"
  }}</script>`);
  const metrics = await page.evaluate(async () => {
    const check = (ok, message) => { if (!ok) throw new Error(message); };
    window.PALERMO_DATA = { bounds: [-10000, -10000, 10000, 10000] };
    const T = await import('three');
    await import('/src/render/shading.js');
    const { hooks } = await import('/src/core/core.js');
    const { initFences, buildFences, dropFences } = await import('/src/walls/fences.js');
    // No game workers in this fixture. Use the synchronous path for the wall material.
    (await import('/src/walls/wall-tex.js')).wallTexture();
    const scene = new T.Scene(), segments = [];
    scene.add(new T.HemisphereLight(0xffffff, 0xcccccc, 2));
    initFences({ scene, wall: { addSeg: (_, s) => segments.push(s), removeTile: () => { segments.length = 0; } } });
    function build(list, key, data) {
      const it = buildFences(list, key, data);
      let step;
      do { step = it.next(); } while (!step.done);
      return step.value;
    }
    // A mapped line on Via Santa Maria di Gesù, tested at a fixed
    // uphill grade to expose horizontal gaps between coping blocks.
    // See the Mapillary survey in wall-looks-sud2.js (1885681374933185).
    const line=[1401.7,3460.2,1399.1,3453.1,1397.5,3446.9,1395.9,3440.7,1394.4,3434.5];
    hooks.ground=(x,z)=>(3447-z)*.135;
    const slope=build([{k:'w',h:2.4,p:line}], 'slope');
    scene.add(slope);
    const sun=new T.DirectionalLight(0xfff1da,2);
    sun.position.set(6,5,1);scene.add(sun);scene.background=new T.Color('#adccdf');
    const camera=new T.PerspectiveCamera(38,2.4,.05,90);
    camera.position.set(1407.5,4.5,3449.5);
    camera.lookAt(1397.5,1.8,3447);
    const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
    renderer.setSize(1080,450);
    renderer.render(scene,camera);
    const image=renderer.domElement.toDataURL();
    const stone=slope.children.find(m=>m.geometry?.attributes.aLayer);
    const p=stone.geometry.attributes.position;
    const tris=stone.geometry.index.count/3;
    const bad=Array.from({length:p.count},(_,i)=>p.getY(i)-hooks.ground(p.getX(i),p.getZ(i))).filter(h=>h>2.63).length;
    scene.remove(slope);dropFences('slope');
    check(tris===132&&bad===0,'missing or floating coping');
    hooks.ground=()=>0;
    const item={k:'w',h:1.5,p:[0,0,16,0]};
    const run=build([item],'breaks');
    const geometry=run.children[0].geometry;
    check(segments.length===4 && geometry.index.count===84,'four sections and two exposed ends');
    const ray=(x,sign)=>new T.Raycaster(new T.Vector3(x,.6,0),new T.Vector3(sign,0,0),0,20);
    function hit(mesh,x,sign,want){
      const face=ray(x,sign).intersectObject(mesh)[0];
      check(face&&Math.abs(face.point.x-want)<1e-3,'missing end at '+want);
    }
    const car={vx:0,vz:-22};
    for(const i of [1,2]){
      check(hooks.breakFence(segments[i],20,0,1,car),'impact '+i);
      hit(run.children[0],6,-1,4);
      hit(run.children[0],6,1,(i+1)*4);
    }
    dropFences('breaks');
    const restored=build([item],'breaks');
    hit(restored.children[0],6,-1,4);
    hit(restored.children[0],6,1,12);
    dropFences('breaks');
    const square=build([{k:'q',h:2,p:[0,0,4,0,4,4,0,4,0,0]}],'loop');
    const bounds=square.children[0].geometry.attributes.position;
    check(Math.abs(bounds.getX(0)-.11)<.001 && Math.abs(bounds.getZ(0)-.11)<.001,'unfinished loop');
    dropFences('loop');
    // An impact during a loading slice must also reveal both neighbours.
    const {slice}=await import('/src/core/slice.js');
    const ms=slice.ms;
    slice.ms=-1;
    const job=buildFences([item],'streamed');
    let next;
    do { next=job.next(); }while(!next.done&&!segments.length);
    check(!next.done&&hooks.breakFence(segments[1],20,0,1,car),'streamed impact');
    do { next=job.next(); }while(!next.done);
    slice.ms=ms;
    hit(next.value.children[0],6,-1,4);
    hit(next.value.children[0],6,1,8);
    dropFences('streamed');
    check(renderer.getContext().getError()===0,'WebGL');
    renderer.dispose();
    return {image,tris,bad};
  });
  if(process.argv[2])writeFileSync(process.argv[2],Buffer.from(metrics.image.split(',')[1],'base64'));
  console.log({triangles:metrics.tris,detached:metrics.bad});
  assert.deepEqual(errors,[]);
}finally{
  await browser.close();
  server.close();
}
