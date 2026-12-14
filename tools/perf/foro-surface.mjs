// Sample actual uploaded triangles on the two streamed tiles. Called by
// foro-posts with ?keepgeo, so this runs in the page after timing ends.
export function surfaceSurvey(fib) {
  const grid=new Map(),samples=[];
  for(let i=0;i<fib.length-2;i+=2) {
    const dx=fib[i+2]-fib[i], dz=fib[i+3]-fib[i+1], len=Math.hypot(dx,dz);
    if (len>2 || i===748 || i===752 || i===754 || i>=874) continue;
    for(const d of [-2.2,-1.45,-.5,0,.14]) {
      const x=fib[i]+dx*.5-d*dz/len, z=fib[i+1]+dz*.5+d*dx/len;
      const s={x,z,i,d,top:-Infinity,ground:-Infinity,road:false};
      const key=Math.floor(z/5);
      if(!grid.has(key))grid.set(key,[]);
      grid.get(key).push(s);
      samples.push(s);
    }
  }
  let parts=0,triangles=0;
  game.scene.traverse(o=>{
    if(!o.name.startsWith('street_')||!o.geometry)return;
    const path=o.name==='street_foro',g=o.geometry,p=g.attributes.position,idx=g.index?.array;
    if(path){ parts++; triangles+=(g.index||p).count/3; }
    for(let j=0;j<(g.index||p).count;j+=3){
      const a=idx?idx[j]:j,b=idx?idx[j+1]:j+1,c=idx?idx[j+2]:j+2;
      const x=p.getX(a),z=p.getZ(a);
      if(x<840||x>1320||z>45||z< -535)continue;
      const u=p.getX(b)-x,v=p.getZ(b)-z,w=p.getX(c)-x,t=p.getZ(c)-z,det=u*t-w*v;
      if(Math.abs(det)<1e-8)continue;
      const lo=Math.floor(Math.min(z,z+v,z+t)/5), hi=Math.floor(Math.max(z,z+v,z+t)/5);
      for(let cell=lo;cell<=hi;cell++){
        const row=grid.get(cell);
        if(!row)continue;
        for(const s of row){
          const l=((s.x-x)*t-(s.z-z)*w)/det,m=((s.z-z)*u-(s.x-x)*v)/det;
          if(l<0||m<0||l+m>1)continue;
          const height=(1-l-m)*p.getY(a)+l*p.getY(b)+m*p.getY(c);
          if(path)s.top=Math.max(s.top,height);
          else s.ground=Math.max(s.ground,height);
          if(o.name==='street_asphalt')s.road=true;
        }
      }
    }
  });
  const centre=samples.filter(s=>s.d===-1.45);
  const offRoad=centre.filter(s=>game.world.surfaceAt(s.x,s.z,0)!==0);
  const below=centre.filter(s=>!game.world.raised(s.x,s.z));
  const misses=samples.filter(s=>!Number.isFinite(s.top)||s.ground>=s.top||s.road);
  return {parts,triangles,offRoad:offRoad.map(s=>s.i),below:below.map(s=>s.i),samples:samples.length,misses:misses.length,first:misses.slice(0,5)};
}
