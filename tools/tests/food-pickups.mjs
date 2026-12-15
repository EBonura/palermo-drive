// tools/release/withbrowser.sh node tools/tests/food-pickups.mjs [/tmp/contact-sheet.png]
import {writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
const require=createRequire(path.resolve('tools/build/package.json'));
const puppeteer=require('puppeteer-core');
const {outputFiles}=require('esbuild').buildSync({
  stdin:{contents:`import * as T from 'three'; export {T}; export {createFood} from './event-food.js';
    export {ITEMS} from './event-places.js';export {PAY_X} from '../progress/economy.js';`,resolveDir:path.resolve('src/events')},
  nodePaths:[path.resolve('tools/build/node_modules')],bundle:true,format:'iife',globalName:'food',write:false
});
const browser=await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try {
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.addScriptTag({path:'palermo-data.js'});
  await page.addScriptTag({content:outputFiles[0].text});
  const data=await page.evaluate(()=>{
    const {T,createFood,ITEMS,PAY_X}=food;
    const scene=new T.Scene(),car={x:0,z:0},noop=()=>{},events=[];
    const slot={ name:'Focacceria', who:'Vito', x:180, z:0, pid:'test', kerb:{x:180,z:0} };
    const hunt=createFood({
      ITEMS,HUNT:{test:{hunt:Array.from({length:20},(_,i)=>i%2?0:10+5*i)}},
      scene,car,vehicle:{puff:noop},T:a=>a,hud:{toast:noop,set:noop,burst:noop,result:noop},eur:String,
      makeBeacon:()=>({beam:new T.Mesh(),R:4,set:noop,show:noop}),groundAt:()=>0,now:()=>0,speed:()=>0,
      addFare:p=>events.push(p),addMarker:noop,dropMarker:noop,calls:{hideBeacon:noop},setPhase:noop,seek:noop,
      seekAt:noop,aim:noop,guide:{off:noop,to:noop},say:noop,endEvent:noop
    });
    const renderer=new T.WebGLRenderer({antialias:true}),cam=new T.OrthographicCamera(-1.25,1.25,1.25,-1.25,.01,30);
    const sheet=document.createElement('canvas'),size=220;
    sheet.width=size*4;sheet.height=size*3;
    const ctx=sheet.getContext('2d');
    ctx.fillStyle='#222635';ctx.fillRect(0,0,sheet.width,sheet.height);
    renderer.setSize(size,size);renderer.setClearColor(0x292d3a);
    const stats={};let i=0,total=0,bytes=0,atlas;
    for(const shape of Object.keys(ITEMS)){
      car.x=0;
      hunt.start({...slot,item:shape});
      const {mesh,beams}=hunt.state,g=mesh.geometry,p=g.attributes.position;
      atlas ||= mesh.material.map;
      if(!atlas || mesh.material.map!==atlas || !g.index || !g.attributes.uv)throw Error('Hunt atlas '+shape);
      if(g.index.array.some(i=>i>=p.count))throw Error('indices '+shape);
      for(const attr of Object.values(g.attributes))
        if(attr.count!==p.count||!attr.array.every(Number.isFinite))throw Error('attributes '+shape);
      const tris=(g.index?.count||p.count)/3;
      const memory=Object.values(g.attributes).reduce((sum,a)=>sum+a.array.byteLength,g.index?.array.byteLength||0);
      total+=tris;bytes+=memory;
      stats[shape]=[tris,memory];
      const inspect=new T.Scene(),model=new T.Mesh(g,mesh.material);
      inspect.add(model);g.computeBoundingBox();const cy=g.boundingBox.getCenter(new T.Vector3()).y;
      cam.position.set(1.8,cy+2.35,5);cam.lookAt(0,cy,0);
      renderer.render(inspect,cam);
      if(renderer.info.render.calls!==1 || renderer.getContext().getError())throw Error('draw '+shape);
      const x=(i%4)*size,y=Math.floor(i/4)*size;
      ctx.drawImage(renderer.domElement,x,y);ctx.font='600 13px monospace';ctx.fillStyle='#dee9ef';ctx.fillText(shape,x+12,y+size-11);i++;
      hunt.update(.01);
      const v=beams.instanceMatrix.version;
      hunt.update(0);
      if(beams.instanceMatrix.version!==v)throw Error('Stationary markers updated');
      car.x=50;hunt.update(.01);
      for(const m of [mesh,beams]){
        if(m.count!==9||m.instanceMatrix.array[16*4+12]!==60)throw Error('Pickup order');
      }
      renderer.render(scene,cam);
      if(renderer.info.render.calls!==2||renderer.info.render.triangles!==9*(tris+16))throw Error('Live batch '+shape);
      if(hunt.got!==1||Math.abs(hunt.state.left-104.98)>.001)throw Error('Clock bonus');
      for(let n=1;n<=10;n++){car.x=n*10;hunt.update(.01);}
      if(hunt.state.phase!=='return')throw Error('return');
      const version=mesh.instanceMatrix.version;
      hunt.update(.01);
      if(mesh.visible||beams.visible||mesh.instanceMatrix.version!==version)throw Error('Visible during return');
      car.x=180;hunt.update(.01);
      if(hunt.state.phase!=='done')throw Error('payment');
      hunt.stop();
      if(scene.children.length)throw Error('cleanup');
    }
    if(events.length!==i || events.some(v=>v!==18*PAY_X))throw Error('wrong full pay');
    for(const partial of [false,true]){
      car.x=partial?20:0;
      hunt.start({...slot,item:'pizzette'});
      hunt.update(201);
      if(hunt.state.mesh.count||hunt.state.beams.count)throw Error('timeout cleanup');
      if(partial){
        car.x=180;hunt.update(.01);
        if(hunt.state.pay!==Math.round(2.4*PAY_X)/2)throw Error('partial pay');
      } else if(hunt.state.pay!==0||hunt.state.phase!=='done')throw Error('empty timeout');
      hunt.stop();
    }
    return {stats,bytes,total,events,png:sheet.toDataURL()};
  });
  assert.deepEqual(errors,[]);
  assert.equal(Object.keys(data.stats).length,12);
  assert.ok(data.bytes<205000 && data.total<5300);

  const {png,...result}=data;console.log(result);
  if(process.argv[2])writeFileSync(process.argv[2],Buffer.from(png.split(',')[1],'base64'));
}finally{await browser.close();}
