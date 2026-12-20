// tools/release/withbrowser.sh node tools/tests/crowd-looks.mjs [/tmp/pd-pass]
// Fixed stills of the street renderer. No replacements for the in-game meshes or shader.
import {mkdirSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const require=createRequire(resolve('tools/build/package.json'));
const out=resolve(process.argv[2] || '/tmp/pd-pass');
const {outputFiles}=require('esbuild').buildSync({
  stdin:{contents:`export * as T from 'three';
    export {createCrowd3D} from './src/streetlife/crowd3d.js';
    export {frames,STRIDE,CORNERS} from './src/streetlife/crowd3d-bake.js';
    export {lookIndex,wardrobeCode} from './src/streetlife/crowd3d-looks.js';`,resolveDir:process.cwd()},
  nodePaths:[resolve('tools/build/node_modules')],bundle:true,globalName:'cast',write:false,
  define:{'import.meta.url':'"http://localhost/src/core/asset-url.js"'}
});
const browser=await require('puppeteer-core').launch({executablePath:process.env.PD_CHROME,headless:true,
  args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try{
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await page.addScriptTag({content:outputFiles[0].text});
  const result=await page.evaluate(async()=>{
    const {T,createCrowd3D,lookIndex,wardrobeCode}=cast;
    const special=[
      ['wanderer','Dario Cascio · Lino'],['wanderer_tweed','Dario Cascio · Tweed'],
      ['founder','Palermo Anima Folk'],['mr_prince','Mr Prince'],
      ['shaka_jahmento','Jahmento'],['shaka_br1','Br1'],['shaka_lorre','Davide Lorrè'],['shaka_marcolizzo','Marcolizzo']
    ];
    const street='ragazzo2 signora coppola2 teen2 kid ragazzo tourist nonna2 tuta nightgirl'.split(' ');
    const civilians=Array.from({length:30},(_,i)=>[street[(i*7+Math.floor(i/10)*4)%10]]);
    const renderer=new T.WebGLRenderer({alpha:true,antialias:true}),scene=new T.Scene();
    const cam=new T.OrthographicCamera(0,16,9,0,.1,30);
    cam.position.z=6;
    const canvas=document.createElement('canvas'),g=canvas.getContext('2d'),unit=120;
    canvas.width=16*unit;canvas.height=9*unit;
    renderer.setSize(canvas.width,canvas.height);
    const crowd=createCrowd3D(scene,civilians.length);
    while(!crowd.ready) {
      if(crowd.debug().failed) throw Error('Crowd bake failed');
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    // Dario's book uses the last twelve populated triangles in his near mesh.
    // It follows the hand while filming and must vanish on the passenger trip.
    const {uCorners,uFrames}=scene.getObjectByName('Original street crowd').material.uniforms;
    const corners=uCorners.value.image, poses=uFrames.value.image;
    const float=T.DataUtils.fromHalfFloat;
    for(const id of ['wanderer','wanderer_tweed']){
      const row=lookIndex(id,0);
      let end=cast.CORNERS;
      const pointAt=i=>float(corners.data[4*(row*corners.width+i)+3]);
      while(end && !pointAt(end-1))end--;
      const points=new Set(Array.from({length:36},(_,i)=>pointAt(end-1-i)));
      if(points.size!==8)throw Error('Missing book corners '+id);
      for(const [name,{base,steps}] of Object.entries(cast.frames)){
        for(let step=0;step<=steps;step++){
          const offset=(row*cast.STRIDE+base+step)*poses.width;
          const heights=[...points].map(p=>float(poses.data[4*(offset+p)+1]));
          const low=Math.min(...heights),high=Math.max(...heights);
          if(name==='idle' ? !(low>.82 && high<1.35 && high-low>.26) : low!==0 || high!==0)
            throw Error('Book outside hand or visible while moving '+[id,name,step,low,high]);
        }
      }
    }
    function draw(list,cols,named) {
      const w=16/cols,h=9*cols/list.length,size=named?1.86:1.33;
      const colours=new Set();
      crowd.begin(0,cam);
      g.fillStyle='#f3ede4';g.fillRect(0,0,canvas.width,canvas.height);
      for(const [i,[id,name]] of list.entries()) {
        const x=(i%cols+.5)*w,y=9-(Math.floor(i/cols)+1)*h+(named?.8:.29);
        const key=109737+937*i,row=lookIndex(id,key),code=wardrobeCode(row,key);
        if(named && (code!==row || lookIndex(id,key+1)!==row)) throw Error('Unstable costume '+id);
        colours.add(code);
        crowd.add(x,y,0,[.24,-.14,.09,-.23][i%4],size,id,'idle',i*.317,1,0,key);
        g.fillStyle='#37203428';g.beginPath();g.ellipse(x*unit,(9-y)*unit,.3*unit*size,.05*unit*size,0,0,2*Math.PI);g.fill();
        if(name){
          g.fillStyle='#271724';g.textAlign='center';g.font='bold 32px Arial';
          g.fillText(name,x*unit,(9-y+.55)*unit);
        }
      }
      crowd.end();
      renderer.render(scene,cam);
      const {calls,triangles}=renderer.info.render;
      if(renderer.getContext().getError() || calls!==1 || crowd.debug().near!==list.length || triangles>512*list.length)
        throw Error('Batch budget '+JSON.stringify({calls,triangles,count:crowd.debug().near}));
      g.drawImage(renderer.domElement,0,0);
      return {calls,triangles,unique:colours.size,jpeg:canvas.toDataURL('image/jpeg',.94).split(',')[1]};
    }
    const frames={special:draw(special,4,true),civilians:draw(civilians,10,false)};
    crowd.dispose();renderer.dispose();
    return frames;
  });
  assert.deepEqual(errors,[]);
  assert.equal(result.special.unique,8);
  assert.ok(result.civilians.unique>=24);
  mkdirSync(out,{recursive:true});
  for(const [id,{jpeg,...counts}] of Object.entries(result)) {
    writeFileSync(resolve(out,id+'.jpg'),Buffer.from(jpeg,'base64'));
    console.log(id,counts);
  }
}finally{await browser.close();}
