// Longitudinal cab stations in metres. Rear glass foot, rear header,
// front header, cowl, belt height, roof taper and bonnet drop.
import { SURF } from './surface.js';

const sedan = [-1.53,-.91,.32,.99,.89,.18,.14];
const profiles = {
  panda: [-1.60,-1.45,.44,1.07,.93,.12,.11],
  punto: [-1.77,-1.27,.36,1.14,.91,.17,.18],
  smart: [-1.06,-.65,.34,.78,.77,.22,.19],
  van: [-2.005,-1.965,1.12,1.60,1.12,.07,.12],
  taxi: sedan, polizia: sedan, carab: sedan,
  'modern-hatch': [-1.78,-1.34,.40,1.22,.93,.17,.17],
  'compact-suv': [-1.93,-1.57,.52,1.16,1.06,.13,.08],
  'station-wagon': [-2.08,-1.77,.55,1.23,.92,.15,.16],
  'delivery-minivan': [-2.05,-1.99,.94,1.52,1.10,.08,.14],
  'city-micro': [-1.43,-1.17,.30,.86,.87,.15,.13],
  'urban-coupe': [-1.87,-.84,.25,1.13,.83,.23,.16],
  tascia: [-1.37,-.90,.17,.80,.80,.17,.10],
};

// What tells one car from another across a street: the lamps, the grille,
// the bumpers. Drawn from photographs of the cars parked and driven in
// Palermo. Every outline is [inner, outer, low, low at the outer end, high,
// high at the outer end]: across the nose from 0 in the middle to 1 at the
// corner, up it from 0 at the sill to 1 at the bonnet's edge. Above 1 the
// outline runs on over the bonnet, as the lamps of the later cars do.
//   head, tail   the lamps       wrap  how far they go round the corner (m)
//   round        a round one instead: [across, up, half width, half height]
//   pillar       lamps up the rear pillars, between these rows of the window
//   grille       openings, with the bars across the first of them
//   bumper       top of the unpainted bumper at the front and at the back
//   strip        the black strip round the bumpers and along the doors
//   bow          how far an upright tail curves out between its corners (m)
//   nose         how far the bumpers curve out between their corners (m)
//   lite         fewer cuts in the shell, for a rig that spends its triangles on a cabin
//   plate        the number plate's height at the front and at the back
export const TRIM = 0x010203;   // the bumpers' and sills' own colour, for a builder that paints them (the tascia's second colour)
export const looks = {
  // the tall one of 2003: big square lamps, red up both rear pillars
  panda: { head:[.57,1,.47,.52,.96,1.02], wrap:.12, grille:[[.30,.66,.84],[.62,.12,.33]], bars:1, strip:[.375,.455],
    tail:[.79,1,.56,.56,1,1], tailWrap:.12, pillar:[0,5], bow:.11, plate:[.25,.76], rails:true, rub:true, cap:true },
  // the big hatchback of 2005: long lamps back over the wings, a wide low mouth, lamps high in the pillars
  punto: { head:[.50,1,.64,.80,.80,1.42], wrap:.10, grille:[[.60,.13,.47],[.30,.70,.78]], bars:3, fog:true,
    pillar:[1,4], tail:[.80,1,.80,.80,1,1], tailWrap:.10, reflector:true, plate:[.50,.66], spoiler:true },
  // the little rear-engined car of the sixties
  smart: { round:[.67,.67,.172,.229], whisker:true, chrome:true, tail:[.76,.90,.50,.50,.78,.78], lid:true, plate:[.30,.36], cap:true },
  van: { head:[.63,1,.50,.52,.86,.98], wrap:.14, grille:[[.55,.52,.84],[.60,.10,.30]], bars:3, bumper:[.42,.36],
    tail:[.90,1,.40,.40,.99,.99], tailWrap:.07, doors:true, blind:true, bow:.17, amber:true, plate:[.36,.60], rub:true, cap:true },
  saloon: { head:[.50,1,.57,.62,.86,.96], wrap:.16, grille:[[.40,.56,.90],[.66,.12,.36]], bars:4, fog:true,
    tail:[.55,1,.57,.60,.93,.95], tailWrap:.20, plate:[.40,.70] },
  // the Japanese supermini: a big mouth that opens downwards, sharp lamps, rear lamps that come to a point
  'modern-hatch': { head:[.48,1,.70,.76,.80,1.24], wrap:.20, grille:[[.70,.08,.50],[.36,.70,.79]], bars:3, mouth:.72, fog:true,
    tail:[.58,1,.78,.60,.84,.99], tailWrap:.26, reflector:true, plate:[.52,.70], spoiler:true },
  // the cheap four-by-four: square lamps either side of a chrome grille, upright red ones, cladding and rails
  'compact-suv': { head:[.60,1,.55,.58,.93,.99], wrap:.14, grille:[[.55,.57,.92],[.60,.13,.38]], bars:3, bumper:[.20,.24], skid:true,
    tail:[.80,1,.44,.44,.97,.97], tailWrap:.10, bow:.09, plate:[.42,.70], rails:true, cladding:true },
  'station-wagon': { head:[.50,1,.60,.66,.86,1.05], wrap:.20, grille:[[.38,.58,.88],[.68,.12,.38]], bars:3, fog:true,
    tail:[.76,1,.60,.60,1,1], tailWrap:.16, pillar:[1,4], plate:[.40,.74], rails:true, spoiler:true },
  'delivery-minivan': { head:[.62,1,.52,.56,.93,1.10], wrap:.16, grille:[[.54,.60,.84],[.62,.12,.33]], bars:2, bumper:[.44,.38],
    tail:[.88,1,.42,.42,1,1], tailWrap:.08, doors:true, bow:.17, plate:[.37,.58], rub:true, cap:true },
  // the square city car of the nineties
  'city-micro': { head:[.54,1,.55,.56,.86,.93], wrap:.13, grille:[[.42,.56,.62],[.52,.12,.29]], bars:0, strip:[.36,.46],
    tail:[.79,1,.52,.52,.95,.95], tailWrap:.05, bow:.06, amber:true, plate:[.24,.70], rub:true, cap:true },
  // the coupe: slits for lamps and a shield that runs down through the bumper
  'urban-coupe': { head:[.44,1,.76,.84,.87,1.12], wrap:.20, grille:[[.17,.24,.93],[.72,.10,.34]], bars:4, shield:true, fog:true,
    slit:true, tail:[.42,1,.74,.72,.90,.98], tailWrap:.26, plate:[.36,.44], spoiler:true },
};
// the player's Macchina tascia (src/player/vehicle-models.js): narrow lamps under a scowling bonnet, a deep bumper
// that is nearly all mouth, two round lamps a side at the back
looks.tascia = { head:[.44,1,.70,.76,.89,.93], wrap:.13, grille:[[.36,.70,.88],[.66,.08,.36]], bars:2, slit:true, scowl:true, bumper:[.50,.46], trim:TRIM, nose:.135, lite:true,
  rounds:[[.60,.70,.115],[.84,.70,.115]], plate:[.42,.30], spoiler:true };
