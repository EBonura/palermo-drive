// One-time canvas painters for the existing 256px wall layers. The wall UVs
// run right to left, so only type needs flipping. No per-frame geometry.
const ink='#211b19', brass='#d3a466', ivory='#fff0cb', shade='rgba(15,10,10,.5)';
const palettes={
  bar:['BAR','#611d24','CAFFÈ   •   GELATI'], pane:['PANIFICIO','#174347','PANE   •   PIZZA'],
  tabacchi:['TABACCHI','#162d50','SALI E TABACCHI'], farm:['FARMACIA','#12543f',''],
  bottega:['FRUTTA E VERDURA','#38552c',''], mk_a:['ORTOFRUTTA','#80321e',''],
  mk_b:['MACELLERIA','#751928',''], mk_c:['PESCHERIA','#164865',''],
  shop_o:['SARTORIA','#26384c',''], pw_shop:['ENOTECA','#402029',''],
  ottica:['OTTICA','#233a63',''], moda:['ABBIGLIAMENTO','#84232d',''],
  salone:['PARRUCCHIERE','#262227',''], fiori:['FIORI E PIANTE','#255139','']
};

export function tools(g) {
  const box=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h);};
  const oval=(x,y,w,h,c,angle=0)=>{
    g.fillStyle=c;g.beginPath();g.ellipse(x,y,w,h,angle,0,Math.PI*2);g.fill();
  };
  function text(t,x,y,size,w,c=ivory,font='Arial'){
    g.save();g.translate(x,y);g.scale(-1,1);g.fillStyle=c;
    g.font='bold '+size+'px '+font;g.textAlign='center';g.textBaseline='middle';
    g.fillText(t,0,0,w);g.restore();
  }
  function line(x,y,X,Y,c,w=1){
    g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.moveTo(x,y);g.lineTo(X,Y);g.stroke();
  }
  function ramp(x,y,w,h,c,d,horizontal=false){
    const a=g.createLinearGradient(x,y,horizontal?x+w:x,horizontal?y:y+h);
    a.addColorStop(0,c);a.addColorStop(1,d);box(x,y,w,h,a);
  }
  function frame(x,y,w,h,c){
    box(x-2,y-1,w+4,h+5,shade);box(x,y,w,h,c);
    box(x,y,w,2,'#ffffff65');box(x,y,2,h,'#ffffff42');
    box(x+w-2,y,2,h,shade);box(x,y+h-3,w,3,shade);
  }
  function lamp(x,y,r){
    const a=g.createRadialGradient(x,y,1,x,y,r);
    a.addColorStop(0,'#fffbc4');a.addColorStop(.23,'#ffd68588');a.addColorStop(1,'#ffac4200');
    box(x-r,y-r,r*2,r*2,a);oval(x,y,4,5,'#fffde9');
  }
  return {box,oval,text,line,ramp,frame,lamp};
}

