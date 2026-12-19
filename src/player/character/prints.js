// Draw directly into the shared atlas. Coordinates here use a 256 by 128 band.
export function ink(g,style,x,y,size){
 if(!style||style==='none')return
 if(themes[style]){
  g.save();g.translate(x-size*.54,y-size*.54)
  g.scale(size*1.08/91,size*1.08/91);g.beginPath();g.rect(0,0,91,91);g.clip()
  g.translate(-83,0);wrapInk(g,style,1,0,94,true);g.restore()
  return
 }
 g.save();g.translate(x,y);g.scale(size/20,size/20)
 g.fillStyle=g.strokeStyle='#192332';g.lineWidth=2.4;g.lineCap='round';g.lineJoin='round'
 const path=(d,fill=false)=>g[fill?'fill':'stroke'](new Path2D(d))
 if(style==='sun'){
  path('M0 -6 A6 6 0 1 0 .01 -6')
  for(let i=0;i<10;i++){g.rotate(Math.PI/5);path('M0 -7 L1 -11')}
 }
 if(style==='anchor')path('M0 -5 A3 3 0 1 0 -.01 -5 M0 -5 V10 M-5 -3 H5 M-10 2 Q0 17 10 2 M-10 6 V2 H-6 M6 2 H10 V6')
 if(style==='heart'){
  path('M0 9 Q-16 -2 -8 -7 Q-4 -10 0 -5 Q5 -11 9 -6 Q13 -1 0 9Z',true)
  g.fillStyle='#ae3938';path('M0 6 Q-11 -2 -7 -5 Q-3 -8 0 -2 Q5 -9 7 -5 Q10 -3 0 6Z',true)
  path('M-10 4 L10 -3')
 }
 if(style==='bolt')path('M-1 -10 H8 L1 -2 H7 L-7 11 L-2 1 H-8 Z',true)
 if(style==='star'){
  g.beginPath();for(let j=0;j<10;j++){
   const a=j*Math.PI/5,r=j%2?4:11;g.lineTo(r*Math.sin(a),-r*Math.cos(a))
  }g.fill()
 }
 if(style==='skull'){
  path('M-5 9 V5 C-15 -5 -5 -10 0 -10 C8 -10 14 -2 5 5 V9Z',true)
  g.fillStyle='#d7bd92';path('M-7 -3 L-1 -1 L-3 2 H-6 Z M7 -3 L1 -1 L3 2 H6 Z M-2 10 V6 H-1 V10 M1 10 V6 H2 V10',true)
 }
 if(style==='tribal')path('M-9 -10 Q4 -6 -1 3 L7 -9 L5 2 L11 -2 L0 11 L-3 4 L-10 8 L-5 0 Z',true)
 // Palermo flash. Silhouettes use the same 20-unit square as the smaller marks.
 const dark='#151825'
 function fill(d,c){
  g.fillStyle=c;path(d,true);g.lineWidth=1.45;path(d)
 }
 if(style==='Cala'){
  fill('M-9 2 H9 L5 7 H-5 Z','#ca4233')
  fill('M-1 -10 V0 H-8 Z M1 -7 V0 H8 Z','#f6d188')
  g.lineWidth=2;path('M-10 8 Q-7 11 -4 8 Q0 11 4 8 Q7 11 10 8')
 }
 if(style==='Ficodindia'){
  fill('M-3 9 Q-1 2 -5 1 C-13 -3 -6 -9 -3 -4 L0 -1 C-7 -12 7 -12 3 -3 L2 1 C10 -10 13 3 4 4 L3 9Z','#418265')
  for(const [u,v] of [[-7,-6],[0,-9],[8,-4]]){g.fillStyle='#ed5943';g.beginPath();g.arc(u,v,2.3,0,7);g.fill();g.stroke()}
  g.fillStyle=dark;g.fillRect(-1,2,2,3)
 }
 if(style==='Rosalia'){
  fill('M-2 9 Q-10 7 -10 1 L0 5 L10 0 Q8 8 -2 9Z','#49774d')
  fill('M0 7 Q-12 0 -7 -6 Q-4 -10 0 -7 Q7 -11 8 -4 Q9 3 0 7Z','#d64045')
  g.lineWidth=1.6;path('M-7 -5 Q0 4 6 -6 M-6 -2 Q5 -11 3 -3 M-5 3 Q2 3 6 -3')
 }
 if(style==='Rosanero'){
  fill('M0 -4 L-9 -9 L-6 -2 L-10 1 L-4 4 L0 10 L4 4 L10 1 L6 -2 L9 -9 Z','#ef91ae')
  g.fillStyle=dark;path('M-9 -9 L-1 -3 L1 -8 L5 -5 L2 -3 L4 3 L0 9 L-3 3Z',true)
 }
 if(style==='Maiolica'){
  g.fillStyle=dark
  for(let n=0;n<4;n++){
   path('M0 -11 L4 -6 L0 -2 L-4 -6 Z M5 -5 H9 V-1 H5 Z',true)
   g.rotate(Math.PI/2)
  }
  g.fillStyle='#e2a43c';g.fillRect(-2,-2,4,4)
 }
 if(style==='Santuzza'){
  fill('M-7 -5 L-4 -1 L0 -7 L4 -1 L7 -5 L5 2 H-5 Z','#f5bf41')
  fill('M0 10 C-15 -1 -4 -2 0 2 C4 -2 15 -1 0 10Z','#ba2e39')
  g.lineWidth=1.6;path('M-10 -4 L-9 -1 M10 -4 L9 -1 M-5 -9 L-4 -7 M5 -9 L4 -7')
 }
 g.restore()
}
export function shine(r,f){
 r(0,0,256,128,'#14161f')
 for(let x=0;x<256;x+=32){
  const y=18+Math.sin(x*1.82)*8
  f('#292f3b',x,8,x+21,y,x+30,78,x+12,104,x+3,83)
  f('#616c7a',x+5,y,x+23,y+5,x+25,y+18,x+19,y+9)
  f('#050911',x,86,x+30,69,x+9,89,x+24,97,x+8,94)
  f('#495768',x+2,75,x+29,62,x+14,74)
  f('#3f4856',x+14,99,x+24,100,x+4,114)
 }
 r(0,112,256,16,'#0e0e16')
 for(let x=0;x<256;x+=4)r(x,112,1,16,'#41434a')
}
export function shirt(g,sp,s,r,f,o){
 if(sp.top==='linen'||sp.top==='waistcoat'){
  r(126,0,5,128,'#44374533')
  for(let y=30;y<123;y+=17)o(128,y,1.7,2,'#655154')
  f(s,107,0,149,0,127,27)
  for(const d of [-1,1]){
   g.save();g.translate(128,0);g.scale(d,1)
   f('#63575865',1,25,18,0,38,25,27,22,15,33)
   f('#fffefa',1,21,14,0,25,0,37,22,22,17,14,28)
   if(sp.top==='waistcoat'){
    f('#181621',26,0,128,0,128,125,30,115,-3,128,-3,75)
    f('#3d3841',26,0,40,29,30,30,35,38,2,76)
    r(18,87,22,4,'#514953')
   }
   g.restore()
  }
  if(sp.top==='waistcoat')for(let y=78;y<120;y+=16)o(128,y,2,2,'#bda776')
 }
 if(['sigil','wings','eclipse'].includes(sp.top)){
  const bone='#f1e8d1',rust='#be5843'
  g.save();g.translate(128,0);g.strokeStyle=bone;g.lineWidth=2.5
  const path=d=>g.stroke(new Path2D(d))
  const label=(text,y,colour,size)=>{g.fillStyle=colour;g.textAlign='center';g.font='900 '+size+'px serif';g.fillText(text,0,y,71)}
  if(sp.top==='sigil'){
    path('M-36 73 L-22 29 L-15 69 Z M-8 32 L7 73 L-5 83 L-11 68 Z M-10 68 L8 68 M11 29 L27 78 M9 64 L36 61')
    r(-36,87,72,13,bone);label('RUE OBERKAMPF',97,'#231b20',11)
  }else if(sp.top==='wings'){
   label('VESPRO',39,bone,18)
   for(const d of [-1,1]){
    g.save();g.scale(d,1)
    path('M1 89 Q-9 73 2 57 L12 47 L10 71 L32 43 L25 76 L10 92 Z M14 78 L26 62 M18 56 L26 47')
    g.restore()
   }
   label('PALERMO',107,bone,11)
  }else{
   label('ECLISSI',39,rust,16)
   o(0,67,24,25,rust);o(6,61,22,22,'#211d26')
   for(let i=-3;i<=3;i++)f(bone,i*7,105,i*6+4,78,0,51,i*7+2,77)
   path('M-32 89 L-32 44 L32 44 L32 89')
  }
  g.restore()
 }
 if(sp.top==='sugo'){
  r(0,0,256,128,'#fff9e8')
  for(let i=0;i<256;i+=4)r(i,0,1,128,'#785c3e16')
  for(const x of [0,128,256]){
   o(x,0,29,40,'#c6beab');o(x,0,27,38,'#fffcf4');o(x,0,24,34,s)
  }
  for(const x of [64,192]){o(x,0,23,48,'#c8c5b2');o(x,0,20,45,s)}
  for(const [x,y,w] of [[119,47,5],[126,57,3],[115,54,2],[146,83,6],[140,79,3],[146,92,2],[152,75,1],[104,99,2],[135,67,1]]){
   o(x,y,w+1,w*1.3+1,'#e9793280');o(x,y,w,w*1.3,'#b63018');f('#d74c1c',x-2,y,x+2,y,x+1,y+w*2.5)
  }
 }
 if(sp.top==='bomber'){
  shine(r,f);o(128,0,28,26,'#0a0f18');o(128,0,19,16,s)
  r(125,22,6,106,'#070912');r(127,23,1.6,104,'#a1a5a8');r(126,26,5,9,'#b9b7a6')
  for(const x of [89,151]){f('#080b12',x,76,x+17,92,x+17,100,x,83);r(x,80,3,4,'#a1a6b3')}
 }
 if(sp.top==='metal'){
  r(0,0,256,128,'#1c1921');o(128,0,19,16,s)
  const bone='#f6dfac',red='#dc432c'
  for(const d of [-1,1]){
   g.save();g.translate(128,0);g.scale(d,1)
   f(red,6,89,39,43,35,64,27,70,37,68,12,95,24,77)
   f(bone,9,75,35,52,27,64,15,75,26,72,10,84)
   f(red,0,48,14,46,24,37,19,52,8,63);g.restore()
  }
  f(bone,112,65,119,54,137,54,144,65,141,82,136,87,135,97,121,97,120,87,115,82)
  f('#201820',115,68,126,73,123,80,117,78);f('#201820',141,68,130,73,133,80,139,78)
  f('#201820',128,78,124,85,132,85);for(let i=123;i<136;i+=3)r(i,90,1,8,'#201820')
  g.fillStyle=bone;g.textAlign='center';g.font='900 italic 23px sans-serif';g.fillText('SCIARRA',128,42,76)
  g.fillStyle=red;g.font='bold 10px sans-serif';g.fillText('PALERMO',128,110,56)
  g.fillStyle=bone;g.fillText('TOUR',9,32,17);g.fillText('1991',247,32,17)
 }
 if(sp.braces){
  const strap='#651e24'
  for(let x of [97,150]){
   r(x-1,0,11,128,'#251723');r(x,0,9,128,strap);r(x+2,0,1,128,'#c2654e')
   for(let y of [50,115]){r(x-1,y,11,10,'#e6c897');r(x+1,y+2,7,5,strap)}
  }
  f(strap,19,0,32,0,5,70,5,128,0,128,0,48);f(strap,237,0,224,0,251,70,251,128,256,128,256,48)
 }
}

