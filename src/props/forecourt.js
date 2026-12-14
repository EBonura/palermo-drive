// A single shared 512x256 sheet, generated only when a forecourt streams in.
// Upper half: display faces and luminous fittings. Lower half: unlit cladding.
import * as THREE from 'three';
import { freeCanvas } from '../core/core.js';


export const panels = {
  pump:[6,6,48,116], rates:[70,6,144,116], window:[226,6,188,116],
  door:[426,6,50,116], light:[488,6,18,116],
  pillar:[6,134,36,116], ceiling:[54,134,236,116], roof:[302,134,96,116], self:[410,134,96,76]
};
export function paintStation(c) {
  const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
  const text=(x,y,size,s,color)=>{
    c.fillStyle=color;c.font='bold '+size+'px monospace';c.fillText(s,x,y);
  };
  rect(0,0,512,256,'#9ea59f');
  for(const [name,[x,y,w,h]] of Object.entries(panels)){
    c.save(); c.translate(x,y);
    rect(-4,-4,w+8,h+8,'#394245');
    if(name==='self'){
      rect(-4,-4,w+8,h+8,'#ffffff');
      rect(4,4,88,68,'#182332');
      text(14,33,28,'SELF','#ffffff');text(20,62,26,'24H','#ffcc55');
    } else if(name==='pump'){
      rect(2,3,44,107,'#d1d5cd'); rect(4,5,40,30,'#232c2f');
      rect(8,10,32,16,'#b7d7ba'); text(11,22,9,'00.00','#19292b');
      rect(4,38,40,4,'#faba28');rect(5,47,38,57,'#667275');
      for(const i of [0,1]){
        const u=i*21;
        rect(u+7,49,13,33,'#212127');
        c.strokeStyle='#16191a'; c.lineWidth=3;
        c.beginPath();c.moveTo(9+u,68);c.bezierCurveTo(2+u,114,23+u,113,16+u,64);c.stroke();
        rect(10+u,54,7,17,i?'#e69a27':'#30a96b');rect(11+u,50,4,6,'#bdc5be');
      }
    } else if(name==='rates'){
      rect(0,0,w,h,'#c4c6c0');
      for(const i of [0,1]){
        const v=i*55;
        rect(5,v+6,134,49,'#171b20');rect(8,v+10,6,41,i?'#ffa532':'#30cc73');
        text(20,v+22,13,i?'GASOLIO':'BENZINA','#f2eee6');
        text(34,v+50,31,i?'1.799':'1.899','#ffb643');
      }
    } else if(name==='window'||name==='door'){
      const grad=c.createLinearGradient(0,0,0,h);
      grad.addColorStop(0,'#97b4c5');grad.addColorStop(.55,'#485f6a');grad.addColorStop(1,'#182632');
      rect(3,4,w-6,h-10,grad);
      rect(4,9,w-8,4,'#fff5cb');rect(4,17,w-8,9,'#5b7481');
      for(let j=0;j<3;j++){
        for(let i=7;i<w-9;i+=8) rect(i,56+j*18+(i%3),5,11,['#998264','#abaca4','#6b818d','#9c5746','#d6bc74'][((i+j)%5)]);
        rect(4,69+j*18,w-8,4,'#1f2a32');
      }
      for(let i=0;i<w;i+=47){
        rect(i,0,4,h,'#21282c');rect(i+4,6,2,h-10,'#9ea39e');
        c.fillStyle='#dfeef325'; c.beginPath();c.moveTo(i+6,12);c.lineTo(i+40,12);c.lineTo(i+6,101);c.fill();
      }
      if(name==='door')rect(35,42,4,32,'#f9e1c1');
    } else if(name==='pillar'){
      rect(0,0,w,h,'#fafafa');rect(0,0,w,7,'#bdc0ba');rect(0,96,w,20,'#4a5151');
      rect(0,91,w,4,'#eeb232');rect(1,0,2,h,'#929590');rect(w-4,0,3,h,'#90938e');
    } else if(name==='light'){
      rect(1,3,w-2,h-6,'#fff7d4');
    } else {
      rect(-4,-4,w+8,h+8,'#eceeea');
      for(let i=0;i<w;i+=name==='roof'?7:14){
        rect(i,0,2,h,'#adb1ae');rect(i+2,0,1,h,'#ffffff');
      }
      for(let i=0;i<h;i+=38) rect(0,i,w,1,'#9da4a6');
    }
    c.restore();
  }
}

let material;
export function stationMaterial(win){
  if(material)return material;
  const canvas=document.createElement('canvas');canvas.width=512;canvas.height=256;
  paintStation(canvas.getContext('2d'));
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  freeCanvas(map,paintStation);
  material=new THREE.MeshStandardMaterial({map,vertexColors:true,roughness:.85});
  material.onBeforeCompile=sh=>{
    sh.uniforms.uWin=win;
    sh.fragmentShader=sh.fragmentShader
      .replace('#include <common>','#include <common>\nuniform float uWin;')
      .replace('#include <map_fragment>',`vec4 finish = texture2D(map, max(vMapUv,0.0));
        if(vMapUv.x >= 0.0) diffuseColor.rgb *= finish.rgb;`)
      .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
        if(vMapUv.y > 0.5 || vMapUv.x > 0.79) totalEmissiveRadiance += diffuseColor.rgb * smoothstep(0.0,0.08,uWin)
          * (vMapUv.x > 0.945 ? 1.55 : (vMapUv.x < 0.12 ? 0.18 : 0.55));`);
  };
  material.customProgramCacheKey=()=> 'station-panels';
  return material;
}