function windowGoods(g,r,type){
  const {box,oval,text,line,ramp,frame,lamp}=tools(g);
  const cold=type==='farm'||type==='ottica';
  const tints=['#bf4437','#658350','#e99b32','#e4d7ab','#326d86'];
  const pick=()=>tints[Math.floor(r()*tints.length)];
  ramp(0,0,150,150,cold?'#495559':'#351d16',cold?'#b8b69a':'#a46337');
  for(const x of [24,75,124]){
    line(x,0,x,12,ink,2);oval(x,13,10,5,'#342723');lamp(x,17,36);
  }
  const shelf=y=>{box(2,y,146,8,shade);box(2,y-2,146,4,brass);box(2,y-2,146,1,ivory);};
  const bottle=(x,y)=>{
    const h=12+Math.floor(r()*11),c=['#203e28','#77361c','#321e24'][Math.floor(r()*3)];
    box(x+2,y-h-7,4,10,c);box(x+2,y-h-8,4,3,brass);
    oval(x+4,y-h+2,4,4,c);box(x,y-h+2,8,h-2,c);box(x,y-h+6,8,6,ivory);
    box(x+2,y-h+7,4,3,pick());box(x+1,y-h,1,h-1,'#fff8bd80');
  };
  if(type==='pane'){
    for(const y of [60,92,124]){
      for(let i=0;i<6;i++){
        const x=14+24*i,yy=y-9-r()*5;
        oval(x,y-5,12,6,shade);oval(x,yy,11,8,'#a84d15');oval(x,yy-2,10,6,'#f1a73f');
        for(let j=-5;j<8;j+=5) line(x+j-2,yy+1,x+j+2,yy-6,'#ffdf92',2);
      }
      shelf(y);box(27,y,17,8,ivory);text('1,50',35,y+4,7,14,ink);
    }
  }else if(type==='moda'||type==='shop_o'){
    box(4,31,142,3,brass);
    for(let i=0;i<13;i++)box(5+11*i,35,10,60+r()*24,pick());
    for(const [x,c] of [[46,'#9c3531'],[102,'#e6bb79']]){
      oval(x,51,9,12,'#d8c6a6');box(x-4,59,8,9,'#d8c6a6');
      box(x-10,81,20,69,'#262834');oval(x,78,18,14,c);box(x-13,74,26,30,c);
      line(x-7,66,x,84,ivory,2);line(x,84,x+7,66,ivory,2);box(x-12,99,24,3,ink);
    }
  }else if(type==='fiori'){
    for(let i=0;i<8;i++){
      const x=18+37*(i%4),y=i<4?80:128;
      box(x-10,y-14,21,19,'#ab5340');box(x-13,y-17,27,6,'#ef9659');
      for(let j=0;j<22;j++)oval(x+r()*29-15,y-19-r()*28,4,9,j<14?'#3e602c':pick(),r()*3);
    }
  }else if(type==='salone'){
    for(const x of [39,109]){
      frame(x-23,28,46,64,brass);ramp(x-19,32,38,56,'#bdc4c5','#494f59');
      box(x-28,89,56,5,ink);box(x-3,115,6,31,'#adb7c1');box(x-19,143,38,5,ink);
      frame(x-21,97,42,27,'#63232b');
    }
  }else{
    for(const y of [57,90,123]){
      if(type==='ottica'){
        for(let x=18;x<150;x+=37){
          box(x-9,y-10,18,2,ink);
          for(const k of [-7,7]){oval(x+k,y-9,6,5,ink);oval(x+k,y-10,4,3,'#79919c');}
        }
      }else if(type==='farm'||type==='tabacchi'){
        for(let x=4;x<139;x+=13){
          const h=15+Math.floor(r()*12);box(x,y-h,11,h,'#e3decf');box(x,y-h+3,11,6,pick());box(x+2,y-4,7,2,'#494145');
        }
      }else for(let x=5;x<140;x+=12)bottle(x,y);
      shelf(y);
    }
    if(type==='bar'){
      frame(2,106,146,44,'#613624');box(3,101,145,5,'#f0cda3');
      frame(18,70,59,30,'#a02c1b');box(21,79,53,17,ink);box(24,76,49,4,'#cbc1b4');
      for(const x of [29,49,64]){box(x,65,9,5,ivory);box(x-1,89,10,7,ivory);}
      frame(89,79,52,24,'#84512e');box(92,82,46,17,'#26232a');
      for(let x=99;x<140;x+=13)oval(x,92,6,5,'#f3ac41');
    }
    if(type==='tabacchi'){
      frame(15,79,52,58,'#1e3551');text('LOTTO',41,101,15,47);
      text('10eLOTTO',41,119,9,46,'#ffd772');
    }
  }
  // Glare is strongest above the displays. Keep the goods visible in shade.
  ramp(0,0,150,100,'#a1c7ed56','#d4efff00');
  for(const x of [20,104])line(x,2,x-63,101,'#fff9d01b',18);
  for(const x of [0,147])box(x,0,3,150,ink);
  if(type!=='bar')for(const x of [73,76])box(x,0,3,150,x===73?ink:brass);
}

