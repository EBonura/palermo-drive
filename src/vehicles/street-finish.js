// Close exterior pass shared by ambient traffic, parked cars and street
// vehicles driven locally or online. Emit the traffic shader's native
// attributes so all of a model's paint colours still share a draw.
import * as THREE from 'three';
import { SURF } from './surface.js';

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
  const [width,height,length,wb,track,radius,tyre] = spec || (bus ? [2.5,3,11.8,6.02,2.16,.5,.30] :
    ape ? [1.48,1.62,3.2,2,1.4,.25,.14] : [.44,1.1,1.8,1.2,0,.22,.11]);
  const w = width/2, l = length/2;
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
  function wheel(x,z,r,b) {
    const sign = Math.sign(x), outer = x+sign*(b/2+.028);
    pivot = [r,z,z>0?1:0,x];
    const point=(a,k,depth)=>[outer+sign*depth,r+Math.cos(a)*r*k,z+Math.sin(a)*r*k];
    const spokes = name==='smart'? 8 : bus||ape||name.includes('van') ? 6 : 5;
    for (let j=0; j<spokes*3; j++) {
      const a=sign*j*2*Math.PI/(spokes*3), b=sign*(j+1)*2*Math.PI/(spokes*3);
      face(point(a,.96,-.032),point(b,.96,-.032),point(b,.69,0),point(a,.69,0),j%3===0?0x28292b:0x242528,SURF.sidewall);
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
  // Find the actual light clusters on each family, including the setback of
  // the lens from a projecting bumper. Pin the lenses to the original panel.
  const pos = base.attributes.position, classes = base.attributes.surf;
  if (spec) {
    const lenses = new Map(), plates = new Map();
    const col = base.attributes.color;
    for(let i=0; classes && i<pos.count; i++) {
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
      if (classes.getX(i)!==SURF.plastic || col.getX(i)<.27 || Math.abs(z)<l*.88 || y>.96 || Math.abs(x)>w-.08) continue;
      const sign=Math.sign(z);
      if (!plates.has(sign)) plates.set(sign,new THREE.Box3());
      plates.get(sign).expandByPoint(new THREE.Vector3(x,y,z));
    }
    for(let i=0; classes && i<pos.count; i++) {
      const kind=classes.getX(i);
      if(kind!==SURF.head && kind!==SURF.tail) continue;
      const x=pos.getX(i), y=pos.getY(i), z=pos.getZ(i);
      if(Math.abs(z)<l*.73 || y>height*.88) continue;
      const key=2*Math.sign(z)+Math.sign(x);
      if(!lenses.has(key)) lenses.set(key,new THREE.Box3());
      lenses.get(key).expandByPoint(new THREE.Vector3(x,y,z));
    }
    for(const [key,box] of lenses) {
      const a=box.min,b=box.max,x=(a.x+b.x)/2,y=(a.y+b.y)/2;
      const sign=Math.sign(key), z=(sign>0?b.z:a.z)+sign*.009;
      const dx=b.x-a.x,dy=b.y-a.y;
      if(dx<.06||dx>.68||dy<.05||dy>.8) continue;
      end(x,y,z,dx+.027,dy+.029,dark);
      end(x,y,z+sign*.004,dx,dy,sign>0?0xe4dac0:0xbd2421,sign>0?SURF.head:SURF.tail);
      end(x,y+dy*.26,z+sign*.008,dx*.93,dy*.17,sign>0?0xffffed:0xff6f50,sign>0?SURF.head:SURF.tail);
      end(x+Math.sign(x)*dx*.37,y,z+sign*.01,dx*.19,dy*.86,0xea8b21,SURF.amber);
      for(let j=-2;j<=1;j++)end(x+j*dx*.14,y,z+sign*.011,.009,dy*.9,sign>0?steel:0x872220);
    }
    // Keep the wheels articulated on the player's version of a street car.
    for(const s of [-1,1]) {
      for(const z of [-wb/2,wb/2]) wheel(s*track/2,z,radius,tyre);
      side(s*(w+.009),.26,0,.075,wb-2*radius-.12,dark);
      side(s*(w+.012),.31,0,.016,wb-2*radius-.12,steel,SURF.chrome);
    }
    const compact = name==='smart';
    for(const s of [-1,1]) {
      const z=s*(l+.026);
      end(0,.303,z,width*.84,.089,dark);
      end(0,.33,z+s*.005,width*.82,.018,steel,SURF.chrome);
      const old = plates.get(s);
      if (old && old.max.x-old.min.x < .68 && old.max.y-old.min.y<.21) {
        const a=old.min,b=old.max;
        plate((a.y+b.y)/2, (s>0?b.z:a.z)+s*.012,Math.min(1.16,(b.x-a.x)/.46),(a.x+b.x)/2);
      } else if (!compact) plate(.447,z+s*.014,1);
      // Rounded bumper returns, shaded lower edge and a body-coloured lip.
      const half=w*.94;
      for (let i=0;i<10;i++) {
        const at=(j,h,off)=> {
          const u=s*(j/5-1);
          return [u*half,h,z+s*(off-.063*u**4)];
        };
        face(at(i,.218,-.013),at(i+1,.218,-.013),at(i+1,.27,.019),at(i,.27,.019),0x323337);
        face(at(i,.27,.019),at(i+1,.27,.019),at(i+1,.342,.016),at(i,.342,.016),0xffffff,SURF.paint);
        face(at(i,.342,.016),at(i+1,.342,.016),at(i+1,.371,-.054),at(i,.371,-.054),0xffffff,SURF.paint);
      }
    }
    if(!compact && !name.includes('van')) {
      end(0,.658,l+.021,width*.415,.159,dark);
      for(let j=-2;j<=2;j++) end(0,.66+j*.028,l+.024,width*.39,.009,0x555e63,SURF.steel);
      end(0,.66,l+.031,.105,.098,steel,SURF.chrome);
      end(0,.66,l+.034,.074,.068,0x263742);
    }
    // Rolled arch highlights define the haunches even on dark paint.
    for (const s of [-1,1]) for(const z of [-wb/2,wb/2]) {
      const edge = (j,k,off) => {
        const a = Math.PI*j/10;
        return [s*(w+off),radius+Math.sin(a)*radius*k,z+s*Math.cos(a)*radius*k];
      };
      for(let j=0;j<10;j++) {
        face(edge(j,1.06,.013),edge(j+1,1.06,.013),edge(j+1,1.14,.014),edge(j,1.14,.014),dark);
        face(edge(j,1.14,.014),edge(j+1,1.14,.014),edge(j+1,1.23,-.018),edge(j,1.23,-.018),0xffffff,SURF.paint);
      }
    }
    if(name.includes('van')) {
      for(const s of [-1,1]) {
        for(let i=0;i<3;i++)side(s*(w+.006),1.07+i*.24,-.63,.038,1.82,0xffffff,SURF.paint);
        end(s*.15,1.05,-l-.02,.042,1.12,steel,SURF.chrome);
        for(const y of [.61,1.43]) end(s*.15,y,-l-.032,.12,.044,dark);
      }
    }
  } else if (ape) {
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
      end(s*.183,.824,1.254,.069,.043,0xff8f14,SURF.amber);
    }
    if(name==='apePick'||name==='apeCrate'||name==='ape') plate(.435,-1.622,.74);
    for(let j=0;j<3;j++)end(0,.79+.027*j,1.26,.205,.012,dark);
  } else if(bus) {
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
  const n=pos.count, total=n+points.length/3;
  const extra={position:points,color:colours,surf,wheelPivot:pivots,tint};
  for(const [key,a] of Object.entries(base.attributes)) {
    const arr = new a.array.constructor(total*a.itemSize);
    arr.set(a.array);
    if(extra[key])arr.set(extra[key],a.array.length);
    g.setAttribute(key,new THREE.BufferAttribute(arr,a.itemSize,a.normalized));
  }
  const p=g.attributes.position;
  if(spec) {
    // Draw in the square corners and roll the shoulders towards the roof.
    // The same continuous map seats the glass, trim and light lenses.
    for(let i=0;i<total;i++) {
      const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
      const shoulder=THREE.MathUtils.smoothstep(y,height*.63,height);
      const edge=THREE.MathUtils.smoothstep(Math.abs(z),l-.49,l);
      p.setXYZ(i,x*(1-.047*edge-.043*shoulder),y,z*(1-.016*shoulder));
    }
  }
  // A baked sky band above the dark sill and a cooler reflection at the
  // beltline. Windows keep the cabin shader's special depth behaviour.
  if(classes) {
    const colors=g.attributes.color;
    for(let i=0;i<n;i++) {
      const k=classes.getX(i);
      if(k!==SURF.glass && k!==SURF.pane) continue;
      const a=THREE.MathUtils.smoothstep(p.getY(i)/height,.61,.94);
      colors.setXYZ(i,.012+.115*a,.023+.177*a,.032+.206*a);
    }
  }
  g.computeVertexNormals();
  g.userData={...base.userData,streetFinish:true};
  cache.set(base,g);
  return g;
}
