// The way past the parked cars, as part of the timetable. Every shared trip has one line past the cars that stand along its road: it is worked out from
// the road and the cars alone, so every phone draws the same one and a car on it needs no history, no steering and no braking for them. (Steering round
// them on sight depended on where a car was when it first saw one: a car that came round a bend too close to the next one stopped for ever, and in a minute or two
// the whole square stood behind it.) What moves or can be anywhere (players, their vehicles, a car that was pushed) is still for parking-avoidance.js.
import { sharedLaneOffset } from './vendor-lanes.js';

const STEP=1, SIDE=.25, REACH=11, OVER=24;   // metres: along the road, across it; offsets of -2.75 to 2.75; how far into the next fragment it looks
const N=2*REACH+1;
// Two-wheelers, cars, vans and coaches: one line for each, for the largest of the kind.
const SIZES=[[2.3,.9],[4.6,1.85],[5.6,2.1],[12,2.55]].map(([L,W])=>({L,W}));
export const sizeOf=ty=>{for(let i=0;i<3;i++)if(ty.L<=SIZES[i].L && ty.W<=SIZES[i].W)return i;return 3;};

function measure(p){
  if(p.dist)return;
  const d=p.dist=new Float64Array(p.legs.length+1);
  for(let i=0;i<p.legs.length;i++)d[i+1]=d[i]+p.legs[i].e.len;
}
function locate(p,s){   // the fragment, the leg and the time of a point s metres from the start of p (or before it, or past its end)
  measure(p);
  let end=p.dist[p.legs.length];
  if(s<0 && p.prev){p=p.prev;measure(p);end=p.dist[p.legs.length];s+=end;}
  else if(s>end && p.next){s-=end;p=p.next;measure(p);end=p.dist[p.legs.length];}
  if(s<0 || s>end)return null;
  let i=0;
  while(i<p.legs.length-1 && s>=p.dist[i+1])i++;
  const l=p.legs[i],u=Math.min(l.e.len*.9999,s-p.dist[i])/l.e.len*l.ms;
  return {p,i,t:l.start+u+(l.stop && u>=l.stop ? 7000 : 0)};
}