function market(g,r,type){
  const {box,oval,text,line,frame,lamp}=tools(g);
  const fish=type==='mk_c', meat=type==='mk_b';
  const colours=['#fa8419','#b2c546','#bb2719','#ffcf37','#598834','#78314b'];
  box(22,67,212,170,'#32221d');
  for(let j=0;j<2;j++){
    const y=137+j*39;
    for(let x=24;x<222;x+=14){
      const h=r()*17+11;
      box(x,y-h,12,h,colours[Math.floor(r()*6)]);box(x+1,y-h+3,9,4,'#ffe5ac');
    }
    box(22,y,212,5,'#9c6542');
  }
  if(fish||meat) for(let i=0;i<8;i++){
    const x=36+i*26,y=127+r()*22;
    line(x,77,x,y,'#9a9281',1.5);
    oval(x,y,9,21,fish?'#7195aa':'#9d3927',.18);oval(x+3,y-2,4,16,fish?'#bfd8da':'#da7758',.18);
  }
  for(const x of [56,129,200]){line(x,76,x,100,ink,2);lamp(x,101,36);}
  for(let j=0;j<2;j++)for(let i=0;i<5;i++){
    const x=13+i*46,y=190+j*34;
    frame(x,y,44,20,fish?'#e9dfc9':meat?'#965244':'#99633a');
    for(let k=0;k<6;k++)box(x+3+k*7,y+5,4,9,shade);
    const c=colours[(i+j*3)%6];
    if(fish||meat){
      for(let k=0;k<3;k++){
        const X=x+7+14*k;
        oval(X,y-7,6,15,fish?'#446476':'#ad343a',-.37);
        oval(X+2,y-7,3,14,fish?'#b9dfde':'#df827c',-.37);
        if(fish)oval(X-4,y-16,1.5,1.5,ink);
      }
    }else for(let k=0;k<15;k++){
      const X=x+4+(k%5)*8+r()*3,Y=y-17+Math.floor(k/5)*8-r()*4;
      oval(X,Y+2,5,5,ink);oval(X,Y,4.7,5,c);oval(X+1,Y-2,1.4,1,'#fff0ba');
    }
    if((i+j)%3===0){
      box(x+21,y-32,2,22,'#bb9768');frame(x+8,y-36,28,14,ink);
      text(i?'2,50':'1,00',x+22,y-29,10,25);
    }
  }
}

// Roma (ro150) has full-height dark frames, narrow metal pulls, glass
// transoms and stickers. The lettering often sits directly on glass or
// plaster instead of a painted wooden sign. Keep both treatments in town.
function fascia(g,type,title,subtitle,paint) {
  const {frame,text,box,oval,ramp,line}=tools(g);
  const lightbox=type==='farm'||type==='ottica'||type==='tabacchi';
  const glazed=type==='moda'||type==='salone'||type==='fiori';
  if(lightbox){
    frame(15,18,226,40,'#585957');
    ramp(18,20,220,34,'#fffbee','#d9ded9');
    box(18,50,220,4,paint);
    if(type==='farm'){
      box(200,31,23,8,paint);box(208,23,7,24,paint);
    }else if(type==='ottica'){
      for(const x of [192,213]){
        oval(x,36,10,8,paint);oval(x,36,7,5,'#d9e7eb');
      }
      box(199,33,7,2,paint);
    }else{
      box(194,21,33,29,paint);text('T',210,37,29,28);
    }
    text(title,104,subtitle?32:36,22,149,paint);
    if(subtitle)text(subtitle,104,45,8,140,paint);
  }else if(glazed){
    frame(18,14,220,53,'#292b2e');
    ramp(22,18,212,42,'#172129','#535359');
    for(const x of [37,98,185])line(x,18,x+19,58,'#ffffff0c',19);
    text(title,128,39,19,183,'#fff7eb',type==='moda'?'Georgia':'Arial');
    for(const x of [31,212])box(x,55,13,2,'#fff9dc');
  }else{
    const label=subtitle?33:38;
    if(type==='shop_o'||type==='mk_c'||type==='mk_b'){
      ramp(19,14,218,46,'#51422d50','#efe8d500');
      text(title,127,40,22,196,'#3a201852','Georgia');
      text(title,128,38,22,196,paint,'Georgia');
      frame(14,57,228,5,'#81796d');
    }else{
      frame(12,14,232,48,ink);frame(15,16,226,42,paint);
      for(const y of [19,54])box(19,y,218,1.5,brass);
      text(title,129,label+2,subtitle?23:22,195,ink,'Georgia');
      text(title,128,label,subtitle?23:22,195,type==='pane'?'#ffdf89':ivory,'Georgia');
      if(subtitle) text(subtitle,128,48,8,175,brass);
    }
  }
}

