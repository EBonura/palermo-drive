import * as THREE from 'three';

// Teal insulated case with the orange-and-white mark from roadside
// poster 13. Bake light into the corners for the unlit mission mesh.
export function parcelGeo(c0,c1) {
  const xyz = [], rgb = [], indices = [];
  const ink = new THREE.Color();
  const dark = '#0b2a2e', teal = '#19d3b2', tape = '#f7f7eb';
  const shades = [.70,.75,.82,1,.92,.78,.66,.62];
  function row(w,d,bevel) {
    return [[-w+bevel,-d],[w-bevel,-d],[w,-d+bevel],[w,d-bevel],
      [w-bevel,d],[-w+bevel,d],[-w,d-bevel],[-w,-d+bevel]];
  }
  function ring(w,y,d,bevel,color,light) {
    const offset = xyz.length/3;
    ink.set(color);
    row(w,d,bevel).forEach(([x,z],j)=>{
      xyz.push(x,y,z);
      const k = light*shades[j];
      for (const v of [ink.r,ink.g,ink.b]) rgb.push(Math.min(255,Math.round(255*v*k)));
    });
    return offset;
  }
  function join(a,b) {
    for(let i=0;i<8;i++){
      const j=(i+1)%8;
      indices.push(a+i,b+i,a+j, a+j,b+i,b+j);
    }
  }
  function cap(a,top){
    for(let i=1;i<7;i++) {
      if (top) indices.push(a,a+i+1,a+i);
      else indices.push(a,a+i,a+i+1);
    }
  }
  function band(w,d,bottom,top,colour,bevel,light=1){
    const a = ring(w,bottom,d,bevel,colour,.65*light);
    join(a,ring(w,top,d,bevel,colour,light));
    return a;
  }
  cap(band(.445,.395,0,.06,dark,.045),false);
  join(ring(.445,.06,.395,.045,teal,.54),ring(.45,.555,.40,.055,teal,1));
  // Wrap the reflector around both sides so it reads in the chase camera.
  band(.452,.402,.26,.325,tape,.053,1.25);
  join(ring(.45,.555,.4,.055,dark,.7),ring(.47,.58,.42,.06,dark,1));
  const lid = band(.47,.42,.58,.632,dark,.06);
  const top = ring(.448,.655,.398,.052,teal,1.12);
  join(lid+8,top);
  cap(top,true);
  const tray = band(.25,.21,.655,.754,c0,.026);
  cap(tray+8,true);
  const seal = band(.19,.15,.754,.825,c1,.024);
  cap(seal+8,true);
  function patch(w,y,h,z,colour){
    const a=xyz.length/3;
    ink.set(colour);
    for(const [x,v] of [[-w,y],[-w,y+h],[w,y+h],[w,y]]){
      xyz.push(x,v,z);
      for(const c of [ink.r,ink.g,ink.b]) rgb.push(Math.round(c*255));
    }
    indices.push(a,a+1,a+2,a,a+2,a+3);
  }
  patch(.095,.19,.20,-.404,'#ff7a1a');
  patch(.095,.36,.04,-.405,'#c4560a');
  patch(.065,.284,.022,-.406,tape);
  patch(.013,.202,.15,-.407,dark);
  patch(.062,.321,.031,-.408,dark);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('color',new THREE.Uint8BufferAttribute(rgb,3,true));
  g.setIndex(indices);
  return g;
}
