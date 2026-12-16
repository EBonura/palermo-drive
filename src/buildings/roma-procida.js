// Via Roma / Giovanni da Procida. Mapillary 2098460533640389.
// Paint one bay at a time, then unwrap across the surveyed curved footprint.
// No photography or extra material is loaded at runtime.
export function romaBay(g, random, shop) {
  const box = (x,y,w,h,c) => { g.fillStyle=c; g.fillRect(x,y,w,h); };
  const fade = (x,y,w,h,a,b) => {
    const l=g.createLinearGradient(x,y,x,y+h);
    l.addColorStop(0,a); l.addColorStop(1,b); box(x,y,w,h,l);
  };
  box(0,0,256,256,shop?'#ded8ce':'#d3c3b1');
  for (let i=0;i<256;i+=24) {
    box(0,i,256,1.5,'#82776b'); box(0,i+2,256,1,'#fff8e6');
    box((i%48?32:208),i,1,24,'#867b724d');
  }
  if (shop) {
    box(0,181,256,75,'#ada59d'); box(0,180,256,3,'#716861');
    box(0,227,256,29,'#796e67');
    for(let i=0;i<500;i++) box(random()*256,181+random()*75,random()*5,random()*9,'#251b1820');
  }
  for(let i=0;i<4200;i++) box(random()*256,random()*256,2,1,'#422f2110');
  fade(0,0,256,54,'#241a18a8','#37262000');
  const y=shop?35:41, h=shop?221:192;
  box(53,y-11,150,h+18,'#938474'); box(56,y-10,144,h+14,'#e4d8c6');
  box(62,y-5,132,h+9,'#bbae9e'); box(66,y,124,h,'#2b2725');
  fade(73,y+6,110,h-9,shop?'#4b5f60':'#232426',shop?'#98988b':'#454441');
  if (shop) {
    box(83,48,91,163,'#a6a995');box(87,50,82,152,'#c9c9b7');
    for(let i=0;i<12;i++)box(89+i*6,51,2,151,'#55594920');
    g.textAlign='center';g.fillStyle='#353a39';g.font='bold 12px serif';g.fillText('MODA',128,78);
    g.fillStyle='#dbe242';g.font='bold 24px sans-serif';g.fillText('SALDI',128,164);
    box(73,190,110,60,'#34444183');
    // Reflected cornice and windows across the glass.
    g.save();g.transform(1,-.16,0,1,0,24);
    for(let j=0;j<2;j++) {
      box(74,58+94*j,108,6,'#e6ffff38');
      for(let i=0;i<3;i++) box(79+35*i,69+94*j,20,49,'#28393830');
    }
    g.restore();
    box(72,40,8,216,'#353e3d');box(174,40,8,216,'#353e3d');
    box(82,39,3,210,'#dbe8de70');box(167,39,2,212,'#fffdea50');
  } else {
    box(78,131,100,94,'#a09687');box(83,134,90,88,'#49453f');
    for(let i=0;i<12;i++)box(84+i*7,135,3,84,'#817971');
    box(124,46,6,180,'#17191a');
    for(const x of [30,194]) {
      box(x,40,31,196,'#44382e');box(x+2,40,27,191,'#65594c');
      for(let i=45;i<230;i+=5)box(x+4,i,23,2,'#312c25');
    }
    box(48,26,160,5,'#786a59');box(48,24,160,3,'#eee1c9');
    box(50,232,156,7,'#e1d5c1');fade(49,239,158,13,'#20181380','#20181300');
  }
}

export function romaCorner(chunk, b, L, C, ground, boxAt) {
  const mesh=chunk.m, rail=chunk.r;
  const stone=C('#fff5ec'), pale=C('#dfcfc1'), dark=C('#77675d');
  // Eleven chords, three bays. End points are shared with the rear wing.
  const path=[9,10,11,0,1,2,3,4,5,6,7,8].map(i=>[b.p[i*2],b.p[i*2+1]]);
  const ring = (i,d,y,u,v,k) => {
    const [x,z]=path[i], s=1+d/4.1;
    return [266.5+(x-266.5)*s,ground+y,96.8+(z-96.8)*s,u,v,k];
  };
  // Carved brackets under the projecting stone balcony.
  for (const i of [1,3,4,7,8,10]) {
    const [x,,z]=ring(i,.23,0,0,0,1);
    const a=Math.atan2(z-96.8,x-266.5);
    boxAt(mesh,x,z,.56,.24,a,ground+7.39,ground+7.86,pale,.8);
    boxAt(mesh,x,z,.71,.34,a,ground+7.70,ground+7.84,stone,.94);
  }
  // Small brown direction board above the shop, and its pale arrow.
  boxAt(mesh,266.4,92.53,1.96,.12,.03,ground+3.76,ground+4.11,C('#71382e'),1);
  boxAt(mesh,265.92,92.44,.55,.045,.03,ground+3.91,ground+3.96,stone,1);
  for (const side of [-1,1]) {
    const y=ground+3.93;
    mesh.t([265.51,y,92.40,0,0,1],[265.71,y+side*.12,92.40,0,1,1],[265.71,y,92.40,1,0,1],0,0,-1,L.blank,stone);
  }
  const top=26.8;
  for(let i=0;i<11;i++) {
    const dx=path[i+1][0]-path[i][0], dz=path[i+1][1]-path[i][1], len=Math.hypot(dx,dz);
    const nx=dz/len,nz=-dx/len;
    const panel=(lo,hi,d,layer,color,u=0,v=1,out=mesh,k=1) => {
      out.q(ring(i,d,lo,u,0,k),ring(i+1,d,lo,v,0,k),ring(i+1,d,hi,v,1,1),ring(i,d,hi,u,1,1),nx,0,nz,layer,color);
    };
    const ledge=(y,d,h) => {
      panel(y,y+h,d,L.blank,pale,0,1,mesh,.67);
      for(const side of [-1,1]){
        const t=side>0?y+h:y;
        mesh.q(ring(i,0,t,0,0,.52),ring(i+1,0,t,1,0,.52),ring(i+1,d,t,1,1,1),ring(i,d,t,0,1,1),0,side,0,L.blank,pale);
      }
    };
    const u=(11-i)*3/11;
    panel(-.25,4.35,0,L.procida_shop,stone,u,u-3/11,mesh,.76);
    ledge(4.24,.16,.13);
    for(let floor=0;floor<6;floor++){
      const y=4.37+floor*3.7;
      panel(y,y+3.7,0,L.procida_upper,stone,u,u-3/11,mesh,.93);
      if(floor%2===0){
        ledge(y+3.47,.71,.23);
        panel(y+3.7,y+4.61,.67,L.rail_r,dark,0,.65,rail);
        panel(y+4.59,y+4.66,.68,L.blank,pale);
      }
    }
    ledge(top-.23,.47,.23);
    mesh.t(ring(i,0,top,0,0,1),ring(i+1,0,top,1,0,1),[266.5,ground+top,96.8,.5,1,1],0,1,0,L.blank,pale);
  }
  mesh.t(ring(11,0,top,0,0,1),ring(0,0,top,1,0,1),[266.5,ground+top,96.8,.5,1,1],0,1,0,L.blank,pale);
}