// A single reflection across the display and entrance. Broken at the
// mullions, darker toward the pavement, with slivers of opposite balconies.
function glass(g,x,w){
  const {box,line,ramp}=tools(g);
  g.save();g.beginPath();g.rect(x,74,w,144);g.clip();
  ramp(x,74,w,108,'#b1d5ef60','#abcde000');
  for(let u=12;u<226;u+=32){
    if(u+30<x||u>x+w)continue;
    const h=91+Math.sin(u*.2)*12;
    box(u,h,32,166-h,'#31252733');
    box(u,h,32,2,'#fef4d641');
    for(const j of [5,19]){
      box(u+j,h+5,8,16,'#15263050');
      box(u+j,h+5,2,16,'#f4f6e636');
    }
    box(u,h+21,32,2,'#eee4cd44');
  }
  for(const dx of [65,77,158,213])line(dx,72,dx-47,219,'#eefbff20',dx===77?4:13);
  ramp(x,74,14,144,'#080d19ba','#080d1900',true);
  ramp(x+w-10,74,10,144,'#080d1900','#080d1977',true);
  ramp(x,176,w,42,'#13172100','#0b112092');
  g.restore();
}

function entrance(g,paint,type){
  const {box,ramp,frame,text,line}=tools(g);
  frame(178,69,54,165,paint);
  ramp(184,77,42,142,'#171621','#453328');
  // A lit rear door and the floor receding into a dark passage.
  box(195,123,18,56,'#724c33');
  ramp(196,126,16,52,'#efcc8d','#926240');
  box(184,179,42,40,'#957863');
  for(const x of [143,171,201,231,261])line(204,171,x,219,'#211d256e');
  for(const y of [182,188,197,212])box(184,y,42,1,'#2a21236d');
  for(const [x,y,w] of [[195,96,20],[199,109,11],[201,117,6]])box(x,y,w,2,'#ffefbc');
  glass(g,184,42);
  if(type==='moda'||type==='salone'){
    frame(200,132,22,31,'#a82d28');
    text(type==='moda'?'SALDI':'ORARI',211,140,6,20);
    for(const y of [147,151,155])box(204,y,14,1,ivory);
  }else{
    frame(199,134,22,13,ivory);text('APERTO',210,141,5,18,paint);
  }
  frame(185,148,5,30,brass);line(186,149,186,176,ivory);
}

// Cassaro (ve22). A single narrow glazed display at the edge of a
// half-closed shutter. Jewellery hung above a low felt tray.
function cabinet(g){
  const {frame,ramp,box,line,oval,text}=tools(g);
  frame(42,58,86,156,'#383732');
  ramp(47,62,76,142,'#302926','#725337');
  for(const x of [64,87,108]){
    box(x-4,65,8,2,ivory);
    oval(x,80,13,16,'#ffd68f1f');
    for(let j=0;j<3;j++){
      const y=73+5*j;
      line(x-8,y,x,y+30-j*5,brass);
      line(x+8,y,x,y+30-j*5,ivory);
    }
    oval(x,104,2,4,'#fbe295');
  }
  for(const y of [141,166,191]){
    frame(53,y-16,64,15,'#301f21');
    for(let x=59;x<=112;x+=10){
      oval(x,y-9,3,4,brass);oval(x,y-9,2,3,ink);box(x-1,y-13,2,2,ivory);
    }
    box(48,y,74,2,'#cbad89');
  }
  glass(g,47,76);
  frame(130,114,27,18,'#94784e');text('ORO',144,123,8,23);
  ramp(40,56,176,28,'#110d0fc2','#1b131200');
}

