// Lolli, concrete cheeks and handrails https://commons.wikimedia.org/wiki/File:Palermo_Lolli_(2016)_train_station.07.jpg
// Orleans, curved glazing https://commons.wikimedia.org/wiki/File:Palermo_Palazzo_Reale-Orleans_train_station.05.jpg
// Steel access halls and mesh gates seen from the street
// https://commons.wikimedia.org/wiki/File:Palermo_Francia_train_station.06.jpg
// https://commons.wikimedia.org/wiki/File:Palermo_San_Lorenzo_train_station.05.jpg
// https://palermo.mobilita.org/2024/07/05/foto-apre-de-gasperi-sul-passante-ferroviario-di-palermo/
// Francia, blue boards and brick paving https://www.archilovers.com/projects/34857/stazione-metropolitana-francia-palermo-gallery?210177
import {begin,end,box,frame,panel,groundY,initShared,defMat,PI} from './lmc-kit.js';
import {TREE_CLEAR,WEED_CLEAR} from '../props/tree-clear.js';

// Approximate street furniture. Integer metre adjustments from the mapped
// access points keep a 4.3 x 6 m rectangle clear of asphalt and buildings.
// Heading in sixteenths of a turn, local +z points out towards the street.
const layouts={
  Fiera:[13,-5,1,'steel'],
  'Imperatore Federico':[0,7,13,'open'],
  Lolli:[2,0,2,'open'],
  'San Lorenzo Colli':[0,0,14,'steel'],
  'Tommaso Natale':[-10,-3,11,'brick'],
  // Put the flight under its hall, clear of the adjacent track bed.
  Francia:[-3,-5,5,'steel'],
  'Palazzo Reale-Orleans':[-10,-5,9,'round'],
  Vespri:[3,-6,2,'glass'],
  Guadagna:[6,1,8,'steel'],
  Politeama:[0,0,13,'open'],
  Porto:[-4,2,13,'steel'],
  Capaci:[-1,-2,3,'steel'],
  'De Gasperi':[-8,-11,6,'glass'],
  Giachery:[3,-3,6,'open'],
  'Libertà':[-3,-4,1,'glass']
};
const steel='#53616b', rail='#cdd5d6', white='#f7f4e8', blue='#143264';

