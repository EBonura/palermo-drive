// Turn the same vertex-coloured models as the loading screen into one small HUD
// atlas. Supersample with an orthographic depth buffer, no live 3D contexts.
import {createRequire} from 'node:module';
import fs from 'node:fs';
import {ITEMS} from '../../src/spisa/items.js';
const sharp = createRequire(new URL('../build/package.json',import.meta.url))('sharp');
const size=384, cell=96, parts=[];
let css='.spisa-art{background-size:600% 500%;background-repeat:no-repeat}\n';
for(const [i,{model,id}] of Object.values(ITEMS).entries()){
  const b=fs.readFileSync('assets/ui/loading/'+model+'.bin'),n=b.readUInt32LE(),p=[];
  const pixels=Buffer.alloc(size*size*4),depth=new Float32Array(size*size).fill(-Infinity);
  for(let j=0;j<n;j++){
    const x=b.readFloatLE(4+12*j),y=b.readFloatLE(8+12*j),z=b.readFloatLE(12+12*j);
    const yaw=-.45, pitch=.42, u=x*Math.cos(yaw)+z*Math.sin(yaw),w=z*Math.cos(yaw)-x*Math.sin(yaw);
    p.push([u,w*Math.sin(pitch)-y*Math.cos(pitch),w*Math.cos(pitch)+y*Math.sin(pitch)]);
  }
  const scale=size*.46/Math.max(...p.map(([x,y])=>Math.max(Math.abs(x),Math.abs(y))));
  for(const v of p)for(let k=0;k<2;k++)v[k]=size/2+v[k]*scale;
  for(let j=0;j<n;j+=3){
    const [[x,y,z],[X,Y,Z],[u,v,w]]=p.slice(j,j+3);
    const det=(X-x)*(v-y)-(Y-y)*(u-x);
    if(Math.abs(det)<1e-6)continue;
    for(let t=Math.floor(Math.min(y,Y,v));t<=Math.max(y,Y,v);t++)for(let s=Math.floor(Math.min(x,X,u));s<=Math.max(x,X,u);s++){
      const h=((s-x)*(v-y)-(t-y)*(u-x))/det,k=((X-x)*(t-y)-(Y-y)*(s-x))/det,a=1-h-k;
      if(Math.min(h,k,a)<0)continue;
      const d=a*z+h*Z+k*w,at=t*size+s;
      if(d<=depth[at])continue;
      depth[at]=d;
      for(let c=0;c<3;c++){
        const q=4+n*12+j*4+c;
        pixels[4*at+c]=Math.round(a*b[q]+h*b[q+4]+k*b[q+8]);
      }
      pixels[4*at+3]=255;
    }
  }
  const col=i%6,row=Math.floor(i/6);
  parts.push({input:await sharp(pixels,{raw:{width:size,height:size,channels:4}}).resize(cell).png().toBuffer(),left:col*cell,top:row*cell});
  css+='.spisa-art[data-item="'+id+'"]{background-position:'+col*20+'% '+row*25+'%}\n';
}
await sharp({create:{width:cell*6,height:cell*5,channels:4,background:'#0000'}}).composite(parts).webp({quality:92}).toFile('assets/ui/spisa.webp');
fs.writeFileSync('src/spisa/art.css',css);
