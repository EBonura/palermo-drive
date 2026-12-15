// tools/release/withbrowser.sh node tools/build/ship-smoke.mjs [capture-prefix]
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
    const { buildPortYard } = await import('/src/city/port-yard.js');
    const scene = new T.Scene();
    const port = buildPortYard({scene});
    const m = port.root.children.find(o=>o.position.z===-2587);
    scene.add(m);
    port.root.visible=false;
    m.position.set(0,0,0);
    m.rotation.y=0;
    const renderer = new T.WebGLRenderer({antialias:true});
    renderer.setSize(920,400);
    scene.background = new T.Color('#b7d8e6');
    const sun = new T.DirectionalLight(0xffeedc,2.0);
    sun.position.set(5,8,6);
    scene.add(sun,new T.HemisphereLight(0xfafaff,0xddedff,1.7));
    const water=new T.Mesh(new T.PlaneGeometry(2000,2000),new T.MeshBasicMaterial({color:'#4d919f'}));
    water.rotation.x=-Math.PI/2;
    scene.add(water);
    const camera = new T.PerspectiveCamera(32,920/400,1,2000);
    const frames=[];
    for(const [x,y,z] of [[118,72,228],[-204,32,-180],[240,47,125]]){
      camera.position.set(x,y,z);camera.lookAt(0,18,0);
      renderer.render(scene,camera);
      frames.push(renderer.domElement.toDataURL('image/png').split(',')[1]);
    }
    const g=m.geometry;
    // Check that the bridge has a continuous stack of decks under it.
    const ray = new T.Raycaster(new T.Vector3(),new T.Vector3(0,0,-1));
    for (let y=6.25;y<47;y+=.5) {
      ray.ray.origin.set(79,y,60);
      if(!ray.intersectObject(m,false).length) throw Error('Gap under wheelhouse at '+y);
    }
    if(!g.index || !g.attributes.uv.array.every(Number.isFinite) ||
       m.material.map.image.width !== 128) throw Error('Expected indexed atlas hull');
    const result={frames,tris:g.index.count/3,draws:renderer.info.render.calls-1};
    port.root.add(m);
    let freed=false;
    m.material.map.addEventListener('dispose',()=>freed=true);
    port.dispose();
    if(!freed) throw Error('ship atlas leaked');
    renderer.dispose();
    return result;
  });
  assert.deepEqual(errors,[]);
  const {writeFileSync}=await import('node:fs');
  if(process.argv[2])result.frames.forEach((s,i)=>writeFileSync(process.argv[2]+i+'.png',Buffer.from(s,'base64')));
  assert.equal(result.draws,1);
  assert.ok(result.tris<=500);
  console.log({tris:result.tris,draws:result.draws});
} finally {await browser.close();server.close();}