export function passingLines(G,pose,near,pending=()=>false){
  const cars=[],at={},stats={built:0,ms:0,tight:0,worst:0};
  function build(p,size){
    const t0=performance.now(), total=p.dist[p.legs.length], n=Math.ceil(total+2*OVER)+1;
    const half=size.L*.5,side=size.W*.5;
    const cost=new Float32Array(n*N);
    let any=false;
    const poses=new Array(n);
    const sample=k=>{
      if(poses[k]!==undefined)return poses[k];
      const w=locate(p,k*STEP-OVER);
      if(!w)return poses[k]=null;
      pose(G,w.p,w.t,at);
      return poses[k]={x:at.x,z:at.z,dx:at.dx,dz:at.dz,e:at.e};
    };
    // Look for the cars edge by edge, then only at the metres of the road beside each one.
    const legs=[];
    for(let i=0;i<p.legs.length;i++)legs.push([p.legs[i].e,p.dist[i]]);
    for(let q=p.prev,s=0,i=q?q.legs.length-1:-1;i>=0 && s>-OVER;i--){s-=q.legs[i].e.len;legs.push([q.legs[i].e,s]);}
    for(let q=p.next,s=total,i=0;q && i<q.legs.length && s<total+OVER;i++){legs.push([q.legs[i].e,s]);s+=q.legs[i].e.len;}
    const done=new Map();
    for(const [e,s] of legs){
      if(e.br || e.dead)continue;
      const mx=G.NX[e.a]+e.dx*e.len*.5,mz=G.NZ[e.a]+e.dz*e.len*.5;
      const count=near(mx,mz,e.len*.5+half+6,cars);
      for(let c=0;c<count;c++){
        const o=cars[c],x=o.x0??o.x,z=o.z0??o.z,rot=o.rot0??o.rot;
        const rx=x-G.NX[e.a],rz=z-G.NZ[e.a],along=rx*e.dx+rz*e.dz,span=half+o.sp.L*.5+o.sp.W*.5+1;
        if(along<-span || along>e.len+span || Math.abs(rx*e.dz-rz*e.dx)>e.w*.5+span)continue;
        const sx=Math.sin(rot),sz=Math.cos(rot),l=o.sp.L*.5,w=o.sp.W*.5;
        let marks=done.get(o);
        if(!marks)done.set(o,marks=new Set());
        for(let k=Math.max(0,Math.floor(s+along-span+OVER)),end=Math.min(n-1,Math.ceil(s+along+span+OVER));k<=end;k++){
          if(marks.has(k))continue;
          marks.add(k);
          const r=sample(k);
          if(!r || r.e.br)continue;
          const dx=x-r.x,dz=z-r.z,fore=dx*r.dx+dz*r.dz,lat=dz*r.dx-dx*r.dz;
          const a=Math.abs(sx*r.dx+sz*r.dz),b=Math.abs(sz*r.dx-sx*r.dz);
          if(Math.abs(fore)>=half+l*a+w*b+.3)continue;
          const clear=l*b+w*a+side;
          if(Math.abs(lat)>=clear+.3+REACH*SIDE)continue;
          for(let j=0;j<N;j++){
            const into=clear+.3-Math.abs(lat-(j-REACH)*SIDE);   // 30 cm to spare is free, less is dear and touching is the dearest: a road with no way through is still passed
            if(into>0){cost[k*N+j]+=into<.25 ? into*8 : 4+into*60;any=true;}
          }
        }
      }
    }
    const line=new Float32Array(n);
    if(any){
      // The cheapest line along the road, a quarter of a metre aside for each metre on at the most.
      const from=new Int8Array(n*N);
      let row=new Float64Array(N),next=new Float64Array(N);
      for(let k=0;k<n;k++){
        const r=sample(k);
        let left=-Infinity,right=Infinity,middle=-Infinity;
        if(r){
          const e=r.e,lane=e.sharedOffset??sharedLaneOffset(e),room=Math.max(0,e.w*.5-side-.08);
          left=Math.min(0,-room-lane);right=Math.max(0,room-lane);
          if(!e.ow)middle=Math.min(0,side-lane);   // (past the middle of a two-way road)
        }
        for(let j=0;j<N;j++){
          const off=(j-REACH)*SIDE;
          let best=k?row[j]:0,step=0;
          if(k && j && row[j-1]+.35<best){best=row[j-1]+.35;step=-1;}
          if(k && j<N-1 && row[j+1]+.35<best){best=row[j+1]+.35;step=1;}
          from[k*N+j]=step;
          next[j]=best+cost[k*N+j]+Math.abs(off)*.12+(off<left?(left-off)*25:off>right?(off-right)*25:0)+(off<middle?(middle-off)*5:0);
        }
        [row,next]=[next,row];
      }
      let j=REACH;
      for(let i=0;i<N;i++)if(row[i]<row[j])j=i;
      const raw=new Float32Array(n);
      for(let k=n-1;k>=0;k--){raw[k]=(j-REACH)*SIDE;if(cost[k*N+j]>4)stats.tight++;j+=from[k*N+j];}
      for(let k=0;k<n;k++){   // round the steps off
        let sum=0,weight=0;
        for(let i=-3;i<=3;i++){const w=4-Math.abs(i);sum+=raw[Math.max(0,Math.min(n-1,k+i))]*w;weight+=w;}
        line[k]=sum/weight;
      }
    }
    stats.built++;
    const ms=performance.now()-t0;stats.ms+=ms;stats.worst=Math.max(stats.worst,ms);
    return line;
  }
  function lineOf(p,size){
    const lines=p.lines ||= [];
    let l=lines[size];
    // Built again once if the fragment before or after it had not come in yet.
    if(!l || (p.next && !l.next) || (p.prev && !l.prev)){
      measure(p);
      l=lines[size]=build(p,SIZES[size]);
      l.next=!!p.next;l.prev=!!p.prev;
    }
    return l;
  }
  // Metres to the side at s metres along p, and the slope of the line there.
  function along(p,s,ty,out){
    const line=lineOf(p,sizeOf(ty)),f=Math.max(1,Math.min(line.length-3,s+OVER)),k=Math.floor(f),u=f-k;
    const a=line[k-1],b=line[k],c=line[k+1],d=line[k+2];
    const m=(c-a)*.5,q=(d-b)*.5;   // (a smooth curve through the samples: the heading follows it)
    out.off=b+u*(m+u*(3*(c-b)-2*m-q+u*(2*(b-c)+m+q)));
    out.slope=m+u*(2*(3*(c-b)-2*m-q)+3*u*(2*(b-c)+m+q));
    return out;
  }
  // How far along p a car is at time t.
  function metres(p,t){measure(p);pose(G,p,t,at);return p.dist[at.leg]+at.t;}
  function ready(p){   // every car along it is known
    if(p.lines)return true;
    for(const {e} of p.legs)if(pending(G.NX[e.a],G.NZ[e.a]))return false;
    return true;
  }
  // The same for a pose of the lane.
  function here(p,pos,ty,out){measure(p);return along(p,p.dist[pos.leg]+pos.t,ty,out);}
  return {along,here,metres,ready,stats};
}
