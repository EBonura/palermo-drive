// Run from the repo root with tools/build dependencies installed.
// Linear RGB multipliers. A neutral gutter keeps adjacent materials out of distant mips.
import {createRequire} from 'node:module';
const sharp=createRequire(new URL('../build/package.json',import.meta.url))('sharp');
let seed=4305;
const rand=()=> (seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;
const grid=Float32Array.from({length:65536},()=>rand()-.5);
function noise(x,y){
  const u=Math.floor(x),v=Math.floor(y),a=x-u,b=y-v;
  const at=(i,j)=>grid[(i&255)+256*(j&255)];
  return (1-b)*((1-a)*at(u,v)+a*at(u+1,v))+b*((1-a)*at(u,v+1)+a*at(u+1,v+1));
}
const images=[];
for(let tile=0;tile<8;tile++){
  const data=Buffer.alloc(256*256*3);
  for(let j=0;j<256;j++) for(let i=0;i<256;i++){
    const x=i-16,y=j-16,edge=Math.min(x,y,223-x,223-y);
    const speck=rand()-.5, patch=noise(x/25,y/32), stain=noise(x/6,y/46), grit=noise(x/3,y/3);
    let l=185+patch*44+speck*26,tint=0;
    if(tile===0){ // timber cut along the grain, knots bend the fibres
      const r=Math.hypot((x-73)*.47,y-84);
      const v=y+6*Math.sin(.035*x+.03*y)+10*noise(x/93,y/32)+12*Math.exp(-r*r/330);
      l+=53*noise(x/47,v)+30*Math.sin(v*.88)+60*noise(x/70,v/7)-105*Math.exp(-r*r/32);
      tint=10*noise(x/45,v/4);
    }else if(tile===1||tile===4){ // streaks, pitting and oxidised paint
      const rust=Math.max(0,stain+grit*.6+y/630-.53);
      l+=46*stain+32*grit-190*rust-24*Math.pow(y/224,6);
      tint=rust*130;
    }else if(tile===2){
      l+=grit*73+speck*48+(rand()<.025?-78:0)+noise(x/10,y/9)*32;
      tint=patch*16;
    }else if(tile===3){ // folds between stitched seams
      l+=22*Math.cos(x*.12)+14*Math.cos(x*.24)+10*Math.sin(j*2)+12*Math.sin(i*2);
      if(x===6||x===217||y===215) l-=68;
      if((x===9||x===214)&&j%6<4) l+=55;
    }else if(tile===7){
      l+=noise(x/55,y/2)*33+speck*28+grit*44-50*Math.pow(y/224,4);
      tint=patch*20;
    }
    const f=Math.min(1,Math.max(0,(edge+9)/8));
    for(let k=0;k<3;k++) data[(j*256+i)*3+k]=Math.max(0,Math.min(255,185+f*(l-185+tint*(1-k))));
  }
  let svg='';
  const rect=(x,y,w,h,c,r=0)=>svg+='<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+c+'" rx="'+r+'"/>';
  if(tile===0){
    // Flush screws over the two iron bench supports. The remainder is plain grain.
    for(const x of [21,203]){
      svg+='<g transform="translate('+x+' 23) scale(1 3.4)"><circle r="2.6" fill="#281407"/><circle r="1.8" fill="#aaaaa3"/><path d="M-1 1L1 -1" stroke="#272727" stroke-width=".8"/></g>';
    }
    rect(0,0,224,2,'#ffecd1');rect(0,45,224,2,'#644b32');
  }
  if(tile===1||tile===4){
    for(let n=0;n<95;n++){
      const x=rand()*198,y=rand()*220;
      svg+='<path d="M'+x+' '+y+'l'+(2+rand()*19)+' '+(rand()*6-3)+'" stroke="'+(rand()<.5?'#fff':'#37261a')+'" stroke-opacity=".4" stroke-width=".7"/>';
    }
  }
  if(tile===4){ // utility cabinet, narrow in world space. Keep the other half for printed canvas.
    svg='<g transform="scale(.46 1)">'+svg;
    rect(183,106,20,24,'#555654',4);rect(186,107,14,20,'#dddcd7',4);rect(191,112,4,11,'#161918',2);
    for(const y of [23,184]){rect(1,y,10,17,'#535557');rect(3,y,6,16,'#e9e7e1')}
    svg+='<g transform="translate(57 85) scale(1 .45)"><path d="M0 -32L37 30H-37Z" fill="#ffbe19" stroke="#151819" stroke-width="5"/><path d="M3 -19L-13 6H0L-5 24L13 -3H1Z" fill="#17191a"/></g>';
    rect(25,108,65,10,'#f6f5eb');
    for(let x=30;x<86;x+=3)rect(x,110,rand()*2,6,'#131516');
    svg+='</g>';
    rect(109,-6,122,236,'#b9b9b9');
    // Four upright strips. Top to bottom on the atlas runs left to right on the cloth.
    const hems=[['BALLARÒ','#680909'],['VUCCIRIA','#031b3a'],['CAPO','#073318'],['','#b8b3a4']];
    hems.forEach(([name,ink],i)=>{
      svg+='<g transform="translate('+(135+29*i)+' 0) rotate(90)">';
      const light=name?'#fce69e':'#2a2724',gold=name?'#f99d0d':'#494742';
      rect(-2,-2,228,24,ink);
      for(const y of [1,18])rect(0,y,224,1,gold);
      for(let u=12;u<224;u+=20){
        if(name&&Math.abs(u-112)<60)continue;
        svg+='<path d="M'+u+' 3l9 7-9 7-9-7Z" fill="'+gold+'"/>';
        rect(u-3,7,6,6,light,3);rect(u-1.5,8.5,3,3,ink,1.5);
      }
      if(name)svg+='<text x="112" y="15.5" fill="'+light+'" font-family="sans-serif" font-weight="bold" font-size="14" letter-spacing="2" text-anchor="middle">'+name+'</text>';
      svg+='</g>';
    });
  }
  if(tile===5){
    // Two 1:2 bus boards use the left half. Preserve the 8px gutter
    // between the timetable and the two square faces at the right.
    svg+='<g transform="scale(.464286 1)">';
    rect(0,0,224,224,'#ecead9');rect(0,0,224,32,'#032563');rect(0,32,224,4,'#f48613');
    svg+='<text x="12" y="23" font-family="sans-serif" font-size="21" font-weight="bold" fill="white" transform="scale(1 .85)">PALERMO</text>';
    for(let i=0;i<3;i++){
      const x=15+68*i,c=['#b01e0e','#064553','#0c4221'][i];
      rect(x,45,55,10,c);rect(x+5,60,3,63,c);
      for(let y=60;y<=123;y+=9){rect(x+3,y,7,4,c,2);rect(x+14,y,25+rand()*15,2,'#43494a')}
      rect(x,133,55,7,c);
      for(let y=145;y<210;y+=6)for(let k=0;k<5;k++)rect(x+11*k,y,8,2,'#353631');
    }
    svg+='</g>';
    const label=(x,y,size,txt,ink='#ebe2c5')=>svg+='<text x="'+x+'" y="'+y+'" font-family="sans-serif" font-weight="bold" text-anchor="middle" font-size="'+size+'" fill="'+ink+'">'+txt+'</text>';
    rect(116,-4,112,112,'#82070a');
    rect(122,2,100,100,'#ae0809',5);
    label(172,23,20,'POSTE');
    for(const x of [125,174]){
      rect(x,30,45,18,'#510405',2);
      rect(x,32,45,12,'#050404');
      rect(x,29,45,3,'#e63628');
    }
    label(147,57,6,'CITTÀ'); label(196,57,6,'ALTRE');
    rect(129,65,52,29,'#4b0707');rect(132,67,46,24,'#c0b593');
    for(let y=71;y<90;y+=4)rect(135,y,38-(y%3)*4,2,'#292122');
    rect(194,75,12,12,'#797468',6);rect(199,78,2,7,'#111');
    for(const x of [125,219])for(const y of [6,98])rect(x,y,2,2,'#d49084');
    // Coin slot, keypad and change return on the public phone.
    rect(116,116,112,112,'#585c55');
    rect(123,122,98,100,'#101515',6);
    rect(128,126,88,29,'#597355',2);
    label(172,145,13,'€ 0.00','#071306');
    for(let j=0;j<4;j++)for(let k=0;k<3;k++){
      rect(130+k*18,160+j*15,15,12,'#a5a59e',2);
      label(137+k*18,170+j*15,9,'123456789*0#'[3*j+k],'#101412');
    }
    rect(190,159,23,31,'#6e7269');rect(199,162,4,23,'#000');
    rect(190,195,23,18,'#030404');rect(190,213,23,3,'#aaa8a0');
  }
  if(tile===6){
    for(let j=0;j<4;j++) for(let i=0;i<9;i++){
      const x=13+i*22,y=54+j*37;
      rect(x,y,16,33,'#eeeeee',4);rect(x,y,16,29,'#101213',4);
    }
    for(const y of [5,203]){rect(0,y,224,12,'#676769');rect(0,y,224,5,'#ffffff')}
    rect(75,21,74,26,'#ffffff',10);rect(75,20,74,23,'#070909',10);
  }
  if(tile===7){
    // Right-hand side of the old clay square. Keep even the gutters
    // isolated from the narrow terracotta faces at its left.
    rect(108,-7,122,238,'#b9b9b9');
    for(let j=0;j<100;j++)for(let i=0;i<100;i++){
      const u=i-50,v=j-50,r=Math.hypot(u,v),n=noise(i/4,j/2);
      const wave=Math.sin(r*1.24+n*1.8+Math.sin(v*.48));
      const l=Math.round(Math.min(250,Math.max(92,184+42*n+65*Math.pow(Math.max(wave,0),6)-Math.max(0,r-41)*8)));
      rect(119+i,j,1,1,'rgb('+l+','+l+','+l+')');
    }
    // The agave blade, fluted cast iron and perforated metal basket.
    rect(116,105,28,122,'#a1ad9c');
    for(let i=0;i<22;i++){
      const l=Math.round(189+28*Math.sin(i*2.41)+45*Math.cos(i*.63));
      rect(119+i,105,1,122,'rgb('+l+','+l+','+Math.round(.9*l)+')');
    }
    rect(129,106,2,118,'#ecf2d6');
    for(const x of [153,193]){
      rect(x-2,106,34,118,'#b6b8b4');
      for(const y of [114,210]){
        rect(x,y,30,4,'#494d4c');rect(x,y,30,2,'#eee9d3');
        rect(x+10,y+4,10,2,'#93968d');
      }
      for(const u of [2,15]){
        rect(x+u,120,10,86,'#808584',4);rect(x+u+1,121,9,85,'#d0d1c5',4);
        rect(x+u+3,122,3,81,'#edeee2',1);
      }
    }
    for(let j=0;j<15;j++)for(let i=0;i<4;i++){
      const x=194+7*i+(j%2)*2,y=121+5.7*j;
      rect(x,y+1,4,4,'#ddded9',2);rect(x,y,4,4,'#191d1a',2);
    }
  }
  const overlay=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><g transform="translate(16 16)">'+svg+'</g></svg>');
  const input=await sharp(data,{raw:{width:256,height:256,channels:3}}).composite([{input:overlay}]).png().toBuffer();
  images.push({input,left:256*(tile%4),top:256*(tile>>2)});
}
// Eight 128px inserts share one narrow row. Draw at twice resolution
// to preserve the lettering and the outlines of the produce in the mip chain.
for(let tile=0;tile<8;tile++){
  let svg='';
  const box=(x,y,w,h,c,r=0)=>svg+='<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+r+'" fill="'+c+'"/>';
  const label=(x,y,t,size,c)=>svg+='<text font-family="sans-serif" font-weight="bold" text-anchor="middle" x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+c+'">'+t+'</text>';
  const ink='#06122a', paper='#efebd9', blue='#032686', gold='#fc8d08';
  if(tile<2){
    box(-16,-16,256,256,'#292929');
    for(let j=0;j<420;j++){
      const x=rand()*270-23,y=rand()*270-23,angle=rand()*360,scale=.45+rand()*.7;
      const grey=()=> 'rgb('+Array(3).fill(Math.floor(90+rand()*165)).join(',')+')';
      svg+='<g transform="translate('+x+' '+y+') rotate('+angle+') scale('+scale+')">';
      if(tile===0){
        svg+='<path fill="#202020" d="M0 4Q9 -14 34 4Q10 20 0 4"/><path fill="'+grey()+'" d="M0 0Q12 -17 34 0Q14 15 0 0"/><path fill="#000" opacity=".27" d="M0 0L34 0Q14 15 0 0"/>';
      }else{
        for(let a=0;a<360;a+=72)svg+='<ellipse cy="-8" rx="7" ry="11" transform="rotate('+a+')" fill="'+grey()+'"/>';
        svg+='<circle r="4" fill="#412614"/>';
      }
      svg+='</g>';
    }
  }
  if(tile===2){
    box(-16,-16,256,256,'#1b1b1b');
    svg+='<defs><radialGradient id="p" cx=".36" cy=".3" r=".72"><stop stop-color="white"/><stop offset=".6" stop-color="#c8c8c8"/><stop offset="1" stop-color="#424242"/></radialGradient></defs>';
    for(let j=-1;j<9;j++)for(let i=-1;i<6;i++){
      const x=44*i+(j%2?22:0)+rand()*8,y=29*j+rand()*8;
      svg+='<g transform="translate('+x+' '+y+') rotate('+(rand()*70-35)+')"><ellipse rx="23" ry="17" fill="url(#p)" stroke="#343434"/><ellipse cx="-5" cy="-9" rx="4" ry="1.6" fill="white"/><path fill="#12290a" d="M2 -6L-6 -12L5 -10L8 -15L8 -9L17 -5L7 -7L1 -2Z"/></g>';
    }
  }
  if(tile===3){
    box(-8,-8,240,240,blue);box(5,5,214,214,paper,10);box(10,10,204,204,blue,7);
    label(112,51,'FERMATA',34,'white');box(23,63,178,113,paper,5);
    box(58,72,108,82,ink,14);box(69,89,86,35,'#dbebfc',5);
    box(88,77,48,6,gold);
    for(const x of [70,139]){box(x,148,15,19,ink,4);box(x,133,14,8,'white',4)}
    label(112,205,'PALERMO',25,'white');
  }
  if(tile===4){
    box(-6,-6,236,236,'#444949');box(3,3,218,218,'#9fa29c',6);
    box(10,10,204,29,ink);label(112,31,'PARCHEGGIO',20,paper);
    box(16,47,192,43,'#151714',5);box(22,51,180,33,'#9eb986',3);
    label(112,75,'INSERIRE MONETE',16,ink);
    box(14,100,84,48,'#313737',5);box(21,117,70,8,'#080809');
    for(let i=0;i<3;i++) for(let j=0;j<2;j++) box(111+i*33,100+j*25,28,20,[paper,paper,j?'#059630':'#a0100a'][i],5);
    label(56,112,'EURO',11,paper);label(112,169,'BIGLIETTO',16,ink);
    box(22,177,180,32,'#191a1c',6);box(31,181,162,8,'#030406');box(62,186,100,15,paper);
  }
  if(tile===5||tile===6){
    box(-8,-8,240,240,'#b88e46');box(6,8,212,208,'#040808');
    label(112,59,tile===5?'ARANCE':'LIMONI',39,paper);
    box(14,73,194,3,paper);label(112,160,tile===5?'1,50':'2,00',75,paper);
    label(112,202,'€/kg',33,gold);
  }
  if(tile===7){
    box(-8,-8,240,240,'#fafafa');box(6,7,212,210,'#454545');
    box(14,20,196,184,'#757575');
    for(let j=0;j<7;j++)for(let i=0;i<10;i++)box(18+i*19,25+j*25,15,21,'#161616',3);
    box(0,0,224,5,'#aaaaaa');
  }
  const source=Buffer.from('<svg width="256" height="256" xmlns="http://www.w3.org/2000/svg"><g transform="translate(16 16)">'+svg+'</g></svg>');
  const input=await sharp(source).resize(128).png().toBuffer();
  images.push({input,top:512,left:tile*128});
}
// Narrow final row. The 8px gutters stay inside each cell through four mip levels.
// The albedo atlas is linear, so use low values in the shadows.
for(let tile=0;tile<8;tile++){
  let svg='';
  const path=(d,fill)=>svg+='<path d="'+d+'" fill="'+fill+'"/>';
  const dot=(x,y,r,c)=>svg+='<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'"/>';
  const bg=['#9cb4c2','#aebbc8','#324454','#550909','#70140c','#daa344','#cf8a27','#11110e'][tile];
  path('M-16 -16H240V112H-16Z',bg);
  if(tile<2){
    for(let i=0;i<440;i++){
      const x=rand()*244-10,y=rand()*116-10;
      path('M'+x+' '+y+'l8 -5 5 9 -9 4Z',['#698792','#fff','#d9faff','#b3d9e9'][i%4]);
    }
    for(let i=0;i<4;i++){
      svg+='<g transform="translate('+(6+rand()*12)+' '+(14+i*23)+') rotate('+(rand()*4-2)+') scale(1.6 1)">';
      path('M0 3Q28 -17 99 -1L122 -10L116 2L121 12L99 6Q28 23 0 3','#19232a');
      path('M0 1Q24 -22 99 -3L120 -10L114 0L120 10L99 4Q29 18 0 1',tile?'#ad3923':'#29465e');
      path('M2 2Q32 -6 101 1Q39 18 2 2',tile?'#ffad82':'#e2f3ff');
      path('M22 -4L94 0L31 1',tile?'#fa643d':'#7fa6b3');
      dot(12,-2,4,'#eee3ab');dot(12,-2,2.6,'#030304');
      svg+='</g>';
    }
  }else if(tile===2){
    path('M0 80Q72 4 224 19V96H0Z','#607e91');
    path('M0 89Q75 27 224 52V96H0Z','#e2ded2');
    path('M92 10Q127 37 94 88Q140 40 92 10','#122233');
    dot(153,37,15,'#0c1722');dot(153,37,11,'#aea371');dot(153,37,8,'#010208');dot(150,34,3,'white');
  }else if(tile===3){
    for(let i=0;i<6;i++){
      svg+='<g transform="translate('+(20+i*38)+' 45) rotate(12)">';
      path('M-18 -22Q-18 -49 7 -42Q25 -35 16 23Q10 51 -15 36Z','#e7b796');
      path('M-16 -17Q-14 -41 6 -38Q19 -34 14 18Q10 44 -12 31Z','#ae2218');
      path('M-10 -31L9 16L-6 -7L-9 20L-9 -16','#d88b60');
      svg+='</g>';
    }
  }else if(tile===4){
    for(let x=-35;x<260;x+=34){
      path('M'+x+' -4l39 104h-3l-39 -104Z','#d08d52');
      path('M'+x+' -4l-39 104h-3l39 -104Z','#d08d52');
    }
    for(let i=0;i<140;i++)dot(rand()*224,rand()*96,rand()*2,'#da7845');
  }else if(tile<7){
    for(let i=0;i<350;i++)dot(rand()*224,rand()*96,rand()*2.7,i%2?'#9b5914':'#fff0aa');
    if(tile===6){
      for(let x=0;x<224;x+=7)path('M'+x+' 0v96h2V0Z','#8c4809');
      path('M0 7H224V12H0ZM0 84H224V89H0Z','#ffe484');
    }else{
      for(let i=0;i<22;i++)dot(rand()*224,rand()*96,1+rand()*4,'#7b4612');
    }
  }else{
    path('M0 0H224V96H0ZM4 4V92H220V4Z','#ecdba2');
    for(const [y,text] of [[38,'PESCE'],[80,'SPADA']])
      svg+='<text x="112" y="'+y+'" fill="#fffde4" font-family="sans-serif" font-weight="bold" font-size="40" text-anchor="middle">'+text+'</text>';
  }
  const source=Buffer.from('<svg width="256" height="128" xmlns="http://www.w3.org/2000/svg"><g transform="translate(16 16)">'+svg+'</g></svg>');
  images.push({input:await sharp(source).resize(128).png().toBuffer(),top:640,left:tile*128});
}
// Kerb materials. 8px guard on every edge, linear tint multiplier around 185.
// Keep the authored folds in the bag's coordinates when it tumbles.
for (let tile=0;tile<8;tile++) {
  const data=Buffer.alloc(128*64*3);
  for(let j=0;j<64;j++) for(let i=0;i<128;i++){
    const x=i-8,y=j-8,u=x/112,v=y/48;
    const speck=rand()-.5, smudge=noise(x/15,y/8), fine=noise(x/3,y/2);
    const dist=Math.min(x,111-x,y*2,94-y*2);
    let l=185+speck*24+smudge*32, rust=0;
    if(tile===0||tile===1){
      // Compression folds pulled towards the tie and irregular translucent patches.
      const a=(x-56)/(1+.035*Math.max(0,y))+3*smudge;
      const crease=Math.sin(1.9*a+fine);
      l+=48*crease+40*noise(a*.55,v*5)+21*Math.sin(a*4.7)+fine*31;
      if(tile===1)l+=smudge*70-74*Math.max(0,noise(x/17,y/3)+.12);
    }else if(tile===2){
      // Corrugated fibreboard with a strip of tape, barcode and scuffed corners.
      l+=12*Math.cos(x*2.3)+fine*34-78*Math.exp(-Math.max(0,dist)*.42);
      if(Math.abs(x-54)<7)l+=Math.abs(x-54)>5?-49:26;
      if(x>70&&x<102&&y>19&&y<39)l=y<24||y>35||x<74||x>98||noise(x*1.1,2)<0?238:42;
      if(x>9&&x<32&&y>6&&y<16&&y%4===0)l-=98;
    }else if(tile===3){
      // Newsprint, an uneven central crease, columns, photo and masthead.
      l=221+speck*25+smudge*33-40*Math.exp(-Math.abs(x-56));
      if(x>4&&x<107&&y>3&&y<11)l=x%7===0?206:51;
      if(x>5&&x<106&&x%26>3&&y>13&&y<45&&y%3===0)l-=122;
      if(x>7&&x<48&&y>14&&y<33)l=114+smudge*95+speck*80;
    }else if(tile===4){
      // Quilted ticking. Long axis is horizontal in the strip.
      const dx=(x+8)%16-8,dy=(y+8)%16-8;
      const r=Math.hypot(dx,dy);
      l+=22*Math.cos((x+y)*.39)+21*Math.cos((x-y)*.39)-140*Math.exp(-r*r*.28);
      if(dist<4)l-=dist<2?86:38;
      rust=Math.max(0,.36-u+smudge*.8);l-=105*rust;
    }else if(tile===5){
      l+=16*Math.cos(x*3.1)+14*Math.cos(y*3.1)+fine*50;
      if(dist<4||Math.abs(x-56)<2)l-=75;
      if((x===52||x===60||y===4)&&j%3)l+=52;
    }else if(tile===6){
      l+=fine*132+speck*55+smudge*75;
      if(Math.abs(noise(x/6,y/3))<.045)l-=85;
      rust=Math.max(0,smudge+.15);
    }else{
      l+=36*Math.cos(u*11)+fine*30;
      if(y<5||y>43)l-=y===2||y===46?100:33;
      if(Math.abs(y-26+6*Math.sin(x*.06))<4)l-=93;
    }
    if(dist<0)l=185,rust=0;
    for(let k=0;k<3;k++)data[3*(j*128+i)+k]=Math.max(0,Math.min(255,l+[32,-6,-68][k]*rust));
  }
  const input=await sharp(data,{raw:{width:128,height:64,channels:3}}).png().toBuffer();
  images.push({input,top:704,left:tile*128});
}
await sharp({create:{width:1024,height:768,channels:3,background:'#b9b9b9'}}).composite(images).webp({quality:87}).toFile('assets/textures/detail/furniture-v7.webp');