looks.taxi = looks.polizia = looks.carab = looks.saloon;

const paint = SURF.paint, white = 0xffffff, black = 0x16191d, metal = 0xbcc5c9;
const mix = (a,b,t) => a+(b-a)*t;
const clamp = x => Math.min(1,Math.max(0,x));

export function streetBody(name,spec,glass,face,plate,wheel,tread) {
  const [width,H,length,wb,track,r,tyre] = spec, w=width/2, l=length/2;
  const [rear,back,front,cowl,belt,taper,drop] = profiles[name] || sedan;
  const look = looks[name] || looks.saloon;
  const classic = name==='smart', cargo = name.includes('van'), suv = name==='compact-suv';
  const sleek = name==='urban-coupe' || name==='modern-hatch';
  const stripe = {taxi:0xeadfbe,polizia:0xf0f1ee,carab:0xd61d31}[name];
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
  const bow=look.bow||0, bulge=look.nose??.19, fender=look.trim??black;
  const roofW = w*(1-taper-(cargo ? .048:.069));
  const cabW = v => mix(cornerW,roofW,v)+.17*(cornerW-roofW)*Math.sin(v*Math.PI);
  const top = (u,v) => [u*cabW(1),roof+(H-roof)*(1-u*u)*(.54+.46*Math.sin(Math.PI*v)),mix(back-bow*(1-u**4),front,v)];
  // The Carabinieri's roof is white. The little car's rolls back: black canvas, below.
  const roofPaint=name==='carab'?[0xf0f0ec,SURF.steel]:[white,paint];
  // A curved roof, bonded front and back glass and the surrounding weather strips.
  // The two outer columns are the pillar and its weather strip: wider where the tail lamps stand in the pillar.
  const post=look.pillar ? .885:.94, seal=look.pillar ? .84:.89;
  const lite=look.lite;
  const us=lite?[-1,-post,-seal,-.32,.32,seal,post,1]:[-1,-post,-seal,-.62,-.32,0,.32,.62,seal,post,1];
  for (let i=1;i<us.length;i++) {
    const a=us[i-1],b=us[i];
    for(let j=0,n=lite?3:4;j<n;j++) face(top(a,j/n),top(a,(j+1)/n),top(b,(j+1)/n),top(b,j/n),
      ...(classic&&Math.abs(a+b)<1.3&&j<3?[0x24221f,SURF.rubber]:roofPaint));
  }
  // Carry rails along the curved roof on the taller estate bodies.
  if (look.rails) for(const s of [-1,1]) {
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
      mix(foot,header,v)+s*.048*crown(u)*Math.sin(v*Math.PI)-(f ? 0:bow*(1-u**4))];
    const hood=(u,t)=>[u*flank(mix(belt,endY,t*t),edge),mix(belt,endY,t*t)+crown(u)*mix(.046,.021,t),
      mix(foot,s*edge,t)+s*mix(f ? 0:bow,bulge,t)*(1-u**4)];
    const vs=lite?[0,.08,.93,1]:[0,.052,.11,.58,.91,.96,1], last=vs.length-1;
    for(let i=1;i<us.length;i++) {
      const a=s*us[i-1],b=s*us[i], k=Math.max(Math.abs(a),Math.abs(b));
      for(let j=1;j<vs.length;j++) {
        const lamp=!f&&look.pillar&&k>post&&j>look.pillar[0]&&j<=look.pillar[1]+1;
        const frame=k>post||(!lite&&(j===1||j===last)), rubber=k>seal||(lite?j!==2:j===2||j===5), blind=!f&&look.blind;
        face(windowAt(a,vs[j-1]),windowAt(b,vs[j-1]),windowAt(b,vs[j]),windowAt(a,vs[j]),
          lamp?0xb5141b:frame||blind?white:rubber?black:j===3||lite?0x243849:0x435e70,lamp?SURF.tail:frame||blind?paint:rubber?SURF.rubber:glass);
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
    } else if(!f&&look.spoiler) {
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
      return [u*flank(y,edge),y+.021*crown(u)*v,s*(edge+(bulge+.026*Math.sin(v*Math.PI))*(1-u**4)+o)];
    };
    const bands=lite?[0,look.bumper[f?0:1],1]:[0,.105,.32,.53,.93,1];
    for(let i=1;i<us.length;i++) for(let j=1;j<bands.length;j++) {
      const a=s*us[i-1], b=s*us[i], v=bands[j-1], V=bands[j];
      const trim=j===1||(j===2&&classic);
      face(nose(a,v),nose(b,v),nose(b,V),nose(a,V),trim?classic?metal:fender:white,trim?classic?SURF.chrome:SURF.plastic:paint);
    }
    // The same surface carried on over the bonnet above its front edge.
    const skin=(u,v,o)=>{
      if(v<=1) return nose(u,v,o);
      const p=hood(u,Math.max(0,1-(v-1)*(endY-sill)/Math.abs(s*edge-foot)));
      p[1]+=o;
      return p;
    };
    // A shape on the nose between two edges, given as heights along it. The
    // ends can close to a point; what crosses the bonnet's edge is folded there.
    function shape(side,from,to,lo,hi,col,mat=SURF.plastic,o=.02,n=3) {
      const ring=(q)=>{
        const p=q.filter((v,k)=>k===0||Math.abs(v[0]-q[k-1][0])+Math.abs(v[1]-q[k-1][1])>1e-5);
        if(p.length>2 && Math.abs(p[0][0]-p.at(-1)[0])+Math.abs(p[0][1]-p.at(-1)[1])<1e-5) p.pop();
        if(p.length<3) return;
        const v=p.map(([u,y])=>skin(u,y,o));
        face(v[0],v[1],v[2],v[3]||null,col,mat);
      };
      for(let j=0;j<n;j++) {
        let t=j/n,T=(j+1)/n;
        let x=side*mix(from,to,t),X=side*mix(from,to,T);
        if(s*x>s*X) { [t,T]=[T,t]; [x,X]=[X,x]; }
        const [y,Y,h,H2]=[lo(t),lo(T),hi(t),hi(T)];
        if(Math.max(h,H2)>1 && Math.min(y,Y)<1) {
          ring([[x,Math.min(y,1)],[X,Math.min(Y,1)],[X,Math.min(H2,1)],[x,Math.min(h,1)]]);
          ring([[x,Math.max(y,1)],[X,Math.max(Y,1)],[X,Math.max(H2,1)],[x,Math.max(h,1)]]);
        } else ring([[x,y],[X,Y],[X,H2],[x,h]]);
      }
    }
    const flat=v=>()=>v, line=(a,b)=>t=>mix(a,b,t);
    // Straight across, with the cuts closer together where the corners turn.
    const across=(half,y,Y,col,mat,o,n=4)=>{
      const cut=j=>{const q=2*j/n-1;return half>.7?half*Math.sign(q)*(1-(1-Math.abs(q))**1.8):half*q;};
      for(let j=0;j<n;j++) shape(1,cut(j),cut(j+1),flat(y),flat(Y),col,mat,o,1);
    };
    const oval=(side,[u,v,du,dv],k,col,mat,o)=>{
      const at=i=>skin(side*u+(f?k:-k)*du*Math.cos(i*Math.PI/5),v+k*dv*Math.sin(i*Math.PI/5),o);
      for(let j=1;j<9;j+=2) face(at(0),at(j),at(j+1),j<8?at(j+2):null,col,mat);
    };
    // Round the corner: the lamp's end on the wing, closing to its upper edge.
    function corner(side,depth,y,Y,col,mat,o) {
      const wing=(z,v)=>{ const h=mix(sill,endY,v); return [side*(flank(Math.min(h,heightAt(s*z)-.004),z)+o),h,s*z]; };
      const p=[wing(edge+o,y),wing(edge-depth,mix(y,Y,.42)),wing(edge-depth*.85,mix(y,Y,.96)),wing(edge+o,Y)];
      if(s*side>0) face(...p,col,mat); else face(...p.reverse(),col,mat);
    }
    if(look.bumper&&!lite) across(1,0,look.bumper[f?0:1],fender,SURF.plastic,.012,8);
    if(look.skid) across(.52,.02,.17,metal,SURF.steel,.026);
    if(look.strip) across(.995,...look.strip,black,SURF.plastic,.016,8);
    if(f) {
      (look.grille||[]).forEach(([half,y,Y],k)=>{
        if(look.shield&&k===0) {
          // A shield: wide at the bonnet, a point in the bumper.
          for(const side of [-1,1]) {
            shape(side,0,half,line(y,Y-.2),flat(Y),metal,SURF.chrome,.022,1);
            shape(side,0,half*.8,line(y+.07,Y-.2),flat(Y-.045),black,SURF.plastic,.03,1);
          }
        } else if(look.mouth&&k===0) {
          for(const side of [-1,1]) shape(side,0,half,flat(y),t=>t<=look.mouth?Y:Y-(t-look.mouth)*.7,black,SURF.plastic,.016,3);
        } else across(half,y,Y,black,SURF.plastic,.016);
        const bars=k===0?look.bars:look.shield?0:1;
        for(let j=1;j<=bars;j++) {
          const h=mix(y,Y,(j-.15)/(bars+.7)), wide=look.shield&&k===0 ? half*(.24+.42*(j/bars)):half*(look.mouth&&k===0 ? .8:.94);
          across(wide,h,h+.024,k===0?metal:0x4b4f55,k===0?SURF.steel:SURF.plastic,.024+(look.shield&&k===0 ? .012:0),look.shield?2:3);
        }
      });
      if(look.whisker) {
        for(const side of [-1,1]) shape(side,.03,.36,flat(.60),flat(.645),metal,SURF.chrome,.022,2);
        across(.075,.56,.70,metal,SURF.chrome,.03,1);
      } else if(!look.shield) across(.052,look.strip ? .69:.80,look.strip ? .81:.915,metal,SURF.chrome,.034,1);
      if(look.fog) for(const side of [-1,1]) {
        shape(side,.76,.93,flat(.17),flat(.36),black,SURF.plastic,.018,1);
        shape(side,.80,.895,flat(.215),flat(.315),0xe8e6da,SURF.head,.026,1);
      }
    }
    for(const side of [-1,1]) {
      if(f&&look.round) {
        oval(side,look.round,1.06,metal,SURF.chrome,.022);
        oval(side,look.round,.86,0xfff1c3,SURF.head,.04);
        oval(side,[look.round[0],.40,.062,.05],1,0xf09621,SURF.amber,.03);
        continue;
      }
      if(!f&&look.rounds) {
        for(const [u,v,r] of look.rounds) {
          const ring=[u,v,r/w,r/(endY-sill)];
          oval(side,ring,1,metal,SURF.chrome,.012);
          oval(side,ring,.80,0xb5141b,SURF.tail,.019);
          oval(side,ring,.30,0xf4ead8,SURF.head,.025);
        }
        continue;
      }
      const [from,to,y,Y,h,H2]=f?look.head:look.tail, depth=f?look.wrap:look.tailWrap;
      // a dark seat, the lens, and what is inside it
      const lid=v=>v>1?v+.03:Math.min(1,v+.022);
      shape(side,from-.014,to,line(y-.022,Y-.022),line(lid(h),lid(H2)),f?black:0x3a0f12,SURF.rubber,.011,2);
      shape(side,from,to,line(y,Y),line(h,H2),f?0xb4bcbe:0xb5141b,f?SURF.head:SURF.tail,.018,3);
      if(depth) corner(side,depth,Y,Math.min(H2,1),f?look.amber?0xe39a3c:0xaab2b4:0xb5141b,f?look.amber?SURF.amber:SURF.head:SURF.tail,.018);
      if(f&&look.scowl) shape(side,from-.03,mix(from,to,.75),line(h-.085,H2-.012),flat(.995),white,paint,.027,2);
      const at=(k)=>[mix(y,Y,k),mix(h,H2,k)];
      if(f) {
        // the bowl of the lamp and the indicator beside it
        const k=look.slit?.30:.40, [a,b]=at(k), tall=Math.min(b,.995)-a, r=Math.min(tall*(endY-sill)*.42,.085);
        oval(side,[mix(from,to,k),a+tall/2,r/w,r/(endY-sill)],1,0xfff8e4,SURF.head,.026);
        const [d,e]=at(.86);
        if(!look.amber&&!look.slit) shape(side,mix(from,to,.80),mix(from,to,.96),flat(mix(d,e,.2)),flat(Math.min(.995,mix(d,e,.75))),0xf09621,SURF.amber,.026,1);
      } else if(!classic) {
        // reversing light and indicator, low in the cluster
        const tall=H2-Y>.3, a=tall ? .12:.10, b=tall ? .88:.42;
        const [d,e]=at(.3);
        shape(side,mix(from,to,a),mix(from,to,b),flat(mix(d,e,.10)),flat(mix(d,e,tall ? .24:.42)),0xe9e4dc,SURF.plastic,.026,1);
        shape(side,mix(from,to,a),mix(from,to,b),flat(mix(d,e,tall ? .28:.50)),flat(mix(d,e,tall ? .42:.80)),0xf09621,SURF.amber,.026,1);
        if(look.reflector) shape(side,.70,.90,flat(.20),flat(.25),0xb5141b,SURF.tail,.024,1);
      }
    }
    if(!f) {
      if(look.lid) {
        // the engine's lid and its louvres
        for(let j=0;j<4;j++) across(.40-j*.02,.60+j*.075,.63+j*.075,black,SURF.plastic,.018,2);
        across(.10,.92,.965,metal,SURF.chrome,.026,1);
      } else if(look.doors) {
        // twin doors: the gap between them, hinges and a handle
        const y0=look.bumper[1]+.02;
        across(.011,y0,1+Math.abs(s*edge-foot)/(endY-sill),black,SURF.rubber,.018,1);
        for(let j=1;j<5;j++) { const q=(u,k)=>{const p=windowAt(u,(j-1+k)/4);p[2]-=.014;return p;};
          face(q(.011,0),q(-.011,0),q(-.011,1),q(.011,1),black,SURF.rubber); }
        shape(1,-.17,-.05,flat(.80),flat(.90),black,SURF.plastic,.026,1);
        for(const side of [-1,1]) for(const v of [.55,.94]) shape(side,.80,.865,flat(v-.035),flat(v+.02),black,SURF.plastic,.03,1);
      } else {
        // the handle over the plate, the gap round the tailgate and the high brake light
        across(.30,look.plate[1]+.155,look.plate[1]+.195,metal,SURF.chrome,.026,2);
        const low=look.strip?look.strip[1]+.01:Math.min(look.plate[1]-.20,.46);
        across(.76,low,low+.016,black,SURF.rubber,.018,4);
      }
      const stop=u=>{const p=top(u,0);p[1]-=look.spoiler ? .012:.022;p[2]-=look.spoiler ? .15:.012;return p;};
      if(!classic) {
        const lo=u=>{const p=stop(u);p[1]-=.024;return p;};
        face(lo(.17),lo(-.17),stop(-.17),stop(.17),0xb82a23,SURF.tail);
      }
    }
    plate(mix(sill,endY,look.plate[f?0:1]),s*(edge+bulge+(f ? .054:.05)),classic ? .72:.92);
    // Low resting wipers following the screen.
    for(const start of f?[-.784,.02]:look.blind?[]:[-.38]) {
      const blade=(j,h)=>{
        const p=windowAt(j*.17+start,.127+j*.009+h);
        p[2]+=s*.014;
        return p;
      };
      for(let j=0;j<4;j++) { const i=f?j:j+1; face(blade(i,0),blade(i+s,0),blade(i+s,.024),blade(i,.024),black); }
    }
  }
  for(const s of [-1,1]) {
    const panel=(a,b,c,d,col,mat)=>s>0?face(a,b,c,d,col,mat):face(d,c,b,a,col,mat);
    const side=(z,y,o=0)=>[s*(flank(y,z)+o),y,z];
    const jamb=classic||sleek ? .33:cargo ? .67:.51;
    const glassAt=(u,v)=>[s*cabW(v),mix(belt,roof,v),mix(...bounds(v),u)];
    const splits=lite?[0,.07,jamb-.021,jamb+.021,.945,1]:[0,.055,.074,jamb-.021,jamb+.021,.938,.961,1];
    const rows=lite?[0,.08,.93,1]:[0,.052,.11,.58,.91,.96,1];
    for(let j=1;j<rows.length;j++) for(let i=1;i<splits.length;i++) {
      const a=splits[i-1],b=splits[i],v=rows[j-1],V=rows[j];
      const frame=lite?i===1||i===5:i===1||i===7||j===1||j===6||(cargo&&i<=4);
      const seal=lite?i===3||j!==2:i===2||i===4||i===6||j===2||j===5;
      const lamp=look.pillar&&i===1&&j>look.pillar[0]&&j<=look.pillar[1]+1;
      panel(glassAt(b,v),glassAt(a,v),glassAt(a,V),glassAt(b,V),
        lamp?0xb5141b:frame?white:seal?black:j===3?0x203444:0x496379,lamp?SURF.tail:frame?paint:seal?SURF.rubber:glass);
    }
    // Curved wings surround open wheel wells. Close the returns into
    // the body behind the tyre, without capping the wheel opening.
    const run=[[-edge,sill]];
    for(const z of [-wb/2,wb/2]) {
      const R=r*1.095;
      run.push([z-R,sill]);
      for(let i=0,n=lite?8:10;i<=n;i++) {
        const a=i*Math.PI/n;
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
    // Over a wheel the first two rows follow the arch as its rolled lip; the
    // rest lie level with the doors', so the shoulder runs straight through.
    const at=([z,y],v)=>{
      const top=heightAt(z);
      if(y<=sill) return side(z,mix(y,top,v),0);
      return v===0 ? side(z,y,.022):v===.12 ? side(z,y+.04,.012):side(z,Math.max(y+.05,mix(sill,top,v)),0);
    };
    for(let j=1;j<run.length;j++){
      const a=run[j-1],b=run[j];
      const arch=a[1]>sill||b[1]>sill;
      const levels=arch?[0,.12,.64,1]:lite?[0,.12,.40,.64,1]:[0,.12,.41,.64,.87,1];
      for(let i=1;a[0]!==b[0]&&i<levels.length;i++){
        const v=levels[i-1],V=levels[i],trim=(i===1&&(suv||cargo))||(look.bumper&&i===2&&!arch&&Math.min(Math.abs(a[0]),Math.abs(b[0]))>=wb/2+r);
        panel(at(b,v),at(a,v),at(a,V),at(b,V),trim?fender:i===1?0xcdced0:white,trim?SURF.plastic:paint);
      }
      const inside=([z,y])=>[s*(w-.23),y,z];
      panel(at(a,0),at(b,0),inside(b),inside(a),black,SURF.rubber);
      // A dark liner behind the tyre keeps the sky out of the wheel well.
      if (arch && b[0]>a[0]) {
        panel(inside([b[0],sill]),inside([a[0],sill]),inside(a),inside(b),black,SURF.rubber);
      }
    }
    const patch=(a,b,y,Y,col,mat,o=.009)=>panel(side(b,y,o),side(a,y,o),side(a,Y,o),side(b,Y,o),col,mat);
    if(look.strip) for(const f of [1,-1]) {
      const y=mix(sill,heightAt(f*edge),look.strip[0]), Y=mix(sill,heightAt(f*edge),look.strip[1]), arch=wb/2+Math.sqrt(Math.max(0,(r*1.12)**2-(Math.min(y,Y)-r)**2))+.03;
      patch(Math.min(f*arch,f*edge),Math.max(f*arch,f*edge),y,Y,black,SURF.plastic,.016);
    }
    const cut=mix(rear,cowl,jamb);
    for(const z of lite?[cut,cowl-.08]:[cut,cowl-.08,rear+.12]) {
      const bottom=Math.abs(Math.abs(z)-wb/2)<r*1.24?r*2.18:sill+.065;
      for(let j=0,n=lite?3:4;j<n;j++) patch(z,z+.012,mix(bottom,belt,j/n),mix(bottom,belt,(j+1)/n),0x282931,SURF.rubber,.014);
    }
    for(const z of classic||sleek||cargo||lite?[cut+.15]:[cut+.18,rear+.35]) {
      patch(z-.105,z+.105,belt-.131,belt-.077,black,SURF.plastic,.021);
      patch(z-.085,z+.085,belt-.104,belt-.08,metal,SURF.chrome,.03);
    }
    if(stripe) for(let j=0;j<8;j++) patch(mix(-edge,edge,j/8),mix(-edge,edge,(j+1)/8),.706,.805,stripe,SURF.steel,.031);
    // Lower sill moulding and a narrow daylight strip.
    for(let j=0;j<5;j++) {
      const extent=wb/2-r*1.18;
      const a=mix(-extent,extent,j/5),b=mix(-extent,extent,(j+1)/5);
      const h=look.rub?mix(sill,belt,.40):sill+.043;   // the strip that takes the knocks of the car park, or the sill's moulding
      patch(a,b,h,h+(look.rub ? .072:.066),classic?metal:look.trim??0x23252a,classic?SURF.chrome:SURF.plastic,.019);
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
    for(let k=0,q=lite?2:1;k<8;k+=q) {
      if(!lite) panel(mirror(k,-.04),mirror(k+1,-.04),mirror(k+1,.039),mirror(k,.039),black);
      panel(mirror(k,lite?-.04:.039),mirror(k+q,lite?-.04:.039),mirror(k+q,.097),mirror(k,.097),white,paint);
      if(lite) {
        if(k) continue;
        panel(mirror(0,.097),mirror(2,.097),mirror(4,.097),mirror(6,.097),white,paint);
        panel(mirror(0,-.04),mirror(6,-.04),mirror(4,-.04),mirror(2,-.04),metal,SURF.chrome);
        continue;
      }
      if(k<3) {
        panel(mirror(0,.097),mirror(k*2+1,.097),mirror(k*2+2,.097),mirror(k*2+3,.097),white,paint);
        panel(mirror(0,-.04),mirror(k*2+3,-.04),mirror(k*2+2,-.04),mirror(k*2+1,-.04),metal,SURF.chrome);
      }
    }
  }
  face([-w+.2,sill,-edge],[w-.2,sill,-edge],[w-.2,sill,edge],[-w+.2,sill,edge],black);
}