// Maqueda (ce05). Pale surround, high arched glass and black menu
// board. Leave the arch head clear at street scale.
function cafeArch(g){
  const {box,oval,ramp,line,text,frame}=tools(g);
  ramp(0,0,256,75,'#d6cbb7','#ebe3d2');
  for(const x of [0,173])box(x,75,x===0?25:83,161,'#e1d8c6');
  for(const [radius,colour] of [[85,'#fff8ea'],[81,'#837568'],[77,ink],[71,'#42505b']]){
    g.beginPath();g.arc(100,95,radius,Math.PI,2*Math.PI);
    g.fillStyle=colour;g.fill();
  }
  box(24,94,152,6,ink);
  box(98,22,5,72,ink);
  for(const x of [51,149])line(x,46,100,95,ink,4);
  for(const x of [34,163])oval(x,87,3,3,ivory);
  frame(179,76,54,158,ink);
  ramp(184,82,44,146,'#41484a','#151918');
  text('BAR',206,103,16,40);
  text('CAFFÈ',206,122,8,39);
  text('GELATI',206,134,8,39);
  frame(185,151,4,31,brass);
  box(173,31,69,31,ink);text('BAR',207,47,23,59);
  box(26,221,149,13,ink);
}

export function shopfront(g,r,type){
  const {box,oval,ramp,frame}=tools(g);
  const [title,paint,subtitle]=palettes[type];
  const stall=type.startsWith('mk_')||type==='bottega';
  g.save();
  for(const x of [5,232]){
    for(let y=8;y<235;y+=29){
      frame(x,y,19,29,r()<.5?'#d4c3a7':'#e7d8c1');
      box(x+4,y,2,27,'#fff9e852');
    }
    frame(x-3,216,24,27,'#a6937c');
  }
  frame(18,58,220,180,paint);
  if(stall) market(g,r,type);
  else {
    g.save();g.translate(25,73);
    g.beginPath();g.rect(0,0,150,150);g.clip();
    windowGoods(g,r,type);g.restore();
    glass(g,25,150);
    if(type!=='bar')entrance(g,paint,type);
    for(const x of [25,98,172])frame(x,74,4,150,paint);
    frame(21,222,158,12,paint);frame(23,72,154,5,paint);
    if(type==='farm'){
      box(64,98,16,49,'#57eb74');box(47,114,50,16,'#57eb74');
    }
  }
  ramp(22,59,212,46,'#150b09ce','#150b0900');
  if(type==='bar')cafeArch(g);
  else fascia(g,type,title,subtitle,paint);
  if(stall||type==='shop_o'){
    for(let i=0;i<14;i++){
      const x=16+i*16,c=i%2?ivory:paint;
      box(x,60,16,19,c);oval(x+8,79,8,6,c);
    }
    ramp(16,60,224,20,'#ffffff32','#19000065');
    box(16,73,224,1,ivory);
  }
  frame(12,236,232,9,'#baab97');box(0,245,256,11,'#827968');
  ramp(0,244,256,11,shade,'#281f1300');
  g.restore();
}

