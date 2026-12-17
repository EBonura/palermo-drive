// Via Roma / Giovanni da Procida. Mapillary 2098460533640389.
// Paint one bay at a time, then unwrap across the surveyed curved footprint.
// No photography or extra material is loaded at runtime.
export function romaBay(g, random, shop) {
  const box = (x,y,w,h,c) => { g.fillStyle=c; g.fillRect(x,y,w,h); };
  const fade = (x,y,w,h,a,b) => {
    const l=g.createLinearGradient(x,y,x,y+h);
    l.addColorStop(0,a); l.addColorStop(1,b); box(x,y,w,h,l);
  };
  // Reserve the bottom quarter of the upper tile for two street plaques.
  g.save();
  if(!shop) g.scale(1,.75);
  box(0,0,256,256,shop?'#ebe7e6':'#ddd6d2');
  for (let i=0;i<256;i+=24) {
    box(0,i,256,1.5,'#82776b'); box(0,i+2,256,1,'#fff8e6');
    box((i%48?32:208),i,1,24,'#867b724d');
  }
  if (shop) {
    box(0,181,256,75,'#ada59d'); box(0,180,256,3,'#716861');
    box(0,227,256,29,'#796e67');
    fade(0,227,256,29,'#544f4b00','#251e1ad9');
    for(let i=0;i<256;i+=43) {
      box(i,182,1,74,'#45434279');
      fade(i+2,190,7,63,'#302e2a00','#302e2a61');
    }
    for(let i=0;i<500;i++) box(random()*256,181+random()*75,random()*5,random()*9,'#251b1820');
  }
  for(let i=0;i<4200;i++) box(random()*256,random()*256,2,1,'#422f2110');
  fade(0,0,256,54,'#241a18a8','#37262000');
  const y=shop?35:41, h=shop?221:192;
  box(53,y-11,150,h+18,'#938474'); box(56,y-10,144,h+14,'#e4d8c6');
  box(62,y-5,132,h+9,'#bbae9e'); box(66,y,124,h,'#2b2725');
  fade(73,y+6,110,h-9,shop?'#4b5f60':'#232426',shop?'#98988b':'#454441');
  if (shop) {
    fade(78,41,100,206,'#334046','#829192');
    box(88,55,67,122,'#e2ead9');box(94,95,38,75,'#88984e');
    for(let i=0;i<10;i++)box(95+i*4,96,1,70,'#bac076');
    g.textAlign='center';g.fillStyle='#232625';g.font='bold 11px serif';g.fillText('CARLA FERRONI',128,81,95);
    for(const x of [93,146]){
      box(x-3,133,6,11,'#e0dbca');box(x-6,124,12,12,'#eee9de');
      box(x-10,143,20,30,'#ebe7db');box(x-11,173,22,33,'#3f4c59');
    }
    g.fillStyle='#fff12c';g.font='italic bold 25px sans-serif';g.fillText('SALDI',129,160);
    box(73,190,110,60,'#34444183');
    box(75,211,106,3,'#373634');
    for(const x of [86,123,165])fade(x,44,7,10,'#fff9cf','#fff9cf00');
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
    // Dark inward shutters and a pleated café curtain behind deep mouldings.
    box(78,150,100,74,'#cdc7bc');
    for(let i=0;i<14;i++)box(80+i*7,151,3,73,'#948f87');
    for(const x of [42,184]){
      box(x,33,30,199,'#8e8277');
      box(x+2,33,23,199,'#e1d6c8');
      box(x+7,34,3,199,'#fff4e5');
      box(x+17,35,3,197,'#ac9c89');
    }
    box(75,46,12,176,'#17191a');box(167,46,12,176,'#17191a');
    box(88,46,2,176,'#9daca6');box(162,46,2,176,'#9daca6');
    box(48,26,160,5,'#786a59');box(48,24,160,3,'#eee1c9');
    box(50,232,156,7,'#e1d5c1');fade(49,239,158,13,'#20181380','#20181300');
  }
  g.restore();
  if (!shop) {
    g.save();
    box(0,192,256,64,'#c8bab0');
    box(2,197,130,54,'#26313d');box(5,200,124,48,'#d9dfe1');
    g.textAlign='center';g.fillStyle='#232635';g.font='bold 15px sans-serif';
    g.fillText('VIA G. DA',67,218);g.fillText('PROCIDA',67,238);
    box(136,197,118,54,'#703d32');
    g.fillStyle='#fff4e9';g.font='bold 12px sans-serif';
    g.fillText('Chiesa della',177,220);g.fillText('Martorana',177,235);
    g.font='bold 24px sans-serif';g.fillText('→',235,231);
    g.restore();
  }
}

