// Street elevations based on the linked photographs. Depths and returns are
// inferred from mapped footprints. No photographic textures are distributed.
import { begin,end,initShared,defMat,bx,frame,groundY,prism,pairsOf,panel,groundRange,gable,mul,tr,archBay,cyl } from './lmc-kit.js';

const sites = [
  // https://milazzo.life/chiesa-chiesa-di-san-giovanni-decollato-palermo-pa-85174/
  ["w1250795908", "San Giovanni Decollato", "decollato", 11.9, "#f1ede2", [-348.5, 409.5, 0.0739, -0.9973, 10.83], [-353.9, 409.1, -353.6, 428.3, -352.1, 431.7, -347.7, 432.7, -345.0, 429.7, -344.0, 425.8, -343.1, 409.9]],
  // https://tour.palermo.it/it/palermo/cosa-vedere/dettagli/chiesa-di-sant-ippolito
  ["w565444628", "Sant’Ippolito", "ippolito", 13.8, "#e3d8c4", [-607.45, -288.0, -0.8868, 0.4622, 10.6], [-605.0, -283.3, -589.4, -291.2, -592.2, -296.8, -593.5, -300.3, -609.9, -292.7]],
  // https://www.tripadvisor.com/Attraction_Review-g187890-d10356593-Reviews-Oratorio_dell_Immacolatella-Palermo_Province_of_Palermo_Sicily.html
  ["w233500614", "Oratorio dell’Immacolatella", "immacolatella", 17.4, "#dfa882", [444.35, -101.35, -0.8742, 0.4856, 9.27], [472.6, -111.3, 469.3, -117.1, 467.8, -119.5, 458.6, -114.4, 453.6, -111.8, 449.7, -109.6, 442.1, -105.4, 446.6, -97.3]],
  // https://www.viaggiarteecucina.it/wordpress/2015/09/il-restauro-di-san-giacomo-dei-militari/
  ["w86870867", "San Giacomo dei Militari", "giacomo", 8.6, "#f1e5c9", [-637.5, 282.25, 0.5917, 0.8061, 11.66], [-645.0, 261.5, -632.8, 278.8, -642.2, 285.7, -648.4, 276.3, -664.4, 286.6, -668.4, 280.8, -652.0, 271.1, -654.2, 267.5]],
  // https://www.palermodavedere.it/san-giovanni-alla-guilla.html
  ["w279881844", "San Giovanni alla Guilla", "guilla", 12.3, "#ac9e86", [-461.6, -39.95, -0.669, 0.743, 9.55], [-451.5, -43.9, -458.0, -36.7, -461.4, -39.8, -463.7, -41.8, -465.2, -43.2, -459.5, -49.5, -453.5, -56.2, -452.6, -57.2, -445.3, -50.7]],
  // https://panormvs28secolidistoria.blogspot.com/2016/04/chiesa-e-oratori-di-palermo-intra-moenia.html
  ["w86873789", "Santa Maria dell’Itria alla Pinta", "pinta", 13.8, "#eee7d3", [-642.35, 612.35, -0.4439, -0.8961, 11.94], [-647.7, 615.0, -637.0, 609.7, -628.7, 627.2, -638.7, 632.3]],
  // https://panormvs28secolidistoria.blogspot.com/2016/04/chiesa-e-oratori-di-palermo-intra-moenia.html
  ["w1130606246", "San Giuseppe al Collegio di Maria al Carmine", "carmine", 13.5, "#e8e2d2", [181.05, 576.5, -0.4061, -0.9138, 8.86], [186.8, 578.5, 193.3, 591.5, 194.4, 593.6, 194.7, 595.3, 194.4, 597.0, 193.9, 597.8, 193.5, 598.5, 192.1, 599.5, 190.4, 600.0, 188.6, 599.8, 187.1, 599.0, 185.9, 597.6, 179.5, 584.1, 178.7, 582.1, 177.0, 578.3, 185.1, 574.7]],
  // https://panormvs28secolidistoria.blogspot.com/2016/04/chiesa-e-oratori-di-palermo-intra-moenia.html
  ["w279886930", "Santissima Annunziata alle Balate", "balate", 11.6, "#eee6d8", [-349.45, 536.05, -0.3644, -0.9312, 7.41], [-346.0, 534.7, -335.6, 547.7, -334.5, 552.0, -337.1, 554.6, -340.1, 553.5, -341.3, 552.6, -345.3, 548.5, -349.1, 544.5, -352.3, 540.7, -352.9, 537.4]],
  // https://palermo.gds.it/articoli/cronaca/2023/12/08/palermo-rubata-la-cassetta-delle-offerte-nella-chiesa-di-santespedito-79bf0a50-c848-498e-8fb0-029878c1ced8/
  ["w278476553", "Sant’Espedito", "espedito", 12.3, "#ddd3bd", [-827.3, -1212.15, 0.896, -0.444, 16.9], [-853.9, -1208.5, -831.1, -1219.8, -829.7, -1216.9, -829.2, -1216.1, -833.3, -1214.1, -829.2, -1206.0, -825.2, -1208.0, -824.8, -1207.1, -823.5, -1204.5, -841.0, -1195.9, -846.3, -1193.3]],
  // https://commons.wikimedia.org/wiki/Category%3ASpirito_Santo_%28Palermo%29
  ["w279323461", "Spirito Santo all’Olivuzza", "spirito", 13.2, "#b97656", [-1171.5, -587.05, 0.227, 0.974, 11.9], [-1180.3, -609.5, -1182.1, -616, -1173.1, -618.4, -1170.5, -610.8, -1170.9, -610.7, -1165.7, -588.4, -1179.6, -585.2, -1182.6, -597.6, -1186.7, -596.6, -1187.6, -599.1, -1180.6, -600.9, -1182.8, -610]],
  // https://panormvs28secolidistoria.blogspot.com/2016/04/chiesa-e-oratori-di-palermo-intra-moenia.html
  ["w279885889", "Santa Maria degli Agonizzanti", "agonia", 16.4, "#a27b5b", [250.3, 119.5, 0.996, 0.0885, 9.03], [231.0, 114.4, 232.6, 114.4, 250.7, 115.0, 249.9, 124.0, 232.5, 123.5, 230.6, 123.4]],
];

