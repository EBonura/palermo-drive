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
  if(tile===4){ // utility cabinet
    rect(183,106,20,24,'#555654',4);rect(186,107,14,20,'#dddcd7',4);rect(191,112,4,11,'#161918',2);
    for(const y of [23,184]){rect(1,y,10,17,'#535557');rect(3,y,6,16,'#e9e7e1')}
    svg+='<g transform="translate(57 85) scale(1 .45)"><path d="M0 -32L37 30H-37Z" fill="#ffbe19" stroke="#151819" stroke-width="5"/><path d="M3 -19L-13 6H0L-5 24L13 -3H1Z" fill="#17191a"/></g>';
    rect(25,108,65,10,'#f6f5eb');
    for(let x=30;x<86;x+=3)rect(x,110,rand()*2,6,'#131516');
  }
  if(tile===5){ // shelter route diagram and timetable
    rect(0,0,224,224,'#ecead9');rect(0,0,224,32,'#032563');rect(0,32,224,4,'#f48613');
    svg+='<text x="12" y="23" font-family="sans-serif" font-size="21" font-weight="bold" fill="white" transform="scale(1 .85)">PALERMO</text>';
    for(let i=0;i<3;i++){
      const x=15+68*i,c=['#b01e0e','#064553','#0c4221'][i];
      rect(x,45,55,10,c);rect(x+5,60,3,63,c);
      for(let y=60;y<=123;y+=9){rect(x+3,y,7,4,c,2);rect(x+14,y,25+rand()*15,2,'#43494a')}
      rect(x,133,55,7,c);
      for(let y=145;y<210;y+=6)for(let k=0;k<5;k++)rect(x+11*k,y,8,2,'#353631');
    }
  }
  if(tile===6){
    for(let j=0;j<4;j++) for(let i=0;i<9;i++){
      const x=13+i*22,y=54+j*37;
      rect(x,y,16,33,'#eeeeee',4);rect(x,y,16,29,'#101213',4);
    }
    for(const y of [5,203]){rect(0,y,224,12,'#676769');rect(0,y,224,5,'#ffffff')}
    rect(75,21,74,26,'#ffffff',10);rect(75,20,74,23,'#070909',10);
  }
  const overlay=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><g transform="translate(16 16)">'+svg+'</g></svg>');
  const input=await sharp(data,{raw:{width:256,height:256,channels:3}}).composite([{input:overlay}]).png().toBuffer();
  images.push({input,left:256*(tile%4),top:256*(tile>>2)});
}
await sharp({create:{width:1024,height:512,channels:3,background:'#b9b9b9'}}).composite(images).webp({quality:87}).toFile('assets/textures/detail/furniture-v1.webp');
