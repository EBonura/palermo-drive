// tools/release/withbrowser.sh node tools/build/heli-smoke.mjs [capture-prefix]
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';
import { CHROME, GPU_ARGS } from './browser.mjs';
import { startServer } from './serve.mjs';

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: GPU_ARGS });
const { server, port } = await startServer(fileURLToPath(new URL('../../', import.meta.url)), '');
try {
  const page = await browser.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/tools/build/serve.mjs?yardrow=0,0`);
  await page.setContent(`<link rel="icon" href="data:,"><script type="importmap">{"imports":{
    "three":"/tools/build/node_modules/three/build/three.module.js",
    "three/addons/":"/tools/build/node_modules/three/examples/jsm/"
  }}</script>`);
  const result = await page.evaluate(async () => {
    window.PALERMO_DATA = { bounds: [-10000, -10000, 10000, 10000] };
    const T = await import('three');
    const {budgets}=await import('/src/vehicles/detail.js');
    const {createHeli}=await import('/src/police/police-heli.js');
    const scene=new T.Scene(), camera=new T.PerspectiveCamera(31,2,.02,2000);
    scene.background=new T.Color('#bdd7e4');
    const heli=createHeli({scene,camera,car:{x:0,z:0,vx:0,vz:0,th:0},
      groundY:()=>0,T:{inView:()=>false},los:()=>true});
    heli.update(0,5,false);
    const [body,main,tail]=scene.children;
    const renderer=new T.WebGLRenderer({antialias:true});
    renderer.setSize(880,440);
    const sun=new T.DirectionalLight(0xffefdc,2.25);
    sun.position.set(6,9,5);
    scene.add(sun,new T.HemisphereLight(0xffffff,0xe2e6f2,1.65));
    const frames=[],counts=[];
    function draw(x,y,z) {
      Object.assign(heli.h,{x:0,y:35,z:0,hd:0,spin:.31});
      camera.position.set(x,36.4+y,z-.65);
      camera.lookAt(0,36.4,-.65);
      camera.updateMatrixWorld();
      heli.update(0,5,false);
      renderer.render(scene,camera);
      if(renderer.info.render.calls!==3||renderer.getContext().getError()) throw Error('aircraft draw');
      const g=body.geometry;
      const bytes=Object.values(g.attributes).reduce((s,a)=>s+a.array.byteLength,g.index?.array.byteLength||0);
      if(!Object.values(g.attributes).every(a=>a.array.every(Number.isFinite)))throw Error('invalid attribute');
      return {tris:renderer.info.render.triangles,bytes};
    }
    for(const angle of [[7,1.8,5],[8.6,-1,0],[-6,2,-7],[0,-2.2,9]]){
      draw(...angle);
      frames.push(renderer.domElement.toDataURL().split(',')[1]);
    }
    for(const d of [10,110,220,450,850,1600]) counts.push(draw(d,0,0));
    for(let i=0;i<counts.length;i++){
      if(counts[i].tris>budgets[i])throw Error('tier '+i+' exceeded budget');
    }
    if(counts[0].bytes>23000 || counts[0].tris>900)throw Error('close geometry cost');
    const high=draw(10,0,0),cached=body.geometry;
    draw(850,0,0);
    if(draw(10,0,0).tris!==high.tris || body.geometry!==cached) throw Error('asset cache');
    // The pursuer is usually behind the camera. Its independent rotor
    // bounds must still survive when a blade alone crosses a screen edge.
    camera.position.set(0,36,-12);
    camera.lookAt(0,36,-20);
    renderer.render(scene,camera);
    if(renderer.info.render.calls)throw Error('hidden aircraft still submitted');
    camera.fov=4;camera.updateProjectionMatrix();
    camera.position.set(4.55,37.9,10);camera.lookAt(4.55,37.9,0);
    renderer.render(scene,camera);
    if(renderer.info.render.calls!==1)throw Error('main rotor only at edge');
    const spin=main.matrix.clone(),back=tail.matrix.clone();
    heli.update(.03,5,false);
    if(spin.equals(main.matrix)||back.equals(tail.matrix))throw Error('rotor animation');
    heli.release();
    for(let i=0;i<900 && heli.h.on;i++)heli.update(.033,0,true);
    if(heli.h.on||body.visible||main.visible||tail.visible)throw Error('still visible');
    renderer.dispose();
    return {frames,counts};
  });
  assert.deepEqual(errors,[]);
  const {writeFileSync}=await import('node:fs');
  if(process.argv[2])result.frames.forEach((s,i)=>writeFileSync(process.argv[2]+i+'.png',Buffer.from(s,'base64')));
  assert.ok(result.counts.every(c=>c.tris<=3000));
  console.log(result.counts);
} finally {await browser.close();server.close();}
