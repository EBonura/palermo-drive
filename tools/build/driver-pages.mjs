// Group only the poses used by the compositor. Keep the original LPC
// layers and attribution for unbundled clients and cached versions.
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import sharp from 'sharp';
import {POSES} from '../../src/garage/driver-poses.js';

export async function driverPages(dir, hash) {
  const path=join(dir,'driver.json');
  const manifest=JSON.parse(await readFile(path,'utf8'));
  const groups=new Map();
  // PNG and WebP can round premultiplied translucent edges differently
  // in a browser. Preserve PNG for those layers (notably long hair).
  for(const [index,key] of manifest.files.entries()){
    const anim=key.split('/').at(-1), poses=POSES[anim];
    const {info,data}=await sharp(join(dir,key+'.png')).ensureAlpha().raw().toBuffer({resolveWithObject:true});
    if(info.channels!==4||info.width<64*(Math.max(...poses)+1)||info.height<192)throw Error('Incomplete layer '+key);
    let translucent=false;
    for(let i=3;i<data.length;i+=4)if(data[i]!==0 && data[i]!==255){translucent=true;break}
    const family=translucent?'alpha':/\/(male|male_elderly)\//.test(key)?'male':
      /\/(thin|female|female_elderly)\//.test(key)?'female':'shared';
    // Limit upfront cost for a single portrait. The walk and slap
    // pages already compress well across the entire hair collection.
    const shortPage=family==='shared' && poses.length===1 &&
      /^(beards|hair\/(balding|buzzcut|curly_short|flat_top_straight|parted3))\//.test(key);
    const id=anim+'-'+(shortPage?'short':family);
    if(!groups.has(id))groups.set(id,{anim,indices:[],layers:[],translucent});
    const group=groups.get(id);
    group.indices.push(index);
    group.layers.push({width:info.width,data});
  }
  manifest.pages=await Promise.all(Array.from(groups,async ([id,{anim,indices,layers,translucent}])=>{
    const poses=POSES[anim], rows=3;
    // Trim transparent margins as a group so that the same rectangle
    // restores every frame. No scaling, palette conversion or compositing.
    let left=64, top=64, right=0, bottom=0;
    for(const {data,width} of layers)for(const col of poses)for(let y=0;y<rows*64;y++){
      for(let x=0,i=4*(y*width+col*64)+3;x<64;x++,i+=4)if(data[i]){
        left=Math.min(left,x);right=Math.max(right,x+1);
        top=Math.min(top,y%64);bottom=Math.max(bottom,y%64+1);
      }
    }
    const w=right-left,h=bottom-top;
    if(w<=0||h<=0)throw Error('Empty pose group '+id);
    const width=w*layers.length,height=h*poses.length*rows;
    const pixels=Buffer.alloc(width*height*4);
    for(const [slot,layer] of layers.entries())for(const [frame,col] of poses.entries()){
      for(let row=0;row<rows;row++)for(let y=0;y<h;y++){
        const src=((row*64+top+y)*layer.width+col*64+left)*4;
        const dst=(((frame*rows+row)*h+y)*width+slot*w)*4;
        layer.data.copy(pixels,dst,src,src+w*4);
      }
    }
    const image=sharp(pixels,{raw:{width,height,channels:4}});
    const bytes=await (translucent ? image.png({compressionLevel:9}) :
      image.webp({lossless:true,exact:true,effort:5})).toBuffer();
    const file=id+'.'+hash(bytes)+(translucent?'.png':'.webp');
    await writeFile(join(dir,file),bytes);
    return {file,indices,left,top,w,h};
  }));
  await writeFile(path,JSON.stringify(manifest));
}
