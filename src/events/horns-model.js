import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// A continuous sweep around the original centreline. The binormal
// points towards +Z on both halves, including the mirrored root.
function horn(side) {
  const curve = new THREE.CatmullRomCurve3([
    [.25,.15], [.8,.12], [1.4,.3], [1.8,.8], [1.85,1.4], [1.6,1.85]
  ].map(([x,y]) => new THREE.Vector3(x*side,y,0)));
  const steps = 16, sides = 10, points = curve.getPoints(steps);
  const positions = [], colours = [], indices = [];
  const root = new THREE.Color('#e6cd9c'), ivory = new THREE.Color('#fff3d8');
  const tip = new THREE.Color('#64422b');
  for (let i=0; i<=steps; i++) {
    const p = points[i], t = i/steps;
    const d = curve.getTangent(t);
    const radius = .22 - .19*t;
    const tint = root.clone().lerp(ivory, Math.min(1,4*t)).lerp(tip,t**2.5);
    for (let j=0; j<sides; j++) {
      const angle = j*2*Math.PI/sides;
      const u = Math.cos(angle)*radius;
      positions.push(p.x - d.y*u, p.y + d.x*u, Math.sin(angle)*radius);
      const grain = .975 + .025*Math.cos(3*angle + t*2) - (i < 6 && i%2 ? .09 : 0);
      colours.push(tint.r*grain,tint.g*grain,tint.b*grain);
      if (i === steps) continue;
      const a = i*sides+j, b = i*sides+(j+1)%sides;
      indices.push(a,b,a+sides, b,b+sides,a+sides);
    }
  }
  const end = steps*sides;
  for (let i=1; i<sides-1; i++) indices.push(0,i+1,i,end,end+i,end+i+1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

function finish(g,hex) {
  g.deleteAttribute('uv');
  const c = new THREE.Color(hex), rgb = new Float32Array(g.attributes.position.count*3);
  for (let i=0; i<rgb.length; i+=3) c.toArray(rgb,i);
  g.setAttribute('color',new THREE.BufferAttribute(rgb,3));
  return g;
}

export function hornsGeo() {
  const leather = new THREE.CylinderGeometry(.5,.55,.14,18).translate(0,.02,0);
  const brass = new THREE.TorusGeometry(.5,.045,5,20).rotateX(Math.PI/2).translate(0,.1,0);
  const g = mergeGeometries([horn(-1),horn(1),finish(leather,'#5a3323'),finish(brass,'#d9a441')]);
  // About 4.3 m across, wider than the arch's 3.9 m clear way.
  return g.scale(1.12,.95,.95);
}
