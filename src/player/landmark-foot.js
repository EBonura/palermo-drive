// Walk the actual treads and ramps, including transformed and indexed meshes.
// The camera already tracks streamed groups. Build a small separate index only
// on foot and near a landmark. A partially built index never replaces a wall.
const CELL = 2, R = .28, STEP = .31;
const key = (x,z) => Math.floor(x/CELL)*65536 + Math.floor(z/CELL);
function insert(map, item, x0,z0,x1,z1) {
  for (let x=Math.floor(x0/CELL);x<=Math.floor(x1/CELL);x++)
    for (let z=Math.floor(z0/CELL);z<=Math.floor(z1/CELL);z++) {
      const k=x*65536+z;
      let list=map.get(k);
      if (!list) map.set(k,list=[]);
      list.push(item);
    }
}

const xyz = a => ({count:a.length/3, array:a, getX:i=>a[3*i], getY:i=>a[3*i+1], getZ:i=>a[3*i+2]});
export function* buildFootIndex(root, groundY) {
  const floors=new Map(), sides=new Map(), meshes=[], moving=new Set();
  for (const f of root.breakables||[]) for (const range of f.ranges) moving.add(range.geometry);
  root.updateWorldMatrix(true,true);
  root.traverse(m=>{
    if (m.isMesh && !m.isInstancedMesh && !m.isSkinnedMesh && !moving.has(m.geometry) &&
        !m.material?.transparent && !m.material?.alphaTest && m.geometry?.attributes?.position?.array) meshes.push(m);
  });
  let count=0;
  for (const mesh of meshes) {
    // Boulders not built yet (src/landmarks/riprap.js) are walked on all the same.
    const lazy=mesh.userData.lazy, raw=lazy && !mesh.geometry.index.count ? yield* lazy.shape() : null;
    const geometry=raw ? {attributes:{position:xyz(raw[0]),normal:xyz(raw[1])}} : mesh.geometry;
    const {index,attributes:{position:p}}=geometry, e=mesh.matrixWorld.elements;
    const v=new Float64Array(9);
    for(let i=0;i<(index||p).count;i+=3) {
      if (++count%192===0) yield;
      for(let j=0;j<3;j++) {
        const k=index?index.getX(i+j):i+j,x=p.getX(k),y=p.getY(k),z=p.getZ(k);
        v[3*j]=x*e[0]+y*e[4]+z*e[8]+e[12];
        v[3*j+1]=x*e[1]+y*e[5]+z*e[9]+e[13];
        v[3*j+2]=x*e[2]+y*e[6]+z*e[10]+e[14];
      }
      const ax=v[0],ay=v[1],az=v[2],bx=v[3],by=v[4],bz=v[5],cx=v[6],cy=v[7],cz=v[8];
      const u=bx-ax,w=bz-az,s=cx-ax,t=cz-az,det=u*t-w*s;
      const low=Math.min(ay,by,cy),high=Math.max(ay,by,cy);
      const x0=Math.min(ax,bx,cx),x1=Math.max(ax,bx,cx),z0=Math.min(az,bz,cz),z1=Math.max(az,bz,cz);
      if(x1-x0>100||z1-z0>100) continue;
      // Keep flat tops and slopes of at most 35 degrees. Respect stored
      // normals on double-sided procedural stonework with reversed winding.
      if (Math.abs(det)>.018) {
        const dx=((by-ay)*t-(cy-ay)*w)/det,dz=((cy-ay)*u-(by-ay)*s)/det;
        if(dx*dx+dz*dz>.49) continue;
        const n=geometry.attributes.normal, k=index?index.getX(i):i;
        if(n?.array ? n.getX(k)*e[1]+n.getY(k)*e[5]+n.getZ(k)*e[9]<=0 : det>0) continue;
        const base=groundY((ax+bx+cx)/3,(az+bz+cz)/3);
        if(low>base+9 || high<base-.35) continue;
        insert(floors,{ax,ay,az,dx,dz,a:t/det,b:-s/det,c:-w/det,d:u/det},x0,z0,x1,z1);
      } else if(Math.abs(det)<.0001 && high-low>.08) {
        // A vertical face can be taller than the step at its foot. Keep
        // its own height interval so a colonnade is passable between piers.
        const ab=u*u+w*w,ac=s*s+t*t,bc=(s-u)**2+(t-w)**2;
        const len2=Math.max(ab,ac,bc);
        if(len2<.012) continue;
        const base=groundY((ax+bx+cx)/3,(az+bz+cz)/3);
        if(low>base+10.8||high<base+.05) continue;
        const x=len2===bc?bx:ax,z=len2===bc?bz:az;
        insert(sides,{x,z,dx:(len2===ab?bx:cx)-x,dz:(len2===ab?bz:cz)-z,len2,low,high},x0-R,z0-R,x1+R,z1+R);
      }
    }
  }
  return {floors,sides,site:root.userData.footSite};
}

export function footSurfaces() {
  const active=[];
  function floor(x,z,limit,site) {
    let y=-Infinity;
    const k=key(x,z);
    for (let i=0;i<active.length;i++) {
      if(site && site!==active[i].site) continue;
      const list=active[i].floors.get(k);
      if(!list) continue;
      for(let j=0;j<list.length;j++) {
        const f=list[j], dx=x-f.ax,dz=z-f.az;
        const a=f.a*dx+f.b*dz,b=f.c*dx+f.d*dz;
        if(a<-.0001||b<-.0001||a+b>1.0001) continue;
        const h=f.ay+f.dx*dx+f.dz*dz;
        if(h>y && h<=limit) y=h;
      }
    }
    return y;
  }
  function resolve(car,feet) {
    const ox=car.x,oz=car.z,k=key(ox,oz);
    for(let i=0;i<active.length;i++) {
      const list=active[i].sides.get(k);
      if(!list) continue;
      for(let j=0;j<list.length;j++) {
        const s=list[j];
        if(s.high<=feet+STEP||s.low>=feet+1.56) continue;
        const u=Math.max(0,Math.min(1,((car.x-s.x)*s.dx+(car.z-s.z)*s.dz)/s.len2));
        const x=car.x-s.x-u*s.dx,z=car.z-s.z-u*s.dz,d2=x*x+z*z;
        if(d2>=R*R||d2<1e-12) continue;
        const scale=R/Math.sqrt(d2)-1;
        car.x+=x*scale;car.z+=z*scale;
      }
    }
    return ox!==car.x||oz!==car.z;
  }
  // Allow passage across a broad legacy perimeter only where an actual
  // reachable tread crosses it. Detailed sides still resolve separately.
  function crosses(x,z,px,pz,feet,site) {
    if(!site) return false;
    const scale=.24/(Math.hypot(px-x,pz-z)||1);
    const dx=(px-x)*scale,dz=(pz-z)*scale;
    const h=floor(x-dx,z-dz,feet+STEP,site);
    if(h>=feet-2) return true;
    return floor(x+dx,z+dz,feet+STEP,site)>=feet-2;
  }
  return {active, floor, resolve, crosses, step:STEP};
}