export function romaCorner(chunk, b, L, C, ground, boxAt) {
  const mesh=chunk.m, rail=chunk.r;
  const stone=C('#fffaff'), pale=C('#ded5d0'), dark=C('#f9efdf');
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
    const [footX,,footZ]=ring(i,.09,0,0,0,1);
    boxAt(mesh,footX,footZ,.32,.22,a,ground+6.67,ground+7.67,pale,.78);
    boxAt(mesh,footX,footZ,.37,.26,a,ground+6.72,ground+6.81,pale,.9);
    boxAt(mesh,x,z,.56,.28,a,ground+7.34,ground+7.58,pale,.86);
    boxAt(mesh,x,z,.71,.34,a,ground+7.56,ground+7.84,stone,.94);
  }
  // The two panels share the bay atlas with the upper windows.
  function plaque(x,z,y,w,h,u0,u1) {
    boxAt(mesh,x,z,w,.09,0,ground+y,ground+y+h,C('#39373d'),1);
    const v=(dx,dy,u,v)=>[x+dx,ground+y+dy,z-.05,u,v,1];
    mesh.q(v(-w/2,0,u1,.025),v(w/2,0,u0,.025),v(w/2,h,u0,.22),v(-w/2,h,u1,.22),0,0,-1,L.procida_upper,stone);
  }
  plaque(267.1,92.48,3.67,1.65,.46,.54,.99);
  const iron=C('#262c32');
  boxAt(mesh,270.2,91.6,.066,.066,0,ground-.65,ground+4.8,iron,1);
  boxAt(mesh,271.23,91.6,2.10,.06,0,ground+4.73,ground+4.8,iron,1);
  plaque(271.53,91.6,4.22,1.45,.47,.01,.51);
  // Thin circular restriction sign, double sided and batched into the wall.
  boxAt(mesh,264.14,91.84,.066,.066,0,ground-.4,ground+3.24,iron,1);
  const red=C('#d72438'), white=C('#f6f3ee');
  boxAt(mesh,264.14,91.79,.46,.06,0,ground+2.62,ground+2.84,white,1);
  for(let j=0;j<12;j++){
    const p=(r,i,z)=>[264.14+r*Math.cos(i*Math.PI/6),ground+3.24+r*Math.sin(i*Math.PI/6),z,0,0,1];
    mesh.t(p(0,j,91.78),p(.34,j,91.78),p(.34,j+1,91.78),0,0,-1,L.blank,red);
    mesh.t(p(0,j,91.77),p(.25,j,91.77),p(.25,j+1,91.77),0,0,-1,L.blank,white);
    mesh.t(p(0,j,91.79),p(.34,j+1,91.79),p(.34,j,91.79),0,0,1,L.blank,iron);
  }
  const top=26.8;
  for(let i=0;i<11;i++) {
    const dx=path[i+1][0]-path[i][0], dz=path[i+1][1]-path[i][1], len=Math.hypot(dx,dz);
    const nx=dz/len,nz=-dx/len;
    const panel=(lo,hi,d,layer,color,u=0,v=1,out=mesh,k=1) => {
      const baseV=layer===L.procida_upper ? .265 : 0;
      out.q(ring(i,d,lo,u,baseV,k),ring(i+1,d,lo,v,baseV,k),ring(i+1,d,hi,v,1,1),ring(i,d,hi,u,1,1),nx,0,nz,layer,color);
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
        panel(y+3.7,y+4.61,.67,L.rail_b,dark,0,.86,rail);
        panel(y+4.59,y+4.66,.68,L.blank,pale);
      }
    }
    ledge(top-.23,.47,.23);
    mesh.t(ring(i,0,top,0,0,1),ring(i+1,0,top,1,0,1),[266.5,ground+top,96.8,.5,1,1],0,1,0,L.blank,pale);
  }
  mesh.t(ring(11,0,top,0,0,1),ring(0,0,top,1,0,1),[266.5,ground+top,96.8,.5,1,1],0,1,0,L.blank,pale);
}
