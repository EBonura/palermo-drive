// Lolli, concrete cheeks and handrails https://commons.wikimedia.org/wiki/File:Palermo_Lolli_(2016)_train_station.07.jpg
// Orleans, curved glazing https://commons.wikimedia.org/wiki/File:Palermo_Palazzo_Reale-Orleans_train_station.05.jpg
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
  Francia:[-8,-3,5,'steel'],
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
function artwork(key,name,style){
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
    if(name==='Capaci'||name==='Libertà'||name==='Lolli'){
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
    for(let i=0;i<10;i++){
      rect(160,48+i*8,96,8,'rgb('+[24+15*i,28+15*i,30+15*i].join(',')+')');
      rect(160,48+i*8,96,2,'#33383b');
    }
  });
}

function entrance(name,x,z,angle,style){
  const key='passante'+name;
  const build=()=>{
    initShared();artwork(key,name,style);
    // The garden above Orleans slopes across the landing. Keep the whole
    // run of treads over the turf, including the raised grass layer.
    let y=groundY(x,z);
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
    const wall=round?'#e6cb91':brick?'#ab765a':'#ccc9be';
    b(0,-.21,0,4,.79,5.7,brick?'#aa7257':'#99968e');
    b(0,.19,2.52,2.12,.04,.35,'#ebbf44');
    panel(key,2.12,.35,{M,p:[0,.214,2.695],rx:-PI/2,...tile(196,194,58,10)});
    // Falling treads darken under the landing. The ground stays intact.
    panel(key,2.08,4.2,{M,p:[0,.21,2.28],rx:-PI/2,...tile(161,49,94,78)});
    b(0,.73,-2.08,2.56,1.13,.24,wall);
    for(const s of [-1,1]){
      b(s*1.18,.73,.15,.27,1.15,4.7,wall);
      panel(key,4.68,1.11,{M,p:[s*1.321,.19,.15],ry:s*PI/2,...tile(1,129,254,58)});
      panel(key,4.68,1.11,{M,p:[s*1.039,.19,.15],ry:-s*PI/2,...tile(1,129,254,58)});
      b(s*1.18,1.34,.15,.32,.085,4.71,white);
      b(s*.975,.9,.66,.066,.07,3.25,rail,-.23);
      for(const t of [-.7,1.8])b(s*.98,.58,t,.055,.92,.055,rail);
      b(s*1.42,1.56,2.31,.13,3.14,.14,steel);
      if(!open&&!round){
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
    }else if(!open){
      b(0,3.19,0,3.41,.15,5.45,style==='glass'?'#84b5c1':rail);
      if(style==='glass')panel(key,3.39,5.43,{M,p:[0,3.27,2.715],rx:-PI/2,...tile(1,194,189,60)});
      for(let j=-2;j<=2;j++)b(0,3.28,j*1.23,3.46,.085,.09,steel);
    }
    if(name==='Imperatore Federico'||name==='Giachery'){
      // Pale slab with two red metro marks flanking the opening.
      b(0,3.22,2.32,4.25,.28,.68,name==='Giachery'?steel:white);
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
      }
    }
    if(name==='Porto'){
      for(const side of [-1,1]){
        panel(key,4.68,1.58,{M,p:[side*1.34,1.38,.15],ry:side*PI/2,...tile(1,129,254,58)});
        b(side*1.34,2.99,.15,.12,.08,4.68,white);
      }
    }
    b(0,2.77,2.32,3.25,.62,.14,blue);
    for(const s of [-1,1])panel(key,3.22,.60,{M,p:[0,2.47,2.32+s*.08],ry:s<0?PI:0,...tile(1,1,254,46)});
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
  return {name:'Stazione '+name,x,z,radius:6,build,walls:walls.map((a,i)=>[...a,...walls[(i+1)%4]])};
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
