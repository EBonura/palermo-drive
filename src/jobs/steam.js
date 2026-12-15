// Heart and three wisps share one camera-facing draw per car. Only the
// clock changes while it is parked. One kit survives across nights.
import * as THREE from 'three';

function steamKit() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 64;
  const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  r.addColorStop(0, '#ffffffd9'); r.addColorStop(1, '#ffffff00');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  g.translate(64, 0); g.beginPath(); g.moveTo(32, 54);
  g.bezierCurveTo(1, 34, 10, 5, 32, 19); g.bezierCurveTo(54, 5, 63, 34, 32, 54); g.closePath();
  g.strokeStyle = '#411322'; g.lineWidth = 5; g.stroke(); g.fillStyle = '#ff508a'; g.fill();
  g.fillStyle = '#ffd6e2'; g.beginPath(); g.ellipse(22, 22, 5, 2.5, -.62, 0, 7); g.fill();
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  const geometry = new THREE.BufferGeometry(), pos = [], uv = [], index = [];
  for (let i = 0; i < 4; i++) {
    const k = 4 * i;
    for (const [u,v] of [[0,0],[1,0],[1,1],[0,1]]) {
      pos.push(u - .5, v - .5, i); uv.push((u + (i === 3 ? 1 : 0)) / 2, v);
    }
    index.push(k,k+1,k+2,k,k+2,k+3);
  }
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.5);
  return { geometry, map };
}

let kit;
export function carSteam(x, y, z) {
  const { geometry, map } = kit ||= steamKit();
  const time = { value: 0 };
  const m = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, toneMapped: false });
  m.onBeforeCompile = sh => {
    sh.uniforms.uSteam = time;
    sh.vertexShader = 'uniform float uSteam; varying float vSteam;\n' + sh.vertexShader.replace('#include <project_vertex>', `
      float id = position.z, size;
      vec3 centre = vec3(0.0);
      if (id < 3.0) {
        float f = fract(uSteam * 0.45 + id / 3.0);
        centre = vec3(sin(id*2.1)*.5, -.6 + f*1.6, cos(id*2.1)*.5);
        size = .6 + f*.9;
        vSteam = .55 * (1.0-f);
      } else {
        centre.y = .15 * sin(uSteam*3.0);
        size = .5 + .08 * sin(uSteam*6.0);
        vSteam = 1.0;
      }
      vec4 mvPosition = modelViewMatrix * vec4(centre,1.0);
      mvPosition.xy += position.xy * size;
      gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = 'varying float vSteam;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.a *= vSteam;');
  };
  m.customProgramCacheKey = () => 'car-steam';
  const mesh = new THREE.Mesh(geometry, m);
  mesh.position.set(x, y + 2.1, z);
  return { mesh, time };
}
