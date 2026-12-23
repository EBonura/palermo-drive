// tools/release/withbrowser.sh node tools/tests/traffic-restore.mjs [dist]
// Every traffic model at every distance, drawn, then drawn again after two lost graphics contexts: the same picture. The page's copy of the further levels is gone after each upload
// (src/vehicles/detail.js drawnOnly) and is made again when the context comes back.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';import {resolve} from 'node:path';import {createHash} from 'node:crypto';
import {startServer} from '../build/serve.mjs';
const pp=createRequire(new URL('../build/package.json',import.meta.url))('puppeteer-core');
const s=await startServer(resolve(process.argv[2]||'dist'),'');
const b=await pp.launch({executablePath:process.env.PD_CHROME,headless:true,protocolTimeout:180000,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist','--mute-audio']});
const p=await b.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'||/GL_INVALID/.test(m.text()))errors.push(m.text().slice(0,200));});
await p.setViewport({width:844,height:390});
await p.goto(`http://127.0.0.1:${s.port}/?play&debug&help=0&cloud=off&p2p=off&time=13&at=15,5`,{waitUntil:'domcontentloaded',timeout:120000});
await p.waitForFunction(()=>window.game?.car&&!document.querySelector('#loading:not(.gone)'),{timeout:240000,polling:250});
const r=await p.evaluate(async()=>{
  const R=game.renderer,gl=R.getContext(),view=R.domElement,out=[];
  const pools=[];game.scene.traverse(o=>{if(o.isInstancedMesh&&/^traffic_/.test(o.name)&&o.geometry.attributes.surf)pools.push(o);});
  const Scene=game.scene.constructor,Cam=game.camera.constructor,Inst=pools[0].constructor;
  let lambert;game.scene.traverse(o=>{if(!lambert&&o.material?.isMeshBasicMaterial)lambert=o.material;});
  const paint=new lambert.constructor({color:0xffffff,vertexColors:true});
  function shoot(){   // each on its own, large, from the front corner
    const sums=[],px=new Uint8Array(200*200*4),cam=new Cam(40,1,.1,100);cam.position.set(6,4,9);cam.lookAt(0,1,0);cam.updateMatrixWorld();
    for(const o of pools){const one=new Scene(),m=new Inst(o.geometry,paint,1);m.frustumCulled=false;m.intersectsFrustum=()=>true;one.add(m);
      R.setRenderTarget(null);R.setViewport(0,0,200,200);R.setScissorTest(false);R.setClearColor(0x336699,1);R.clear();R.render(one,cam);gl.readPixels(0,0,200,200,gl.RGBA,gl.UNSIGNED_BYTE,px);
      let h=2166136261,n=0;for(let i=0;i<px.length;i++){h=Math.imul(h^px[i],16777619);if((i&3)===0&&px[i]!==px[0])n++;}sums.push(o.name+' '+(h>>>0)+' '+n);}
    return sums;
  }
  const gone=()=>pools.filter(o=>o.geometry.attributes.position.array===null).length;
  R.setAnimationLoop(null);   // nothing of the game's own in between
  const first=shoot(),freed=[gone()],again=[];
  for(let i=0;i<2;i++){
    const on=n=>new Promise((ok,no)=>{view.addEventListener(n,ok,{once:true});setTimeout(()=>no(Error('no '+n)),20000);});
    const x=gl.getExtension('WEBGL_lose_context');let w=on('webglcontextlost');x.loseContext();await w;await new Promise(r=>setTimeout(r,200));w=on('webglcontextrestored');x.restoreContext();await w;
    again.push(shoot());freed.push(gone());
  }
  const lists={};for(const n of new Set(pools.map(o=>o.name.slice(8).replace(/_lod.*/,'')))){const g=game.traffic?.streetLook?.(n)?.geometry;if(g){let h=2166136261;for(const k in g.attributes){const a=g.attributes[k].array;for(let i=0;i<a.length;i++)h=Math.imul(h^Math.round(a[i]*1e6),16777619);}lists[n]=g.attributes.position.count+' '+(h>>>0);}}
  return {first,again,freed,pools:pools.length,lists};
});
console.log(r.pools,'pools, numbers gone after each draw:',r.freed.join(', '),'| picture',createHash('sha1').update(r.first.join()).digest('hex').slice(0,12),'| lists',Object.keys(r.lists).length,createHash('sha1').update(JSON.stringify(r.lists)).digest('hex').slice(0,12));
assert.ok(r.first.every(x=>+x.split(' ')[2]>0),'a model draws nothing: '+r.first.filter(x=>+x.split(' ')[2]===0).slice(0,5));
for(const a of r.again)assert.deepEqual(a,r.first);
assert.deepEqual(errors,[]);
b.process().kill('SIGKILL');process.exit(0);
