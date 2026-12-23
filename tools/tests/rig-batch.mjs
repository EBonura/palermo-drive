// tools/release/withbrowser.sh node tools/tests/rig-batch.mjs [dist] [vehicle ...]
// The player's vehicle drawn in one go (src/vehicles/rig-batch.js) and piece by piece, at the same instant: six views, day and night. What moves by the clock differs between any two
// pictures, so each way is drawn twice: the two ways may differ by no more pixels than one way from itself (and a handful), and by no more than 2 of 255 (or what one way differs from itself by).
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';import {resolve} from 'node:path';
const {startServer}=await import(resolve('tools/build/serve.mjs'));const pp=createRequire(resolve('tools/build/package.json'))('puppeteer-core');
const [t='dist',...names]=process.argv.slice(2),vs=names.length?names:['calessino','vespa','tascia','camion'];const s=await startServer(resolve(t),'');
const b=await pp.launch({executablePath:process.env.PD_CHROME,headless:true,protocolTimeout:120000,args:['--enable-gpu','--use-angle=metal','--ignore-gpu-blocklist','--mute-audio']});
try{for(const v of vs)for(const time of [13,22]){const p=await b.newPage(),errs=[];await p.setViewport({width:844,height:390});p.on('console',m=>{if(/GL_INVALID|WebGL: INVALID|shader/i.test(m.text()))errs.push(m.text().slice(0,300))});p.on('pageerror',e=>errs.push(e.message));
 await p.goto(`http://127.0.0.1:${s.port}/?play&debug&help=0&cloud=off&p2p=off&time=${time}&weather=clear&at=17.5,0,0&veh=${v}`,{waitUntil:'domcontentloaded',timeout:90000});
 await p.waitForFunction(()=>window.game?.world&&!document.querySelector('#loading:not(.gone)'),{timeout:90000});await new Promise(r=>setTimeout(r,2000));
 const r=await p.evaluate(async()=>{const R=game.renderer,sc=game.scene,cam=game.camera,gl=R.getContext();let root=null;sc.traverse(o=>{if(o.isLOD&&o.batch&&o.visible&&!root)root=o});if(!root)return 'no batch';
  const o=R.render,res=[];let k=0;const W=R.domElement.width,H=R.domElement.height;
  const grab=()=>{const a=new Uint8Array(W*H*4);gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,a);return a;};
  const poses=[[0,1.2,-3.4,0],[2.6,1.1,2.4,.3],[-2.4,.7,-1.6,-.4],[0,3,.1,.2],[-1.4,.9,2.0,.5],[5,2.2,6,-.2]];
  for(const [i,q] of poses.entries()){await new Promise(done=>{R.render=function(S,C){if(S!==sc||C!==cam)return o.apply(this,arguments);R.render=o;
    const P=cam.position.clone(),Q=cam.quaternion.clone();const w=root.matrixWorld.elements;
    root.traverse(g=>{if(g.type==='Group'&&g.parent&&g.parent.type==='Group'&&g.children.some(c=>c.isMesh)&&Math.abs(g.position.y)<.6&&g.position.z)g.rotation.y+=q[3]*.3;});
    cam.position.set(w[12]+q[0],w[13]+q[1],w[14]+q[2]);cam.lookAt(w[12],w[13]+.7,w[14]);
    const prev=R.getRenderTarget();R.setRenderTarget(null);const draws=()=>R.info.render.calls;
    const shot=on=>{on?root.batch.release():root.batch.hold();R.shadowMap.needsUpdate=true;o.call(R,sc,cam);return [grab(),root.batch.mesh.visible,draws()];};
    root.batch.hold();const A0=shot(true);const B=(shot(false));const A=(shot(true));const D=shot(false);root.batch.release();
    const diff=(x,y)=>{let n=0,m=0;for(let j=0;j<x.length;j++){const d=Math.abs(x[j]-y[j]);if(d){n++;m=Math.max(m,d);}}return [n,m];};
    res.push({view:i,on:A[1],off:B[1],draws:[A0[2],B[2],A[2],D[2]],diff:diff(A[0],B[0]),noise:[diff(A[0],A0[0]),diff(B[0],D[0])]});
    R.setRenderTarget(prev);cam.position.copy(P);cam.quaternion.copy(Q);o.apply(R,arguments);done();};});await new Promise(q=>setTimeout(q,150));}
  return res;});
 console.log(v,time,'errors',errs.length,errs[0]||'');assert.ok(Array.isArray(r),v+': '+r);
 for(const x of r){console.log('  ',JSON.stringify(x));
  assert.ok(x.on&&!x.off&&(x.draws[0]<x.draws[1]||x.draws[2]<x.draws[3]),   // the count is of the whole city: a piece of it that arrives between two pictures upsets one pair, not both
   v+': not drawn in one go');
  assert.ok(x.diff[0]<=Math.max(x.noise[0][0],x.noise[1][0])+12&&x.diff[1]<=Math.max(2,x.noise[0][1],x.noise[1][1]),v+': another picture');}
 assert.deepEqual(errs,[]);await p.close();}
}finally{b.process()?.kill('SIGKILL');}process.exit(0)
