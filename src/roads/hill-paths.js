// One worn footpath on bare hills, not two wheel ruts. Work in cell units
// so x, z and x+z at integer values are exactly the terrain triangle edges.
// Split only at crossed edges. A long straight on flat ground needs no
// fixed-distance resampling. Each point carries its texture coordinates.
function cut(poly,axis,k,out){
  let a=poly[poly.length-1], da=(axis===2?a[0]+a[1]:a[axis])-k;
  const lo=[],hi=[];
  for(const b of poly){
    const db=(axis===2?b[0]+b[1]:b[axis])-k;
    if(da*db<0){
      const t=da/(da-db);
      const c=[k,k,a[2]+(b[2]-a[2])*t,a[3]+(b[3]-a[3])*t];
      if(axis!==0)c[0]=a[0]+(b[0]-a[0])*t;
      if(axis===0)c[1]=a[1]+(b[1]-a[1])*t;
      if(axis===2)c[1]=k-c[0];
      lo.push(c);hi.push(c);
    }
    if(db<=0)lo.push(b);
    if(db>=0)hi.push(b);
    a=b;da=db;
  }
  if(lo.length>=3)out.push(lo);
  return hi;
}

function split(poly,axis,out){
  let l=Infinity,h=-Infinity;
  for(const a of poly){
    const v=axis===2?a[0]+a[1]:a[axis];
    l=Math.min(l,v); h=Math.max(h,v);
  }
  for(let k=Math.floor(l)+1;k<h;k++)poly=cut(poly,axis,k,out);
  if(poly.length>=3)out.push(poly);
}

// Cache per loaded tile. Far crowns, near trunks and the earth mesh
// must use the same set of mapped footpaths. Never cover urban paving.
const cache=new WeakMap();
export function hillPaths(data){
  const s=data?.streets;
  if(!s||data.quays||data.structs?.length||s.asphalt?.length||
      s.paving?.length||s.raised?.length||s.green?.length||
      s.water?.length||s.sand?.length)return null;
  if(cache.has(data))return cache.get(data);
  const paths=data.roads?.filter(r=>r.k==='path'&&!r.tn&&!r.br);
  if(!paths?.length){cache.set(data,null);return null;}
  // Isolated huts shouldn't suppress every trail on a 500 m hillside.
  // Skip ways whose segments approach a building footprint.
  for(const {p} of data.buildings||[]){
    let l=Infinity,h=-Infinity,t=Infinity,b=-Infinity;
    for(let i=0;i<p.length;i+=2){
      l=Math.min(l,p[i]-2); h=Math.max(h,p[i]+2);
      t=Math.min(t,p[i+1]-2); b=Math.max(b,p[i+1]+2);
    }
    for(let j=paths.length-1;j>=0;j--){
      const q=paths[j].p;
      for(let i=2;i<q.length;i+=2){
        if(Math.min(q[i-2],q[i])>h||Math.max(q[i-2],q[i])<l||
           Math.min(q[i-1],q[i+1])>b||Math.max(q[i-1],q[i+1])<t)continue;
        paths.splice(j,1);break;
      }
    }
    if(!paths.length)break;
  }
  cache.set(data,paths);
  return paths;
}

export function* appendHillPaths(roads,pos,x0,z0,o,sliceOver){
  const n=Math.sqrt(pos.length/3+4)-2, m=n-1, step=500/m;
  if(!Number.isInteger(n)||m<=0)return;
  function emit(poly){
    // Split faces share point objects. Cache the emitted index directly
    // on those points instead of welding coordinates with a tolerance.
    for(const point of poly){
      if(point.length===5)continue;
      point.push(o.P.length/3);
      const [x,z,u,v]=point;
      const i=Math.min(m-1,Math.floor(x)),j=Math.min(m-1,Math.floor(z));
      const a=x-i,b=z-j,k=3*(j*n+i)+1;
      const y=a+b<=1 ? pos[k]*(1-a-b)+pos[k+3]*a+pos[k+3*n]*b :
        pos[k+3*n+3]*(a+b-1)+pos[k+3]*(1-b)+pos[k+3*n]*(1-a);
      o.P.push(x0+x*step,y+.028,z0+z*step);
      o.UV.push(.10+.39*u,v);
      o.Cc.push(.94,.85,.72);
    }
    for(let i=1;i<poly.length-1;i++){
      const a=poly[0],b=poly[i],c=poly[i+1];
      const area=(b[1]-a[1])*(c[0]-a[0])-(b[0]-a[0])*(c[1]-a[1]);
      if(Math.abs(area)>1e-9)o.I.push(a[4],area>0?b[4]:c[4],area>0?c[4]:b[4]);
    }
  }
  const clamp=x=>Math.max(0,Math.min(x,m));
  for(const {p} of roads){
    let prev=null,arc=0;
    for(let i=0;i<p.length;i+=2){
      const a=Math.max(0,i-2),b=Math.min(p.length-2,i+2);
      const dx=p[b]-p[a],dz=p[b+1]-p[a+1],len=Math.hypot(dx,dz);
      if(!len)continue;
      if(i)arc+=Math.hypot(p[i]-p[i-2],p[i+1]-p[i-1]);
      const w=(.69+.07*Math.sin(p[i]*.32+p[i+1]*.18))/len;
      const next=[-1,1].map(s=>[clamp((p[i]+s*dz*w-x0)/step),
        clamp((p[i+1]-s*dx*w-z0)/step),(1+s)/2,arc/6]);
      if(prev){
        const xs=[],cells=[],faces=[];
        split([prev[0],prev[1],next[1],next[0]],0,xs);
        for(const q of xs)split(q,1,cells);
        for(const q of cells)split(q,2,faces);
        for(const q of faces)emit(q);
        if(sliceOver())yield;
      }
      prev=next;
    }
  }
}
