// Four separating axes of two oriented vehicle bodies. Return how much the
// follower must give up *along its lane* to clear contact, never a side shove.
export function clearance(a,b,dx=b.x-a.x,dz=b.z-a.z) {
  const ax=Math.sin(a.h), az=Math.cos(a.h), bx=Math.sin(b.h), bz=Math.cos(b.h);
  const dot=ax*bx+az*bz, cross=ax*bz-az*bx, c=Math.abs(dot), s=Math.abs(cross);
  const al=a.ty.L*.5, aw=a.ty.W*.5, bl=b.ty.L*.5, bw=b.ty.W*.5;
  if (Math.abs(dx*az-dz*ax)>=aw+c*bw+s*bl+.025) return 0;
  const front=dx*ax+dz*az, length=al+c*bl+s*bw+.08;
  if (Math.abs(front)>=length) return 0;
  const along=dx*bx+dz*bz, across=dx*bz-dz*bx;
  const end=bl+c*al+s*aw+.08, side=bw+c*aw+s*al+.025;
  if (Math.abs(along)>=end || Math.abs(across)>=side) return 0;
  let back=length-front;
  if(c>.001) back=Math.min(back,(end-Math.sign(dot)*along)/c);
  if(s>.001) back=Math.min(back,(side-Math.sign(cross)*across)/s);
  return back;
}

const fixed=v=>v.driverOut||v.pinT>0||v.stranded||v.down||v.grinder||v.vendorId!==undefined||v.hold2||v.dwell>0;

export function bodySolver(height,rewind,blocked) {
  // Reuse one sorted sweep. The extra work is bounded even for a jam.
  const near=[], allowance=[];
  return function separate(vehicles,x,z,dt=1/60) {
    const step=Math.min(.1,Math.max(0,dt));
    let n=0, maxR=0;
    for(const v of vehicles) {
      if(v.dead||v.fly||v.hide||Math.abs(v.x-x)>110||Math.abs(v.z-z)>110)continue;
      allowance[n]=-1;
      near[n++]=v;
      maxR=Math.max(maxR,v.ty.halfDiagonal||.5*(v.ty.L+v.ty.W));
    }
    near.length=n;
    for(let pass=0;pass<5;pass++) {
      let changed=false;
      // A short, nearly sorted list after the first pass. Keep each
      // remaining travel allowance beside its body. No per-tick sort
      // scratch arrays or contact map entries in the physics loop.
      for(let i=1;i<n;i++) {
        const v=near[i], left=allowance[i];
        let j=i;
        while(j>0) {
          const u=near[j-1];
          if(u.x<v.x || (u.x===v.x && u.id<=v.id))break;
          near[j]=u; allowance[j]=allowance[j-1]; j--;
        }
        near[j]=v; allowance[j]=left;
      }
      for(let i=0;i<n;i++) {
        const a=near[i], ar=a.ty.halfDiagonal||.5*(a.ty.L+a.ty.W);
        for(let j=i+1;j<n;j++) {
          const b=near[j],dx=b.x-a.x,dz=b.z-a.z;
          if(dx>ar+maxR+.2)break;
          const r=ar+(b.ty.halfDiagonal||.5*(b.ty.L+b.ty.W))+.2;
          if(dx*dx+dz*dz>r*r)continue;
          const da=clearance(a,b,dx,dz);
          if(!da || Math.abs(height(a)-height(b))>2.5)continue;
          const db=clearance(b,a,-dx,-dz);
          // Give priority to the body already through the crossing. Match
          // ties by vehicle identity, independent of pool insertion order.
          const first=fixed(b)||(!fixed(a)&&(da<db || (da===db && a.id>b.id)));
          const v=first?a:b, d=first?da:db;
          // A stationary car behind us mustn't drag us all the way back
          // through its body. The car ahead can simply move away.
          if (d>Math.min(da,db)+.15 && Math.cos(a.h-b.h)>.5) continue;
          if(fixed(v)||d<=0)continue;
          // Across all passes, undo at most this tick's travel plus a
          // gentle recovery for an existing overlap, even on slow devices.
          const slot=first?i:j;
          const left=allowance[slot]>=0 ? allowance[slot] : Math.max(0,v.v)*Math.max(step,1/30)+step*2.4;
          if (!(left>0)) continue;
          const metres=Math.min(left,d+.01);
          const x=v.x-Math.sin(v.h)*metres,z=v.z-Math.cos(v.h)*metres;
          if (blocked?.(v,x,z)) continue;
          if(v.street) {
            if(!rewind(v,metres))continue;
          } else {
            v.x=x;v.z=z;
            const e=v.route?.[0];
            v.t-=e ? metres*(Math.sin(v.h)*e.dx+Math.cos(v.h)*e.dz) : metres;
            v.v=v.rv=v.ex=v.ez=v.acc=0;
            v.parkingGap=0;
          }
          allowance[slot]=left-metres;
          changed=true;
        }
      }
      if(!changed)break;
    }
  };
}
