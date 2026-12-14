import * as THREE from 'three';

// The loading screen and the lazy Mondello job need the identical program key.
export function pedaloMaterial() {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = sh => {   // the vertex colour times the instance colour only where aTint is 1
    sh.vertexShader = 'attribute float aTint;\n' + sh.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\n vColor.xyz = color.xyz * mix(vec3(1.0), instanceColor.xyz, aTint);\n#endif');
  };
  return mat;
}
