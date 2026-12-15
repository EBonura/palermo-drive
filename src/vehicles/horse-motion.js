import * as THREE from 'three';

// Local vertex labels survive welding and all levels of distance reduction.
// The four leg numbers follow the walk's landing order (hind, fore, opposite
// hind, opposite fore). Radius and local axle Z come from the wheel builder.
export const gaitPart = { hl:1, fl:2, hr:3, fr:4, tail:5, upper:6, wheel:7 };
export function markMotion(b, first, part, radius=0, axle=0) {
  (b.motion ||= []).push([first,b.t.length,part,radius,axle]);
}
export function rigGeometry(b,g,shift) {
  const tags=new Float32Array(b.t.length*3);
  for(const [first,end,part,radius,z] of b.motion){
    for(let i=first*3;i<end*3;i+=3){
      tags[i]=part;
      tags[i+1]=radius;
      tags[i+2]=z+shift;
    }
  }
  return g.setAttribute('hitch',new THREE.BufferAttribute(tags,3));
}

// x is signed metres including the render interpolation, y fades the walk
// to the model's standing pose. Nothing here relies on frame number or slot.
const motion = `
attribute vec3 hitch;
#ifdef USE_INSTANCING
  attribute vec2 horseTravel;
#else
  uniform vec2 horseTravel;
#endif
mat2 axleTurn() {
  float a=horseTravel.x/hitch.y;
  return mat2(cos(a),sin(a),-sin(a),cos(a));
}
void horsePose(inout vec3 p) {
  float part=hitch.x;
  if(part<0.5) return;
  if(part>6.5){
    p.yz=hitch.yz+axleTurn()*(p.yz-hitch.yz);
    return;
  }
  float blend=horseTravel.y;
  if(blend<=0.0) return;
  #ifdef RACE_COACH
    float cycle=horseTravel.x/5.6;
  #else
    float cycle=horseTravel.x/1.72;
  #endif
  float y=p.y;
  float bob=0.021*blend*sin(12.56637*cycle);
  if(part<4.5) {
    bool fore=part==2.0 || part==4.0;
    float stagger=(part<2.5?1.0:-1.0)*(fore?0.102:-0.104);
    #ifdef RACE_COACH
      float phase=fract(cycle+((part==1.0 || part==4.0)?0.5:0.0));
      float advance=0.63*cos(6.283185*phase);
      float swing=max(0.0,-sin(6.283185*phase));
    #else
      // Travel backwards at exactly road speed in stance. Smoothly return
      // with matching endpoint tangents while the hoof is off the road.
      float phase=fract(cycle-(part-1.0)*0.25);
      float u=clamp((phase-0.58)/0.42,0.0,1.0);
      float advance=1.72*(0.29-phase+u*u*(3.0-2.0*u));
      float swing=16.0*u*u*(1.0-u)*(1.0-u);
    #endif
    float anchor=smoothstep(0.14,1.235,y);
    float knee=max(0.0,1.0-abs(y-0.56)*2.65);
    p.z+=blend*((advance-stagger)*(1.0-anchor)+(fore?0.135:-0.112)*swing*knee);
    p.y+=bob*anchor+blend*swing*(1.0-anchor)*(fore?0.197:0.161);
  } else if(part<5.5) {
    p.x+=0.108*blend*sin(6.283185*cycle)*(1.48-y);
    p.y+=bob;
  } else {
    // Headgear, blinkers, reins and plumes share the neck's nod. The
    // far end of each rein remains attached to the driver's hand.
    float z=p.z-hitch.z;
    float neck=smoothstep(1.37,1.97,z);
    p.y+=smoothstep(-1.25,0.0,z)*(bob+neck*0.054*blend*sin(12.56637*cycle+0.82));
  }
}
`;

function animate(mat,travel) {
  const base=mat.onBeforeCompile, key=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>key+(travel?'_coachRace':'_coachStreet');
  mat.onBeforeCompile=(shader,renderer)=>{
    base.call(mat,shader,renderer);
    if(travel) shader.uniforms.horseTravel={value:travel};
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>', '#include <common>\n'+(travel?'#define RACE_COACH\n':'')+motion)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nif(hitch.x>6.5) objectNormal.yz=axleTurn()*objectNormal.yz;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nhorsePose(transformed);');
  };
  return mat;
}

export function coachMaterials(base,travel=null) {
  const paint=base.clone();
  paint.onBeforeCompile=base.onBeforeCompile;
  paint.customProgramCacheKey=base.customProgramCacheKey;
  return {paint:animate(paint,travel),depth:animate(new THREE.MeshDepthMaterial(),travel)};
}

// Attach only after all distance levels are built. Each pool has independent
// slots. The general view compactor cannot reorder this extra instance data.
export function bindCoachPool(mesh,materials,capacity) {
  const attr=new THREE.InstancedBufferAttribute(new Float32Array(capacity*2),2);
  attr.setUsage(THREE.DynamicDrawUsage);
  mesh.geometry.setAttribute('horseTravel',attr);
  mesh.userData.horseTravel=attr;
  delete mesh.userData.viewMaterial;
  mesh.material=materials.paint;
  mesh.customDepthMaterial=materials.depth;
}
