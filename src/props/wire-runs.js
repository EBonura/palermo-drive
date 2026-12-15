// The tile owns a single opaque, double-sided mesh. Each span has a pair
// of crossed ribbons sharing samples along its length. Four segments put
// a vertex at the hanger itself, also on short runs where sag is small.
import * as THREE from 'three';

// At a bend the half-metre road mask can put the nominal kerb in
// a gap. Keep the 20 cm collision disc plus 12 cm of verge off the
// exact asphalt polygons, including the neighbouring tile. Two short
// steps along the original normal, or leave a gap in the wire run.
export function poleSetback(cw, x, z, nx, nz) {
  for (let i = 0; i <= 2; i++) {
    const d = .6 * i;
    if (!cw.near(x + nx * d, z + nz * d, .32)) return d;
  }
  return null;
}

const cable=new THREE.Color('#202227'), shell=new THREE.Color('#4a585b');
const trim=new THREE.Color('#939893'), diffuser=new THREE.Color('#ffefd6');
export function wireRuns() {
  const pos=[], rgb=[], index=[];
  function point(x,y,z,c) {
    pos.push(x,y,z);
    rgb.push(Math.round(c.r*255),Math.round(c.g*255),Math.round(c.b*255));
  }
  function quad(a,b,c,d) {
    index.push(a,b,c,a,c,d);
  }
  function span(ax,ay,az,bx,by,bz,sag){
    const dx=bx-ax,dz=bz-az,l=Math.sqrt(dx*dx+dz*dz);
    if(l<.01)return;
    const hx=-dz/l*.025,hz=dx/l*.025;
    for(let i=0;i<=4;i++){
      const u=i*.25,x=ax+dx*u,z=az+dz*u,y=ay+(by-ay)*u-4*sag*u*(1-u);
      const n=pos.length/3;
      point(x-hx,y,z-hz,cable);point(x+hx,y,z+hz,cable);
      point(x,y-.025,z,cable);point(x,y+.025,z,cable);
      if(i){
        quad(n-4,n,n+1,n-3);
        quad(n-2,n+2,n+3,n-1);
      }
    }
  }
  function pendant(x,y,z){
    // Four rings with a shared rim. The last closes at the pale diffuser.
    function ring(h,r,c,first=false){
      const n=pos.length/3;
      point(x-r,y-h,z-r,c);point(x+r,y-h,z-r,c);
      point(x+r,y-h,z+r,c);point(x-r,y-h,z+r,c);
      if(!first)for(let i=0;i<4;i++){
        const j=(i+1)%4;
        quad(n-4+i,n-4+j,n+j,n+i);
      }
    }
    ring(0,.037,shell,true);ring(.424,.042,shell);
    ring(.545,.28,trim);ring(.625,.252,shell);
    const i=pos.length/3;
    ring(.625,.252,diffuser,true);quad(i,i+1,i+2,i+3);
  }
  function geometry(){
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new THREE.Uint8BufferAttribute(rgb,3,true));
    g.setIndex(index);
    g.computeVertexNormals();
    const source=g.attributes.normal.array;
    const normal=new Int8Array(source.length);
    for(let i=0;i<source.length;i++)normal[i]=Math.round(source[i]*127);
    g.setAttribute('normal',new THREE.BufferAttribute(normal,3,true));
    return g;
  }
  return {span,pendant,geometry};
}