// Draw in normalised façade coordinates with the origin at the top left.
function elevation(g,w,h,kind,wall){
  g.scale(w/100,h/140);
  const trim=kind==='decollato'?'#d3ac7a':kind==='ippolito'?'#9c8166':'#eee2cd';
  const shade='#70574a', glass='#2b2825';
  function box(x,y,a,b,c){g.fillStyle=c;g.fillRect(x,y,a,b);}
  function disk(x,y,r,c){g.fillStyle=c;g.beginPath();g.arc(x,y,r,0,2*Math.PI);g.fill();}
  function arch(x,y,r,ht,c,pointed=false){
    g.fillStyle=c;g.beginPath();g.moveTo(x-r,y+ht);
    g.lineTo(x-r,y+r);
    if(pointed){
      g.quadraticCurveTo(x-r,y+r*.4,x,y);
      g.quadraticCurveTo(x+r,y+r*.4,x+r,y+r);
    } else g.arc(x,y+r,r,Math.PI,Math.PI*2);
    g.lineTo(x+r,y+ht);g.fill();
  }
  function windowBay(x,y,a,b){
    box(x-a/2-2,y-2,a+4,b+4,trim);
    box(x-a/2,y,a,b,glass);
    for(let i=-1;i<=1;i++)box(x+i*a/4,y,.55,b,'#86796b');
    for(let i=1;i<6;i++)box(x-a/2,y+i*b/6,a,.45,'#86796b');
    box(x-a/2-3,y-3,a+6,1.6,shade);
    box(x-a/2-3,y+b+1,a+6,1.6,trim);
  }
  box(0,0,100,140,wall);
  for(let i=0;i<3200;i++)box((i*17.8)%100,(i*i*.367)%140,.5,1,'#5034100a');
  box(0,131,100,9,'#a59580');
  if(kind==='giacomo'){
    for(const x of [12,88])arch(x,61,5,51,glass);
    arch(50,24,21,116,'#b2966d',true);
    arch(50,38,15,102,'#4d3226',true);
    for(let x=36;x<65;x+=3)box(x,62,.4,78,'#261b14');
    box(49.6,39,.9,101,glass);
    return;
  }
  if(kind==='spirito'){
    for(let y=1;y<140;y+=3)box(0,y,100,.65,'#753e2e');
    box(31,16,38,124,'#efe9de');box(35,20,30,120,'#473432');
    for(let y=80;y<140;y+=9)box(35,y,30,.9,'#261b1a');
    box(35,56,30,20,'#aa9f91');box(48,45,4,30,'#f7f4e6');box(42,51,16,4,'#f7f4e6');
    box(0,0,100,13,'#ddd6c8');g.fillStyle='#50483e';g.textAlign='center';g.font='bold 6px serif';
    g.fillText('SPIRITO SANTO',50,9);
    return;
  }
  if(kind==='espedito'){
    windowBay(50,17,28,29);
    for(const x of [11,89])arch(x,27,4,20,glass);
    box(40,62,20,78,glass);box(40,73,20,4,wall);
    return;
  }
  if(kind==='balate'){
    disk(50,41,14,'#aa8861');disk(50,41,11,'#344342');
    box(49.6,30,.8,22,glass);box(39,40.6,22,.8,glass);
    disk(50,72,6,trim);box(40,77,20,5,trim);
    windowBay(50,86,26,54);box(38,88,24,52,'#243a34');
    box(49.5,88,1,52,'#12231d');
    return;
  }
  if(kind==='guilla'){
    for(const x of [44,56])arch(x,10,4,21,glass);
    box(0,32,100,2,shade);windowBay(18,100,10,27);
  }
  if(kind==='pinta'){
    windowBay(50,54,16,24);
    for(const x of [19,81])box(x-6,73,12,21,'#bcb49f');
    arch(50,93,10,47,'#563f32');return;
  }
  if(kind==='carmine'||kind==='agonia'){
    for(const x of [13,87]){
      windowBay(x,32,11,21);windowBay(x,91,13,30);
    }
    arch(50,21,9,27,'#574134');
    if(kind==='agonia')arch(50,54,16,28,'#553b31');
  }
  if(kind==='decollato'){
    for(const r of [15,13,11,9])disk(50,46,r,({15:trim,13:shade,11:'#13100e',9:'#232a2c'})[r]);
    box(43,75,14,18,trim);arch(50,78,5,15,'#74644e');disk(50,82,2,'#eee5ca');
    box(48,83,4,9,'#eee5ca');box(41,74,18,1.5,shade);
  }
  if(kind==='immacolatella'){
    for(const x of [21,79])windowBay(x,57,11,22);
    for(const x of [38,62])windowBay(x,12,12,13);
    for(const x of [40,60])disk(x,84,4,trim);
    disk(50,79,9,trim);disk(50,79,6,'#a38770');disk(50,77,2.5,'#f3e7cf');
    box(47,79,6,7,'#f3e7cf');
  }
  if(kind==='ippolito'){
    arch(50,15,18,44,trim);arch(50,19,15,40,glass);
    for(let x=38;x<=62;x+=6)box(x,26,1,33,'#b7ac94');
    for(const x of [13,87]){
      disk(x,14,5,trim);disk(x,14,3,shade);
      arch(x,23,6,28,shade);arch(x,26,5,24,'#49382e');
      arch(x,79,7,41,trim);arch(x,82,6,37,glass);
    }
    arch(50,70,17,22,trim);arch(50,74,14,16,glass);
  }
  box(36,92,28,48,trim);box(39,95,22,45,glass);
  for(const x of [40,50.5])for(const y of [97,118]){
    box(x,y,9.5,19,'#553828');box(x+1,y+1,7.5,17,'#34251f');
  }
}

