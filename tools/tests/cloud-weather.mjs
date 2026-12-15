// tools/release/withbrowser.sh node tools/tests/cloud-weather.mjs [/tmp/capture-prefix]
// Fixed weather and camera tracks. Compare the culler against exact uncropped
// cloud instances, including after the temporary camera rotation while drunk.
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import assert from 'node:assert/strict';
import {SKY_PAGES} from '../../src/render/sky-pages.js';
const require=createRequire(path.resolve('tools/build/package.json'));
const puppeteer=require('puppeteer-core');
const images=readdirSync('assets/textures/detail/sky').filter(f=>f.endsWith('.webp'));
assert.equal(images.length,SKY_PAGES.size);
assert.deepEqual(new Set(images.map(f=>{const [i,j]=f.slice(0,-5).split('_').map(Number);return i*100+j;})),SKY_PAGES);
const src=readFileSync('src/environment/daynight.js','utf8');
const skyPart=src.slice(src.indexOf('const DAY_SKY_H'),src.indexOf('// ------------------------------------------------',src.indexOf('function patchSky')));
const {outputFiles}=require('esbuild').buildSync({
  stdin:{contents:`import * as THREE from 'three'; import { Sky } from 'three/addons/objects/Sky.js';
    ${skyPart}
    export { THREE as T, Sky, patchSky }; export {createClouds} from './clouds.js'; export {createWeather} from './weather.js';`,resolveDir:path.resolve('src/environment')},
  nodePaths:[path.resolve('tools/build/node_modules')],bundle:true,format:'iife',globalName:'skyTest',write:false
});
const browser=await puppeteer.launch({executablePath:process.env.PD_CHROME,headless:true,args:['--mute-audio','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
try {
  const page=await browser.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await page.addScriptTag({path:'palermo-data.js'});
  await page.addScriptTag({content:outputFiles[0].text});
  const result=await page.evaluate(()=>{
    const {T,Sky,patchSky,createClouds,createWeather}=skyTest;
    const scene=new T.Scene(),renderer=new T.WebGLRenderer({antialias:false}),camera=new T.PerspectiveCamera(64,2,0.25,15000);
    const game={time:{night:0}},sun=new T.DirectionalLight(0xffe5b6,2.9),hemi=new T.HemisphereLight(0xbdd8ef,0xac9180,1.2);
    const SUN_DIR=new T.Vector3(.25,.8,-.3).normalize();
    scene.fog=new T.FogExp2(0x9dbad1,0.00009);
    renderer.setSize(640,320);renderer.toneMapping=T.ACESFilmicToneMapping;
    const sky=new Sky();sky.scale.setScalar(30000);
    patchSky(sky);scene.add(sky);
    const U=sky.material.uniforms;
    U.turbidity.value=1.4;U.rayleigh.value=3.2;U.mieCoefficient.value=.003;U.mieDirectionalG.value=.84;
    U.sunPosition.value.copy(SUN_DIR);U.uSunV.value.copy(SUN_DIR);
    U.uSkyH.value.set(0x475160);U.uSkyZ.value.set(0x1e213f);U.uDome.value.set(0xb37342);
    U.uMoonV.value.set(-.4,.4,.3).normalize();
    const wx=createWeather({scene,renderer,camera,game});
    const clouds=createClouds({scene,renderer,camera,game,sun,hemi,SUN_DIR,sky});
    const frames={};
    for(const [name,weather,y,pitch,aspect,wobble] of [
      ['street','cumulus',5,.2,2,false],['flight','overcast',650,-.13,2.2,true],
      ['portrait','cumulus',33,.55,.55,true],['shower','rain',25,.15,2,false],
      ['night','cumulus',130,.18,2,false],['dusk','clear',290,.3,2,false],
      ['tower','overcast',5,1.4,2,false],['clear','clear',400,-.1,2,true]
    ]){
      scene.background=new T.Color(weather==='rain'?0x83919b:0x8ec5f1);
      camera.position.set(-600,y,-2000);
      renderer.setSize(Math.round(320*aspect),320);
      camera.aspect=aspect;camera.fov=64;camera.updateProjectionMatrix();
      wx.set(weather);wx.update(1/60,13);
      const night=name==='night'?1:name==='dusk'?.6:0;
      U.uMix.value=night;U.uStars.value=night;U.uMoon.value=night;U.uSunVis.value=1-night;
      U.uWx.value.set(wx.WX.skyM,0,wx.WX.deck,100);U.uWxH.value.copy(wx.WX.skyH);U.uWxZ.value.copy(wx.WX.skyZ);
      game.time.night=night;sun.intensity=2.9*(1-night)+.3*night;hemi.intensity=1.2*(1-night)+.15*night;
      scene.fog.color.set(night===1?0x282848:0x9dbad1);
      clouds.setDrift(45);
      function pose(i){camera.rotation.set(pitch,i*Math.PI/36,0,'YXZ');}
      function capture(cull){
        clouds.setCull(cull);pose(12);clouds.update(0);
        if(wobble){
          camera.quaternion.multiply(new T.Quaternion().setFromEuler(new T.Euler(.025,.08,.19)));
          camera.fov*=1.04;camera.updateProjectionMatrix();
        }
        renderer.render(scene,camera);
        const png=renderer.domElement.toDataURL();
        camera.fov=64;camera.updateProjectionMatrix();
        return png;
      }
      const png=capture(true),expected=capture(false);
      if(png!==expected)throw Error('Clipped cloud at '+name);
      clouds.setCull(true);
      let puffs=0;
      for(let i=0;i<72;i++){pose(i);clouds.update(0);puffs+=clouds.stats.puffs;}
      const stride=clouds.mesh.geometry.attributes.iA.data.stride;
      if (stride!==9) throw Error('Expected 36 bytes per puff');
      const variants=clouds.mesh.geometry.attributes.iB;
      for(let i=0;i<clouds.mesh.geometry.instanceCount;i++) {
        const v=variants.getW(i);
        if(!Number.isInteger(v)||v<0||v>3)throw Error('Unexpected puff variant '+v);
      }
      frames[name]={png,puffs:puffs/72,bytes:puffs/72*stride*4,rain:wx.rain.geometry.instanceCount};
    }
    // Rain crosses its time wrap continuously and fades above the cloud base.
    wx.set('rain');camera.position.y=50;wx.update(0,13);
    const rain=wx.rain,wind=rain.material.uniforms.uWind.value,ad=rain.geometry.attributes.aD;
    const start=rain.material.uniforms.uT.value;
    wx.update(340,13);
    if(Math.abs(rain.material.uniforms.uT.value-start)>1e-5)throw Error('Rain clock wrap');
    function integer(n){if(Math.abs(n-Math.round(n))>1e-5)throw Error('Incomplete rain wrap');}
    integer(wind.x*340/34);integer(wind.y*340/34);
    for(let i=0;i<ad.count;i++)integer((7.5+2.5*ad.getW(i))*340/22);
    camera.position.y=600;wx.update(0,13);
    if(rain.visible || rain.geometry.instanceCount)throw Error('Rain above clouds');
    // Fly through the centre of a body puff. The first instance must
    // remain the unfaded veil even with the packed rotation attribute.
    wx.set('cumulus');wx.update(0,13);clouds.update(0);
    const c=clouds.clouds.find(c=>c.seen),p=c.puffs[0],scale=c.k*c.g;
    camera.position.set(c.x+p.x*scale,c.base+p.y*scale*(.8+.4*c.k),c.z+p.z*scale);
    clouds.update(.15);
    if(clouds.stats.inside<.4 || clouds.mesh.geometry.attributes.iB.getW(0)!==-1)throw Error('Missing cloud veil');
    renderer.render(scene,camera);
    if(renderer.getContext().getError()!==0)throw Error('WebGL error');
    return frames;
  });
  assert.deepEqual(errors,[]);
  for(const [key,{png,...stats}] of Object.entries(result)){
    console.log(key,stats);
    if(process.argv[2])writeFileSync(process.argv[2]+'-'+key+'.png',Buffer.from(png.split(',')[1],'base64'));
  }
}finally {await browser.close();}
