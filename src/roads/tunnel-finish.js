// A29, twin bores near Sferracavallo. Local reference for the approach:
// https://www.primapaginatrapani.it/autostrada-a-29-traffico-di-nuovo-in-tilt-per-un-altro-incidente
// Stylised lining, not a survey of the exact fittings. Both directions use
// one repeatable sheet and one indexed strip per bore. No dynamic lights.
import * as THREE from 'three';
import { freeCanvas } from '../render/texture-engine.js';

let material;
function paint(ctx) {
  const rect = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  };
  const band = (y, h, stops) => {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    stops.forEach((color, i) => g.addColorStop(i / (stops.length - 1), color));
    rect(0, y, 512, h, g);
  };
  // 12 metres lengthwise. From crown down to kerb, then across the road.
  band(0, 158, ['#25262a','#3d3c39','#434139','#58554b','#47453e','#686458']);
  band(158, 56, ['#c5bfa9','#a39d8d','#928d80','#817c70','#5a5852']);
  rect(0, 159, 512, 2, '#ede3c8');
  rect(0, 182, 512, 6, '#3e5557');
  rect(0, 187, 512, 1, '#263638');
  rect(0, 204, 512, 10, '#454440');
  band(214, 12, ['#55534e','#968f7f','#b0aa94']);
  band(226, 30, ['#5f5c54','#252625','#242526']);
  for (let x = 0; x < 512; x += 128) {
    rect(x, 0, 2, 225, '#11161c55');
    rect(x + 2, 0, 1, 225, '#dddccd24');
    rect(x + 32, 158, 1, 55, '#0e0f111a');
    rect(x + 64, 158, 1, 55, '#0e0f111a');
    rect(x + 96, 158, 1, 55, '#0e0f111a');
  }
  for (const y of [49, 54, 142, 145]) {
    rect(0, y, 512, 3, '#1e1e1c');
    rect(0, y, 512, 1, '#726d61');
  }
  band(256, 256, ['#222325','#434340','#4f4c47','#434340','#222325']);
  for (const y of [303, 343, 415, 455]) band(y, 14, ['#11121600','#12141938','#11121600']);
  for (const y of [288, 476]) rect(0, y, 512, 5, '#dddacb');
  rect(154, 382, 204, 4, '#efe9d9');
  // Dirt, aggregate and water runs. Fixed seed for context restoration.
  let seed = 1247;
  function rand() {
    seed = Math.imul(seed, 1664525) + 1013904223 | 0;
    return (seed >>> 0) / 4294967296;
  }
  for (let i = 0; i < 180; i++) rect(rand()*512, 126 + rand()*58, 1 + rand()*2, rand()*28, '#1f180c17');
  for (let i = 0; i < 6400; i++) rect(rand()*512, rand()*512, 1.4, 1.3, i%2 ? '#ffffff1c' : '#06071433');
  const pool = (x, y, r, color) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(255,212,139,0)');
    rect(x-r, y-r, r*2, r*2, g);
  };
  pool(256, 52, 98, '#ffe2ac8c');
  pool(256, 153, 104, '#fff5c649');
  for (const y of [328, 440]) pool(256, y, 92, '#fff0c21e');
  rect(210, 45, 92, 15, '#292824');
  rect(214, 47, 84, 11, '#f9b95c');
  rect(215, 48, 82, 9, '#fffde8');
  pool(256, 52, 34, '#fffdec8c');
  rect(31, 176, 11, 20, '#292926');
  rect(33, 178, 7, 7, '#fffde1');
  rect(33, 187, 7, 7, '#ff5726');
}

function liningMaterial() {
  if (material) return material;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  paint(canvas.getContext('2d'));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.anisotropy = 4;
  material = new THREE.MeshBasicMaterial({ map: freeCanvas(map, paint), side: THREE.DoubleSide });
  return material;
}

export function finishTunnel(group, { Q, seg, hw }, rec) {
  if (rec.id !== 't33848520' && rec.id !== 't33848517') return;
  // Half profile as [lateral offset, height above floor, atlas row].
  // Keep the shoulder clear above trucks and the kerb outside both lanes.
  const half = [
    [0, 5.13, 8], [hw*.47, 5.04, 52], [hw*.76, 4.80, 88],
    [hw*.91, 4.36, 115], [hw-.05, 3.61, 142], [hw-.05, .19, 214],
    [hw-.40, .19, 226], [hw-.40, .05, 238]
  ];
  const profile = [...half.slice(1).reverse().map(([x,y,v]) => [-x,y,v]), ...half,
    [hw-.40,.05,268], [.40-hw,.05,500]];
  const positions = [], uv = [], indices = [];
  function ring(q) {
    const start = positions.length / 3;
    for (const [x,y,v] of profile) {
      positions.push(q.x + q.nx*x, q.f + y, q.z + q.nz*x);
      uv.push(q.s / 12, 1 - v / 512);
    }
    return start;
  }
  let prev;
  for (let i = 0; i < seg.length; i++) {
    if (seg[i] !== 2) continue;
    if (seg[i-1] !== 2) prev = ring(Q[i]);
    const next = ring(Q[i+1]);
    for (let j = 0; j < profile.length - 1; j++) {
      if (j === profile.length - 3) continue; // UV seam at the kerb
      const a = prev+j, b = next+j;
      indices.push(a,a+1,b+1, a,b+1,b);
    }
    prev = next;
  }
  if (!indices.length) return;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  const mesh = new THREE.Mesh(geo, liningMaterial());
  mesh.name = 'Galleria Sferracavallo';
  group.add(mesh);
}
