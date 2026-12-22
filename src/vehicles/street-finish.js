import { vendorLoad } from './vendor-loads.js';
import { apePanels, transitPanels } from './commercial-body.js';
// Close exterior pass shared by ambient traffic, parked cars and street
// vehicles driven locally or online. Emit the traffic shader's native
// attributes so all of a model's paint colours still share a draw.
import * as THREE from 'three';
import { streetBody, looks } from './street-body.js';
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
  const ape = name.startsWith('ape'), bus = /^(bus|busOld|teamBus|tourCoach)$/.test(name);
  const scooter = /^(vespa|bummularu)/.test(name);
  if (!spec && !ape && !bus && !scooter) return base;
  const height = spec ? spec[1] : bus ? 3 : ape ? 1.62 : 1.1;
  const g = new THREE.BufferGeometry();
  const points=[], colours=[], surf=[], pivots=[], tint=[];
  const c = new THREE.Color();
  let pivot = fixed;
  function face(a,b,d,e,color,kind=SURF.plastic) {
    c.setHex(color);
    for (const v of e ? [a,b,d,a,d,e] : [a,b,d]) {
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
  const spokes = name==='smart'? 8 : bus||name.includes('van') ? 6 : name==='apeBummuli' ? 4 : 5;
  const capped = looks[name]?.cap || ape || scooter;   // plain pressed steel
  function wheel(x,z,r,b) {
    const sign = Math.sign(x), outer = x+sign*(b/2+.028);
    pivot = [r,z,z>0?1:0,scooter?0:x];
    const point=(a,k,depth)=>[outer+sign*depth,r+Math.cos(a)*r*k,z+Math.sin(a)*r*k];
    const shoulder = a => point(a,spec ? 1 : .96,spec ? -.028 : -.032);
    for (let j=0; j<spokes*3; j++) {
      const a=sign*j*2*Math.PI/(spokes*3), b=sign*(j+1)*2*Math.PI/(spokes*3);
      face(shoulder(a),shoulder(b),point(b,.69,0),point(a,.69,0),j%3===0?0x28292b:0x242528,SURF.sidewall);
      face(point(a,.69,0),point(b,.69,0),point(b,.56,.006),point(a,.56,.006),steel,SURF.chrome);
      if(capped) {
        // A pressed hubcap: slots round its rim, plain to the middle.
        face(point(a,.56,.006),point(b,.56,.006),point(b,.45,.011),point(a,.45,.011),j%3===1?dark:0xb4babd,j%3===1?SURF.plastic:SURF.steel);
        face(point(a,.45,.011),point(b,.45,.011),point(b,.18,.02),point(a,.18,.02),0xb4babd,SURF.steel);
      } else face(point(a,.56,.006),point(b,.56,.006),point(b,.18,.013),point(a,.18,.013),j%3===1?bright:dark,j%3===1?SURF.steel:SURF.plastic);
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
      // Close an odd-sided tyre fan with one triangle.
      if (j*2+3 === segments) face(ring(0,-.5),ring(j*2+2,-.5),ring(j*2+1,-.5),null,dark,SURF.rubber);
      else if (j*2+3 < segments) face(ring(0,-.5),ring(j*2+3,-.5),ring(j*2+2,-.5),ring(j*2+1,-.5),dark,SURF.rubber);
    }
    pivot=fixed;
  }
  const finishes = {
    black:[dark,SURF.rubber], silver:[steel,SURF.chrome], blue:[0x1b2f96,SURF.steel],
    orange:[0xec6d12,SURF.steel], amber:[0xf29924,SURF.amber], lamp:[0xffedcc,SURF.head],
    tail:[0xb71a19,SURF.tail], door:[0x263c46,SURF.glass], body:[0xffffff,SURF.paint],
    glass:[0x253946,base.userData.seats?SURF.pane:SURF.glass],
  };
  const emit=(mat,a,b,c,d)=>face(a,b,c,d,...finishes[mat]);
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
    apePanels(emit,false);
    vendorLoad(name,face,side,end);
    const seal=(t,h)=>[t,.986+h,.922-.645*h];
    face(seal(-.46,0),seal(.46,0),seal(.46,.028),seal(-.46,.028),dark);
    const blade=(t,h)=>[t,.999+t*.17+h,.932-(t*.17+h)*.645];
    face(blade(-.085,0),blade(.351,0),blade(.351,.024),blade(-.085,.024),dark);
    for(const s of [-1,1]) {
      const x=s*.693;
      const stem=[[s*.49,1.014,.878],[x,1.156,.878],[x,1.185,.878],[s*.49,1.043,.878]];
      face(...stem,dark);
      face(...stem.reverse(),dark);
      end(x,1.226,.898,.131,.187,dark);
      face([x+.052,1.151,.856],[x-.052,1.151,.856],[x-.052,1.301,.856],[x+.052,1.301,.856],steel,SURF.chrome);
      side(x+s*.065,1.226,.877,.187,.042,dark);
      const door=(z,h)=>[s*(.619-(z+.12)*.096),h,z];
      for(const z of [.009,.764]){
        const q=[door(z+.014,.404),door(z,.404),door(z,.943),door(z+.014,.943)];
        face(...(s>0?q:q.reverse()),dark);
      }

    }
    // Narrow fork and a rolled mudguard. The original flat hub stays
    // inside the stamped cap and its ring of ventilation slots.
    for(let i=0;i<16;i++) {
      const tyre=(j,x)=>[x,.23+.231*Math.cos(j*Math.PI/8),1.05+.231*Math.sin(j*Math.PI/8)];
      face(tyre(i,-.068),tyre(i+1,-.068),tyre(i+1,.068),tyre(i,.068),dark,SURF.rubber);
    }
    for(const s of [-1,1]) {
      side(.089*s,.343,1.05,.246,.046,steel,SURF.steel);
      for(let j=0;j<12;j++) {
        const hub=(i,r)=>[s*.091,.23+r*Math.cos(i*s*Math.PI/6),1.05+r*Math.sin(i*s*Math.PI/6)];
        face(hub(j,.102),hub(j+1,.102),hub(j+1,.063),hub(j,.063),j%2?dark:bright);
        const rim=(i,k)=>[s*.096,.23+k*Math.sin(i*Math.PI/12),1.05+s*k*Math.cos(i*Math.PI/12)];
        face(rim(j,.254),rim(j+1,.254),rim(j+1,.287),rim(j,.287),0xf3f3f3,SURF.paint);
      }
      for(const z of [-1.39,-.51])side(.761*s,.397,z,.123,.061,dark);
      end(s*.567,.402,-1.608,.169,.079,0xb62d19,SURF.tail);
    }
    if(name==='apeFrutta') {
      for(const s of [-1,1]) for(let j=0;j<3;j++){
        const z=-.28-j*.5,h=.76+j*.2;
        for(let k=0;k<3;k++)side(s*.717,.505+(h-.54)*k/3,z,.022,.43,0x643b20);
        for(const d of [-.185,.185])side(s*.72,(h+.46)/2,z+d,h-.46,.037,0xdaac69);
        // Two staggered rows of rounded produce above the slatted crates.
        for(const dx of [-.17,.17])for(const dz of [-.105,.105]) {
          const fruit=(i,r,y)=>[s*.37+dx+r*Math.cos(i*Math.PI/3),h+y,z+dz+r*Math.sin(i*Math.PI/3)];
          const color=[0xe98622,0xe5c535,0xcb3921,0x77923f,0xff9f24,0xf6c036][j*2+(s>0?1:0)];
          for(let i=0;i<6;i++){
            face(fruit(i,.116,.101),fruit(i,.086,.178),fruit(i+1,.086,.178),fruit(i+1,.116,.101),color);
            face(fruit(i,.086,.178),fruit(i,.004,.212),fruit(i+1,.004,.212),fruit(i+1,.086,.178),color);
          }
        }
      }
      for(let j=0;j<12;j++){
        const shade=(i,r,y)=>[r*Math.cos(i*Math.PI/6),y,-.85+r*Math.sin(i*Math.PI/6)];
        const col=j%2?0xf9ecd3:0xc33121;
        face(shade(j,1.256,2.232),shade(j,.008,2.496),shade(j+1,.008,2.496),shade(j+1,1.256,2.232),col);
        face(shade(j,1.256,2.232),shade(j+1,1.256,2.232),shade(j+1,1.256,2.104),shade(j,1.256,2.104),col);
      }
    }
    if(name==='apeFood'||name==='apeSfincione'){
      const food=name==='apeFood', h=food?1.92:1.475;
      for(const s of [-1,1]){
        end(s*.667,(h+.46)/2,-1.589,.036,h-.46,steel,SURF.steel);
        for(const y of [.66,h-.18])end(s*.599,y,-1.599,.144,.046,dark);
        side(s*.742,.532,-.854,.053,1.51,steel,SURF.steel);
      }
      end(0,(h+.46)/2,-1.59,.025,h-.47,dark);
      for(let i=0;i<6;i++)end(.323,.65+i*.047,-1.591,.435,.024,dark);
      if(food) for(let i=0;i<5;i++)side(.766,1.082+i*.078,-.9,.014,.66-i*.066,bright);
    }
    // Pressed steel nose and rounded front guard of the single-wheel cab.
    const prow=(i,t)=>{
      const u=i/6, k=Math.abs(u);
      return [u*.505,.534+.029*(1-k)+t*(.347+.041*k),1.275-.346*k**1.72+.024*Math.sin(t*Math.PI)];
    };
    for(let i=-6;i<6;i++) for(let j=0;j<4;j++)
      face(prow(i,j/4),prow(i+1,j/4),prow(i+1,(j+1)/4),prow(i,(j+1)/4),0xffffff,SURF.paint);
    // After the Ape 50 of the streets: a dark band across the nose with a lamp each side and the indicators at its corners, the slots of the grille
    // between them, and a broad guard of black plastic standing out over the wheel.
    const nose=(i,t,g)=>{const q=prow(i,t); return [q[0]*(1+g*.6),q[1],q[2]+g];};
    const patch=(i,j,t,T,g,color,kind)=>face(nose(i,t,g),nose(j,t,g),nose(j,T,g),nose(i,T,g),color,kind);
    for(let i=-5;i<5;i++) patch(i,i+1,.3,.64,.009,dark);
    for(const s of [-1,1]) {
      const part=(i,j,g,color,kind,t=.36,T=.58)=>s>0?patch(i,j,t,T,g,color,kind):patch(-j,-i,t,T,g,color,kind);
      part(1.25,2,.016,0xfff1c9,SURF.head); part(2,2.9,.016,0xfff1c9,SURF.head);
      part(3.05,4,.016,0xff8f14,SURF.amber); part(4,4.6,.016,0xff8f14,SURF.amber);
    }
    for(const t of [.4,.5]) { patch(-.9,0,t,t+.04,.015,0x4a4c50); patch(0,.9,t,t+.04,.015,0x4a4c50); }
    const guard=(i,k)=>{const q=prow(i,0); return [q[0]*(1+.05*k),q[1]+.03-.15*k,q[2]+.012+.075*k];};
    for(let i=-6;i<6;i+=2) face(guard(i,1),guard(i+2,1),guard(i+2,0),guard(i,0),dark);
    for(let j=0;j<12;j++) {
      const fender=(i,x)=>[x,.23+.283*Math.sin(i*Math.PI/12),1.05+.287*Math.cos(i*Math.PI/12)];
      pivot=[.23,1.05,2,0];
      face(fender(j,-.094),fender(j,.094),fender(j+1,.094),fender(j+1,-.094),dark);
      pivot=fixed;
    }
    for(const s of [-1,1]) {

      const rail=(z,y)=>[s*(.6-(z+.12)*.096+.007),y,z];
      const near=s>0?.77:.018,far=s>0?.018:.77;
      face(rail(near,.362),rail(far,.362),rail(far,.47),rail(near,.47),dark);   // the black sill
      face(rail(near,.902),rail(far,.902),rail(far,.925),rail(near,.925),steel,SURF.steel);
      pivot=[.23,1.05,1,0];
      for(let j=0;j<10;j++) {
        const hub=(i,k,x)=>[s*x,.23+.226*k*Math.cos(i*s*Math.PI/5),1.05+.226*k*Math.sin(i*s*Math.PI/5)];
        face(hub(j,1,.067),hub(j+1,1,.067),hub(j+1,.66,.075),hub(j,.66,.075),dark,SURF.sidewall);
        face(hub(j,.66,.075),hub(j+1,.66,.075),hub(j+1,.46,.08),hub(j,.46,.08),j%2?dark:0xb4babd,j%2?SURF.plastic:SURF.steel);
        face(hub(j,.46,.08),hub(j+1,.46,.08),hub(j+1,.01,.088),hub(j,.01,.088),0xb4babd,SURF.steel);
      }
      pivot=fixed;
    }
    for(const s of [-1,1]) {
      wheel(s*.7,-.95,.25,.14);
      if (['apePick','apeCrate','ape','apePol','apeBummuli'].includes(name)) {
        side(s*.746,.852,-.86,.048,1.49,steel,SURF.chrome);
        for(let i=0;i<3;i++)side(s*.747,.537+i*.108,-.86,.018,1.38,0x434341);
        for(const z of [-1.52,-.86,-.19])side(s*.754,.678,z,.4,.047,steel,SURF.steel);
        end(s*.54,.435,-1.615,.235,.14,dark);
        end(s*.54,.443,-1.62,.2,.092,0xbf211d,SURF.tail);
        end(s*.605,.443,-1.623,.064,.092,0xed8821,SURF.amber);
      }
    }
    if(['apePick','apeCrate','ape','apePol'].includes(name)) {
      for(let j=0;j<3;j++)end(0,.556+j*.111,-1.606,1.38,.036,0xdedfe0,SURF.paint);
      for(const s of [-1,1]) {
        end(s*.58,.813,-1.616,.094,.112,dark);
        end(s*.58,.827,-1.621,.071,.037,steel,SURF.chrome);
        end(s*.387,.473,-1.617,.144,.041,steel,SURF.steel);
      }
      plate(.435,-1.622,.74);
    }
    for(let j=0;j<3;j++)end(0,.79+.027*j,1.302,.205,.012,dark);
  } else if(bus) {
    const coach=name==='teamBus'||name==='tourCoach';
    transitPanels(emit,name==='busOld',coach);
    // Recessed dash and cab lining seen through the wraparound screen.
    const dash=coach?1.53:1.39;
    end(0,dash-.185,5.674,2.11,.37,dark,SURF.occ);
    face([-1.055,dash,5.674],[1.055,dash,5.674],[1.055,dash,5.343],[-1.055,dash,5.343],dark,SURF.occ);
    end(.598,dash+.046,5.552,.538,.105,0x24292f,SURF.occ);
    for(const s of [-1,1]){
      end(s*.984,coach?2.08:1.908,5.684,.05,1.283,0xf6aa29,SURF.occ);
      end(s*.972,coach?3.136:2.942,coach?5.268:5.931,.083,.034,0xffad29,SURF.amber);
    }
    if(!coach) plate(.566,name==='busOld'?6.016:6.115,1);
    for(const s of [-1,1]) {
      for(const z of [3.2,coach?-2.7:-2.82])wheel(s*1.08,z,coach ? .52:.5,coach ? .32:.3);
      for(let j=0;j<8;j++)side(s*1.257,1.78,-4.33+j*1.19,1.26,.041,0x25282a);
      side(s*1.259,1.13,0,.045,11.53,steel,SURF.steel);
      for(let j=0;j<6;j++)side(s*1.258,.73,-4.6+j*1.85,.055,.126,0xffa33c,SURF.amber);
    }
    for(let j=0;j<9;j++)end(0,1.12+j*.059,-5.919,1.63,.025,dark);
    if(!coach) {
      for(const [z,h,len] of [[2.71,3.309,3.65],[-2.15,3.269,1.84]])
        for(const s of [-1,1])for(let j=0;j<13;j++) {
          const a=z-len/2+j*len/13,b=a+len/24,x=s*.38;
          face([x-.255,h,a],[x-.255,h,b],[x+.255,h,b],[x+.255,h,a],0x50555a,SURF.steel);
        }
    }
    plate(.643,-5.929,1);
  } else {
    for(const s of [-1,1]) {
      for(const z of [-.58,.62])wheel(s*.013,z,.22,.115);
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
  if(ape) {
    for(let i=0;i<total;i++){
      const y=p.getY(i),z=p.getZ(i);
      if(z<-.145 || y<.95 || y>1.68 || Math.abs(p.getX(i))>.63) continue;
      const t=THREE.MathUtils.smoothstep(y,.95,1.57);
      p.setX(i,p.getX(i)*(1-.062*t));
    }
  }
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