function church([id,name,kind,H,wall,[x,z,nx,nz,W],flat]){
  const ring=pairsOf(flat);
  function build(){
    initShared();
    const y=groundY(x,z), F=frame(x,y,z,nx,nz);
    begin(y);
    const key='parish-'+kind;
    defMat(key,256,384,[1,1],(g,w,h)=>elevation(g,w,h,kind,wall));
    prism('plaster',ring,groundRange(ring).lo-1,y+H,{c:wall});
    prism('flat',ring,y+H,y+H+.1,{c:'#b39173'});
    panel(key,W,H,{M:F,p:[0,0,.045]});
    const trim=kind==='decollato'?'#ddbb89':kind==='ippolito'?'#aa9277':'#f1e4cf';
    function band(t,width,bottom,height,d,c=trim){
      bx('flat',F,t-width/2,t+width/2,bottom,bottom+height,-.03,d,{c});
    }
    band(0,W+.2,H-.25,.35,.28);
    if(kind==='espedito'||kind==='spirito'){
      const modern=kind==='spirito';
      const count=modern?5:3, pitch=modern?W/5:2.35;
      for(let i=0;i<=count;i++)band((i-count/2)*pitch,.41,H+.1,2.9,.25,wall);
      band(0,count*pitch+.6,H+3,.23,.4,wall);
      for(const i of [-1,0,1]) {
        const M=mul(F,tr(i*pitch,H+1.1,-.35));
        cyl('flat',.25,.46,.74,8,{M,c:'#483d32'});
        cyl('flat',.08,.08,1.17,6,{M,p:[0,.74,0],c:'#50433e'});
      }
      if(!modern){
        band(0,W+.3,H*.6,.3,.45);
        for(const s of [-1,1])for(const t of [.16,.34,.47])band(W*s*t,.64,0,H*.6,.32);
        for(let j=0;j<6;j++)band(0,W*.9-j*.3,j*.17,.17,2.6-j*.32);
        archBay('flat',2.6,2.4,1.85,2.22,.55,{M:F,p:[0,H+3.23,-.36],c:wall,cs:4});
      }
      const top=H+(modern?3.23:5.63);
      band(0,.1,top,1.32,.12,'#524c48');
      band(0,.82,top+.85,.1,.12,'#524c48');
    } else if(kind==='giacomo'){
      gable('flat','plaster',mul(F,tr(0,0,-9.5)),10.9,19,H+.12,2.3,{c:'#bc7951',wc:wall,ov:.08});
      for(const s of [-1,1])band(s*2.2,.65,4.3,.21,.25);
    } else {
      const portal=H*.345;
      band(0,W*.34,portal,.18,.39);
      for(const s of [-1,1]){
        const at=s*W*.128;
        band(at,.26,0,portal,.2);
        band(at,.43,portal-.3,.3,.34);
        band(at,.48,0,.45,.28);
        const edge=W*(kind==='ippolito'?.25:.445);
        band(s*edge,.58,0,H-.4,.16);
        band(s*edge,.85,H-.63,.32,.29);
      }
      if(kind==='decollato'){
        for(const s of [-1,1]){
          const at=s*W*.41;
          archBay('flat',1.54,2,1.03,1.74,.57,{M:F,p:[at,H+.1,-.56],c:trim,cs:4});
          band(at,1.78,H+2.1,.16,.12);
        }
        for(let j=-5;j<=5;j++){
          const ht=1.5*Math.exp(-j*j*.115);
          band(j*.64,.65,H+.1,ht,.09,wall);
          band(j*.64,.65,H+.1+ht,.16,.23);
        }
      } else {
        band(0,W+.33,H*(kind==='ippolito'?.56:.71),.39,.48);
        gable('flat','flat',mul(F,tr(0,0,-.27)),W*.88,.8,H+.13,1.35,{c:trim,wc:wall,ov:.08});
      }
    }
    if(kind==='balate'){
      archBay('flat',1.85,2.35,1.15,2.04,.6,{M:F,p:[0,H+.35,-.29],c:'#af926e',cs:4});
      band(0,2.2,H+2.7,.22,.33);
    }
    if(kind==='pinta')gable('flat','flat',mul(F,tr(0,0,.07)),2.9,.55,H*.65,.66,{c:trim,wc:wall,ov:.1});
    if(['guilla','agonia','carmine'].includes(kind)){
      for(const sign of [-1,1]){
        band(sign*W*.128,.55,0,H*.35,.47,'#8f7962');
        band(sign*W*.128,.79,H*.35,.45,.66,'#907f64');
        band(sign*W*.128,.98,H*.35+.45,.23,.71,'#61564a');
      }
    }
    if(!['espedito','spirito','guilla'].includes(kind)){
      const top=H+(kind==='balate'?2.92:kind==='giacomo'?2.4:1.46);
      band(0,.09,top,1.17,.11,'#564740');
      band(0,.76,top+.74,.095,.11,'#564740');
    }
    return end(name);
  }
  return {name,x,z,radius:37,skipIds:kind==='spirito'?[id,'w279329336']:[id],build};
}
export const CHURCHCENTRE=sites.map(church);