// A single sign sheet per stop, including the vending machine and route map.
function artwork(key,name,style,hall){
  defMat(key,256,256,[1,1],g=>{
    const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h);};
    rect(0,0,256,128,blue);
    g.fillStyle=white;g.textAlign='center';g.font='bold 24px Arial';
    g.fillText(name,140,33,214);
    rect(7,10,21,23,white);rect(10,13,15,10,blue);
    for(const x of [10,21]){rect(x,26,4,4,blue);rect(x,32,4,5,white);}
    rect(0,48,80,80,'#939da1');rect(3,51,74,11,'#c63125');
    rect(16,68,47,28,'#203442');rect(19,71,41,22,'#89cbde');
    rect(19,71,41,6,'#194674');rect(8,108,41,6,'#172a34');
    rect(55,101,13,17,steel);rect(56,102,11,4,'#c4e685');
    rect(82,48,76,80,white);
    for(let i=0;i<3;i++){
      const x=91+i*22;
      rect(x,56,4,61,['#1865ac','#bf6547','#369173'][i]);
      for(let j=0;j<5;j++){
        rect(x-2,57+j*13,8,5,steel);rect(x+8,57+j*13,8,2,steel);
      }
    }
    g.fillStyle=white;g.font='bold 7px Arial';
    g.fillText('BIGLIETTI',40,60);
    // A side elevation shares the existing sign sheet, including the
    // coping shadow and a darker splash course along the foot.
    const brick=style==='brick',round=style==='round';
    rect(0,128,256,60,brick?'#d1b49a':'#9e9d97');
    const step=brick?6:20;
    for(let y=0;y<60;y+=step){
      const width=brick?15:64;
      for(let x=(y/step)%2?-width/2:0;x<256;x+=width){
        const k=Math.floor(x/width+y/step+3)%3;
        rect(x,128+y,width-1,step-1,brick?['#ae6750','#bb7660','#a95d40'][k]:
          round?['#ecce99','#dec08a','#e8c992'][k]:['#cccac3','#d0cdc3','#c4c4bb'][k]);
      }
    }
    rect(0,128,256,4,'#302a2140');rect(0,179,256,9,'#4c4945');
    // Repeat the finishes on both faces of the existing access walls.
    if(name==='Lolli'){
      // Stone outer cheek, polished coping and staggered travertine joints.
      rect(0,128,256,60,'#706e6e');
      for(let row=0;row<4;row++)for(let i=0;i<6;i++){
        const x=i*51-(row%2)*23;
        rect(x,130+row*14,50,13,['#8c8986','#a29b92','#969290'][(i+row)%3]);
      }
      rect(0,129,256,3,'#e8e5de');
    }
    if(name==='Imperatore Federico'){
      rect(0,128,256,60,'#e8e4d8');
      for(let i=0;i<256;i+=4)rect(i,129,1,58,'#b5b2ac');
      rect(0,179,256,9,'#696965');
    }
    if(name==='Tommaso Natale'){
      rect(0,128,256,59,'#eccb7d');
      for(const y of [129,137,178])rect(0,y,256,4,'#db9275');
      for(const x of [6,116,226])rect(x,128,5,51,'#ebaa8f');
    }
    if(name==='Politeama'){
      rect(0,128,256,52,'#9cbbbf');rect(0,151,256,28,'#71929b');
      for(let x=1;x<256;x+=51)rect(x,128,2,52,'#dee6e7');
    }
    if(name==='Porto'){
      rect(0,128,256,55,'#dad1bd');
      for(let x=2;x<256;x+=5)rect(x,129,2,53,'#928a76');
    }
    if(name==='Capaci'||name==='Libertà'){
      rect(0,129,256,8,'#525359');
      for(let x=7;x<256;x+=42)rect(x,130,28,4,'#fff9db');
    }
    if(name==='De Gasperi'||name==='San Lorenzo Colli'||name==='Francia'){
      rect(0,139,256,8,'#284979');
      for(let x=12;x<256;x+=72)rect(x,141,36,2,white);
    }
    if(name==='Palazzo Reale-Orleans'){
      for(let x=5;x<256;x+=51){
        rect(x,137,40,34,'#e6ddc7');rect(x+2,139,36,30,'#495052');
      }
    }
    const glass=g.createLinearGradient(0,192,0,255);
    glass.addColorStop(0,'#91b1c0');glass.addColorStop(.48,'#536a7b');
    glass.addColorStop(.5,'#394d5b');glass.addColorStop(1,'#637985');
    rect(0,192,192,64,glass);
    for(let x=0;x<192;x+=32)rect(x,192,2,64,steel);
    rect(0,229,192,2,'#c6dde5');
    rect(194,192,62,64,'#edbf3f');
    for(let y=193;y<256;y+=6)for(let x=195;x<256;x+=6){
      rect(x,y+1,3,3,'#aa792a');rect(x,y,3,2,'#ffe480');
    }
    // The walkable stairs no longer need the painted flight. Use that
    // corner of the same sheet for steel lattice and station wayfinding.
    if(hall){
      rect(160,48,96,80,'#565e62');
      for(let y=49;y<127;y+=4)rect(160,y,96,1,'#889295');
      for(let x=161;x<255;x+=3)rect(x,48,1,80,'#bfc3c2');
      for(const y of [49,86,124])rect(160,y,96,3,'#dddeda');
      rect(160,50,96,1,'#faf8ec');
      if(name==='De Gasperi'){
        rect(225,48,31,80,'#535e69');
        g.fillStyle='#f12e3f';g.font='900 26px Arial';g.fillText('M',240,72);
        g.save();g.translate(244,125);g.rotate(-PI/2);
        g.textAlign='left';g.fillStyle=white;g.font='bold 10px Arial';
        g.fillText(name,0,0,48);g.restore();
      }
    }else for(let i=0;i<10;i++){
      rect(160,48+i*8,96,8,'rgb('+[24+15*i,28+15*i,30+15*i].join(',')+')');
      rect(160,48+i*8,96,2,'#33383b');
    }
  });
}

