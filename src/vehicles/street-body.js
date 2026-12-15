// Longitudinal cab stations in metres. Rear glass foot, rear header,
// front header, cowl, belt height, roof taper and bonnet drop.
import { SURF } from './surface.js';

const sedan = [-1.53,-.91,.32,.99,.89,.18,.14];
const profiles = {
  panda: [-1.59,-1.31,.48,1.08,.90,.13,.16],
  punto: [-1.79,-1.39,.38,1.03,.88,.16,.15],
  smart: [-1.06,-.65,.34,.78,.77,.22,.19],
  van: [-2.00,-1.91,1.68,1.99,1.04,.09,.03],
  taxi: sedan, polizia: sedan, carab: sedan,
  'modern-hatch': [-1.76,-1.17,.42,1.24,.94,.20,.23],
  'compact-suv': [-1.91,-1.39,.54,1.22,1.04,.16,.12],
  'station-wagon': [-2.08,-1.77,.39,1.13,.94,.15,.16],
  'delivery-minivan': [-2.04,-1.86,.62,1.46,1.11,.09,.19],
  'city-micro': [-1.41,-1.03,.42,1.02,.87,.19,.18],
  'urban-coupe': [-1.87,-.84,.25,1.13,.83,.23,.16],
};

const paint = SURF.paint, white = 0xffffff, black = 0x16191d, metal = 0xbcc5c9;
const mix = (a,b,t) => a+(b-a)*t;
const clamp = x => Math.min(1,Math.max(0,x));

