// tools/release/withbrowser.sh node tools/bench/pub-restore.mjs BUILD [--baseline | --downgrade]
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {startServer} from '../build/serve.mjs';
const require=createRequire(new URL('../build/package.json',import.meta.url));
const browser=await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--use-angle=metal','--enable-gpu']});
const {server,port}=await startServer(resolve(process.argv[2]),'');
try {
  const p=await browser.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.stack));
  await p.setViewport({width:1000,height:480});
  await p.goto('http://127.0.0.1:'+port+'/?play&clean&debug&help=0&p2p=off&cloud=off&weather=clear&time=22&at=260,-45,0');
  await p.waitForFunction(()=>window.__missions?.pubs&&!document.querySelector('#loading:not(.gone)'),{timeout:90000});
  const ready=()=>p.waitForFunction(()=>{
    const local=window.__missions.pubs.venues.filter(v=>v.d<320);
    return local.length>=6 && local.every(v=>v.front?.group.visible && !v.up?.length);
  },{timeout:60000});
  const measure=()=>p.evaluate(()=>{
    const maps=new Set(),venues=[];
    for(const v of window.__missions.pubs.venues)if(v.front){
      venues.push(v.def.id);
      v.front.group.traverse(o=>{if(o.material?.map)maps.add(o.material.map)});
    }
    return {venues,count:maps.size,bytes:[...maps].reduce((s,t)=>s+t.image.width*t.image.height*4,0)};
  });
  await ready();
  const original=await measure();
  console.log(original);
  if(!process.argv.includes('--baseline')){
    assert.ok(original.bytes<18000);
    const stale=await p.evaluate(forceDowngrade=>new Promise((resolve,reject)=>{
      // Visibility alone cannot quarantine released geometry. Distance-based
      // detail and track fades can show it again before tile eviction runs.
      const released=new Set();
      game.scene.traverse(o=>{if(o.userData.freed)released.add(o)});
      // Exercise the interval between detachFull() and settleFull() even
      // when the streamer has already settled before the forced reset.
      if(forceDowngrade){
        const t=[...game.world.tiles.values()].find(t=>{
          if(t.fade||t.outgoingFull||!t.parts.bldFull)return false;
          let uploaded=false;
          t.parts.bldFull.traverse(o=>{if(released.has(o))uploaded=true});
          return uploaded;
        });
        if(!t)return reject(Error('no full building for downgrade test'));
        t.outgoingFull=t.parts.bldFull;
        delete t.parts.bldFull;
        delete t.tris.bldFull;
      }
      window.oldInfo=game.renderer.info;
      const view=game.renderer.domElement;
      const ext=game.renderer.getContext().getExtension('WEBGL_lose_context');
      if(!ext)return reject(Error('context loss extension unavailable'));
      view.addEventListener('webglcontextlost',()=>setTimeout(()=>ext.restoreContext(),250),{once:true});
      view.addEventListener('webglcontextrestored',()=>{
        let attached=0;
        game.scene.traverse(o=>{if(released.has(o))attached++});
        resolve({before:released.size,attached});
      },{once:true});
      ext.loseContext();
    }),process.argv.includes('--downgrade'));
    console.log('released meshes',stale);
    assert.ok(stale.before>0,'test needs uploaded world geometry');
    assert.equal(stale.attached,0,'released geometry survived context loss');
    await ready();
    const counters=await p.evaluate(async()=>{
      const old=window.oldInfo, current=game.renderer.info;
      const first=old.render.calls, frame=current.render.frame;
      for(let i=0;i<45;i++) await new Promise(requestAnimationFrame);
      return {replaced:old!==current,frames:current.render.frame-frame,stale:old.render.calls-first};
    });
    console.log('post-restore counters',counters);
    assert.ok(counters.replaced && counters.frames>0);
    assert.equal(counters.stale,0);
    const restored=await measure();
    assert.deepEqual(restored,original);
    console.log('recovered',restored.count);
  }
  assert.deepEqual(errors,[]);
} finally {await browser.close();server.close()}
