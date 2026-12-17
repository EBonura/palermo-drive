// Via Crispi at Piazza XIII Vittime. The two bridge records own opposite halves.
// Reference https://assets.gds.it/2023/01/ponte_via_crispi.jpeg
// Walk outward from the shared seam on each carriageway. The survey profiles
// run in opposite directions, so matching indices directly crosses the lanes.
export function crispiMedian(r) {
  if (!['b361705666','b389257525'].includes(r.id)) return [];
  const [a,b]=r.ud;
  const points=[];
  for(let i=0,j=b.d.length-1;i<a.d.length && j>=0;i++,j--) {
    if (Math.min(a.d[i],b.d[j])<.25) break;
    const x=(a.p[i*2]+b.p[j*2])/2,z=(a.p[i*2+1]+b.p[j*2+1])/2;
    const y=Math.min(a.f[i]-a.d[i],b.f[j]-b.d[j]);
    points.push({x,y,z});
  }
  for(let i=0;i<points.length;i++){
    const q=points[i], p=points[Math.max(0,i-1)], t=points[Math.min(points.length-1,i+1)];
    const length=Math.hypot(t.x-p.x,t.z-p.z)||1;
    q.nx=(p.z-t.z)/length;
    q.nz=(t.x-p.x)/length;
    q.height = i===points.length-1 ? .23 : .87;
  }
  return points;
}

// Flat faces share the deck's two-sided buffer. No per-post draw calls.
export function medianFaces(points,emit) {
  const at=(q,off,h)=>[q.x+off*q.nx,q.y+h,q.z+off*q.nz];
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i];
    const face=(d0,y0,d1,y1,nx,ny,nz,color)=>{
      emit(at(a,d0,y0*a.height),at(b,d0,y0*b.height),at(b,d1,y1*b.height),
        at(a,d1,y1*a.height),nx,ny,nz,color);
    };
    for(const s of [-1,1]){
      face(.33*s,-.32,.33*s,.18,a.nx*s,0,a.nz*s,0);
      face(.33*s,.18,.13*s,.51,a.nx*s*.82,.57,a.nz*s*.82,1);
      face(.13*s,.51,.10*s,1,a.nx*s,0,a.nz*s,2);
      face(.52*s,.06,.65*s,.06,0,1,0,3);
      // Paired broken lane lines on either side of the central separator.
      const dash=(offset,t)=>{
        const A=at(a,offset,.055),B=at(b,offset,.055);
        return A.map((v,k)=>v+t*(B[k]-v));
      };
      emit(dash(4.48*s,.25),dash(4.48*s,.68),dash(4.62*s,.68),dash(4.62*s,.25),0,1,0,3);
    }
    face(-.10,1,.10,1,0,1,0,1);
    if(i===points.length-1)
      emit(at(b,-.33,-.09),at(b,.33,-.09),at(b,.10,b.height),at(b,-.10,b.height),a.nz,0,-a.nx,4);
  }
}
