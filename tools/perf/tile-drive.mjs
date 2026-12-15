// Short street samples for tiles without hand-authored benchmarks.
// Select one continuous mapped way. Don't invent a junction or cross a
// pedestrian street to extend a sample. Survey candidates aren't test results.
const exclude = new Set(['cycleway','footway','path','pedestrian','pier','track']);
// The outer tiles contain roads beyond the playable rectangle. Clip
// each continuous run before scoring. Do not join across an excursion.
function* runs(p, [x0,z0,x1,z1]) {
  let run=[];
  for(let i=2;i<p.length;i+=2) {
    const x=p[i-2], z=p[i-1], dx=p[i]-x, dz=p[i+1]-z;
    let lo=0,hi=1;
    for(const [dist,rate] of [[x-x0,dx],[z-z0,dz],[x1-x,-dx],[z1-z,-dz]]) {
      if(rate>0)lo=Math.max(lo,-dist/rate);
      else if(rate<0)hi=Math.min(hi,-dist/rate);
      else if(dist<0)hi=-1;
    }
    if(lo>=hi){
      if(run.length)yield run;
      run=[];
      continue;
    }
    if(!run.length)run.push(lo?x+dx*lo:x,lo?z+dz*lo:z);
    if(hi<1){
      run.push(x+dx*hi,z+dz*hi);
      yield run;
      run=[];
    }else run.push(p[i],p[i+1]);
  }
  if(run.length)yield run;
}

export function tileDrive(tile, bounds) {
  let best = null, high = -1;
  for (const r of tile.roads) {
    if (r.tn || r.br || exclude.has(r.k) || r.w < 4.8) continue;
    for(const p of bounds ? runs(r.p,bounds) : [r.p]) {
      const line = [];
      let length = 0;
      for (let j = 0; j < p.length; j += 2) {
        const i = r.o === -1 ? p.length - 2 - j : j;
        if (line.length) {
          const d = Math.hypot(p[i]-line.at(-2), p[i+1]-line.at(-1));
          if (d < .25) continue;
          length += d;
        }
        line.push(p[i], p[i+1]);
      }
      if (length < 55) continue;
      // Prefer named, wide routes. Start well inside a way so a tile seam
      // doesn't place the camera in a bend on the neighbouring tile.
      const score = Math.min(length, 300) * Math.min(r.w, 10) * (r.n ? 2 : 1);
      if (score <= high) continue;
      let skip = Math.min(50, length*.2);
      while (line.length >= 4) {
        const d = Math.hypot(line[2]-line[0], line[3]-line[1]);
        if (d < skip+1) { line.splice(0,2); skip = Math.max(0,skip-d); continue; }
        line[0] += (line[2]-line[0])*skip/d;
        line[1] += (line[3]-line[1])*skip/d;
        break;
      }
      best = { name:r.n || r.k, line, v:10 };
      high = score;
    }
  }
  return best;
}

// A benchmark can travel the requested distance after rolling downhill or
// being nudged off the intended road. Flag such frames for manual review.
// A line measures the route centre, not the paved width or collision mesh.
export function routeOffset(line,x,z) {
  let nearest=Infinity;
  for(let i=2;i<line.length;i+=2) {
    const a=line[i-2],b=line[i-1],dx=line[i]-a,dz=line[i+1]-b;
    const t=Math.min(1,Math.max(0,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)));
    nearest=Math.min(nearest,Math.hypot(x-a-t*dx,z-b-t*dz));
  }
  return Math.round(nearest*10)/10;
}

// A stationary sightline for short ways and tracks. Avoid looking across
// the playable boundary and keep the sample point inside its own tile.
export function tileLook(tile,bounds,id) {
  const [x,z]=id.split('_').map(n=>500*Number(n));
  const clip=[Math.max(bounds[0],x+1),Math.max(bounds[1],z+1),
    Math.min(bounds[2],x+499),Math.min(bounds[3],z+499)];
  let best=null,high=0;
  for(const r of tile.roads){
    if(r.tn||r.br)continue;
    for(const p of runs(r.p,clip)){
      for(let i=2;i<p.length;i+=2){
        const a=p[i-2],b=p[i-1],dx=p[i]-a,dz=p[i+1]-b;
        const len=Math.hypot(dx,dz);
        const score=Math.min(80,len)*(r.n?2:1)*Math.min(6,r.w||2);
        if(len<.5||score<=high)continue;
        const reverse=r.o===-1,t=reverse ? .65 : .35;
        best={name:r.n||r.k,line:[a+t*dx,b+t*dz,reverse?a:p[i],reverse?b:p[i+1]],stationary:true};
        high=score;
      }
    }
  }
  return best;
}
