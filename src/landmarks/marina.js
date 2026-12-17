// Palermo Marina Yachting, Molo Trapezoidale. Footprints from OSM tile 1_-2
// (same vertices as the collision walls). Heights and facade details estimated.
// Reference views and jet layout:
// https://www.archilovers.com/projects/320012/marina-fontana-danzante-musicale-palermo-marina-yachting.html
// https://www.promisedlands.it/studio-architettura-Provenzano-associati
import * as THREE from 'three';
import { groundY } from '../core/core.js';
import { NIGHT } from '../environment/daynight.js';

const pavilions = {
  'w1217300153': [739.4,-874.1,765.4,-805.9,709,-754.5,700.5,-763.7,750.4,-810.1,727.7,-869.3],
  'w1217300154': [751.7,-878.4,784,-796.7,787,-797.9,781.2,-812.4,796.4,-818.3,792,-829.4,776.5,-823.3,769.7,-840.7,785.3,-846.8,780.6,-858.7,766.1,-853,760.3,-867.7,775.4,-873.6,770.7,-885.7],
  'w1426338198': [707.8,-929.1,705.7,-934.7,718.8,-939.3,714.2,-951.9,698.2,-953.9,699,-961.5,720,-958.6,720.5,-962.8,723.6,-962.2,732.8,-938.3],
  'r17080326.0': [686.2,-968.6,684,-953.1,687.8,-942.9,688.8,-940.1,696.1,-921.5,709,-926.3,707.8,-929.1,719.8,-933.5,732.8,-938.3,738.9,-940.5,722.5,-983.4,689.7,-988,688.6,-981.2,691.5,-980.7,689.7,-968.2],
};
const lake = [717.3,-867.8,696.1,-921.5,688.8,-940.1,614.6,-922.6,610.3,-912.1,626,-903.6,639.9,-894.2,652,-906.6,652.7,-914.4,659.4,-922.4,667.2,-925.3,684,-925.9,686.4,-909.4,685.7,-902.3,682.6,-894,677.7,-888.5,664.8,-868.8,673.5,-859.1,681.5,-839.6,688.1,-837.5,698.1,-850,716.8,-851.9,712.7,-833.9,673.5,-788.9,676.1,-778.2,709.6,-781.8,709.4,-801.7,732.2,-802.6,740.3,-810.4];

