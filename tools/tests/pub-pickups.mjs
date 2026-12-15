// tools/release/withbrowser.sh node tools/tests/pub-pickups.mjs [/tmp/contact-sheet.png]
import {writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const require=createRequire(path.resolve('tools/build/package.json'));
const puppeteer=require('puppeteer-core');
const {outputFiles}=require('esbuild').buildSync({
  stdin:{contents:`import * as T from 'three'; export {T}; export {createErrand} from './event-pubs.js';
    export {ITEMS} from '../streetlife/pub-places.js';export {PAY_X} from '../progress/economy.js';`,resolveDir:path.resolve('src/events')},
  nodePaths:[path.resolve('tools/build/node_modules')],bundle:true,format:'iife',globalName:'pub',write:false
});
const browser=await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try {
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.addScriptTag({content:outputFiles[0].text});
  const data=await page.evaluate(()=>{
    const {T,createErrand,ITEMS,PAY_X}=pub;
    const scene=new T.Scene(),car={x:0,z:0},noop=()=>{},events=[];
    const hunt=createErrand({
      scene,car,vehicle:{puff:noop},T:a=>a,hud:{toast:noop,set:noop,burst:noop,result:noop},eur:String,
      makeBeacon:()=>({beam:new T.Mesh(),R:4,set:noop,show:noop}),groundAt:()=>0,now:()=>0,speed:()=>0,
      addFare:p=>events.push(p),addMarker:noop,dropMarker:noop,calls:{hideBeacon:noop},setPhase:noop,seek:noop,
      seekAt:noop,aim:noop,guide:{off:noop,to:noop},say:noop,endEvent:noop
    });
    const renderer=new T.WebGLRenderer({antialias:true}),cam=new T.OrthographicCamera(-1,1,1,-1,.01,30);
    const sheet=document.createElement('canvas'),size=220;
    sheet.width=size*4;sheet.height=size*3;
    const ctx=sheet.getContext('2d');
    ctx.fillStyle='#222635';ctx.fillRect(0,0,sheet.width,sheet.height);
    renderer.setSize(size,size);renderer.setClearColor(0x292d3a);
    const stats={};let i=0,total=0,bytes=0,sharedMap;
    for(const [key,{shape}] of Object.entries(ITEMS)){
      car.x=0;
      hunt.start({def:{name:'Pub',errand:{item:key,pay:3,bonus:2,call:['call'],none:['none'],thanks:['thanks'],start:['start','start']}},route:{items:[10,0,20,0,30,0],tourLen:50},slot:{x:70,z:0}});
      const {mesh,beams}=hunt.state,g=mesh.geometry,p=g.attributes.position;
      sharedMap ||= mesh.material.map;
      if(!sharedMap || sharedMap.image.width*sharedMap.image.height>8192 || sharedMap!==mesh.material.map || !g.index)throw Error('atlas or index '+shape);
      for(const a of Object.values(g.attributes)){
        if(a.count!==p.count||!a.array.every(Number.isFinite))throw Error('attribute '+shape);
      }
      const uv=g.attributes.uv;
      for(let k=0;k<uv.count;k++){
        const u=uv.getX(k);
        if(!(u>=.02 && u<.92 || Math.abs(u-.96875)<.0001))throw Error('atlas overflow '+shape);
      }
      if(g.index.array.some(v=>v>=p.count))throw Error('bad face '+shape);
      const tris=(g.index?.count||p.count)/3;
      const memory=Object.values(g.attributes).reduce((sum,a)=>sum+a.array.byteLength,g.index?.array.byteLength||0);
      total+=tris;bytes+=memory;
      stats[shape]=[tris,memory];
      const inspect=new T.Scene(),model=new T.Mesh(g,mesh.material);
      inspect.add(model);g.computeBoundingBox();const cy=g.boundingBox.getCenter(new T.Vector3()).y;
      cam.position.set(1.8,cy+1.2,5);cam.lookAt(0,cy,0);
      renderer.render(inspect,cam);
      if(renderer.info.render.calls!==1 || renderer.getContext().getError())throw Error('draw '+shape);
      const x=(i%4)*size,y=Math.floor(i/4)*size;
      ctx.drawImage(renderer.domElement,x,y);ctx.font='600 13px monospace';ctx.fillStyle='#dee9ef';ctx.fillText(shape,x+12,y+size-11);i++;
      hunt.update(.01);
      const version=beams.instanceMatrix.version;
      hunt.update(.01);
      if(beams.instanceMatrix.version!==version)throw Error('Unchanged markers uploaded');
      car.x=20;hunt.update(.01);
      if(hunt.state.got!==1||mesh.count!==2||beams.count!==2)throw Error('pickup');
      for(const m of [mesh,beams]){
        const a=m.instanceMatrix.array;
        if(a[12]!==10||a[28]!==30)throw Error('Wrong pickup positions');
      }
      renderer.render(scene,cam);
      if(renderer.info.render.calls!==2||renderer.info.render.triangles!==2*(tris+16))throw Error('Stale instances '+shape);
      car.x=10;hunt.update(.01);car.x=30;hunt.update(.01);
      if(hunt.state.phase!=='return'||mesh.count||beams.count||mesh.visible||beams.visible)throw Error('return');
      const itemVersion=mesh.instanceMatrix.version;
      hunt.update(.01);
      if(itemVersion!==mesh.instanceMatrix.version)throw Error('Items uploaded on return');
      car.x=70;hunt.update(.01);
      if(hunt.state.phase!=='done')throw Error('payment');
      hunt.stop();
      if(scene.children.length)throw Error('cleanup');
    }
    if(events.length!==i || events.some(v=>v!==11*PAY_X))throw Error('wrong full pay');
    for(const partial of [false,true]){
      car.x=partial?20:0;
      hunt.start({def:{name:'Pub',errand:{item:'moretti',pay:3,bonus:2,call:['call'],none:['none'],thanks:['thanks'],start:['start','start']}},route:{items:[10,0,20,0,30,0],tourLen:50},slot:{x:70,z:0}});
      hunt.update(201);
      if(hunt.state.mesh.count||hunt.state.beams.count)throw Error('timeout cleanup');
      if(partial){
        car.x=70;hunt.update(.01);
        if(hunt.state.pay!==3*PAY_X)throw Error('partial pay');
      } else if(hunt.state.pay!==0||hunt.state.phase!=='done')throw Error('empty timeout');
      hunt.stop();
    }
    return {stats,bytes,total,events,png:sheet.toDataURL()};
  });
  assert.deepEqual(errors,[]);
  assert.equal(Object.keys(data.stats).length,11);
  assert.ok(data.bytes<64000 && data.total<2800);
  const {png,...result}=data;console.log(result);
  if(process.argv[2])writeFileSync(process.argv[2],Buffer.from(png.split(',')[1],'base64'));
}finally{await browser.close();}
