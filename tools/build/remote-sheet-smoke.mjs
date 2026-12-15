// tools/release/withbrowser.sh node tools/build/remote-sheet-smoke.mjs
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
  await page.goto(`http://127.0.0.1:${port}/tools/build/serve.mjs`);
  await page.setContent(`<link rel="icon" href="data:,"><script type="importmap">{"imports":{
    "three":"/tools/build/node_modules/three/build/three.module.js",
    "three/addons/":"/tools/build/node_modules/three/examples/jsm/"
  }}</script>`);
  const result = await page.evaluate(async () => {
    window.PALERMO_DATA = {bounds:[-10000,-10000,10000,10000]};
    const T = await import('three');
    const {createRemotes} = await import('/src/online/remotes.js');
    const scene = new T.Scene(), camera = new T.PerspectiveCamera();
    const api = createRemotes({scene,camera,mapMarkers:[],vehicle:{}});
    const r = api.ensure('phases');
    api.setInfo(r,'Anna',0,'foot');
    const {model} = r, mesh = model.meshes[0];
    const wait=()=>new Promise(resolve=>setTimeout(resolve,20));
    if(mesh.visible) throw Error('blank sprite visible');
    for(let i=0;i<500 && !mesh.visible;i++) await wait();
    if(!mesh.visible) throw Error('missing walker');
    const walk = mesh.material.map;
    function pose(t,speed=0) {
      model.pose({t,speed});
      const uv = mesh.geometry.attributes.uv, tex=mesh.material.map;
      const cell = Math.round(Math.min(uv.getX(0),uv.getX(1))*tex.image.width/64);
      if(Math.abs(Math.abs(uv.getX(0)-uv.getX(1))*tex.image.width-64)>.001)throw Error('wrong sprite width');
      return cell;
    }
    camera.position.set(0,0,5);
    for(let i=0;i<500 && mesh.material.map===walk;i++) {
      model.swing(); pose(1); await wait();
    }
    const swing=mesh.material.map;
    if(walk.image.width!==15*64 || swing.image.width!==9*64) throw Error('missing swing sheet');
    let checked=0;
    for (const [tex,n] of [[walk,15],[swing,9]]) {
      const g=tex.image.getContext('2d');
      for (let i=0;i<n;i++) {
        if(!g.getImageData(i*64,0,64,64).data.some((v,k)=>k%4===3 && v))throw Error('empty cell '+i);
        checked++;
      }
    }
    // A walking, swinging, then walking player should upload each sheet
    // once. Use the actual renderer and confirm the walk remains bound
    // after recovery. Texture.onUpdate fires after the GL upload.
    model.root.visible=true;
    const renderer=new T.WebGLRenderer();
    renderer.setSize(160,160);
    let bytes=0;
    for(const tex of [walk,swing])tex.onUpdate=()=>bytes+=tex.image.width*tex.image.height*4;
    pose(2);
    renderer.render(scene,camera);
    if(bytes!==245760)throw Error('unexpected idle upload '+bytes);
    model.swing();pose(2.1);
    renderer.render(scene,camera);
    pose(2.6);
    renderer.render(scene,camera);
    if(bytes!==393216 || mesh.material.map!==walk)throw Error('repeated upload '+bytes);
    let time=3;
    const orig=mesh.material;
    mesh.material=orig.clone();
    const steps=new Set();
    for (const [x,z,dir] of [[0,5,0],[5,0,1],[0,-5,2],[-5,0,1]]) {
      camera.position.set(x,0,z);
      if(pose(time)!==dir || mesh.material.map!==walk) throw Error('idle');
      for(let i=0;i<20;i++) {
        time+=.071;
        const c=pose(time,1.45);
        if(c<3||c>=15||c%3!==dir)throw Error('walk');
        steps.add(c);
      }
      model.swing();
      for(const [i,dt] of [0,.16,.29].entries()) {
        if(pose(time+dt)!==i*3+dir || mesh.material.map!==swing || orig.map!==swing)throw Error('swing');
      }
      time+=.6;
      if(pose(time)!==dir || mesh.material.map!==walk || orig.map!==walk)throw Error('recovery');
    }
    // Force a replacement while the walker is fading in. Returning the
    // original material matters for pooled vehicles as well as walkers.
    let clones=0;
    mesh.material.addEventListener('dispose',()=>clones++);
    r.fadeMats=[[mesh,orig,mesh.material]];
    let disposed=0;
    for(const t of [walk,swing])t.addEventListener('dispose',()=>disposed++);
    api.setInfo(r,'Anna',1,'foot');
    if(clones!==1 || mesh.material!==orig || r.fadeMats)throw Error('fade material leaked');
    api.setFar(r,true);
    renderer.dispose();
    return {checked,walk:steps.size,disposed,bytes};
  });
  assert.deepEqual(errors,[]);
  assert.deepEqual(result,{checked:24,walk:12,disposed:2,bytes:393216});
  console.log(result);
} finally {await browser.close();server.close();}
