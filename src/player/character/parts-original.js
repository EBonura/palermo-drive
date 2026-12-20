import {bindDriver} from './rig.js'
import {ink as stamp,shine,shirt,wrapInk} from './prints.js'
// Small continuous UV bands. Every garment shares the same texture and draw.
export function build(T,p,portrait){
 const c=typeof document==='undefined'?null:document.createElement('canvas');
 if(c)c.width=c.height=512;
 const g=c?.getContext('2d'),group=new T.Group();
 const parts=[],v=[],uv=[],rgb=[],zones={},pi=Math.PI;
 const {body:B,face:F,hair:H,hat:A,beard:D,top:S,bottom:L,shoes:K,glasses:G,skin:s,hairColor:h,shirt:t,pants:b,shoeColor:q,accent:a}=p;
 const sp=p.game,bomber=sp.top==="bomber",cut=sp.hat==='fazzoletto'?'none':sp.hair
 const cream='#fff2d6',ink='#251b21',steel='#50352b';
 function tile(key,x,y,w,d,col,fn){
  zones[key]=[x+1.5,y+1.5,w-3,d-3];
  if(!g)return;
  g.save();g.translate(x,y);g.scale(w/256,d/128);g.beginPath();g.rect(0,0,256,128);g.clip();
  function box(x,y,w,d,col){g.fillStyle=col;g.fillRect(x,y,w,d)}
  function shape(col,...pts){g.fillStyle=col;g.beginPath();for(let i=0;i<pts.length;i+=2)g.lineTo(pts[i],pts[i+1]);g.fill()}
  function oval(x,y,w,d,col){g.fillStyle=col;g.beginPath();g.ellipse(x,y,w,d,0,0,2*pi);g.fill()}
  box(0,0,256,128,col);fn?.(box,shape,oval);
  const soft=g.createLinearGradient(0,0,0,128);
  soft.addColorStop(0,'#ffefd512');soft.addColorStop(.4,'#ffffff00');soft.addColorStop(1,'#24102a30');box(0,0,256,128,soft);g.restore()
 }
 function paintHead(expression){tile('head',0,0,512,128,s,(r,f,o)=>{
   if(cut==='balding'){r(0,27,79,55,h);r(177,27,79,55,h)}
   if(cut==='knot'||cut==='fade'||cut==='sweep'){
    r(0,15,256,66,h+'77');r(79,28,98,57,s)
    f(h,69,0,183,0,177,32,151,23,127,27,97,22,77,31)
   }else if(H){
    const border=H===1?78:82;
    r(0,0,border,86,h);r(256-border,0,border,86,h);
    r(0,0,256,H===3?36:25,h);
    if(H===2||H===3)for(let i=82;i<=172;i+=9)f(h,i-7,21,i+10,21,i-6,30+10*Math.sin(i));
   }
   if(sp.beard==='stubble')for(let i=88;i<169;i+=4)for(let j=86;j<117;j+=5){
     if(j<105&&Math.abs(i-128)<20)continue
     r(i+(j%2),j,1.8,2.6,h+'99')
   }
   stamp(g,sp.faceInk,158,78,12)
   g.save();g.translate(0,85);g.scale(1,.384)
   g.beginPath();g.rect(0,0,77,105);g.rect(179,0,77,105);g.clip()
   const collar=wrapInk(g,sp.neckInk,1,0,100,false,s)
   g.restore()
   if(!collar)stamp(g,sp.neckInk,185,100,22)
   if(sp.beard==='trim')f(h+'db',74,61,92,89,107,98,115,109,141,109,149,98,165,89,182,61,171,114,132,125,87,114)
   else if(D===3)f(h,76,65,95,87,114,93,128,90,144,93,163,86,180,65,185,128,71,128);
   if(sp.beard==='point'){
    f(h,112,110,142,110,138,124,128,128,116,124)
    r(125,103,7,5,h)
   }else if(D===2)f(h,117,99,139,99,135,127,121,127);
   if(expression)expression.mouth(f,o);
   else {
    f('#542521',116,97,128,99,141,96,134,102,123,102);
    f(cream,119,98,128,99,137,98,133,100,124,100);
   }
   if(sp.beard==='point')f(h,105,94,112,88,129,85,146,88,151,94,129,91)
   else if(D)f(h,128,85,135,84,145,90,151,85,151,94,141,96,128,91,114,96,104,94,104,85,111,90,121,84);
   for(const sign of [-1,1]){
    g.save();g.translate(128,0);g.scale(sign,1);
    if(expression)expression.eye(g,r,f,o,sign);
    else {
     o(17,62,16,10,'#5b211d48');
     f(cream,5,62,10,55,22,54,29,61,23,69,10,68);
     o(15,61,6,8,ink);o(15,61,5,7,p.eye);o(15,61,2.6,6,ink);r(12,56,3,4,cream);
     f(ink,4,58,11,52,24,52,32,48,26,57,14,55);
     f(h,3,F===1?49:44,19,36,31,39,20,42,5,F===1?54:49);
    }
    f('#962e2755',20,73,32,65,29,74,23,78);
    if(sp.old){
      f('#652c286e',7,70,25,72,29,69,23,75)
      f('#652c287d',28,62,36,59,29,65,36,68)
      f('#75282266',15,86,22,90,24,100)
      r(1,31,15,1.6,'#75282266')
    }
    if(sp.glasses!=='none'){
     const tort=sp.glasses==='tortoise',frame=tort?'#753c22':ink
     if(sp.glasses==='ruby'){
       f('#e7b788',1,51,12,46,31,48,34,58,28,74,18,78,6,73,2,62)
       f('#a72d22c9',3,52,14,48,29,50,32,58,27,72,17,76,8,71)
       f('#ffb48499',7,52,21,50,8,60)
       r(0,49,6,2,'#ffc883')
     }else if(sp.glasses==='optical'){
       r(2,48,30,3,ink);r(2,49,3,21,ink);r(29,50,3,20,ink);r(4,69,26,3,ink)
       f('#c6eafa77',6,52,17,52,7,64)
     }else if(sp.glasses==='wrap'){
       f('#18141f',0,46,40,51,32,73,14,74,3,65)
       f('#483846',4,50,34,54,30,69,14,70,7,63)
       f('#a8a1ad',7,52,25,54,9,60)
     }else if(sp.glasses==='rect'){
       r(2,49,30,24,ink);r(5,52,24,18,'#324956');f('#87c4d2',7,54,19,54,8,65)
     }else{
       o(17,61,15,16,frame);o(17,61,12,13,tort?'#a06434':'#46697a')
       if(tort)for(let t=0;t<6;t++)o(17+13*Math.cos(t),61+14*Math.sin(t),2,2,'#efac55')
       o(13,56,3,4,cream)
     }
     r(0,55,5,3,frame);r(30,54,41,4,frame)
    }
    g.restore()
   }
 })}
 paintHead();
 tile('torso',0,128,512,128,S===3?'#322e33':t,(r,f,o)=>{
  o(128,0,21,19,'#24152d55');o(128,0,17,15,s)
  if(sp.top==='vneck'){f(ink,103,0,153,0,128,37);f(s,107,0,149,0,128,31)}
  if(sp.top==='sleeveless')o(128,0,19,28,s)
  if(sp.top.endsWith('polo')){
   f('#29172766',102,0,128,18,154,0,149,27,128,19,106,27)
   f('#ffeed455',103,0,128,18,153,0,147,21,128,17,108,21)
   r(126,18,4,21,'#26141e77');o(128,24,1.7,2,cream);o(128,32,1.7,2,cream)
  }
  if(sp.leather){
   f(t,107,0,149,0,144,128,112,128)
   for(const k of [-1,1]){g.save();g.translate(128,0);g.scale(k,1)
    f('#58515a',18,0,33,23,23,25,30,29,14,65);r(20,84,18,4,ink);r(15,60,2,68,'#b1afb5');o(24,19,2,2,cream);g.restore()}
  }
  shirt(g,sp,s,r,f,o)

  if(sp.chain){
   for(let i=-22;i<=22;i++)o(128+i,46-i*i*.067,1.55,2.1,i%2?'#ffd75a':'#c68129')
   o(128,51,5,7,'#be7824');o(128,50,4,5,'#ffe287')
  }
  if(sp.leather && sp.tags){
   // Folded lapels, metal snaps and enamel pins.
   f('#4a4651',93,20,107,9,119,76,91,36,101,33)
   f('#605a69',159,11,168,29,151,35,163,37,137,92)
   for(const [x,y] of [[99,23],[98,39],[160,24],[155,41]])o(x,y,2.2,2.6,'#ddd9d6')
   o(97,53,4,5,'#201d25');o(97,53,3,3.5,'#c25243')
   f('#e7d7b2',99,60,107,62,105,69,98,66)
  }
  if(sp.tags){
   for(const k of [-1,1])for(let i=0;i<25;i++)o(128+k*(23-i*.9),i*2.35,1.25,1.55,'#ccc6bd')
   for(const k of [-1,1]){
    g.save();g.translate(128+k*4,56+k*5);g.rotate(-k*.19)
    r(-5,0,10,17,'#928e91');r(-4,1,8,13,'#dad4c9');r(-3,4,5,2,'#706978');g.restore()
   }
  }
  if(sp.scarf){
   r(0,0,256,21,ink);r(0,4,256,11,'#f599b2');r(144,10,15,74,ink)
   for(let y=16;y<81;y+=16)r(144,y,15,9,'#ffa0bb')
   for(let i=144;i<159;i+=3)r(i,82,2,9,cream)
  }
  for(const x of [80,165])f('#1a172a33',x,8,x+9,46,x,37);
  f('#14132b32',82,106,113,115,156,111,112,119)
 });
 for(const side of [-1,1])tile(side===1?'arm':'arm2',side===1?0:128,side===1?256:448,128,side===1?128:64,s,(r,f)=>{
   const rolled=sp.top==='linen'||sp.top==='waistcoat'
   const sleeve=rolled?55:bomber||sp.top.startsWith('long')?94:S===5?0:41
   if(sleeve){r(0,0,256,sleeve,sp.leather?'#28252a':t);r(0,sleeve-5,256,5,'#170c2344')}
   if(rolled){r(0,44,256,10,'#faf5ed');r(0,54,256,2,'#847670')}
   if(bomber){g.save();g.scale(1,.74);shine(r,f);g.restore()}
   const mark=side===1?sp.leftArm:sp.rightArm
   const wrapped=wrapInk(g,mark,side,sleeve,94,true,s)
   if(sp.tattoo&&sleeve<90){
    r(0,81,256,4,'#23303c');r(0,86,256,2,'#23303c')
    for(let i=0;i<256;i+=64)f('#23303c',i,47,i+28,65,i+8,61,i+20,75,i-9,56,i+9,59)
   }
   if(!wrapped&&sleeve<90){
    g.save();g.translate(128+side*11,rolled?74:61);g.scale(1,.49)
    stamp(g,mark,0,0,58);g.restore()
   }
   r(0,96,256,2,'#8e422540')
   for(let x of [32,64,96,160,192,224]){
     f('#60242188',x,127,x+2,115,x+5,127)
     r(x+7,109,12,2,'#ffedbb50')
   }
 });
 for(const side of [-1,1])tile(side===1?'leg':'leg2',side===1?128:256,side===1?256:448,128,side===1?128:64,b,(r,f)=>{
   if(L===1||L===3)r(0,L===3?33:60,256,91,s);
   const mark=side===1?sp.leftLeg:sp.rightLeg
   if((L===1||L===3)&&!wrapInk(g,mark,side,L===3?33:60,121,false,s)){
    g.save();g.translate(128+side*8,82);g.scale(1,.43)
    stamp(g,mark,0,0,60);g.restore()
   }
   if(L===2)for(let x of [36,173]){r(x,30,46,34,'#17182544');r(x,30,46,6,'#fff6ca42')}
   if(L===0||L===2)f('#24132854',76,61,160,67,114,71)
 });
 tile('shoe',256,256,128,128,q,(r,f)=>{
  r(0,102,256,26,K===0?cream:ink);
  r(0,102,256,5,'#170e2055');r(0,116,256,12,'#10092560')
  r(0,0,256,9,ink)
  f('#fff4cd59',84,85,122,74,154,78,172,88,131,82)
  if(K===1){r(85,42,86,14,steel);r(116,43,24,10,'#ffbe60')}
  if(K!==1)for(let y=9;y<66;y+=17)r(100,y,56,5,K===2?ink:cream);
  if(!K)f('#ffffffaa',39,58,72,83,101,45,77,66)
 });
 tile('hair',384,256,128,128,h,(r,f,o)=>{
  if(cut.startsWith('curly'))for(let j=14;j<128;j+=24)for(let i=j%17;i<256;i+=29){o(i,j,14,13,'#20112266');o(i,j-4,10,8,h);o(i-4,j-7,6,2,'#ffffff40')}
  if(cut==='centre'||cut==='sidepart')r(cut==='centre'?126:103,0,4,109,'#18101a99')
  if(cut==='buzz')for(let j=0;j<128;j+=6)for(let i=j%9;i<256;i+=11)r(i,j,3,3,'#25102166')
  for(let i=0;i<256;i+=17)f('#190e1936',i,20,i+12,120,i+4,104)});
 tile('hat',0,384,128,128,a,(r,f,o)=>{
  r(0,89,256,20,A===4?'#b63331':'#20151e4d');
  if(sp.hat==='vigile'){r(0,68,256,60,'#16253e');o(128,58,17,22,'#edb441');r(125,47,6,21,cream);r(119,54,18,6,cream)}
  else if(A===3){for(let i=0;i<256;i+=20)f('#ffffff30',i,20,i+6,100,i-9,120)}
  else if(A===2){o(128,54,19,21,cream);f(t,119,39,138,39,137,55,125,56,125,70,119,70)}
 });
 tile('skin',128,384,128,64,s);tile('cloth',256,384,128,64,b);tile('navy',384,384,64,128,'#14203a');tile('gold',448,384,64,128,'#ffc842');
 // Flat shading duplicates shared corners per face. During a roll, skin
 // each original point only once to find contact with the ground.
 const points=new Map(),support=[];
 function vertex(P,key,u,w){
   if(points.get(P)!==key){points.set(P,key);support.push(parts.length)}
   parts.push(key);v.push(...P);
   const [x,y,tw,th]=zones[key];uv.push((x+tw*u)/512,1-(y+th*w)/512)
 }
 function tri(key,i,j,k){
   const a=new T.Vector3(...i[0]),norm=new T.Vector3(...j[0]).sub(a).cross(new T.Vector3(...k[0]).sub(a)).normalize();
   const shade=.76+.22*norm.y+.1*norm.z-.06*norm.x;
   for(let x of [i,j,k]){vertex(x[0],key,x[1],x[2]);rgb.push(shade,shade,shade)}
 }
 function loft(key,n,sections,adjust,cap=true){
   const rings=sections.map(([y,rx,rz,x=0,z=0,w],k)=>Array.from({length:n+1},(_,i)=>{
    const theta=2*pi*(i%n/n-.5),sn=Math.sin(theta),cs=Math.cos(theta);
    const point=[x+rx*sn,y,z+rz*cs]
    if(bomber&&(key==='torso'||key.startsWith('arm'))){
     const volume=(key==='torso'?[1,1.17,1.31,1.14,1.14]:[1,1,1.32,1.44,1.4,1.25])[k]
     point[0]=x+rx*sn*volume;point[2]=z+rz*cs*volume
     if(key.startsWith('arm')&&k>1)point[0]+=Math.sign(x)*.032
    }
    adjust?.(point,sn,cs,k);
    return [point,i/n,w??1-k/(sections.length-1)]
   }));
   for(let r=1;r<rings.length;r++){
     const l=rings[r-1],u=rings[r];
     for(let i=0;i<n;i++){
      tri(key,l[i],l[i+1],u[i+1]);tri(key,l[i],u[i+1],u[i])
     }
   }
   if(cap)for(let i=1;i<n-1;i++){
    let lo=rings[0],hi=rings.at(-1);
    if(key!=='head'&&!key.startsWith('leg'))tri(key,lo[0],lo[i+1],lo[i]);if(!key.startsWith('leg'))tri(key,hi[0],hi[i],hi[i+1])
   }
 }
 const width=[.86,1.07,1.18,.94][B],waist=[.171,.192,.263,.168][B],hip=[.184,.208,.253,.231][B],shoulder=[.185,.247,.231,.19][B];
 const topY=1.31, armX=shoulder-.014;
 loft('torso',8,[
  [S===2?.685:.781,hip*1.105,.178*width,0,.014,1],
  [.886,hip*1.07,.179*width,0,.023,.78],
  [1.012,waist,B===2?.231:.145*width,0,B===2?.05:.015,.53],
  [1.214,shoulder+.006,.161*width,0,.008,.25],
  [topY,.125,.117,0,0,0]
 ]);
 for(let d of [-1,1]){
   const r=[.053,.078,.069,.052][B];
   loft(d===1?'arm':'arm2',5,[
    [.687,.039,.055,d*(armX+.211),.085,1],
    [.767,.061,.079,d*(armX+.224),.074,.854],
    [.844,.039,.046,d*(armX+.202),.05,.745],
    [1.018,r*.94,r*.92,d*(armX+.143),.009,.475],
    [1.105,r*1.13,r*1.16,d*(armX+.101),.005,.304],
    [1.258,r*1.35,r*1.38,d*armX,0,0]
   ],(p,s,c,k)=>{p[1]+=d*s*(k===5&&S===5?-.025:k===5?.033:k>2?.028:0);if(!k)p[1]+=.017*(1-c)+d*s*.009});
   // A tapered thumb curls toward the palm and overlaps the knuckles.
   const palm=(u,y,z)=>[[d*(armX+.224+u),y,z],.5,.5]
   const root=[palm(-.039,.793,.081),palm(.011,.777,.132),palm(-.023,.738,.113)]
   const end=[palm(-.061,.755,.125),palm(-.042,.745,.154),palm(-.053,.722,.141)]
   const thumb=(a,b,c)=>tri('skin',a,d>0?b:c,d>0?c:b)
   for(let j=0;j<3;j++){
    const k=(j+1)%3
    thumb(root[j],root[k],end[k]);thumb(root[j],end[k],end[j])
   }
   thumb(...end)
   const x=(hip*.49+.009)*d;
   const radius=hip*.51;
   loft(d===1?'leg':'leg2',5,[
    [.101,radius*.70,.078,x*1.18,0,1],
    [.34,radius*.87,.092,x*1.12,-.01,.69],
    [.5,radius,.106,x*1.08,.006,.46],
    // Tuck the top of the thigh inside the narrower back of the blouse.
    B===3?[.853,radius*.86,.096,x*.88,.012,0]:[.853,radius*.97,.124,x*.91,0,0]
   ]);
   // Broad toe, narrower heel and a raised instep. Keep the sole flat.
   const w=[.112,.1,.109][K],toe=[.233,.21,.222][K]
   loft('shoe',6,[
    [.001,w,.16,x*1.18,0,1],
    [.073,w,.16,x*1.18,0,.62],
    [K===2?.214:.15,.086,.106,x*1.18,0,0]
   ],(pt,sn,cs,k)=>{
     const fore=cs>.2
     pt[2]=k===2?cs*.11:cs<-.8?-.118:cs<0?-.091:cs>.8?toe:toe-.059
     pt[0]=x*1.18+Math.sign(sn)*(Math.abs(sn)<.01?0:k===2?.078:fore?w:w*.82)+d*pt[2]*.125
     if(k===1)pt[1]+=(K===2?.03:0)+(fore?.013:0)
     if(k===2&&fore)pt[1]-=.012
   });
 }
 if(L===3)loft('cloth',8,[[.536,hip+.059,.208],[.777,hip+.022,.187]],null,false);
 const rx=[.158,.179,.185,.158][F],jaw=[.114,.158,.132,.086][F];
 const headStart=parts.length;
 loft('head',8,[
   sp.beard==='longbeard'?[1.233,.074,.065,0,.115,1]:[1.263,.075,.077,0,.018,1],
   sp.beard==='longbeard'?[1.311,.158,.153,0,.044,.9]:[1.325,jaw,.135,0,.034,.9],
   [1.405,rx*.97,.155,0,.021,.68],
   [sp.old?1.472:1.487,rx,.168,0,.006,.45],
   [1.59,rx*.96,.148,0,-.008,.17],
   [1.644,.11,.095,0,-.005,0]
 ]);

 const tip=[0,1.418,[.213,.234,.206,.222][F]];
 const corners=[[0,1.497,.16],[-.036,1.406,.151],[0,1.39,.164],[.036,1.406,.151]];
 for(let i=0;i<4;i++)tri('skin',[corners[i],0,0],[corners[(i+1)%4],1,0],[tip,.5,.5]);
 for(const d of [-1,1]){
  const z=[d*(rx+.017),1.43,.018];
  const points=[[d*(rx-.035),1.388,0],[d*(rx+.027),1.478,-.008],[d*(rx-.036),1.464,.012],[d*(rx-.024),1.435,-.043]];
  if(sp.earring&&d===1){
   const stud=[[rx-.012,1.419,.077],[rx+.019,1.436,.067],[rx+.031,1.412,.063],[rx+.005,1.392,.076]]
   for(const [i,j] of [[1,2],[2,3]])tri('gold',[stud[0],0,0],[stud[i],1,0],[stud[j],.5,1])
  }
  for(const [i,j] of [[0,1],[1,2],[2,0],[3,1]].slice(0,sp.earring&&d===1?2:4))tri('skin',[points[i],0,0],[points[j],1,0],[z,.5,.5])
 }
 const crown=rx+.015;
 // Short styles fit under headwear. A tied style spends its upper ring on the knot.
 const tie=cut==='bun'||cut==='pony'||cut==='knot'
 if(H){
   const drop=({waves:.264,bob:.11,lob:.185,long:.33,centre:.27,curlyl:.28,wavy:.18})[cut]||0
   const volume=({waves:.059,fade:.047,sweep:.061,buzz:.002,quiff:.072,cowlick:.093,curlys:.065,curlyl:.06,wavy:.047,idol:.032,sidepart:.024})[cut]??.015
   const rings=[[1.455,crown+.009,.184,0,-.013],
     [A?1.56:1.58,crown+volume*.47,.181+volume*.3,0,-.014],
     [A?1.608:1.648+volume,.116,.118,0,-.013]]
   if(A&&tie)rings.splice(1,1)
   loft('hair',A&&L===3?7:8,rings,(pt,sn,cs,k)=>{
    if(k===0){
     const front=cs>.1
     pt[1]=front?(A?1.547:cut==='idol'?1.514:cut==='buzz'?1.596:1.56):1.456-drop
     if(!front&&drop){pt[0]*=1.18;pt[2]-=.048}
     if(cut==='knot'||cut==='fade'||cut==='sweep'){
      pt[1]=cut==='knot'?1.574:1.541+sn*.036
      if(cut==='fade'&&front&&!A){pt[1]+=.056*cs-.034;pt[2]+=.024}
      if(cut==='sweep'&&front&&!A){pt[0]-=.027;pt[2]+=.016}
     }
     if(cut==='waves'){
      pt[1]+=.064*sn*cs;pt[0]*=1.08
      if(front)pt[1]+=cs*.065-.027
     }
     if(cut==='knot'){pt[0]*=.89;pt[2]*=.87;pt[1]+=.034*cs}
     if(!A && cut==='sweep')pt[1]-=.041*Math.max(0,cs)*Math.abs(sn)
     if(!A&&front&&cut==='sidepart')pt[1]+=sn*.059
     if(!A&&front&&cut==='centre')pt[1]+=cs*.08-.046
     if(cut.startsWith('curly')||cut==='wavy')pt[1]+=sn*cs*.064
    }
    if(k===1 && cut==='knot'){pt[0]*=.87;pt[2]*=.87;pt[1]+=.031}
    if(!A&&k===2){
     if(cut==='cowlick'){pt[0]-=.058;pt[1]+=sn*.058}
     if(cut==='sweep'){pt[0]+=.038;pt[1]-=sn*.047;pt[2]+=.035}
     if(cut==='fade'){pt[2]+=.04;pt[1]+=sn*.023}
     if(cut==='quiff'){pt[2]+=.072;pt[1]+=cs*.032}
     if(cut==='sidepart'){pt[0]+=.044;pt[1]-=sn*.034}
    }
   },!A)
   if(cut==='waves'&&!A){
    // Two tapered locks framing the face. Leave room for the eyebrows.
    for(const d of [-1,1])loft('hair',3,[
      [1.24,.012,.022,d*.215,.027],
      [1.435,.053,.043,d*.207,.067],
      [1.582,.064,.057,d*.15,.081]
    ],null,false)
   }
   if(!A && (cut==='fade'||cut==='sweep')){
    for(const d of [-1,1])loft('hair',3,[
      [1.518+(d===1?.024:0),.006,.01,d*.098,.161],
      [1.58,.067,.053,d*.074,.139],
      [1.648,.052,.035,d*.061,.108]
    ],null,false)
   }
   if(tie){
    const bun=cut!=='pony'
    loft('hair',4,bun?[[1.52,.067,.073,0,-.165],[1.67,.094,.093,0,-.155]]:
     [[1.15,.065,.068,0,-.231],[1.54,.079,.081,0,-.16]],null,true)
   }
 }
 if(A){
  const R=crown+.025;
  loft('hat',8,[
    [1.54,R,.199,0,-.008,1],
    [1.609,R+(A===1?.029:.003),A===1?.23:.201,0,A===1?.03:-.005,.59],
    [A===3?1.69:1.706,A===4?.156:.116,.124,A===1?-.037:0,-.024,0]
  ],(p,s,c,k)=>{if(A===3&&k===0){p[1]-=.31*Math.max(0,-c);p[2]-=.04*Math.max(0,-c)}if(A===1){p[1]-=c*.030+s*.024;p[0]-=.013}},false);
  const dots=Array.from({length:8},(_,i)=>[Math.sin(i*pi/4)*(A===4?.301:.17),A===4?1.579:A===1?1.518:1.55-.052*Math.cos(i*pi/4),.018+Math.cos(i*pi/4)*(A===4?.29:.128)+(A===4?0:.166)]);
  if(A!==3)for(let i=1;i<7;i++)tri(sp.hat==='vigile'?'navy':'hat',[dots[0],.5,.6],[dots[i],0,.7],[dots[i+1],1,.7]);
  const lid=Array.from({length:8},(_,i)=>[Math.sin(i*pi/4)*(A===4?.156:.116)+(A===1?-.050:0),(A===3?1.69:1.706)-(A===1?Math.cos(i*pi/4)*.030+Math.sin(i*pi/4)*.024:0),-.024+Math.cos(i*pi/4)*.124]);
  for(let i=1;i<7;i++)tri('hat',[lid[0],.5,.1],[lid[i],0,.12],[lid[i+1],1,.12])
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(v,3));
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geo.setAttribute('color',new T.Float32BufferAttribute(rgb,3));
 geo.computeVertexNormals();
 let map=null;
 if(c){map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.magFilter=T.NearestFilter}
 const mesh=new T.SkinnedMesh(geo,new T.MeshBasicMaterial({map,vertexColors:true,side:T.DoubleSide}));
 // Only opt-in portraits get extra UV frames. Crowd and wardrobe tiles use the original atlas.
 if(portrait&&c)portrait(mesh,p,paintHead,headStart);
 mesh.rollPoints=new Uint16Array(support);
 bindDriver(T,mesh,parts,armX,hip*.49+.009)
 mesh.name='Palermitano';group.add(mesh);group.userData.triangles=v.length/9;
 if(v.length/9>512)throw Error('Character exceeds 512 tris: '+v.length/9);
 return group;
}