function entrance(name,x,z,angle,style){
  const key='passante'+name;
  const francia=name==='Francia', colli=name==='San Lorenzo Colli', gasperi=name==='De Gasperi';
  // Local x follows the pavement. The roofs, steelwork and collisions
  // share these dimensions. Compress Colli to fit beside the live tracks.
  const hall=francia ? {left:-21,right:17,back:-2.76,front:9.82,posts:[-20,-14,-8,-2.4,2.4,7,11.5,16]} :
    colli ? {left:-6.5,right:5.8,back:-1.8,front:3.34,posts:[-6,-2.32,2.32,5.3]} :
    gasperi ? {left:-4.5,right:3.7,back:-2.72,front:4.3,posts:[-4,-2.22,2.22,3.2]} : null;
  // At De Gasperi the garden covers one half of the paved approach.
  const datum=()=>groundY(x,z)+(gasperi ? .135 : 0);
  const build=()=>{
    initShared();artwork(key,name,style,hall);
    // The garden above Orleans slopes across the landing. Keep the whole
    // run of treads over the turf, including the raised grass layer.
    let y=datum();
    if(style==='round'){
      for(const a of [-1,0,1])for(const t of [-2,0,2.6]){
        const [px,pz]=p(a,t);
        y=Math.max(y,groundY(px,pz)+.08);
      }
    }
    const M=frame(x,y,z,Math.sin(angle),Math.cos(angle));
    begin(y);
    const b=(a,h,t,w,d,l,c,rx=0)=>box('flat',w,d,l,{M,p:[a,h-d/2,t],c,rx});
    const tile=(u,v,w,h)=>({uvk:[w/256,h/256],uvo:[u/256,1-(v+h)/256]});
    const open=style==='open', round=style==='round', brick=style==='brick';
    const lolli=name==='Lolli', metro=name==='Imperatore Federico', fiera=name==='Fiera';
    const stepped=lolli||metro||fiera||!!hall;
    const wall=round?'#e6cb91':brick?'#ab765a':'#ccc9be';
    // Keep the street intact. The first two risers lead to the tactile
    // landing. The visible flight drops back into the slab, above terrain.
    if(stepped){
      b(0,-.13,0,4,.5,5.7,'#99968e');
      if(hall){
        // Lift the paving above the grass beside the cut, without a
        // vertical lip higher than the first step on the downhill side.
        const width=francia?4.5:colli?11.8:7.8;
        b(0,-.22,.48,width,.67,6.82,'#b6b2a7');
        if(!francia){
          for(let a=-3;a<=3;a++)b(a,.119,3.2,.018,.008,1.34,'#817e76');
          b(0,.12,3.27,1.62,.01,1.23,'#676863');
        }
      }
      b(0,.17,2.56,2.1,.12,.57,'#c9c7c1');
      b(0,.29,2.08,2.1,.24,.48,'#ddd9cb');
      // The slab and cheeks hide the underside and ends of each step.
      const stone=['#d8d3c9','#c2bdb3','#a9a59e','#888785','#696b70','#515459','#41444b','#30333a'];
      for(let i=0;i<stone.length;i++){
        const top=.39-i*(hall ? .03 : .037), front=1.84-i*.47;
        panel('flat',2.1,.47,{M,p:[0,top,front],rx:-PI/2,c:stone[i]});
        panel('flat',2.1,.037,{M,p:[0,top-.037,front-.47],ry:PI,c:stone[i]});
      }
      panel(key,2.08,.32,{M,p:[0,.414,2.26],rx:-PI/2,...tile(196,194,58,10)});
    }else{
      b(0,-.21,0,4,.79,5.7,brick?'#aa7257':'#99968e');
      b(0,.19,2.52,2.12,.04,.35,'#ebbf44');
      panel(key,2.12,.35,{M,p:[0,.214,2.695],rx:-PI/2,...tile(196,194,58,10)});
      // Falling treads darken under the landing. The ground stays intact.
      panel(key,2.08,4.2,{M,p:[0,.21,2.28],rx:-PI/2,...tile(161,49,94,78)});
    }
    b(0,.73,-2.08,2.56,1.13,.24,wall);
    for(const s of [-1,1]){
      b(s*1.18,.73,.15,.27,1.15,4.7,wall);
      panel(key,4.68,1.11,{M,p:[s*1.321,.19,.15],ry:s*PI/2,...tile(1,129,254,58)});
      if(lolli)b(s*1.037,.737,.15,.022,1.12,4.68,white);
      else panel(key,4.68,1.11,{M,p:[s*1.039,.19,.15],ry:-s*PI/2,...tile(1,129,254,58)});
      b(s*1.18,1.34,.15,.32,.085,4.71,white);
      if(stepped){
        for(const h of [1.07,.74])b(s*.96,h,.23,.058,.058,4.18,rail,-.079);
        for(const t of [-1.64,.22,2.14])b(s*.96,.65+.079*t,t,.055,.84,.055,rail);
      }else{
        b(s*.975,.9,.66,.066,.07,3.25,rail,-.23);
        for(const t of [-.7,1.8])b(s*.98,.58,t,.055,.92,.055,rail);
      }
      b(s*1.42,1.56,2.31,.13,3.14,.14,steel);
      if(!open&&!round&&!hall){
        for(const t of [-2.33,-.12])b(s*1.42,1.55,t,.13,3.1,.14,steel);
        b(s*1.59,3.02,0,.19,.24,5.43,steel);
        b(s*.9,2.99,.3,.1,.06,3.37,white);
      }
    }
    if(round){
      for(let j=-3;j<=3;j++){
        const a=j*PI/7;
        const fan=(h,r,w,d,l,c)=>box('flat',w,d,l,{M,p:[Math.sin(a)*r,h-d/2,-Math.cos(a)*r],ry:-a,c});
        fan(1.67,1.76,.8,2.94,.11,'#415467');
        panel(key,.79,2.89,{M,p:[Math.sin(a)*1.82,.22,-Math.cos(a)*1.82],ry:PI-a,...tile(2,194,28,60)});
        fan(1.7,1.83,.10,3.13,.13,wall);
        fan(3.24,1.83,.93,.29,.35,wall);
        fan(3.47,1.86,.96,.15,.47,steel);
      }
      b(0,3.42,.4,3.47,.17,4.35,steel);
    }else if(hall){
      const {left,right,back,front,posts}=hall;
      const width=right-left, mid=(left+right)/2, length=front-back, zc=(front+back)/2;
      const silver='#d0d2cb', iron='#7f898d';
      b(mid,3.53,zc,width,.17,length,silver);
      // A dark inset soffit and the longitudinal beams read against the sky.
      b(mid,3.43,zc,width-.26,.055,length-.25,'#6d7678');
      for(const t of [back+.42,front-.42]){
        b(mid,3.29,t,width-.08,.19,.17,iron);
        for(const u of posts)b(u,1.20,t,.16,4.18,.16,silver);
      }
      for(const u of posts)b(u,3.39,zc,.125,.14,length-.06,steel);
      for(const side of [-1,1]){
        b(side*.86,francia ? 3.2 : 3.305,zc,.095,.05,length-1.16,'#fff8e6');
      }
      // Side screens at the rear of the hall, clear of the central opening.
      const screen=back+.42;
      for(let j=1;j<posts.length;j++){
        const a=posts[j-1], next=posts[j];
        if(a<0 && next>0)continue;
        const w=next-a, centre=(a+next)/2;
        b(centre,.14,screen,w,1.46,.12,iron);
        for(const d of [-1,1])panel(key,w-.14,1.68,{M,p:[centre,.82,screen+d*.068],
          ry:d<0?PI:0,...tile(161,49,62,78)});
      }
      if(francia){
        // Dark cross beams below the steel sheet, above the gate.
        for(const t of [.2,2.39,4.58,6.77])b(mid,3.27,t,width-.2,.11,.085,steel);
        // Full-width access from the footway. The original building
        // outline was a solid warehouse across this entire opening.
        for(const side of [-1,1]){
          b(side*10,2.95,front-.16,6.2,.68,.14,blue);
          panel(key,6.12,.64,{M,p:[side*10,2.63,front-.076],...tile(1,1,254,46)});
        }
      }
      if(gasperi){
        b(2.55,1.59,4.15,.68,3.35,.21,steel);
        for(const side of [-1,1])panel(key,.65,2.84,{M,p:[2.55,.4,4.15+side*.116],
          ry:side<0?PI:0,...tile(226,49,29,78)});
      }
    }else if(!open){
      b(0,3.19,0,3.41,.15,5.45,style==='glass'?'#84b5c1':rail);
      if(style==='glass')panel(key,3.39,5.43,{M,p:[0,3.27,2.715],rx:-PI/2,...tile(1,194,189,60)});
      for(let j=-2;j<=2;j++)b(0,3.28,j*1.23,3.46,.085,.09,steel);
    }
    if(metro){
      // Shallow ribbed entrance hall inside the surveyed pavement width.
      b(0,3.31,.09,4.24,.21,5.35,white);
      for(const s of [-1,1]){
        b(s*1.99,1.69,-.14,.17,3.08,4.88,wall);
        panel(key,4.86,3.06,{M,p:[s*2.082,.17,-.14],ry:s*PI/2,...tile(1,129,254,58)});
        b(s*1.79,1.68,2.29,.62,3.05,.37,white);
        b(s*1.36,1.41,2.24,.11,2.58,.13,'#2c3036');
        b(s*1.79,2,2.485,.52,.55,.02,'#b1232b');
        for(const dir of [-1,1]){
          b(s*1.79+dir*.165,2,2.51,.063,.38,.02,white);
          box('flat',.068,.22,.02,{M,p:[s*1.79,1.97,2.51],rz:-dir*.74,c:white});
        }
      }
      b(0,3.2,2.61,4.23,.51,.35,white);
      panel(key,4.22,.49,{M,p:[0,2.96,2.79],...tile(1,129,254,15)});
      b(0,1.74,-2.2,3.86,2.94,.14,'#45433e');
    }else if(name==='Giachery'){
      // Pale slab with two red metro marks flanking the opening.
      b(0,3.22,2.32,4.25,.28,.68,steel);
      for(const side of [-1,1]){
        const u=side*1.8;
        b(u,1.6,2.31,.59,3,.37,white);
        for(const dir of [-1,1]){
          b(u+dir*.18,2,2.52,.07,.48,.04,'#b2272c');
          box('flat',.07,.3,.04,{M,p:[u,1.99,2.52],rz:-dir*.64,c:'#b2272c'});
        }
      }
    }
    if(name==='Tommaso Natale'){
      b(0,3.43,0,3.75,.22,5.66,'#df9679');
      for(const side of [-1,1])b(side*1.42,1.59,2.31,.19,3.09,.18,'#32604f');
    }
    if(name==='Vespri'||name==='Fiera'||name==='Guadagna'){
      for(const side of [-1,1]){
        b(side*1.65,3.16,0,.25,.28,5.59,name==='Guadagna'?white:rail);
        b(side*1.42,2.65,1.93,.09,1.02,.10,steel,.78);
        if(fiera){
          // Board faces the pavement so it is readable from either approach.
          b(side*1.58,2.63,0,.10,.52,2.85,blue);
          panel(key,2.79,.49,{M,p:[side*1.64,2.385,0],ry:side*PI/2,...tile(1,1,254,46)});
        }
      }
    }
    if(name==='Porto'){
      for(const side of [-1,1]){
        panel(key,4.68,1.58,{M,p:[side*1.34,1.38,.15],ry:side*PI/2,...tile(1,129,254,58)});
        b(side*1.34,2.99,.15,.12,.08,4.68,white);
      }
    }
    const signZ=metro?2.51:fiera?2.57:hall?2.42:2.32;
    b(0,2.77,signZ,metro?2.97:3.25,.62,.14,blue);
    for(const s of [-1,1])panel(key,metro?2.94:3.22,.60,{M,p:[0,2.47,signZ+s*.08],ry:s<0?PI:0,...tile(1,1,254,46)});
    // At Federico the two side fixtures would sit inside the hall walls.
    if(metro)return end('Stazione '+name);
    b(-1.69,1.02,1.69,.57,1.72,.56,steel);
    panel(key,.55,.97,{M,p:[-1.69,.86,1.981],...tile(1,49,78,78)});
    b(1.68,1.49,1.75,.57,.98,.13,blue);
    panel(key,.51,.87,{M,p:[1.68,1.05,1.83],...tile(83,49,74,78)});
    b(1.68,.73,1.75,.085,1.12,.10,steel);
    return end('Stazione '+name);
  };
  const p=(a,t)=>[x+a*Math.cos(angle)+t*Math.sin(angle),z-a*Math.sin(angle)+t*Math.cos(angle)];
  const r=style==='round'?1.77:1.39;
  const walls=[[-r,-2.1],[r,-2.1],[r,2.27],[-r,2.27]].map(args=>p(...args));
  TREE_CLEAR.push([x,z,3.8]);WEED_CLEAR.push([x,z,3.5]);
  const site={name:'Stazione '+name,x,z,radius:6,build,walls:walls.map((a,i)=>[...a,...walls[(i+1)%4]])};
  if(hall){
    const {left,right,back,front,posts}=hall;
    const segment=(u,v,t)=>site.walls.push([...p(u,t),...p(v,t)]);
    const rear=back+.42;
    const opening=posts.findIndex(a=>a>0);
    segment(posts[0],posts[opening-1],rear);
    segment(posts[opening],posts[posts.length-1],rear);
    for(const u of posts)segment(u-.08,u+.08,front-.42);
    if(gasperi){
      segment(2.21,2.89,4.15);
      WEED_CLEAR.push([...p(0,3.6),3]);
    }
    site.radius=Math.ceil(Math.hypot(-left,front));
    const roof=[...p(left,back),...p(right,back),...p(right,front),...p(left,front)];
    site.landingSurfaces=()=>[[roof,datum()+3.615]];
  }
  return site;
}

export function undergroundStations(stations){
  const out=[];
  for(const s of stations){
    if(!s.underground)continue;
    const name=s.name.replace(/^Palermo /,'');
    // Notarbartolo already has its own surveyed station building.
    if(!layouts[name])continue;
    const [dx,dz,heading,style]=layouts[name];
    out.push(entrance(name,s.x+dx,s.z+dz,heading*PI/8,style));
  }
  return out;
}