// Full wraps share the per-limb UV strips. Clip at the hem after drawing the
// sleeve design in skin coordinates so changing shirts reveals the same ink.
const themes={
 Marina:['#152839','#467f91','Cala','anchor','star','heart'],
 Blackwork:['#171927','#323246','skull','tribal','bolt','star'],
 Mosaico:['#1a2c51','#168592','Maiolica','Maiolica','star','Maiolica'],
 Giardino:['#211c30','#316d56','Rosalia','Ficodindia','Santuzza','heart']
}
export function wrapInk(g,style,side,hem,end,arm,skin='#e1b178'){
 const theme=themes[style]
 if(!theme)return false
 const [dark,mid,a,b,c,d]=theme
 const motifs=side>0?[a,b,c,d]:[b,a,d,c]
 const base=arm?2:35
 const glyph=(name,x,y,w)=>{
  g.save();g.translate(x,y);g.scale(1,.49);ink(g,name,0,0,w);g.restore()
 }
 g.save()
 g.beginPath();g.rect(0,hem,256,end-hem);g.clip()
 const band=(y,h,col=dark)=>{g.fillStyle=col;g.fillRect(0,y,256,h)}
 const path=(d,col)=>{g.fillStyle=col;g.fill(new Path2D(d))}
 band(base,4);band(base+6,2,mid);band(end-6,4);band(end-10,2)
 for(let row=0;row<3;row++){
  const y=base+10+row*24
  for(let i=-1;i<9;i++){
   const x=32*i+(row%2)*16
   g.save();g.translate(x,y)
   if(style==='Marina'){
    path('M0 20 Q-3 1 21 2 L12 7 Q21 3 34 10 Q6 7 9 23Z',dark)
    path('M12 22 Q13 9 32 13 L23 16 L29 22Z',mid)
   }else if(style==='Blackwork'){
    path('M-2 0 L16 7 L34 0 L34 8 L16 18 L-2 8 Z M12 20 L16 17 L20 20 L16 23Z',dark)
    path('M-2 13 L10 19 L-2 24Z M34 13 L22 19 L34 24Z',mid)
   }else if(style==='Mosaico'){
    path('M-1 0 L14 10 L0 21 L-14 10Z',dark)
    path('M0 3 L8 10 L0 17 L-8 10Z',mid)
    path('M16 13 L22 19 L16 26 L10 19Z','#dc8a29')
   }else{
    path('M-4 22 Q21 10 33 1 Q27 11 20 13 Q33 11 35 21 Q24 23 14 16 L-4 25Z',dark)
    path('M14 11 Q-3 13 1 1 Q15 1 14 11Z M19 15 Q26 13 31 19Z',mid)
   }
   g.restore()
  }
 }
 for(const [i,x,y,w] of [[0,128+side*12,base+26,68],[1,124-side*8,end-27,56],[2,128+side*83,base+45,44],[3,128-side*77,end-26,43]]){
  g.save();g.fillStyle=skin
  g.beginPath();g.ellipse(x,y,w*.56,w*.273,0,0,Math.PI*2);g.fill()
  g.strokeStyle=dark;g.lineWidth=3;g.stroke()
  glyph(motifs[i],x,y,w*.81);g.restore()
 }
 g.restore()
 if(arm){
  band(96,3,dark)
  glyph(motifs[3],128+side*38,105,36)
  glyph(motifs[2],128-side*16,104,24)
  for(let j=0;j<4;j++)glyph(j%2?'bolt':'star',82+j*32,116,15)
 }
 return true
}
