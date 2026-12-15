import * as THREE from 'three';

// A tiny jacquard pattern shared by all ten pickups. Rows start at the hem.
// Keep the yarn in sRGB and let the mip chain smooth out the stitches.
function knit() {
  const glyphs = [
    [30,17,17,30,16,16,16], [14,17,17,31,17,17,17],
    [16,16,16,16,16,16,31], [31,16,16,30,16,16,31],
    [30,17,17,30,28,22,19], [17,27,21,21,17,17,17],
    [14,17,17,17,17,17,14],
  ];
  const pixels = new Uint8Array(128*24*4);
  for (let y=0;y<24;y++) for (let x=0;x<128;x++) {
    const end = Math.min(x,127-x), hem = Math.min(y,23-y);
    const u = Math.floor((x-23)/2);
    const ink = u>=0 && u<41 && u%6<5 && y>=5 && y<=18 &&
      (glyphs[Math.floor(u/6)][Math.floor((18-y)/2)] & (16>>(u%6)));
    const dark = end<5 || end===7 || (end>=12 && end<19) ||
      end===21 || hem===0 || hem===3 || ink;
    const i = (128*y+x)*4, k = ((x+y)&1) ? 7 : -6;
    pixels[i] = (dark?27:246)+k;
    pixels[i+1] = (dark?21:156)+k;
    pixels[i+2] = (dark?29:197)+k;
    pixels[i+3] = 255;
  }
  const map = new THREE.DataTexture(pixels,128,24);
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

export function scarfModel() {
  const positions=[], uv=[], colors=[], indices=[];
  function point(x,y,z,u,v,light) {
    positions.push(1.5*x,1.5*(y+.9),1.5*z);
    uv.push(u,v);
    colors.push(light,light,light);
    return positions.length/3-1;
  }
  function quad(a,b,c,d) { indices.push(a,b,c,a,c,d); }
  // Closed edges, independent UVs so the word reads correctly on both faces.
  const n=24;
  for (let i=0;i<=n;i++) {
    const t=i/n, x=1.7*(t-.5), a=Math.PI*t;
    const y=-.12*Math.sin(a), z=.09*Math.sin(2*a)+.012*Math.sin(8*a);
    const light=.89+.11*Math.cos(8*a);
    for (const s of [1,-1]) {
      const u=s>0?t:1-t;
      point(x,y-.13,z+s*.009,u,0,light*.76);
      point(x,y+.13,z+s*.009,u,1,light);
    }
    const p=i*4;
    if (i) {
      quad(p-4,p,p+1,p-3);
      quad(p-2,p-1,p+3,p+2);
      quad(p-3,p+1,p+3,p-1);
      quad(p-4,p-2,p+2,p);
    }
  }
  // Knotted ends. Sample one thread colour throughout each tassel.
  for (const s of [-1,1]) {
    // A separate UV seam keeps the cut ends black across the thickness.
    const p=positions.length/3;
    for (const depth of [1,-1]) for (const height of [-1,1])
      point(.85*s,.13*height,.009*depth,.02,.5,.75);
    if (s<0) quad(p,p+1,p+3,p+2);
    else quad(p,p+2,p+3,p+1);
    for (let k=0;k<10;k++) {
      const y=(k-4.5)*.025, tip=y-.034+.009*Math.sin(k*4);
      const x=s*(.955+.019*Math.cos(k*2)), z=.014*Math.sin(k*2);
      const u=(k%2?2:9)/128;
      const q=point(.85*s,y-.011,0,u,.5,.6);
      point(x,tip-.006,z,u,.5,.86);
      point(x,tip+.006,z,u,.5,1);
      point(.85*s,y+.011,0,u,.5,.8);
      quad(q,q+1,q+2,q+3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  const material = new THREE.MeshBasicMaterial({map:knit(),vertexColors:true,side:THREE.DoubleSide});
  return {geometry,material};
}