export function streetBody(name,spec,glass,face,plate,wheel,tread) {
  const [width,H,length,wb,track,r,tyre] = spec, w=width/2, l=length/2;
  const [rear,back,front,cowl,belt,taper,drop] = profiles[name] || sedan;
  const classic = name==='smart', cargo = name.includes('van'), suv = name==='compact-suv';
  const sleek = name==='urban-coupe' || name==='modern-hatch';
  const stripe = {taxi:0xeadfbe,polizia:0x164aa3,carab:0xd61d31}[name];
  const edge = l-.21, sill=suv ? .27:classic ? .197:.219;
  // Roll the rocker in, swell over the axles and break the shoulder at
  // the belt. The arch cut and the door skins use the same section.
  function flank(y,z) {
    const v=clamp((y-sill)/(belt-sill));
    const bulge=clamp(1-Math.abs(Math.abs(z)-wb/2)/(.6+r));
    return w*(.892+.077*Math.sin(v*2.85))+.025*bulge*Math.sin(Math.PI*v)*clamp((edge-Math.abs(z))/.28);
  }
  const rearDrop=classic ? .16:stripe ? .072:.035;
  const heightAt = z => {
    const front=z>cowl;
    const t=front?(z-cowl)/(edge-cowl):z<rear?(rear-z)/(edge+rear):0;
    return belt-(front?drop:rearDrop)*t*t;
  };
  const cornerW = flank(belt,0);
  const roof = H-(classic ? .16:sleek ? .108:.085);
  const bounds = v => [mix(rear,back,v),mix(cowl,front,v)];
  // The glass should lean in continuously above the shoulder, even on
  // the upright van. Limit the bow relative to each roof's inset.
  const roofW = w*(1-taper-(cargo ? .048:.069));
  const cabW = v => mix(cornerW,roofW,v)+.17*(cornerW-roofW)*Math.sin(v*Math.PI);
  const top = (u,v) => [u*cabW(1),roof+(H-roof)*(1-u*u)*(.54+.46*Math.sin(Math.PI*v)),mix(back,front,v)];
  // A curved roof, bonded front and back glass and the surrounding weather strips.
  const us=[-1,-.94,-.89,-.65,-.33,0,.33,.65,.89,.94,1];
  for (let i=1;i<us.length;i++) {
    const a=us[i-1],b=us[i];
    for(let j=0;j<4;j++) face(top(a,j/4),top(a,(j+1)/4),top(b,(j+1)/4),top(b,j/4),white,paint);
  }
  // Carry rails along the curved roof on the taller estate bodies.
  if (suv || name==='station-wagon' || name==='panda') for(const s of [-1,1]) {
    const rail=(i,u,h)=>{
      const p=top(s*(.79+u*.068),.052+i*.11);
      p[1]+=h+(i===0||i===8?-.016:.048);
      return p;
    };
    for(let j=0;j<8;j++) {
      const a=s>0?j:j+1, b=a+s;
      face(rail(a,0,.03),rail(b,0,.03),rail(b,1,.03),rail(a,1,.03),metal,SURF.steel);
      for(const u of [0,1]) {
        const x=u?a:b,y=u?b:a;
        face(rail(y,u,0),rail(x,u,0),rail(x,u,.03),rail(y,u,.03),black);
      }
      face(rail(a,1,0),rail(b,1,0),rail(b,0,0),rail(a,0,0),black);
    }
  }
  for(const s of [-1,1]) {
    const f=s>0, foot=f?cowl:rear, header=f?front:back;
    const endY=belt-(f?drop:rearDrop);
    const crown = u => 1-u*u;
    const windowAt=(u,v)=>[u*cabW(v),mix(belt,roof,v)+crown(u)*mix(.046,(H-roof)*.54,v),
      mix(foot,header,v)+s*.048*crown(u)*Math.sin(v*Math.PI)];
    const hood=(u,t)=>[u*flank(mix(belt,endY,t*t),edge),mix(belt,endY,t*t)+crown(u)*mix(.046,.021,t),
      mix(foot,s*edge,t)+s*t*.19*(1-u**4)];
    const vs=[0,.052,.11,.58,.91,.96,1];
    for(let i=1;i<us.length;i++) {
      const a=s*us[i-1],b=s*us[i], k=Math.max(Math.abs(a),Math.abs(b));
      for(let j=1;j<vs.length;j++) {
        const frame=k>.94||j===1||j===6, rubber=k>.89||j===2||j===5;
        face(windowAt(a,vs[j-1]),windowAt(b,vs[j-1]),windowAt(b,vs[j]),windowAt(a,vs[j]),
          frame?white:rubber?black:j===3?0x243849:0x435e70,frame?paint:rubber?SURF.rubber:glass);
      }
      for(let j=0;j<3;j++) {
        const band=f&&name==='polizia'&&k<=.33;
        face(hood(a,j/3),hood(a,(j+1)/3),hood(b,(j+1)/3),hood(b,j/3),band?stripe:white,band?SURF.steel:paint);
      }
    }
    if(f&&!cargo) {
      // Pressed bonnet folds taper towards the grille.
      for(const side of [-1,1]) for(let j=0;j<3;j++) {
        const fold=(i,k)=>{
          if(side<0) i++;
          const p=hood(side*(.65-.032*i+k*.048),i/3);
          p[1]+=.008+(k===0 ? .016:0);
          return p;
        };
        for(const k of [-1,0])face(fold(j,k),fold(j+side,k),fold(j+side,k+1),fold(j,k+1),white,paint);
      }
    } else if(!f&&!stripe&&!classic&&!cargo) {
      const lip=(u,y,z)=>{
        const p=top(u,0);
        p[1]+=y;p[2]+=z;
        return p;
      };
      for(let j=0;j<8;j++) {
        const a=j*.235-.94,b=a+.235;
        face(lip(a,.026,.05),lip(b,.026,.05),lip(b,.01,-.143),lip(a,.01,-.143),white,paint);
        face(lip(b,.01,-.143),lip(a,.01,-.143),lip(a,-.027,-.143),lip(b,-.027,-.143),black);
        face(lip(b,-.027,-.143),lip(a,-.027,-.143),lip(a,-.034,.02),lip(b,-.034,.02),black);
      }
    }
    // Wrap the bumper and light clusters around the corners.
    const nose=(u,v,o=0)=> {
      const y=mix(sill,endY,v);
      return [u*flank(y,edge),y+.021*crown(u)*v,s*(edge+(.19+.026*Math.sin(v*Math.PI))*(1-u**4)+o)];
    };
    const bands=[0,.105,.32,.53,.93,1];
    for(let i=1;i<us.length;i++) for(let j=1;j<bands.length;j++) {
      const a=s*us[i-1], b=s*us[i], v=bands[j-1], V=bands[j];
      const trim=j===1||(j===2&&(suv||cargo||classic||name==='punto'));
      face(nose(a,v),nose(b,v),nose(b,V),nose(a,V),trim?classic?metal:black:white,trim?classic?SURF.chrome:SURF.plastic:paint);
    }
    function inset(a,b,y,Y,col,mat=SURF.plastic,o=.015,angle=0) {
      const at=(u,v)=>nose(s*u,v+angle*Math.abs(u),o);
      for(let j=0;j<4;j++) {
        const x=mix(a,b,j/4),X=mix(a,b,(j+1)/4);
        face(at(x,y),at(X,y),at(X,Y),at(x,Y),col,mat);
      }
    }
    if(f) {
      const intake=sleek ? .71:classic ? .34:.63;
      inset(-intake,intake,.15,.43,black);
      if(!classic) for(let j=-5;j<=5;j++) inset(j*.105-.008,j*.105+.008,.18,.40,0x52565c,SURF.plastic,.022);
      if(!classic) {
        inset(-.45,.45,.54,.88,black);
        for(let j=0;j<3;j++)inset(-.415,.415,.59+j*.10,.61+j*.10,metal,SURF.steel,.024);
      }
    }
    for(const side of [-1,1]) {
      const slope=sleek ? .30:.065, h=sleek ? .41:.54;
      const lens=(a,b,y,Y,c,m,o)=>inset(side*a,side*b,y,Y,c,m,o,slope);
      if(classic&&f) {
        const point=(j,k,o)=>nose(side*.67+k*.172*Math.cos(j*Math.PI/6),.67+k*.229*Math.sin(j*Math.PI/6),o);
        for(let j=0;j<12;j++){
          face(point(j,1,.022),point(j+1,1,.022),point(j+1,.82,.035),point(j,.82,.035),metal,SURF.chrome);
          face(point(j,.82,.035),point(j+1,.82,.035),point(j+1,.01,.058),point(j,.01,.058),0xfff1c3,SURF.head);
        }
      } else {
        const left=side>0 ? .48:.94,right=side>0 ? .94:.48;
        lens(left,right,h,h+.29,black,SURF.rubber,.026);
        lens(left+.025*side,right-.025*side,h+.033,h+.252,f?0xffedca:0xbb1a22,f?SURF.head:SURF.tail,.036);
        lens(side>0 ? .79:.90,side>0 ? .90:.79,h+.054,h+.225,0xf09621,SURF.amber,.047);
        lens(left+.025*side,right-.025*side,h+.19,h+.223,f?white:0xff5241,f?SURF.head:SURF.tail,.05);
      }
    }
    if(!f) {
      // Inset tailgate release and high brake light.
      inset(-.39,.39,.66,.718,black,SURF.rubber,.019);
      inset(-.36,.36,.685,.707,metal,SURF.chrome,.024);
      inset(-.16,.16,.805,.88,0x6d7779,SURF.chrome,.024);
      if(!classic) inset(-.22,.22,.93,.972,0xb82a23,SURF.tail,.023);
    } else {
      for(const a of [-1,1]) {
        const low=a<0?-.895:.71;
        inset(low,low+.185,.21,.38,black,SURF.rubber,.026);
        inset(low+.03,low+.155,.26,.334,0xe4d9bf,SURF.head,.034);
      }
      inset(-.054,.054,.62,.777,metal,SURF.chrome,.032);
      inset(-.038,.038,.642,.754,0x23334b,SURF.plastic,.04);
    }
    // Low resting wipers following the screen.
    for(const start of f?[-.784,.02]:[-.38]) {
      const blade=(j,h)=>{
        const p=windowAt(j*.17+start,.127+j*.009+h);
        p[2]+=s*.014;
        return p;
      };
      for(let j=0;j<4;j++) { const i=f?j:j+1; face(blade(i,0),blade(i+s,0),blade(i+s,.024),blade(i,.024),black); }
    }
    plate(sill+(endY-sill)*(f ? .30:.50),s*(l+.051),classic ? .76:.94);
  }
  for(const s of [-1,1]) {
    const panel=(a,b,c,d,col,mat)=>s>0?face(a,b,c,d,col,mat):face(d,c,b,a,col,mat);
    const side=(z,y,o=0)=>[s*(flank(y,z)+o),y,z];
    const jamb=classic||sleek ? .33:cargo ? .67:.51;
    const glassAt=(u,v)=>[s*cabW(v),mix(belt,roof,v),mix(...bounds(v),u)];
    const splits=[0,.055,.074,jamb-.021,jamb+.021,.938,.961,1];
    const rows=[0,.052,.11,.58,.91,.96,1];
    for(let j=1;j<rows.length;j++) for(let i=1;i<splits.length;i++) {
      const a=splits[i-1],b=splits[i],v=rows[j-1],V=rows[j];
      const frame=i===1||i===7||j===1||j===6||(cargo&&i<=4);
      const seal=i===2||i===4||i===6||j===2||j===5;
      panel(glassAt(b,v),glassAt(a,v),glassAt(a,V),glassAt(b,V),
        frame?white:seal?black:j===3?0x203444:0x496379,frame?paint:seal?SURF.rubber:glass);
    }
    // Curved wings surround open wheel wells. Close the returns into
    // the body behind the tyre, without capping the wheel opening.
    const run=[[-edge,sill]];
    for(const z of [-wb/2,wb/2]) {
      const R=r*1.095;
      run.push([z-R,sill]);
      for(let i=0;i<=10;i++) {
        const a=i*Math.PI/10;
        run.push([z-R*Math.cos(a),r+R*Math.sin(a)]);
      }
      run.push([z+R,sill]);
      tread(s*track/2,z,r,tyre);
      wheel(s*track/2,z,r,tyre);
    }
    run.push([edge,sill]);
    // Align the wing with the three bonnet sections, including over an arch.
    for(const foot of [rear,cowl]) for(let j=0;j<3;j++) {
      const z=mix(foot,Math.sign(foot)*edge,j/3);
      const i=run.findIndex(p=>p[0]>=z);
      if(i<=0 || Math.abs(run[i][0]-z)<.001) continue;
      const [a,y]=run[i-1], [b,Y]=run[i];
      run.splice(i,0,[z,mix(y,Y,(z-a)/(b-a))]);
    }
    const at=([z,y],v)=>side(z,mix(y,heightAt(z),v),v===0&&y>sill ? .022:0);
    for(let j=1;j<run.length;j++){
      const a=run[j-1],b=run[j];
      const arch=a[1]>sill||b[1]>sill;
      const levels=arch?[0,.12,.64,1]:[0,.12,.41,.64,.87,1];
      for(let i=1;i<levels.length;i++){
        const v=levels[i-1],V=levels[i],trim=i===1&&(suv||cargo);
        // Both edges of a vertical arch return meet at the same belt point.
        if (V===1 && a[0]===b[0]) {
          const tip=at(a,V);
          if (s>0) face(at(b,v),at(a,v),tip,null,white,paint);
          else face(tip,at(a,v),at(b,v),null,white,paint);
          continue;
        }
        panel(at(b,v),at(a,v),at(a,V),at(b,V),trim?black:i===1?0xcdced0:white,trim?SURF.plastic:paint);
      }
      const inside=([z,y])=>[s*(w-.23),y,z];
      panel(at(a,0),at(b,0),inside(b),inside(a),black,SURF.rubber);
      // A dark liner behind the tyre keeps the sky out of the wheel well.
      if (arch && b[0]>a[0]) {
        panel(inside([b[0],sill]),inside([a[0],sill]),inside(a),inside(b),black,SURF.rubber);
      }
    }
    const patch=(a,b,y,Y,col,mat,o=.009)=>panel(side(b,y,o),side(a,y,o),side(a,Y,o),side(b,Y,o),col,mat);
    const cut=mix(rear,cowl,jamb);
    for(const z of [cut,cowl-.08,rear+.12]) {
      const bottom=Math.abs(Math.abs(z)-wb/2)<r*1.24?r*2.18:sill+.065;
      for(let j=0;j<4;j++) patch(z,z+.012,mix(bottom,belt,j/4),mix(bottom,belt,(j+1)/4),0x282931,SURF.rubber,.014);
    }
    for(const z of classic||sleek||cargo?[cut+.15]:[cut+.18,rear+.35]) {
      patch(z-.105,z+.105,belt-.131,belt-.077,black,SURF.plastic,.021);
      patch(z-.085,z+.085,belt-.104,belt-.08,metal,SURF.chrome,.03);
    }
    if(stripe) for(let j=0;j<8;j++) patch(mix(-edge,edge,j/8),mix(-edge,edge,(j+1)/8),.706,.805,stripe,SURF.steel,.031);
    // Lower sill moulding and a narrow daylight strip.
    for(let j=0;j<5;j++) {
      const extent=wb/2-r*1.18;
      const a=mix(-extent,extent,j/5),b=mix(-extent,extent,(j+1)/5);
      patch(a,b,sill+.043,sill+.109,classic?metal:0x23252a,classic?SURF.chrome:SURF.plastic,.019);
      patch(a,b,belt-.033,belt-.018,metal,SURF.chrome,.021);
    }
    if(cargo) {
      for(let j=0;j<3;j++) {
        const v=.26+j*.2;
        const rib=(u,h)=>{const p=glassAt(u,h);p[0]+=s*.013;return p;};
        panel(rib(.59,v),rib(.12,v),rib(.12,v+.033),rib(.59,v+.033),0xabafb0,paint);
      }
    }
    // Streamlined mirror housings with a contrasting reflective back.
    const mirror=(k,z)=>{
      const size=z>.04 ? .54:1;
      return [s*(cornerW+.055+.105*size*Math.cos(k*Math.PI/4)),belt+.082+.072*size*Math.sin(k*Math.PI/4),cowl-.25+z];
    };
    for(let k=0;k<8;k++) {
      panel(mirror(k,-.04),mirror(k+1,-.04),mirror(k+1,.039),mirror(k,.039),black);
      panel(mirror(k,.039),mirror(k+1,.039),mirror(k+1,.097),mirror(k,.097),white,paint);
      if(k<3) {
        panel(mirror(0,.097),mirror(k*2+1,.097),mirror(k*2+2,.097),mirror(k*2+3,.097),white,paint);
        panel(mirror(0,-.04),mirror(k*2+3,-.04),mirror(k*2+2,-.04),mirror(k*2+1,-.04),metal,SURF.chrome);
      }
    }
  }
  face([-w+.2,sill,-edge],[w-.2,sill,-edge],[w-.2,sill,edge],[-w+.2,sill,edge],black);
}
