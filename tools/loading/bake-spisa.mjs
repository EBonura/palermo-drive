// Turn the same vertex-coloured models as the loading screen into one small HUD
// atlas. Supersample with an orthographic depth buffer, no live 3D contexts.
import {createRequire} from 'node:module';
import fs from 'node:fs';
import {ITEMS} from '../../src/spisa/items.js';
const sharp = createRequire(new URL('../build/package.json',import.meta.url))('sharp');
const {data:sheet,info:{width}}=await sharp('assets/ui/loading/surfaces.webp').removeAlpha().raw().toBuffer({resolveWithObject:true});
const size=576, cell=192, parts=[];
let css='.spisa-art{background-size:600% 500%;background-repeat:no-repeat}\n';
for(const [i,{model,id}] of Object.values(ITEMS).entries()){
  const b=fs.readFileSync('assets/ui/loading/'+model+'.bin'),n=b.readUInt32LE(),p=[];
  const pixels=Buffer.alloc(size*size*4),depth=new Float32Array(size*size).fill(-Infinity);
  // Show the cross sections and keep bottles upright at small HUD sizes.
  const yaw=({abburru:-1.06,iris:-.05,pietro:-.21,cannualu:-.18,triplo:-.2})[id] ?? -.45;
  const pitch=({pizzetta:.85,sfinciuni:.68,pasta:.68,cafe:.57,abburru:.29,
    panelle:.24,mieusa:.24,triplo:.23,brioscia:.25,forst:.19,ceres:.19,
    azzusa:.19,vinu:.23,zibibbu:.2,autista:.22,killer:.36,pietro:.17})[id] ?? .42;
  for(let j=0;j<n;j++){
    const x=b.readInt16LE(4+6*j)/32767,y=b.readInt16LE(6+6*j)/32767,z=b.readInt16LE(8+6*j)/32767;
    const u=x*Math.cos(yaw)+z*Math.sin(yaw),w=z*Math.cos(yaw)-x*Math.sin(yaw);
    const code=b[4+n*6+j*4+3],tile=Math.floor(code/3),axis=code%3;
    p.push([u,w*Math.sin(pitch)-y*Math.cos(pitch),w*Math.cos(pitch)+y*Math.sin(pitch),
      width*(tile%4*64+32+(axis===2?z:x)*29)/256,width*(Math.floor(tile/4)*64+32+(axis===1?z:y)*29)/256]);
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
      const tx=Math.floor(a*p[j][3]+h*p[j+1][3]+k*p[j+2][3]);
      const ty=Math.floor(a*p[j][4]+h*p[j+1][4]+k*p[j+2][4]);
      for(let c=0;c<3;c++){
        const q=4+n*6+j*4+c;
        pixels[4*at+c]=Math.min(255,Math.round((a*b[q]+h*b[q+4]+k*b[q+8])*sheet[(ty*width+tx)*3+c]/160));
      }
      pixels[4*at+3]=255;
    }
  }
  // Bake contact shading into the sprite using nearby depth discontinuities.
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const at=y*size+x, z=depth[at];
    if(!Number.isFinite(z))continue;
    let shadow=0;
    for(const r of [4,10,20,34])for(const [dx,dy] of [[0,-1],[-1,0],[1,0],[0,1]]){
      const u=x+dx*r,v=y+dy*r;
      if(u<0||u>=size||v<0||v>=size)continue;
      const dz=(depth[v*size+u]-z)*scale;
      if(dz>r && dz<size*.42)shadow+=dy===-1?.065:.032;
    }
    for(let c=0;c<3;c++)pixels[4*at+c]*=1-shadow;
  }
  const col=i%6,row=Math.floor(i/6);
  parts.push({input:await sharp(pixels,{raw:{width:size,height:size,channels:4}}).resize(cell).sharpen({sigma:.55}).png().toBuffer(),left:col*cell,top:row*cell});
  css+='.spisa-art[data-item="'+id+'"]{background-position:'+col*20+'% '+row*25+'%}\n';
}
await sharp({create:{width:cell*6,height:cell*5,channels:4,background:'#0000'}}).composite(parts).webp({quality:92}).toFile('assets/ui/spisa.webp');
fs.writeFileSync('src/spisa/art.css',css);