function build() {
  const group = new THREE.Group();
  group.name = 'Palermo Marina Yachting';
  const pos = [], col = [], idx = [], color = new THREE.Color();
  function vertex(x,y,z,c) {
    pos.push(x,y,z);
    color.setHex(c);
    col.push(color.r,color.g,color.b);
  }
  function quad(a,b,c,d,tint) {
    const i = pos.length/3;
    for (const p of [a,b,c,d]) vertex(...p,tint);
    idx.push(i,i+1,i+2,i,i+2,i+3);
  }
  function mesh(mat) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos,3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col,3));
    geo.setIndex(idx);
    const m = new THREE.Mesh(geo,mat);
    group.add(m);
    pos.length = col.length = idx.length = 0;
    return m;
  }
  // Roof slabs and granite-edged reflecting pool. Use each edge's outward
  // normal so that the glass, fins and eaves also follow the folded corners.
  function outline(flat, pool, roof) {
    const ring = [];
    for(let i=0;i<flat.length;i+=2) ring.push(new THREE.Vector2(flat[i],flat[i+1]));
    const base = pos.length/3, dir = THREE.ShapeUtils.isClockWise(ring) ? 1 : -1;
    for(const {x,y:z} of ring) vertex(x,pool ? groundY(x,z)+.19 : roof,z,pool ? 0x278990 : 0xe0ded1);
    for(const [a,b,c] of THREE.ShapeUtils.triangulateShape(ring,[])) idx.push(base+a,base+b,base+c);
    ring.forEach(({x,y:z},i)=>{
      const end=ring[(i+1)%ring.length], dx=end.x-x, dz=end.y-z, len=Math.hypot(dx,dz);
      const p=(t,y,d=0)=>[x+t*dx-dir*d*dz/len,y,z+t*dz+dir*d*dx/len];
      const strip=(a,b,y,h,d,c)=>quad(p(a,y,d),p(b,y,d),p(b,h,d),p(a,h,d),c);
      if(pool) {
        const a=groundY(x,z)+.26,b=groundY(end.x,end.y)+.26;
        quad(p(0,a,-.12),p(1,b,-.12),p(1,b,.38),p(0,a,.38),0xd3cbbb);
        quad(p(0,a,.38),p(1,b,.38),p(1,b-.55,.38),p(0,a-.55,.38),0x786958);
        quad(p(0,a,-.12),p(1,b,-.12),p(1,b-.45,-.12),p(0,a-.45,-.12),0x304451);
        return;
      }
      const bays=Math.max(1,Math.round(len/2.8));
      for(let j=0;j<bays;j++) {
        const a=j/bays,b=(j+1)/bays;
        strip(a,b,1,roof-.44,0,[0x294354,0x324d5c,0x283c44,0x4a6268][(j+i)%4]);
        strip(a,b,roof-1.52,roof-.45,.02,0x64838b);
        strip(a,b,roof-1.57,roof-1.49,.04,0x292b2a);
        strip(a,a+.075/bays,1,roof-.44,.06,0x352c27);
        if(j%4===0) strip(a,a+.17/bays,1,roof-.44,.14,0x9d5335);
      }
      strip(0,1,1,2.74,.04,0x857d70);
      strip(0,1,roof-.48,roof,.01,0xf6eedb);
      quad(p(0,roof-.48),p(1,roof-.48),p(1,roof-.48,.82),p(0,roof-.48,.82),0x946349);
      strip(0,1,roof-.5,roof-.30,.82,0xaf6745);
      strip(0,1,roof-.54,roof-.47,.79,0xffcc80);
    });
  }
  outline(lake,true);
  for(const [id,flat] of Object.entries(pavilions)) outline(flat,false,id==='r17080326.0'?9.2:id==='w1426338198'?9.35:6.85);
  const shell = mesh(new THREE.MeshLambertMaterial({vertexColors:true,side:THREE.DoubleSide}));
  shell.geometry.computeVertexNormals();
  shell.receiveShadow = true;
  shell.castShadow = false;

  // Three rings, centre lance and two wings. Two crossed ribbons per jet,
  // displaced on the GPU. No per-frame buffers, particles or point lights.
  const uv = [], tau=Math.PI*2;
  function jet(u,v,h,phase,width) {
    const x=701+.926*u+.377*v, z=-873-.377*u+.926*v;
    for(const a of [0,Math.PI/2]) {
      const i=pos.length/3;
      for(const t of [0,.66,1]) {
        const w=width*(1+.9*t);
        for(const s of [-1,1]) {
          vertex(x+s*w*Math.cos(a),2.59+h*t,z+s*w*Math.sin(a),t===1?0xb9ebff:0x75d5ed);
          uv.push(phase,t);
        }
      }
      for(const j of [i,i+2]) idx.push(j,j+1,j+2,j+2,j+1,j+3);
    }
  }
  jet(0,0,20,0,.55);
  for(const [r,n,h] of [[2.5,12,13],[5.4,24,9],[8.8,40,6]]) {
    for(let j=0;j<n;j++) {
      const a=tau*j/n;
      jet(r*Math.cos(a),r*Math.sin(a),h,2*a+r*.38,.14);
    }
  }
  for(const sign of [-1,1]) for(let j=0;j<32;j++) {
    jet(1.2*Math.sin(j*.14)+j*(sign > 0 ? .39 : .19),sign*(10.2+j*1.03),5+j*.09,j*.33,.13);
  }
  const spray = mesh(new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,
    side:THREE.DoubleSide,depthWrite:false,opacity:.82}));
  spray.material.forceSinglePass=true;
  spray.geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  const clock={value:0};
  spray.onBeforeRender=()=>{clock.value=(performance.now()*.001)%4096;};
  spray.material.onBeforeCompile=shader=>{
    shader.uniforms.uBeat=clock;
    shader.uniforms.uDusk=NIGHT.win;
    shader.vertexShader='varying float vHeight; uniform float uBeat, uDusk;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vHeight=uv.y;
      float wave=.5+.5*sin(uv.x+uBeat*2.3);
      transformed.y=2.59+(position.y-2.59)*(.23+.77*wave);
      transformed.x+=uv.y*uv.y*.24*sin(uv.x+uBeat);
      vec3 led=.50+.49*cos(vec3(.0,2.1,4.2)+uv.x*.27+uBeat);
      vColor.rgb=mix(vColor.rgb,led*led*1.35,smoothstep(.0,.18,uDusk)) + .14*uv.y;
    `);
    shader.fragmentShader='varying float vHeight;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float sprayNoise=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
      diffuseColor.a*=(1.-smoothstep(.64,1.,vHeight))*(.6+.4*sprayNoise);
    `);
  };
  return group;
}

export const MARINA = { name:'Molo Trapezoidale', x:701,z:-873,radius:146,
  // Use the coping as the street collision boundary.
  walls: Array.from({length:lake.length/2}, (_,i)=>[lake[2*i], lake[2*i+1], lake[(2*i+2)%lake.length], lake[(2*i+3)%lake.length]]).map(s => Object.assign(s, {aboveGround: .26})),
  skipIds:Object.keys(pavilions),build };