export function groundDetails(g,r,name){
  const arch=/^(g_arch|g_portone|og_door_[023])$/.test(name);
  const shutter=/^(g_shop_s|g_shops_[023]|og_shop_0|g_gars_[012])$/.test(name);
  if(!arch&&!shutter&&!/^(g_door2?|g_win|g_lobby|og_door_[14]|og_low_[01]|og_shop_[12])$/.test(name))return;
  g.save();
  const {box,oval,text,line,ramp,frame}=tools(g);
  if(name==='og_shop_1')cabinet(g);
  if(arch){
    const R=name==='og_door_2'?74:name==='og_door_3'?49:60;
    const y=name==='og_door_0'?110:name==='og_door_2'?104:name==='og_door_3'?125:116;
    g.beginPath();g.arc(128,y,R,Math.PI,2*Math.PI);g.fillStyle='#755135';g.fill();
    for(let i=0;i<=12;i++){
      const t=Math.PI*i/12;
      line(128,y,128+Math.cos(t)*R,y-Math.sin(t)*R,ink,3);
    }
    for(const d of [R-1,R-7,R*.54,R*.25]){
      g.beginPath();g.arc(128,y,d,Math.PI,2*Math.PI);g.strokeStyle=ink;g.lineWidth=4;g.stroke();
    }
    frame(125-R,y-3,2*R+6,8,ink);
    if(name!=='g_arch'&&name!=='og_door_3'){
      for(const x of [103,153]){
        oval(x,154,7,9,ink);oval(x,153,5,6,brass);oval(x,154,3,4,ink);
      }
      frame(135,180,35,8,brass);box(139,183,26,2,ink);
    }
  }
  if(shutter){
    const x=name.startsWith('g_gars')?44:31;
    for(let i=0;i<95;i++)box(x+r()*158,88+r()*122,r()*16,1,r()<.5?'#e4c6914a':'#23170e55');
    if(name==='g_shops_0'){
      // Perforated steel curtain, enamel key-cutting plaque and key blank.
      for(let y=86;y<130;y+=5)for(let x=39;x<216;x+=12){
        box(x,y,8,3,'#262521');box(x,y+3,8,1,'#c4bab1');
      }
      frame(78,141,100,43,'#19384e');
      text('DUPLICAZIONE',128,151,10,91,'#ffe59d');
      text('CHIAVI',112,170,17,57,'#fff8da');
      oval(162,169,8,8,brass);oval(162,169,4,4,ink);
      box(142,167,15,4,brass);box(142,170,4,5,brass);box(148,170,3,3,brass);
    }else if(name==='g_shops_2'){
      // A separate glazed stationery cabinet beside the closed entrance.
      frame(32,74,85,165,'#43372d');
      ramp(37,78,75,140,'#805430','#e6af71');
      const covers=['#b83e28','#fff1c4','#325472','#327767','#f1a232'];
      for(let j=0;j<3;j++){
        const y=118+42*j;
        for(let i=0;i<3;i++){
          const u=40+i*23, h=24+Math.floor(7*r());
          frame(u,y-h,19,h,covers[(j*2+i)%5]);
          box(u+3,y-h+5,13,6,ivory);box(u+5,y-h+7,9,1,ink);
          box(u+15,y-h,1,h,shade);
        }
        box(37,y,75,5,'#593a25');box(37,y,75,1,ivory);
      }
      ramp(37,78,75,140,'#a3b5d056','#17233638');
      line(108,80,40,179,'#fff6cd45',6);
      frame(144,117,51,66,ivory);text('SCUOLA',169,128,10,46,'#933b24');
      for(let i=0;i<5;i++)box(150+i*8,142-i*2,6,26+i*2,covers[i]);
    }else if(name==='g_shops_3'){
      // Scalloped canvas valance and a faded painted sewing motif.
      for(let i=0;i<16;i++){
        const u=24+13*i,c=i%2?'#e7d1aa':'#803348';
        box(u,69,13,20,c);oval(u+6.5,89,6.5,5,c);
      }
      for(const d of [-1,1]){
        oval(128+d*14,174,12,10,'#f0d6abad');
        oval(128+d*14,174,8,6,'#464b44');
        line(128+d*6,165,128-d*19,129,'#f0d6abad',5);
      }
      oval(128,156,3,3,ink);
      text('RIPARAZIONI',128,199,12,102,'#f8dfba');
    }else if(!name.startsWith('g_gars')) for(let i=0;i<3;i++){
      const u=x+14+r()*82,v=119+r()*25;
      frame(u,v,23,34,i===1?'#982c24':'#e2d6ae');
      text(i===1?'LIVE':'FESTA',u+11,v+7,6,20,ink);
      box(u+4,v+12,15,10,shade);box(u+2,v+26,19,2,ink);
      for(let j=0;j<7;j++)box(u+j*3,v+31,3,r()*5,ivory);
    }
    ramp(x,76,256-2*x,25,shade,'#00000000');
  }
  for(let i=0;i<2;i++){
    g.beginPath();g.moveTo(0,6+i*3);g.quadraticCurveTo(80,29+i*9,256,6+i*3);
    g.strokeStyle='#302820bd';g.lineWidth=1.5;g.stroke();
  }
  frame(6,95,21,15,'#ece3cf');text(String(12+Math.floor(r()*80)),16,103,11,19,'#24365a');
  frame(10,144,12,28,brass);
  for(let i=0;i<5;i++)box(12,147+i*4,8,2,ink);
  g.restore();
}
