// A29, twin bores near Sferracavallo. Local reference for the approach:
// https://www.primapaginatrapani.it/autostrada-a-29-traffico-di-nuovo-in-tilt-per-un-altro-incidente
// Stylised lining, not a survey of the exact fittings. Both directions use
// one repeatable sheet and one indexed strip per bore. No dynamic lights.
import * as THREE from 'three';
import { freeCanvas } from '../render/texture-engine.js';

const HEIGHT = 640;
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
  // Recessed fire cabinet and alternating amber studs at the shoulders.
  rect(352,178,26,27,'#39302c');
  rect(354,180,22,23,'#af3326');
  rect(358,183,14,10,'#5f1e18');
  rect(358,195,14,3,'#ffe8ce');
  for (const x of [58,314]) rect(x,217,8,4,'#ffc56a');
  // Use the same sheet for the two portal heads, so no additional material
  // or draw call is needed. Reserve a gutter for the road UV at row 500.
  rect(0,512,512,128,'#262828');
  band(516,78,['#00633e','#008150','#005739']);
  rect(8,522,496,66,'#f1f4db');
  rect(11,525,490,60,'#006d44');
  ctx.font='bold 38px Arial, sans-serif';
  ctx.textAlign='center'; ctx.fillStyle='#fffde8';
  ctx.fillText('procedere con prudenza',256,568,462);
  for(let x=0;x<96;x+=24){
    rect(x,600,24,40,'#eee6d0');
    ctx.fillStyle='#252824';
    ctx.beginPath();ctx.moveTo(x,602);ctx.lineTo(x+12,602);
    ctx.lineTo(x+24,638);ctx.lineTo(x+12,638);ctx.fill();
  }
  rect(110,600,44,40,'#0e1618');
  rect(128,604,8,19,'#53ff9c');
  ctx.fillStyle='#53ff9c';ctx.beginPath();
  ctx.moveTo(116,618);ctx.lineTo(148,618);ctx.lineTo(132,634);ctx.fill();

}

function liningMaterial() {
  if (material) return material;
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = HEIGHT;
  paint(canvas.getContext('2d'));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.anisotropy = 4;
  material = new THREE.MeshBasicMaterial({ map: freeCanvas(map, paint), side: THREE.DoubleSide });
  return material;
}

export const linedBore = rec => rec.id === 't33848520' || rec.id === 't33848517';

export function finishTunnel(group, { Q, seg, hw }, rec) {
  if (!linedBore(rec)) return;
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
      uv.push(q.s / 12, 1 - v / HEIGHT);
    }
    return start;
  }
  let prev;
  for (let i = 0; i < seg.length; i++) {
    if (seg[i] !== 2) {
      // Carry the lane markings through the daylight cut to both mouths.
      if (Q[i].t && Q[i+1].t) {
        const start=positions.length/3;
        for (const q of [Q[i],Q[i+1]]) for (const side of [-1,1]) {
          const x=side*(hw+.55);
          positions.push(q.x+q.nx*x,q.f+.05,q.z+q.nz*x);
          uv.push(q.s/12,1-(384+side*126)/HEIGHT);
        }
        indices.push(start,start+1,start+3,start,start+3,start+2);
      }
      continue;
    }
    if (seg[i-1] !== 2) prev = ring(Q[i]);
    const next = ring(Q[i+1]);
    for (let j = 0; j < profile.length - 1; j++) {
      if (j === profile.length - 3) continue; // UV seam at the kerb
      const a = prev+j, b = next+j;
      indices.push(a,a+1,b+1, a,b+1,b);
    }
    prev = next;
  }
  // Only the entrance of each one-way bore gets a driver-facing board.
  // The back of the other portal remains unobstructed from inside.
  const entrance = seg.indexOf(2);
  if (!indices.length) return;
  const q = Q[entrance];
  function panel(l,r,b,t,u,v,U,V) {
    const i=positions.length/3;
    for (const [offset,y] of [[l,b],[r,b],[r,t],[l,t]]) {
      positions.push(q.x + q.nx*offset - q.nz*.1, q.f+y, q.z + q.nz*offset + q.nx*.1);
    }
    uv.push(u/512,1-V/HEIGHT,U/512,1-V/HEIGHT,U/512,1-v/HEIGHT,u/512,1-v/HEIGHT);
    indices.push(i,i+1,i+2,i,i+2,i+3);
  }
  // q.n points to the right when looking down the direction of travel.
  if (entrance >= 0) panel(-3.15,3.15,5.23,6.27,2,514,510,597);
  if (entrance >= 0) for (const side of [-1,1]) {
    const x=side*(hw-.92);
    panel(x-.41,x+.41,5.29,6.19,110,600,154,639);
    for (let i=0;i<6;i++) panel(side*(hw-.06),side*(hw+.42),.18+i*.77,.95+i*.77,1,602,23,638);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  const mesh = new THREE.Mesh(geo, liningMaterial());
  mesh.name = 'Galleria Sferracavallo';
  group.add(mesh);
}
