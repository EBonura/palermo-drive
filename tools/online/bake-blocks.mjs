// Relay-only visibility hints. No geometry downloads or scene queries on phones.
// 4 m samples of tall, ordinary buildings on Palermo's low plain. Unknown is open.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
const chunks=new Map(), index=Buffer.alloc(256*256*2);
const world=new URL('../../world/tiles/',import.meta.url);
function mark(x,z){
  const k=(x>>5)+128+((z>>5)+128)*256;
  let tile=chunks.get(k);
  if(!tile)chunks.set(k,tile=Buffer.alloc(128));
  const i=(x&31)+32*(z&31);
  tile[i>>3]|=1<<(i&7);
}
for(const name of readdirSync(world).filter(n=>n.endsWith('.json')).sort()){
  for(const {p,h,g,parts,holes,t} of JSON.parse(readFileSync(new URL(name,world))).buildings||[]){
    if(!(h>=15 && g>=0 && g<=38) || parts || holes || t || !p?.length)continue;
    const zs=p.filter((_,i)=>i%2);
    for(let z=Math.ceil((Math.min(...zs)-2)/4),max=Math.max(...zs);z*4+2<max;z++){
      const y=z*4+2,xs=[];
      for(let i=0,j=p.length-2;i<p.length;j=i,i+=2){
        if((p[i+1]>y)!==(p[j+1]>y))xs.push(p[i]+(p[j]-p[i])*(y-p[i+1])/(p[j+1]-p[i+1]));
      }
      xs.sort((a,b)=>a-b);
      for(let i=1;i<xs.length;i+=2)for(let x=Math.ceil((xs[i-1]-2)/4);x*4+2<xs[i];x++)mark(x,z);
    }
  }
}
let id=0;
for(const k of chunks.keys())index.writeUInt16LE(++id,k*2);
const data=Buffer.concat([index,...chunks.values()]);
writeFileSync(new URL('../../relay-worker/src/blocks.bin',import.meta.url),data);
console.log(chunks.size,'occupied tiles',data.length,'bytes');
