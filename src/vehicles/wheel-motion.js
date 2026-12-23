import * as THREE from 'three';

// wheelPivot = radius, longitudinal axle, mode, lateral centre.
// mode 0 rolls, 1 rolls and steers, 2 steers only (fork or caliper).
// One signed odometer per vehicle keeps different tyre radii in sync.
const declarations = `
attribute vec4 wheelPivot;
#ifdef SINGLE_DRIVER
  uniform vec2 wheelMotion;
#else
  attribute vec2 wheelMotion;
#endif
mat2 wheelTurn(float a) {
  return mat2(cos(a),sin(a),-sin(a),cos(a));
}
vec3 wheelDirection(vec3 v) {
  if (wheelPivot.z < 1.5) v.yz = wheelTurn(wheelMotion.x / wheelPivot.x) * v.yz;
  if (wheelPivot.z > 0.5) v.xz = wheelTurn(-wheelMotion.y) * v.xz;
  return v;
}
`;

function animate(mat,pose) {
  const base=mat.onBeforeCompile, key=mat.customProgramCacheKey();
  mat.customProgramCacheKey=()=>key+(pose?'_drivenWheels':'_streetWheels');
  mat.onBeforeCompile=(shader,renderer)=>{
    base.call(mat,shader,renderer);
    if(pose) shader.uniforms.wheelMotion={value:pose};
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>', '#include <common>\n'+(pose?'#define SINGLE_DRIVER\n':'')+declarations)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nif(wheelPivot.x>0.0) objectNormal=wheelDirection(objectNormal);')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (wheelPivot.x > 0.0) {
          vec3 centre = wheelPivot.wxy;
          transformed = centre + wheelDirection(transformed-centre);
        }`);
  };
  // Borrowed vehicles can inherit an already lit street material. Preserve
  // the day/night hook marker so the first draw does not inject it twice.
  if(base.dnwash) mat.onBeforeCompile.dnwash=true;
  return mat;
}

export function wheelMaterials(base,pose=null) {
  const paint=base.clone();
  paint.onBeforeCompile=base.onBeforeCompile;
  paint.customProgramCacheKey=base.customProgramCacheKey;
  return {paint:animate(paint,pose),depth:animate(new THREE.MeshDepthMaterial(),pose)};
}

// A private instance stream per batch. Share the immutable model attributes
// with the LOD cache and other views, even for identical Vespa variants.
export function wheelBatchGeometry(source,capacity) {
  const g=new THREE.BufferGeometry();
  g.setIndex(source.index);
  for(const [name,a] of Object.entries(source.attributes)) g.setAttribute(name,a);
  g.boundingSphere=source.boundingSphere?.clone() ?? null;   // (the numbers may be gone by the time somebody asks: drawnOnly, src/vehicles/detail.js)
  const motion=new THREE.InstancedBufferAttribute(new Float32Array(capacity*2),2);
  g.setAttribute('wheelMotion',motion.setUsage(THREE.DynamicDrawUsage));
  return g;
}

export function wheelbase(g) {
  const a=g.attributes.wheelPivot;
  let front=0,rear=0;
  for(let i=0;i<a.count;i++) if(a.getX(i)>0){
    front=Math.max(front,a.getY(i));
    rear=Math.min(rear,a.getY(i));
  }
  return front-rear;
}

export function bindWheelPool(mesh,materials,span) {
  mesh.geometry=wheelBatchGeometry(mesh.geometry,mesh.instanceMatrix.count);
  mesh.userData.wheelbase=span;
  mesh.material=mesh.userData.viewMaterial=materials.paint;
  mesh.customDepthMaterial=materials.depth;
}

// The traffic solver integrates yaw in radians/sec and velocity in m/s.
export function steeringAngle(speed,yaw,span) {
  if(!yaw || Math.abs(speed)<.1) return 0;
  return Math.max(-.55,Math.min(.55,Math.atan(yaw*span/speed)));
}

// A street vehicle taken by a driver uses the same pivot layout. A uniform
// keeps the shared distance geometries independent of the driver's pose.
export function drivenWheels(mesh) {
  if(!mesh.geometry.attributes.wheelPivot) return null;
  const pose=new THREE.Vector2();
  const {paint,depth}=wheelMaterials(mesh.material,pose);
  mesh.material=paint;
  mesh.customDepthMaterial=depth;
  return {pose,dispose(){paint.dispose();depth.dispose();}};
}
