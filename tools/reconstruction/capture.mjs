import {camera} from './validation.mjs';
// Compare two packaged sites. Inputs are local QA references. Nothing is sent to a service.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { startServer } from '../build/serve.mjs';
const p = createRequire(new URL('../build/package.json', import.meta.url))('puppeteer-core');
const [manifest, root, out, label, filter] = process.argv.slice(2);
if (!['before','after'].includes(label)) throw Error('manifest.json buildDir outDir before|after [id,id]');
const shots = JSON.parse(fs.readFileSync(manifest)).filter(a=>!filter || filter.split(',').includes(a.id));
if (!shots.length) throw Error('No reference cameras');
fs.mkdirSync(out,{recursive:true});
const {server,port} = await startServer(path.resolve(root));
const browser = await p.launch({executablePath: process.env.PD_CHROME, args:['--mute-audio','--use-angle=metal','--enable-gpu']});
const sleep = ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function capture(page, shot) {
  const {id,x,z,yaw} = shot;
  if (!/^[\w-]+$/.test(id) || ![x,z,yaw].every(Number.isFinite)) throw Error('Bad camera '+id);
  await page.evaluate(({x,z,yaw,h=1.65,pitch=0,fov=90,train})=>{
    const g=window.game;
    window.arrived=false;
    g.filmCam = cam=>{
      if(train && g.trains){
        g.trains.routes[train.index].time=train.time;
        g.trains.update(0);
      }
      const eye=g.groundY(x,z)+h;
      cam.position.set(x,eye,z);
      cam.up.set(0,1,0);
      cam.lookAt(x+50*Math.sin(yaw),eye+50*Math.tan(pitch),z+50*Math.cos(yaw));
      cam.fov=360/Math.PI*Math.atan(Math.tan(fov*Math.PI/360)/cam.aspect);
      cam.updateProjectionMatrix();
    };
    g.world.teleport(x,z,()=>{ g.placeAt(x,z,yaw); window.arrived=true; });
  },shot);
  await page.waitForFunction(()=>window.arrived,{timeout:30000});
  await sleep(800);
  await page.waitForFunction(()=>window.game.world.visiblePending()===0,{timeout:30000});
  await sleep(Number(process.env.PD_CAPTURE_SETTLE_MS || 1100));
  const result=await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>{
    const {renderer:r,camera:c,scene:s,car}=window.game;
    const hidden=s.children.filter(o=>o.visible && o.children.length &&
      Math.hypot(o.position.x-car.x,o.position.z-car.z)<1.5 && Math.abs(o.position.x)+Math.abs(o.position.z)>5);
    for(const o of hidden) o.visible=false;
    r.render(s,c);
    const url=r.domElement.toDataURL('image/jpeg',.95);
    for(const o of hidden) o.visible=true;
    resolve({url,eye:c.position.toArray(),calls:r.info.render.calls,triangles:r.info.render.triangles});
  })));
  const {url, ...stats}=result;
  if(Math.hypot(stats.eye[0]-x,stats.eye[2]-z)>.1 || !stats.triangles) throw Error('Camera missed '+id);
  const file=path.join(out,id+'-'+label);
  fs.writeFileSync(file+'.jpg',Buffer.from(url.split(',')[1],'base64'));
  fs.writeFileSync(file+'.json', JSON.stringify({...stats,view:camera(shot)}));
  console.log(id,label,stats.triangles,stats.calls);
}
try {
  const page = await browser.newPage();
  page.on('pageerror',e=>{console.error(e);process.exitCode=1});
  page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,200))});
  await page.setViewport({width:1024,height:576,deviceScaleFactor:1,isMobile:true,hasTouch:true});
  await page.evaluateOnNewDocument(()=>{let seed=12345; Math.random=()=> (seed=(1664525*seed+1013904223)>>>0)/4294967296});
  await page.setRequestInterception(true);
  page.on('request',r=>/^https:/.test(r.url())?r.abort():r.continue());
  const {x,z,yaw}=shots[0];
  await page.goto('http://127.0.0.1:'+port+'/?play&debug&clean&help=0&fixres&peds=0&traffic=0&p2p=off&time=11&at='+[x,z,yaw],{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.game&&!document.querySelector('#loading:not(.gone)'),{timeout:90000});
  for (const shot of shots) {
    try { await capture(page,shot); }
    catch(e){console.error(shot.id,e.message);process.exitCode=1}
  }
} finally {await browser.close();server.close()}
