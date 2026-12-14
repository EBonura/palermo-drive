// Close exterior pass shared by ambient traffic, parked cars and street
// vehicles driven locally or online. Emit the traffic shader's native
// attributes so all of a model's paint colours still share a draw.
import * as THREE from 'three';
import { streetBody } from './street-body.js';
import { SURF, bakeShade } from './surface.js';

const saloon = [1.78,1.46,4.5,2.66,1.56,.31,.2];
const legacy = {
  panda:[1.64,1.55,3.65,2.3,1.42,.29,.19],
  punto:[1.69,1.48,4.06,2.54,1.46,.30,.20],
  smart:[1.36,1.30,2.75,1.80,1.14,.25,.14],
  van:[1.82,1.92,4.45,2.50,1.60,.32,.21],
  taxi:saloon, polizia:saloon, carab:saloon,
};
const cache = new WeakMap();
const dark = 0x191c21, steel = 0x9ca4a9, bright = 0xe0ded0;
const fixed = [-1,-1,0,0];

export function streetFinish(name, base, family) {
  if (!base || base.index || base.userData.streetFinish) return base;
  if (cache.has(base)) return cache.get(base);
  const spec = family ? [...family.dimensions,family.wheelbase,family.trackWidth,family.wheelRadius,family.wheelWidth] : legacy[name];
  const ape = name.startsWith('ape'), bus = /^(bus|busOld|teamBus)$/.test(name);
  const scooter = /^(vespa|bummularu)/.test(name);
  if (!spec && !ape && !bus && !scooter) return base;
  const height = spec ? spec[1] : bus ? 3 : ape ? 1.62 : 1.1;
  const g = new THREE.BufferGeometry();
  const points=[], colours=[], surf=[], pivots=[], tint=[];
  const c = new THREE.Color();
  let pivot = fixed;
  function face(a,b,d,e,color,kind=SURF.plastic) {
    c.setHex(color);
    for (const v of [a,b,d,a,d,e]) {
      points.push(...v); colours.push(c.r,c.g,c.b); surf.push(kind,0);
      pivots.push(...pivot); tint.push(kind===SURF.paint ? 1 : 0);
    }
  }
  function end(x,y,z,dx,dy,color,kind) {
    const a=Math.sign(z)*dx/2,b=dy/2;
    face([x-a,y-b,z],[x+a,y-b,z],[x+a,y+b,z],[x-a,y+b,z],color,kind);
  }
  function side(x,y,z,dy,dz,color,kind) {
    const b=dy/2,a=Math.sign(x)*dz/2;
    face([x,y-b,z+a],[x,y-b,z-a],[x,y+b,z-a],[x,y+b,z+a],color,kind);
  }
  const spokes = name==='smart'? 8 : bus||ape||name.includes('van') ? 6 : 5;
  function wheel(x,z,r,b) {
    const sign = Math.sign(x), outer = x+sign*(b/2+.028);
    pivot = [r,z,z>0?1:0,x];
    const point=(a,k,depth)=>[outer+sign*depth,r+Math.cos(a)*r*k,z+Math.sin(a)*r*k];
    const shoulder = a => point(a,spec ? 1 : .96,spec ? -.028 : -.032);
    for (let j=0; j<spokes*3; j++) {
      const a=sign*j*2*Math.PI/(spokes*3), b=sign*(j+1)*2*Math.PI/(spokes*3);
      face(shoulder(a),shoulder(b),point(b,.69,0),point(a,.69,0),j%3===0?0x28292b:0x242528,SURF.sidewall);
      face(point(a,.69,0),point(b,.69,0),point(b,.56,.006),point(a,.56,.006),steel,SURF.chrome);
      face(point(a,.56,.006),point(b,.56,.006),point(b,.18,.013),point(a,.18,.013),j%3===1?bright:dark,j%3===1?SURF.steel:SURF.plastic);
    }
    side(outer+sign*.016,r,z,r*.28,r*.28,steel,SURF.chrome);
    pivot = fixed;
  }
  function plate(y,z,scale,x0=0) {
    const s = Math.sign(z);
    end(x0,y,z,.52*scale,.146*scale,dark);
    end(x0,y,z+s*.004,.49*scale,.119*scale,0xf3edda);
    for (const a of [-1,1]) end(x0+a*.222*scale,y,z+s*.006,.035*scale,.116*scale,0x264c90);
    for(let i=-3;i<=3;i++) {
      const x=x0+i*.054*scale;
      end(x,y,z+s*.007,.022*scale,.071*scale,dark);
      end(x+.008*scale,y+(i%2)*.018,z+s*.009,.013*scale,.021*scale,bright);
    }
  }
  function tread(x,z,r,b) {
    const sign=Math.sign(x);
    pivot=[r,z,z>0?1:0,x];
    const segments=spokes*3;
    const ring=(j,k)=>[x+sign*b*k,r+r*Math.cos(j*sign*2*Math.PI/segments),z+r*Math.sin(j*sign*2*Math.PI/segments)];
    for(let j=0;j<segments;j++) {
      face(ring(j,-.5),ring(j+1,-.5),ring(j+1,.5),ring(j,.5),0x161619,SURF.rubber);
      if(j*2+2<segments) face(ring(0,-.5),ring(Math.min(segments-1,j*2+3),-.5),ring(j*2+2,-.5),ring(j*2+1,-.5),dark,SURF.rubber);
    }
    pivot=fixed;
  }
  const pos=base.attributes.position, classes=base.attributes.surf;
  const keep=[];
  if (spec) {
    // Keep native seats, taxi board and emergency lights. The new shell
    // replaces the entire old exterior, including the wheels.
    for(let i=0;i<pos.count;i+=3) {
      if(classes?.getX(i)===SURF.occ ||
         (['polizia','carab','taxi'].includes(name) && Math.min(pos.getY(i),pos.getY(i+1),pos.getY(i+2))>=height-.001 &&
          Math.max(pos.getY(i),pos.getY(i+1),pos.getY(i+2))>height+.001)) keep.push(i,i+1,i+2);
    }
    streetBody(name,spec,base.userData.seats?SURF.pane:SURF.glass,face,plate,wheel,tread);
  } else if (ape) {
    // Pressed steel nose and rounded front guard of the single-wheel cab.
    const prow=(i,t)=>{
      const u=i/6, k=Math.abs(u);
      return [u*.505,.534+.029*(1-k)+t*(.347+.041*k),1.275-.346*k**1.72+.024*Math.sin(t*Math.PI)];
    };
    for(let i=-6;i<6;i++) for(let j=0;j<4;j++)
      face(prow(i,j/4),prow(i+1,j/4),prow(i+1,(j+1)/4),prow(i,(j+1)/4),0xffffff,SURF.paint);
    for(let j=0;j<12;j++) {
      const lamp=(i,k,z)=>[.134*k*Math.cos(i*Math.PI/6),.699+.105*k*Math.sin(i*Math.PI/6),z];
      face(lamp(j,1,1.297),lamp(j+1,1,1.297),lamp(j+1,.82,1.317),lamp(j,.82,1.317),steel,SURF.chrome);
      face(lamp(j,.82,1.317),lamp(j+1,.82,1.317),lamp(j+1,.01,1.33),lamp(j,.01,1.33),0xfff1c9,SURF.head);
      const fender=(i,x)=>[x,.23+.283*Math.sin(i*Math.PI/12),1.05+.287*Math.cos(i*Math.PI/12)];
      face(fender(j,-.094),fender(j,.094),fender(j+1,.094),fender(j+1,-.094),0xffffff,SURF.paint);
    }
    for(const s of [-1,1]) {
      const stile=(u,t)=>[s*(.504-.06*t)*u,.95+.62*t,.934-.4*t];
      const a=s>0?.898:1,b=s>0?1:.898;
      face(stile(a,0),stile(b,0),stile(b,1),stile(a,1),dark,SURF.rubber);
      const rail=(z,y)=>[s*(.6-(z+.12)*.096+.007),y,z];
      const near=s>0?.77:.018,far=s>0?.018:.77;
      for(const y of [.43,.487,.902])face(rail(near,y),rail(far,y),rail(far,y+.023),rail(near,y+.023),steel,SURF.steel);
      for(let j=0;j<10;j++) {
        const hub=(i,k,x)=>[s*x,.23+.226*k*Math.cos(i*s*Math.PI/5),1.05+.226*k*Math.sin(i*s*Math.PI/5)];
        face(hub(j,1,.067),hub(j+1,1,.067),hub(j+1,.6,.075),hub(j,.6,.075),dark,SURF.sidewall);
        face(hub(j,.6,.075),hub(j+1,.6,.075),hub(j+1,.01,.084),hub(j,.01,.084),steel,SURF.chrome);
      }
    }
    for(const s of [-1,1]) {
      wheel(s*.7,-.95,.25,.14);
      if (name==='apePick'||name==='apeCrate'||name==='ape') {
        side(s*.746,.852,-.86,.048,1.49,steel,SURF.chrome);
        for(let i=0;i<3;i++)side(s*.747,.537+i*.108,-.86,.018,1.38,0x434341);
        for(const z of [-1.52,-.86,-.19])side(s*.754,.678,z,.4,.047,steel,SURF.steel);
        end(s*.54,.435,-1.615,.235,.14,dark);
        end(s*.54,.443,-1.62,.2,.092,0xbf211d,SURF.tail);
        end(s*.605,.443,-1.623,.064,.092,0xed8821,SURF.amber);
      }
      end(s*.183,.824,1.263,.069,.043,0xff8f14,SURF.amber);
    }
    if(name==='apePick'||name==='apeCrate'||name==='ape') plate(.435,-1.622,.74);
    for(let j=0;j<3;j++)end(0,.79+.027*j,1.302,.205,.012,dark);
  } else if(bus) {
    // A bowed windscreen with black frit, wipers and a recessed lower skirt.
    if(name!=='teamBus') {
      for(let j=-8;j<8;j++) {
        const wrap=(i,y,o)=>[i*.138,y,5.909+(.118+o)*(1-(i/8)**4)];
        for(const [a,b,c,k] of [[.31,.4,dark,SURF.rubber],[.4,.69,0x21377b,SURF.steel],[1.13,1.25,dark,SURF.plastic],
          [1.25,1.84,0x263946,SURF.pane],[1.84,2.43,0x3b5363,SURF.pane],[2.43,2.475,dark,SURF.plastic]]) {
          face(wrap(j,a,0),wrap(j+1,a,0),wrap(j+1,b,0),wrap(j,b,0),c,k);
        }
      }
      for(const s of [-1,1]) {
        end(s*.497,1.33,6.039,.86,.023,dark);
        end(s*.84,.545,6.003,.284,.077,0xffebc0,SURF.head);
        for(const z of [3.2,-2.82])for(let j=0;j<12;j++) {
          const lip=(i,k)=>[s*1.263,.5+k*Math.sin(i*Math.PI/12),z+s*k*Math.cos(i*Math.PI/12)];
          face(lip(j,.56),lip(j+1,.56),lip(j+1,.608),lip(j,.608),dark);
        }
      }
      plate(.53,6.036,1);
    }
    for(const s of [-1,1]) {
      for(const z of [3.2,name==='teamBus'?-2.7:-2.82])wheel(s*1.08,z,name==='teamBus' ? .52:.5,name==='teamBus' ? .32:.3);
      for(let j=0;j<8;j++)side(s*1.257,1.78,-4.33+j*1.19,1.26,.041,0x25282a);
      side(s*1.259,1.13,0,.045,11.53,steel,SURF.steel);
      for(let j=0;j<6;j++)side(s*1.258,.73,-4.6+j*1.85,.055,.126,0xffa33c,SURF.amber);
    }
    for(let j=0;j<9;j++)end(0,1.12+j*.059,-5.919,1.63,.025,dark);
    plate(.643,-5.929,1);
  } else {
    for(const s of [-1,1]) {
      for(const z of [-.58,.62])wheel(s*.013,z,.22,.115);
      side(s*.215,.45,.14,.036,.60,steel,SURF.chrome);
    }
  }
  const n=spec?keep.length:pos.count, total=n+points.length/3;
  const extra={position:points,color:colours,surf,wheelPivot:pivots,tint};
  for(const [key,a] of Object.entries(base.attributes)) {
    const arr = new a.array.constructor(total*a.itemSize);
    if(spec) {
      for(let i=0;i<n;i++) for(let j=0;j<a.itemSize;j++) arr[i*a.itemSize+j]=a.array[keep[i]*a.itemSize+j];
    } else arr.set(a.array);
    if(extra[key])arr.set(extra[key],n*a.itemSize);
    g.setAttribute(key,new THREE.BufferAttribute(arr,a.itemSize,a.normalized));
  }
  const p=g.attributes.position;
  // A baked sky band above the dark sill and a cooler reflection at the
  // beltline. Windows keep the cabin shader's special depth behaviour.
  if(classes && !spec) {
    const colors=g.attributes.color;
    for(let i=0;i<n;i++) {
      const k=classes.getX(i);
      if(k!==SURF.glass && k!==SURF.pane) continue;
      const a=THREE.MathUtils.smoothstep(p.getY(i)/height,.61,.94);
      colors.setXYZ(i,.012+.115*a,.023+.177*a,.032+.206*a);
    }
  }
  g.computeVertexNormals();
  if(spec && classes) {
    const {surf,color,normal}=g.attributes;
    const {dark,wear}=bakeShade(p.array,normal.array,{ao:.52,grad:.16,dust:.14,cell:.095},{
      paint:i=>surf.getX(i)===SURF.paint,
      clean:i=>surf.getX(i)>=SURF.head && surf.getX(i)<=SURF.amber,
      bright:i=>surf.getX(i)===SURF.chrome,
    });
    for(let i=n;i<total;i++){
      const light=1-dark[i];
      color.setXYZ(i,color.getX(i)*light,color.getY(i)*light,color.getZ(i)*light);
      surf.setY(i,wear[i]);
    }
  }
  g.userData={...base.userData,streetFinish:true};
  cache.set(base,g);
  return g;
}
